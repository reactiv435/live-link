// SHARP VTUBERS (Dec 24): how many dots a VTuber is drawn with.
// Windows gives a page points, not dots. On a screen at 250% the Picture window is 400 x 711 points but 1000 x 1778 dots.
// The Mask has always counted the dots (size() in js/mask-page.js: 720 x 1280). The VTubers counted the points, so they
// were drawn 400 x 711 and blown up over the whole stream. Now both follow the Mask's rule.
//   - Never fewer dots than before. OBS opens this page at 1080 x 1920 on other computers: that stays 1080 x 1920.
//   - It is set when the page opens and when the window itself changes size, never because a computer is slow.
// Switch it off: RVHostSize.on = false (before the page's own scripts, or followed by a change of the window's size).
(function (root) {
  'use strict';
  const SHORT = 720, LONG = 1280, even = v => Math.max(2, Math.round(v / 2) * 2);
  /** a window of w x h points on a screen with `ratio` dots for each point -> the size to draw at. null = the window has no size */
  function dots(w, h, ratio) {
    if (!(w > 0 && h > 0)) return null;
    const plain = { width: Math.max(1, Math.floor(w)), height: Math.max(1, Math.floor(h)) };
    if (!(ratio > 1 && ratio < 16)) return plain;
    const W = Math.round(w * ratio), H = Math.round(h * ratio), k = Math.min(1, SHORT / Math.min(W, H), LONG / Math.max(W, H));
    const sharp = { width: even(W * k), height: even(H * k) };
    return sharp.width > plain.width && sharp.height > plain.height ? sharp : plain;
  }
  /** gives the VTubers' canvas its size: in place of engine.resize() */
  function fit(engine) {
    const c = engine.getRenderingCanvas(), w = c.clientWidth || 0, h = c.clientHeight || 0;
    if (!api.on) { engine.setHardwareScalingLevel(1); return; }
    const d = dots(w, h, root.devicePixelRatio);
    if (!d) return;                                        // a window without a size keeps its last picture
    // the level is kept too, so a resize() from inside the 3D library lands on the same size
    engine.setHardwareScalingLevel(Math.min(w / d.width, h / d.height) * (1 - 1e-9));
    engine.setSize(d.width, d.height);
  }
  const api = root.RVHostSize = { on: true, dots, fit };
})(typeof window === 'undefined' ? globalThis : window);
