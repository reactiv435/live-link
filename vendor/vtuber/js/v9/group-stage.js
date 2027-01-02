// GROUP CAMERA, THE BOSS BATTLE (Jan 1, 2027). With one host the battle happens on and round the tracked face. In Group camera
// nobody is followed, so it gets a fixed place: under the faces, above the words TikTok puts at the bottom. What the chat attacks
// there is the show's own gear and atom, never a person.
//   RVGroupStage.spot(w, h, panel)   where, in page pixels: { x, y, unit } (unit = half a head's width, as mask/mask-cam.js counts)
//                                    over = the line the battle's bars and big words stand on, above the people: just over the frame, or near the top
//                                    when the camera fills the page (still under TikTok's row and the hype bar)
//                                    panel = the picture's frame (RVCameraView.status().panel) or null when the camera fills the page
//   RVGroupStage.place(w, h)         the same, for the picture that is on the page now (given to the mask as mask.nobody(place))
//   RVGroupStage.fight(on)           every drawn frame: the gear and atom come in with a battle and leave with it
(function (root) {
  'use strict';
  const LOW = 1430 / 1920, TOP = 480 / 1920, CX = 495 / 1080;      // (js/v9/boss-cam.js SAFE: what TikTok leaves free)
  function spot(w, h, panel) {
    const low = LOW * h, most = .1 * w;
    if (panel && panel.H > 0) {
      const top = (panel.y + panel.h) * h / panel.H + .035 * h, unit = Math.min(most, (low - top) / 3.1), over = panel.y * h / panel.H - .02 * h;
      return unit > .05 * w ? { x: CX * w, y: low - 1.55 * unit, unit, over } : { x: CX * w, y: low - 1.55 * most, unit: most, over };
    }
    return { x: CX * w, y: low - 1.55 * most, unit: most, over: TOP * h };
  }
  const place = (w, h) => spot(w, h, root.RVCameraView?.status?.().panel || null);
  let el = null, shown = false, key = '';
  function fight(on) {
    const doc = root.document; if (!doc?.body) return;
    if (!on) { if (shown) { shown = false; el.style.opacity = '0'; el.style.transform = 'translate(-50%,-50%) scale(.7)'; } return; }
    if (!el) {
      if (!root.RVEmblem) return;
      el = doc.createElement('div'); el.id = 'rvGroupCore'; el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;z-index:3;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(.7);transition:opacity .35s ease,transform .45s cubic-bezier(.2,.9,.3,1.2);filter:drop-shadow(0 1.2vmin 1.6vmin #000b)';
      el.innerHTML = root.RVEmblem.html('100%'); doc.body.appendChild(el); void el.offsetWidth;
    }
    const s = place(root.innerWidth, root.innerHeight), k = [s.x, s.y, s.unit].map(Math.round).join();
    if (k !== key) { key = k; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.style.width = el.style.height = 2.5 * s.unit + 'px'; }
    if (!shown) { shown = true; el.style.opacity = '1'; el.style.transform = 'translate(-50%,-50%) scale(1)'; }
  }
  root.RVGroupStage = { spot, place, fight, shown: () => shown };
})(typeof window !== 'undefined' ? window : globalThis);
