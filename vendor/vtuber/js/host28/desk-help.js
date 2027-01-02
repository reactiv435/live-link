// PLAIN WORDS (playtest22 items 65 and 66). One place that says what every control does, in words a new host understands.
// Hover or tab to a control for its card. Press a grey control and it says why it cannot run and what to do about it.
// Names live where the buttons are built; this file only explains them.
(function(root){
  'use strict';
  const BACK='The moving lamps, beams, lasers, sparks and fire behind you, in every world. Off leaves just the world. Your choice is remembered.';
  const T={
    // pages and frame
    'do:setup':'Get ready before a show: camera, face scan and picture checks.',
    'do:review':'Listen to songs, score them and run the queue.',
    'do:perform':'Everything you use while you are live.',
    'do:repair':'Something wrong? Start here. It finds the problem and restarts just that part.',
    'do:settings':'Colors, sign and timer.',
    'do:mirror':'See your own camera beside your character, to check framing.',
    'do:advanced':'Every control in one searchable list.',
    'bk:help':'Short answers and a replay of the first-run tour.',
    'bk:pin':'Press Pin, then any control, to keep it in a row at the top.',
    'bk:classic':'The old full board. Back to desk returns here.',
    'layout:studio':'The full desk: queue, four pad groups and your picture.',
    'layout:rack':'Fewer things on screen: one bank of pads and your picture.',
    'layout:twin':'Two decks with your picture in the middle.',
    'do:obs':'Links OBS so your picture reaches TikTok.',
    '#rdAir':'Shows whether OBS is receiving your picture. Press to check again.',
    '#rdSoundOn':'Turns on sounds from this computer. The browser needs one press each session.',
    'do:resume':'Shows your character or camera on the stream picture.',
    '#rdLook':'Your character looks at the viewers even while you read the screen. Your head still moves with you.',
    '#rdOpening':'The countdown viewers see right now. Press to cancel it.',
    // the show strip
    'dr:run':'Automatic moments: small effects between songs, by themselves. Press to pause them. It never plays songs or scores.',
    'drEnergy:chill':'Few automatic moments, about one every minute and a half. No flashing.',
    'drEnergy:show':'An automatic moment about every 40 seconds.',
    'drEnergy:chaos':'Lots of automatic moments. Boss fights and look changes can start by themselves.',
    'dr:skip':'Skip the automatic moment that is about to happen.',
    'dr:allow':'Choose which automatic moments are allowed.',
    'cue:opener':'Starts the countdown viewers see, then your opening. Press again to cancel.',
    'cue:next':'Flies in the next artist and song title.',
    'cue:score':'Drumroll, then the score.',
    'cue:drop':'The big moment: beam, lights and confetti together. Use it on the beat drop.',
    'cue:clip':'Marks this moment so you can find it later.',
    'cue:outro':'Thanks the viewers and fades the show out.',
    'action:showStart':'Starts the countdown viewers see, then your opening. Press again to cancel.',
    'action:present':'Shows the cover, title and artist on the stream for the song that is on air.',
    'action:presentAuto':'Shows that song banner by itself each time a new song starts.',
    'action:stageWave':'Draws the moving sound wave of the song on the stream.',
    '#openCards':'Cards viewers see: grades, welcomes, countdown. Choose which are on.',
    'cards:clear':'Takes the card off the stream now.',
    // pads
    '#rdBackLights':BACK,'#wpBackLights':BACK,'#wpBackLights2':BACK,'mirror:dkBackLights':BACK,
    'do:lights':'A short light cue in the 3D rooms. The lights that always move behind you are “Back lights”.',
    'pp:take':'Changes to the room you picked, with the transition on the left.',
    'pp:fx:power':'Turns every effect your hands make on or off. Picking up Mochis has its own switch.',
    '.pp-signal':'What your hands are doing right now. Press it if an effect does not follow your hands.',
    'book:':'Every hand move, with a picture of how to do it.',
    'pp:fx:fire':'You turn into Fire for 60 seconds. Hold up a hand until it glows, then push it at the camera. Press again to stop.',
    'pp:fx:space':'Pinch to open a small universe you can move and throw. Press again to stop.',
    'pp:face:peek':'Your head opens and a Mochi pops out of it. A face reaction, not the Mochi row.',
    'pp:viewer:here':'A made-up viewer comments and takes a seat. Practice only: counts for nothing.',
    'pp:viewer:emoji':'A made-up viewer sends an emoji and takes a seat. Practice only: counts for nothing.',
    'pp:viewer:roll':'A 20 second roll call with the made-up viewers. Practice only: the website is not asked.',
    'pp:viewer:bye':'The newest made-up viewer types bye and leaves.',
    'pp:gift:rose':'Plays the Rose gift on your stage. Practice only: no coins, no points, no viewer.',
    'pp:gift:heart':'Plays the Heart gift on your stage. Practice only: no coins, no points, no viewer.',
    'pp:gift:galaxy':'Plays the Galaxy gift on your stage. Practice only: no coins, no points, no viewer.',
    'pp:mochi:cheer':'The Mochis cheer out loud.',
    'pp:mochi:pile':'The Mochis jump on you in one big pile. It waits if a card is up.',
    'pp:mochi:pop':'The whole Mochi row squashes, then jumps up at you. It does nothing to your face.',
    'pp:mochi:guest':'Puts one practice Mochi on stage, to try spells and grabs on. It is not a real viewer.',
    'pp:mochi:bite':'You take a quick bite at a Mochi, chew, and spit it back out unharmed.',
    'pp:mochi:release':'Drops the Mochi you are holding back to its seat.',
    'grip:set':'Lets you pick Mochis up with your real hands. Works even with hand effects off.',
    'do:mochi':'Puts one practice Mochi on stage.',
    'do:kiss':'Your character blows a kiss.',
    'do:off':'Turns hand effects off.','do:flow':'Reads your hands. Draw a sign from the Spellbook.','do:fire':'Reads your hands. Draw a sign from the Spellbook, or press Fire.','do:space':'Pinch to open a small universe you can move and throw.',
    'magic:auto':'Your smiles, brows and hand moves set off effects by themselves. The buttons still work when this is off.',
    'magic:level':'How easily your face and hands set off effects. Low needs a big move, High reacts to small ones. The Mochi mood is a separate key.',
    // face cam
    'do:face':'Shows your real face with effects on it.',
    '#mxGroupCam':'Two or more people in one camera picture, with the full show on top. Nobody is scanned. Press again to go back.',
    '#rdCamGroup':'Two or more people in one camera picture, with the full show on top. Nobody is scanned. Press again to go back.',
    'target:rvLens':'Stretches your real face when you smile, frown or gasp, like a cartoon.',
    'target:rvReaction':'Adds shine, sparkle and tears to your real face when it shows a feeling.',
    'target:rvBoost':'Makes the face effects bigger, so they read on a small phone.',
    'target:rvShelf':'Clap once and an effects menu opens in the air beside you.',
    'target:rvTears':'Cartoon tears for 30 seconds. Press again to stop.',
    'target:rvHeat':'Steam and fire around your head, as if you are angry.',
    'target:rvConfused':'Question marks float around your head.',
    'target:rvCheek':'Pinch the air beside your cheek and pull. Your cheek stretches like rubber. Works for 10 seconds.',
    'target:shFaceMoves':'A wink, raised brows, a big smile or a nod each set off their own effect.',
    'target:shFcP-default':'Face effects react to normal expressions.',
    'target:shFcP-chill':'Face effects need a bigger expression.',
    'target:shFcP-wild':'Face effects react to small expressions.',
    'more:#shFaceSetup':'Choose which wink, smile or nod does what.','more:#shHandSetup':'Choose your own hand signs and what each one sets off.','more:#rvColors':'Pick the colors of this screen and your cards.','#bkSearch':'Type part of a name to find any control.',
    // reactions
    'liveFace:auto':'Your character copies your real face again.',
    'mood:auto':'Your character copies your real face.',
    'mood:neutral':'Holds a calm face until you press Use my face.','mood:happy':'Holds a happy face until you press Use my face.',
    'mood:surprised':'Holds a surprised face until you press Use my face.','mood:smug':'Holds a smug face until you press Use my face.',
    'mood:bored':'Holds a bored face until you press Use my face.','mood:shout':'Holds a shouting face until you press Use my face.',
    'do:tongue':'Your character sticks its tongue out for a second.',
    'do:burst':'After 20 gifts your character’s costume swells up and pops. Turns that joke on or off.',
    'do:testburst':'Plays the costume pop once so you can see it.','do:off31':'Plays the costume pop once so you can see it.',
    '#mxStartPop':'Party horn and balloon squeak when the costume pops.',
    'do:express':'Test your face on the character and pick natural or big expressions.',
    'do:glasses':'Puts the glasses on or takes them off.',
    'target:rvLayer':'Puts the cardigan or shoulder bag on, or takes it off.',
    'target:rvSignature':'This character’s own special effect.',
    'target:rvExpress':'Natural copies you exactly. Stage makes every expression bigger.',
    'hold:goo':'Hold it: the mask turns to slime.','hold:fire':'Hold it: the mask’s head burns.','hold:melt':'Hold it: the mask melts.',
    'hold:crack':'Hold it: the mask cracks.','hold:eat':'Hold it: the mask takes a bite.',
    'target:dkMelt30':'The mask melts into a talking puddle for 30 seconds.','target:dkGalaxy':'The mask turns into a galaxy.','target:dkJourney':'The mask flies through a tunnel of light.',
    'maskface:face':'Ends the visualizer and shows your mask’s face again.',
    'mirror:gxBlackhole':'Pulls the galaxy into a black hole.','mirror:gxSupernova':'The galaxy explodes.',
    'mirror:dkJr-wormhole':'Flight through a wormhole.','mirror:dkJr-ember':'Flight through burning sparks.','mirror:dkJr-chrome':'Flight through liquid metal.',
    'mirror:dkShuffle':'Changes the mask’s look by itself.',
    'mirror:dkSmartCam':'Cuts to another camera angle by itself when the song drops or changes.',
    // hands
    'target:shHandPow':'Use the gestures you saved yourself.','target:shHandPart':'Glowing dust follows your hands.','target:rvPopper':'Loads one star shot. Point and flick to fire it.',
    'mirror:dkHandFx':'Turns hand effects on Face Cam and masks on or off.',
    'mirror:chAlbum':'Pinch with both hands: the song’s cover becomes a card you hold.',
    'mirror:chViz':'Hold up an open palm: bars of the music dance above it.',
    'mirror:chHole':'Hold a fist: a black hole grows above it and bends the picture.',
    'mirror:chTrails':'Your fingertips draw trails of light.',
    'mirror:chFire':'Push an open hand at the camera to throw fire.',
    // lights
    'mirror:dkStrobe':'Flashes the light, three times a second at most.','mirror:dkCBeat':'The colors change on the beat.','mirror:dkGShift':'The colors blend slowly from one to the next.',
    'range:dkStrobeAmt':'How strong the flashes are.','fade:prism':'Rooms change with a sweep of colored glass.','fade:velvet':'Rooms change with a soft fade.','fade:atom':'Rooms change through the atom, opening like a lens.',
    'beat:snap':'The room changes on the next beat.',
    // crowd
    'mirror:dkRollcall':'Everybody on stage and everybody who says anything goes on a board on the stream. Pick how long below.',
    'mirror:dkLinkQr':'Shows a code for 20 seconds. Viewers scan it to link their TikTok.',
    'mirror:dkVote':'Starts the vote you picked below. Viewers answer in chat.',
    'mirror:dkEat':'The mask chews the song’s cover on the beat, then spits out your verdict.',
    'pick:dkVoteWhich':'What viewers vote on. “Pick one for me” chooses a random vote.',
    'text:dkOwnQ':'Type your own question.','text:dkOwnA':'Two or more answers with commas between them.','text:dkRcMin':'Type your own length in minutes.',
    'mirror:dkV8On':'The main switch for mask tricks: slime, fire, melting, boss fights and votes.',
    'mirror:dkV8Chat':'Viewers set off mask tricks by typing goo, fire, melt, crack or eat.',
    'mirror:dkVoteRand':'Starts a surprise chat vote every few minutes by itself.',
    'mirror:dkRcOn':'Shows names on the picture: the roll call board, new links, and viewers who say here. Mochis come either way.',
    'mirror:dkV8Orbit':'The picture of whoever sent a gift circles your mask.',
    'mirror:dkV8Hands':'Your hands become puppets: an angel on the right, a devil on the left.',
    'mirror:giftSounds':'Plays a sound with each gift.','mirror:gxOn':'Lets your Galaxy key start a galaxy between your hands.','mirror:gxChat':'Viewers steer the galaxy by typing.',
    '#mxStartVoicesCrowd':'Mochis squeak and chatter out loud.','sample:pick1':'Hear the sound of picking a Mochi up.','sample:squeeze':'Hear the squeeze sound.','sample:chat1':'Hear a bit of chatter.',
    'sample:cheer':'Hear the cheer after a song.','sample:gold':'Hear the Golden Buzzer cheer.','toggleTalk:':'Stops or starts Mochi chatter. Cheers stay on.','hush:':'Silences every Mochi sound.','#mxRate':'How often the Mochis chatter.',
    // show bank
    'target:rvGo-call':'Welcomes the artist by name with their cover on stage.','target:rvGo-listen':'Calm picture while the song plays.','target:rvGo-vibe':'Livelier picture that moves with the song.','target:rvGo-reveal':'Shows the grade you just gave, with fireworks.',
    'mirror:dkTransform':'Burns the mask away to your real face. Press again to bring the mask back.','mirror:dkTfBeat':'Waits for the next beat before changing.',
    'mirror:dkSignHide':'Shows or hides your sign on the stream.','mirror:dkSignOn':'Uses a sign in this show.','mirror:dkOverlayHide':'Shows or hides the TikTok overlay.','mirror:dkOverlayOn':'Uses the TikTok overlay in this show.',
    'mirror:dkCdStart':'Starts or stops the countdown.','mirror:dkMinDown':'One minute less.','mirror:dkMinUp':'One minute more.','mirror:dkCdMusic':'Plays music during the countdown.','mirror:dkCdFade':'Fades the countdown music out.','range:dkCdVol':'How loud the countdown music is.',
    'watch:pad':'Your character turns to watch a video with the viewers.','watch:switch':'Does that by itself when a song video plays.','watch:stream':'Shows the video on the stream too. Off means only you see it.','watch:look':'Mochis face the screen, or sit with their backs to you like a cinema.',
    'mirror:shAuto':'If the picture gets choppy, switches to lighter effects by itself.','mirror:shSafe':'Lighter effects right now, for a slow computer.',
    'samplecard:arrive':'Shows a sample of the new song card.','samplecard:intro':'Shows a sample welcome card.','samplecard:award':'Shows a sample grade card.','samplecard:pass':'Shows a sample pass card.','samplecard:gold':'Shows a sample Golden Buzzer card.',
    // boss
    'target:rvFight':'Viewers fight you with taps and gifts. Press again to end it.','target:rvMusic':'Boss music during a fight.','target:dkFightSong':'Lets a fight run while a song plays.',
    'attack:mouth':'Missiles fly out of your mouth.','hold:hyper':'Hold to charge, let go to fire the big beam.','attack:swat':'Knocks missiles away.','attack:blast':'A blast from your hands.','attack:laser':'Lasers from your eyes.',
    'target:rvGo-boss':'Announces the boss fight with the big title.','mirror:v8WorldBeam':'The big beam also shows outside a fight.','mirror:dkHandMoves':'Your real hands swat and block during a fight.','mirror:mslOn':'Every gift fires a missile at your mask. Bigger gift, bigger missile.','range:dkBarsY':'Moves the health bars up or down.',
    '#mxAuto':'Changes the mask by itself every few minutes.','#wpAuto':'Changes the room by itself.','wact:open':'Every room, background and visualizer.',
    // sound
    'action:bank':'Shows the next set of sounds.',
    'sg:0':'Claps, cheers, laughs and show sounds.','sg:1':'Silly sounds, screams and big drops.','sg:2':'Short tunes, from a doorbell to a drum break.','sg:close':'Closes the sounds.','cut:':'Stops every sound effect at once.',
    'volume:sfx':'How loud the sound effects are.','volume:mochi':'How loud the Mochis are.',
    'adjust:zoom':'Makes you bigger or smaller in the picture. Drag up or down. Double-click to reset.','adjust:x':'Moves you left or right in the picture. Drag up or down. Double-click to reset.','adjust:y':'Moves you up or down in the picture. Drag up or down. Double-click to reset.',
    'do:dance-stop':'Ends the dance. Your character copies you again.','name:Transition':'How one room turns into the next: colored glass, a soft fade or the atom.','do:rvn-player.toggle':'Plays or pauses the song.',
    // setup
    'care:next':'Takes you to the next thing to set up.','care:mirror':'See your own camera beside your character, to check light and framing.',
    'care:calibrate':'Scans your face and hands, so your character copies you closely.','care:express':'Try faces on your character, then go back to copying yours.','care:obs':'Links OBS so your picture reaches TikTok.',
    '#rdMicDevice':'The microphone your character’s mouth listens to.','#rdMicArm':'Your character’s mouth moves with your voice. Press again to stop.',
    'makeYours:':'Pick the theme of this desk and of your cards, and add your show sign.',
    'name:Theme & colors':'Your sign and your colors. Press to open.','idDo:add':'Pick a video or picture for the sign in your room.','idDo:edit':'Change, move or remove your sign.','idDo:toggle':'Shows or hides your sign on the stream.',
    'idDo:full':'More colors for your hands and this screen.','idDo:perform':'Goes to the Performance page with this look.','idDo:retry':'Tries to save your look again.','idDo:keep':'Goes on with the look you have now.',
    'idTarget:both':'New colors change this desk and what viewers see.','idTarget:ui':'New colors change only this desk.','idTarget:air':'New colors change only what viewers see.',
    'idSource:studio':'Every ready-made set of colors.','idSource:hosts':'Colors inspired by our hosts.','idSource:sign':'Colors taken from the picture on your sign.',
    // troubleshoot
    'to:repair':'Opens Troubleshoot. Restart picture is there.',
    'care:problem-camera':'Your camera picture is missing or stuck. Shows how to get it back.','care:problem-arms':'You move your right hand and the left one moves. Shows how to swap them.',
    'care:problem-magic':'Hand effects or spells do not react. Shows what the camera sees.','care:problem-legs':'Your character’s legs do not follow you. Shows what is missing.',
    'care:problem-face':'Your character’s face does not move. Shows how to wake it up.','care:problem-speed':'The picture is choppy. Shows how to make it smooth again.',
    'care:problem-output':'Viewers see black. Shows how to link your picture to OBS again.','care:problem-guests':'Viewers are here but no Mochis show up. Shows what to check.','care:problem-sound':'You cannot hear the sound effects. Shows which sound is off.',
    'care:first':'The first thing to try for this problem.','care:second':'Try this if the first one did not help.',
    'care:safe':'Lighter effects right now, for a slow computer. Press again to go back.','care:auto':'If the picture is choppy for five seconds, effects get lighter by themselves.','care:log':'Saves a list of what happened in this show, for when you ask for help.',
    // settings
    'care:theme':'Pick the theme of this desk and of your cards, and add your show sign.','care:sign':'The video or picture on your sign, its size and its place.','care:overlay':'Connect the TikTok overlay and choose where it sits.','care:timer':'A timer viewers can see: how long, where it sits and the sound at the end.',
    'care:meter':'Which song and which taps the hype bar and Now Playing follow.','care:gifts':'Gift sounds, the gift cannon and the roll call.','care:wardrobe':'Glasses, clothes and special effects of the 3D characters.','care:people':'Goes to Setup, where you choose who hosts. Each person has their own face scan.',
    'care:keys':'See and change which keyboard keys do what.','care:advanced':'Every control in one searchable list.','care:setup':'Your camera, microphone and face scan.','care:repair':'Something wrong? Start here. It finds the problem and restarts just that part.',
    // your camera, and the empty room picture for Vanish
    '#rdCamUse':'Puts a camera of this computer on the show, or stops using it.','#rdCamList':'Every camera on this computer. Pick the one that shows you.',
    '#rdCamZoom':'Brings you closer. With Show more of the room on, it can also go wider.','#rdCamX':'Moves your picture left or right.','#rdCamY':'Moves your picture up or down.',
    'name:Save empty room':'Step out of the picture and out of your camera’s view first. Vanish uses this photo of your empty room.',
    // the older board behind All controls (its switches that are also on the desk use the desk's line, see OLD below)
    '#rvFitFirst':'Scans your face and hands, so your character copies you closely.','#rvFitLater':'Skips the scan for now. It stays in Setup.','#rvObsLink':'Links OBS so your picture reaches TikTok.','#rvMaskSee':'Shows your mask full screen, for you only.',
    '#rvHypeBar':'Where the hype bar gets its numbers.','#hypeBar':'Where the hype bar gets its numbers.','#rvWakeHere':'Turns on the names on the picture: roll call, new links, and viewers who say here.','#rvGiftRetry':'Loads the gift animation again if it does not show.',
    '#rvCameraWatch':'Shows the chosen camera here, so you can check it.','#rvSmallPicture':'Shows or hides a small picture of your camera, for you only.','#rvReaction':'Draws tears and highlights on your real face with your expressions.',
    '#rvBoost':'Natural copies you exactly. Stage makes every expression bigger.','#rvHeat':'Your real face turns hot and red.','#rvConfused':'Question marks for when you are confused.','#rvTears':'Tears run down your real face.',
    '#rvHost':'Who is hosting. Each person has their own face scan and hand size.',
    // WHAT IS ON MY SHOW (my-show.js)
    '#rdMyMix-simple':'You, the song, the names and the Mochis. Everything that moves by itself goes off. Your look and camera stay.',
    '#rdMyMix-standard':'Adds lights, hand magic, the gift cannon and a few calm moments.',
    '#rdMyMix-full':'Everything is on, with more moments and louder Mochi jokes.','#rdMyUndo':'Goes back to the mix you had before you pressed Simple show, Standard show or Full show.',
    '#rdMyRow-cards':'Cards for the song, the grade, a pass and a thank-you.','#rdMyRow-hype':'The hype bar and the flames around you, both together.','#rdMyRow-mochis':'All Mochis at once. Off clears them from the stream; the people who are there come back when it is on again.',
    '#rdMyRow-names':'Viewer names, new links and the roll call board.','#rdMyRow-banner':'A small sign that tells viewers the next song and how the show works.','#rdMyRow-wave':'The sound wave of the song.',
    '#rdMyRow-lights':'The lamps, beams, lasers, sparks and fire behind you.','#rdMyRow-face':'Lets your face and hands start effects without a key.','#rdMyRow-hands':'Spells and effects from your hands. Picking up Mochis has its own switch.',
    '#rdMyRow-auto':'Small moments the show picks by itself. How many is set at the bottom of the desk.','#rdMyRow-jokes':'What the Mochis say in their bubbles.','#rdMyRow-cannon':'Shoots gifts at you. Off: a mask plays its own gift effect.',
    '#rdMyRow-tricks':'Words in the chat set off tricks on your mask.','#rdMyRow-votes':'Lets a vote for the chat start by itself.','care:myshow':'Simple show, Standard show or Full show, and a switch for every part.',
    ...Object.fromEntries([1,2,3].map(n=>['#rdWho'+n,'Press the person who hosts tonight. Each person has their own face scan, hand size and hand magic.'])),'#rdWhoScan':'Scans the face of the person who is chosen here.','#rdWhoName':'Gives this person a name on this computer. Viewers never see it.',
    '#rdWhoText':'The name of the person who is chosen here. Only this computer knows it.','#rdWhoSave':'Keeps the name you typed.','#rdWhoCancel':'Closes this and keeps the old name.','#spKeys':'Shows which keyboard key starts each card.','#spSong':'The song’s name on the card. Leave it empty to use the one playing.','#spSender':'Who sent the song.','#spScore':'The grade on the card, from 0 to 10.','#rvHostRetry':'Loads your character again if it does not show.','#rvExport':'Saves a list of what happened in this show, for when you ask for help.','#shFmLess':'A wink or nod has to be bigger before it counts.','#shFmMore':'Small winks and nods count too.','#shClose':'Leaves this page.',
    '#dkAlertGo':'Opens the OBS link settings.','#dkClose':'Closes these settings.','#dkMicSens':'How strongly your voice moves the mouth.','#dkMicGate':'Ignores quiet room noise. Turn it up if the mouth moves while you are silent.','#dkMicOn':'Starts or stops the microphone that moves the mouth.','#dkFaceHold':'How long a face you pick stays before your own face leads again.','#dkBossMusic':'Plays Mortis Rex under a boss fight when no song is on.',
    '#fcPreset':'Default is everything on. Chill keeps four small ones. Wild has everything and reacts sooner.','#fcPulse':'The edges of the picture pulse with the beat.','#fcTongue':'How far your lips must open before your tongue counts. Left is easier.','#fcReset':'Puts these face effects back to standard.',
    '#camMode':'Shows your real face with effects instead of a mask.','#zoom':'Makes you bigger or smaller in the picture.','#offx':'Moves you left or right in the picture.','#offy':'Moves you up or down in the picture.','#placeReset':'Puts you back in the middle.',
    '#wheelToggle':'Opens a color wheel, so your mask can be any color.','#bright':'How bright the mask’s color is.','#colourMusic':'The mask’s color gets brighter on the drop and warmer when you smile.','#showMin':'Minutes until the show starts. 0.5 is 30 seconds.',
    '#signUpload':'Pick a video or picture on a pure green background. It stays on this PC.','#signKeyCol':'Which background color is cut away from your sign.','#signKeyGreen':'Cuts away pure green again.','#signStrength':'Green still showing? Turn it up. Parts of your sign missing? Turn it down.','#signSoft':'Makes the edges of your sign softer or sharper.','#signSpill':'Takes the green tint off the edges of your sign.',
    '#signSize':'Makes your sign bigger or smaller.','#signX':'Moves your sign left or right.','#signY':'Moves your sign up or down.','#signFit':'Puts your sign where TikTok’s own text leaves room.','#signArrange':'Drag your sign to its place in the picture.','#signTrim':'Cuts off the empty green around your sign, so it can be bigger.','#signReset':'Puts your sign back at the top center with standard settings.',
    '#overlayUrl':'The web address of your live overlay.','#overlayUse':'Loads this address.','#overlayX':'Moves the overlay left or right.','#overlayY':'Moves the overlay up or down.','#overlayW':'Makes the overlay wider or narrower.','#overlayH':'Makes the overlay taller or shorter.','#overlayZoom':'Makes everything on the overlay bigger or smaller.',
    '#overlayWhole':'Moves the whole web page instead of only the bar.','#overlayFit':'Puts the overlay where TikTok’s own text leaves room.','#overlayArrange':'Drag your sign and the overlay to their places.','#overlayReset':'Puts the overlay back in its standard place.',
    '#v8Swap':'Turn this on if the angel shows on your left hand.','#v8KeysReset':'Puts the standard keys back.','#gxReset':'Puts the galaxy settings back to standard.','#face':'Only if your face looks off: relax, close your mouth, press, then hold still for two seconds.','#mslVol':'How loud the gift missiles are.',
    '#giftAdd':'Pick the effect for one gift by its name.','#giftSave':'Saves your gift list.','#giftReset':'Goes back to the standard gift list.','#eyes':'Your character’s eyes stay on the viewers, even when you look away. Your head still moves with you.','#mirror':'Swaps left and right in the picture.','#hands':'Draws a glowing line between your fingers.','#micDevice':'The microphone your character’s mouth listens to.','#remove':'Takes your character out of your OBS scenes. Nothing else in OBS changes.',
    // quick keys by the picture
    'rvb:mochi':'Jump to the Mochi controls.','rvb:world':'Jump to the rooms.','rvb:effects':'Jump to the effects.',
  };
  const PLACE={ // the row of keys that open more controls, and the tabs inside
    all:'Every other control, all in one place.',hosts:'Choose which character is on the stream.',masks:'Choose a mask to wear.',worlds:'Choose the room behind you.',
    camera:'Show your real face, with effects on it.',dance:'Dances for your character.',hands:'What your hands can make: fire, space and more.',look:'Faces, a kiss and costume tricks for your character.',
    lights:'Back lights, colors and how rooms change.',crowd:'Mochis, chat votes and gifts.',show:'Countdown, welcome, your sign and the cards viewers see.',boss:'Boss fights with your viewers.',
    sounds:'Every sound effect, 16 at a time.',mix:'Zoom or move your picture, and set how loud the sounds are.'};
  const G={ // when a control has no line of its own
    legacy:l=>'Switch to '+l+'. Viewers see a short branded transition, never a blank screen.',
    mask:l=>'Switch to the '+l+' mask.',viz:l=>'Shows the '+l+' music visualizer instead of the mask’s face.',play:l=>'Plays the '+l+' sound.',pad:l=>'Plays the '+l+' sound.',
    world:l=>'Go to '+l+'.',spOpen:(l,id)=>PLACE[id]||'Opens '+l+'.',shelf:(l,id)=>PLACE[id]||'Opens '+l+'.',bank:(l,id)=>PLACE[id]||'Opens the '+l+' pads.',jumpto:(l,id)=>PLACE[id]||'Goes to '+l+'.',
    dance:l=>'Your character dances '+l+'. Press again to stop.',room:l=>'Lines up '+l+'. Press Take now to go there.'};
  const ATTRS=['cue','book','target','mirror','hold','attack','mood','maskface','viz','play','sample','samplecard','magic','fade','beat','range','pick','text','watch','drEnergy','dr','cards','pad','action','pp','grip','rvb','bk','layout','liveFace','more','jumpto','legacy','makeYours','mask','world','wact','spOpen','shelf','bank','do','toggleTalk','hush','care','to','idDo','idTarget','idSource','adjust','volume','sg','cut'];
  const plain=s=>String(s||'').replace(/\s+/g,' ').trim();
  const text=(n,out)=>plain([...n.childNodes].filter(x=>x!==out&&!/^(SMALL|KBD|I|SVG|SELECT|INPUT|OUTPUT|BUTTON)$/i.test(x.tagName||'')).map(x=>x.textContent).join(' '));
  const beside=el=>{const row=el.closest?.('label');return row?text(row,el):'';};      // the words next to a small box are its name
  function label(el){
    if(el.tagName==='SUMMARY'){const first=[...el.childNodes].map(n=>/^svg$/i.test(n.tagName||'')?'':n.childNodes?.length?text(n):plain(n.textContent)).find(Boolean);if(first)return first.slice(0,60);}
    if(el.getAttribute?.('role')==='switch'&&el.getAttribute('aria-label'))return plain(el.getAttribute('aria-label')).slice(0,60);   // a switch only says On or Off itself
    const words=s=>s?.childNodes?plain([...s.childNodes].filter(n=>n.nodeType===3||!/^(SMALL|KBD|I|SVG)$/i.test(n.tagName)).map(n=>n.textContent).join(' ')):'';
    const s=el.querySelector?.('span b,span strong')||el.querySelector?.('b,strong,span')||el;
    // last: a pad starts with its picture, so the name is in a later part
    return plain(el.dataset?.name||(el.tagName==='SELECT'||el.tagName==='INPUT'?el.getAttribute('aria-label')||el.title||beside(el):'')||words(s)||el.getAttribute?.('aria-label')||[...(el.querySelectorAll?.('b,strong,span')||[])].map(words).find(Boolean)).slice(0,60);
  }
  function lookup(el,name){
    if(el.id&&T['#'+el.id])return T['#'+el.id];
    if(el.classList?.contains('pp-signal'))return T['.pp-signal'];
    const d=el.dataset||{};
    for(const a of ATTRS)if(a in d&&T[a+':'+d[a]])return T[a+':'+d[a]];
    const n=plain(name);
    if(/^dance-(?!stop)/.test(d.do||''))return G.dance(n.replace(/^\d+\s*/,''));
    if(/^world-/.test(d.do||''))return G.room(n);
    for(const a of ATTRS)if(a in d&&d[a]&&G[a])return G[a](n,d[a]);
    return T['name:'+n]||ROW[d.chipOf]||'';
  }
  // The older board keeps its first names for the same switches.
  const OLD={signOn:'dkSignOn',signShow:'dkSignHide',overlayOn:'dkOverlayOn',overlayShow:'dkOverlayHide',v8On:'dkV8On',v8Chat:'dkV8Chat',v8Rand:'dkVoteRand',v8Orbit:'dkV8Orbit',v8Hands:'dkV8Hands',v8FightSong:'dkFightSong',v8BossMusic:'dkBossMusic',
    v8HandMoves:'dkHandMoves',v8BarsY:'dkBarsY',v8VoteWhich:'dkVoteWhich',v8OwnQ:'dkOwnQ',v8OwnA:'dkOwnA',v8Vote:'dkVote',v8Eat:'dkEat',v8Fight:'rvFight',dkFight:'rvFight',showStart:'dkCdStart',showMusic:'dkCdMusic',showVol:'dkCdVol',showMusicFade:'dkCdFade',showFire:'dkTransform',
    smartCam:'dkSmartCam',shuffle:'dkShuffle',faceTfBeat:'dkTfBeat',handFx:'dkHandFx',gxCall:'dkGalaxy',dkCamMode:'camMode',shCamMode:'camMode','shMo-rollcall':'dkRollcall','shMo-eat':'dkEat','shMo-strobe':'dkStrobe','shMo-galaxy':'dkGalaxy','shMo-melt':'dkMelt30',rvKiss:'do:kiss',rvTongue:'do:tongue'};
  function boardLine(id){
    const k=OLD[id]||id;if(!k)return '';if(T[k])return T[k];
    for(const p of ['#','mirror:','target:','range:','pick:','text:'])if(T[p+k])return T[p+k];
    return '';
  }
  // Its rows of choices, and the oldest board, whose buttons press the same functions (js/v9-board-logic.js says which).
  const ROW={dkFaces:'A face to hold, or a look for your mask.',dkThemes:'The color of the light on the picture.',dkHypeLook:'How the ranks of the hype bar look.',dkVizPick:'The shape that moves to the music.',dkShuffleAmt:'How wild the changes are.',
    dkBarsPick:'Where the health bars sit in a boss fight.',dkTfPick:'How your face turns into the mask: along a line of light, or in burning sparks.',dkRcLen:'How long the roll call runs.',rvHideList:'Takes that viewer\'s Mochi off the picture for this LIVE. Press again to undo.',dkMin:'How many minutes the countdown runs.',dkViz:'Shows shapes that move to the music instead of the mask’s face.',bdNowLook:'Opens the list of looks.',bdNowWorld:'Opens the list of rooms.'};
  const ATTACK={'mouth missiles':'mouth',swat:'swat','palm blast':'blast','face laser':'laser'};
  // Its folded panels: the keys inside have no ids of their own.
  const PANEL={
    rvColors:{ui:'The colors of this control screen.',slot:'Three saved sets of colors. Press one to use it.',page:'Which color themes to list.',read:'Takes the colors from your own sign.',panel:'The colors of the cards viewers see.',
      'act:reset':'Puts this look back to its first colors. Press again to undo.','act:retry':'Saves your colors again.'},
    rvStreamTimer:{field:'How long the timer runs.',sec:'Sets the timer to this length.','action:go':'Starts, pauses and continues the timer.','action:stop':'Stops the timer and puts the full time back. It asks once more first.','action:keep':'Leaves the timer as it is.','action:auto':'Puts the timer back beside your sign.',
      show:'Puts the timer on the stream. Off keeps it private.',position:'Where the timer sits on the stream.',cue:'The sound you hear at zero.',mute:'No sound when the timer reaches zero.'},
    rvCards:{'cardSetting:enabled':'Lets cards pop up on the stream.','cardSetting:arrive':'A card when a new song comes in.','cardSetting:intro':'A card that welcomes the artist.','cardSetting:award':'A card with the award and the grade.','cardSetting:pass':'The pass card.','cardSetting:gold':'The Golden Buzzer card.',
      'cardSetting:chat':'Shows chat once the verdict is out.','cardSetting:sound':'Plays a sound with an award.','cardSetting:landing':'Plays a sound when a new song comes in.',preview:'Shows a sample of this card.',remove:'Takes the card off the stream now.'},
  };
  // Its folds, and a few keys that only have a name.
  const NAMED={'review board':'Opens the Review page of the desk.','change venue automatically':'Changes the room by itself every few minutes.',black:'A plain black room behind you.','audience cards':'Choose which cards may pop up on the stream.',
    'host colors':'The colors of this screen, your hands and your cards.','stream timer':'A countdown you can show on the stream.','private avatars':'Characters made for one host. They need a paired computer.','hype bar & now playing':'Choose what fills the hype bar.',
    'how to move fire':'Opens five short steps for moving the fire with your hands.','performance rig':'Pick a private character and see if the camera finds your face, hands and legs.','costume burst':'Each gift grows the outfit. At 20 it lets out a wave of air.'};
  function oldLine(el,name,items=(root.VTBoardLogic||{}).ITEMS||[]){
    const d=el.dataset||{},hit=d.atk||ATTACK[String(name).toLowerCase()],box=PANEL[el.closest?.('#rvColors,#rvStreamTimer,#rvCards')?.id];
    if(box)for(const k in d){const line=box[k+':'+d[k]]||box[k];if(line)return line;}
    const same=d.switch?'fade:'+d.switch:'snap' in d?'beat:snap':/^shMo-/.test(el.id||'')?'cue:'+el.id.slice(5):'';
    if(T[same])return T[same];
    if(hit&&T['attack:'+hit])return T['attack:'+hit];
    if(d.c)return 'Puts '+(d.c==='mask'?'your mask':name)+' on the stream.';
    if(name==='Sound volume')return T['volume:sfx'];
    for(let n=el,i=0;n&&i<6;n=n.parentElement,i++){
      if(!n.id)continue;
      const src=(items.find(x=>x.id===n.id)||{}).src||n.id,line=(n===el||src!==n.id?boardLine(src):'')||ROW[src];
      if(line)return line;
    }
    return NAMED[plain(name).toLowerCase()]||'';
  }
  // ---- why a grey control cannot run, and what to do
  const VAGUE=/^(not available right now|unavailable|disabled|loading\.*|yes|no)?$/i;
  // The reasons a control does not carry itself. Each line is true whenever that control is grey. The keys on the page with every control show them too.
  const WHY={'dr:skip':'No automatic moment is running.','do:dance-stop':'No dance is running.','target:rvMusic':'It plays during a fight, while no song is on.',
    'mirror:dkSignHide':'The sign is not on.','mirror:dkOverlayHide':'The overlay is not on.','mirror:dkCdFade':'No countdown song is playing.','range:dkCdVol':'No countdown song is playing.'};
  // The keys have room for a few words; the card has room for the whole sentence.
  const FULL={'Masks only: On stage, Masks':'Masks only. Open Masks under On stage and pick one.','Face Cam only: On stage, Face Cam':'Face Cam only. Press Use Face Cam first.','Start the portrait first':'Start the portrait first.'};
  const FACE_KEYS=/^rv(Tears|Heat|Confused|Cheek|Reaction|Lens|Shelf|Boost)$/,PAUSED='Press Start portrait first.';
  const LOOKS=['do','target','mirror','pick','range','text','attack','hold','viz','place','world','mask','maskface','legacy','mood','liveFace','sample','samplecard','beat','fade','chipOf','fav'];
  const settings=()=>root.__vt?.settings||{},wearing=()=>settings().mask?settings().camMode?'cam':'mask':'',many=()=>wearing()==='cam'&&settings().groupCam===true;
  // votes and boss bars: the older board already works out why (no mask, or Mask tricks is off)
  const tricks=()=>{const t=plain(root.document?.getElementById('dkBarsWhy')?.textContent||''),s=t&&root.RVDeskBanks?root.RVDeskBanks.shortWhy(t):t;return FULL[s]||s;};
  function because(el,on){
    const d=el.dataset||{},w=wearing(),k=['do','dr','target','mirror','pick','range','text'].map(a=>d[a]?a+':'+d[a]:'').find(Boolean)||'';
    if(WHY[k])return WHY[k];
    if(k.startsWith('do:dance-'))return on===false?PAUSED:!settings().mask&&/^(cat07|hatter15)$/.test(settings().character||'')?'Waiting for your host to appear.':'Dances need Melanie or Scientist on screen.';
    if(k.startsWith('do:world-')||d.world)return w==='cam'?(many()?'Group camera':'Face Cam')+' shows your own room. Choose a character or a mask first.':'';
    if(/^(pick:dkVoteWhich|range:dkBarsY|text:dkOwn[QA])$/.test(k))return tricks()||(d.text?'Choose “My own question” in Which vote first.':'');
    return w==='cam'&&(FACE_KEYS.test(d.target||'')||'rearmFace' in d)?on===false?PAUSED:'Waiting for your camera.':'';
  }
  function whyNot(el,on,name=label(el)){
    const own=because(el,on);if(own)return own;
    const w=plain(el.dataset?.why||el.dataset?.fallback||''),t=plain(el.title||''),cut=/…$/.test(w)&&t.startsWith(w.slice(0,-1).trim());
    const s=[cut?t:w,t].find(x=>x&&!VAGUE.test(x)&&x!==name),late=wearing()==='mask'&&/^(masks only|pick the mask first)/i.test(s||'');
    if(s&&!late)return FULL[s]||s;
    if(on===false)return PAUSED;
    // Only a key that belongs to a look may blame the look. A key of Setup, Settings or a window is simply not ready.
    const d=el.dataset||{};
    if(!late&&!('why' in d)&&!LOOKS.some(k=>k in d))return 'Not ready yet. Wait a moment, then press it again.';
    return late?'Waiting for your mask to appear.':wearing()==='cam'?(many()?'Group camera':'Face Cam')+' cannot do that. Choose a character or a mask.':'This look cannot do that. Try another character, a mask or Face Cam.';
  }
  const api={TEXT:T,GROUPS:G,ATTRS,lookup,boardLine,oldLine,whyNot,because,WHY,label};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}

  const doc=root.document;let tip,at=null,timer=0,kept='',watch=null,shownAt=-1e9,sticky=0;
  const desk=()=>doc.getElementById('rdLive');
  const CONTROL='button,select,input:not([type=hidden]),summary,[role=switch]';
  function find(e){
    for(const n of e.composedPath?.()||[]){if(n===doc.body||n===doc)break;const c=n.matches?.(CONTROL)?n:n.tagName==='LABEL'&&n.control;if(c)return inside(c)?c:null;}
    return null;
  }
  const onDesk=n=>{const d=desk();for(let r=n;r;r=r.parentNode||r.host)if(r===d||r.id==='rvTour')return true;return false;};
  // the desk, or the older board behind All controls while the desk is away. The board's keys only ever show their own words.
  function inside(n){const d=desk();return !!d&&(onDesk(n)?!d.hidden:!!d.hidden);}
  function make(){
    if(tip)return tip;
    tip=doc.createElement('div');tip.id='rvTip';tip.setAttribute('role','tooltip');tip.hidden=true;tip.innerHTML='<b></b><p></p><em></em>';doc.body.append(tip);return tip;
  }
  function restore(){if(watch){watch.disconnect();watch=null;}if(at&&kept&&!at.title)at.title=kept;at=null;kept='';}
  function hide(){clearTimeout(timer);if(tip&&!tip.hidden){tip.hidden=true;shownAt=performance.now();}restore();sticky=0;}
  function open(el,pressed){
    if(!el.getClientRects().length)return;                        // redrawn or hidden since: it has no place to point at
    const on=root.__vt?.live?.on,name=label(el),off=!!el.disabled||el.getAttribute('aria-disabled')==='true';
    const native=plain(kept),ours=onDesk(el),line=(ours?lookup(el,name):oldLine(el,name))||(off?'':native!==name?native:'');
    const why=!off?'':ours?whyNot({dataset:el.dataset,title:kept,querySelector:()=>null,getAttribute:()=>'',tagName:''},on,name):native;
    if(!line&&!why)return;
    const t=make();t.children[0].textContent=name;t.children[1].textContent=line;t.children[1].hidden=!line;
    t.children[2].textContent=why;t.children[2].hidden=!why;t.dataset.pressed=pressed?'yes':'no';
    t.hidden=false;const r=el.getBoundingClientRect(),w=t.offsetWidth,h=t.offsetHeight,W=doc.documentElement.clientWidth,H=doc.documentElement.clientHeight;
    const below=r.bottom+10+h<=H-6,x=Math.max(8,Math.min(W-w-8,r.left+r.width/2-w/2)),y=below?r.bottom+10:Math.max(8,r.top-10-h);
    t.dataset.side=below?'below':'above';t.style.left=Math.round(x)+'px';t.style.top=Math.round(y)+'px';
    t.style.setProperty('--nib',Math.round(Math.max(16,Math.min(w-16,r.left+r.width/2-x)))+'px');
    return why;
  }
  function hold(el){
    if(at===el)return;hide();at=el;kept=el.title||'';
    // the plain card replaces the browser's own little yellow one while the pointer is here
    if(kept)el.title='';
    watch=new MutationObserver(()=>{if(at===el&&el.title){kept=el.title;el.title='';}});watch.observe(el,{attributes:true,attributeFilter:['title']});
  }
  doc.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch')return;const el=find(e);if(!el){if(!sticky)hide();return;}
    if(el===at)return;const warm=performance.now()-shownAt<350||(tip&&!tip.hidden);hold(el);clearTimeout(timer);timer=setTimeout(()=>at===el&&open(el),warm?60:420);
  },true);
  doc.addEventListener('focusin',e=>{const el=find(e);if(el?.matches?.(':focus-visible')&&el!==at){hold(el);timer=setTimeout(()=>at===el&&open(el),420);}},true);
  doc.addEventListener('focusout',()=>{if(!sticky)hide();},true);
  doc.addEventListener('pointerdown',e=>{
    const el=find(e);if(!el){hide();return;}
    if(!el.disabled&&el.getAttribute('aria-disabled')!=='true'){hide();return;}
    // a grey control used to swallow the press without a word
    hold(el);clearTimeout(timer);const why=open(el,true);if(!why)return;
    clearTimeout(sticky);sticky=setTimeout(hide,5200);
    if(onDesk(el))desk()?.__rvNotify?.(label(el)+': '+why);
  },true);
  for(const k of ['wheel','keydown','blur'])root.addEventListener(k,e=>{if(k!=='keydown'||e.key==='Escape')hide();},{capture:true,passive:true});
  root.RVDeskHelp=Object.freeze({...api,hide,open:el=>{hold(el);return open(el,true);}});
})(typeof window!=='undefined'?window:globalThis);
