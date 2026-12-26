# 3D worlds: the host and the input bus

Real-time 3D worlds behind the Mask. One world = one file. The host does the rest.

- Host: `js/v9/world3d-host.js` (the engine, the scene, the order under the Mask, the post chain, the quality tier, warming, leaving, the text helper).
- Input bus: `js/v9/world3d-bus.js` (the music, the phase, the spectrum, his face, his hands, viewer events). Pure, runs in Node.
- Example world that uses every input: `js/v9/worlds3d/test3d.js`. Read it first.
- Test panel: `tools/world3d-lab.html` (run `node tools/world3d-lab.mjs serve`).
- Babylon is `vendor/babylon.js` 9.26.2 with the glTF loader.

## A world

File `js/v9/worlds3d/<id>.js`, assets under `mask/v9/worlds3d/<id>/`:

```js
window.VTWorld3D = window.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
VTWorld3D.register({
  id: '<id>', name: '<Display Name>',
  async create(ctx) {},   // build the world into ctx.scene
  update(dt, a) {},       // once a frame, before the render
  dispose() {},           // free what the scene does not own (the host disposes the scene itself)
  // optional:
  async warm(ctx) {},     // show rare things once (a drop effect, a gift name) so their shaders compile before 'ready'
  quality(q) {},          // the host dropped to 'med' (or went back to 'high') while you run
});
```

`id`: lower case letters, digits and `-`, at most 24.

### ctx

| field | what |
|---|---|
| `BABYLON` | the Babylon namespace |
| `engine`, `scene` | the host's; do not dispose them, do not call `runRenderLoop` |
| `camera` | a `FreeCamera` (vertical fov 1.0 rad, near 0.1, far 2000). Yours to drive every frame |
| `assetBase` | `…/mask/v9/worlds3d/<id>/` |
| `load(file)` | `await ctx.load('thing.glb')` loads a model of your folder into the scene |
| `quality` | `'high'` or `'med'` at create time. On `'med'` halve what costs |
| `post` | the post chain, see below |
| `text(str, opts)` | text in the world, see below |
| `bus` | the input bus (you rarely need it: everything is in `a`) |

Rules the host relies on:
- The frame is 9:16. The scene renders at 0.75 of the Mask's canvas (`'med'`: 0.5) and is scaled up under the Mask.
- The Mask covers the centre (about 85% of the width, y 0.19 to 0.78). The page also darkens the world straight behind his face. Put the hero moments round and above him.
- No render loop of your own, no `requestAnimationFrame`, no clock of your own. Use `dt` and `a.t`. The render tools step the clock.
- Do not throw from `update`. If you do, the host says so once and keeps drawing.
- Never a static camera.

### a: what update(dt, a) gets

Every number is finite. Values are 0..1 unless said otherwise. The object and its arrays are reused every frame: read them, do not keep them.

**Music** (from the page's own analyser and the Dec 9 worlds' drop detector; no second analyser)

| field | what |
|---|---|
| `t` | the Mask's clock, seconds |
| `kick` | pulse: jumps to the kick's strength, gone in about 0.3 s |
| `bass`, `mids`, `highs` | band levels, self-levelling |
| `energy` | how full the song is against its own full |
| `beat` | phase of the current beat: 0 at the kick, rising to 1 just before the next |
| `bar` | int, counts up (4 kicks a bar) |
| `bpm` | number (about 80 to 180; 120 until it is known) |
| `drop` | `true` on the ONE frame a drop lands |
| `fft` | `Float32Array(32)`, low to high (40 Hz to 14 kHz, log scale), smoothed, levelled against the song. Real bands when the app listens to the PC's sound; drawn from bass / mids / highs otherwise, so there are always 32 |
| `phase` | `'intro'`, `'build'`, `'silence'`, `'drop'`, `'breakdown'` or `'outro'` |
| `phaseT` | seconds in this phase |
| `riser` | how far a build has climbed |

Extras: `level`, `hit` (a big hit this frame), `kickAge` and `dropAge` (seconds, up to 99), `build`, `section` (int, +1 at every drop), `beatN` (kicks counted), `travel` (a distance that follows the energy and never jumps), `look` (`[x, y]`, -1..1: the lens drift from his head, for parallax).

The phases:

| phase | meaning | what a world should do |
|---|---|---|
| `intro` | the song has not been full yet | establish, slow |
| `build` | the bass is away and the top end climbs | tighten, pull in, speed up with `riser` |
| `silence` | the beat of silence before the drop | hold still, go dark |
| `drop` | the music is full. `a.drop` is true on its first frame only; the phase stays while the song stays full | the event, then the full show |
| `breakdown` | the song exhales after a full part | exhale: slow, wide, quiet. Contrast makes the drop land |
| `outro` | low for a long time, or stopped | wind down |

