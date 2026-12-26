// SHOW 3.1 HOST LOAD (Dec 19 playtest: "switching camera / avatars / Mask freezes and kills performance, no loading sign").
// Measured (review/playtest-fix/perf2/switch): a 3D host load held the page 0.2-1.1 s at a time, 15+ times, while the
// old face was on air: every 4K / 8K picture of the model was decoded in an <img> onload and uploaded at full size, and
// the first frame of the new host compiled ~30 materials in one go. This file holds the three remedies avatar.js uses:
//   1. textures: a host's pictures are decoded off the page (createImageBitmap) and, while a host loads, capped to
//      TEX_MAX on their long side (resized by the decoder, high quality). The stage is 1080 x 1920: the GPU samples a
//      4K map of a whole body at its 2K mip level or below anyway, so the picture on stream is the same.
//   2. compile: the new host's materials are compiled before it is shown (parallel compile where the GPU offers it),
//      not inside the first frame it is drawn.
//   3. a loading sign: a small branded atom pill, centred just under the top band of the stage (y ~15.8 %, under the
//      waveform + hype strip; 19 Dec QA L3: it was bottom-left, under TikTok's comment bar) while a picked host is on its way
//      (never over the face, never for a silent background warm-up), and hostLoading:{id,since} in the avatar-ack.
// Pure parts (imageSize, capDims, loadingView) are tested in tests/show31-host-load.test.js.
(function (root) {
  'use strict';
  const TEX_MAX_DEFAULT = 2048;

  /** {w,h} of a PNG / JPEG / WebP from its first bytes (a Uint8Array), or null */
  function imageSize(b) {
    if (!b || b.length < 24) return null;
    const u16 = i => (b[i] << 8) | b[i + 1], u32 = i => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { w: u32(16), h: u32(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let p = 2;
      while (p + 9 < b.length) {
        if (b[p] !== 0xff) { p++; continue; }
        const m = b[p + 1];
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { p += m === 0xff ? 1 : 2; continue; }
        const len = u16(p + 2);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: u16(p + 7), h: u16(p + 5) };
        p += 2 + len;
      }
      return null;
    }
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 && b.length >= 30) {
      const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (kind === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      if (kind === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
      if (kind === 'VP8L') { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    }
    return null;
  }
  /** the size to decode a w x h picture at so its long side is at most max; null = keep it as it is */
  function capDims(w, h, max) {
    if (!(w > 0 && h > 0 && max > 0) || Math.max(w, h) <= max) return null;
    const k = max / Math.max(w, h);
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  /** what the stage shows and tells the app: the picked 3D host (m.wanted) is on its way and not drawn yet */
  function loadingView(m) {
    if (!m || !m.wanted || m.shown || m.failed) return null;
    return { id: m.wanted, since: Math.round(m.since) };
  }

  if (typeof module === 'object' && module.exports) { module.exports = { imageSize, capDims, loadingView, TEX_MAX_DEFAULT }; return; }

  const q = new URLSearchParams(root.location ? root.location.search : '');
  const texMax = q.has('texmax') ? Math.max(0, Number(q.get('texmax')) || 0) : TEX_MAX_DEFAULT;
  const stats = { capped: 0, kept: 0, failed: 0, ms: 0 };
  /** the engine decodes pictures off the page; while active() pictures over texMax are decoded smaller */
  function installTextures(engine, active) {
    if (q.get('bitmap') === '0' || typeof root.createImageBitmap !== 'function' || !engine || !engine._features) return false;
    engine._features.forceBitmapOverHTMLImageElement = true;
    const plain = (src, o) => root.createImageBitmap(src, o);
    engine.createImageBitmap = async (src, o) => {
      if (!texMax || !(src instanceof Blob) || !active()) return plain(src, o);
      try {
        const head = new Uint8Array(await src.slice(0, 262144).arrayBuffer());
        const z = imageSize(head), c = z && capDims(z.w, z.h, texMax);
        if (!c) { stats.kept++; return plain(src, o); }
        stats.capped++;
        return await root.createImageBitmap(src, Object.assign({}, o, { resizeWidth: c.w, resizeHeight: c.h, resizeQuality: 'high' }));
      } catch (e) { stats.failed++; return plain(src, o); }
    };
    return true;
  }
  const frame = () => new Promise(r => (root.requestAnimationFrame ? root.requestAnimationFrame(() => r()) : setTimeout(r, 16)));
  /** prepare every surface of a loaded (still hidden) host before it is drawn: one mesh a frame, its holder switched
   *  on only inside that same turn (nothing is drawn between), so the shaders it makes are the ones the first frame
   *  on stage asks for (the same lights, skin and morph set); the stage then shows it without the 0.5 s first frame */
  async function compileHost(hero, signal) {
    const b = performance.now(), list = (hero && hero.meshes || []).filter(m => m && m.subMeshes && m.material);
    // the host as the stage will draw it: holder on and its own lights on (they light only its meshes; Faceit.select
    // switches them on when it is shown), else every shader is made again in its first frame on stage
    const on = () => { const was = hero.holder.isEnabled(false); hero.holder.setEnabled(true); try { hero.lighting && hero.lighting.enable(true); } catch (e) { /* unlit check */ } return was; };
    const off = was => { try { hero.lighting && hero.lighting.enable(false); } catch (e) { /* see on() */ } hero.holder.setEnabled(was); };
    // pass 1 makes each shader (the GPU compiles them in parallel where it can); later passes only ask whether they
    // are done, a frame apart, so no frame waits on the GPU. Nothing is drawn while the host is switched on: it is
    // switched off again in the same turn.
    // every picture of its materials (the 2K maps, the reflection room) is in first: a shader made before one of them
    // is ready leaves that feature out, and the first frame on stage would make it again
    const pics = [];
    for (const m of list) { try { for (const t of m.material.getActiveTextures()) if (t && !pics.includes(t)) pics.push(t); } catch (e) { /* none */ } }
    for (let w = performance.now(); pics.some(t => !t.isReady()) && performance.now() - w < 6000;) { if (signal && signal.aborted) return false; await frame(); }
    let left = list, pass = 0;
    while (left.length && performance.now() - b < 15000) {
      const next = [];
      for (let i = 0; i < left.length;) {
        if (signal && signal.aborted) return false;
        const t0 = performance.now(), was = on();
        try { while (i < left.length && performance.now() - t0 < 10) { let ok = true; try { ok = left[i].isReady(true); } catch (e) { ok = true; } if (!ok) next.push(left[i]); i++; } }
        finally { off(was); }
        await frame();
      }
      left = next; pass++;
    }
    // one unseen draw into a 64 px target: the GPU finishes its programs and takes its pictures now, in the background,
    // not in the first frame on stage (that frame waited ~2 s on the GPU in the harness)
    if (!(signal && signal.aborted) && q.get('hostprime') !== '0') {
      let rtt = null;
      try {
        const B = root.BABYLON, scene = hero.root.getScene();
        rtt = new B.RenderTargetTexture('rv-host-prime', 64, scene, false, true);
        rtt.renderList = list; rtt.activeCamera = scene.activeCamera; rtt.clearColor = new B.Color4(0, 0, 0, 0);
        const was = on();
        try { rtt.render(false); } finally { off(was); }
        stats.primed = true;
      } catch (e) { stats.primed = false; }
      await frame(); await frame();
      try { rtt && rtt.dispose(); } catch (e) { /* gone with the scene */ }
    }
    stats.ms = Math.round(performance.now() - b); stats.meshes = list.length; stats.passes = pass; stats.notReady = left.length;
    return true;
  }
  // ---------------------------------------------------------------- the sign
  let el = null, showing = false, shownAt = 0;
  const DELAY_MS = 700;      // a quick change (a parked host, ~0.3-0.6 s) never flashes the sign
  function make() {
    const d = document.createElement('div');
    d.id = 'rv-host-loading';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<svg viewBox="0 0 42 42"><g stroke="#f4ded2" stroke-width="1.7" fill="none" class="o">' +
      [0, 60, -60].map(a => '<ellipse cx="21" cy="21" rx="19" ry="7.4" transform="rotate(' + a + ' 21 21)"/>').join('') +
      '</g><g fill="#ff3f5d"><circle cx="21" cy="21" r="5"/><circle class="e" cx="31" cy="5" r="2.7"/><circle class="e" cx="3" cy="23" r="2.7"/><circle class="e" cx="32" cy="36" r="2.7"/></g></svg><b>LOADING</b>';
    const s = document.createElement('style');
    s.textContent = '#rv-host-loading{position:fixed;left:50%;top:calc((100vh - min(177.7777778vw,100vh))/2 + .158*min(177.7777778vw,100vh));z-index:60;display:flex;align-items:center;gap:1.4vmin;' +
      'padding:1.1vmin 2vmin 1.1vmin 1.2vmin;border-radius:99px;background:rgba(18,9,8,.72);border:1px solid rgba(244,222,210,.38);' +
      'box-shadow:0 0 2.4vmin rgba(255,63,93,.35),inset 0 0 1.2vmin rgba(255,255,255,.08);opacity:0;transform:translate(-50%,-1vmin) scale(.92);' +
      'transition:opacity .28s ease,transform .28s ease;pointer-events:none;font:600 1.7vmin/1 "Chakra Petch","Oxanium",system-ui,sans-serif;' +
      'letter-spacing:.32em;color:#f4ded2}' +
      '#rv-host-loading.on{opacity:1;transform:translate(-50%,0)}#rv-host-loading svg{width:4.6vmin;height:4.6vmin;animation:rvhl 1.6s linear infinite;' +
      'filter:drop-shadow(0 0 .8vmin rgba(255,63,93,.8))}#rv-host-loading .e{animation:rvhlp 1.1s ease-in-out infinite alternate}' +
      '#rv-host-loading b{font-weight:600;background:linear-gradient(90deg,#c9c3c0,#fff,#c9c3c0);-webkit-background-clip:text;background-clip:text;color:transparent}' +
      '@keyframes rvhl{to{transform:rotate(360deg)}}@keyframes rvhlp{to{opacity:.35}}';
    document.head.appendChild(s);
    document.body.appendChild(d);
    return d;
  }
  /** v = loadingView(...) or null; t = performance.now() */
  function sign(v, t) {
    const want = !!v && t - v.since >= DELAY_MS;
    if (want === showing) return;
    if (want && !el) { try { el = make(); } catch (e) { return; } }
    showing = want; shownAt = want ? t : shownAt;
    if (el) el.classList.toggle('on', want);
  }
  root.RVHostLoad = { installTextures, compileHost, sign, loadingView, imageSize, capDims, get showing() { return showing; }, stats, texMax };
})(typeof globalThis !== 'undefined' ? globalThis : self);
