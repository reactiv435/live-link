// 3D WORLDS, THE HOST (js/v9/worlds3d/README.md): real-time 3D worlds behind the Mask.
//
// A world is one file, js/v9/worlds3d/<id>.js, that calls VTWorld3D.register({ id, name, create(ctx), update(dt, a),
// dispose() }). This file owns everything round it:
//   - the Babylon engine (ONE, on a canvas of its own that is never on the page) and a scene per world;
//   - the order under the Mask: a world is one more background of mask/v9/worlds.js (VTMaskWorlds.add with a `live`
//     source). Every frame the Mask asks for the world's picture, the world is stepped and rendered right then, and its
//     canvas goes up as the background's base, so the Mask, its bloom and its grade sit on it as on every other world;
//   - the INPUT BUS (js/v9/world3d-bus.js): the music (the analyser the page already has), the phase of the song, the
//     spectrum, his face, his hands, the viewers' gifts / votes / chat commands -> the one object `a` of update(dt, a);
//   - the picture: bloom at half size, ACES, grain, a vignette on request; the scene at 0.75 of the frame;
//   - the quality tier ('high' | 'med'), dropped to 'med' by itself when frames run long;
//   - warming: scripts, models, shaders and the post chain are made and drawn (off screen) BEFORE the world says 'ready',
//     so the frame that first shows it does not pay for it; and leaving: a second and a half after a world was last
//     drawn its scene is disposed, twenty seconds after the last 3D world the engine and its context go too;
//   - a text helper for the worlds (ctx.text): a gifter's name as chrome / crimson letters in the world.
// Nothing here is made, loaded or compiled until a 3D world is picked: at load this file only adds names to the list.
(function (root) {
  'use strict';
  const doc = typeof document !== 'undefined' ? document : null;
  const SRC = doc && doc.currentScript && doc.currentScript.src ? doc.currentScript.src : '';
  const HERE = SRC ? SRC.replace(/[^/]*$/, '') : 'js/v9/', BASE = SRC ? SRC.replace(/js\/v9\/[^/]*$/, '') : '';
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------------------------------------------------------------- the worlds this build knows
  // A line here = the world is a background of the Mask (its file is fetched when it is first picked). `listed: true` =
  // its file is in this build and it is on the Mask's own list of backgrounds (false: known by name, never offered). To show it in the
  // window's picker as well, its id goes into js/logic.js MASK_WORLDS, js/vtuber.js MASK.worldBg / worldSwatch and
  // js/v9-deck2-logic.js THUMBS.bg (+ assets/ui/thumbs/bg-<id>.webp): README, "Registering a world".
  const EMBER = { shade: [1.15, 0.10, 0.04], shade2: [1.25, 0.42, 0.10], key: [1.15, 0.92, 0.80], accent: [1.0, 0.75, 0.45] };
  const SEA = { shade: [0.20, 0.85, 0.95], shade2: [1.10, 0.20, 0.45], key: [0.92, 1.05, 1.10], accent: [1.20, 0.60, 0.30] };
  const MANIFEST = [
    { id: 'helix3d', name: 'Chrome Helix', tint: EMBER, listed: true },
    { id: 'subway3d', name: 'Subway Beneath the Sea', tint: SEA, cool: 1, listed: true },
    { id: 'fractal3d', name: 'Fractal Cathedral', tint: EMBER, listed: true },
    { id: 'drive3d', name: 'Night Drive', tint: EMBER, listed: true },
    { id: 'test3d', name: '3D Test World', tint: EMBER, listed: false },      // the interface's own example (never listed)
  ];
  const CONFIG = { scale: { high: 0.75, med: 0.5 }, quality: 'auto', gpuBudgetMs: 9, slowFrameMs: 40, readyMs: 30000, leaveAfter: 1.5, engineAfter: 20, retryMs: 30000 };

  // what the Mask's page draws for a 3D world: its picture, back through the page's own grade (as the Dec 9 worlds do)
  const FS = `
  uniform sampler2D uVid; uniform vec2 uVidOn;
  vec3 untone(vec3 l) {
    vec3 x = clamp(l, 0.0, 0.985);
    for (int i = 0; i < 2; i++) { vec3 f = 0.65 * x + 0.35 * x * x * (3.0 - 2.0 * x) - l; x = clamp(x - f / (0.65 + 2.1 * x * (1.0 - x)), 0.0, 0.985); }
    float t = max(max(x.r, x.g), max(x.b, 1e-4));
    return x * (-log(1.0 - t) / t);
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    if (uVidOn.x <= 0.0) return vec3(0.0);
    vec3 c = texture(uVid, vec2(vUv.x, 1.0 - vUv.y)).rgb;
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    return untone(c) * uVidOn.x;
  }`;

  const prior = root.VTWorld3D && root.VTWorld3D.worlds ? root.VTWorld3D.worlds : {};
  const worlds = Object.assign({}, prior), known = {}, runners = {};
  const Bus = root.VTWorld3DBus || null, bus = Bus ? Bus.create() : null;
  let engine = null, canvas = null, inst = null, lostAt = 0, quality = 'high', dropped = false, warned = {}, fontP = null, lastDraw = -1e9, engineTimer = null;
  const perf = { ms: 0, gpuMs: -1, frames: 0, gaps: [], lastAt: 0, over: 0 };
  const warn = (k, ...m) => { if (!warned[k]) { warned[k] = true; console.warn('3D WORLDS:', ...m); } };

  // ---------------------------------------------------------------- the engine
  function B() { return root.BABYLON || null; }
  function sizeFor(w, h) { const s = clamp(Number(CONFIG.scale[quality]) || 0.75, 0.25, 1); return [Math.max(16, Math.round(w * s)), Math.max(16, Math.round(h * s))]; }
  function ensureEngine(w, h) {
    const BJ = B(); if (!BJ || !doc) throw new Error('Babylon is not on the page');
    if (engine && (engine.isDisposed || lostAt)) { dropEngine(); }
    if (!engine) {
      canvas = doc.createElement('canvas'); const [cw, ch] = sizeFor(w, h); canvas.width = cw; canvas.height = ch;
      engine = new BJ.Engine(canvas, false, { alpha: false, stencil: false, depth: true, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false, powerPreference: 'high-performance', audioEngine: false, doNotHandleContextLost: false }, false);
      engine.enableOfflineSupport = false; engine.renderEvenInBackground = true;
      if (engine.onContextLostObservable) engine.onContextLostObservable.add(() => { lostAt = nowMs(); warn('lost', 'the 3D context was lost: the world is rebuilt at its next pick'); for (const id in runners) runners[id].state = 'fail', runners[id].failAt = nowMs(), runners[id].why = 'context lost'; });
      try { if (BJ.EngineInstrumentation && engine.getCaps().timerQuery) { inst = new BJ.EngineInstrumentation(engine); inst.captureGPUFrameTime = true; } } catch (e) { inst = null; }
      if (CONFIG.quality === 'high' || CONFIG.quality === 'med') quality = CONFIG.quality;
    }
    fit(w, h);
    return engine;
  }
  function fit(w, h) { const [cw, ch] = sizeFor(w, h); if (canvas.width !== cw || canvas.height !== ch) engine.setSize(cw, ch); }
  function dropEngine() {
    for (const id in runners) freeRunner(runners[id]);
    try { if (inst) inst.dispose(); } catch (e) { /* gone */ } inst = null;
    try { if (engine) engine.dispose(); } catch (e) { /* gone */ }
    engine = null; canvas = null; lostAt = 0;
  }

  // ---------------------------------------------------------------- the picture (defaults; a world may turn its knobs)
  function makePost(BJ, scene, camera, q) {
    let pipe = null;
    try {
      pipe = new BJ.DefaultRenderingPipeline('w3d-post', true, scene, [camera]);
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.72; pipe.bloomWeight = 0.55; pipe.bloomKernel = q === 'med' ? 40 : 64; pipe.bloomScale = q === 'med' ? 0.4 : 0.5;
      pipe.fxaaEnabled = q !== 'med';
      pipe.imageProcessingEnabled = true;
      const ip = pipe.imageProcessing;
      ip.toneMappingEnabled = true; ip.toneMappingType = BJ.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.0; ip.contrast = 1.12;
      ip.vignetteEnabled = false; ip.vignetteWeight = 2.2; ip.vignetteStretch = 0.3; ip.vignetteColor = new BJ.Color4(0, 0, 0, 0);
      pipe.grainEnabled = true; pipe.grain.intensity = 7; pipe.grain.animated = true;
    } catch (e) { warn('post', 'the post chain could not be made (the world draws without it):', e && e.message ? e.message : e); pipe = null; }
    const set = (o) => {
      if (!pipe || !o) return post;
      if (typeof o.bloom === 'number') pipe.bloomWeight = clamp(o.bloom, 0, 4);
      if (typeof o.threshold === 'number') pipe.bloomThreshold = clamp(o.threshold, 0, 4);
      if (typeof o.exposure === 'number') pipe.imageProcessing.exposure = clamp(o.exposure, 0.05, 8);
      if (typeof o.contrast === 'number') pipe.imageProcessing.contrast = clamp(o.contrast, 0.2, 3);
      if (typeof o.vignette === 'number') { pipe.imageProcessing.vignetteEnabled = o.vignette > 0; pipe.imageProcessing.vignetteWeight = clamp(o.vignette, 0, 10); }
      if (typeof o.grain === 'number') { pipe.grainEnabled = o.grain > 0; pipe.grain.intensity = clamp(o.grain, 0, 40); }
      return post;
    };
    const post = { pipeline: pipe, set };
    return post;
  }

  // ---------------------------------------------------------------- text in the world (a gifter's name)
  function font() {
    if (fontP) return fontP;
    fontP = Promise.resolve(false);
    try {
      if (typeof FontFace === 'function' && doc.fonts) {
        const f = new FontFace('VTWorld3D', 'url(' + BASE + 'vendor/fonts/ChakraPetch-Bold.woff2)', { weight: '700' });
        fontP = Promise.race([f.load().then((ff) => { doc.fonts.add(ff); return true; }), new Promise((r) => setTimeout(() => r(false), 2500))]).catch(() => false);
      }
    } catch (e) { /* the system's font */ }
    return fontP;
  }
  const STYLES = {
    chrome: { fill: [[0, '#ffffff'], [0.30, '#c9d2dc'], [0.49, '#59606a'], [0.52, '#f4f8fc'], [0.78, '#aab3bd'], [1, '#e9eef3']], edge: '#e01f3d', edgeW: 0.035, side: '#3a0810', glow: 'rgba(224,31,61,0.55)' },
    crimson: { fill: [[0, '#ffb0b0'], [0.35, '#ff3050'], [0.7, '#c8102e'], [1, '#6a0616']], edge: '#fff2ee', edgeW: 0.022, side: '#2a0308', glow: 'rgba(255,60,80,0.7)' },
    neon: { fill: [[0, '#ffffff'], [1, '#ffe6e0']], edge: '#ff2a48', edgeW: 0.05, side: '#5a0814', glow: 'rgba(255,40,70,0.95)' },
  };
  /**
   * ctx.text(str, opts) -> { node, width, height, set(str), glow(v), alpha(v), dispose() }
   *   opts: size (world units, the letters' height: 1), style 'chrome' | 'crimson' | 'neon', depth (0..12 layers of
   *   extrusion behind the face: 6), billboard (true = it always faces the camera), px (the letters' height in the
   *   texture: 160), maxChars (24), glow (how hot it is for the bloom: 1.6), parent (a node).
   * `node` is a TransformNode: place, turn and scale it. Any text a viewer can type draws (it is the browser's own text).
   */
  function makeText(BJ, scene, str, o) {
    o = o || {};
    const st = STYLES[o.style] || STYLES.chrome, px = clamp(Math.round(o.px || 160), 48, 320), size = Number(o.size) > 0 ? Number(o.size) : 1, depth = clamp(o.depth === undefined ? 6 : o.depth | 0, 0, 12), maxChars = clamp(o.maxChars || 24, 1, 60);
    const node = new BJ.TransformNode('w3d-text', scene); if (o.parent) node.parent = o.parent;
    if (o.billboard) node.billboardMode = BJ.TransformNode.BILLBOARDMODE_ALL;
    const fnt = '700 ' + px + 'px VTWorld3D, "Chakra Petch", "Segoe UI", system-ui, sans-serif', pad = Math.round(px * 0.34);
    const cv = doc.createElement('canvas'), g = cv.getContext('2d');
    let tex = null, mat = null, side = null, face = null, layers = null, glowK = o.glow === undefined ? 1.6 : Number(o.glow), alphaK = 1;
    const T = { node, width: 0, height: size, text: '', set, glow(v) { glowK = Number(v) || 0; if (mat) mat.emissiveTexture.level = glowK; return T; }, alpha(v) { alphaK = clamp(Number(v), 0, 1); if (mat) { mat.alpha = alphaK; side.alpha = alphaK; } return T; }, dispose };
    function set(s) {
      s = Array.from(String(s == null ? '' : s).replace(/\s+/g, ' ').trim()).slice(0, maxChars).join('') || ' ';
      if (s === T.text && tex) return T; T.text = s;
      g.font = fnt; const tw = Math.ceil(g.measureText(s).width), W = Math.min(4096, tw + pad * 2), H = Math.round(px * 1.3) + pad * 2, k = Math.min(1, (W - pad * 2) / Math.max(1, tw));
      cv.width = W; cv.height = H; g.clearRect(0, 0, W, H);
      g.font = fnt; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
      g.save(); g.translate(W / 2, H / 2 + px * 0.04); g.scale(k, 1);
      g.shadowColor = st.glow; g.shadowBlur = px * 0.22; g.lineWidth = px * st.edgeW * 2; g.strokeStyle = st.edge; g.strokeText(s, 0, 0); g.shadowBlur = 0;
      const gr = g.createLinearGradient(0, -px * 0.5, 0, px * 0.5); for (const [p, c] of st.fill) gr.addColorStop(p, c);
      g.fillStyle = gr; g.fillText(s, 0, 0);
      g.globalCompositeOperation = 'source-atop'; const sh = g.createLinearGradient(-tw / 2, 0, tw / 2, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sh.addColorStop(0.58, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(-tw / 2 - pad, -px, tw + pad * 2, px * 2);      // one hard highlight across the letters
      g.restore(); g.globalCompositeOperation = 'source-over';
      if (tex) tex.dispose();
      tex = new BJ.DynamicTexture('w3d-text-tex', cv, scene, true, BJ.Texture.TRILINEAR_SAMPLINGMODE); tex.hasAlpha = true; tex.anisotropicFilteringLevel = 8; tex.update(true);
      const wu = size * W / (px * 1.0), hu = size * H / (px * 1.0);
      if (!mat) {
        mat = new BJ.StandardMaterial('w3d-text-mat', scene); mat.disableLighting = true; mat.backFaceCulling = false; mat.diffuseColor = BJ.Color3.Black(); mat.specularColor = BJ.Color3.Black(); mat.useAlphaFromDiffuseTexture = true; mat.fogEnabled = false;
        side = new BJ.StandardMaterial('w3d-text-side', scene); side.disableLighting = true; side.backFaceCulling = false; side.diffuseColor = BJ.Color3.Black(); side.specularColor = BJ.Color3.Black(); side.useAlphaFromDiffuseTexture = true; side.emissiveColor = BJ.Color3.FromHexString(st.side); side.fogEnabled = false;
      }
      mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.emissiveTexture.level = glowK; side.diffuseTexture = tex; mat.alpha = alphaK; side.alpha = alphaK;
      if (face) face.dispose(); if (layers) layers.dispose();
      face = BJ.MeshBuilder.CreatePlane('w3d-text-face', { width: wu, height: hu }, scene); face.parent = node; face.material = mat; face.isPickable = false; face.renderingGroupId = o.group | 0; face.alphaIndex = 20;
      layers = null;
      if (depth > 0) {
        layers = BJ.MeshBuilder.CreatePlane('w3d-text-depth', { width: wu, height: hu }, scene); layers.parent = node; layers.material = side; layers.isPickable = false; layers.renderingGroupId = o.group | 0; layers.alphaIndex = 10;
        const m = new Float32Array(16 * depth), step = size * 0.022;
        for (let i = 0; i < depth; i++) { const M = BJ.Matrix.Translation(step * 0.35 * (i + 1), -step * 0.35 * (i + 1), step * (i + 1)); M.copyToArray(m, i * 16); }
        layers.thinInstanceSetBuffer('matrix', m, 16, true); layers.position.z = 0; layers.alwaysSelectAsActiveMesh = true;
      }
      T.width = wu; T.height = hu;
      return T;
    }
    function dispose() { try { if (face) face.dispose(); if (layers) layers.dispose(); if (tex) tex.dispose(); if (mat) mat.dispose(); if (side) side.dispose(); node.dispose(); } catch (e) { /* the scene went first */ } }
    return set(str);
  }

  // ---------------------------------------------------------------- one world, running
  function loadScript(id) {
    if (worlds[id]) return Promise.resolve();
    const K = known[id]; if (!K || !doc) return Promise.reject(new Error('no world ' + id));
    if (K.loading) return K.loading;
    K.loading = new Promise((res, rej) => {
      const s = doc.createElement('script'); s.src = HERE + 'worlds3d/' + id + '.js'; s.async = true;
      s.onload = () => { K.loading = null; if (worlds[id]) res(); else rej(new Error('js/v9/worlds3d/' + id + '.js did not register ' + id)); };
      s.onerror = () => { K.loading = null; rej(new Error('js/v9/worlds3d/' + id + '.js is not there')); };
      doc.head.appendChild(s);
    });
    return K.loading;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function start(R, w, h) {
    const BJ = B(), id = R.id, gen = ++R.gen;
    await loadScript(id); await font();
    if (R.gen !== gen) return;
    ensureEngine(w, h);
    const W = worlds[id], scene = new BJ.Scene(engine);
    R.scene = scene; R.world = W;
    scene.clearColor = new BJ.Color4(0, 0, 0, 1); scene.skipPointerMovePicking = true; scene.autoClear = true; scene.blockMaterialDirtyMechanism = false;
    const camera = new BJ.FreeCamera('w3d-cam', new BJ.Vector3(0, 0, 0), scene); camera.fovMode = BJ.Camera.FOVMODE_VERTICAL_FIXED; camera.fov = 1.0; camera.minZ = 0.1; camera.maxZ = 2000; camera.inputs.clear();
    scene.activeCamera = camera; R.camera = camera;
    R.post = makePost(BJ, scene, camera, quality);
    const ctx = R.ctx = {
      BABYLON: BJ, engine, scene, camera, assetBase: BASE + 'mask/v9/worlds3d/' + id + '/', quality, post: R.post, bus,
      text: (str, o) => makeText(BJ, scene, str, o),
      /** a model of the world's own folder: ctx.load('whale.glb') -> { meshes, transformNodes, animationGroups, ... } */
      load: (file) => (BJ.ImportMeshAsync ? BJ.ImportMeshAsync(ctx.assetBase + file, scene) : BJ.SceneLoader.ImportMeshAsync('', ctx.assetBase, file, scene)),
    };
    // (a shader that does not compile never becomes ready, and a world that waits for it in create() would wait for ever: the host hears of it and says which)
    let shaderErr = ''; const hear = (m) => { if (m && !m.onError) m.onError = (fx, er) => { if (!shaderErr) shaderErr = m.name + ': ' + String(er).split(/\s+/).join(" ").slice(0, 200); }; };
    scene.onNewMaterialAddedObservable.add(hear);
    let made = false; const t0 = Date.now();
    await Promise.race([Promise.resolve(W.create(ctx)).then(() => { made = true; }), (async () => { while (!made && R.gen === gen) { if (shaderErr) throw new Error('a shader of ' + id + ' does not compile (' + shaderErr + ')'); if (Date.now() - t0 > CONFIG.readyMs * 2) throw new Error(id + ' was still in create() after ' + Math.round(CONFIG.readyMs / 500) + ' s'); await wait(50); } })()]);
    if (R.gen !== gen) { try { W.dispose(); } catch (e) { /* its own */ } scene.dispose(); return; }
    // warm: everything it shows is compiled and drawn off screen now (a world may show its rare things in warm(ctx))
    // (a shader that does not compile never becomes ready: say which, at once, instead of warming for ever)
    const broken = () => shaderErr;
    for (let i = 0, t1 = Date.now(); ; i++) {
      if (R.gen !== gen) return;
      let ok = false; try { ok = scene.isReady(true); } catch (e) { ok = false; }
      if (ok) break;
      const why = broken(); if (why) throw new Error('a shader of ' + id + ' does not compile (' + why + ')');
      if (Date.now() - t1 > CONFIG.readyMs) throw new Error(id + ' was not ready after ' + Math.round(CONFIG.readyMs / 1000) + ' s (' + scene.meshes.filter((m) => { try { return !m.isReady(true); } catch (e) { return true; } }).map((m) => m.name).slice(0, 6).join(', ') + ')');
      await wait(30);
    }
    const calm = bus ? bus.frame(R.lastT < 0 ? 0 : R.lastT, null, 0, null) : { t: 0 };
    if (typeof W.warm === 'function') { try { await W.warm(ctx); } catch (e) { /* its own */ } }
    for (let i = 0; i < 40; i++) {
      if (R.gen !== gen) return;
      engine.beginFrame(); try { W.update(1 / 60, calm); } catch (e) { warn('upd-' + id, id, 'threw in update():', e && e.message ? e.message : e); } scene.render(); engine.endFrame();
      const pp = camera._postProcesses || [], ok = scene.isReady() && pp.every((p) => !p || p.isReady());
      if (ok && i >= 2) break;
      await wait(16);
    }
    if (R.gen !== gen) return;
    R.state = 'ready'; R.readyAt = nowMs(); R.loadMs = R.readyAt - R.startAt;
    clearTimeout(R.unused); R.unused = setTimeout(() => { if (R.state === 'ready' && R.drawn === 0) freeRunner(R); }, 90000);      // warmed and never shown: let it go
  }
  function freeRunner(R) {
    R.gen++; clearTimeout(R.unused);
    try { if (R.world && R.scene) R.world.dispose(); } catch (e) { warn('disp-' + R.id, R.id, 'threw in dispose():', e && e.message ? e.message : e); }
    try { if (R.post && R.post.pipeline) R.post.pipeline.dispose(); } catch (e) { /* gone */ }
    try { if (R.scene) R.scene.dispose(); } catch (e) { /* gone */ }
    R.scene = null; R.camera = null; R.post = null; R.ctx = null; R.world = null; if (R.state !== 'fail') R.state = 'idle'; R.lastT = -1; R.drawn = 0;
  }
  function runner(id) { return runners[id] || (runners[id] = { id, state: 'idle', gen: 0, scene: null, world: null, camera: null, post: null, ctx: null, lastT: -1, drawn: 0, failAt: 0, why: '', startAt: 0, loadMs: 0, unused: null }); }

  function prep(id, w, h) {
    const R = runner(id);
    if (R.state === 'fail' && nowMs() - R.failAt > CONFIG.retryMs) R.state = 'idle';      // once more, a while later (a blip of the network or the driver)
    if (R.state !== 'idle') return R.state;
    if (!B() || !doc) { R.state = 'fail'; R.failAt = nowMs(); R.why = 'Babylon is not on this page'; return 'fail'; }
    R.state = 'loading'; R.startAt = nowMs(); clearTimeout(engineTimer);
    start(R, w || 1080, h || 1920).catch((e) => {
      R.why = String(e && e.message ? e.message : e); warn('fail-' + id, id, 'cannot be shown (the page keeps its background):', R.why);
      freeRunner(R); R.state = 'fail'; R.failAt = nowMs();
    });
    return R.state;
  }
  function state(id, w, h) { const s = prep(id, w, h); return s === 'ready' ? 'ready' : s === 'fail' ? 'fail' : 'wait'; }

  function setQuality(q) {
    if (q !== 'high' && q !== 'med') return quality;
    if (q === quality) return quality;
    quality = q;
    for (const id in runners) {
      const R = runners[id]; if (R.state !== 'ready') continue;
      if (R.ctx) R.ctx.quality = q;
      const p = R.post && R.post.pipeline; if (p) { p.bloomKernel = q === 'med' ? 40 : 64; p.bloomScale = q === 'med' ? 0.4 : 0.5; p.fxaaEnabled = q !== 'med'; }
      if (R.world && typeof R.world.quality === 'function') { try { R.world.quality(q); } catch (e) { /* its own */ } }
    }
    return quality;
  }
  /** frames run long -> 'med' (once; a new pick of 'high' by hand puts it back) */
  function watch() {
    if (inst && inst.gpuFrameTimeCounter) { const ns = inst.gpuFrameTimeCounter.lastSecAverage; if (ns > 0) perf.gpuMs = ns / 1e6; }
    if (dropped || quality !== 'high' || CONFIG.quality !== 'auto') return;
    const t = nowMs();
    if (perf.lastAt && !root.__videoStepped && (!doc || doc.visibilityState !== 'hidden')) { const g = t - perf.lastAt; if (g < 250) { perf.gaps.push(g); if (perf.gaps.length > 90) perf.gaps.shift(); } else perf.gaps.length = 0; }
    perf.lastAt = t;
    let slow = false;
    if (perf.gpuMs > 0) slow = perf.gpuMs > CONFIG.gpuBudgetMs;
    else if (perf.gaps.length >= 90) { const s = perf.gaps.slice().sort((a, b) => a - b); slow = s[45] > CONFIG.slowFrameMs; }
    perf.over = slow ? perf.over + 1 : Math.max(0, perf.over - 2);
    if (perf.over > 150) { dropped = true; perf.gaps.length = 0; setQuality('med'); console.warn('3D WORLDS: frames ran long (' + (perf.gpuMs > 0 ? perf.gpuMs.toFixed(1) + ' ms on the graphics card' : 'under 25 a second') + '): the world now draws at its lighter quality'); }
  }

  const LOOK = [0, 0];
  let powDim = 0;      // SHOW BUILD (Dec 11): the world's step back under his hand powers, 0..1 (smoothed)
  /** the Mask asks for this frame's picture: the world is stepped and rendered now -> its canvas (null = not this frame) */
  function frame(id, t, x, e, w, h) {
    const R = runners[id];
    if (R && R.state === 'idle') { prep(id, w, h); return null; }      // SHOW BUILD (Dec 11): a world let go (rest) while the Mask still has it on comes back by itself (picked cold, it was freed the moment it was ready and stayed black)
    if (!R || R.state !== 'ready' || !engine || lostAt) return null;
    fit(w || 1080, h || 1920);
    let dt = R.lastT < 0 ? 1 / 60 : t - R.lastT; R.lastT = t; if (!(dt > 0)) dt = 0; if (dt > 0.25) dt = 1 / 60;      // (a sleeping tab is not a long frame)
    const cam = x && x.cam; LOOK[0] = cam ? clamp(Number(cam[0]) * 0.832 || 0, -1, 1) : 0; LOOK[1] = cam ? clamp((Number(cam[1]) + 0.5) * 0.832 || 0, -1, 1) : 0;
    const a = bus ? bus.frame(t, e, x && x.A ? x.A.hit : 0, LOOK) : { t };
    const t0 = nowMs();
    engine.beginFrame();
    try { R.world.update(dt, a); } catch (err) { warn('upd-' + id, id, 'threw in update() (it keeps drawing):', err && err.message ? err.message : err); }
    // SHOW BUILD (Dec 11): while his hand powers light the screen the world steps back a little (exposure down, a vignette in), so the
    // powers read over a busy world; the world's own knobs are put back straight after this one render (nothing else sees it)
    const HP = root.VTHandPowersFx, pk = HP && typeof HP.activity === 'function' ? HP.activity() : 0, ipp = R.post && R.post.pipeline ? R.post.pipeline.imageProcessing : null;
    powDim += ((pk > 0.02 ? Math.min(1, pk * 1.6) : 0) - powDim) * (1 - Math.exp(-dt * (pk > powDim ? 6 : 2.5)));
    const keep = powDim > 0.01 && ipp ? [ipp.exposure, ipp.vignetteEnabled, ipp.vignetteWeight] : null;
    if (keep) { ipp.exposure = keep[0] * (1 - 0.24 * powDim); ipp.vignetteEnabled = true; ipp.vignetteWeight = Math.max(keep[1] ? keep[2] : 0, 2.2 + 2.6 * powDim); }
    R.scene.render();
    if (keep) { ipp.exposure = keep[0]; ipp.vignetteEnabled = keep[1]; ipp.vignetteWeight = keep[2]; }
    engine.endFrame();
    perf.ms += (nowMs() - t0 - perf.ms) * 0.05; perf.frames++; R.drawn++; lastDraw = nowMs();
    watch();
    return canvas;
  }
  /** nobody drew it for `idle` seconds: its scene goes; the engine goes when no 3D world was drawn for a while */
  function rest(id, idle) {
    const R = runners[id]; if (!R) return;
    if (idle > CONFIG.leaveAfter && R.state === 'ready' && R.drawn > 0) {
      freeRunner(R);
      clearTimeout(engineTimer);
      engineTimer = setTimeout(() => { if (engine && !Object.keys(runners).some((k) => runners[k].state === 'ready' || runners[k].state === 'loading')) { dropEngine(); dropped = false; if (CONFIG.quality === 'auto') quality = 'high'; perf.over = 0; } }, CONFIG.engineAfter * 1000);
    }
  }
  const liveOf = (id) => ({ prep: (w, h) => prep(id, w, h), state: (w, h) => state(id, w, h), frame: (t, x, e, w, h) => frame(id, t, x, e, w, h), rest: (idle) => rest(id, idle) });

  // ---------------------------------------------------------------- the list
  function list(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]{1,24}$/.test(def.id) || known[def.id]) return false;
    known[def.id] = { id: def.id, name: String(def.name || def.id), listed: def.listed !== false, loading: null };
    const Wd = root.VTMaskWorlds;
    if (Wd && typeof Wd.add === 'function' && Wd.add(def.id, { label: known[def.id].name, fs: FS, live: liveOf(def.id), cool: def.cool || 0, tint: def.tint || EMBER, world3d: true })) {
      if (def.listed === false) { const i = Wd.LISTED.indexOf(def.id); if (i >= 0) Wd.LISTED.splice(i, 1); }
    }
    return true;
  }
  function register(w) {
    if (!w || typeof w.id !== 'string' || typeof w.create !== 'function' || typeof w.update !== 'function' || typeof w.dispose !== 'function') { console.warn('3D WORLDS: register() wants { id, name, create, update, dispose }'); return false; }
    worlds[w.id] = w;
    if (!known[w.id]) list({ id: w.id, name: w.name, tint: w.tint, cool: w.cool });      // (a world on a page by its own script tag, not in the list above)
    return true;
  }
  for (const m of MANIFEST) list(m);
  for (const id in prior) if (!known[id]) list({ id, name: prior[id].name });

  root.VTWorld3D = {
    worlds, register, bus, CONFIG, MANIFEST, IDS: MANIFEST.filter((m) => m.listed !== false).map((m) => m.id), KNOWN: MANIFEST.map((m) => m.id), LABELS: Object.fromEntries(MANIFEST.map((m) => [m.id, m.name])),
    host: {
      prep, state, frame, rest, setQuality, list,
      /** for the tools: its canvas, what is running, what a frame costs (ms: this page's own time in update + render; gpuMs: the card's, -1 where the browser cannot say) */
      canvas: () => canvas,
      stats: () => ({ quality, dropped, ms: perf.ms, gpuMs: perf.gpuMs, frames: perf.frames, size: canvas ? [canvas.width, canvas.height] : null, engine: !!engine, worlds: Object.fromEntries(Object.keys(runners).map((k) => [k, { state: runners[k].state, why: runners[k].why, drawn: runners[k].drawn, loadMs: Math.round(runners[k].loadMs) }])) }),
      ctx: (id) => (runners[id] ? runners[id].ctx : null),
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