With no music the feed is a calm default (`intro` or `outro`): the world must still move.

**His face** `a.face`

| field | what |
|---|---|
| `on` | a face is tracked right now |
| `yaw`, `pitch` | -1..1 (±1 = 35° / 25°). `yaw = atan2(m[8], m[10])`, `pitch = asin(-m[9])` of MediaPipe's face matrix, the Mask's own convention. Check the sign in the lab before you ship a steering direction |
| `mouth` | 0 closed, 1 wide open |
| `blink` | 0 open, 1 shut |
| `smile`, `roll`, `yawRad`, `pitchRad` | extras |

No face: `on` is false and the values ease to 0.

**His hands** `a.hands`

| field | what |
|---|---|
| `on` | at least one hand is up |
| `list` | up to two: `{ side, x, y, size, pose, k, push }`. `pose` is `'open'`, `'fist'`, `'pinch'`, `'point'` or `'relaxed'`. Positions in picture heights (`js/v9/hand-gestures.js`) |
| `events` | this frame's gestures: `{ type: 'push' | 'pull' | 'twist' | 'pose', … }` |

Hands only arrive while the hand tracker is sending (the show's Hands switch, or a hand effect, is on). Treat them as a bonus.

**Viewers** `a.events`

An array, usually empty. Each event is delivered on exactly one frame.

| event | from |
|---|---|
| `{ type: 'gift', name, kind, coins, count }` | a gift. `kind` is the gift's name (`'Rose'`), `name` the gifter |
| `{ type: 'vote', choice, name }` | a comment that is one short word and nothing else. `choice` is the RAW word, lower case (`'left'`, `'l'`, `'a'`, `'1'`, `'2'`, `'red'`). The world decides what it means. Night Drive: `'left'`, `'l'`, `'a'`, `'1'` = left, anything else = right |
| `{ type: 'cmd', cmd, arg, name }` | a comment that starts with `!` (`!warp`, `!color red`) |
| `{ type: 'like', name, count }`, `{ type: 'follow', name }`, `{ type: 'share', name }` | as LIVE Link sends them |

No other comment text reaches a world. Names are viewer text: draw them with `ctx.text`, never build HTML from them.

These come from the relay the page already has (`{ t: 'mask-event' }` messages, `js/mask-wire.js`). No new port, no new connection.

### ctx.post

Defaults: bloom at half size (threshold 0.72, weight 0.55), ACES tone mapping, contrast 1.12, grain 7, FXAA on `'high'`, vignette off.

```js
ctx.post.set({ bloom: 0.9, threshold: 0.7, exposure: 1.2, contrast: 1.1, vignette: 2, grain: 7 });   // any subset, any frame
ctx.post.pipeline   // the Babylon DefaultRenderingPipeline, or null if the browser refused it
```

The Mask's page adds its own bloom and grade on top of the whole frame. Keep your own picture a little under what you want.

### ctx.text

```js
const t = ctx.text('GIFTER NAME', { size: 1.5, style: 'chrome', depth: 6 });
t.node.position.set(0, 5, 40);   // a TransformNode: place, turn, scale, parent it
t.set('ANOTHER NAME');           // new letters (rebuilds its texture: on an event, not every frame)
t.glow(2); t.alpha(0.5);         // per frame is fine
t.width; t.height;               // world units
t.dispose();
```

Options: `size` (letter height in world units, 1), `style` (`'chrome'`, `'crimson'`, `'neon'`), `depth` (0 to 12 layers of extrusion, 6), `billboard` (always faces the camera), `px` (letter height in the texture, 160), `maxChars` (24), `glow` (1.6), `parent`, `group`.

It is the browser's own text in Chakra Petch, so any name a viewer can type draws, emoji included. Unlit and emissive: it blooms.

## Traps found while integrating

- GLSL in a `ShaderMaterial`: never put a `;` inside a `//` comment that follows code on the same line. Babylon splits lines at every `;`, so the rest of the comment becomes code and the shader does not compile.
- `create` must end. `material.forceCompilationAsync` never settles when the shader does not compile. The host hears the compile error and fails the world with the shader's name and the first error line, and gives up on a `create` that runs longer than 60 s.
- Every file `create` loads must be in the world's folder in the commit. A missing model fails the world (`'fail'`, the reason is in `VTWorld3D.host.stats().worlds[id].why` and in the lab's panel).
- The host tone maps (ACES) after your picture. If your shaders tone map too, the picture is squeezed twice: write linear light and leave the curve to `ctx.post`.

## Performance

