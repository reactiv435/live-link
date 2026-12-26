// DEC 9 CAMERA HANDS, THE LENS ON THE PAGE THAT HAS HIS PICTURE (phone-cam.html: the phone camera drawn to a canvas for
// OBS). The avatar page (see-through, over the camera in OBS) knows where the black hole is but cannot read the camera;
// this page has the camera but no hands. So the avatar page sends the hole's place (BroadcastChannel 'vt-handar-lens':
// same origin, this PC only, no port, nothing kept) and this file bends the picture here, under the avatar page's hole:
// real gravitational lensing of his real video. It draws ONLY the bent picture (the disc, the disk, the ring and the
// light are the avatar page's, on top). No message for 0.3 s, or "off" = nothing is drawn.
//   <script src="./js/v9/hand-ar-gl.js"></script><script src="./js/v9/hand-ar-lens.js"></script>   after the page's own script
//   It finds <canvas id="c"> (or VTHandARLens.start({ source: canvasOrVideo })) and lays its own canvas over it.
(function (root) {
  'use strict';
  const NONE = { on: false, tips: [] }, FIRE = { flames: [], balls: [], bursts: [] };
  function start(opts) {
    const o = opts || {}, doc = root.document, src = o.source || (doc && doc.getElementById('c'));
    if (!doc || !src || !root.VTHandARGL || !root.BroadcastChannel) return null;
    const st = { gl: null, tried: false, msg: null, rx: 0, shown: false, frames: 0, ms: 0, err: null };
    const cv = doc.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none'; cv.width = 1080; cv.height = 1920;
    (src.parentNode || doc.body).insertBefore(cv, src.nextSibling);
    const chan = new root.BroadcastChannel('vt-handar-lens');
    chan.onmessage = (ev) => { const m = ev.data; if (!m || m.v !== 1) return; st.msg = m.off ? null : m; st.rx = root.performance.now(); };
    function frame() {
      root.requestAnimationFrame(frame);
      const now = root.performance.now(), m = st.msg && now - st.rx < 300 ? st.msg : null;
      if (!m || !m.hole || !(src.width > 0 || src.videoWidth > 0)) { if (st.shown) { cv.style.visibility = 'hidden'; st.shown = false; } return; }
      if (!st.gl && !st.tried) { st.tried = true; try { st.gl = root.VTHandARGL.create({ canvas: cv, width: 1080, height: 1920 }); } catch (e) { st.err = String(e && e.message || e); } }
      if (!st.gl) return;
      // the avatar page's picture and this one cover the same frame in OBS: its places (in picture heights) are this page's
      const h = m.hole, state = { t: now / 1000, events: [], music: { beat: 0, strobe: 0, drop: 0, level: 0, bass: 0, mid: 0, high: 0, bar: 0 }, hole: { on: !!h.on, k: h.k || 0, x: h.x, y: h.y, r: h.r, charge: 0, spin: 0, flare: 0, blast: h.blast || null }, album: { on: false }, viz: { on: false }, fire: FIRE, trails: NONE, lights: [] };
      let drew = false;
      try { drew = st.gl.draw(state, { lensOnly: true, picture: src, dt: 1 / 60 }); } catch (e) { st.err = String(e && e.message || e); }
      if (drew !== st.shown) { cv.style.visibility = drew ? 'visible' : 'hidden'; st.shown = drew; }
      st.frames++; st.ms += (root.performance.now() - now - st.ms) * 0.1;
    }
    root.requestAnimationFrame(frame);
    return { canvas: cv, stats: () => ({ frames: st.frames, ms: st.ms, shown: st.shown, err: st.err, gl: st.gl ? st.gl.stats() : null }), stop: () => { try { chan.close(); } catch (e) { /* closed */ } cv.remove(); } };
  }
  root.VTHandARLens = { start, it: null };
  if (root.document && !(root.VTHandARLens_manual === true)) { const go = () => { root.VTHandARLens.it = start(); }; if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', go); else go(); }
})(typeof globalThis !== 'undefined' ? globalThis : self);
