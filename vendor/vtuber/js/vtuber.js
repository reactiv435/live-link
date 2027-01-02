// vtuber.html: the ONE page of the one-click VTuber. It holds the controls (character, ON / OFF, framing), the
// microphone, and (inside an unseen frame) the v2 tracker, which it drives so the owner never has to.
// The server (one-click.js) tells it once a second what it found in OBS; the page shows ONE plain sentence.
// Nothing leaves this PC. The OBS password never reaches this page (only the fallback paste box sends one TO the server).
(function () {
  'use strict';
  const L = window.VTLogic, W = window.VTMaskWire;
  const $ = (id) => document.getElementById(id);
  const STORE = 'vt3-settings';
  const show31 = location.host === '127.0.0.1:8797';   // Show 3.1: the desk with the real audience connected
  const fitting = ['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host) && /^\?private29=[a-f0-9]{64}$/.test(location.search);
  const RESTED = 'echo3d';
  const BG_LABEL = { transparent: 'See-through', green: 'Green', black: 'Black', 'preset:courtyard': 'Sunset Courtyard', 'preset:grove': 'Jungle Grove', 'preset:frostkeep': 'Moonlit Citadel', foundry3d: 'The Foundry', willow3d: 'Willow Farm', echo3d: 'Echo Gorge' };

  // ------------------------------------------------------------------ every sentence this page can show
  const SAY = {
    starting: 'Getting ready ...',
    stopped: 'VTuber has stopped. Close this window and double-click VTuber.bat again.',
    obsClosed: 'OBS is not open. Open OBS and I will connect by myself.',
    obsOff: 'OBS is not letting other programs in. In OBS open Tools, then WebSocket Server Settings, tick "Enable WebSocket server" and press OK. I will connect by myself.',
    obsPassword: 'OBS did not accept its password. In OBS open Tools, then WebSocket Server Settings, press "Show Connect Info", copy the Server Password and paste it here.',
    noCamera: 'I could not find a camera I know in OBS. I work with DroidCam and Video Capture Device sources. Add yours to a scene and I will find it by myself.',
    pickCamera: 'OBS has more than one camera. Click the picture below that shows you. I only ask this once.',
    nameTaken: 'OBS already has something else named "VTuber Avatar". Rename or delete that one in OBS and I will try again by myself.',
    addFailed: 'I could not add the avatar to OBS. Close this window and double-click VTuber.bat again.',
    hidden: (cam) => 'Your camera (' + cam + ') is hidden in every scene. Show it in the scene you use and I will put the avatar on top of it by myself.',
    removed: 'VTuber is out of OBS. Press "Put VTuber back in OBS" under More to use it again.',
    loading: 'Getting ready: loading the face reader ...',
    readerFailed: 'The face reader could not start. Close this window and double-click VTuber.bat again.',
    waitPicture: (cam) => 'Waiting for the picture from ' + cam + ' ...',
    noPicture: (cam) => 'No picture is coming from ' + cam + '. Is the phone camera on and showing in OBS?',
    fixing: (cam) => 'Getting the picture from ' + cam + ' again ...',
    noFace: (cam) => 'I see the picture from ' + cam + ', but not your face. Sit in front of the camera.',
    ready: (cam, who) => 'Ready. Watching you through ' + cam + '. Press ON to become ' + who + '.',
    on: (who) => 'ON. You are ' + who + ' on stream.',
    onWaiting: (who) => 'ON. ' + who.charAt(0).toUpperCase() + who.slice(1) + ' is appearing in OBS ...',
    onMaskBuilding: 'ON. The Mask is appearing; your real camera shows until it is there ...',
    onNoFace: (who) => 'ON, but I cannot see your face, so ' + who + ' is standing still. Sit in front of the camera.',
    onNoPicture: (who, cam) => 'ON, but no picture is coming from ' + cam + ', so ' + who + ' is standing still. Is the phone camera on?',
    onWaitPicture: (who, cam) => 'ON. Waiting for the picture from ' + cam + '; ' + who + ' stands still until it comes.',
    // the phone is off, asleep or its DroidCam app closed: the picture comes, but it is black or never changes
    asleep: (cam, droid) => 'The picture from ' + cam + ' is black or frozen. ' + (droid ? 'Wake the phone and open DroidCam on it.' : 'Check that the camera is on and not covered.'),
    onAsleep: (who, cam, droid) => 'ON, but the picture from ' + cam + ' is black or frozen, so ' + who + ' is standing still. ' + (droid ? 'Wake the phone and open DroidCam on it.' : 'Check that the camera is on and not covered.'),
    // the avatar page inside OBS never answered, even after its Refresh and a new address
    onSilent: (who) => 'ON, but OBS is not showing ' + who + ', so your real camera is still showing. Close OBS and open it again when you can; I connect again by myself.',
    // the Mask (the third choice): OBS's page could not draw it (its graphics are missing there)
    onNoMask: 'ON, but OBS cannot draw the Mask on this computer, so your real camera is still showing. Pick Ryo or Melanie instead.',
    offHint: 'Your real camera is showing. Press to become the character.',
    onHint: 'The character covers your camera. Press to show your real camera.',
  };
  const NOTE = {
    slowPath: 'Reading the camera the slower way. It still works.',
    busy: 'Your computer is very busy: the arms may lag behind.',               // Ryo / Melanie only: the Mask has no arms
    liftHands: (who) => 'Lift your hands into the camera and ' + who.charAt(0).toUpperCase() + who.slice(1) + ' copies them.',
    micBlocked: 'I cannot hear your microphone, so the mouth follows your face only.',
    otherPanel: 'The old control page is open too and is in charge. Click here to take over.',
    otherPhone: (name) => 'The scene on air shows your other phone (' + name + '). If that phone is you, pick it under More.',
  };
  // the Mask: where its music comes from, in plain words (one line under the Visualizer button)
  const SOUND = {
    pc: 'Music: the mask moves to what this computer plays.',
    obs: 'Music: the mask moves to the sound level OBS hears (loudness and beat only).',
    voice: 'Music: I hear no music from this computer, so the mask moves to your voice.',
    voiceNoMic: 'Music: I hear no music from this computer and no microphone, so the mask only follows your face.',
    starting: 'Music: getting ready to listen to this computer ...',
  };
  const MODE = {
    toViz: 'VISUALIZER', toVizHint: 'Break the face apart into a music visualizer.',
    toFace: 'FACE', toFaceHint: 'Bring your face back.',
  };
  const MASK = {
    label: 'the Mask', tile: 'Mask',
    bg: { black: 'Black', summer: 'Summer', ice: 'Ice', forge: 'Forge', nebula: 'Nebula', studio: 'Studio', street: 'Street' },
    // V9 BACKGROUNDS (mask/v9/worlds.js): the newer ones, their names and their buttons' small pictures
    worldBg: { storm: 'Storm', 'neon-city': 'Neon City', aurora: 'Aurora', matrix: 'Matrix', circuit: 'Circuit', shrine: 'Shrine', hall: 'Ember Hall', 'face-world': "Face's World",
      heaven: 'Heaven', hell: 'Hell', ocean: 'Open Ocean', hurricane: 'Hurricane', twister: 'Twister', beach: 'Sunset Beach', arctic: 'Arctic', 'storm-throne': 'Storm Throne',
      'abyss-club': 'Abyss Club', 'leviathan-sea': 'Leviathan Sea', 'helix-tunnel': 'Helix Tunnel', 'code-hallway': 'Code Hallway',      // DEC 9 WORLDS (mask/v9/worlds-dec9.js)
      helix3d: 'Chrome Helix', fractal3d: 'Fractal Cathedral', subway3d: 'Subway Beneath the Sea', drive3d: 'Night Drive', foundry3d: 'The Foundry', willow3d: 'Willow Farm', echo3d: 'Echo Gorge' },      // 3D WORLDS (js/v9/world3d-host.js: real-time 3D behind the Mask)
           // SCENE BACKGROUNDS (+ Storm Throne, V9 PACK Dec 4: selectable, not the opener)
    worldSwatch: {
      foundry3d:'linear-gradient(#13090833,#100905c4),center 28% / cover url("assets/ui/thumbs/bg-foundry3d.webp")',
      willow3d:'linear-gradient(#13090833,#100905c4),center 28% / cover url("assets/ui/thumbs/bg-willow3d.webp")',
      echo3d:'linear-gradient(#13090833,#100905c4),center 28% / cover url("assets/ui/thumbs/bg-echo3d.webp")',
      storm: 'linear-gradient(180deg, #1a0605, #5a0d08 55%, #0a0303 75%, #050202)', 'neon-city': 'linear-gradient(90deg, #0000 0 70%, #c81818 70% 73%, #0000 73%), linear-gradient(180deg, #050202, #3a0c06 58%, #f09a1c 60%, #0a0303 62%)',
      aurora: 'linear-gradient(180deg, #050202, #7a1208 30%, #e0a030 38%, #120504 52%, #050202 80%, #2a0d06)', matrix: 'repeating-linear-gradient(90deg, #2a0303 0 3px, #090202 3px 9px), linear-gradient(180deg, #000, #3a0505)',
      circuit: 'repeating-linear-gradient(0deg, #0000 0 7px, #6a0d0a 7px 8px), repeating-linear-gradient(90deg, #0a0303 0 9px, #8a1510 9px 10px)', shrine: 'linear-gradient(180deg, #2a0805, #c8401a 48%, #f0b040 52%, #3a0d06 56%, #0a0303)',
      hall: 'radial-gradient(90% 70% at 50% 100%, #f0901c, #5a1208 40%, #0a0303 75%)', 'face-world': 'radial-gradient(circle at 50% 45%, #0000 0 30%, #e8e2dc 31% 33%, #0000 34%), linear-gradient(135deg, #3a0f0f, #050202)',
      // SCENE BACKGROUNDS: natural colours (his ruling for these seven); Heaven gold-white, Hell crimson and orange
      heaven: 'radial-gradient(70% 45% at 50% 0%, #fff6dc, #f2c879 40%, #0000 70%), linear-gradient(180deg, #e8b35a, #f6e2b8 60%, #fff4e0)',
      hell: 'linear-gradient(90deg, #ff7a1a 0 6%, #0000 14% 86%, #ff7a1a 94%), linear-gradient(180deg, #1a0403, #5a0a05 55%, #ff5a10 72%, #3a0603)',
      ocean: 'radial-gradient(8% 5% at 72% 16%, #e8ecf4, #0000 70%), linear-gradient(180deg, #050a1e, #241c3a 45%, #c8603a 58%, #0a1a24 60%, #041016)',
      hurricane: 'radial-gradient(60% 40% at 30% 0%, #6a7078, #0000 70%), repeating-linear-gradient(160deg, #0000 0 6px, #b8c0c855 6px 7px), linear-gradient(180deg, #2a3036, #14181c 60%, #0a0e10)',
      twister: 'linear-gradient(100deg, #0000 0 60%, #3a3a36 64%, #0000 70%), linear-gradient(180deg, #141814, #2a342a 50%, #e8d89a 62%, #1a1c14 66%, #0e100a)',
      beach: 'radial-gradient(10% 6% at 80% 52%, #fff0b0, #f08a30 60%, #0000 100%), linear-gradient(180deg, #2a2a5a, #c85a5a 40%, #f0a040 55%, #1a4a5a 58%, #e8c890 82%, #c8a070)',
      arctic: 'linear-gradient(180deg, #02040e, #0a3a2a 20%, #3ae08a 26%, #0a1a3a 40%, #8ab8d8 58%, #e8f4fa 70%, #c8dce8)',
      // DEC 9 WORLDS: the club on the sea bed (teal water, a crimson and amber floor), the blood moon over the sea
      'abyss-club': 'radial-gradient(14% 8% at 50% 26%, #e8fbff, #0000 70%), linear-gradient(180deg, #0a5a5e, #06262c 40%, #0a0f14 70%, #c8183a 78%, #0fb8a0 88%, #f08a1c)',
      'leviathan-sea': 'radial-gradient(22% 13% at 68% 22%, #ff5a2a, #8a1208 70%, #0000 72%), linear-gradient(180deg, #080406, #3a0a08 44%, #e8501c 48%, #0a1416 50%, #04282a 80%, #020a0c)',
      'helix-tunnel': 'radial-gradient(circle at 50% 50%, #fff0d0 0 4%, #f08a1c 9%, #0000 16%), repeating-conic-gradient(from 20deg at 50% 50%, #1a0403 0 14deg, #c82010 22deg, #d8d2cc 26deg, #1a0403 30deg)',
      'code-hallway': 'radial-gradient(circle at 50% 50%, #fff0d0 0 5%, #f0901c 12%, #0000 30%), repeating-linear-gradient(90deg, #c82010 0 2px, #0a0303 2px 7px)',
      helix3d: 'radial-gradient(circle at 50% 30%, #fff0d0 0 4%, #f0901c 10%, #0000 26%), repeating-conic-gradient(from 20deg at 50% 30%, #c82010 0 9deg, #2a0806 9deg 20deg, #d8d2cc 20deg 23deg, #0a0303 23deg 36deg)',      // 3D WORLDS
      subway3d: 'radial-gradient(circle at 50% 40%, #e8f4ff 0 5%, #2a7a8a 14%, #0000 34%), linear-gradient(180deg, #02080c, #0a2a34 60%, #02080c)',
      drive3d: 'radial-gradient(circle at 50% 38%, #fff0d0 0 4%, #f0901c 10%, #0000 24%), linear-gradient(180deg, #0a0303, #2a0806 55%, #0a0303)',
      fractal3d: 'radial-gradient(circle at 50% 46%, #fff4e0 0 9%, #c89a50 16%, #0000 38%), repeating-conic-gradient(at 50% 46%, #2a0806 0 15deg, #0a0303 15deg 30deg)',
      'storm-throne': 'linear-gradient(112deg, #0000 0 47%, #fff4e0 49%, #ff7a1a 50.5%, #0000 53%), linear-gradient(180deg, #050202, #2a0806 40%, #8a1208 72%, #1a0403 86%, #0a0303)',
    },
    // V9: the styles on top of the Mask (the first is the Mask as it always was)
    hype: { nebula: 'Aura to Nebula', classic: 'Classic', aura: 'Aura', orbit: 'Orbits', smoke: 'Smoke', material: 'Molten', stage: 'Stage' },
    hypeSwatch: { nebula: 'radial-gradient(circle at 50% 45%, #ffd27a 0%, #ff6a1a 24%, #8a1208 56%, #120806 100%)', classic: 'linear-gradient(135deg, #3a0f17, #120d0b)' },
    style: { classic: 'Classic', core: 'Reactiv Core' }, cableStyle: { quantum: 'Quantum Flow', matrix: 'Matrix Link' }, cableSwatch: { matrix: 'radial-gradient(circle at 50% 42%, #eafff0 0%, #2dff7a 18%, #0a5a2a 46%, #0bb89a 78%, #020805 100%)', quantum: 'radial-gradient(circle at 50% 42%, #f3e6ff 0%, #8a3dff 20%, #2a0d55 46%, #c98a1c 78%, #0a0610 100%)' }, styleSwatch: { classic: 'linear-gradient(135deg, #3a0f17, #120d0b)', core: 'radial-gradient(circle at 50% 45%, #fff3d0 0%, #ffb23a 22%, #c8560a 52%, #1a0c05 100%)' },
    // (V9 ETHEREAL BIND: its name and its swatch are added right after this object, see MASK.cableStyle.ethereal)
    // the small picture on each background's button (Ice is the one place a cold colour is allowed: his own exception)
    bgSwatch: {
      black: '#000', summer: 'linear-gradient(180deg, #5a1a0c, #d9641c 70%, #f2b23a)', ice: 'linear-gradient(180deg, #0b1a22, #6fb6c9 75%, #e8f6fa)',
      forge: 'linear-gradient(180deg, #120503, #3a0d04 62%, #f08a1c 66%, #2a0903 70%, #100402)',
      nebula: 'radial-gradient(120% 90% at 20% 15%, #c9541c, #6a0f0a 38%, #050203 72%)',
      studio: 'linear-gradient(180deg, #050505, #1a1918 64%, #f1ece8 66%, #2a2826 68%, #0a0a0a)',
      street: 'linear-gradient(90deg, #c8181c 0 5%, #0000 5% 88%, #f09a1c 88% 93%, #0000 93%), linear-gradient(180deg, #0a0404, #2a0a08 70%, #120505)',
    },
    viz: { orb: 'Orb', tunnel: 'Tunnel', yinyang: 'Yin-yang', ridges: 'Ridges', blackhole: 'Black hole', helix: 'Helix' },
    tryIdle: 'Each button does what a viewer on TikTok would cause. Nothing is sent to TikTok.',
    tryOff: 'Press ON first: the effects show on the character in OBS.',
    trySent: (what, who) => what + ': sent to ' + who + '.',
    tryMaskOnly: (what, who) => what + ': nothing shows on ' + who + '. Only the Mask reacts to that.',
    giftsSaved: 'Saved. It counts from the next gift.', giftsStandard: 'Back to the standard list.', giftsFailed: 'That was not saved. Try again.',
    giftName: 'Gift name (as TikTok shows it)', upTo: 'Up to', coins: 'coins', bigger: 'Anything bigger',
    restIdle: 'Do this once for the Mask: look at the camera with a relaxed face and your mouth closed, press the button and hold still for two seconds. Your expressions then show stronger.',
    restSaved: ' The Mask uses it too.',
    restCalmest: ' The Mask took the calmest moment of it for now.',
  };
  // V9 ETHEREAL BIND (a cable look, js/v9/mask-ethereal.js): its name on the button and its swatch
  // V9 SPECTRAL SCARECROW (js/v9/mask-scarecrow.js): its name on the button and its swatch (smoke grey, straw gold, ember)
  MASK.cableStyle.scarecrow = 'Spectral Scarecrow'; MASK.cableSwatch.scarecrow = 'radial-gradient(circle at 50% 40%, #f4efe6 0%, #a9a39a 20%, #4a443d 46%, #c98a2a 70%, #2a1608 86%, #060403 100%)';
  // V9 HOST MASKS (js/v9/mask-hostmasks.js): the other hosts' looks
  MASK.cableStyle.neoncat = 'Neon Kitty'; MASK.cableSwatch.neoncat = 'radial-gradient(circle at 50% 40%, #ffd6ee 0%, #ff2a9e 22%, #5a0636 48%, #0a0207 72%, #ff2a9e 88%, #050103 100%)';
  MASK.cableStyle.toxiccat = 'Toxic Glitch Cat'; MASK.cableSwatch.toxiccat = 'radial-gradient(circle at 50% 40%, #eaffc0 0%, #7dff10 20%, #1d4a02 44%, #050a02 66%, #9a2bff 84%, #040206 100%)';
  MASK.cableStyle.conjure = 'The Conjure Man'; MASK.cableSwatch.conjure = 'conic-gradient(from 0deg, #ff8a10, #2a8cff, #b040ff, #3ce01c, #ff2a10, #ffc020, #ff50c8, #20e0ff, #ff8a10)';
  MASK.cableStyle.hatter = 'Mad Hatter'; MASK.cableSwatch.hatter = 'radial-gradient(circle at 50% 40%, #ffe9c8 0%, #d4a24a 18%, #8a0f1e 42%, #3a0610 66%, #0a0204 100%)';   // DEC 11: the owner's own mask (Perfect-Sync rig, js/v9/mask-skin.js)
  MASK.cableStyle.ethereal = 'Ethereal Bind'; MASK.cableSwatch.ethereal = 'radial-gradient(circle at 50% 42%, #ffffff 0%, #b9c4ff 16%, #4a3cff 40%, #1b1450 66%, #05040c 100%)';
  // V7: move and size, the Mask's colour, shuffle to the beat (every sentence a first-time host reads)
  const PLACE = {
    title: (who) => 'Where ' + who + ' sits in the picture',
    hint: (who) => 'Drag ' + who + ' in the picture to move. To make ' + who + ' bigger or smaller, click the picture first, then scroll on it (or pinch). The background stays where it is.',
    real: 'This is the picture OBS shows right now.',
    stale: 'The picture from a moment ago. Move the mouse over it to see it live.',
    ghost: (who) => 'The circle shows where ' + who + ' will sit. Press ON to see the real picture here.',
    reset: 'Reset: back to the middle',
  };
  const COLOUR = {
    auto: 'Auto', autoName: 'Auto: crimson; the music and your face shift it.',
    picked: (name) => name + '.', own: 'Your own colour',
    hint: 'Auto is crimson, and the music and your face shift it. Tap a colour to pick your own.',
    musicOn: 'On: your colour still gets brighter on the drop, flashes when the music is wild, and warms with a smile.',
    musicOff: 'Off: your colour holds still. (The mask still moves to the music.)',
    wheelOpen: 'Any other colour ...', wheelClose: 'Hide the colour wheel',
  };
  const SHUFFLE = {
    amounts: { calm: 'Calm', normal: 'On Beat', wild: 'Wild', crazy: 'Crazy' },
    mask: 'When the music changes, the look changes with it: the background, the visualizer style, the colour (while it is on Auto), and Face / Visualizer. On Beat = every few bars, Wild = often, Crazy = every 4 bars, all at once. Never in the middle of a gift.',
    hero: (who) => 'When the music changes, the background changes with it (Sunset Courtyard, Jungle Grove, Moonlit Citadel), and a light pulses on ' + who + ' to the beat. On Beat = every few bars, Wild = often, Crazy = every 4 bars, all at once.',
    heroOwnBg: (who) => 'A light pulses on ' + who + ' to the beat. To let the background change too, pick one of the three places under More.',
    off: '', needOn: 'It starts when you press ON.',
    waiting: 'Listening for music from this computer ...',
    beat: (bpm) => 'Following the beat: ' + bpm + ' a minute.',
    voice: 'I hear no music from this computer, so nothing changes. Play music on this computer.',
  };
  const FACE = {
    idle: 'Optional, only if the face looks off: look at the camera with a relaxed face and your mouth closed, press the button and hold still for two seconds.',
    hold: 'Hold still, relaxed face, mouth closed ...',
    done: 'Got it. This relaxed face is your resting face now. It is remembered for next time.',
    noPicture: 'Not read: I have no picture of you yet. Try again when the small picture shows you.',
    noAnswer: 'Not read: the face reader did not answer. Nothing was changed. Try again.',
    fix: { 'no-face': 'I cannot see your face', 'mouth-open': 'close your mouth', smiling: 'relax your mouth, no smile', 'eyes-closed': 'open your eyes', moving: 'keep your head still' },
    why: { 'no-face': 'no face was visible', 'mouth-open': 'your mouth was open', smiling: 'you were smiling', 'eyes-closed': 'your eyes were closed', moving: 'your head was moving' },
    rejected: (why) => 'Not read: ' + (why || 'I did not get two calm seconds') + '. Nothing was changed. Try again.',
  };
  const REMOVE = {
    ask: 'Remove VTuber from OBS', sure: 'Press again to remove it', back: 'Put VTuber back in OBS',
    hint: 'Takes the avatar out of your OBS scenes again. Nothing else in OBS is changed.',
    done: 'Removed. Your OBS scenes are as they were before VTuber.',
    failed: 'That did not work because OBS is not connected. Open OBS and try again.',
  };

  // ------------------------------------------------------------------ settings (kept between visits)
  // mask: the Mask is the chosen character (character keeps the hero picked last); maskBg / maskSounds: its background and gift sounds
  // V7: place = where each of the three sits and how big (each keeps its own); maskColour '' = Auto, else '#rrggbb';
  // maskColourMusic = the music still moves a picked colour; shuffle / shuffleAmount = shuffle to the beat
  let handHeld = null, handHeldAt = 0; let heldHost = '', handManual = false, deferredHands = null;
  const settings = { mochiPickup:true, eyeColor:'natural', eyeColorLast:'', character: 'ryo', bg: 'preset:courtyard', mirror: false, handsLine: false, sens: 6, gate: 0.06, zoom: 1, offsetY: 0, deviceId: '', mask: false, maskBg: 'black', maskSounds: true, maskViz: '', hostWorld: '', hostViz: '', hostVisual: '', maskStyle: 'classic', maskCam: false, groupCam: false, groupFrom: '', camMode: false, camAlign: L.cleanCamAlign(), hypeStyle: 'nebula', eyes: true, faceTf: 'scan', faceTfBeat: false,
    place: { ryo: { zoom: 1, x: 0, y: 0 }, melanie: { zoom: 1, x: 0, y: 0 }, mask: { zoom: 1, x: 0, y: 0 } }, maskColour: '', maskColourMusic: true, shuffle: false, shuffleAmount: 'normal', wheelOpen: false,
    // V8: the puppet show's switches (kept between starts), its keys, and which vote the Vote button starts
    v8: { ...L.V8_DEFAULTS }, v8Keys: { ...L.V8_KEYS }, v8Vote: 'random',
    // V9 GALAXY: the Galaxy card (on = his galaxy key works; the colours; chat may play with it; the face button). Its keys are in v8Keys.
    galaxy: { ...L.GALAXY_DEFAULTS },
    // V9 GIFT MISSILES (the Mask only): every gift fired at the Mask from a turret, on by default, and how loud its launches and booms are
    msl: true, mslVol: 0.8,
    // COUNTDOWN MUSIC: his song under the countdown, and its volume (the song is -14.4 LUFS: 0.6 sits under a voice).
    // assets/NOTICE.txt reserves this song for the platform owner. Paired
    // device identity and avatar access do not confer music rights.
    cdMusic: false, cdVol: 0.6,
    // V9: the show sign and the live overlay (js/v9-sign-card.js; both off until he switches them on)
    sign: {}, overlay: {}, hypeBar: 'auto' };
  settings.mochisOn = true; settings.hypeBarWas = 'auto';      // WHAT IS ON MY SHOW (js/host28/my-show.js): the Mochis, and which hype bar comes back after Off
  settings.handsOffOf = {};      // the same Off for each person on this PC (hostHands below)
  settings.handsOff = false;     // OFF STAYS OFF: the host's own press switched the hand effects off (pickHands below). Kept for the next start.
  settings.backLights = true;    // BACK LIGHTS: the moving lamps, beams, lasers, sparks and fire behind the host (js/v9/light-show.js)
  settings.rollcall = true;      // V9 ROLL CALL: the board and the "Linked" toasts on stream (the deck's SETTINGS > Gifts > Roll call; LIVE Link links codes either way)
  settings.burst07=true; settings.burst15=true; settings.gagDefault1=false; // 20-gift costume gag: ON by default (owner's choice 2026-12-18); "Gift burst" in Reactions still switches it off per host
  settings.rv31Defaults1=false;  // SHOW 3.1 "everything important already on" (2026-12-19): the one-time migration below has not run on this profile
  settings.castWanted={};        // 3.1 CAST PAUSED: the reserved look the host chose, kept while the website's grant is away (js/host28/cast.js park / resume)
  for (const n of ['07','15']) {
    settings['fullBody'+n]=!!fitting; // Fresh private profiles start on Auto. Explicit saved Off still wins below.
    settings['glasses'+n]=true;
    settings['signature'+n]=true;
    settings['expressionStage'+n]=true;
    settings['speechSize'+n]='natural'; // Speech size on stream: natural, clear or big
    settings['smileSoft'+n]=true; // Gentler Stage smile, on unless the host saved it off
    if(fitting){settings['framing'+n]='auto';settings['expressionBold'+n]=false;}
  }
  settings.cardigan15=true; settings.bag07=false;
  // Only the isolated first fitting starts on the fitted host. The saved
  // profile below still wins, including an explicit older character.
  // The private phone preview starts as a mirror. Only carry forward a
  // direction the host explicitly chose with the new wrist check.
  if(fitting){ settings.mirror=true; settings.directionPicked=false; }
  // "Look at camera" (item 24). This key used to exist on the private page only, so any other session dropped it from the
  // saved profile and the next private session, reading it as "never chosen", let the eyes wander again.
  settings.eyeChoice=false;
  const firstFit=fitting&&['hatter15','cat07'].find(id=>L.isCharacter(id));
  if (firstFit) { settings.character=firstFit; settings.bg='foundry3d'; }
  // the kill switches of this round, as on the avatar page: ?place=0 ?colour=0 ?shuffle=0 (the control is not shown and nothing of it is sent)
  // V8: ?v8=0 = no puppet show at all (the card is not shown, nothing of it is sent: the avatar page then draws the V7 Mask, untouched)
  const QS = new URLSearchParams(location.search), KILL = { place: QS.get('place') === '0', colour: QS.get('colour') === '0', shuffle: QS.get('shuffle') === '0', v8: QS.get('v8') === '0' || !window.VTShow };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && typeof saved === 'object') {
      for (const k of Object.keys(settings)) if (typeof saved[k] === typeof settings[k]) settings[k] = saved[k];
      // A missing costume setting inherits the default. Preserve any saved boolean, even on old profiles.
      // SHOW 3.1 (owner, 2026-12-19: "turn on this app and just have everything important already turned on"): ONCE per
      // profile, every show-critical switch a playtest saved off comes back to its default. From then on the host's own
      // choice is saved and kept. Never touched here: Beam in the world, camera / mic, recording, money, practice items.
      if (saved.rv31Defaults1 !== true) {
        settings.rollcall = true; settings.msl = true; settings.shuffle = false;
        settings.v8 = Object.assign({}, settings.v8, { on: true, chat: true, orbit: true, hands: false });   // puppets OFF: hand POWERS drive the hands
        settings.galaxy = Object.assign({}, settings.galaxy, { on: true, chat: true });
      }
      // V9 (ruling R31): the live overlay's first build saved it as "hype": taken over once (it is saved as "overlay" from then on)
      if (saved.hype && typeof saved.hype === 'object' && typeof saved.hype.url === 'string' && !(saved.overlay && typeof saved.overlay === 'object')) settings.overlay = saved.hype;
      // settings saved before V7 had one Size / Height for both heroes: both start from it
      if (!saved.place || typeof saved.place !== 'object') settings.place = { ryo: { zoom: settings.zoom, x: 0, y: settings.offsetY }, melanie: { zoom: settings.zoom, x: 0, y: settings.offsetY }, mask: { zoom: 1, x: 0, y: 0 } };
    }
  } catch (e) { /* defaults */ }
  settings.gagDefault1 = true;   // from here on the host's own "20 gifts" choice is what gets saved and kept
  // Previous builds forced this on even for hosts who had turned it off.
  // Never infer owner authorization from an old profile or a display name.
  settings.cdMusic = false;
  settings.rv31Defaults1 = true; // SHOW 3.1: the one-time "everything important on" migration has run; later OFFs stick
  { const p = settings.place && typeof settings.place === 'object' ? settings.place : {}; settings.place = { cat07:L.cleanPlace(p.cat07,'hero'),hatter15:L.cleanPlace(p.hatter15,'hero'),ryo: L.cleanPlace(p.ryo, 'hero'), melanie: L.cleanPlace(p.melanie, 'hero'), mask: L.cleanPlace(p.mask, 'mask') }; }   // a place saved beyond the limits is pulled back
  settings.maskColour = L.cleanHex(settings.maskColour);
  if (!L.SHUFFLE_LEVELS.includes(settings.shuffleAmount)) settings.shuffleAmount = 'normal';
  if(fitting&&!settings.directionPicked)settings.mirror=true;
  // Earlier fittings pinned irises to the lens by default. Track the host's
  // real glances until they explicitly select eye contact in this build.
  if(fitting&&!settings.eyeChoice)settings.eyes=false;
  const cast = window.RVCast;
  function applyCastSettings() {
    const hero = settings.character, style = settings.maskStyle;
    const unavailable = (!settings.mask && ['cat07','hatter15'].includes(hero) && !L.isCharacter(hero)) ||
      (settings.mask && ['conjure','toxiccat','neoncat','hatter'].includes(style) && !L.maskStylesOffered().includes(style));
    if (unavailable) {
      // 3.1: the grant lapsed. Ryo stands in on the same venue, and the chosen look is kept as "wanted" (never
      // overwritten by the stand-in), so it comes back by itself when the website grants it again.
      const parked = cast?.park ? cast.park(settings) : null;
      if (parked) settings.castWanted = parked.wanted;
      Object.assign(settings, parked ? parked.shown : {character:'ryo',mask:false,maskStyle:'classic',camMode:false,bg:'black'});
      return true;
    }
    if (!L.isCharacter(hero)) settings.character = 'ryo';
    if (!L.maskStylesOffered().includes(style)) settings.maskStyle = 'classic';
    return false;
  }
  // 3.1 CAST PAUSED. Puts the wanted look back, once, when the live lease allows its id again. Only the lease
  // decides (cast.allows): no file, saved value or clock here can make a reserved look available.
  function restoreCastSettings() {
    if (!cast?.resume) return false;
    const back = cast.resume(settings, cast.allows);
    if (back === null) return false;                                   // still waiting for the website
    if (back === false) { settings.castWanted = {}; return false; }    // nothing kept, or the host chose another look meanwhile
    if (back.mask ? !L.maskStylesOffered().includes(back.maskStyle) : !L.isCharacter(back.character)) return false;
    if (back.character !== undefined && !L.isCharacter(back.character)) delete back.character;
    if (back.maskStyle !== undefined && !L.maskStylesOffered().includes(back.maskStyle)) delete back.maskStyle;
    if (back.bg !== undefined && !L.BACKGROUNDS.includes(back.bg)) delete back.bg;
    Object.assign(settings, back, { castWanted: {} });
    return true;
  }
  // For the desk: window.RVCastPause = { paused, wanted } and a 'rv-cast-pause' event on window (detail = the same
  // object) whenever it changes. paused = Ryo is standing in and the look `wanted` returns by itself with the grant.
  function castPauseSignal() {
    const id = cast?.wantedId?.(settings.castWanted) || '';
    const paused = !!id && cast.resume(settings, () => false) === null;
    const was = window.RVCastPause;
    if (was && was.paused === paused && was.wanted === (paused ? id : null)) return;
    const now = window.RVCastPause = Object.freeze({ paused, wanted: paused ? id : null });
    try { window.dispatchEvent(new CustomEvent('rv-cast-pause', { detail: now })); } catch (e) { /* the property still says it */ }
  }
  // SHOW SWITCH melanie3d (Dec 24: viewers were frightened by the 3D Melanie). Off = a show saved with her opens on Ryo
  // with one short note, and she is not waited for. The server already keeps her out; this only tidies the desk.
  function melanieRests() {
    if (st.srv?.melanie3d !== false) return false;
    const picked = settings.mask !== true && settings.character === 'cat07';
    if (!picked && cast?.wantedId?.(settings.castWanted) !== 'cat07') return false;
    if (picked) Object.assign(settings, cast?.park ? cast.park(settings).shown : { character: 'ryo' });
    settings.castWanted = {}; st.castFallback = false;
    window.RVMelanieNote = 'The 3D Melanie is resting. Ryo is on instead.';
    save(); castPauseSignal();
    window.dispatchEvent(new CustomEvent('rv-melanie-note'));
    return true;
  }
  function clearHostRest() { if (window.RVMelanieNote) { window.RVMelanieNote = ''; window.dispatchEvent(new CustomEvent('rv-melanie-note')); } }
  // The host picked a look themselves: the wanted one is forgotten and never comes back by itself.
  function forgetCastWanted() { if (cast?.wantedId?.(settings.castWanted)) { settings.castWanted = {}; castPauseSignal(); } }
  if (!applyCastSettings()) restoreCastSettings();
  castPauseSignal();
  // Echo Gorge rests: nobody is offered it, and a show saved with it opens The Foundry.
  for (const k of ['bg', 'maskBg', 'hostWorld']) if (settings[k] === RESTED) settings[k] = 'foundry3d'; if (settings.castWanted?.bg === RESTED) settings.castWanted.bg = 'foundry3d';
  if (!L.BACKGROUNDS.includes(settings.bg)) settings.bg = 'preset:courtyard';
  settings.handsLine = settings.handsLine === true;
  if (!L.maskBgKnown(settings.maskBg)) settings.maskBg = 'black';
  if (!L.MASK_VISUALIZERS.includes(settings.maskViz)) settings.maskViz = '';
  // HOST WORLDS: a Mask world / Visualizer / Journey visual behind a 3D or classic host (js/host28/host-world.js); '' = his own plate or venue
  if (!L.hostWorldKnown(settings.hostWorld)) settings.hostWorld = settings.hostViz = settings.hostVisual = '';
  if (!L.MASK_VISUALIZERS.includes(settings.hostViz)) settings.hostViz = '';
  if (!L.MASK_VISUALS.includes(settings.hostVisual) || settings.hostViz) settings.hostVisual = '';
  if (!L.maskStylesOffered().includes(settings.maskStyle)) settings.maskStyle = 'classic';      // (V9 INTEGRATION: a style this build hides reads as classic)
  settings.maskCam = settings.maskCam === true && L.v9Shows('smartcam');      // V9 SMART CAMERA: off unless he switched it on
  if (!L.HYPE_STYLES.includes(settings.hypeStyle)) settings.hypeStyle = 'nebula';
  if (!L.HYPE_BARS.includes(settings.hypeBar)) settings.hypeBar = 'auto';
  if (!L.faceTfOffered().includes(settings.faceTf)) settings.faceTf = L.faceTfOffered()[0]; settings.faceTfBeat = settings.faceTfBeat === true;      // V9 TRANSFORMS: an unknown or hidden one reads as the scan line
  settings.camMode = settings.camMode === true; settings.camAlign = L.cleanCamAlign(settings.camAlign);      // V9 camera mode: whatever was saved, made valid
  settings.groupCam = settings.groupCam === true && settings.mask === true && settings.camMode; settings.groupFrom = typeof settings.groupFrom === 'string' ? settings.groupFrom : '';      // GROUP CAMERA
  settings.cdVol = Number.isFinite(settings.cdVol) ? Math.min(1, Math.max(0, settings.cdVol)) : 0.6;      // COUNTDOWN MUSIC
  settings.msl = settings.msl !== false; settings.mslVol = Number.isFinite(settings.mslVol) ? Math.min(1, Math.max(0, settings.mslVol)) : 0.8;      // V9 GIFT MISSILES
  settings.v8 = L.cleanV8(settings.v8); settings.v8Keys = L.cleanKeys(settings.v8Keys);      // V8: whatever was saved, made valid
  settings.galaxy = L.cleanGalaxy(settings.galaxy);      // V9 GALAXY: whatever was saved, made valid
  // Reopening the board never arms a saved gesture mode.
  settings.handFx = false; settings.handFxShow = 1;
  // SHOW 3.1 (perf2, Dec 19 playtest "the hand effects work on the dances but not when I move my hands"; owner: hand POWERS
  // on by default, puppets off): the 3D hosts' tracked-hand effects need handFx + Flow or Fire, and every launch reset both
  // to off (only Magic Auto re-armed them). On the 3.1 desk they start ON in Flow (the effect follows his tracked hands);
  // Off / Flow / Fire still switch them, for this launch.
  // Jan 1: a host who switched them off himself keeps them off (settings.handsOff).
  if (show31) { settings.handsOff = settings.handsOff === true; settings.handFx = !settings.handsOff; settings.handFxKind = 'powers'; if (settings.handsOff) handManual = true; }
  settings.handFx = settings.handFx === true && L.v9Shows('handfx');      // V9 HANDS IN THE SHOW: the hand effect between his hands, on unless he switched it off
  settings.handFxKind = settings.handFxKind === 'particle' ? 'particle' : 'powers';      // DEC 9 HANDS v2: the hand powers by default, Particle Play the fallback
  const HANDS = { card: null, testN: 0, test: null };      // DEC 9 HANDS v2: the Hands card (js/v9/hands-card.js; its map is kept in its own store) and its last Test press
  if (typeof settings.v8Vote !== 'string' || settings.v8Vote.length > 12) settings.v8Vote = 'random';
  // V9 SHOW SIGN + LIVE OVERLAY: the two cards live in js/v9-sign-card.js (not loaded = none of it: nothing is sent, nothing is shown)
  const EXT = window.VTSignCard || null;
  if (EXT) EXT.init(settings); else { settings.sign = {}; settings.overlay = {}; }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (e) { /* not saved */ } };

  const live = { on: false, mode: 'face', pick: 0, signShow: true, overlayShow: true }; // mode: the Mask as his face, or as a visualizer (not kept between starts); pick: see avatarMessage
  /** which of the three is picked ('ryo' | 'melanie' | 'mask') and where it sits */
  const who = () => (settings.mask ? 'mask' : settings.character);
  // Show the very same framing in the host's sliders and on the broadcast.
  // The four hats and manes need different clearance at the same face
  // size. Only the centered, untouched portrait gets a fitted default.
  function fittedMask(name){
    if(name==='hatter')return {zoom:.74,x:.026,y:-.027};
    if(name==='conjure')return {zoom:.68,x:0,y:-.006};
    if(name==='neoncat')return {zoom:.82,x:0,y:0};
    if(name==='toxiccat')return {zoom:.92,x:0,y:0};
    return null;
  }
  function placeNow(){
    if(KILL.place)return L.PLACE_HOME;
    const p=settings.place[who()];
    if(settings.mask&&!settings.camMode&&p.zoom===1&&!p.x&&!p.y)
      return fittedMask(settings.maskStyle)||p;
    return p;
  }
  const shuffleOn = () => settings.shuffle && !KILL.shuffle;
  // Fix round S2: the avatar page makes the small picture only while he is AT THE CARD: a press, a drag, a slider, the
  // wheel, the mouse moving over the picture, and five seconds after. With the window open and untouched none is made
  // (the last one stays on the page). Making one costs the avatar page part of a frame.
  const CARD_MS = 5000;
  let cardAt = -1e9, cardTimer = null;
  const atCard = () => !KILL.place && document.visibilityState === 'visible' && performance.now() - cardAt < CARD_MS;
  function touchCard() {
    // Opening a private portrait or switching hosts in Show also touches
    // this card. Don't request five seconds of JPEGs for a covered card.
    if (fitting && !settings.mask && !$('rvMonitor')?.open &&
        !privateSurface($('stage')) && !privateSurface($('dkMon'))) return;
    const was = atCard();
    cardAt = performance.now();
    if (!was && adopted && panel.active) sendAvatar();                          // the picture is wanted from now
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { if (adopted && panel.active) sendAvatar(); }, CARD_MS + 50);   // and no longer after five quiet seconds
  }
  const st = {
    srv: null, srvFails: 0, srvEver: false, relay: false, ackAt: -1e9, micOn: false, micFailed: false, level: 0,
    applied: '', forceShots: false, badSince: 0, recoveries: [], recovering: false, pictureWaitSince: performance.now(),
    maskAck: null, maskAckAt: -1e9, tryNote: '', giftsNote: '', gifts: null, giftsDirty: false, restSaved: false,
    removeArmed: 0, removeNote: '', faceLostAt: 0, fixingAt: -1e9, picture: new L.PictureWatch(), pictureState: 'ok', look: null, lastLuma: null, reloading: false,
  };

  // ------------------------------------------------------------------ the relay socket (the same messages control.html sends)
  let socket = null, retry = null, adopted = false;
  const send = (obj) => { if (socket && socket.readyState === 1) socket.send(JSON.stringify(obj)); };
  const panel = { id: Math.random().toString(36).slice(2, 10), active: false, since: 0, otherAt: -1e9, turn: 0 };
  const announce = () => send({ t: 'panel', id: panel.id, since: panel.since });
  const avatarMessage = () => {
    const pl = placeNow();
    const hf = !settings.mask && L.validFace(settings.character, live.face);      // V9 DECK: a hero face he picked on the deck (none = 'auto', as before)
    const m = { t: 'avatar', on: live.on, character: settings.character, bg: settings.bg, face: hf || 'auto', faceHoldMs: (hf && live.faceHoldMs) || 0, mirror: settings.mirror, zoom: pl.zoom, offsetY: pl.y };
    m.hypeBar = settings.hypeBar;
    if (window.RVMagicAuto?.on === true) { m.magicAuto = true; m.magicLevel = window.RVMagicAuto.level; }      // SHOW 3.1 MAGIC AUTO: the master switch (js/v9/magic-auto.js)
    Object.assign(m,window.RVColorDesk?.onAir?.()||{},window.RVTimerDesk?.onAir?.()||{},window.RVSceneDesk?.onAir?.(window.__vt)||{});
    if (pl.x) m.offsetX = pl.x;                           // V7: left-right (a message without it = the middle, as before)
    if (shuffleOn()) { m.shuffle = settings.shuffleAmount; if (live.pick) m.pick = live.pick; }   // pick: he chose a look himself while shuffle runs: shown at once
    // The private full-screen Mask monitor borrows the same thumbnail on
    // ordinary heartbeats. Opening it never sends a command or starts a tracker.
    if (atCard() || window.RVMonitor?.mask?.wanted() || (m.on && window.RVLiveDesk?.wantsPicture?.())) m.pv = true;
    if (!settings.eyes) m.eyes = false;                   // eyes on camera (round 5): on unless switched off under More
    if (!settings.mask && !settings.maskSounds) m.sounds = false;   // gift sounds for the heroes' missiles: the same switch as the Mask's
    if (settings.faceTf !== L.faceTfOffered()[0]) m.faceTf = settings.faceTf;      // V9 TRANSFORMS: what a change of face plays (no field = the scan line)
    if (settings.faceTfBeat) m.faceTfBeat = true;      // ... and on the beat (no field = at once)
    if (settings.mochisOn === false) m.mochisOn = false;      // the Mochis are off (no field = on, as before)
    if (live.autoLook) m.autoLook = true;      // the world changed by itself (no field = the host's own pick)
    if (window.VTShowTab?.lighter?.()) m.lightFx = true;      // LIGHTER EFFECTS is on: for every host (no field = the full look)
    if (settings.backLights === false) m.backLights = false;      // BACK LIGHTS off (no field = on, as before)
    if (settings.rollcall === false) m.rollcall = false;  // V9 ROLL CALL switched off on the deck: no board, no "Linked" toast (no field = on, as before)
    if(show31&&m.on&&typeof window!=='undefined'){
      const layout=window.RVPerformPads?.crowdLayout?.(window);
      if(layout==='wide'||layout==='clear')m.mochiLayout=layout;
      const mood=window.RVMochiMood?.choice?.(window);
      if(mood)m.mochiMood=mood;                         // how much mischief the crowd makes (js/mochi/mochi-mood.js)
    }
    // Guest pickup uses only the current tracker. A fitting or a custom mapping
    // owns its own gestures. Never arm hand powers for pickup.
    if(show31&&m.on){
      m.mochiPickup=settings.mochiPickup!==false && !handsSetupOpen() &&   // effects off or paused never hides the hand from the Mochis
        (!settings.handFx||(!customHands&&settings.handFxKind==='powers'));
      if(m.mochiPickup&&!settings.mask&&['cat07','hatter15','ryo','melanie'].includes(m.character)){
        m.guestHands=true;m.hostHandMode='off';
      }
    }
    // The two classic hosts can play with a guest without borrowing a full body rig.
    if(m.on&&!settings.mask&&['cat07','hatter15','ryo','melanie'].includes(m.character)&&
        settings.handFx&&settings.handFxKind==='powers'&&!customHands&&['flow','fire','space'].includes(handMode)){
      m.guestHands=true;m.hostHandMode=handMode;
    }
    if(m.on&&!settings.mask&&['cat07','hatter15'].includes(m.character)){
      const n=m.character==='cat07'?'07':'15';
      m.hostProfile=window.VTShowTab?.hostSlot?.()||1;
      m.hostRest=st.srv?.mask?.rest||0;
      if(settings['burst'+n]===true)m['burst'+n]=true;
      if(settings['fullBody'+n]===true){
        m.fullBody=true;
        m.posture=window.VTShowTab?.posture?.(n)||'auto';
      }
      if(settings['glasses'+n]===false)m.glasses=false;
      if(n==='07'&&settings.bag07===true)m.bag=true;
      if(n==='15'&&settings.cardigan15===false)m.cardigan=false;
      if(settings['signature'+n]===false)m.signature=false;
      if(settings['expressionStage'+n]===true)m.expressionStage=true;
      if(['clear','big'].includes(settings['speechSize'+n]))m.speechSize=settings['speechSize'+n];
      if(settings['smileSoft'+n]===true)m.stageSmile='soft';
      if(fitting){
        const framing=settings['framing'+n];
        m.hostFraming=['talk','dance'].includes(framing)?framing:'auto';
        m.expressionRange=m.expressionStage?(settings['expressionBold'+n]?'bold':'stage'):'natural';
        if(window.RVLiveDesk?.checkingFace?.())m.fitExpressions=true;
      }
      if(m.fullBody||m.guestHands){
        const stats=tstate()?.stats;
        if(stats?.phone?.live && stats.lowerBody?.paired && stats.lowerBody.desktop)m.desktopPose=true;
      }
    }
    if (!settings.mask && L.hostWorldKnown(settings.hostWorld)) {      // HOST WORLDS: the world is the layer behind the host, so the host's own plate is clear
      m.bg = 'transparent'; m.hostWorld = settings.hostWorld;
      if (settings.hostViz) m.hostViz = settings.hostViz; else if (settings.hostVisual) m.hostVisual = settings.hostVisual;
    }
    if (!settings.mask && !KILL.v8) m.hostV8 = { ...settings.v8 };      // HOST BOSS (js/host28/host-boss.js): the fight's switches for a 3D or classic host
    if (settings.mask) {                                  // the Mask instead of a hero: its mode, background, gift sounds, and the stamps of its two files
      const sm = st.srv && st.srv.mask;
      Object.assign(m, { mask: true, maskMode: live.mode, maskBg: settings.maskBg, maskSounds: settings.maskSounds, maskViz: settings.maskViz, maskGifts: sm ? sm.gifts : 0, maskRest: sm ? sm.rest : 0 });
      if (settings.maskStyle !== 'classic') m.maskStyle = settings.maskStyle;      // V9: a style on top of the Mask (no field = the classic Mask)
      if (settings.maskCam) m.maskCam = 'smart';         // V9 SMART CAMERA: the camera that cuts with the music (no field = the Mask's own camera)
      if (settings.hypeStyle !== 'nebula') m.hypeStyle = settings.hypeStyle;       // V9 HYPE: the ranks' look (no field = Aura to Nebula)
      if (settings.camMode) { m.camMode = true; if (L.camAlignSet(settings.camAlign)) m.camAlign = L.cleanCamAlign(settings.camAlign); if (live.camShow) m.camShow = live.camShow; Object.assign(m, window.RVCameraDesk?.onAir?.()); if (settings.groupCam) m.groupCam = true; }      // V9 CAMERA MODE (no field = the Mask as before)
      if (settings.eyeColor && settings.eyeColor !== 'natural' && (settings.camMode || ['static', 'spiral'].includes(settings.eyeColor))) m.eyeColor = settings.eyeColor;      // FACE CAM EYE COLOR (js/host28/face-desk.js; no field = his own eyes)
      if (settings.maskColour && !KILL.colour) { m.maskColour = settings.maskColour; if (!settings.maskColourMusic) m.maskColourMusic = false; }
      if (!KILL.v8) m.v8 = { ...settings.v8 };            // V8: the puppet show's switches (no field = the avatar page draws the V7 Mask)
      if (L.v9Shows('galaxy')) m.galaxy = { ...settings.galaxy };      // V9 GALAXY: the Galaxy card (nothing of it is drawn until his key calls it up)
      if (settings.handFx) {                             // V9 HANDS IN THE SHOW: the hand effect between his hands (no field = off, as before)
        m.handFx = true;
        if (settings.handFxKind === 'particle') m.handFxKind = 'particle';      // DEC 9 HANDS v2: the fallback (no field = the hand powers)
        else if (HANDS.card || (show31 && !customHands && ['fire','flow','space'].includes(handMode))) { m.handPowers = {...(HANDS.card?.map?.()||{}), mode:handMode, performance:handMode === 'fire' && !customHands, rave:false, glove:'crimson', gloveDrop:false}; if (HANDS.test) m.handTest = { ...HANDS.test }; }      // the Hands card's map, its last Test press
      }
      if (window.VTShowTab) window.VTShowTab.fields(m);      // SHOW TAB (js/v9/show-tab.js): its extras' switches (Crowd powers); off = no field
      if (m.magicAuto && !settings.camMode && !MAGIC.faceMovesOff) m.faceMoves = true;      // SHOW 3.1 MAGIC AUTO: the Mask's face moves (wink, brows, smile, puff, tongue, NOPE / APPROVED) are armed
      if (window.VTCamHandsCard) window.VTCamHandsCard.fields(m);      // DEC 9 CAMERA HANDS (js/v9/camhands-card.js): the five switches, only in camera mode and only while one is on
      if (window.VTFaceCamCard) window.VTFaceCamCard.fields(m);      // DEC 11 FACE CAM (js/v9/facecam-card.js): his face gestures on his real camera, only in camera mode and only while it is on
      if (window.VTJourneyCard) window.VTJourneyCard.fields(m);      // >>> V9 JOURNEY (js/v9-journey-deck.js): what he pressed on the Journey pads (never pressed = no field) <<<
    }
    if (EXT) EXT.fields(m, settings, live);                // One local sign across all hosts, web overlay only with the Mask.
    const measuring=window.VTShowTab?.fitting?.()===true;
    if(measuring||window.VTShowTab?.rehearsing?.()){
      m.fitHands=true;
      if(show31){m.mochiPickup=false;if(m.hostHandMode==='off'){delete m.guestHands;delete m.hostHandMode;}}
    }
    if(fitting&&window.RVPhoneFit?.wantsWrists?.())m.fitWrists=true;
    // Latch the selected hand camera for this measurement. Never fill in
    // missing desktop palms with a phone sample halfway through a hold.
    if(!measuring)st.fitDesktopAt=undefined;
    else if(st.fitDesktopAt===undefined)st.fitDesktopAt=window.RVHostCheck?.desktopHands?.()
      ? performance.timeOrigin+performance.now() : 0;
    if(st.fitDesktopAt)m.fitDesktopAt=st.fitDesktopAt;
    // Private camera check only. Ask the existing pose worker for floor
    // evidence, even before the portrait is on. No hands or effects are armed.
    if(fitting&&!m.on&&(window.RVHostCheck?.active?.()||window.RVFitGuide?.floor?.())&&
       (window.RVHostCheck.desktopHands?.()||window.RVHostCheck.phoneBody?.())){
      const n=m.character==='cat07'?'07':'15';
      if(settings['fullBody'+n]===true){
        m.posture=window.VTShowTab?.posture?.(n)||'auto';
        if(m.posture!=='seated')m.fitFloor=true;
      }
    }
    window.RVCardDesk?.fields(m);
    window.RVReviewBoard?.fields(m);
    if(show31&&m.on&&!m.fitHands&&!m.fitFloor&&!m.fitWrists&&!m.fitExpressions&&
       handHeld===null&&!handsSetupOpen()&&settings.handFx&&settings.handFxKind==='powers'&&
       !customHands&&['flow','fire','space'].includes(handMode)&&
       (m.mask?m.handFx&&m.handPowers?.mode===handMode:m.guestHands&&m.hostHandMode===handMode)){
      m.drawSpells=true;
      window.RVSpellDesk?.fields?.(m);
    }
    if (m.groupCam) { const out = cast?.safe?.(m) || m; return L.isGroupCam(out) ? L.groupMessage(out) : out; }      // GROUP CAMERA: nothing that needs a face or a hand ever leaves this page
    return cast?.safe(m) || m;
  };
  // Camera and four distinct masks share the old 'mask' placement key.
  // Invalidate both the cached image and outstanding decoders on a cut.
  function deskSelection(){
    if(!fitting || !show31)return '';
    const key=!live.on?'off':!settings.mask?who():settings.camMode?'camera':'mask:'+ (settings.maskStyle||'classic');
    const now=Date.now();
    if(st.deskKey!==key || now<st.deskSince || now<st.deskDraw){
      st.deskKey=key; st.deskSince=now; st.deskDraw=0; st.deskVerified=null; st.ackFps=0;
      st.pvDecoded=st.pvCount||0;
      st.pvImg=st.pvWho=null; st.pvAt=st.ackAt=-1e9;
    }
    return key;
  }
  // Private desk indicators only. Keep the raw status for diagnostics, but
  // never let a later heartbeat borrow an earlier picture's verification.
  // The Hands label only. The phone now and then sends one reading without a hand although it is there. The label keeps
  // the last count for a moment and counts each dropout for the show log. Magic and grabbing never read this.
  function handHold(){
    const KEEP=900;let kept=0,seenAt=-Infinity,out=false,brief=0,long=0;
    return {
      show(n,now){
        if(!Number.isInteger(n)){kept=0;out=false;return 0;}
        if(n>=kept){if(out&&n>0)brief++;out=false;kept=n;seenAt=now;return n;}
        out=true;if(now-seenAt<KEEP)return kept;
        long++;out=false;kept=n;seenAt=now;return n;
      },
      report:()=>({brief,long}),
    };
  }
  const handLabel=handHold();
  const handsShown=n=>handLabel.show(n,performance.now());
  function handDrops(){
    const p=T()?.stats?.phone,num=x=>Number.isFinite(x)?Math.round(x*10)/10:null;
    return {...handLabel.report(),phone:!!p?.live,handsPerSec:num(p?.handFps),facesPerSec:num(p?.faceFps),
      phoneSaver:p?.saver===true,phoneHeat:num(p?.heatLevel)};
  }
  function deskTracking(ack,stats) {
    if(!show31||!fitting)return null;
    const now=performance.now(),age=now-st.ackAt,elapsed=Date.now()-st.deskDraw;
    const key=!settings.mask?who():settings.camMode?'camera':'mask:'+(settings.maskStyle||'classic');
    const ready=!!(live.on&&st.relay&&ack&&ack===st.deskVerified&&key===st.deskKey&&
      age>=0&&age<2400&&elapsed>=0&&elapsed<2400);
    const lag=performance.timeOrigin+now-stats?.now;
    const fresh=!!(stats?.relay!==false&&lag>=-2&&lag<1400&&stats.lastFrameAgo>=0&&
      stats.lastFrameAgo+lag<(stats.phone?.live?1100:1420));
    // A stationary expression is valid. A mask rendering an idle pose
    // without new face measurements is still a picture, but isn't tracking.
    const current=ready&&fresh&&age<1400&&elapsed<1400;
    const face=!!(current&&stats.faceFound&&(!settings.mask||
      (settings.camMode?ack.cameraFx?.tracking===true:ack.faceHz>0)));
    const hands=current&&Number.isInteger(ack.trackedHands)?ack.trackedHands:0;
    // GROUP CAMERA: nobody is scanned. What counts is that the camera picture itself is on the show.
    if(settings.mask&&settings.camMode&&settings.groupCam){
      const shown=ready&&['camera','phone'].includes(ack.cameraFx?.source);
      return {ready:shown,fresh:shown||window.RVHostCheck?.groupReady?.()===true,current:shown&&age<1400&&elapsed<1400,face:false,hands:0,group:true};
    }
    return {ready,fresh,current,face,hands};
  }
  const sendAvatar = () => {
    if (!panel.active) return;   // a delayed picker or drag callback may outlive its board's turn
    deskSelection();
    const m=avatarMessage();
    // The overlay's H shortcut can change the automatic source without a full panel render.
    renderHypeBar();
    // The embedded tracker has no separate body switch. A stored face-only
    // setting must not silently disable an explicitly requested fit or pose.
    // Physical tracking is a part of these two rigs. Flow and Fire arm
    // powers independently. Off still lets the host wave and point.
    // The hand-effects switch silences gestures. All four actors still follow real hands.
    const fittedHands=m.on&&!m.mask&&['cat07','hatter15','ryo','melanie'].includes(m.character);
    const group = L.isGroupCam(m), reader = T();
    if (st.rested && !group && st.applied.startsWith('window|')) st.applied = '';      // its capture ended with the rest: set up again
    st.rested = group;
    reader?.rest?.(group);                                // GROUP CAMERA: the face, hand and body readers are stopped, not only ignored
    if (group) { reader?.requestPose?.(false); send(m); return; }
    reader?.requestPose?.(!!fittedHands || L.wantsMaskHands?.(m)===true || m.fitHands===true || m.fitFloor===true || m.fitWrists===true || !!(m.on&&(m.fullBody||m.guestHands||m.handFx||m.mochiPickup)));
    send(m);
  };
  function cueDance(cue,nonce,at) {
    if (!panel.active || !adopted || !live.on || settings.mask || socket?.readyState!==1 ||
        !['cat07','hatter15'].includes(settings.character) || socket.bufferedAmount>65536) return false;
    try { send({t:'host-dance',character:settings.character,cue,nonce,at}); return true; }
    catch { return false; }
  }
  const sendHands = () => send({ t: 'hands-line', on: settings.handsLine });
  // A world that changes by itself (Run my show, Auto worlds, the venue timer) is no pick of the host: the picture is told so
  // (js/showpack/page.js hostLook), and it then ends neither the black of the Outro nor Transform. The next press of the host takes the mark away.
  let autoNow = false;
  const ownPick = () => { if (!autoNow) live.autoLook = false; };
  function byItself(fn) {
    autoNow = live.autoLook = true;
    try { return fn(); } finally { autoNow = false; }
  }
  function claim() { ownPick();
    if (panel.active) return;
    panel.active = true; panel.since = Date.now(); panel.turn++;
    window.RVTimerDesk?.control?.(true);
    announce();
    if (adopted) { sendAvatar(); sendHands(); }
    if (st.relay) poll();
    render();
  }
  function onPanel(m) {
    if (!m || m.id === panel.id) return;
    if (m.hello) { if (panel.active) announce(); return; }
    panel.otherAt = performance.now();
    const since = Number(m.since) || 0;
    if (panel.active && (since > panel.since || (since === panel.since && String(m.id) > panel.id))) {
      panel.active = false; panel.turn++;
      window.RVTimerDesk?.control?.(false);
      render();
    }
    else if (panel.active) announce();
  }
  function connect() {
    retry = null;
    try { socket = new WebSocket('ws://' + location.host + '/ws?hostBoard=1'); } catch (e) { socket = null; cast?.drop(); retry = setTimeout(connect, 1500); return; }
    socket.onopen = () => {
      st.relay = true; adopted = false;
      const mine = socket, helloAt = performance.now();
      send({ t: 'panel', id: panel.id, hello: true });
      setTimeout(() => {                                   // Leave an answering board in charge until the host acts here.
        if (socket !== mine) return;
        adopted = true;
        if (panel.active) { announce(); sendAvatar(); sendHands(); }
        else if (panel.otherAt < helloAt) claim();
        else render();
      }, 350);
    };
    socket.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'cast-session') { cast?.accept(m); return; }
      // (only this socket hears the stage when host access is on: the board of the Outro learns here that the picture is black)
      if (m.t === 'v9-showpack-ack' || m.t === 'avatar-hello') { window.VTShowPackBoard?.live?.hear?.(m); return; }
      if(m.t==='v8-show'||m.t==='mask-event')window.RVReviewBoard?.observe(m);
      if(m.t==='v8-show'||m.t==='mask-event')window.RVGradingDesk?.observe?.(m);   // 19 Dec: the desk's HYPE meter
      if (m.t === 'v8-hands') {
        if(st.fitDesktopAt||m.fitDesktopAt){
          const age=performance.timeOrigin+performance.now()-m.at;
          if(!st.fitDesktopAt||m.fitDesktopAt!==st.fitDesktopAt||!window.RVHostCheck?.desktopHands?.()||
            !Number.isFinite(m.at)||m.at<st.fitDesktopAt||age< -1||age>340)return;
        }
        window.VTShowTab?.handSample?.(m); return;
      }
      if (m.t === 'camera-menu') { window.VTShowTab?.cameraMenu?.(m); return; }
      if (m.t === 'avatar-ack') {
        if (m.mask?.rv27||m.rv27) window.rv27Report?.accept(m.mask?.rv27||m.rv27);
        // with the Mask chosen only an answer about the Mask counts (and the other way round)
        const native=!settings.mask&&['cat07','hatter15'].includes(settings.character);
        const current=settings.mask?!!m.mask:!m.mask&&m.character===settings.character;
        if(settings.mask&&m.mask?.stageLook&&live.on&&m.mask.stageLook!==(settings.camMode?'camera':'mask:'+(settings.maskStyle||'classic')))return;
        if(!current)return;
        const presenting=show31&&fitting&&settings.mask&&!settings.camMode&&m.mask?.prepare?.presenting===true&&
          m.mask.prepare.step==='live'&&m.mask.stageLook==='mask:'+(settings.maskStyle||'classic');
        const drawn=settings.mask?m.mask.ok!==false&&!!m.mask.cam?.on===!!settings.camMode&&m.mask.drawn&&(!m.mask.prepare||m.mask.prepare.moving||presenting):
          native?m.ready===true&&m.hostModel==='ready':m.ready!==false;
        const desk=deskSelection(), exposure=m.deskFrameAt;
        const frameOK=()=>!desk || (desk===deskSelection() && live.on && m.on && drawn &&
          Number.isFinite(exposure) && exposure>0 && exposure>=st.deskSince && exposure>=st.deskDraw &&
          exposure<=Date.now() && Date.now()-exposure<2600);
        const verified=frameOK();
        if(desk) {
          st.deskVerified=verified?(m.mask||m):null;
          // A rejected thumbnail cannot rewrite the last measured FPS.
          if(!verified&&!m.pv)st.ackAt=-1e9;
        }
        const pictureTime=()=>performance.now()-(desk?Date.now()-exposure:0);
        window.RVTimerDesk?.picture(m,drawn&&live.on&&verified);
        if(m.on&&live.on&&drawn&&verified){st.ackAt=pictureTime();if(desk)st.deskDraw=exposure;}
        else if(native)st.ackAt=-1e9;
        // TRACK GUARD: the avatar page's tracking health, on the desk page too (window.RVTrackHealth + 'rv-track-health')
        if (m.track && typeof m.track === 'object') { const o = window.RVTrackHealth, n = m.track; window.RVTrackHealth = n; if (!o || o.face !== n.face || o.hands !== n.hands || o.body !== n.body || o.feed !== n.feed || o.reconnecting !== n.reconnecting) { try { window.dispatchEvent(new CustomEvent('rv-track-health', { detail: n })); } catch (e) { /* no listener */ } } }
        if ((!desk || verified) && Number.isFinite(m.fps)) st.ackFps = m.fps;      // V9 DECK: the avatar page's frames a second (the deck's status bar)
        if (m.mask && typeof m.mask === 'object') { st.maskAck = m.mask; st.maskAckAt = performance.now(); mslReconcile(); try { songNextRelay(); } catch (e) { /* the next answer */ } }      // (V9 GIFT MISSILES: the page's switch and volume made his again when they differ)
        else { st.heroAck = m; st.heroAckAt = performance.now(); mslReconcile(); if(window.__vt)window.RVDancePads?.paint(window.__vt); }
        // V7: the small picture of what OBS shows (a tiny JPEG made by the avatar page on this PC)
        if (verified && (!native||drawn) && typeof m.pv === 'string' && m.pv.length < 80000 && m.pv.startsWith('data:image/jpeg;base64,')) {
          const im=new Image(), of=who(), seq=st.pvCount=(st.pvCount||0)+1;
          // Only a newly drawn Mask frame can enter the private monitor.
          // The same 'mask' character key is also used by Camera mode.
          const frame=settings.mask && !settings.camMode && !m.mask.cam?.on && m.ready===true && m.on && drawn &&
            {at:m.at, style:m.mask.styleStats?.style, bg:m.mask.bg, mode:m.mask.mode};
          im.onload=()=>{
            if(who()!==of || seq<=(st.pvDecoded||0) || !frameOK())return;
            st.pvDecoded=seq; st.pvImg=im; st.pvAt=pictureTime(); st.pvWho=of;st.pvDesk=desk;
            if(fitting)window.RVLiveDesk?.picture?.();
            if(frame && !settings.camMode)window.RVMonitor?.mask?.picture(im,seq,frame);
          };
          im.src=m.pv;
        }
      }
      else if (m.t === 'panel') onPanel(m);
      else if (m.t === 'avatar') {
        const a = L.readAvatarMessage(m);
        if (!a) return;
        live.on = a.on;
        // Before this page is in charge the message is the newest state the server kept (this page was reloaded mid-show,
        // e.g. its window restarted): it is taken over whole, so an ON stays ON. Later: the v2 control page in charge,
        // or the server switching OFF.
        if (!adopted || !panel.active) {
          settings.character = a.character; if (!a.hostWorld) settings.bg = a.bg; if (!a.mask) { settings.hostWorld = a.hostWorld || ''; settings.hostViz = a.hostViz || ''; settings.hostVisual = a.hostVisual || ''; } if(!fitting){settings.mirror = a.mirror;settings.eyes = a.eyes !== false;}
          settings.faceTf = a.faceTf || L.faceTfOffered()[0]; settings.faceTfBeat = a.faceTfBeat === true;      // V9 TRANSFORMS
          settings.mask = a.mask === true;
          if (a.hypeBar) settings.hypeBar = a.hypeBar; // older controls omit this preference
          if (!KILL.place) settings.place[who()] = L.cleanPlace({ zoom: a.zoom, x: a.offsetX || 0, y: a.offsetY }, settings.mask ? 'mask' : 'hero');   // (?place=0 never saves "home" over his place)
          settings.shuffle = !!a.shuffle; if (a.shuffle) settings.shuffleAmount = a.shuffle;
          if (a.mask && a.v8) settings.v8 = L.cleanV8(a.v8);
          if (EXT) EXT.adopt(a, live);                      // a sign the host hid stays hidden after a reload
          if (a.mask) { settings.maskBg = a.maskBg; settings.maskSounds = a.maskSounds; settings.maskViz = a.maskViz; settings.maskStyle = a.maskStyle || 'classic'; settings.maskCam = a.maskCam === 'smart'; settings.camMode = a.camMode === true; settings.groupCam = a.groupCam === true; if (settings.camMode && !settings.groupCam) settings.eyeColor = a.eyeColor || 'natural'; if (a.camAlign) settings.camAlign = L.cleanCamAlign(a.camAlign); settings.hypeStyle = a.hypeStyle || 'nebula'; live.mode = a.maskMode; settings.maskColour = a.maskColour || ''; settings.maskColourMusic = a.maskColourMusic !== false; }
          save();
        }
        render();
      } else if (m.t === 'hands-line' && !panel.active) { settings.handsLine = m.on === true; save(); render(); }
      else if (EXT) EXT.message(m);                         // V9: LIVE Link's keys for the show sign and the live overlay
    };
    socket.onclose = () => {
      st.relay = false;
      if(show31&&fitting){st.deskVerified=null;st.deskKey='';st.ackAt=-1e9;st.ackFps=0;}
      socket = null; cast?.drop(); window.RVTimerDesk?.lost(); if (!retry) retry = setTimeout(connect, 1000);
    };
    socket.onerror = () => { try { socket && socket.close(); } catch (e) { /* closing */ } };
  }

  // ------------------------------------------------------------------ actions
  function setOn(on) { claim(); if (!!on !== live.on) st.ackAt = -1e9; live.on = !!on; if (live.on) touchCard(); sendAvatar(); render(); }   // (ON: a fresh small picture for a few seconds)
  function setCharacter(id) {
    if (id === 'mask' || L.isCharacter(id)) clearHostRest();
    if (id === 'mask' || (L.isCharacter(id) && id !== 'ryo')) st.castFallback = false;
    if (id === 'mask' || L.isCharacter(id)) forgetCastWanted();
    if ((id==='mask'||L.isCharacter(id)) && id!==who()) {
      st.ackAt=st.heroAckAt=st.maskAckAt=-1e9;
      st.heroAck=st.maskAck=null;
    }
    if (id === 'mask') { claim(); settings.mask = true; leaveFaceCam(); live.mode = 'face'; save(); touchCard(); sendAvatar(); render(); loadGifts(); return; }
    if (!L.isCharacter(id)) return;
    claim(); settings.character = id; settings.mask = false; settings.camMode = false; settings.groupCam = false; save(); touchCard(); sendAvatar(); render();
  }
  // ------------------------------------------------------------------ the Mask: Visualizer / Face, background, sounds, the test buttons, the gift list
  // (V7: `picked()` = while shuffle runs, a look he chooses himself is shown at once; shuffle goes on from there)
  const picked = () => { if (shuffleOn()) { live.pick++; st.pickAt = performance.now(); } };
  function setMode(mode) { if (!settings.mask) return; claim(); live.mode = mode === 'visualizer' ? 'visualizer' : 'face'; picked(); sendAvatar(); render(); }
  function setMaskBg(bg) { if (bg === RESTED) bg = 'foundry3d'; if (!L.maskBgKnown(bg)) return; claim(); settings.maskBg = bg; picked(); save(); sendAvatar(); render(); }
  /** V9: the Mask's style (Classic, Reactiv Core ...). The avatar page transforms into it; it is his own pick and shuffle never changes it. */
  function setMaskStyle(s) { if (!L.maskStylesOffered().includes(s)) return; forgetCastWanted(); claim(); settings.maskStyle = s; leaveFaceCam(); if (live.mode === 'visualizer') { live.mode = 'face'; st.ackAt = st.maskAckAt = -1e9; st.maskAck = null; picked(); } save(); sendAvatar(); render(); }
  // SHOW 3.1 FACECAM FIX (12-19 playtest): camera mode is saved and survived a Mask / Mad Hatter pick, so a picked Mask stayed
  // see-through (Face Cam) and never drew or tracked his face. Picking the Mask or a Mask look = the Mask. FACE CAM turns it on again.
  function leaveFaceCam() { if (settings.camMode) { settings.camMode = settings.groupCam = false; st.ackAt = -1e9; } }
  let stylesShown = false;
  function renderMaskStyles() {
    const box = $('maskStyles'); if (!box) return;
    if (!stylesShown) {
      stylesShown = true;
      for (const s of L.maskStylesOffered()) {
        const b = document.createElement('button');
        b.className = 'opt'; b.dataset.style = s; b.textContent = MASK.style[s] || MASK.cableStyle[s] || s; b.style.background = MASK.styleSwatch[s] || MASK.cableSwatch[s] || '#120d0b';
        b.addEventListener('click', () => { setMaskStyle(s); b.blur(); });
        box.appendChild(b);
      }
    }
    // V9 INTEGRATION: one style (classic alone) = nothing to pick: the row and its heading are not shown
    const none = box.children.length < 2; box.style.display = none ? 'none' : ''; if (box.previousElementSibling) box.previousElementSibling.style.display = none ? 'none' : '';
    for (const b of box.children) b.classList.toggle('sel', b.dataset.style === settings.maskStyle);
  }
  /** V9 TRANSFORMS: what a change of face plays (his own pick; shuffle never changes it), and whether it lands on the beat */
  const FACE_TF_LABEL = { scan: 'Scan line', embers: 'Embers', shatter: 'Shatter', portal: 'Portal' };
  const FACE_TF_SWATCH = {
    scan: 'linear-gradient(180deg, #120d0b 0%, #1d0c0b 44%, #b0142a 48.5%, #fff0e8 50%, #b0142a 51.5%, #3a0f17 56%, #120d0b 100%)',
    embers: 'radial-gradient(circle at 30% 60%, #ffb23a 0 3%, transparent 4%), radial-gradient(circle at 62% 38%, #ff5a2a 0 2.5%, transparent 3.5%), radial-gradient(circle at 75% 70%, #ffd27a 0 2%, transparent 3%), radial-gradient(circle at 50% 80%, #6e0d1d 0%, #120d0b 70%)',
    shatter: 'linear-gradient(118deg, #241311 0 30%, #ff3b57 30.5% 31.5%, #2e1714 32% 58%, #ffb23a 58.5% 59.3%, #1a0f0d 60% 100%)',
    portal: 'radial-gradient(circle at 50% 50%, #3a0f17 0 22%, #fff0e8 25%, #ff2a44 28%, #6e0d1d 36%, #120d0b 62%)',
  };
  function setFaceTf(k) { if (!L.faceTfOffered().includes(k)) return; claim(); settings.faceTf = k; save(); sendAvatar(); render(); }
  function setFaceTfBeat(v) { claim(); settings.faceTfBeat = !!v; save(); sendAvatar(); render(); }
  let faceTfShown = false;
  function renderFaceTf() {
    const box = $('faceTfs'); if (!box) return;
    if (!faceTfShown) {
      faceTfShown = true;
      for (const k of L.faceTfOffered()) {
        const b = document.createElement('button');
        b.className = 'opt'; b.dataset.tf = k; b.textContent = FACE_TF_LABEL[k] || k; b.style.background = FACE_TF_SWATCH[k] || '#120d0b';
        b.addEventListener('click', () => { setFaceTf(k); b.blur(); });
        box.appendChild(b);
      }
      const sw = $('faceTfBeat'); if (sw) sw.addEventListener('click', () => { setFaceTfBeat(!settings.faceTfBeat); sw.blur(); });
    }
    // one transform (the scan line alone) = nothing to pick: the row and its heading are not shown, the beat switch stays
    const none = box.children.length < 2; box.style.display = none ? 'none' : ''; if (box.previousElementSibling) box.previousElementSibling.style.display = none ? 'none' : '';
    for (const b of box.children) b.classList.toggle('sel', b.dataset.tf === settings.faceTf);
    const sw = $('faceTfBeat'); if (sw) sw.classList.toggle('sel', settings.faceTfBeat);
  }
  // One choice follows the host through camera and character changes. Never alter their URL or OBS sources.
  const hypeBarControls = new Set();
  function bindHypeBar(select) {
    if (!select || hypeBarControls.has(select)) return;
    hypeBarControls.add(select);
    select.addEventListener('change', () => {
      const choice = select.value;
      if (!L.HYPE_BARS.includes(choice) || settings.hypeBar === choice) return;
      claim(); if (choice === 'off') settings.hypeBarWas = settings.hypeBar; settings.hypeBar = choice; save(); sendAvatar();
    });
    renderHypeBar();
  }
  function renderHypeBar() {
    const mode = settings.hypeBar;
    const configured = !!(EXT && settings.overlay.url);
    const web = configured && settings.mask && settings.overlay.on && live.overlayShow !== false;
    const source = mode === 'off' ? 'Off' : mode === 'external' ? 'Your OBS bar' : mode === 'auto' && web ? 'Web overlay' : 'Highlights';
    const labels = { auto: web ? 'Auto · Web overlay' : 'Auto · Song highlights', external: 'Use my OBS bar', stage: 'Built-in highlights', off: 'Off' };
    const hint = (mode === 'off' ? 'No hype bar and no flames around you.' : mode === 'external' ? 'The built-in bar is off. Keep your own bar visible in OBS.'
      : mode === 'stage' ? 'Hype pops up at key moments, then fades. Check that your web overlay has no bar of its own.'
      : web ? 'Auto leaves room for your web overlay. If the page has no bar, choose Built-in highlights.'
      : 'Hype appears at key moments and fades between them. If OBS has its own bar, choose Use my OBS bar.')
      + ' Your sign video is separate.';
    for (const select of hypeBarControls) {
      // Leave the menu alone during heartbeats, including while the host is choosing.
      const key = labels.auto + (configured || mode === 'stage' ? '+stage' : '');
      if (select.dataset.sources !== key) {
        select.dataset.sources = key;
        select.replaceChildren();
        for (const id of L.HYPE_BARS) {
          if (id === 'stage' && !configured && mode !== 'stage') continue;
          const option = document.createElement('option');
          option.value = id; option.textContent = labels[id]; select.appendChild(option);
        }
      }
      if (select.value !== mode) select.value = mode;
      const note = $(select.id+'Hint');
      if (note && note.textContent !== hint) note.textContent = hint;
    }
    const badge = $('rvHypeBarSource');
    if (badge && badge.textContent !== source) badge.textContent = source;
  }
  bindHypeBar($('hypeBar'));
  /** V9 HYPE: the look of the hype-bar ranks (Aura to Nebula is the show's own; Classic = the old ladder). His own pick; shuffle never changes it. */
  function setHypeStyle(s) { if (!L.HYPE_STYLES.includes(s)) return; claim(); settings.hypeStyle = s; hypeSentAt = performance.now(); save(); sendAvatar(); render(); }
  let hypeShown = false, hypeSentAt = performance.now();      // (hypeSentAt: an answer of the avatar page from before the pick could reach it is not believed)
  function renderHypeStyles() {
    const box = $('hypeStyles'); if (!box) return;
    if (!hypeShown) {
      hypeShown = true;
      for (const s of L.HYPE_STYLES) {
        const b = document.createElement('button');
        b.className = 'opt'; b.dataset.style = s; b.textContent = MASK.hype[s] || s; b.style.background = MASK.hypeSwatch[s] || '#120d0b';
        b.addEventListener('click', () => { setHypeStyle(s); b.blur(); });
        box.appendChild(b);
      }
    }
    for (const b of box.children) b.classList.toggle('sel', b.dataset.style === settings.hypeStyle);
    // what the avatar page says is REALLY drawing: a look that could not start there (its graphics card would not take it) is said, not hidden
    const k = st.maskAck, real = live.on && settings.mask && k ? L.hypeMismatch({ picked: settings.hypeStyle, ackHype: k.hype, ackAt: st.maskAckAt, sentAt: hypeSentAt, now: performance.now() }) : '', note = $('hypeNote');
    const off = !!real;
    for (const b of box.children) b.classList.toggle('now', off && b.dataset.style === real);
    if (note) { note.hidden = !off; if (off) note.textContent = MASK.hype[settings.hypeStyle] + ' could not start on this PC. The Mask is drawing ' + MASK.hype[real] + '.'; }
  }
  // ------------------------------------------------------------------ V9 CAMERA MODE (V9-PHASE2-SHOW.md item 1)
  // One switch: the Mask's face and background fade away, his real camera shows, and gifts / taps / chat / missiles land on
  // Align temporarily displays registration marks on stream. The move,
  // size and flip buttons show the marks again and save the placement.
  function setCamMode(on) { claim(); if(settings.camMode!==!!on||settings.groupCam)st.ackAt=-1e9; settings.camMode = !!on; settings.groupCam = false; save(); sendAvatar(); render(); }
  // GROUP CAMERA: two or more people in one picture. The camera is shown as it is, the whole show stays on top, and nobody is
  // scanned (the tracker rests). The same press again goes back to what was there before it.
  const groupOn = () => settings.mask && settings.camMode && settings.groupCam;
  function setGroupCam(on) {
    on = !!on; if (groupOn() === on) return true;
    if (on) {
      settings.groupFrom = settings.mask ? (settings.camMode ? 'camera' : 'mask:' + settings.maskStyle) : settings.character;
      // A host's own mask waits for its website permission. Nobody in Group camera wears it, so a late answer must never take the two of them off the show.
      if (window.RVCast?.ids?.includes(settings.maskStyle)) settings.maskStyle = 'classic';
      clearHostRest(); forgetCastWanted(); st.castFallback = false; claim();
      settings.mask = settings.camMode = settings.groupCam = true; live.mode = 'face';
      st.ackAt = st.heroAckAt = st.maskAckAt = -1e9; st.heroAck = st.maskAck = null;
      save(); touchCard(); sendAvatar(); render(); loadGifts();
      return true;
    }
    const from = settings.groupFrom; settings.groupFrom = '';
    if (L.isCharacter(from)) setCharacter(from); else { setCamMode(!from.startsWith('mask')); if (from.startsWith('mask:')) setMaskStyle(from.slice(5)); }
    return true;
  }
  function camAlignDo(what) {
    const a = L.cleanCamAlign(settings.camAlign), step = 0.005;
    if (what === 'left') a.dx -= step; else if (what === 'right') a.dx += step; else if (what === 'up') a.dy -= step; else if (what === 'down') a.dy += step;
    else if (what === 'smaller') a.zoom /= 1.02; else if (what === 'bigger') a.zoom *= 1.02; else if (what === 'flip') a.flip = !a.flip;
    else if (what === 'namesUp') a.names -= 0.03; else if (what === 'namesDown') a.names += 0.03;
    else if (what === 'reset') Object.assign(a, L.CAM_ALIGN_HOME);
    claim(); settings.camAlign = L.cleanCamAlign(a); live.camShow = (live.camShow || 0) + 1; save(); sendAvatar(); render();
  }
  function renderCam() {
    const sw = $('camMode'); if (!sw) return;
    sw.classList.toggle('sel', !!settings.camMode && !settings.groupCam); $('camAlign').hidden = !settings.camMode || settings.groupCam;
    const fl = document.querySelector('#camAlignRow [data-cam="flip"]'); if (fl) fl.classList.toggle('sel', !!(settings.camAlign && settings.camAlign.flip));
  }
  if ($('camMode')) {
    $('camMode').addEventListener('click', () => { setCamMode(!settings.camMode); $('camMode').blur(); });
    for (const b of document.querySelectorAll('#camAlignRow [data-cam]')) b.addEventListener('click', () => { camAlignDo(b.dataset.cam); b.blur(); });
  }
  function setMaskViz(v) { if (!L.MASK_VISUALIZERS.includes(v)) return; claim(); settings.maskViz = v; picked(); save(); sendAvatar(); render(); }
  // ------------------------------------------------------------------ V7: where it sits, the Mask's colour, shuffle to the beat
  let placeSendAt = 0, placeTimer = null;
  /** move / size the picked character (each of the three keeps its own). The OBS picture follows at once (at most 30 messages a second). */
  function setPlace(p, quiet) {
    if (KILL.place) return;
    claim();
    settings.place[who()] = L.cleanPlace({ ...placeNow(), ...p }, settings.mask ? 'mask' : 'hero');
    touchCard();
    save();
    const now = performance.now();
    clearTimeout(placeTimer);
    if (now - placeSendAt >= 33) { placeSendAt = now; sendAvatar(); } else placeTimer = setTimeout(() => { placeSendAt = performance.now(); sendAvatar(); }, 34);
    if (!quiet) render(); else renderPlace();
  }
  function resetPlace() { setPlace({ zoom: 1, x: 0, y: 0 }); }
  /** '' = Auto, or '#rrggbb' */
  function setMaskColour(hex) { claim(); settings.maskColour = L.cleanHex(hex); save(); sendAvatar(); render(); try { if (typeof window.__vtColourPick === 'function') window.__vtColourPick(settings.maskColour); } catch (e) { /* the deck's own */ } }      // (DEC 9: the deck hears every pick, also of the colour that is already kept: a colour picked after a theme goes on the Mask)
  function setColourMusic(on) { claim(); settings.maskColourMusic = !!on; save(); sendAvatar(); render(); }
  function setShuffle(on, amount) {
    claim();
    settings.shuffle = !!on; if (L.SHUFFLE_LEVELS.includes(amount)) settings.shuffleAmount = amount;
    live.pick = 0; save(); sendAvatar(); render();
  }
  /** what shows right now: while shuffle runs the avatar page says so (it changes the look by itself), else his own picks */
  function shown() {
    const fresh = (at) => performance.now() - (at || -1e9) < 3500, held = performance.now() - (st.pickAt || -1e9) < 1500;   // right after his own pick: his pick
    const out = { mode: live.mode, maskBg: settings.maskBg, viz: settings.maskViz, bg: settings.bg, hostWorld: settings.mask ? '' : settings.hostWorld, hostViz: settings.mask ? '' : settings.hostViz, hostVisual: settings.mask ? '' : settings.hostVisual, bpm: 0, running: false };
    if (!shuffleOn() || !live.on) return out;
    if (settings.mask) { const k = st.maskAck; if (k && k.shuffle && fresh(st.maskAckAt)) { out.running = true; out.bpm = k.bpm || 0; if (k.look && !held) { out.mode = k.look.mode === 'visualizer' ? 'visualizer' : 'face'; if (L.maskBgKnown(k.look.bg)) out.maskBg = k.look.bg; if (L.MASK_VISUALIZERS.includes(k.look.viz)) out.viz = k.look.viz; } } }
    else { const k = st.heroAck; if (k && k.shuffle && fresh(st.heroAckAt)) { out.running = true; out.bpm = k.bpm || 0; if (k.look && !held && L.BACKGROUNDS.includes(k.look.bg)) out.bg = k.look.bg; } }
    return out;
  }
  function setGiftSounds(on) { claim(); settings.maskSounds = !!on; save(); sendAvatar(); render(); }
  // the Mask's backgrounds: the full known list from the start (js/logic.js); once the mask itself has told its own
  // (stats().backgrounds, by the avatar page in OBS), that one. Only names this page knows how to send are shown.
  let bgsShown = '';
  function renderMaskBgs() {
    // Night Drive is available as a manual pick with the restored city kit.
    const told = st.maskAck && Array.isArray(st.maskAck.bgs) ? st.maskAck.bgs.filter((n) => L.maskBgKnown(n)) : null;
    const list = told && told.length ? told : bgsShown ? bgsShown.split('|') : L.MASK_BACKGROUNDS.slice(), box = $('maskBgs');
    if (!(told && told.length) && !bgsShown) list.push(...L.MASK_WORLDS);      // (V9 BACKGROUNDS: before the Mask has told its own list, the newer ones too)
    if (!list.includes(settings.maskBg) && L.maskBgKnown(settings.maskBg)) list.push(settings.maskBg);      // his saved pick is always there
    if (list.includes(RESTED)) list.splice(list.indexOf(RESTED), 1);
    if (list.join('|') !== bgsShown) {
      bgsShown = list.join('|'); box.textContent = '';
      for (const bg of list) {
        const b = document.createElement('button');
        b.className = 'opt'; b.dataset.bg = bg; b.textContent = MASK.bg[bg] || MASK.worldBg[bg] || (bg.charAt(0).toUpperCase() + bg.slice(1).replace(/-/g, ' '));
        b.style.background = MASK.bgSwatch[bg] || MASK.worldSwatch[bg] || '#120d0b';
        b.addEventListener('click', () => { setMaskBg(bg); b.blur(); });
        box.appendChild(b);
      }
    }
    const cur = shown().maskBg;
    for (const b of box.children) b.classList.toggle('sel', b.dataset.bg === cur);
  }
  // the Visualizer's styles: the full known list from the start (js/logic.js); once the mask has told its own, that one
  let vizShown = '';
  function renderViz() {
    const told = st.maskAck && Array.isArray(st.maskAck.viz) ? st.maskAck.viz.filter((n) => L.MASK_VISUALIZERS.includes(n)) : null;
    const list = told && told.length ? told : vizShown ? vizShown.split('|') : L.MASK_VISUALIZERS.slice(), box = $('maskVizs');
    $('vizBox').hidden = !list || list.length < 2;
    if (!list) return;
    if (list.join('|') !== vizShown) {
      vizShown = list.join('|'); box.textContent = '';
      for (const n of list) {
        const b = document.createElement('button');
        b.className = 'opt'; b.dataset.viz = n; b.textContent = MASK.viz[n] || (n.charAt(0).toUpperCase() + n.slice(1).replace(/-/g, ' '));
        b.addEventListener('click', () => { setMaskViz(n); b.blur(); });
        box.appendChild(b);
      }
    }
    const cur = shown().viz || list[0];
    for (const b of box.children) b.classList.toggle('sel', b.dataset.viz === cur);
  }
  const MASK_ONLY_TRY = { comment: true, boom: true };   // these two do nothing on the heroes: their buttons are hidden while a hero is picked
  async function tryEffect(kind) {
    const r = await post('try', { kind });
    const who = settings.mask ? 'the Mask' : (L.CHARACTERS[settings.character]?.label || 'the selected host');
    // Ryo and Melanie show gifts, likes, a follower and a share; chat (a comment, "boom") shows on the Mask only
    st.tryNote = !(r && r.ok) ? MASK.tryOff : !settings.mask && MASK_ONLY_TRY[kind] ? MASK.tryMaskOnly(W.TRY_LABEL[kind], who) : MASK.trySent(W.TRY_LABEL[kind], who);
    render();
  }
  async function loadGifts() {
    if (st.giftsDirty) return;
    const g = await fetch('/api/vt/gifts', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null);
    if (g && Array.isArray(g.rows)) { st.gifts = g.rows; renderGifts(); }
  }
  /** the rows as the list on the page has them now */
  function giftRows() {
    const rows = [];
    for (const el of $('gifts').children) {
      const effect = el.querySelector('select').value, name = el.querySelector('input[type=text]'), num = el.querySelector('input[type=number]');
      if (name) { if (name.value.trim()) rows.push({ gift: name.value.trim(), effect }); }
      else if (num) rows.push({ upTo: Math.max(0, Math.round(Number(num.value) || 0)), effect });
      else rows.push({ effect });
    }
    return rows;
  }
  function renderGifts() {
    const box = $('gifts');
    box.textContent = '';
    const pickEffect = (value) => {
      const sel = document.createElement('select');
      for (const e of W.EFFECTS) { const o = document.createElement('option'); o.value = e; o.textContent = W.EFFECT_LABEL[e]; sel.appendChild(o); }
      sel.value = value; sel.addEventListener('change', () => { st.giftsDirty = true; });
      return sel;
    };
    for (const r of st.gifts || []) {
      const row = document.createElement('div'); row.className = 'gift';
      if (r.gift) {
        const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 40; inp.value = r.gift; inp.placeholder = MASK.giftName; inp.autocomplete = 'off';
        inp.addEventListener('input', () => { st.giftsDirty = true; });
        const del = document.createElement('button'); del.className = 'plain'; del.textContent = 'x'; del.title = 'Remove';
        del.addEventListener('click', () => { st.giftsDirty = true; row.remove(); });
        row.append(inp, pickEffect(r.effect), del);
      } else if (r.upTo !== undefined) {
        const lab = document.createElement('label'), num = document.createElement('input'); num.type = 'number'; num.min = '0'; num.max = '1000000'; num.value = String(r.upTo);
        num.addEventListener('input', () => { st.giftsDirty = true; });
        lab.append(MASK.upTo, num, MASK.coins);
        row.append(lab, pickEffect(r.effect), document.createElement('span'));
      } else { const sp = document.createElement('span'); sp.textContent = MASK.bigger; row.append(sp, pickEffect(r.effect), document.createElement('span')); }
      box.appendChild(row);
    }
  }
  async function saveGifts(reset) {
    const g = await post('gifts', reset ? { reset: true } : { rows: giftRows() });
    if (g && Array.isArray(g.rows)) {
      st.gifts = g.rows; st.giftsDirty = false; st.giftsNote = reset ? MASK.giftsStandard : MASK.giftsSaved;
      if (st.srv && st.srv.mask && g.rev) st.srv.mask.gifts = g.rev;
      renderGifts(); sendAvatar();
    } else st.giftsNote = MASK.giftsFailed;
    render();
  }
  /** the raw results of the two calm seconds ("Read my resting face") -> the Mask's resting face, kept by the server */
  /** the scan of the person who hosts now: when it was made, 0 = none yet (js/host28/host-scans.js) */
  const faceStamp = () => { const m = st.srv?.mask, n = window.VTShowTab?.hostSlot?.() || 1; return m?.faces ? m.faces.own?.[n] || m.faces.shared || 0 : m?.rest || 0; };
  async function onMaskRest(m) {
    try {
      const Core = window.VTMaskCore;
      if (!Core || !W || !m || !Array.isArray(m.frames)) return;
      // two seconds the tracker did not accept (a smile, a word) never replace a resting face the Mask already has; with
      // none yet, the calmest moments of them are still far better than none (the mask picks them itself)
      if (m.ok === false && faceStamp()) return;
      const frames = m.frames.map((b) => W.unpackFace(b)).filter((f) => f && f.lm && f.mat);
      if (frames.length < 12) return;
      const slot=window.VTShowTab?.hostSlot?.()||1, request=m.guidedId||0;
      if(request!==(st.restRequest||0)||(st.restSlot&&slot!==st.restSlot))return;
      const nativeFit=m.ok===true?window.RVHostRest?.measure(slot,frames,window.VTFaceFidelity,m.reflected,m.family):null;
      const needsFit=!settings.mask&&['cat07','hatter15'].includes(settings.character);
      if(needsFit&&request&&!nativeFit)return;
      const neutral = Core.calibrate(frames, W.BS_NAMES, { width: m.w || frames[0].w, height: m.h || frames[0].h });
      const same = () => (window.VTShowTab?.hostSlot?.() || 1) === slot && request === (st.restRequest || 0);
      const r = await post('mask-rest', { host: slot, nativeFit, neutral: { ...neutral, lm: Array.from(neutral.lm, (v) => Math.round(v * 1e5) / 1e5) } });
      if (!r?.ok && same()) { st.restSaved = 'failed'; renderFace(); return; }      // nothing may say saved before the computer has said yes
      if (r?.ok && same()) {
        st.restSaved = m.ok === false ? 'calmest' : !needsFit || (!!nativeFit && r.hostFitted===true);
        if (st.srv?.mask) { st.srv.mask.rest = r.rev; if (r.faces) st.srv.mask.faces = r.faces; }
        sendAvatar(); render();
      }
    } catch (e) { /* the Mask keeps the resting face it had */ }
  }
  function hookTracker() { try { const w = frame.contentWindow; if (w && w.__trackerMaskRest !== onMaskRest) w.__trackerMaskRest = onMaskRest; } catch (e) { /* not there yet */ } }
  function setBg(bg) { if (bg === RESTED) bg = 'foundry3d'; claim(); settings.bg = bg; settings.hostWorld = settings.hostViz = settings.hostVisual = ''; picked(); save(); sendAvatar(); render(); }
  /** HOST WORLDS: a Mask world (and a Visualizer or a Journey visual on top of it) behind the host that is on stage; '' = back to his plate / venue */
  function setHostWorld(world, viz, visual) {
    if (world && !L.hostWorldKnown(world)) return false;
    claim();
    settings.hostWorld = world || '';
    settings.hostViz = world && L.MASK_VISUALIZERS.includes(viz) ? viz : '';
    settings.hostVisual = world && !settings.hostViz && L.MASK_VISUALS.includes(visual) ? visual : '';
    picked(); save(); sendAvatar(); render();
    return true;
  }
  const post = (what, body, signal) => fetch('/api/vt/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal }).then((r) => (r.ok ? r.json() : null), () => null);

  // ------------------------------------------------------------------ microphone (moves the mouth); starts by itself
  const mic = { ctx: null, stream: null, node: null, source: null };
  function levelFromRms(rms) {
    const db = 20 * Math.log10(Math.max(rms, 1e-7)) + settings.sens;
    const level = L.clamp((db + 54) / 42, 0, 1);
    return level < settings.gate ? 0 : level;
  }
  function pushLevel(level, bands) {
    st.level = level;
    if (!panel.active) return;
    const m = { t: 'mic', level: Math.round(level * 1000) / 1000, at: Date.now() };
    // V5: the four band levels of his voice (js/voice.js), so the avatar's mouth takes the vowel's shape; only while he is heard
    if (bands && level > 0) m.b = bands.map((v) => Math.round(v * 1e5) / 1e5);
    send(m);
  }
  async function listMics() {
    if (fitting) return;
    let devices = [];
    try { devices = await navigator.mediaDevices.enumerateDevices(); } catch (e) { return; }
    const sel = $('micDevice'), keep = settings.deviceId;
    sel.textContent = '';
    const def = document.createElement('option'); def.value = ''; def.textContent = 'Default microphone'; sel.appendChild(def);
    devices.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications').forEach((d, i) => {
      const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || ('Microphone ' + (i + 1)); sel.appendChild(o);
    });
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
  }
  async function stopMic() {
    try { if (mic.node) { mic.node.port.onmessage = null; mic.node.disconnect(); } } catch (e) { /* gone */ }
    try { if (mic.source) mic.source.disconnect(); } catch (e) { /* gone */ }
    if (mic.stream) for (const t of mic.stream.getTracks()) t.stop();
    try { if (mic.ctx) await mic.ctx.close(); } catch (e) { /* gone */ }
    mic.ctx = mic.stream = mic.node = mic.source = null;
    if (st.micOn) pushLevel(0);
    st.micOn = false; st.level = 0;
  }
  async function startMic() {
    if (fitting) return;
    await stopMic();
    try {
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      if (settings.deviceId) audio.deviceId = { exact: settings.deviceId };
      mic.stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      mic.ctx = new AudioContext({ latencyHint: 'interactive' });
      if (mic.ctx.state === 'suspended') { try { await mic.ctx.resume(); } catch (e) { /* resumes on the first click */ } }
      mic.source = mic.ctx.createMediaStreamSource(mic.stream);
      const silent = mic.ctx.createGain(); silent.gain.value = 0; silent.connect(mic.ctx.destination);      // this page never makes a sound
      let bands = false;
      try { await mic.ctx.audioWorklet.addModule('js/voice.js'); bands = true; } catch (e) { /* loudness only, as before */ }
      await mic.ctx.audioWorklet.addModule('js/mic-worklet.js');
      mic.node = new AudioWorkletNode(mic.ctx, 'vt-level', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { bands } });
      mic.node.port.onmessage = (e) => { const d = e.data; if (d && typeof d === 'object') pushLevel(levelFromRms(d.rms), d.b); else pushLevel(levelFromRms(d)); };
      mic.source.connect(mic.node); mic.node.connect(silent);
      st.micOn = true; st.micFailed = false;
      listMics();
    } catch (e) {
      await stopMic();
      if (settings.deviceId) { settings.deviceId = ''; save(); return startMic(); }       // the remembered microphone is gone: the default one
      st.micFailed = true;
    }
    render();
  }

  // ------------------------------------------------------------------ the tracker (the v2 tracker page, unseen, driven from here)
  const frame = $('trk');
  const T = () => { try { return frame.contentWindow && frame.contentWindow.__tracker ? frame.contentWindow.__tracker : null; } catch (e) { return null; } };
  const tstate = () => { const t = T(); if (!t) return null; try { return t.state(); } catch (e) { return null; } };
  // Keep this desk action narrow. The embedded tracker owns persistence
  // and worker updates. Changing lean assist must not change capture policy.
  function setLeanAssist(on) {
    if (typeof on !== 'boolean' || settings.mask || !['cat07','hatter15'].includes(settings.character)) return false;
    const tracker = T(), value = on ? 'on' : 'off';
    try {
      if (!tracker || typeof tracker.set !== 'function') return false;
      tracker.set({ naturalBody:value });
      return tstate()?.settings?.naturalBody === value;
    } catch (_) { return false; }
  }
  const ready = (ts) => !!(ts && ts.info && ts.info.F && ts.info.F.ready);
  const WINDOW_WAIT_MS = 15000, PROBE_WAIT_MS = 12000;      // B2: how long Chrome gets to hand over the camera window
  /** Give the tracker the picture the server found: the camera's small OBS window, or (fallback) pictures asked one by one. */
  async function applyCapture() {
    const srv = st.srv, t = T(), ts = tstate();
    if (!srv || !t || !ready(ts) || st.recovering) return;
    t.person?.(window.VTShowTab?.hostSlot?.() || 1);      // each person on this computer has their own face calibration
    if (window.RVCameraDesk?.holds?.()) { if (st.applied !== 'camera|') { st.applied = 'camera|'; t.desktopCamera?.(false); } return; }      // a camera of this PC: js/host28/camera-desk.js feeds the tracker
    const usable = srv.obs === 'ok' && srv.camera && (!fitting ||
      (srv.delivery?.privatePreview && srv.delivery.sceneReady && !srv.delivery.phoneOnly));
    const mode = !usable ? 'none' : st.forceShots || srv.capture.mode === 'shots' ? 'shots' : srv.capture.mode;
    const key = [mode, srv.camera, mode === 'window' ? srv.capture.hwnd : 0].join('|');
    // Grant pairing only for the already running, selected OBS camera.
    // A phone's own video browser source must never count as a second view.
    const selected = usable && srv.cameras?.find(c => c.name === srv.camera);
    t.desktopCamera?.(!!(selected && selected.kind && selected.kind !== 'rv_phone' && key === st.applied &&
      ((mode === 'window' && ts.capturing && ts.streamKind === 'display') ||
       (mode === 'shots' && ts.obs?.state === 'connected' && ts.settings.sourceName === srv.camera))));
    const view = { turn: srv.view?.turn || 0, flip: srv.view?.flip === true };      // no picture settings have arrived yet: upright
    if (key === st.applied) {                              // only the turn changed (another scene went on air): no restart
      if (mode === 'window' && (ts.settings.turn !== view.turn || ts.settings.flip !== view.flip)) t.set(view);
      if (mode === 'shots' && (ts.settings.obsTurn !== view.turn || ts.settings.obsFlip !== view.flip)) t.set({ obsTurn: view.turn, obsFlip: view.flip });
      return;
    }
    // the slower way is running and the server says the window may be tried again: asked for on the side first, so the
    // character keeps moving; only a window that really comes is switched to
    if (mode === 'window' && st.applied.startsWith('shots|') && st.probeOk !== key) { probeWindow(key); return; }
    st.applied = key; st.badSince = 0; st.pictureWaitSince = performance.now();
    if (mode === 'window') {
      t.set({ source: 'display', crop: 'auto', turn: view.turn, flip: view.flip, mirror: 'follow', line: 'follow' });
      st.recovering = true;
      let ok = false;
      const asked = t.startDisplay().catch(() => false);
      const within = (ms) => Promise.race([asked, new Promise((r) => setTimeout(() => r('late'), ms))]);
      let first = await within(4500), listSeen = null;
      // B2: a busy PC hands the window over late (seen: 5 - 7 s). The page waits up to 15 s in all, in yellow ("getting
      // the picture"), and meanwhile asks the server whether Chrome's share list is really on screen: only that ends the
      // wait early. A wait that just runs out is not a share list and is never counted against the next start.
      for (let waited = 4500; first === 'late' && waited < WINDOW_WAIT_MS && !listSeen; waited += 3500) {
        st.fixingAt = performance.now();
        first = await within(Math.min(3500, WINDOW_WAIT_MS - waited));
        if (first !== 'late') break;
        const r = await post('picker', { probe: true });
        if (r && r.closed) listSeen = r;
      }
      if (first === 'late') {
        // the server closes the list when it is a window of its own (then it counts); else it only notes "too late": the
        // slower way for a minute, after which the window is tried once more while the slower way keeps running
        const fresh = listSeen || await post('picker', {});
        const settled = await Promise.race([asked.then(() => true), new Promise((r) => setTimeout(() => r(false), 1500))]);
        if (!settled) { reloadStuck(); return; }
        try { t.stopStream(); } catch (e) { /* ignore */ }
        st.recovering = false; st.applied = '';
        if (fresh) st.srv = fresh; else st.forceShots = true;
        return;
      }
      ok = first;
      st.recovering = false;
      const now = tstate();
      // Chrome names the window it captured ("window:<number>:0"): it must be the camera's window, not another one
      const got = now && /^window:(\d+):/.exec(now.trackLabel || '');
      if (!ok || (got && srv.capture.hwnd && Number(got[1]) !== srv.capture.hwnd)) { try { t.stopStream(); } catch (e) { /* ignore */ } windowFailed(); }
    } else if (mode === 'shots') {
      t.set({ source: 'obs', host: '127.0.0.1', port: srv.shotsPort, sourceName: srv.camera, obsView: 'manual', obsTurn: view.turn, obsFlip: view.flip, obsWidth: 540, obsFps: 30, mirror: 'follow', line: 'follow' });
      t.applySource();
    } else { try { t.stopStream(); } catch (e) { /* ignore */ } }
  }
  // A hung window picker must never reload a live desk, even after calibration
  // closes. Latch the existing OBS still-frame route until the camera is changed.
  function reloadStuck() {
    st.recovering = st.probing = false;
    st.forceShots = true;
    if (!st.recoveries.length) st.recoveries.push(performance.now());
    if (!st.applied.startsWith('shots|')) st.applied = '';
    console.error('[camera] Window capture stalled. Keeping the board open and using the backup camera feed.');
  }
  /** B2: while the slower way keeps running, ask Chrome for the camera window on the side. It comes: switch. It does not: the slower way stays for this run. */
  async function probeWindow(key) {
    if (st.probing) return;
    st.probing = true;
    let settled = false, got = null;
    try {
      const md = frame.contentWindow.navigator.mediaDevices;
      const asked = md.getDisplayMedia({ video: { displaySurface: 'window', frameRate: { max: 5 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' })
        .then((x) => { settled = true; return x; }, () => { settled = true; return null; });
      asked.then((x) => { if (x) for (const tr of x.getTracks()) tr.stop(); });        // only a probe: never kept
      got = await Promise.race([asked, new Promise((r) => setTimeout(() => r('late'), PROBE_WAIT_MS))]);
    } catch (e) { settled = true; got = null; }
    if (got && got !== 'late') { st.probeOk = key; st.probing = false; applyCapture(); return; }
    const fresh = await post('picker', { retry: true });
    if (!settled) { await new Promise((r) => setTimeout(r, 1500)); if (!settled) { reloadStuck(); return; } }
    if (fresh) st.srv = fresh; else st.forceShots = true;
    st.probing = false;
  }
  /** The window path gave no picture: ask the server to look after the camera's window, try again; after three tries in a minute, the slower way. */
  async function windowFailed() {
    const now = performance.now();
    st.recoveries = st.recoveries.filter((x) => now - x < 60000);
    st.recoveries.push(now);
    st.fixingAt = now;                                    // the page says it is getting the picture again (not "is the phone on?")
    if (st.recoveries.length >= 3) { st.forceShots = true; st.applied = ''; return; }
    st.recovering = true;
    const fresh = await post('picture');
    st.recovering = false;
    if (fresh) st.srv = fresh;
    st.applied = '';
  }
  function watchPicture() {
    const ts = tstate(), now = performance.now();
    if (!ts || !ready(ts) || st.recovering || groupOn() || !st.applied.startsWith('window|')) { st.badSince = 0; return; }
    const pose=ts.stats?.lowerBody;
    const bad = ts.status === 'NOT STARTED' || ts.status === 'NO FRAMES' ||
      (pose?.paired && !pose.desktop) || (pose?.requested && !ts.capturing);
    if (!bad) { st.badSince = 0; return; }
    if (!st.badSince) st.badSince = now;
    if (now - st.badSince > 2500) { st.badSince = 0; try { T().stopStream(); } catch (e) { /* ignore */ } windowFailed(); }
  }

  // "Read my resting face": the v2 guided two-second capture, pressed inside the tracker; its result in this page's words
  function readFace(id) {
    const ts = tstate();
    hookTracker(); st.restSaved = false;
    st.restSlot=window.VTShowTab?.hostSlot?.()||1;
    st.restRequest=Number.isSafeInteger(id)&&id>0?id:0;
    try { if (Number.isSafeInteger(id)&&id>0) T().guidedFace(id); else frame.contentDocument.getElementById('calib').click(); } catch (e) { /* the tracker is not there yet */ }
    if (!ts) { $('faceText').textContent = FACE.noPicture; $('faceText').className = 'no'; }
    st.faceAsked = true;
    renderFace();
  }
  function renderFace() {
    const ts = tstate(), c = ts && ts.capture, el = $('faceText');
    $('faceBarWrap').hidden = !(c && c.state === 'collecting');
    const maskNeedsRest = settings.mask && st.srv && st.srv.mask && !faceStamp();
    if (!c || !st.faceAsked || c.state === 'idle') { el.textContent = maskNeedsRest ? MASK.restIdle : FACE.idle; el.className = ''; return; }
    if (c.state === 'collecting') {
      $('faceBar').style.width = Math.round((c.progress || 0) * 100) + '%';
      el.textContent = FACE.hold + (c.reason && FACE.fix[c.reason] ? ' (' + FACE.fix[c.reason] + ')' : ''); el.className = '';
    } else if (c.state === 'done') { el.textContent = FACE.done + (st.restSaved === true ? MASK.restSaved : ''); el.className = 'done'; }
    else {
      el.className = 'no';
      el.textContent = (c.reason === 'no-picture' ? FACE.noPicture : c.reason === 'no-answer' ? FACE.noAnswer : FACE.rejected(FACE.why[c.reason])) + (settings.mask && st.restSaved === 'calmest' ? MASK.restCalmest : '');
    }
  }

  // the small picture: a copy of the tracker's own (the camera as it goes out, with the face dots)
  const pv = $('pv'), pctx = pv.getContext('2d');
  // Show covers the classic board without changing document visibility.
  // The open camera picker lives in a dialog above Show and moves back
  // into the ordinary board on exit, so check its current parent too.
  function privateSurface(el) {
    if (!el || document.hidden || window.VTShowTab?.calibrating?.() || $('rvMonitor')?.open) return false;
    const setup = $('rvPre'), show = $('shTab');
    if (setup?.open ? !setup.contains(el) : show && !show.hidden && !show.contains(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }
  let lastPeek = -Infinity, cameraPainted = false, stageVisible = false, cardVisible = false;
  function drawPreview(now) {
    requestAnimationFrame(drawPreview);
    if (fitting) {
      // The source preview updates at most ten times a second. Keep the
      // tracker alive at its normal rate, including while Show is on top.
      if (now - lastPeek < 80) return;
      lastPeek = now;
      const visible = privateSurface(pv);
      stageVisible = privateSurface(stage);
      const card = stageVisible || privateSurface($('dkMon'));
      if (card && !cardVisible && live.on && !settings.mask) touchCard();
      cardVisible = card;
      const guide = window.VTShowTab?.calibrating?.() && $('rvFitVideo')?.checked !== false;
      T()?.previewDemand?.(!!(visible || guide || settings.mask));
      if (!visible) {
        if (cameraPainted) pctx.clearRect(0, 0, pv.width, pv.height);
        cameraPainted = false;
        return;
      }
      cameraPainted = true;
    }
    let src = null;
    try { src = frame.contentDocument && frame.contentDocument.getElementById('preview'); } catch (e) { src = null; }
    const ts = tstate();
    const flowing = ts && ts.stats && ts.stats.lastFrameAgo >= 0 && ts.stats.lastFrameAgo < 1500;
    if (!src || !src.width || !flowing) { pctx.fillStyle = '#000'; pctx.fillRect(0, 0, pv.width, pv.height); return; }
    const k = Math.min(pv.width / src.width, pv.height / src.height), w = src.width * k, h = src.height * k;
    pctx.fillStyle = '#000'; pctx.fillRect(0, 0, pv.width, pv.height);
    pctx.drawImage(src, (pv.width - w) / 2, (pv.height - h) / 2, w, h);
  }

  // the picture as it comes, looked at about every 0.7 s: black or never changing = the phone, not him (never "Ready",
  // never "sit in front of the camera" then). It is the tracker's raw small picture (before its dots are drawn: they
  // move a little even on a frozen picture), compared only when a new one came. Only while this window shows (the
  // tracker makes no small picture otherwise).
  const lookAt = { canvas: null, ctx: null };
  function lookAtPicture() {
    const ts = tstate(), now = performance.now();
    const flowing = ts && ready(ts) && ts.stats && ts.stats.lastFrameAgo >= 0 && ts.stats.lastFrameAgo < 1500;
    let img = null;
    try { const tr = frame.contentWindow && frame.contentWindow.__tracker; img = tr && tr.picture ? tr.picture() : null; } catch (e) { img = null; }
    if (!flowing || !img || !img.width || document.visibilityState !== 'visible') { st.picture.reset(); st.pictureState = 'ok'; st.lastLuma = null; st.lastImg = null; return; }
    if (img === st.lastImg) return;                                       // no new picture since the last look
    st.lastImg = img;
    const w = 180, h = Math.max(2, Math.round(w * img.height / img.width));
    if (!lookAt.canvas) { lookAt.canvas = document.createElement('canvas'); lookAt.ctx = lookAt.canvas.getContext('2d', { willReadFrequently: true }); }
    if (lookAt.canvas.width !== w || lookAt.canvas.height !== h) { lookAt.canvas.width = w; lookAt.canvas.height = h; st.lastLuma = null; }
    let data;
    try { lookAt.ctx.drawImage(img, 0, 0, w, h); data = lookAt.ctx.getImageData(0, 0, w, h).data; } catch (e) { return; }   // replaced meanwhile
    const luma = L.lumaOf(data, w, h, 1, false);
    st.look = L.pictureLook(luma, st.lastLuma && st.lastLuma.length === luma.length ? st.lastLuma : null);
    st.lastLuma = luma;
    st.pictureState = st.picture.feed(st.look, now);
  }

  // ------------------------------------------------------------------ B3: the reader's numbers ride on the pulse (numbers only)
  // updates/s, body checks/s, % of body checks that saw a hand since the last pulse (-1: none ran), OBS answer ms (the
  // slower way only), the load step, pictures/s; ok=1: the camera window is being read and pictures are coming.
  const hands = { last: null, log: [] };            // log: [time, body checks, checks with a hand] per pulse, two minutes
  function pulseNumbers() {
    const ts = tstate(), s = ts && ts.stats;
    if (!s || !s.frames) return '';
    const now = performance.now(), f = s.frames, prev = hands.last;
    let share = -1;
    if (prev && f.body >= prev.body && typeof f.hand === 'number') {
      const db = f.body - prev.body, dh = f.hand - prev.hand;
      if (db > 0) share = Math.round(100 * dh / db);
      hands.log.push([now, db, Math.max(0, dh), s.faceFound ? 1 : 0]);
      while (hands.log.length && now - hands.log[0][0] > L.HANDS_HINT.windowMs) hands.log.shift();
    } else hands.log.length = 0;                     // the reader restarted: counted from now
    hands.last = { body: f.body, hand: typeof f.hand === 'number' ? f.hand : 0 };
    const ok = ts.capturing && ts.streamKind === 'display' && s.lastFrameAgo >= 0 && s.lastFrameAgo < 1500 ? '&ok=1' : '';
    const n = (v, d = 1) => (Number.isFinite(v) ? Number(v).toFixed(d) : '0');
    return ok + '&r=' + [n(s.perfFps || s.faceFps), n(s.bodyFps), share, ts.settings && ts.settings.source === 'obs' ? n(s.ms && s.ms.rpc, 0) : 0, s.shedLevel || 0, n(s.inFps)].join(',');
  }

  // ------------------------------------------------------------------ the server's news, once a second (also this page's pulse)
  let polling = false;
  // V6: inside LIVE Link (the server says embedded) there is no VTuber.bat to double-click: the same three sentences
  // name LIVE Link's own button instead. Set once; nothing changes for VTuber.bat.
  function wordsFor(srv) {
    if (!srv || srv.embedded !== true || SAY.embedded) return;
    SAY.embedded = true;
    SAY.stopped = 'VTuber has stopped. Close this window and press Open VTuber in LIVE Link.';
    SAY.addFailed = 'I could not add the avatar to OBS. Close this window and press Open VTuber in LIVE Link.';
    SAY.readerFailed = 'The face reader could not start. Close this window and press Open VTuber in LIVE Link.';
    if (fitting) {
      SAY.stopped = (show31 ? 'Show 3.1 picture stopped.' : 'Private fitting stopped.') + ' Reopen the camera check in LIVE Link.';
      SAY.readerFailed = 'Face tracking could not start. Reopen the camera check in LIVE Link.';
      SAY.onHint = 'Turn off the portrait here. If linked, it also goes blank in OBS.';
      SAY.offHint = 'Turn on the private picture beside these controls.';
      PLACE.real = 'This is your private preview.';
      MASK.tryOff = 'Turn on your private picture to see the effect.';
    }
  }
  async function poll() {
    if (polling) return;
    polling = true;
    let srv = null;
    const turn = panel.turn, stopper = new AbortController(), cut = setTimeout(() => stopper.abort(), 2500);
    try { const r = await fetch('/api/vt/state?hb=1&cap=' + encodeURIComponent(st.applied) + pulseNumbers() + (window.RVHostCheck?.pulse?.()||'') + (window.RVTimerDesk?.checkpoint?.()||''), { cache: 'no-store', signal: stopper.signal }); if (r.ok) { srv = await r.json(); wordsFor(srv); } } catch (e) { srv = null; }
    clearTimeout(cut);
    polling = false;
    if (srv) {
      const changed=st.srv?.camera!==srv.camera||st.srv?.cameraWhy!==srv.cameraWhy||st.srv?.obs!==srv.obs;
      const melanieWas = st.srv?.melanie3d;
      st.srv = srv; st.srvFails = 0; st.srvEver = true; hookTracker();
      if (srv.melanie3d !== melanieWas) window.dispatchEvent(new CustomEvent('rv-host-switch'));
      if (melanieRests() && adopted && panel.active) sendAvatar();
      if (fitting && turn === panel.turn && srv.privatePicture?.restore) window.VTShowTab?.restorePicture?.(srv);
      window.RVColorDesk?.sync(srv,post,()=>{if(adopted&&panel.active)sendAvatar()});
      if (changed&&window.RVHostCheck?.active()&&Array.isArray(srv.cameras))renderCams();
    } else st.srvFails++;
    if (turn === panel.turn) window.RVTimerDesk?.heartbeat(srv,post);
    if (srv) { if (srv.capture.mode === 'window' && st.forceShots && !st.recoveries.length) st.forceShots = false; applyCapture(); watchPicture(); }
    render();
  }

  // ------------------------------------------------------------------ the one sentence
  function sentence() {
    const srv = st.srv, who = settings.mask ? MASK.label : L.CHARACTERS[settings.character].label;
    if (st.srvFails >= 3 || (!srv && st.srvFails >= 1 && st.srvEver)) return ['bad', SAY.stopped];
    if (!srv) return ['wait', SAY.starting];
    if (fitting) {
      const t = tstate(), d = srv.delivery;
      if (!d?.privatePreview) return ['bad', SAY.stopped];
      if (!d.sceneReady) return ['wait', srv.cameraWhy==='ask' ? SAY.pickCamera :
        'Choose a camera in Setup, use the one in your OBS scene, or connect RV Tracker in LIVE Link.'];
      if (groupOn()) {
        if (!window.RVHostCheck?.groupReady?.()) return ['wait', 'Group camera needs a camera of this PC, or your phone. Pick it under Your camera in Setup.'];
        if (!live.on) return ['good', 'Group camera ready. Turn on the private picture to see it.'];
        if (!d.pictureReady) return ['wait', 'Waiting for the private picture. If it is closed, reopen it in LIVE Link.'];
        return ['good', (show31 ? 'Show 3.1 · ' : 'Private fitting · ')+'Group camera · '+(srv.privatePicture?.linked?'Check the OBS picture':'Audio off')];
      }
      if (t?.status === 'TRACKER ERROR') return ['bad', SAY.readerFailed];
      if (!ready(t)) return ['wait', SAY.loading];
      if (!(window.RVHostCheck?.canAnimate?.()??window.RVHostCheck?.tracking())) return ['wait', d.phoneOnly && !d.direct ? 'Look at your phone camera.' : 'Keep your face in view.'];
      if (!live.on) return ['good', 'Camera ready. Turn on the private picture to see '+who+'.'];
      if (!d.pictureReady) return ['wait', 'Waiting for the private picture. If it is closed, reopen it in LIVE Link.'];
      return ['good', (show31 ? 'Show 3.1 · ' : 'Private fitting · ')+who+' · '+(srv.privatePicture?.linked?'Check the OBS picture':'Audio off')];
    }
    if (srv.obs === 'closed') return ['wait', SAY.obsClosed];
    if (srv.obs === 'off') return ['bad', SAY.obsOff];
    if (srv.obs === 'password') return ['bad', SAY.obsPassword];
    if (!srv.camera) return ['bad', srv.cameraWhy === 'ask' ? SAY.pickCamera : SAY.noCamera];
    const cam = srv.camera, ts = tstate();
    if (srv.avatar.removed) return ['wait', SAY.removed];
    if (srv.avatar.problem === 'name-taken') return ['bad', SAY.nameTaken];
    if (srv.avatar.problem === 'failed') return ['bad', SAY.addFailed];
    if (srv.avatar.problem === 'not-visible') return ['bad', SAY.hidden(cam)];
    if (live.on && srv.avatar.silent) return ['bad', SAY.onSilent(who)];
    if (live.on && settings.mask && st.maskAck && st.maskAck.error && st.maskAck.error !== 'loading' && performance.now() - st.maskAckAt < 4000) return ['bad', SAY.onNoMask];
    if (ts && ts.status === 'TRACKER ERROR') return ['bad', SAY.readerFailed];
    if (!ready(ts)) { st.pictureWaitSince = performance.now(); return ['wait', SAY.loading]; }   // the wait for a picture starts once the reader is there
    const s = ts.stats, flowing = s && s.lastFrameAgo >= 0 && s.lastFrameAgo < 1500;
    if (!flowing) {
      // a short wait (the picture is starting) or the page is getting the camera's window back: say so, in yellow;
      // only a picture that stays away is red. A face missing before the gap does not count after it.
      st.faceLostAt = 0;
      const now = performance.now(), waited = now - st.pictureWaitSince, fixing = now - st.fixingAt < 15000;
      if (live.on) return fixing || waited < 4000 ? ['wait', SAY.onWaitPicture(who, cam)] : ['bad', SAY.onNoPicture(who, cam)];
      if (fixing) return ['wait', SAY.fixing(cam)];
      return [waited > 8000 ? 'bad' : 'wait', waited > 8000 ? SAY.noPicture(cam) : SAY.waitPicture(cam)];
    }
    st.pictureWaitSince = performance.now();
    if (st.pictureState !== 'ok') {
      const c = (srv.cameras || []).find((x) => x.name === cam), droid = !c || c.kind === 'droidcam_obs';
      return ['bad', live.on ? SAY.onAsleep(who, cam, droid) : SAY.asleep(cam, droid)];
    }
    // the face lost for a moment (a turn, a hand) does not change the sentence; only after 1.5 s
    // a picture turning black is no face lost: "sit in front of the camera" waits while it may be the phone going dark
    if (!s.faceFound && !st.picture.darkSince) { if (!st.faceLostAt) st.faceLostAt = performance.now(); } else st.faceLostAt = 0;
    if (st.faceLostAt && performance.now() - st.faceLostAt > 1500) return ['bad', live.on ? SAY.onNoFace(who) : SAY.noFace(cam)];
    if (!live.on && settings.mask && st.maskAck?.prepare) {
      const p=st.maskAck.prepare;
      const step={scene:'the scene',gifts:'gift effects',transitions:'transitions',opening:'the opening',hands:'hand effects',picture:'your avatar',face:'face tracking'}[p.step];
      if(step&&performance.now()-st.maskAckAt<30000)return ['wait','Preparing '+step+' in OBS. Your avatar is still Off.'];
    }
    if (!live.on) return ['good', SAY.ready(cam, who)];
    const k=st.maskAck;
    if (settings.mask && k?.drawn && k.prepare?.step==='live' && !k.prepare.moving && !k.prepare.presenting &&
        performance.now()-st.maskAckAt<2500 && performance.now()-st.ackAt>=4000) {
      return ['wait', 'ON. Checking the moving picture. Wait for smooth motion in OBS before going live.'];
    }
    return ['live', performance.now() - st.ackAt < 4000 ? SAY.on(who) : settings.mask ? SAY.onMaskBuilding : SAY.onWaiting(who)];
  }
  function notes() {
    const out = [], ts = tstate();
    if (window.RVMelanieNote) out.push(window.RVMelanieNote);
    if (st.castFallback || window.RVCastPause?.paused) out.push(window.RVCastPause?.paused ?'Cast paused: waiting for the website. Ryo is standing in, and your look comes back by itself.' : 'Private avatar unavailable. Switched to Ryo. Choose another look when ready.');
    if (!fitting && st.applied.startsWith('shots|')) out.push(NOTE.slowPath);
    if (!settings.mask && ts && (ts.bodySlow || (ts.stats && ts.stats.shedLevel > 0))) out.push(NOTE.busy);
    // B1: his hands are rarely in the camera picture (measured, the last two minutes): one plain hint, heroes only
    if (!settings.mask && L.handsRarelySeen(hands.log)) out.push(NOTE.liftHands(L.CHARACTERS[settings.character].label));
    if (st.micFailed) out.push(NOTE.micBlocked);
    if (live.on && st.srv && st.srv.onAirOther) out.push(NOTE.otherPhone(st.srv.onAirOther));
    if (adopted && !panel.active) out.push(NOTE.otherPanel);
    if (st.removeNote) out.push(st.removeNote);
    return out;
  }

  // ------------------------------------------------------------------ drawing the page
  function buildCast() {
    const box = $('heroes');
    box.replaceChildren();
    for (const id of [...Object.keys(L.CHARACTERS), 'mask']) {
      const b = document.createElement('button');
      b.className = 'hero'; b.dataset.id = id;
      const img = document.createElement('img'); img.src = id === 'mask' ? 'assets/ui/mask.svg' : 'assets/ui/' + id + '.jpg'; img.alt = '';
      if(id==='cat07'||id==='hatter15')img.onerror=()=>{img.onerror=null;img.removeAttribute('src');img.hidden=true;};
      const name = document.createElement('span'); name.textContent = id === 'mask' ? MASK.tile : L.CHARACTERS[id].label;
      b.append(img, name);
      b.addEventListener('click', () => { setCharacter(id); b.blur(); });
      box.appendChild(b);
    }
  }
  function build() {
    buildCast();
    renderMaskBgs();
    // V7: the colour buttons (Auto first, then the one-tap colours; Hot Pink is one of them) and the shuffle amounts
    const sw = $('swatches');
    const swatch = (id, label, hex) => {
      const b = document.createElement('button');
      b.className = 'sw' + (hex ? '' : ' auto'); b.dataset.hex = hex; b.title = label; b.setAttribute('aria-label', label);
      if (hex) b.style.background = 'radial-gradient(circle at 35% 30%, #fff8 0%, ' + hex + ' 38%, ' + hex + ' 62%, #0008 130%)'; else b.textContent = 'Auto';
      b.addEventListener('click', () => { setMaskColour(hex); b.blur(); });
      sw.appendChild(b);
    };
    swatch('auto', COLOUR.auto, '');
    for (const s of L.MASK_SWATCHES) swatch(s.id, s.label, s.hex);
    for (const a of L.SHUFFLE_LEVELS.filter((x) => x !== 'calm')) {      // (DEC 11 owner: On Beat / Wild / Crazy; a saved Calm still plays)
      const b = document.createElement('button');
      b.className = 'opt'; b.dataset.amount = a; b.textContent = SHUFFLE.amounts[a];
      b.addEventListener('click', () => { setShuffle(true, a); b.blur(); });
      $('shuffleAmt').appendChild(b);
    }
    for (const kind of Object.keys(W.TRY_EVENTS)) {
      const b = document.createElement('button');
      b.className = 'plain'; b.dataset.kind = kind; b.textContent = W.TRY_LABEL[kind];
      b.addEventListener('click', () => { tryEffect(kind); b.blur(); });
      $('tries').appendChild(b);
    }
    const bgs = $('bgs');
    for (const bg of L.BACKGROUNDS.filter((b) => b !== RESTED)) {
      const b = document.createElement('button');
      b.className = 'opt'; b.dataset.bg = bg; b.textContent = BG_LABEL[bg];
      if (L.VENUES.includes(bg)) b.style.background=MASK.worldSwatch[bg];
      else if (bg === 'green') { b.style.background = '#00c800'; } else if (bg === 'black') b.style.background = '#000';
      else if (bg.startsWith('preset:')) b.style.backgroundImage = 'linear-gradient(180deg, #0000 20%, #000c), url("assets/bg/' + bg.slice(7) + '.webp")';
      b.addEventListener('click', () => { setBg(bg); b.blur(); });
      bgs.appendChild(b);
    }
  }
  let camsShown = '';
  function renderCams() {
    const srv = st.srv;
    if (!srv) return;
    // more than one camera and no DroidCam: the same pictures are shown right under the sentence, once, until he clicks one
    const ask = srv.obs === 'ok' && !srv.camera && srv.cameraWhy === 'ask', box = $(ask ? 'camAsk' : 'cams');
    $('camAsk').hidden = !ask;
    const key = (ask ? 'ask|' : '') + srv.cameras.map((c) => c.name + ':' + (c.scenes || []).join(',')).join('\n') + '|' + srv.camera;
    if (key !== camsShown) {
      camsShown = key;
      $('cams').textContent = ''; $('camAsk').textContent = '';
      for (const c of srv.cameras) {
        const b = document.createElement('button');
        b.className = 'plain cam' + (c.name === srv.camera ? ' opt sel' : ''); b.dataset.name = c.name;
        const img = document.createElement('img'); img.alt = '';
        img.hidden=true;
        img.onload=()=>{img.hidden=false;};
        img.onerror=()=>{img.hidden=true;};
        const name = document.createElement('span'); name.textContent = c.name;
        // which phone is which: the scenes this camera shows in
        const where = document.createElement('small'); const sc = c.scenes || [];
        where.textContent = sc.length ? 'In: ' + sc.slice(0, 3).join(', ') + (sc.length > 3 ? ' and ' + (sc.length - 3) + ' more' : '') : 'Not shown in any scene';
        b.title = sc.length ? c.name + ' shows in: ' + sc.join(', ') : c.name;
        b.append(img, name, where);
        b.addEventListener('click', async () => { b.blur(); const fresh = await post('camera', { name: c.name }); if (fresh) { st.srv = fresh; st.forceShots = false; st.recoveries = []; } render(); renderCams(); });
        box.appendChild(b);
      }
      $('camHint').textContent = srv.camera ? 'Watching you through ' + srv.camera + '. Click another picture if that is not you.' : '';
    }
    if (srv.obs !== 'ok' || !(ask || $('more').open || $('rvPrePicker')?.open && window.RVHostCheck?.active())) return;
    if (fitting && !privateSurface(box)) return;
    for (const b of box.children) {
      const img = b.firstChild;
      if (fitting && ((!img.complete && img.hasAttribute('src')) || !privateSurface(b))) continue;
      img.src = '/api/vt/shot?name=' + encodeURIComponent(b.dataset.name) + '&t=' + Date.now();
    }
  }
  function render() {
    const [cls, text] = sentence();
    $('status').className = cls;
    $('sentence').textContent = text;
    const n = notes();
    $('note').hidden = !n.length; $('note').textContent = n.join('\n');
    $('pwbox').hidden = fitting || !(st.srv && st.srv.obs === 'password');
    for (const b of $('heroes').children) b.classList.toggle('sel', settings.mask ? b.dataset.id === 'mask' : b.dataset.id === settings.character);
    // the Mask's own controls show only while the Mask is chosen (the heroes' framing only while a hero is)
    $('maskMain').hidden = !settings.mask; $('maskMore').hidden = !settings.mask; $('heroMore').hidden = settings.mask;
    const now = shown(), viz = now.mode === 'visualizer';
    renderPlace(); renderColour(); renderShuffle(now); renderV8(); renderGalaxy();
    if (EXT) EXT.render();                                // V9: the show sign and live overlay cards
    $('mode').classList.toggle('viz', viz);
    $('modeText').textContent = viz ? MODE.toFace : MODE.toViz; $('modeHint').textContent = viz ? MODE.toFaceHint : MODE.toVizHint;
    const snd = st.srv && st.srv.mask ? st.srv.mask.sound : null;
    $('sound').textContent = fitting ? 'Camera only · Audio off' : !settings.mask || !snd ? '' : snd.src === 'pc' ? SOUND.pc : snd.src === 'obs' ? SOUND.obs : snd.pc === 'starting' ? SOUND.starting : st.micOn ? SOUND.voice : SOUND.voiceNoMic;
    renderMaskBgs();
    $('giftSounds').classList.toggle('sel', settings.maskSounds);
    renderMsl();                                          // V9 GIFT MISSILES
    renderMaskStyles(); renderHypeStyles(); renderHypeBar(); renderFaceTf();
    $('smartCam').classList.toggle('sel', settings.maskCam);      // V9 SMART CAMERA
    $('smartCam').hidden = $('smartCamHint').hidden = !L.v9Shows('smartcam');
    { const k = smartCamKeyTaken(); $('smartCamKey').textContent = k ? 'Key: none while Mask tricks use K (' + smartCamKeyName(k) + '): use the switch.' : 'Key: K.'; }
    renderCam();
    renderViz();
    for (const b of $('tries').children) b.hidden = !settings.mask && !!MASK_ONLY_TRY[b.dataset.kind];
    $('tryHint').textContent = st.tryNote || MASK.tryIdle; $('giftsNote').textContent = st.giftsNote;
    for (const b of $('bgs').children) b.classList.toggle('sel', b.dataset.bg === now.bg);
    $('power').classList.toggle('on', live.on);
    $('powerText').textContent = live.on ? 'ON' : 'OFF';
    $('powerHint').textContent = live.on ? SAY.onHint : SAY.offHint;
    $('mirror').classList.toggle('sel', settings.mirror);
    $('eyes').classList.toggle('sel', settings.eyes);
    $('hands').classList.toggle('sel', settings.handsLine);
    $('micLabel').textContent = fitting ? 'Microphone off' : st.micOn ? 'Microphone' : st.micFailed ? 'Microphone: not heard' : 'Microphone ...';
    const removed = st.srv && st.srv.avatar.removed;
    $('remove').textContent = removed ? REMOVE.back : performance.now() < st.removeArmed ? REMOVE.sure : REMOVE.ask;
    renderFace();
  }

  // ------------------------------------------------------------------ V7: drawing the three cards
  const label = () => (settings.mask ? 'the Mask' : L.CHARACTERS[settings.character].label);
  function renderPlace() {
    $('placeCard').hidden = KILL.place;
    if (KILL.place) return;
    const p = placeNow(), n = label(), pct = (v) => (v > 0.0005 ? '+' : '') + Math.round(v * 100);
    $('placeTitle').textContent = PLACE.title(n); $('placeHint').textContent = PLACE.hint(n);
    if (document.activeElement !== $('zoom')) $('zoom').value = p.zoom;
    if (document.activeElement !== $('offx')) $('offx').value = p.x;
    $('offy').max = String(L.placeUp(who() === 'mask' ? 'mask' : 'hero'));        // as far up as the middle of the face stays in the picture
    if (document.activeElement !== $('offy')) $('offy').value = p.y;
    $('zoomVal').textContent = Math.round(p.zoom * 100) + '%'; $('offxVal').textContent = pct(p.x); $('offyVal').textContent = pct(p.y);
    $('placeReset').disabled = p.zoom === 1 && p.x === 0 && p.y === 0;
  }
  function renderColour() {
    const showIt = settings.mask && !KILL.colour;
    $('colourCard').hidden = !showIt;
    if (!showIt) return;
    const hex = settings.maskColour, known = L.MASK_SWATCHES.find((s) => s.hex === hex);
    for (const b of $('swatches').children) b.classList.toggle('sel', b.dataset.hex === hex);
    $('swName').textContent = !hex ? COLOUR.autoName : COLOUR.picked(known ? known.label : COLOUR.own);
    $('swName').style.color = hex || '';
    $('wheelBox').hidden = !settings.wheelOpen; $('wheelToggle').textContent = settings.wheelOpen ? COLOUR.wheelClose : COLOUR.wheelOpen;
    $('colourMusicBox').hidden = !hex;
    $('colourMusic').classList.toggle('sel', settings.maskColourMusic);
    $('colourMusicHint').textContent = settings.maskColourMusic ? COLOUR.musicOn : COLOUR.musicOff;
    if (settings.wheelOpen) drawWheel();
  }
  function renderShuffle(now) {
    $('shuffleCard').hidden = KILL.shuffle;
    if (KILL.shuffle) return;
    const on = settings.shuffle, n = label();
    $('shuffle').classList.toggle('sel', on);
    $('shuffleAmt').hidden = !on;
    for (const b of $('shuffleAmt').children) b.classList.toggle('sel', b.dataset.amount === settings.shuffleAmount);
    $('shuffleHint').textContent = settings.mask ? SHUFFLE.mask : L.VENUES.includes(settings.bg) ? 'Venue locked. Lights follow the music.' : L.BACKGROUNDS.indexOf(settings.bg) >= 3 ? SHUFFLE.hero(n) : SHUFFLE.heroOwnBg(n);
    const snd = st.srv && st.srv.mask ? st.srv.mask.sound : null;
    // (the number is shown to the nearest 2 and only changes when the beat moved by 3: it must not flicker)
    if (!now.bpm) st.bpmShown = 0; else if (!st.bpmShown || Math.abs(now.bpm - st.bpmShown) >= 3) st.bpmShown = Math.round(now.bpm / 2) * 2;
    $('shuffleNow').textContent = !on ? SHUFFLE.off : !live.on ? SHUFFLE.needOn : now.bpm ? SHUFFLE.beat(st.bpmShown) : snd && snd.src === 'voice' && snd.pc !== 'starting' ? SHUFFLE.voice : SHUFFLE.waiting;
  }

  // ---- the colour wheel: round the ring is the colour (hue), the edge is rich and the middle pale (saturation); the
  // slider next to it is the brightness. Drawn once per brightness into the canvas; the ring marks his colour.
  const wheel = $('wheel'), wctx = wheel.getContext('2d');
  let wheelV = -1, wheelImg = null;
  const hsvNow = () => L.hexToHsv(settings.maskColour) || { h: 350, s: 0.86, v: 0.9 };
  function drawWheel() {
    const W2 = wheel.width, R = W2 / 2 - 6, c = W2 / 2, hsv = hsvNow(), v = Math.max(0.35, hsv.v);
    if (document.activeElement !== $('bright')) $('bright').value = v;
    if (wheelV !== v || !wheelImg) {
      wheelV = v; wheelImg = wctx.createImageData(W2, W2);
      const d = wheelImg.data;
      for (let y = 0; y < W2; y++) for (let x = 0; x < W2; x++) {
        const dx = x - c, dy = y - c, r = Math.hypot(dx, dy), i = (y * W2 + x) * 4;
        if (r > R + 1) { d[i + 3] = 0; continue; }
        const hex = L.hsvToHex(Math.atan2(dy, dx) * 180 / Math.PI + 90, Math.min(1, r / R), v);
        d[i] = parseInt(hex.slice(1, 3), 16); d[i + 1] = parseInt(hex.slice(3, 5), 16); d[i + 2] = parseInt(hex.slice(5, 7), 16); d[i + 3] = r > R ? Math.round(255 * (R + 1 - r)) : 255;
      }
    }
    wctx.clearRect(0, 0, W2, W2); wctx.putImageData(wheelImg, 0, 0);
    if (settings.maskColour) {
      const a = (hsv.h - 90) * Math.PI / 180, r = hsv.s * R, mx = c + Math.cos(a) * r, my = c + Math.sin(a) * r;
      wctx.lineWidth = 4; wctx.strokeStyle = '#000'; wctx.beginPath(); wctx.arc(mx, my, 11, 0, Math.PI * 2); wctx.stroke();
      wctx.lineWidth = 2.5; wctx.strokeStyle = '#fff'; wctx.beginPath(); wctx.arc(mx, my, 11, 0, Math.PI * 2); wctx.stroke();
    }
  }
  function wheelPick(e) {
    const b = wheel.getBoundingClientRect(), R = b.width / 2 - 6 * b.width / wheel.width, dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
    setMaskColour(L.hsvToHex(Math.atan2(dy, dx) * 180 / Math.PI + 90, Math.min(1, Math.hypot(dx, dy) / R), Number($('bright').value) || 0.9));
  }
  let wheelDown = false;
  wheel.addEventListener('pointerdown', (e) => { wheelDown = true; e.preventDefault(); wheelPick(e); });
  window.addEventListener('pointermove', (e) => { if (wheelDown) wheelPick(e); });
  window.addEventListener('pointerup', () => { wheelDown = false; });
  window.addEventListener('pointercancel', () => { wheelDown = false; });

  // ---- the picture he drags in. It shows what OBS shows (the small picture the avatar page sends while ON); when that
  // is not there (OFF, or OBS is not showing the source) a circle with the character's picture shows where it will sit.
  // The same numbers place the circle and the real character, so what he drags is where it lands.
  const stage = $('stage'), sctx = stage.getContext('2d'), tiles = {};
  // where the face is in the 9:16 picture at home (parts of the picture): its middle and its height; measured on the renders
  const FACE_AT = { ryo: { cx: 0.5, cy: 0.36, h: 0.40 }, melanie: { cx: 0.5, cy: 0.36, h: 0.40 }, mask: { cx: 0.5, cy: 0.45, h: 0.56 } };
  FACE_AT.cat07={cx:.5,cy:.35,h:.38}; FACE_AT.hatter15={cx:.5,cy:.39,h:.35};
  function tile(id) { if (!tiles[id]) { const im = new Image(); im.src = id === 'mask' ? 'assets/ui/mask.svg' : 'assets/ui/' + id + '.jpg'; tiles[id] = im; } return tiles[id].complete && tiles[id].naturalWidth ? tiles[id] : null; }
  function drawStage() {
    requestAnimationFrame(drawStage);
    if (KILL.place || document.visibilityState !== 'visible' || (fitting && !stageVisible)) return;
    const Wp = stage.width, Hp = stage.height, id = who(), p = placeNow(), f = FACE_AT[id], fresh = performance.now() - (st.pvAt || -1e9) < 1500, real = live.on && st.pvImg && st.pvWho === id && (fresh || performance.now() - st.pvAt < 600000);
    sctx.fillStyle = '#0a0706'; sctx.fillRect(0, 0, Wp, Hp);
    const cx = (f.cx + p.x) * Wp, cy = (f.cy - p.y) * Hp, r = f.h * p.zoom * Hp / 2;
    if (real) { sctx.imageSmoothingQuality = 'high'; sctx.drawImage(st.pvImg, 0, 0, Wp, Hp); }
    else {
      // the stand-in: a soft floor, and the character's picture in a circle where the face will be
      const g = sctx.createRadialGradient(Wp / 2, Hp * 0.42, 10, Wp / 2, Hp * 0.42, Hp * 0.7); g.addColorStop(0, '#2a1512'); g.addColorStop(1, '#0a0706'); sctx.fillStyle = g; sctx.fillRect(0, 0, Wp, Hp);
      const im = tile(id);
      sctx.save(); sctx.beginPath(); sctx.arc(cx, cy, r, 0, Math.PI * 2); sctx.clip();
      if (im) sctx.drawImage(im, cx - r, cy - r, 2 * r, 2 * r); else { sctx.fillStyle = '#3a0f17'; sctx.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
      sctx.restore();
      sctx.lineWidth = 3; sctx.strokeStyle = '#ff3b57'; sctx.beginPath(); sctx.arc(cx, cy, r, 0, Math.PI * 2); sctx.stroke();
    }
    // while he drags or sizes: corner marks round the face, so the hand has something to hold on to
    if (drag.on || performance.now() - drag.touchedAt < 900) {
      const k = r * 1.08, c = Math.max(10, k * 0.28);
      sctx.lineWidth = 3; sctx.strokeStyle = '#fff'; sctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { sctx.moveTo(cx + sx * k, cy + sy * (k - c)); sctx.lineTo(cx + sx * k, cy + sy * k); sctx.lineTo(cx + sx * (k - c), cy + sy * k); }
      sctx.stroke();
    }
    const note = real ? (fresh ? PLACE.real : PLACE.stale) : PLACE.ghost(label());
    if ($('stageNote').textContent !== note) $('stageNote').textContent = note;
  }
  // drag = move, wheel = size, two fingers = size. Window listeners (not pointer capture): the drag goes on outside the picture.
  const drag = { on: false, id: -1, x: 0, y: 0, px: 0, py: 0, touchedAt: -1e9, pts: new Map(), pinch: 0, zoom0: 1 };
  stage.addEventListener('pointerdown', (e) => {
    if (KILL.place) return;
    e.preventDefault();
    drag.armedAt = performance.now(); touchCard();
    drag.pts.set(e.pointerId, [e.clientX, e.clientY]);
    const p = placeNow();
    if (drag.pts.size === 2) { const [a, b] = [...drag.pts.values()]; drag.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; drag.zoom0 = p.zoom; drag.on = false; return; }
    drag.on = true; drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; drag.px = p.x; drag.py = p.y; drag.touchedAt = performance.now();
    stage.classList.add('drag');
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag.pts.has(e.pointerId)) return;
    drag.pts.set(e.pointerId, [e.clientX, e.clientY]); drag.touchedAt = performance.now();
    const b = stage.getBoundingClientRect();
    if (drag.pts.size >= 2 && drag.pinch) { const [a, c] = [...drag.pts.values()]; setPlace({ zoom: drag.zoom0 * Math.hypot(a[0] - c[0], a[1] - c[1]) / drag.pinch }, true); return; }
    if (drag.on && e.pointerId === drag.id) setPlace({ x: drag.px + (e.clientX - drag.x) / b.width, y: drag.py - (e.clientY - drag.y) / b.height }, true);
  });
  const dragEnd = (e) => { drag.pts.delete(e.pointerId); if (drag.pts.size < 2) drag.pinch = 0; if (e.pointerId === drag.id || !drag.pts.size) { drag.on = false; stage.classList.remove('drag'); render(); } };
  window.addEventListener('pointerup', dragEnd); window.addEventListener('pointercancel', dragEnd);
  // Fix round S1: the wheel over the picture SCROLLS THE PAGE, as everywhere else. It only sizes the character when he
  // pressed in the picture just before (within 4 s; each sizing turn keeps it going). A host scrolling down the page
  // with the mouse over the picture never resizes the character on stream by accident.
  const WHEEL_ARM_MS = 4000;
  stage.addEventListener('wheel', (e) => {
    if (KILL.place || performance.now() - (drag.armedAt || -1e9) > WHEEL_ARM_MS) return;      // not armed: the page scrolls
    e.preventDefault(); drag.armedAt = drag.touchedAt = performance.now();
    setPlace({ zoom: placeNow().zoom * Math.exp(-e.deltaY * 0.0012) });
  }, { passive: false });
  stage.addEventListener('pointermove', touchCard);
  for (const id of ['zoom', 'offx', 'offy', 'placeReset']) $(id).addEventListener('pointerdown', touchCard);

  // ------------------------------------------------------------------ V8: the puppet show card
  // The show itself runs on the avatar page in OBS (js/v8-show.js, next to the Mask). This card sends it the switches
  // (inside the `avatar` message) and commands ({ t: 'v8-cmd' }), and shows what it reports back about once a second
  // and at once when something changes (cooldowns, the fight, the vote, why a button is grey).
  const V8T = {
    onHint: 'Buttons, keys, chat and votes move the Mask. Switch this off and the Mask is exactly as it was before.',
    moves: 'Hold Goo or Fire head and it keeps going while you hold. The letter on a button is its key (it works while this window is in front).',
    movesFight: 'In a boss fight Goo and Fire head are your special attacks on chat (20 seconds between two).',
    off: 'Turn the avatar ON first.', wait: 'Waiting for the Mask in OBS ...',
    fight: 'Chat taps the screen to fire missiles at you. Open your mouth wide to eat them, turn your head to dodge, pucker for a shield, squint for laser eyes, yell to blast them all.',
    fightBetween: ' Only between songs.', fightAny: ' It can run while a song plays.',
    fightCam: 'Camera mode: the fight is on your real face, with the health bars above your head.',
    mouthMoves: 'Out of your mouth, in any fight (the Mask or camera mode):', handMoves: 'In camera mode: swat a missile away with a fast hand, push an open palm at the camera to blast them back, hold a fist to charge the face laser. The keys do the same when your hands are busy:',
    fightSong: 'A song is on air. The fight can start when it is over.', fightEar: 'I hear music playing. The fight can start when it stops.',
    fightGo: 'Start a fight: chat against you', fightStop: 'Press to call it off (nobody wins)', fightEnd: 'The ending is playing ...',
    noEar: 'I cannot tell whether a song is playing (LIVE Link is not connected and I hear no PC sound): start a fight only between songs.',
    vote: 'Chat types the number, or the word of an answer. After half a minute the winner happens by itself: he shrinks to an inch, goes HUGE, changes colour, makes a move, or the boss fight starts.',
    voteStart: 'Start a vote', voteStop: 'Stop the vote', voteOwn: 'Type a question and two to four answers first.',
    keys: 'Press "Change", then the key you want: a letter, a number or F1 - F10. Esc = leave it as it is.', keyBad: 'That key cannot be used (Space, Enter, Tab, the arrows, F5, F11 and F12 belong to the window). Pick a letter, a number or F1 - F10.',
    hands: 'Hold a hand up by your face: right hand = angel, left = devil.', handsNone: 'Hold a hand up by your face: right hand = angel, left = devil. (I do not see a hand right now.)',
  };
  // ------------------------------------------------------------------ V9 GALAXY: the Galaxy card (js/v9/galaxy.js on the avatar page does the work)
  const GXT = {
    hint: 'Press {key} and a galaxy blooms between your hands. Pinch it to grab it, let go fast to throw it, hold both fists to crush it into a black hole, burst them open for a supernova. {key} again sends it away.',
    keyOff: 'The galaxy key is off. Switch it on to use it.', off: 'Turn the avatar ON first.', wait: 'Waiting for the Mask in OBS ...',
    cam: 'In camera mode it is drawn over your camera, between your real hands (the black hole is a real black disc on your picture).',
    face: { shown: 'While it is out your Mask stays as it is.', dim: 'While it is out your Mask is dimmed.', hidden: 'While it is out your Mask is hidden: only the galaxy, as in the Visualizer.' },
    chatOn: 'Chat can play with it too, and only like this: a gift flashes it (1,000 coins or more is a supernova, 5,000 a bigger one), likes make it sparkle, and a viewer can type !boom (a supernova) or !red / !gold / !white (its colour), once every 30 seconds each. Never while you are holding it, and never out of your black hole.', chatOff: 'Only you play with it.',
    fxOn: 'On: glowing particles gather between your hands. Pinch to catch them, fling to throw them, open your hands wide to push them out. While your galaxy is out it takes their place.',
    fxOff: 'Off: nothing is drawn between your hands (your galaxy key still works).',
    fxPowers: 'Your hands are read. Draw a sign from the Spellbook, or press Fire or Space. Choose Off to stop.',
    form: { galaxy: 'The galaxy is out', blackhole: 'A black hole', supernova: 'Supernova!' },
  };
  const GXL = { galaxy: 'Galaxy (call it up / send it away)', blackhole: 'Galaxy: black hole', supernova: 'Galaxy: supernova' };
  const gxAck = () => { const k = st.maskAck && st.maskAck.galaxy; return live.on && k && performance.now() - st.maskAckAt < 3500 ? k : null; };
  function galaxySet(patch) { claim(); settings.galaxy = L.cleanGalaxy({ ...settings.galaxy, ...patch }); save(); sendAvatar(); renderGalaxy(); }
  /** his galaxy key or a button on the card: sent as his key (the avatar page asks the galaxy with src 'key') */
  function galaxyTap(a) { if (!settings.mask || !settings.galaxy.on || !live.on || !L.GALAXY_ACTIONS.includes(a)) return; v8Cmd({ action: 'tap', name: a, from: 'key' }); }
  /** V9 HANDS IN THE SHOW: the deck's Hand effect switch and the one on the Galaxy card: Particle Play between his hands */
  // LEAD (perf2 review F1): with Magic Auto on, start in FIRE (gestures armed) as before; otherwise Flow on the 3.1 desk.
  let handMode = show31 && settings.handFx ? (window.RVMagicAuto?.on === true ? 'fire' : 'flow') : 'off', customHands = false;
  // SHOW 3.1 MAGIC AUTO (js/v9/magic-auto.js): with the master on, the hands start in FIRE (gestures armed) in every stage
  // mode instead of Off, on every launch. Off / Flow / Fire still switch them by hand; Off stays off until he picks again
  // or presses the master again.
  const MAGIC = { faceMovesOff: false };
  function magicArm(byHand) {
    if (byHand && !automaticHands()) return;
    if (window.RVMagicAuto?.on !== true || !L.v9Shows('handfx') || (!byHand && settings.handsOff === true)) return;
    if (handMode === 'off' || !settings.handFx) { settings.handFxKind = 'powers'; settings.handFx = true; customHands = false; handMode = 'fire'; }
    if (byHand) { save(); sendAvatar(); render(); }
  }
  let magicWas = window.RVMagicAuto?.on === true;
  window.addEventListener('rv-magic-auto', (e) => { if (e.detail?.source !== 'desk') return; if (e.detail.on && !magicWas) magicArm(true); magicWas = !!e.detail.on; sendAvatar(); });
  magicArm(false);
  // SHOW 3.1 (sweep B1, Dec 19): setup, calibration and the desk opening only PAUSE the hand powers. handsHold(true) keeps
  // what he had and switches them off; handsHold(false) gives it back (Fire / Flow / Custom, or Off if he had picked Off).
  // His own pick (chooseHandMode / the Hand effect switch) always wins and drops a held one.

  // Opening the desk before the phone is ready is not a manual Off.
  // Keep automatic effects suspended until the same host has a running
  // portrait and two advancing captures from a usable camera.
  function deferHands() {
    // What he had when setup began, or what is already waiting to come back. A
    // hand-picked effect counts just as much as an automatic one.
    const waiting=deferredHands&&sameOwner(deferredHands.owner)?deferredHands.mode:'';
    const mode=handHeld!==null?resumeHands()==='off'&&waiting?waiting:resumeHands():waiting||(settings.handFx?handMode:'off');
    if (!show31 || !['fire','flow','space'].includes(mode)) {
      chooseHandMode('off');
      return;
    }
    deferredHands={owner:handOwner(),mode,count:0,frame:null,source:'',at:0};
    handHeld='off';
    if(!handsSetupOpen())handsHold(false);
  }
  function tryResumeHands() {
    const pending=deferredHands;
    if(!pending)return;
    if(!sameOwner(pending.owner)||settings.handFx||!L.v9Shows('handfx')) {
      deferredHands=null;
      handManual=true;
      return;
    }
    const v=window.__vt;
    const reset=()=>{pending.count=0;pending.frame=null;pending.at=0;};
    if(handHeld!==null||handsSetupOpen()||!v?.live?.on||!v.st?.relay||window.RVHostCheck?.canAnimate?.()!==true){reset();return;}
    const stats=v.tracker?.()?.stats;
    const phone=stats?.phone?.live===true;
    const source=phone?'phone':'camera';
    const frame=phone?stats.phone.faces:stats?.frames?.face;
    if(!Number.isSafeInteger(frame)||frame<1){reset();return;}
    const now=Date.now();
    if(pending.source!==source||frame<pending.frame||now<pending.at||now-pending.at>1200)reset();
    pending.source=source;
    if(frame===pending.frame)return;
    if(pending.frame!==null)pending.count++;
    pending.frame=frame;pending.at=now;
    if(pending.count<2)return;
    const mode=pending.mode==='fire'&&window.RVMagicAuto?.on===false?'flow':pending.mode;
    deferredHands=null;
    chooseHandMode(mode,true);
  }
  function handsHold(on) {
    if (!L.v9Shows('handfx')) return;
    if (on) {
      if (handHeld === null) {
        heldHost = handOwner();
        handHeld = settings.handFx ? (customHands ? 'custom' : handMode) : 'off';
        handHeldAt = Date.now();
        handFxSet(false, true);
      }
      return;
    }
    if (handHeld === null || handsSetupOpen()) return;
    const back = sameOwner(heldHost) ? handHeld : 'off';
    if (back !== handHeld) handManual = true;
    handHeld = null;
    if (back !== 'off' && !settings.handFx) chooseHandMode(back, true);
    else sendAvatar(); // pickup resumes independently even when the user chose Off
  }
  /** the hand magic of the person who hosts now, also while setup holds it or it waits for a face */
  function wantedHands() {
    if (deferredHands && sameOwner(deferredHands.owner)) return deferredHands.mode;
    return handHeld !== null ? resumeHands() : settings.handFx ? (customHands ? 'custom' : handMode) : 'off';
  }
  /** hand effects Off belongs to the person who pressed it: kept for the one who leaves, given back to the one who comes (after hostHands) */
  function hostOff(from, to, was) {
    settings.handsOffOf = { ...settings.handsOffOf, [from]: was === true };
    settings.handsOff = settings.handsOffOf[to] === true; save();
  }
  /** somebody else hosts now: their own magic. While a scan or setup is open it waits, like everybody's. */
  function hostHands(mode) {
    chooseHandMode(mode === 'off' || handsSetupOpen() ? 'off' : mode);
    if (mode !== 'off' && handsSetupOpen()) { handHeld = mode; heldHost = handOwner(); handHeldAt = Date.now(); }
  }
  function handOwner() {
    return JSON.stringify([window.__vt?.st?.srv?.lookScope || '', window.VTShowTab?.hostSlot?.() || 1]);
  }
  // The site's answer may arrive in the middle of setup. No name yet and a name
  // are the same host. Two different names are not.
  function sameOwner(was) {
    const now = handOwner();
    if (was === now) return true;
    try { const [a, m] = JSON.parse(was), [b, n] = JSON.parse(now); return m === n && (!a || !b); } catch { return false; }
  }
  function resumeHands() {
    return handHeld !== null && sameOwner(heldHost) ? handHeld : 'off';
  }
  // Why nothing can be drawn now, and the one key that fixes it. null: it can.
  function drawingOff() {
    const on = () => chooseHandMode('flow');
    if (!window.__vt?.live?.on) return { why: 'Drawing starts with your portrait. Turn it on first.', key: '', fix() {} };
    if (settings.camMode && settings.groupCam) return { why: 'Group camera does not read hands.', key: '', fix() {} };
    if (handsSetupOpen()) return { why: 'Drawing waits until calibration is closed.', key: '', fix() {} };
    if (deferredHands) return { why: 'Drawing waits for a steady face and turns on by itself.', key: 'Turn on now', fix() { chooseHandMode(deferredHands?.mode || 'flow'); } };
    if (handHeld !== null) return { why: 'Drawing is still held by setup.', key: 'Turn on now', fix() { chooseHandMode(['flow', 'fire', 'space'].includes(handHeld) ? handHeld : 'flow'); } };
    if (!settings.handFx || !['flow', 'fire', 'space'].includes(handMode)) return { why: 'Drawing is off.', key: 'Turn on drawing', fix: on };
    if (settings.handFxKind !== undefined && settings.handFxKind !== 'powers' || customHands) return { why: 'Another hand effect is on, so drawing is off.', key: 'Turn on drawing', fix: on };
    return null;
  }
  function handsSetupOpen() { try { const T = window.VTShowTab, H = window.RVHostCheck; return !!(T && ((T.calibrating && T.calibrating()) || (T.fitting && T.fitting())) || (H && H.active && H.active())); } catch (e) { return true; } }
  function automaticHands() { return !handManual && !deferredHands && handHeld === null && !handsSetupOpen(); }
  function followHands(mode) {
    if (!automaticHands() || !L.v9Shows('handfx') || !['fire','flow','off'].includes(mode)) return false;
    if (mode !== handMode) chooseHandMode(mode, true);
    return true;
  }
  setInterval(() => {
    if (deferredHands) tryResumeHands();
    if (handHeld === null) return;
    if (handsSetupOpen()) { handHeldAt = Date.now(); return; }
    if (Date.now() - handHeldAt > 120000) {
      if (window.RVHostCheck?.canAnimate?.() === false) deferHands();
      else handsHold(false);
    }
  }, 320);
  function chooseHandMode(mode, automatic = false) {
    if (!L.v9Shows('handfx') || (mode !== 'off' && handsSetupOpen())) return;
    if (!automatic) { handManual = true; if (mode === 'off') globalThis.RVSpellDesk?.end?.(); }      // off also ends the running spell; the pads end it for any other effect
    deferredHands=null;
    handHeld = null;
    settings.handFxKind = 'powers';
    customHands = mode === 'custom' && !show31;      // one magic system: an old saved Custom opens the drawn spells
    if (mode === 'custom') mode = 'fire';
    handMode = ['flow','fire','space'].includes(mode) ? mode : 'off';
    HANDS.test = null;
    handFxSet(handMode !== 'off', automatic);
  }
  /** WHAT IS ON MY SHOW: the parts that had no plain switch of their own. false = not one of these. */
  function showPart(id, on) {
    if (!['hype', 'mochis', 'names', 'cannon'].includes(id)) return false;
    claim();
    if (id === 'hype') {
      if (on && settings.hypeBar === 'off') settings.hypeBar = settings.hypeBarWas !== 'off' && L.HYPE_BARS.includes(settings.hypeBarWas) ? settings.hypeBarWas : 'auto';
      else if (!on && settings.hypeBar !== 'off') { settings.hypeBarWas = settings.hypeBar; settings.hypeBar = 'off'; }
    } else if (id === 'mochis') settings.mochisOn = on === true;
    else if (id === 'names') settings.rollcall = on === true;
    else settings.msl = on === true;
    save(); sendAvatar(); render();
    if (id === 'cannon') { mslSend(); renderMsl(); }
    return true;
  }
  /** The host's own press on a hand effect key. Off is kept for the next start; setup, calibration, a host switch and a
   *  practice run use chooseHandMode('off') and only pause it. */
  function pickHands(mode) {
    chooseHandMode(mode);
    settings.handsOff = handMode === 'off' && mode === 'off'; save();
  }
  function handFxSet(on, automatic = false) {
    if (!L.v9Shows('handfx') || (on && handsSetupOpen())) return;
    if (!automatic) { deferredHands=null; handHeld = null; handManual = true; }
    if (!automatic) claim();
    settings.handFx = !!on;
    if (on && !automatic) settings.handsOff = false;
    if (!on) { handMode = 'off'; customHands = false; HANDS.test = null; }
    else if (handMode === 'off') handMode = 'flow';
    if (handHeld === null) save();
    sendAvatar(); renderGalaxy();
  }
  function wireGalaxy() {
    $('handFx').addEventListener('click', () => { pickHands(settings.handFx ? 'off' : 'flow'); $('handFx').blur(); });
    for (const b of $('handFxKind').children) b.addEventListener('click', () => { claim(); settings.handFxKind = b.dataset.kind === 'particle' ? 'particle' : 'powers'; save(); sendAvatar(); renderGalaxy(); b.blur(); });      // DEC 9 HANDS v2
    if (window.VTHandsCard && $('handsCard')) { let ready = false; HANDS.card = window.VTHandsCard.mount($('handsCard'), { send: (msg) => { if (typeof msg.test === 'string') HANDS.test = { action: msg.test, n: ++HANDS.testN }; if (ready) { claim(); sendAvatar(); } } }); ready = true; }      // DEC 9 HANDS v2: the Hands card
    $('gxOn').addEventListener('click', () => { galaxySet({ on: !settings.galaxy.on }); $('gxOn').blur(); });
    for (const [id, a] of [['gxCall', 'galaxy'], ['gxBlackhole', 'blackhole'], ['gxSupernova', 'supernova']]) $(id).addEventListener('click', () => { galaxyTap(a); $(id).blur(); });
    for (const b of $('gxPalette').children) b.addEventListener('click', () => { galaxySet({ palette: b.dataset.palette }); b.blur(); });
    for (const b of $('gxFace').children) b.addEventListener('click', () => { galaxySet({ face: b.dataset.face }); b.blur(); });
    $('gxChat').addEventListener('click', () => { galaxySet({ chat: !settings.galaxy.chat }); $('gxChat').blur(); });
    $('gxReset').addEventListener('click', () => { galaxySet({ ...L.GALAXY_DEFAULTS }); $('gxReset').blur(); });
    // its keys (O, D, N unless he changed them), while this window is in front: with the Puppet show off too; never while he types in a box
    const typing = (e) => { const tag = e.target && e.target.tagName; return tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range'); };
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || v8.keyWait || e.ctrlKey || e.altKey || e.metaKey || typing(e) || !settings.mask) return;      // ("Change" a key: that press is the new key, not a galaxy)
      const a = L.keyAction(settings.v8Keys, e.code); if (!L.GALAXY_ACTIONS.includes(a)) return;
      e.preventDefault(); if (!e.repeat) galaxyTap(a);
    }, true);
    setInterval(() => { if (settings.mask && document.visibilityState === 'visible') renderGalaxy(); }, 500);
  }
  function renderGalaxy() {
    const card = $('galaxyCard'); card.hidden = !settings.mask || !(L.v9Shows('galaxy') || L.v9Shows('handfx'));
    if (card.hidden) return;
    $('handFx').classList.toggle('sel', settings.handFx); $('handFx').hidden = $('handFxHint').hidden = !L.v9Shows('handfx');
    $('handFxHint').textContent = settings.handFx ? (settings.handFxKind === 'particle' ? GXT.fxOn : GXT.fxPowers) : GXT.fxOff;
    for (const b of $('handFxKind').children) b.classList.toggle('sel', b.dataset.kind === settings.handFxKind);      // DEC 9 HANDS v2
    $('handFxKind').hidden = show31 || !L.v9Shows('handfx'); if ($('handsCard')) $('handsCard').hidden = !L.v9Shows('handfx') || settings.handFxKind === 'particle';
    const g = settings.galaxy, k = gxAck(), kl = (a) => L.keyLabel(settings.v8Keys[a]), out = !!(k && k.form && k.form !== 'none');
    $('gxOn').classList.toggle('sel', g.on);
    $('gxHint').textContent = (g.on ? GXT.hint.split('{key}').join(kl('galaxy') || 'its key') : GXT.keyOff) + (settings.camMode ? ' ' + GXT.cam : '');
    const c = $('gxCall'); c.disabled = !g.on || !live.on || !k; c.classList.toggle('run', out && !c.disabled);
    $('gxCallText').textContent = out ? 'SEND IT AWAY' : 'GALAXY';
    $('gxCallWhy').textContent = !g.on ? GXT.keyOff : !live.on ? GXT.off : !k ? GXT.wait : (out ? (GXT.form[k.form] || '') + '. ' : '') + 'Key: ' + (kl('galaxy') || 'none');
    $('gxBlackhole').disabled = $('gxSupernova').disabled = !out || !g.on;
    $('gxBlackhole').textContent = (k && k.form === 'blackhole' ? 'Back to the galaxy' : 'Black hole') + (kl('blackhole') ? '  [' + kl('blackhole') + ']' : '');
    $('gxSupernova').textContent = 'Supernova' + (kl('supernova') ? '  [' + kl('supernova') + ']' : '');
    for (const b of $('gxPalette').children) b.classList.toggle('sel', b.dataset.palette === g.palette);
    for (const b of $('gxFace').children) b.classList.toggle('sel', b.dataset.face === g.face);
    $('gxChat').classList.toggle('sel', g.chat);
    $('gxNote').textContent = GXT.face[g.face] + ' ' + (g.chat ? GXT.chatOn : GXT.chatOff);
  }
  const V8M = window.VTShow ? window.VTShow.MOVES : [], V8L = window.VTShow ? window.VTShow.MOVE_LABEL : {};
  const HANDM = window.VTShow && window.VTShow.HAND_MOVES ? window.VTShow.HAND_MOVES : [], HANDL = window.VTShow && window.VTShow.HAND_LABEL ? window.VTShow.HAND_LABEL : {};      // V9: his hands in a fight
  const v8 = { held: {}, keyWait: '', note: '', noteAt: -1e9, barsAt: -1e9 };
  const v8Ack = () => {
    if (!settings.mask) { const h = st.heroAck && st.heroAck.v8; return h && performance.now() - st.heroAckAt < 3500 ? h : null; }      // HOST BOSS: a host's fight reports in the host's own ack
    const k = st.maskAck && st.maskAck.v8; return k && performance.now() - st.maskAckAt < 3500 ? k : null;
  };
  const v8Cmd = (o) => { claim(); send({ t: 'v8-cmd', ...o }); };
  // V9 ROLL CALL: a request to LIVE Link (the parent). The VTuber app passes on only the names on its list
  // (one-click.js HOST_REQUESTS); LIVE Link answers with the board's events, which reach the avatar page.
  const hostReq = (req, arg) => { if (typeof req !== 'string') return; claim(); if (arg) send({ t: 'host-req', req, arg }); else send({ t: 'host-req', req }); };
  // DEC 9 VOTES: "Whose song is up next?" The avatar page's show asks (its status: songNext.ask / songNext.move); this
  // window passes each ask on to LIVE Link ONCE (host-req; one-click.js checks the argument again), and LIVE Link's answers
  // come back on the viewers' road to the avatar page.
  const snSent = { ask: '', vote: '' };
  function songNextRelay() {
    const k = v8Ack(), sn = k && live.on ? k.songNext : null; if (!sn) return;
    if (sn.ask && sn.ask !== snSent.ask) { snSent.ask = sn.ask; hostReq('songnext-candidates', { ask: sn.ask }); }
    if (sn.move && sn.move.vote && sn.move.vote !== snSent.vote) { snSent.vote = sn.move.vote; hostReq('songnext-move', { vote: sn.move.vote, song: sn.move.song }); }
  }
  /** the avatar page's word on the roll call board (null while none is up, or its answer is old) */
  const rollcallAck = () => {
    const page = settings.mask ? st.maskAck : st.heroAck;
    const stamp = settings.mask ? st.maskAckAt : st.heroAckAt;
    return page?.rollcall && performance.now() - stamp < 3500 ? page.rollcall : null;
  };
  // V9 COLOURS (js/v9/theme.js): the deck's colour theme, strobe switch and intensity, to the avatar page (the relay keeps the newest)
  const themeCmd = (o) => { claim(); send({ t: 'v9-theme', theme: String((o && o.theme) || 'crimson'), strobe: !!(o && o.strobe === true), intensity: Math.max(0, Math.min(100, Math.round(Number(o && o.intensity) || 0))), ...(o && o.own === true ? { own: o.own === true } : null), ...(o && o.cbeat === true ? { cbeat: true } : null), ...(o && o.gshift === true ? { gshift: true } : null) }); };      // (DEC 9: own = his colour over the theme; cbeat / gshift = the beat colour modes; each sent only when on)
  // ------------------------------------------------------------------ V9 SHOW OPENING (V9-SHOW-OPEN.md)
  // Two buttons. The avatar page does the work (js/v9-show-page.js) and reports back in its answers (`show`).
  // Dec 18: the countdown runs over EVERY host (js/v9-show-any.js on the avatar page, `showAny` in either page's answer); the
  // Mask's own opening (`show`) when the Mask runs it. Whichever has a countdown up is the one the buttons read.
  const showAck = () => {
    const fresh = (at) => performance.now() - at < 3500;
    const k = st.maskAck && fresh(st.maskAckAt) ? st.maskAck.show || null : null;
    const any = settings.mask ? (st.maskAck && fresh(st.maskAckAt) ? st.maskAck.showAny || null : null) : (st.heroAck && fresh(st.heroAckAt) ? st.heroAck.showAny || null : null);
    if (any && any.state !== 'off') return any;
    if (k && settings.mask && (k.state !== 'off' || k.running)) return k;
    return (settings.mask && k) || any || null;
  };
  const showCmd = (o) => { if (!L.v9Shows('countdown')) return; claim(); send({ t: 'show-cmd', ...o }); };
  function wireShow() {
    const start = $('showStart'), fireB = $('showFire'); if (!start || !fireB) return;
    if (show31 && fitting && $('showMin')?.value === '10') $('showMin').value = '1';
    start.addEventListener('click', () => {
      if (show31 && fitting && !live.on) { renderShow(); return; }
      const k = showAck(); if (k && k.state === 'card') showCmd({ do: 'stop' }); else showCmd({ do: 'countdown', seconds: Math.round(60 * Math.min(60, Math.max(0.5, Number($('showMin').value) || (show31 && fitting ? 1 : 10)))), music: musicNow(), host: String(window.RVShowHost || '').slice(0, 80) }); start.blur(); });
    fireB.addEventListener('click', () => { showCmd({ do: 'transform' }); fireB.blur(); });
    // Portrait stays visual-only. Eligible owners opt in through the desk's separate verified output.
    for(const id of ['showMusic','showVol','showMusicFade']){
      const b=$(id);
      if(b){b.disabled=true;b.title='Visual countdown only here. Eligible owners can play music from Audience cards.';}
    }
    renderShow();
    setInterval(renderShow, 500);
  }
  const musicNow = () => ({ on: false, vol: 0 });      // COUNTDOWN MUSIC
  function renderShow() {
    const card = $('showCard'); if (!card) return;
    // Dec 18: the countdown works over EVERY host (3D, classic, the Masks, Face Cam): js/v9-show-any.js on the avatar page.
    // Only the Transform button (his real face <-> the Mask) stays the Mask's, outside camera mode.
    card.hidden = !L.v9Shows('countdown'); if (card.hidden) return;
    $('showStart').disabled = show31 && fitting && !live.on;
    if($('showStart').disabled){
      $('showStart').textContent='Start countdown';
      $('showHint').textContent='Start the portrait first. Pausing it cancels the opening.';
      $('showFire').disabled=true;
      return;
    }
    const k = showAck(), up = !!(k && k.state === 'card'), tfMask = settings.mask && !settings.camMode;
    renderMusic(k);
    $('showStart').textContent = up ? 'Stop the countdown' : 'Start countdown';
    if (!tfMask) { $('showFire').disabled = true; $('showFire').textContent = 'BACK TO MY REAL FACE'; $('showFireHint').textContent = settings.mask ? 'Camera mode is on: the Transform is the Mask\'s, switch Camera mode off for it. The countdown works here.' : 'The Transform is the Mask\'s: pick MASK at the top for it. The countdown works with this host.';
      $('showHint').textContent = up ? Math.floor(k.left / 60) + ':' + String(k.left % 60).padStart(2, '0') + ' left. Ignition ' + Math.round(k.meter * 100) + ' % (' + k.taps + ' taps, ' + k.gifts + ' gifts). The time does not change.'
        : 'Minutes until you start (0.5 = 30 seconds). Your host sleeps behind the countdown card on the glowing wires; taps, gifts and new viewers wake it. At zero the card burns away on the beat and your host is live. Taps and gifts never change the time.';
      return; }
    $('showFire').disabled = !live.on || (up && k.left > 0);
    $('showFire').textContent = k && k.queued ? 'QUEUED (press again to cancel)' : k && k.running ? 'TRANSFORMING... (press to go straight back)' : k && k.state === 'real' ? 'TRANSFORM INTO THE MASK' : 'BACK TO MY REAL FACE';
    if (up) $('showHint').textContent = Math.floor(k.left / 60) + ':' + String(k.left % 60).padStart(2, '0') + ' left. Ignition ' + Math.round(k.meter * 100) + ' % (' + k.taps + ' taps, ' + k.gifts + ' gifts). The time does not change.';
    else $('showHint').textContent = 'Minutes until you start (0.5 = 30 seconds). The Mad Hatter sleeps on the tubes; taps, gifts and new viewers wake it. At zero its eyes spiral open and the live Mask takes over on a black void (never your camera). Taps and gifts never change the time.';
    $('showFireHint').textContent = !live.on ? 'Turn the Mask ON first.' : k && k.queued ? 'Your press is kept: it fires the moment this transform has landed.' : up ? 'The button wakes up when the countdown hits zero.' : k && k.state === 'real' ? 'Your real face burns into the Mask' + (k.beat ? ', on the next beat.' : '.') : 'The Mask burns away to your real face. Press again to come back.';
  }
  /** COUNTDOWN MUSIC: the switch, the volume, the fade button, and one plain sentence on what the music is doing */
  function renderMusic(k) {
    const mus = $('showMusic'), vol = $('showVol'), fadeB = $('showMusicFade'), hint = $('showMusicHint'); if (!mus || !vol || !fadeB || !hint) return;
    mus.classList.toggle('sel', false);
    vol.value = 0;
    $('showVolVal').textContent = 'Off';
    hint.textContent = 'Visual countdown only. Play artist submissions from the review desk.';
  }
  wireShow();
  // ------------------------------------------------------------------ V9 GIFT MISSILES (the Mask only; js/v9/missile-scene.js on the avatar page)
  // One switch and one volume, saved here and sent to the avatar page as v8-cmd actions (the relay keeps no v8-cmd, so a
  // page that loads again starts ON at 0.8): the page tells back what it has (`missiles` in its answers) and both are sent
  // again whenever they differ, at most every 2 s. Off = gifts set off the Mask's own gift effects, as before.
  // FIX-F (19 Dec): the turret also runs on the 3D hosts (their answers carry `missiles` too), so the switch is read from
  // whichever page answers now, and is sent and reconciled with or without a Mask. The lit state = the page's real state.
  const mslAckRaw = () => settings.mask ? [st.maskAck && st.maskAck.missiles, st.maskAckAt] : [st.heroAck && st.heroAck.missiles, st.heroAckAt];
  const mslAck = () => { const [k, at] = mslAckRaw(); return k && performance.now() - at < 3500 ? k : null; };
  const mslLit = () => { const k = live.on && performance.now() - mslSentAt > 2000 ? mslAck() : null; return k && typeof k.on === 'boolean' ? k.on : settings.msl !== false; };
  const mslNow = () => ({ action: 'missiles', on: settings.msl !== false, vol: Math.round(settings.mslVol * 100) / 100 });
  let mslSentAt = -1e9;
  function mslSend() { mslSentAt = performance.now(); v8Cmd(mslNow()); }
  function mslReconcile() {
    const k = mslAckRaw()[0]; if (!k || !panel.active) return;
    const w = mslNow();
    if ((k.on !== w.on || Math.abs((Number(k.vol) || 0) - w.vol) > 0.005) && performance.now() - mslSentAt > 2000) { mslSentAt = performance.now(); send({ t: 'v8-cmd', ...w }); }
  }
  function renderMsl() {
    const card = $('mslCard'); if (!card) return;
    $('mslOn').classList.toggle('sel', mslLit());      // FIX-F: the desk tile mirrors this, Mask or not
    card.hidden = !settings.mask; if (card.hidden) return;
    const k = live.on ? mslAck() : null, vol = $('mslVol');
    if (document.activeElement !== vol) vol.value = settings.mslVol;
    $('mslVolVal').textContent = Math.round(settings.mslVol * 100) + '%';
    $('mslHint').textContent = settings.msl === false ? "Off: gifts set off the Mask's own gift effects, as before."
      : k && k.failed ? 'The missiles could not start in OBS (' + k.failed + "), so gifts set off the Mask's own effects."
      : k && k.flying ? k.flying + (k.flying === 1 ? ' missile' : ' missiles') + ' in the air right now.'
      : 'A turret rises at the bottom left and fires every gift at the Mask: bigger gifts, bigger missiles. About 1 in 5 the Mask eats one or swats it away. EAT IT eats one in the air.';
  }
  { const b = $('mslOn'), v = $('mslVol');
    if (b && v) {
      let volAt = 0;
      b.addEventListener('click', () => { settings.msl = !mslLit(); save(); mslSend(); renderMsl(); b.blur(); });
      v.addEventListener('input', () => { settings.mslVol = Math.min(1, Math.max(0, Number(v.value) || 0)); save(); renderMsl(); const now = performance.now(); if (now - volAt > 120) { volAt = now; mslSend(); } });
      v.addEventListener('change', () => { mslSend(); v.blur(); });
    }
    setInterval(renderMsl, 1000);
  }
  const v8Say = (text) => { v8.note = text; v8.noteAt = performance.now(); renderV8(); };
  function v8Set(patch) { claim(); settings.v8 = L.cleanV8({ ...settings.v8, ...patch }); save(); sendAvatar(); render(); }
  /** press / let go of a move (a button or a key). Goo and Fire head keep going while held. */
  function v8Down(name) {
    if (KILL.v8 || !settings.mask || !settings.v8.on || v8.held[name]) return;
    if (!live.on) { v8Say(V8T.off); return; }
    v8.held[name] = true; v8Cmd({ action: 'down', name }); renderV8();
  }
  function v8Up(name) { if (!v8.held[name]) return; v8.held[name] = false; if (name === 'goo' || name === 'fire') v8Cmd({ action: 'up', name }); renderV8(); }
  function v8Fight() {
    if (KILL.v8 || !settings.v8.on) return;      // HOST BOSS: with a 3D or classic host on stage too (js/host28/host-boss.js)
    if (!live.on) { v8Say(V8T.off); return; }
    const k = v8Ack();
    if (k && k.fight) { if (k.fight.phase === 'intro' || k.fight.phase === 'fight') v8Cmd({ action: 'stop' }); return; }
    if (k && k.song && !settings.v8.fightSong) { v8Say(k.songSrc === 'ear' ? V8T.fightEar : V8T.fightSong); return; }      // (V9: only when "Fights during music" is off)
    hostReq('show-refresh');
    v8Cmd({ action: 'fight' });
  }
  /** RELEASE A, EAT IT: the Mask eats the song now. The Mask must be picked and the avatar on; the Puppet show switch is not asked. */
  function v8Eat() {
    if (KILL.v8 || !settings.mask) return;
    if (!L.eatLine({ on: live.on, ack: live.on ? v8Ack() : null }).can) return;
    v8.eatAt = performance.now(); v8Cmd({ action: 'eat' }); renderV8();
  }
  function v8Vote() {
    if (KILL.v8 || !settings.mask || !settings.v8.on) return;
    if (!live.on) { v8Say(V8T.off); return; }
    const k = v8Ack();
    if (k && k.vote && k.vote.active) { v8Cmd({ action: 'vote-stop' }); return; }
    const id = settings.v8Vote;
    if (id === 'own') {
      const c = window.VTShow.customVote($('v8OwnQ').value, $('v8OwnA').value);
      if (!c) { v8Say(V8T.voteOwn); return; }
      v8Cmd({ action: 'vote', custom: { question: c.question, options: c.options.map((o) => o.label) } });
    } else if (VPOOL && VPOOL.TYPES.includes(id) && id !== 'random') v8Cmd({ action: 'vote', type: id });      // DEC 9: the new kinds
    else v8Cmd(id === 'random' ? { action: 'vote' } : { action: 'vote', id });
  }
  // DEC 9 VOTES: one entry point for the control board (one tap = one vote): VTVoteKit.startVote(type)
  const VPOOL = window.VTVotePool || null;
  const VOTE_TITLES = { 'song-next': 'Whose song is up next?', rate: 'Rate this song 1-10', verdict: 'Hit or Miss / Fire or Trash', 'pick-world': 'Chat picks the world', 'pick-look': 'Chat picks the look', 'pick-power': 'Chat picks the next hand power', predict: 'Prediction', trivia: 'Music trivia', genre: 'Genre guess' };
  window.VTVoteKit = {
    /** the types a button may start: VTVotePool.TYPES ('random', 'song-next', 'rate', ...) and the old vote ids */
    types: () => (VPOOL ? VPOOL.TYPES.slice() : ['random']).concat(window.VTShow ? window.VTShow.VOTES.map((v) => v.id) : []),
    titles: VOTE_TITLES,
    /** start a vote now -> false when it cannot (the Mask off, the show off, the avatar off, a vote already up) */
    startVote(type) {
      if (KILL.v8 || !settings.mask || !settings.v8.on || !live.on || typeof type !== 'string') return false;
      if (!this.types().includes(type)) return false;
      const k = v8Ack(); if (k && k.vote && k.vote.active) return false;
      v8Cmd(type === 'random' ? { action: 'vote' } : VPOOL && VPOOL.TYPES.includes(type) ? { action: 'vote', type } : { action: 'vote', id: type });
      return true;
    },
    stop() { v8Cmd({ action: 'vote-stop' }); return true; },
    /** a prediction chat made: what happened (the option's index) -> the shout-out of who called it */
    settle(i) { const k = v8Ack(); if (!k || !k.predict || !(i >= 0 && i < k.predict.labels.length)) return false; v8Cmd({ action: 'vote-settle', i }); return true; },
    /** what the board shows: the vote up now, a prediction waiting to be settled */
    state() { const k = v8Ack(); return { vote: k ? k.vote : null, predict: k ? k.predict : null, songNext: k ? k.songNext : null }; },
  };
  function buildV8() {
    if (KILL.v8) return;
    for (const name of V8M) {
      const b = document.createElement('button'); b.className = 'mv'; b.dataset.move = name;
      b.innerHTML = '<span></span><b></b><small></small><u></u>'; b.firstChild.textContent = V8L[name];
      b.addEventListener('pointerdown', (e) => { if (e.button) return; try { b.setPointerCapture(e.pointerId); } catch (err) { /* no capture */ } v8Down(name); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => v8Up(name));
      b.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) v8Down(name); });
      b.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') v8Up(name); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      $('v8Moves').appendChild(b);
    }
    const sel = $('v8VoteWhich');
    for (const [id, text] of [['random', 'Pick one for me'], ...(VPOOL ? VPOOL.TYPES.filter((t) => t !== 'random').map((t) => [t, VOTE_TITLES[t] || t]) : []), ...window.VTShow.VOTES.map((v) => [v.id, v.title]), ['own', 'My own question ...']]) { const o = document.createElement('option'); o.value = id; o.textContent = text; sel.appendChild(o); }
    sel.value = [...sel.options].some((o) => o.value === settings.v8Vote) ? settings.v8Vote : 'random';
    sel.addEventListener('change', () => { settings.v8Vote = sel.value; save(); renderV8(); });
    for (const [id, text] of [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]) { const b = document.createElement('button'); b.className = 'opt'; b.dataset.bars = id; b.textContent = text; b.addEventListener('click', () => { v8.barsAt = performance.now(); v8Set({ bars: L.V8_BARS[id] }); b.blur(); }); $('v8Bars').appendChild(b); }
    $('v8BarsY').addEventListener('input', (e) => { v8.barsAt = performance.now(); v8Set({ bars: Number(e.target.value) }); });
    $('v8On').addEventListener('click', () => { v8Set({ on: !settings.v8.on }); $('v8On').blur(); });
    $('v8Rand').addEventListener('click', () => { v8Set({ rand: !settings.v8.rand }); $('v8Rand').blur(); });
    $('v8Chat').addEventListener('click', () => { v8Set({ chat: !settings.v8.chat }); $('v8Chat').blur(); });
    $('v8Hands').addEventListener('click', () => { v8Set({ hands: !settings.v8.hands }); $('v8Hands').blur(); });
    $('v8Swap').addEventListener('click', () => { v8Set({ swap: !settings.v8.swap }); $('v8Swap').blur(); });
    $('v8FightSong').addEventListener('click', () => { v8Set({ fightSong: !settings.v8.fightSong }); $('v8FightSong').blur(); });
    $('v8BossMusic').addEventListener('click', () => { v8Set({ bossMusic: !settings.v8.bossMusic }); $('v8BossMusic').blur(); });      // (V9: his "Mortis Rex" under a fight with no song; js/v9/boss-music.js on the avatar page)
    $('v8WorldBeam').addEventListener('click', () => { v8Set({ worldBeam: !settings.v8.worldBeam }); $('v8WorldBeam').blur(); });      // DEC 9 INT r2 (dec9-beam): the beam in the Mask's world, OFF as standard
    $('v8HandMoves').addEventListener('click', () => { v8Set({ handMoves: !settings.v8.handMoves }); $('v8HandMoves').blur(); });
    $('v8Orbit').addEventListener('click', () => { v8Set({ orbit: !settings.v8.orbit }); $('v8Orbit').blur(); });
    $('v8Fight').addEventListener('click', () => { v8Fight(); $('v8Fight').blur(); });
    $('v8Eat').addEventListener('click', () => { v8Eat(); $('v8Eat').blur(); });
    $('v8Vote').addEventListener('click', () => { v8Vote(); $('v8Vote').blur(); });
    $('v8KeysReset').addEventListener('click', () => { settings.v8Keys = { ...L.V8_KEYS }; v8.keyWait = ''; save(); renderV8(); $('v8KeysReset').blur(); });
    for (const a of L.V8_ACTIONS) {
      const row = document.createElement('div'); row.className = 'keyrow'; row.dataset.action = a;
      row.innerHTML = '<span></span><b></b><button class="plain"></button>'; row.firstChild.textContent = a === 'fight' ? 'Boss fight' : a === 'vote' ? 'Start a vote' : GXL[a] ? GXL[a] : HANDL[a] ? HANDL[a] + ' (in a fight)' : V8L[a];
      row.lastChild.addEventListener('click', () => { v8.keyWait = v8.keyWait === a ? '' : a; renderV8(); row.lastChild.blur(); });
      $('v8Keys').appendChild(row);
    }
    // the keys, while this window is in front (never while he types in a box). One plain key each; Space stays ON / OFF.
    const typing = (e) => { const tag = e.target && e.target.tagName; return tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range'); };
    window.addEventListener('keydown', (e) => {
      if (v8.keyWait) {                                    // "Change" was pressed: this key becomes that action's key
        e.preventDefault(); e.stopPropagation();
        if (e.code === 'Escape') { v8.keyWait = ''; renderV8(); return; }
        if (e.repeat || ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) return;
        if (L.keyRefusal && L.keyRefusal(e.code)) { v8Say(L.keyRefusal(e.code)); return; }      // V9 FIX, Dec 4 (final review M-4): S and H are the show sign's: said plainly, the key stays as it was
        const next = L.setKey(settings.v8Keys, v8.keyWait, e.code);
        if (!next) { v8Say(V8T.keyBad); return; }
        settings.v8Keys = next; v8.keyWait = ''; save(); renderV8(); return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || typing(e) || !settings.v8.on) return;
      if (!settings.mask && !['fight', 'mouth', 'hyper', ...HANDM].includes(L.keyAction(settings.v8Keys, e.code))) return;      // HOST BOSS: with a host on stage, the fight's keys only (the puppet moves are the Mask's)
      const a = L.keyAction(settings.v8Keys, e.code); if (!a || L.GALAXY_ACTIONS.includes(a)) return;      // (V9 GALAXY: its keys are the Galaxy card's, wireGalaxy)
      e.preventDefault();
      if (e.repeat) return;
      if (a === 'fight') v8Fight(); else if (a === 'vote') v8Vote(); else if (HANDM.includes(a) || a === 'mouth') { if (!KILL.v8 && live.on) v8Cmd({ action: 'tap', name: a }); } else if (a === 'hyper') { if (!KILL.v8 && live.on && !v8.held.hyper) { v8.held.hyper = true; v8Cmd({ action: 'down', name: 'hyper' }); } } else v8Down(a);      // (V9: swat / palm blast / face laser, a single press each)
    }, true);
    window.addEventListener('keyup', (e) => { const a = L.keyAction(settings.v8Keys, e.code); if (a === 'hyper') { if (v8.held.hyper) { v8.held.hyper = false; v8Cmd({ action: 'up', name: 'hyper' }); } } else if (a && a !== 'fight' && a !== 'vote') v8Up(a); }, true);      // (V9: the hyper beam fires when its key is let go)
    window.addEventListener('blur', () => { for (const m of V8M) v8Up(m); if (v8.held.hyper) { v8.held.hyper = false; v8Cmd({ action: 'up', name: 'hyper' }); } });      // the window lost the focus mid-hold: let go
    setInterval(() => { if (settings.mask && !KILL.v8 && document.visibilityState === 'visible') renderV8(); }, 250);
  }
  function renderV8() {
    const card = $('v8Card'); card.hidden = KILL.v8 || !settings.mask;
    if (card.hidden) return;
    const c = settings.v8, k = live.on ? v8Ack() : null, age = k ? (performance.now() - st.maskAckAt) / 1000 : 0, keys = settings.v8Keys;
    $('v8On').classList.toggle('sel', c.on); $('v8OnHint').textContent = V8T.onHint; $('v8Body').hidden = !c.on;
    // release A: EAT IT and why the Mask will or will not eat (drawn before the return below: it works with the Puppet show off)
    const el = L.eatLine({ on: live.on, ack: k }), pressed = performance.now() - (v8.eatAt || -1e9) < 3000;
    $('v8Eat').disabled = !el.can || pressed; $('v8Eat').classList.toggle('busy', el.state === 'busy');
    $('v8EatLine').dataset.state = el.state; if ($('v8EatText').textContent !== el.text) $('v8EatText').textContent = el.text;
    if (!c.on) { $('v8Note').textContent = ''; return; }
    const fighting = !!(k && k.fight), attack = !!(k && k.attack);
    for (const b of $('v8Moves').children) {
      const name = b.dataset.move, m = k && k.moves ? k.moves[name] : null, cool = m ? Math.max(0, m.cool - age) : 0, isAtk = attack && (name === 'goo' || name === 'fire');
      const why = !live.on ? 'avatar is off' : !k ? '' : m && m.why === 'fight' ? 'not in a fight' : m && m.why === 'intro' ? 'get ready' : cool > 0.05 ? Math.ceil(cool) + ' s' : isAtk ? 'ATTACK' : m && m.on ? 'going' : '';
      b.children[1].textContent = L.keyLabel(keys[name]) || '-'; b.children[2].textContent = why;
      b.children[3].style.width = cool > 0.05 ? Math.min(100, cool / ((attack ? 20 : window.VTShow.COOL[name]) || 5) * 100).toFixed(0) + '%' : '0%';
      b.classList.toggle('go', !!v8.held[name] || !!(m && m.on)); b.classList.toggle('atk', isAtk && cool <= 0.05);
      b.disabled = !live.on || !!(m && (m.why === 'fight' || m.why === 'intro')) || (cool > 0.05 && !v8.held[name]);
    }
    $('v8MovesHint').textContent = fighting ? V8T.movesFight : V8T.moves;
    // the boss fight: only between songs. Greyed with the reason while a song is on air.
    const f = $('v8Fight'), fk = L.keyLabel(keys.fight);
    let text = 'BOSS FIGHT', why = V8T.fightGo + (fk ? '  [' + fk + ']' : ''), dis = false, run = false;
    if (!live.on) { why = V8T.off; dis = true; }
    else if (!k) { why = V8T.wait; dis = true; }
    else if (k.fight) {
      run = true;
      if (k.fight.phase === 'ending') { text = k.fight.winner === 'boss' ? 'YOU WON' : k.fight.winner === 'chat' ? 'CHAT WON' : 'FIGHT OVER'; why = V8T.fightEnd; dis = true; }
      else { text = 'YOU ' + k.fight.boss + '%  -  CHAT ' + k.fight.chat + '%'; why = (k.fight.phase === 'intro' ? 'The raid gathers. ' : k.fight.tappers + ' tapping. ') + V8T.fightStop; }
    } else if (k.song && !c.fightSong) { why = k.songSrc === 'ear' ? V8T.fightEar : V8T.fightSong; dis = true; }
    f.disabled = dis; f.classList.toggle('run', run && !dis); $('v8FightText').textContent = text; $('v8FightWhy').textContent = why;
    $('v8FightHint').textContent = !c.fightSong && k && !k.fight && !k.song && k.songSrc === 'none' ? V8T.noEar : (settings.camMode ? V8T.fightCam + ' ' : '') + V8T.fight + (c.fightSong ? V8T.fightAny : V8T.fightBetween);
    $('v8FightSong').classList.toggle('sel', c.fightSong); $('v8BossMusic').classList.toggle('sel', c.bossMusic); $('v8HandMoves').classList.toggle('sel', c.handMoves); $('v8WorldBeam').classList.toggle('sel', c.worldBeam === true);
    $('v8HandMovesHint').textContent = V8T.handMoves + ' ' + HANDM.map((a) => (L.keyLabel(keys[a]) || 'no key') + ' = ' + HANDL[a].toLowerCase()).join(', ') + '. ' + V8T.mouthMoves + ' ' + (L.keyLabel(keys.mouth) || 'no key') + ' = mouth missiles (a bigger volley with your mouth open), hold ' + (L.keyLabel(keys.hyper) || 'no key') + ' = charge the hyper beam, let go = fire (2 seconds to full, then 20 seconds until the next).';
    // votes
    const vk = L.keyLabel(keys.vote), voting = !!(k && k.vote && k.vote.active);
    $('v8Vote').textContent = voting ? V8T.voteStop + ' (' + k.vote.left + ' s)' : V8T.voteStart + (vk ? '  [' + vk + ']' : '');
    $('v8Vote').disabled = !live.on || fighting; $('v8Own').hidden = settings.v8Vote !== 'own';
    $('v8VoteHint').textContent = voting ? '"' + k.vote.question + '"  ' + k.vote.total + (k.vote.total === 1 ? ' vote' : ' votes') + (k.vote.lead ? ', in front: ' + k.vote.lead : '') : k && k.vote && k.vote.lead ? 'Chat voted: ' + k.vote.lead + '.' : V8T.vote;
    $('v8Rand').classList.toggle('sel', c.rand); $('v8Chat').classList.toggle('sel', c.chat); $('v8Hands').classList.toggle('sel', c.hands); $('v8Swap').classList.toggle('sel', c.swap); $('v8Orbit').classList.toggle('sel', c.orbit); $('v8Swap').hidden = $('v8SwapHint').hidden = !c.hands;
    $('v8HandsHint').textContent = c.hands && k && !k.handsSeen && !(k.puppets && (k.puppets.angel || k.puppets.devil)) ? V8T.handsNone : V8T.hands;
    for (const b of $('v8Bars').children) b.classList.toggle('sel', Math.abs(L.V8_BARS[b.dataset.bars] - c.bars) < 0.005);
    if (document.activeElement !== $('v8BarsY')) $('v8BarsY').value = String(c.bars);
    for (const row of $('v8Keys').children) { const a = row.dataset.action, w = v8.keyWait === a; row.children[1].textContent = L.keyLabel(keys[a]) || 'none'; row.children[2].textContent = w ? 'Press a key ...' : 'Change'; row.children[2].classList.toggle('wait', w); }
    $('v8KeysHint').textContent = V8T.keys;
    const fresh = performance.now() - v8.noteAt < 6000;
    $('v8Note').textContent = fresh ? v8.note : k && k.note ? k.note : k && k.song && k.title ? 'On air: ' + k.title : '';
  }

  // ------------------------------------------------------------------ wiring
  build();
  buildV8();
  cast?.subscribe((files,lost) => {
    const fallback = applyCastSettings();
    // 3.1 CAST PAUSED: the website grants the wanted look again -> it is put back here, once, without a click.
    const restored = !fallback && restoreCastSettings();
    if (restored) {
      st.castFallback = false;
      st.ackAt = st.heroAckAt = st.maskAckAt = -1e9;
      st.heroAck = st.maskAck = null;
      if (settings.mask) live.mode = 'face';
      save();
      if (adopted && panel.active) sendAvatar();
    }
    if (lost.length) {
      // Reject old thumbnail decodes, including one for a temporary Mask.
      st.pvDecoded = st.pvCount || 0;
      st.pvImg = st.pvWho = null;
      st.pvAt = st.ackAt = st.heroAckAt = st.maskAckAt = -1e9;
      st.heroAck = st.maskAck = null;
      window.RVMonitor?.mask?.close();
    }
    if (fallback) {
      st.castFallback = true;
      live.mode = 'face';
      live.face = 'auto';
      save();
      if (adopted && panel.active) sendAvatar();
    }
    castPauseSignal();
    buildCast();
    stylesShown = false;
    $('maskStyles')?.replaceChildren();
    render();
  });
  wireGalaxy();
  // V9 DECK: the deck's Galaxy pad (#dkGalaxy) and Hand effect switch (#dkHandFx) call these (js/v9-deck.js reads window.VTDeckHooks).
  // The pad is his click: it switches the galaxy key back on if it was off, then calls the galaxy up (again: sends it away).
  {
    const H = window.VTDeckHooks = window.VTDeckHooks || {};
    if (L.v9Shows('galaxy')) H.galaxy = { press: () => { if (!settings.mask || !live.on) return; if (!settings.galaxy.on) galaxySet({ on: true }); galaxyTap('galaxy'); }, out: () => { const k = gxAck(); return k && k.form && k.form !== 'none' ? (k.leaving || k.phase === 'out' ? 'leaving' : 'out') : ''; }, why: () => (!settings.mask ? '' : !live.on ? GXT.off : !gxAck() ? GXT.wait : '') };
    if (L.v9Shows('handfx')) H.handFx = { get: () => settings.handFx === true, set: (on) => pickHands(on ? 'flow' : 'off') };
  }
  // V9 SHOW SIGN + LIVE OVERLAY: the cards get this page's settings, its send and its news (S and H never while a puppet-show key is being changed; a puppet-show key on S or H wins)
  if (EXT) EXT.mount({ settings, live, st, save, sendAvatar, claim, keyBusy: () => !!v8.keyWait, puppetKey: (code) => (!KILL.v8 && settings.v8 && settings.v8.on ? L.keyAction(settings.v8Keys, code) : '') });
  window.addEventListener('pointerdown', claim, true);
  window.addEventListener('keydown', claim, true);
  $('power').addEventListener('click', () => { setOn(!live.on); $('power').blur(); });
  $('face').addEventListener('click', () => { readFace(); $('face').blur(); });
  $('mode').addEventListener('click', () => { setMode(shown().mode === 'visualizer' ? 'face' : 'visualizer'); $('mode').blur(); });
  $('giftSounds').addEventListener('click', () => { setGiftSounds(!settings.maskSounds); $('giftSounds').blur(); });
  $('giftAdd').addEventListener('click', () => { st.gifts = [{ gift: ' ', effect: 'barrage' }, ...giftRows()]; st.giftsDirty = true; renderGifts(); const f = $('gifts').querySelector('input[type=text]'); if (f) { f.value = ''; f.focus(); } });
  $('giftSave').addEventListener('click', () => { saveGifts(false); $('giftSave').blur(); });
  $('giftReset').addEventListener('click', () => { st.giftsDirty = false; saveGifts(true); $('giftReset').blur(); });
  frame.addEventListener('load', hookTracker);
  $('eyes').addEventListener('click', () => { claim(); settings.eyes = !settings.eyes; settings.eyeChoice=true; save(); sendAvatar(); render(); $('eyes').blur(); });
  // V9 SMART CAMERA: the switch, and K while this window is in front (never while he types, nor while a puppet-show key is
  // being changed; a puppet-show key set to K wins while the show is on: smartCamKeyTaken, and the hint says so)
  /** the puppet-show action that has K right now ('' = K is the camera's), and its name on the card */
  function smartCamKeyTaken() { return !KILL.v8 && settings.v8 && settings.v8.on ? L.keyAction(settings.v8Keys, 'KeyK') : ''; }
  function smartCamKeyName(a) { return a === 'fight' ? 'Boss fight' : a === 'vote' ? 'Start a vote' : (window.VTShow && window.VTShow.MOVE_LABEL && window.VTShow.MOVE_LABEL[a]) || a; }
  const setSmartCam = (v) => { if (!L.v9Shows('smartcam')) return; claim(); settings.maskCam = !!v; save(); sendAvatar(); render(); };
  /** BACK LIGHTS: the one setter behind every "Back lights" switch of the desk */
  const setBackLights = (v) => { claim(); settings.backLights = v !== false; save(); sendAvatar(); render(); };
  $('smartCam').addEventListener('click', () => { setSmartCam(!settings.maskCam); $('smartCam').blur(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyK' || e.ctrlKey || e.altKey || e.metaKey || e.repeat || !settings.mask || v8.keyWait) return;
    const tag = e.target && e.target.tagName; if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    if (smartCamKeyTaken()) return;
    e.preventDefault(); setSmartCam(!settings.maskCam);
  });
  function setMirror(value){
    claim(); settings.mirror=!!value;
    if(fitting)settings.directionPicked=true;
    save(); sendAvatar(); render();
  }
  $('mirror').addEventListener('click', () => { setMirror(!settings.mirror); $('mirror').blur(); });
  $('hands').addEventListener('click', () => { claim(); settings.handsLine = !settings.handsLine; save(); sendHands(); render(); $('hands').blur(); });
  $('zoom').addEventListener('input', (e) => { drag.touchedAt = performance.now(); setPlace({ zoom: Number(e.target.value) }); });
  $('offx').addEventListener('input', (e) => { drag.touchedAt = performance.now(); setPlace({ x: Number(e.target.value) }); });
  $('offy').addEventListener('input', (e) => { drag.touchedAt = performance.now(); setPlace({ y: Number(e.target.value) }); });
  $('placeReset').addEventListener('click', () => { drag.touchedAt = performance.now(); resetPlace(); $('placeReset').blur(); });
  $('wheelToggle').addEventListener('click', () => { settings.wheelOpen = !settings.wheelOpen; save(); render(); $('wheelToggle').blur(); });
  $('bright').addEventListener('input', (e) => { const h = hsvNow(); setMaskColour(L.hsvToHex(h.h, settings.maskColour ? h.s : 0.86, Number(e.target.value))); });
  $('colourMusic').addEventListener('click', () => { setColourMusic(!settings.maskColourMusic); $('colourMusic').blur(); });
  $('shuffle').addEventListener('click', () => { setShuffle(!settings.shuffle); $('shuffle').blur(); });

  $('micDevice').addEventListener('change', (e) => { settings.deviceId = e.target.value; save(); startMic(); });
  $('more').addEventListener('toggle', renderCams);
  if (fitting) document.addEventListener('toggle', e => {
    if (e.target.id === 'rvPrePicker' && e.target.open) renderCams();
  }, true);
  $('more').addEventListener('toggle', () => { if ($('more').open) loadGifts(); });
  $('pwgo').addEventListener('click', async () => { const el = $('pw'); if (!el.value) return; await post('password', { password: el.value }); el.value = ''; });
  $('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('pwgo').click(); });
  $('remove').addEventListener('click', async () => {
    $('remove').blur();
    if (st.srv && st.srv.avatar.removed) { const fresh = await post('add'); if (fresh) st.srv = fresh; st.removeNote = ''; render(); return; }
    if (performance.now() >= st.removeArmed) { st.removeArmed = performance.now() + 5000; render(); setTimeout(render, 5100); return; }
    st.removeArmed = 0;
    live.on = false; sendAvatar();
    const fresh = await post('remove');
    if (fresh) { st.srv = fresh; st.removeNote = REMOVE.done; } else st.removeNote = REMOVE.failed;
    render();
  });
  // Space = ON / OFF while this window is in front, also right after a mouse click: it is the quick way off screen.
  // Only a button reached with the Tab key keeps Space for itself.
  let walked = false;
  window.addEventListener('pointerdown', () => { walked = false; }, true);
  window.addEventListener('keydown', (e) => { if (e.code === 'Tab') walked = true; }, true);
  const ownSpace = (e) => walked && !!e.target?.closest?.('button,summary');
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || ownSpace(e) || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target?.closest?.('#rvStreamTimer,#rvColors')) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    e.preventDefault();
    setOn(!live.on);
    if (document.activeElement && document.activeElement.blur && tag !== 'BODY') document.activeElement.blur();
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' && !ownSpace(e) && !e.target?.closest?.('#rvStreamTimer,#rvColors') && !(e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range')) e.preventDefault(); });
  // closing the window: the avatar goes off at once (the server also notices by itself within 3 s)
  window.addEventListener('pagehide', () => { if (st.reloading || !panel.active) return; try { navigator.sendBeacon('/api/vt/bye', new Blob(['{}'], { type: 'text/plain' })); } catch (e) { /* the server notices anyway */ } });
  if (fitting) {
    for (const el of [$('remove'), $('removeHint'), $('micDevice'), $('micDevice')?.previousElementSibling]) {
      if (el) el.hidden = true;
    }
    $('stage')?.setAttribute('aria-label', 'Private picture. Drag the character to move it.');
  }
  if (!fitting && navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', listMics);
  // an AudioContext made before any click may wait for one
  window.addEventListener('pointerdown', () => { if (mic.ctx && mic.ctx.state === 'suspended') mic.ctx.resume().catch(() => {}); }, true);

  render();
  connect();
  if (!fitting) startMic();
  poll();
  // the pulse: a worker's tick (keeps going while the window is minimised); the page's own timer if no worker starts
  let ticks = 0;
  const tick = () => {
    ticks++;
    window.RVTimerDesk?.pulse();
    if (ticks % 2 === 0) poll();                                            // ~0.7 s: the server's news + this page's pulse
    else if (!fitting || settings.mask) lookAtPicture();                     // private portraits watch tracker status directly
    if (ticks % 3 === 0 && adopted && panel.active) { announce(); sendAvatar(); sendHands(); }   // ~1 s
  };
  try { const w = new Worker('js/vt-tick.js'); w.onmessage = tick; w.onerror = () => { w.terminate(); setInterval(tick, 350); }; }
  catch (e) { setInterval(tick, 350); }
  setInterval(() => { $('micBar').style.width = (st.level * 100).toFixed(1) + '%'; }, 50);
  setInterval(renderCams, 2000);
  requestAnimationFrame(drawPreview);
  requestAnimationFrame(drawStage);
  setInterval(() => { if (shuffleOn() && live.on) render(); }, 1000);   // while shuffle runs the buttons follow what shows
  loadGifts();
  window.__vt = { byItself, hostOff, pickHands, showPart, setHostWorld, setLeanAssist, setMirror, cueDance, cancelGuided:()=>T()?.cancelGuided?.(), automaticHands, followHands, resumeHands, wantedHands, hostHands, deferHands, drawingOff, handsPending:()=>!!deferredHands, chooseHandMode, handsHold, handMode: () => groupOn() ? "off" : settings.handFx ? (customHands ? "custom" : handMode) : "off", v8, v8Down, v8Up, v8Fight, v8Vote, v8Set, v8Ack, settings, live, st, panel, SAY, NOTE, FACE, REMOVE, SOUND, MODE, MASK, setMode, setMaskBg, setMaskViz, setGiftSounds, tryEffect, saveGifts, giftRows, onMaskRest, setOn, setCharacter, setBg, readFace, setPlace, resetPlace, setMaskColour, setColourMusic, setShuffle, shown, placeNow, who, atCard, touchCard, KILL, PLACE, COLOUR, SHUFFLE, sentence: () => sentence()[1], cls: () => sentence()[0], notes, tracker: tstate,
    // V9 CONTROL DECK (js/v9-deck.js): the window's own functions, so the deck sends exactly what this window sends
    bindHypeBar, deskTracking, handsShown, handDrops,
    v8Eat, v8Cmd, hostReq, rollcallAck, themeCmd, showAck, showCmd, setMaskStyle, setHypeStyle, setCamMode, setGroupCam, camAlignDo, setSmartCam, setBackLights, smartCamKeyTaken, claim, sendAvatar, save, render, renderV8, startMic, stopMic };
})();