- Budget: 6 ms of GPU a frame at 1080x1920 on a GTX Titan X; `'med'` must cost half.
- Thin instances. Additive emissive on near-black. No real-time shadows. Fresnel + cubemap chrome instead of heavy PBR.
- The host drops to `'med'` by itself when the card takes more than 9 ms a frame (or, where the browser has no GPU timer, the page falls under 25 frames a second) for a few seconds. It tells you through `quality('med')`.
- Everything must exist after `create` and `warm`: no first-use compile in the show.
- `VTWorld3D.host.stats()` gives `{ quality, ms, gpuMs, size, worlds }`.

## Testing a world

```
node tools/world3d-lab.mjs serve                      # prints a loopback URL; open it, add ?world=<id>
                                                      # any world file in js/v9/worlds3d/ opens by its id, listed in the host or not
node tools/world3d-lab.mjs clip <id> --secs 20 --out D:/…/<id>.mp4 [--script "3:gift:DJ Nova:Rose,6:vote:left,9:mouth:1,12:yaw:-0.8"]
node tools/world3d-lab.mjs stills <id> --at 2,9,17,22 --out D:/…/dir
node tools/world3d-lab.mjs bench <id>                 # ms a frame, high and med
```

The lab page runs the real host and the real bus with a 128 bpm song that has an intro, a full part, a breakdown, a build, a beat of silence and a drop (or the analysed song of `tmp/v9/lunar-waves-audio.json` with `&song=1`). Its panel fires gifts, votes, commands, likes; moves the face (yaw, pitch, mouth, blink); raises hands; holds a phase; fires a drop; switches the quality. A dark oval stands in for the Mask.

Behind the real Mask, on the real song: `node tools/dec9/worlds-render.mjs clip <id> --drop 8` (the Dec 9 worlds' tool; it loads the host).

Both are heavy: hold the shared slot.

## Registering a world (what INT does for each lane)

1. The lane's files, as they are: `js/v9/worlds3d/<id>.js` and `mask/v9/worlds3d/<id>/**`. Both folders already ship (`runtime-files.json` includes `js/**` and `mask/**`).
2. `js/v9/world3d-host.js`, `MANIFEST`: one line `{ id, name, tint, cool, listed }`. `helix3d`, `subway3d`, `fractal3d`, `drive3d` are already there with `listed: false`: known by name, `mask.setBackground('<id>')` works as soon as the file is in the build, and the file is fetched when it is first picked. Set `listed: true` when the world's file is merged: that puts it on the Mask's own list of backgrounds.
3. No script tag. `avatar.html` loads the bus and the host only; a world's file is loaded on its first pick. (A page may also load a world by its own `<script>` after the host: it registers itself the same way.)
4. The window's picker:
   - `js/logic.js` `MASK_WORLDS`: add the id (the same ids as the `listed: true` ones: `tests/v9-world3d.test.js` holds the two equal) (the window and the server refuse a background that is not listed).
   - `js/vtuber.js` `MASK.worldBg`: its name. `MASK.worldSwatch`: a CSS gradient for the plain button.
   - `js/v9-deck2-logic.js` `THUMBS.bg`: add the id, and put a 9:16 picture at `assets/ui/thumbs/bg-<id>.webp`.
5. The tests that pin the lists of backgrounds count them: `tests/v9-backgrounds.test.js` (1, 16, 17), `tests/v9-backgrounds-deck.test.js` (1) and `tests/v9-deck2.test.js` need their lists re-recorded with the new ids added at the end.
6. Run `node --test tests/v9-world3d.test.js tests/v9-backgrounds.test.js tests/v9-backgrounds-deck.test.js tests/v9-deck2.test.js tests/v9-int.test.js`.

## How it sits under the Mask

A 3D world is one more background of `mask/v9/worlds.js` (`VTMaskWorlds.add` with a `live` source). Every frame the Mask draws its background, asks the source for the picture, and the host steps and renders the world right then on a canvas of its own (never on the page). That canvas goes up as the background's base, so the Mask, its bloom and its grade sit on the world as on every other background, and the burn between backgrounds works as before.

- Pick: the script, the models, the shaders and the post chain are made and drawn off screen first. The page shows the world only once the host says `'ready'`.
- Leave: 1.5 s after a world was last drawn its scene is disposed. 20 s after the last 3D world the engine and its GL context go too.
- A world that cannot be made (`'fail'`): the page keeps the background that is on and warns once. It is tried once more 30 s later.

## Where the inputs come from

| input | source |
|---|---|
| music | `mask/audio-features.js` features, as `mask/v9/worlds.js` hands them to every background |
| drop, energy, sections | `mask/v9/worlds-dec9.js` `SHOW` |
| fft | `sound.js` sends 32 bands beside the features (`{ t: 'mask-audio', b }`) |
| face | the tracker's face results, tapped in `js/mask-page.js` where the Mask gets them |
| hands | `{ t: 'v8-hands' }` messages through `VTHandGestures` |
| viewers | `{ t: 'mask-event' }` messages (LIVE Link's relay) |
