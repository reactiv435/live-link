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
  const VELVET = { shade: [0.54, 0.35, 0.97], shade2: [1.10, 0.32, 0.53], key: [1.08, 0.95, 1.03], accent: [1.12, 0.70, 0.42] };
  const AMBER = { shade: [0.87, 0.40, 0.18], shade2: [0.37, 0.67, 0.72], key: [1.07, 1.01, 0.94], accent: [1.16, 0.71, 0.36] };
  const MANIFEST = [
    { id: 'foundry3d', name: 'The Foundry', tint: EMBER, listed: true, venue: true },
    { id: 'willow3d', name: 'Willow Farm', tint: AMBER, listed: true, venue: true },
    { id: 'echo3d', name: 'Echo Gorge', tint: VELVET, listed: false, venue: true },
    { id: 'helix3d', name: 'Chrome Helix', tint: EMBER, listed: true },
    { id: 'subway3d', name: 'Subway Beneath the Sea', tint: SEA, cool: 1, listed: true },
    { id: 'fractal3d', name: 'Fractal Cathedral', tint: EMBER, listed: true },
    { id: 'drive3d', name: 'Night Drive', tint: EMBER, listed: true },
    { id: 'test3d', name: '3D Test World', tint: EMBER, listed: false },      // the interface's own example (never listed)
  ];
  const CONFIG = { scale: { high: 0.75, med: 0.5 }, quality: 'auto', gpuBudgetMs: 9, slowFrameMs: 40, readyMs: 30000, leaveAfter: 1.5, engineAfter: 20, keep: 1, keepMs: 120000, retryMs: 30000, lostMs: 1500, scriptMs: 20000 };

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
      const owner = engine;
      if (engine.onContextLostObservable) engine.onContextLostObservable.add(() => {
        if (engine !== owner || owner.isDisposed) return;
        lostAt = nowMs(); warn('lost', 'the 3D context was lost: the world on screen is rebuilt in a moment');
        for (const id in runners) runners[id].state = 'fail', runners[id].failAt = nowMs(), runners[id].why = 'context lost', runners[id].lost++;
      });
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
    const old = engine;
    // Babylon's dispose() keeps the graphics context. Give it back, or every change from the Mask to a host leaves one.
    let give = null; try { give = old && old._gl && old._gl.getExtension('WEBGL_lose_context'); } catch (e) { /* gone */ }
    engine = null; canvas = null; lostAt = 0;
    try { if (old) old.dispose(); } catch (e) { /* gone */ }
    try { if (give) give.loseContext(); } catch (e) { /* gone */ }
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
      g.save(); g.translate(W / 2, H / 2 + px * 0.04); g.scale(root.VTMaskPage?.flipped?.() ? -k : k, 1);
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
  // All three music venues share the same conductor and GPU materials.
  // Load only their small common program here. Scene textures and machinery
  // are opened by a single selected room and disposed on a scene change.
  // A file that never answers must not keep its world loading for ever.
  const timed=(p,file)=>new Promise((res,rej)=>{const q=setTimeout(()=>rej(new Error(file+' did not answer')),CONFIG.scriptMs);p.then(v=>{clearTimeout(q);res(v);},e=>{clearTimeout(q);rej(e);});});
  const venueScripts=new Map();
  function venueScript(file,ready) {
    if(ready())return Promise.resolve();
    const saved=venueScripts.get(file);if(saved)return saved;
    const request=timed(new Promise((resolve,reject)=>{
      const s=doc.createElement('script');s.src=HERE+file;
      s.onload=()=>ready()?resolve():reject(new Error('Venue module is unavailable'));
      s.onerror=()=>reject(new Error('Unable to read '+file));
      doc.head.appendChild(s);
    }),file).catch(e=>{venueScripts.delete(file);throw e;});
    venueScripts.set(file,request);return request;
  }
  const isVenue=id=>!!known[id]?.venue;
  // Out of the picker for now (Ryan, Dec 24: it looks like a still picture). Its code
  // stays; a saved choice of it opens the stand-in instead.
  const RESTING={echo3d:'foundry3d'},stand=id=>RESTING[id]||id;
  // One gate per output. A desktop/OBS packet is sent even in silence. Use
  // the page's music decision before accepting a spectrum or a beat. Native
  // heroes without the Mask page can still listen directly to those meters.
  function createVenueGate() {
    let src='',last=-Infinity,rise=0,heard=-Infinity,bandsAt=-Infinity,playing=false,quietUntil=-Infinity;
    function reset() {
      src='';last=heard=bandsAt=-Infinity;rise=0;playing=false;
    }
    function hear(m,ms=nowMs(),own=false) {
      if(!m || (m.s!=='pc'&&m.s!=='obs') || m.own || !Array.isArray(m.f) ||
          m.f.length<8 || !m.f.every(Number.isFinite) || root.VTShowPage?.musicOwns?.()) {
        reset();return false;
      }
      if(ms-last>450 || ms<last || src!==m.s) reset();
      const dt=src ? Math.min(ms-last,100) : 0;
      src=m.s;last=ms;
      const admitted=root.VTMaskPage?.venueProgram?.(src);
      // With a page classifier, ownSound() already holds the loopback
      // tail. Do not restart a second 650 ms timer on every held packet.
      const held=own || root.RVStage?.impactPlaying?.() || root.VTBoardSfx?.player?.voices?.()>0;
      if(held && admitted===undefined) quietUntil=ms+(playing?280:650);
      // The PC level has a half-second release. Its 32 direct FFT bands
      // distinguish a decaying notification from a song still playing.
      // OBS provides only a meter, so never require bands there.
      const bands=m.s==='pc'&&Array.isArray(m.b)&&m.b.length===32;
      if(bands&&m.b.some(x=>Number.isFinite(x)&&x>0))bandsAt=ms;
      if(held || ms<quietUntil || admitted===false || (bands&&ms-bandsAt>(playing?180:0))) {
        rise=0;playing=false;return false;
      }
      const level=m.f[6];
      if(admitted===true)playing=true;
      else {
        // No page classifier. A short system sound must not open a room.
        const loud=!(m.s==='obs'&&m.meterQuiet===true)&&level>=(playing ? .058 : .13);
        if(loud)heard=ms;
        if(!playing) {
          rise=Math.max(0,rise+dt*(loud?1:-1.65));
          playing=loud&&rise>=940;
        } else if(ms-heard>850) {reset();return false;}
      }
      return playing;
    }
    return {hear,reset,active:(ms=nowMs())=>playing&&ms>=last&&ms-last<=450};
  }
  const maskMusic=createVenueGate();
  const quietVenue={level:0,bass:0,mid:0,high:0,beat:0,kick:new Float32Array(16).fill(99)};
  for(let i=1;i<16;i+=2)quietVenue.kick[i]=0;
  function venueStatus(id){
    id=stand(id);
    if(!isVenue(id))return null;
    const r=runners[id],shown=r?.state==='ready'&&r.drawn>0&&nowMs()-r.presented<1700;
    return {id,state:r?.state==='fail'?'failed':shown?'ready':'loading',
      listening:!!(shown&&r.listening&&maskMusic.active())};
  }
  async function venue(id) {
    if(!isVenue(id))throw new Error('Unknown venue');
    await Promise.all([
      venueScript('venue-score.js',()=>root.RVVenueScore),
      venueScript('venue-design.js',()=>root.RVVenueDesign),
      venueScript('venue-floor.js',()=>root.RVVenueFloor),
      venueScript('worlds3d/'+id+'.js',()=>root.RVVenueSets?.[id]),
      // The farm without its band is still a farm.
      id==='willow3d'?venueScript('venue-farm.js',()=>root.RVVenueFarm).catch(()=>{}):null
    ]);
    if(!worlds[id]) register(root.RVVenueFloor.world(id,known[id].name));
    return root.RVVenueFloor;
  }
  function loadScript(id) {
    if (worlds[id]) return Promise.resolve();
    const K = known[id]; if (!K || !doc) return Promise.reject(new Error('no world ' + id));
    if (K.loading) return K.loading;
    K.loading = timed(new Promise((res, rej) => {
      const s = doc.createElement('script'); s.src = HERE + 'worlds3d/' + id + '.js'; s.async = true;
      s.onload = () => { K.loading = null; if (worlds[id]) res(); else rej(new Error('js/v9/worlds3d/' + id + '.js did not register ' + id)); };
      s.onerror = () => { K.loading = null; rej(new Error('js/v9/worlds3d/' + id + '.js is not there')); };
      doc.head.appendChild(s);
    }), id + '.js').catch((e) => { K.loading = null; throw e; });
    return K.loading;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function start(R, w, h, gen) {
    const BJ = B(), id = R.id;
    if (isVenue(id)) await venue(id);
    if (R.gen !== gen) return;
    await loadScript(id);
    // Night Drive paints its signs with the page font, not ctx.text().
    if (id !== 'drive3d') await font();
    if (R.gen !== gen) return;
    ensureEngine(w, h);
    if (R.gen !== gen) return;
    const W = worlds[id], scene = new BJ.Scene(engine);
    R.scene = scene; R.world = W;
    scene.clearColor = new BJ.Color4(0, 0, 0, 1); scene.skipPointerMovePicking = true; scene.autoClear = true; scene.blockMaterialDirtyMechanism = false;
    const camera = new BJ.FreeCamera('w3d-cam', new BJ.Vector3(0, 0, 0), scene); camera.fovMode = BJ.Camera.FOVMODE_VERTICAL_FIXED; camera.fov = 1.0; camera.minZ = 0.1; camera.maxZ = 2000; camera.inputs.clear();
    scene.activeCamera = camera; R.camera = camera;
    R.post = isVenue(id) ? {pipeline:null, set(){return this;}} : makePost(BJ, scene, camera, quality);
    const ctx = R.ctx = {
      BABYLON: BJ, engine, scene, camera, assetBase: BASE + 'mask/v9/worlds3d/' + id + '/', quality, post: R.post, bus,
      retired: () => R.gen !== gen || R.retire === true,
      text: (str, o) => makeText(BJ, scene, str, o),
      /** a model of the world's own folder: ctx.load('whale.glb') -> { meshes, transformNodes, animationGroups, ... } */
      load: (file) => (BJ.ImportMeshAsync ? BJ.ImportMeshAsync(ctx.assetBase + file, scene) : BJ.SceneLoader.ImportMeshAsync('', ctx.assetBase, file, scene)),
    };
    // (a shader that does not compile never becomes ready, and a world that waits for it in create() would wait for ever: the host hears of it and says which)
    let shaderErr = ''; const hear = (m) => { if (m && !m.onError) m.onError = (fx, er) => { if (!shaderErr) shaderErr = m.name + ': ' + String(er).split(/\s+/).join(" ").slice(0, 200); }; };
    scene.onNewMaterialAddedObservable.add(hear);
    let made = false; const t0 = Date.now();
    await Promise.race([Promise.resolve(W.create(ctx)).then(() => { made = true; }), (async () => { while (!made && R.gen === gen) { if (shaderErr) throw new Error('a shader of ' + id + ' does not compile (' + shaderErr + ')'); if (Date.now() - t0 > CONFIG.readyMs * 2) throw new Error(id + ' was still in create() after ' + Math.round(CONFIG.readyMs / 500) + ' s'); await wait(50); } })()]);
    // A retired generation was already disposed. W may now refer to a new
    // visit to the same room, so stale work must never dispose W again.
    if (retired(R, gen)) return;
    // warm: everything it shows is compiled and drawn off screen now (a world may show its rare things in warm(ctx))
    // (a shader that does not compile never becomes ready: say which, at once, instead of warming for ever)
    const broken = () => shaderErr;
    for (let i = 0, t1 = Date.now(); ; i++) {
      if (retired(R, gen)) return;
      let ok = false; try { ok = scene.isReady(true); } catch (e) { ok = false; }
      if (ok) break;
      const why = broken(); if (why) throw new Error('a shader of ' + id + ' does not compile (' + why + ')');
      if (Date.now() - t1 > CONFIG.readyMs) throw new Error(id + ' was not ready after ' + Math.round(CONFIG.readyMs / 1000) + ' s (' + scene.meshes.filter((m) => { try { return !m.isReady(true); } catch (e) { return true; } }).map((m) => m.name).slice(0, 6).join(', ') + ')');
      await wait(30);
    }
    // Compiling a venue must neither consume queued gifts nor start a song
    // from the ambient defaults used by the older worlds.
    // bus.frame also drains the gift and hand queues. A background that
    // isn't on screen must not steal them from the current room.
    const calm = (isVenue(id) || id === 'drive3d') ? {music:false,level:0,events:[]} :
      bus ? bus.frame(R.lastT < 0 ? 0 : R.lastT, null, 0, null) : { t: 0 };
    if (typeof W.warm === 'function') { try { await W.warm(ctx); } catch (e) { /* its own */ } }
    // Never mark the scene ready because a loop ran out. The first post
    // pass may compile after scene.isReady() has become true.
    const warmStart=Date.now();
    let complete=false;
    for(let i=0;i<300&&Date.now()-warmStart<5500;i++){
      if (retired(R, gen)) return;
      if(lostAt||!engine)throw new Error(id+' graphics context lost during warm-up');
      engine.beginFrame();
      try{
        W.update(1/60,calm);
        scene.render();
      }finally{engine.endFrame();}
      if(broken())throw new Error(id+' failed to draw ('+broken()+')');
      const pp = camera._postProcesses || [], ok = scene.isReady() && pp.every((p) => !p || p.isReady());
      if(ok&&i>=2){complete=true;break;}
      await wait(16);
    }
    if (retired(R, gen)) return;
    if(!complete||lostAt)throw new Error(id+' did not produce a complete warm frame');
    R.state = 'ready'; R.readyAt = nowMs(); trim(R, 0); R.loadMs = R.readyAt - R.startAt;
    clearTimeout(R.unused); R.unused = setTimeout(() => { if (R.state === 'ready' && R.drawn === 0) freeRunner(R); }, 90000);      // warmed and never shown: let it go
  }
  // MEMORY (Dec 24): beside the world on screen at most CONFIG.keep others stay made: the last one shown, so
  // going back is instant, or the one warmed for next. Everything older goes at once, and on a computer that is
  // already struggling (quality 'med' by itself) nothing is kept at all.
  const onAir = (R) => R.drawn > 0 && !R.kept;      // the Mask says when it has left a world (rest); a stall alone must never cost him the picture
  function trim(newest, room) {
    const spare = Object.values(runners).filter((r) => r.state === 'ready' && r !== newest && !onAir(r)).sort((a, b) => Math.max(b.shownAt, b.readyAt) - Math.max(a.shownAt, a.readyAt));
    for (const r of spare.slice(dropped ? 0 : room)) freeRunner(r);
  }
  function letGo(R) {
    freeRunner(R); clearTimeout(engineTimer);
    engineTimer = setTimeout(releaseIdleEngine, CONFIG.engineAfter * 1000);
  }
  /** what a scene holds, in MB: pictures on the card (with mipmaps) and shapes (once on the card, once in memory) */
  function weigh(scene) {
    let tex = 0, geo = 0;
    if (!scene) return { textures: 0, shapes: 0, total: 0 };
    for (const t of scene.textures || []) { try { const s = t.getSize(), layers = t.isCube ? 6 : 1, half = t.textureType === 1 || t.textureType === 2 ? (t.textureType === 1 ? 4 : 2) : 1; tex += s.width * s.height * 4 * half * layers * (t.noMipmap ? 1 : 4 / 3); } catch (e) { /* not loaded */ } }
    for (const g of scene.geometries || []) { try { for (const k of g.getVerticesDataKinds()) { const d = g.getVerticesData(k); if (d) geo += d.length * 4; } geo += (g.getTotalIndices() || 0) * 2; } catch (e) { /* gone */ } }
    const mb = (x) => Math.round(x / 104857.6) / 10;
    return { textures: mb(tex), shapes: mb(geo * 2), total: mb(tex + geo * 2) };
  }
  function freeRunner(R) {
    clearTimeout(R.keptTimer); R.kept = false;
    R.gen++; R.retire = false; clearTimeout(R.unused);
    try { if (R.world && R.scene) R.world.dispose(); } catch (e) { warn('disp-' + R.id, R.id, 'threw in dispose():', e && e.message ? e.message : e); }
    try { if (R.post && R.post.pipeline) R.post.pipeline.dispose(); } catch (e) { /* gone */ }
    try { if (R.scene) R.scene.dispose(); } catch (e) { /* gone */ }
    R.scene = null; R.camera = null; R.post = null; R.ctx = null; R.world = null; if (R.state !== 'fail') R.state = 'idle'; R.lastT = -1; R.drawn = 0;
  }
  function runner(id) { return runners[id] || (runners[id] = { id, state: 'idle', gen: 0, scene: null, world: null, camera: null, post: null, ctx: null, lastT: -1, drawn: 0, failAt: 0, why: '', lost: 0, startAt: 0, loadMs: 0, unused: null, shownAt: 0, readyAt: 0, kept: false, keptTimer: null }); }

  function releaseIdleEngine() {
    if (Object.values(runners).some(r => r.state === 'ready' || r.state === 'loading')) return;
    if (engine) dropEngine();
    dropped = false;
    if (CONFIG.quality === 'auto') quality = 'high';
    perf.gaps.length = 0; perf.gpuMs = -1; perf.over = perf.lastAt = 0;
  }
  function retired(R, gen) {
    if (R.gen !== gen) return true;
    if (!R.retire) return false;
    freeRunner(R);
    releaseIdleEngine();
    return true;
  }
  // Called when the Mask's draw loop has stopped. Its ordinary per-frame
  // rest() calls cannot arrive anymore. Only the Mask owns these runners
  // and this offscreen engine. The native venue uses its own world instance
  // on the portrait engine and can remain visible throughout.
  function releaseMask() {
    clearTimeout(engineTimer); engineTimer = null;
    maskMusic.reset();
    for (const R of Object.values(runners)) {
      // Older worlds keep mutable module state across asynchronous imports.
      // Let an outstanding create/warm settle before freeing that singleton.
      // A fast return can reclaim it through prep(). Venue loads and pending
      // script requests are generation-safe and may retire immediately.
      if (R.state === 'loading' && R.scene && !isVenue(R.id)) R.retire = true;
      else freeRunner(R);
    }
    releaseIdleEngine();
  }
  function prep(id, w, h) {
    const R = runner(id);
    R.retire = false;
    if (R.state === 'fail' && nowMs() - R.failAt > (R.why === 'context lost' ? Math.min(CONFIG.retryMs, CONFIG.lostMs * 2 ** Math.max(0, R.lost - 1)) : CONFIG.retryMs)) R.state = 'idle';      // once more, a while later (a blip of the network or the driver)
    if (R.state !== 'idle') return R.state;
    // The avatar subscribes before Babylon and its glTF loader. A sticky first world
    // can arrive while the HTML parser is still fetching them. Poll on the next draw
    // without putting the world into the 30-second failure backoff.
    if (doc?.readyState === 'loading' && (!B() || !B().SceneLoader)) return 'loading';
    if (!B() || !doc) { R.state = 'fail'; R.failAt = nowMs(); R.why = 'Babylon is not on this page'; return 'fail'; }
    R.why = ''; trim(null, Object.values(runners).some(onAir) ? 0 : CONFIG.keep); R.state = 'loading'; R.startAt = nowMs(); clearTimeout(engineTimer);
    const gen = ++R.gen;
    start(R, w || 1080, h || 1920, gen).catch((e) => {
      if (retired(R, gen)) return;
      R.why = String(e && e.message ? e.message : e); warn('fail-' + id, id, 'cannot be shown (the page keeps its background):', R.why);
      freeRunner(R); R.state = 'fail'; R.failAt = nowMs();
    });
    return R.state;
  }
  function state(id, w, h) { const s = prep(id, w, h); return s === 'ready' ? 'ready' : s === 'fail' ? 'fail' : 'wait'; }

  // The native concert uses the character's engine. Share explicit choices
  // with it, never a performance verdict from a different (Mask) engine.
  let venueChoice = '', lastConfig = CONFIG.quality;
  function venueQuality() {
    if (lastConfig !== CONFIG.quality) { lastConfig = CONFIG.quality; venueChoice = ''; }
    return venueChoice || (lastConfig === 'med' || lastConfig === 'high' ? lastConfig : 'auto');
  }
  function chooseQuality(q) {
    if (q === 'med' || q === 'high') { lastConfig = CONFIG.quality; venueChoice = q; }
    return setQuality(q);
  }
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
  /** the Mask asks for this frame's picture: the world is stepped and rendered now -> its canvas (null = not this frame) */
  function frame(id, t, x, e, w, h) {
    const R = runners[id];
    if (R && (R.state === 'idle' || R.state === 'fail')) { prep(id, w, h); return null; }      // SHOW BUILD (Dec 11): a world let go (rest) while the Mask still has it on comes back by itself (picked cold, it was freed the moment it was ready and stayed black)
    if (!R || R.state !== 'ready' || !engine || lostAt) return null;
    R.shownAt = nowMs(); if (R.kept) { R.kept = false; clearTimeout(R.keptTimer); }
    fit(w || 1080, h || 1920);
    let dt = R.lastT < 0 ? 1 / 60 : t - R.lastT; R.lastT = t; if (!(dt > 0)) dt = 0; if (dt > 0.25) dt = 1 / 60;      // (a sleeping tab is not a long frame)
    const cam = x && x.cam; LOOK[0] = cam ? clamp(Number(cam[0]) * 0.832 || 0, -1, 1) : 0; LOOK[1] = cam ? clamp((Number(cam[1]) + 0.5) * 0.832 || 0, -1, 1) : 0;
    // A song the desk knows about moves the room too: practice, a muted player, a
    // meter that is held back while a Mochi squeaks (js/v9/song-drive.js).
    const known=root.RVSongDrive?.sample?.(Date.now())||null,driven=!!known&&root.RVSongDrive.leads(known,maskMusic.active());
    const venue=isVenue(id),blocked=venue&&!driven&&!maskMusic.active();
    const a = bus ? bus.frame(t, blocked?quietVenue:e, !blocked&&x&&x.A ? x.A.hit : 0, LOOK, venue?nowMs():undefined) : { t };
    if(venue){
      a.music=!blocked&&(driven||a.music===true)&&a.level>.014;
      if(driven){a.drop=a.drop||known.drop;if(known.exact){a.beatN=known.beatN;a.bar=known.bar;a.beat=known.phase;a.bpm=known.bpm;}}
      a.coast=blocked&&root.VTMaskPage?.venueHold?.()===true;
    }
    const t0 = nowMs();
    const step=root.RVStage?.step?.();
    a.artistCard=step==='call'||step==='reveal';
    if(a.artistCard && a.events?.length)a.events=a.events.filter(ev=>ev.type!=='gift');
    engine.beginFrame();
    try {
      try{R.world.update(dt,a);}
      catch(err){
        if(R.drawn===0)throw err;
        warn('upd-'+id,id,'threw in update() (it keeps drawing):',err?.message||err);
      }
      // Hand brightness must not pump the exposure of the whole world.
      R.scene.render();
    }finally{engine.endFrame();}
    if(venue){R.presented=nowMs();R.listening=a.music;}
    perf.ms += (nowMs() - t0 - perf.ms) * 0.05; perf.frames++; R.drawn++; lastDraw = nowMs();
    watch();
    return canvas;
  }
  /** nobody drew it for `idle` seconds: its scene goes; the engine goes when no 3D world was drawn for a while */
  function rest(id, idle) {
    const R = runners[id]; if (!R) return;
    if (idle > CONFIG.leaveAfter && R.state === 'ready' && R.drawn > 0 && !R.kept) {
      if (!CONFIG.keep || dropped) { letGo(R); return; }
      R.kept = true; trim(R, 0);
      clearTimeout(R.keptTimer); R.keptTimer = setTimeout(() => { if (R.kept) letGo(R); }, CONFIG.keepMs);
    }
  }
  const liveOf = (id) => ({ prep: (w, h) => prep(id, w, h), state: (w, h) => state(id, w, h), frame: (t, x, e, w, h) => frame(id, t, x, e, w, h), rest: (idle) => rest(id, idle) });

  // ---------------------------------------------------------------- the list
  function list(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]{1,24}$/.test(def.id) || known[def.id]) return false;
    known[def.id] = { id: def.id, name: String(def.name || def.id), listed: def.listed !== false, venue: def.venue === true, loading: null };
    const Wd = root.VTMaskWorlds;
    if (Wd && typeof Wd.add === 'function' && Wd.add(def.id, { label: known[def.id].name, fs: FS, live: liveOf(stand(def.id)), cool: def.cool || 0, tint: def.tint || EMBER, world3d: true })) {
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
      prep, state, frame, rest, releaseMask, setQuality: chooseQuality, venueQuality, list, isVenue, stand, weigh, venue, createVenueGate, venueStatus,
      venueAudio: m=>maskMusic.hear(m),
      venueBase: id=>isVenue(id)?BASE+'mask/v9/worlds3d/'+id+'/':null,
      /** for the tools: its canvas, what is running, what a frame costs (ms: this page's own time in update + render; gpuMs: the card's, -1 where the browser cannot say) */
      canvas: () => canvas,
      stats: () => ({ quality, dropped, ms: perf.ms, gpuMs: perf.gpuMs, frames: perf.frames, size: canvas ? [canvas.width, canvas.height] : null, engine: !!engine, worlds: Object.fromEntries(Object.keys(runners).map((k) => [k, { state: runners[k].state, why: runners[k].why, drawn: runners[k].drawn, loadMs: Math.round(runners[k].loadMs), kept: runners[k].kept, mb: weigh(runners[k].scene).total }])) }),
      ctx: (id) => (runners[id] ? runners[id].ctx : null),
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
