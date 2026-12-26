// V9 COLOURS on the avatar page (the OBS browser source): the picked colour THEME and the BEAT STROBE.
// The rules and the numbers are js/v9/theme.js (pure, tested); this file is the little that touches the page.
//   VTThemePage.msg(m, now)                     the deck's { t: 'v9-theme', theme, strobe, intensity } (kept by the relay: a
//                                               source that loads again gets it back; when that replay comes before this
//                                               page's files are in, js/avatar-boot.js keeps it and frame() takes it from there)
//   VTThemePage.paint(mask, base, music, over)  js/mask-page.js asks for the Mask's colour here instead of setting it itself:
//                                               base = his own colour ('' = Auto) or a voted one (over). Crimson = exactly that.
//   VTThemePage.frame(mask, now)                once a drawn frame: steps the 300 ms crossfade (nothing else; no work when still)
//   VTThemePage.audio(f, now, src, who)         the music numbers: a kick = one strobe flash (never more than 3 a second);
//                                               who = 'hero' when a hero face is on instead of the Mask (the strobe is a page
//                                               layer: it lights any face)
//   VTThemePage.locked()                        a theme other than Crimson is picked: shuffle to the beat leaves the colour alone
//   VTThemePage.status()                        { theme, strobe, intensity, flashes } for the VTuber window
// OFF = NOTHING: until a strobe flash is due this file makes no element, and it never runs a timer or a frame loop of its
// own: the flash is two layers over the face's picture whose fade the browser's compositor plays (element.animate).
// Each layer is its own fixed element right after the Mask's canvas, in the PAGE's stacking context (no wrapper box: a
// fixed/z-index/contained box is a stacking context of its own and a blend inside it never touches the picture), so
// its blend really mixes with the picture under it.
//   * the WASH: the theme's colour over the picture in the `overlay` blend: what is lit takes the colour and lifts,
//     black stays black. Reads as coloured light, not as a flicker.
//   * the HIT (from about a third up): a lamp above the frame (left, right, centre in turn), its beams fanning down, a
//     thin streak of flare, and the whole frame lit a little; `screen` blend, a hard on, a fast fall.
// THE LIGHT CEILING (js/v9/theme.js flashLook): every number here is held so that no flash is ever a white or pale frame,
// counted as plain paint over black (a hero's page may be see-through: no blend helps there).
// The strobe only follows real music (what the PC plays or what OBS hears), never his voice, and never shows over his
// camera.
// (SHOW FIX 2, Dec 4: the PC's "reduce motion" setting (Windows: Animation effects off) no longer drops the hit. It was this
// PC's setting, not a viewer's, and with it the strobe said ON, counted its flashes and showed nothing: the wash alone is an
// `overlay` tint, invisible on a dark Mask in the theme's own colour. The stream's safety is the cap (3 a second), the page's
// flash ledger and the light ceiling: all unchanged. G.calm is still read, for status(): the deck may say it.)
'use strict';
(function (root) {
  const T = root.VTTheme, doc = root.document;
  if (!T || !doc) return;
  const KILL = new URLSearchParams(root.location.search).get('theme') === '0';      // avatar.html?theme=0: none of it (Crimson, no strobe)
  const run = T.createRunner(), strobe = T.createStrobe({ maxPerSec: T.STROBE_MAX });
  const G = { built: false, wash: null, hit: null, lamp: null, beams: null, streak: null, blind: null, anims: [], flashes: 0, beats: 0, last: null, mask: null, got: false, calm: false };
  try { const mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null; if (mq) { G.calm = !!mq.matches; if (mq.addEventListener) mq.addEventListener('change', (e) => { G.calm = !!e.matches; }); } } catch (e) { G.calm = false; }
  // The host colour desk samples original artwork. Keep its sign out of
  // the legacy lighting crossfade, including a replayed lighting command.
  const sign = () => (!root.RVColours && root.VTSignLayer?.setAccent ? root.VTSignLayer : null);
  const targets = (mask) => ({ mask: mask || null, sign: sign() });
  // V9 FIX, Dec 4 (final review I-1): the page's one flash ledger (js/v9/flash-ledger.js) counts the strobe with every other
  // full-frame flash on the page: the strobe is a routine flash (it never takes the place kept for a big event, and yields to
  // any flash just before it). Not loaded (an older page, a check of this file alone): the strobe's own cap, as before.
  const ledger = () => { try { const F = root.VTFlashLedger; return F && typeof F.page === 'function' ? F.page() : null; } catch (e) { return null; } };

  function msg(m, now) {
    if (KILL) return null;
    G.got = true;
    const st = run.set(m, now);
    G.fadeEnd = true;                                       // the fade's end is owed a paint, even if no frame is drawn inside its 300 ms (the avatar off, a throttled page)
    strobe.setTheme(st.theme);
    if (G.mask) run.paint(targets(G.mask), now);
    return st;
  }
  function paint(mask, base, music, over) {
    G.mask = mask || null;
    return run.paint(targets(mask), root.performance.now(), { base: base || '', music: music !== false, over: !!over });
  }
  function frame(mask, now) {
    G.mask = mask || G.mask;
    if (!G.got) {                                           // nothing came the normal way (yet): a theme the relay replayed before this page's
      const B = root.VTBoot, kept = B && typeof B.latest === 'function' ? B.latest('v9-theme') : null;      // files were in (an OBS source loaded again)
      if (!kept || KILL) return;                            // no theme was ever picked: nothing to step
      msg(kept, now);
    }
    if (run.fading(now) || G.fadeEnd || run.moving(now)) { run.paint(targets(G.mask), now); G.fadeEnd = run.fading(now); }      // (DEC 9: ... and while a beat colour mode moves the colour or the light)      // (one more paint after the fade: its exact end)
  }

  // ---------------------------------------------------------------- the strobe's two layers
  const css = (el, s) => { el.style.cssText = s; return el; };
  const FILL = 'position:absolute;inset:0;pointer-events:none;';
  // the two layers: fixed, z-index 2, right after the Mask's canvas (also z 2): over the picture (the Mask's, or a hero's
  // on #stage), under the Mask's bars, the sign and the names (z 3) and his camera (z 4). Children of the page itself.
  const LAYER = 'position:fixed;inset:0;z-index:2;pointer-events:none;display:none;overflow:hidden;opacity:0;will-change:opacity;';
  function build() {
    const c = doc.getElementById('maskc');
    if (!c || !c.parentNode) return false;
    G.wash = css(doc.createElement('div'), LAYER + 'mix-blend-mode:overlay;');
    G.hit = css(doc.createElement('div'), LAYER + 'mix-blend-mode:screen;');
    G.wash.id = 'vtstrobe-wash'; G.hit.id = 'vtstrobe-hit';
    for (const el of [G.wash, G.hit]) { el.className = 'vtstrobe'; el.setAttribute('aria-hidden', 'true'); }
    G.blind = css(doc.createElement('div'), FILL);
    G.lamp = css(doc.createElement('div'), FILL);
    G.beams = css(doc.createElement('div'), 'position:absolute;left:-50%;right:-50%;top:-60%;bottom:-20%;pointer-events:none;will-change:transform;');
    G.streak = css(doc.createElement('div'), 'position:absolute;left:-10%;right:-10%;top:5.2%;height:1.1%;pointer-events:none;filter:blur(0.35vh);');
    G.hit.appendChild(G.blind); G.hit.appendChild(G.beams); G.hit.appendChild(G.lamp); G.hit.appendChild(G.streak);
    c.parentNode.insertBefore(G.hit, c.nextSibling); c.parentNode.insertBefore(G.wash, c.nextSibling);      // wash, then hit, after the canvas
    G.built = true;
    return true;
  }
  const show = (on) => { if (G.wash) G.wash.style.display = on ? 'block' : 'none'; if (G.hit) G.hit.style.display = on ? 'block' : 'none'; };
  function stopAll() { for (const a of G.anims) { try { a.cancel(); } catch (e) { /* gone */ } } G.anims.length = 0; }
  /** one flash: fl = what the strobe's step gave ({ hex, alpha, wash, hit, beams, ms, n }); its look and light ceiling = T.flashLook */
  function flash(fl, over) {
    if (!G.built && !build()) return false;
    if (typeof G.wash.animate !== 'function') return false;
    stopAll();
    const lk = T.flashLook(fl, { over });                   // (SHOW FIX 2: the same flash whatever this PC's "reduce motion" setting says)
    // the wash: the colour over the whole picture, a little stronger round the face; it rises fast and hangs on a breath longer than the hit
    G.wash.style.background = lk.css.wash;
    const wPeak = lk.wash.peak;
    if (wPeak > 0.004) G.anims.push(G.wash.animate([{ opacity: 0 }, { opacity: wPeak, offset: 0.12 }, { opacity: wPeak * 0.5, offset: 0.5 }, { opacity: 0 }], { duration: Math.min(T.STROBE_GAP_MS - 14, lk.ms + 40), easing: 'linear' }));
    const peak = lk.hit.peak;
    if (peak > 0.004) {
      G.lamp.style.background = lk.css.lamp;                // a white-hot core above the frame, the colour falling off down the picture
      G.beams.style.background = lk.css.beams;              // a fan of shafts from the lamp, soft at their ends; they swing a few degrees as they fall off
      G.beams.style.webkitMaskImage = lk.css.beamsMask; G.beams.style.maskImage = lk.css.beamsMask;
      G.beams.style.transformOrigin = lk.beams.origin; G.beams.style.opacity = String(Math.round(lk.beams.opacity * 1000) / 1000);
      G.streak.style.background = lk.css.streak;            // a thin streak of lens flare through the lamp
      G.streak.style.opacity = String(Math.round(lk.streak.opacity * 1000) / 1000);
      G.blind.style.background = lk.css.blind;              // the whole frame lit a little (never past the ceiling)
      G.blind.style.opacity = String(Math.round(lk.blind.opacity * 1000) / 1000);
      // a strobe: on at once, most of it gone in a fifth of its time, an afterglow for the rest
      G.anims.push(G.hit.animate([{ opacity: peak }, { opacity: peak * 0.92, offset: 0.10 }, { opacity: peak * 0.30, offset: 0.34 }, { opacity: 0 }], { duration: lk.ms, easing: 'linear' }));
      const dir = fl.n % 2 ? -1 : 1;
      G.anims.push(G.beams.animate([{ transform: 'rotate(' + (-2.2 * dir) + 'deg)' }, { transform: 'rotate(' + (3.4 * dir) + 'deg)' }], { duration: lk.ms, easing: 'cubic-bezier(.1,.7,.3,1)' }));
    }
    if (!G.anims.length) return false;
    show(true);
    const mine = G.anims.slice();
    Promise.all(mine.map((a) => a.finished)).then(() => { if (G.anims.length === mine.length && G.anims[0] === mine[0]) { G.anims.length = 0; show(false); } }, () => { /* a newer flash took over */ });
    G.flashes++; G.last = { hex: lk.hex, alpha: Math.round(fl.alpha * 1000) / 1000, hit: Math.round(peak * 1000) / 1000, wash: Math.round(wPeak * 1000) / 1000, blind: Math.round(lk.blind.opacity * 1000) / 1000, light: Math.round(lk.light.mean * 1000) / 1000, full: Math.round(lk.light.full * 1000) / 1000, n: fl.n, over: lk.over };
    return true;
  }
  /** the Mask's picture is really showing (not hidden, not faded out for camera mode) */
  function showing() { const c = doc.getElementById('maskc'); if (!c || c.style.display === 'none') return false; const o = c.style.opacity; return o === '' || Number(o) > 0.5; }
  function audio(f, now, src, who) {
    if (KILL || !G.got || !f) return;
    const st = run.status();
    if (!f.kick) return;
    if (src !== 'pc' && src !== 'obs') return;              // real music only: never his voice
    const hero = who === 'hero';                            // a hero face: no Mask canvas to check (the strobe lights the page)
    if (doc.hidden || (!hero && !showing())) return;
    // DEC 9, item 5: the beat colour modes (COLOUR BEAT, GRADIENT SHIFT) take the same beat; the Mask's own colour and light
    // move (js/v9/theme.js), nothing is laid over the picture, so nothing here can light his camera
    if (!hero && (st.cbeat || st.gshift) && run.beat(now)) G.beats++;
    if (!st.strobe || st.intensity <= 0) return;
    const L = ledger();
    if (L && !L.allows('strobe')) return;                  // V9 FIX (I-1): another flash is on this second: the strobe yields (its own cap not spent)
    const fl = strobe.step(true, now, st.intensity, Math.min(1, Math.max(0.2, Number(f.kick) || 0)));      // THE CAP: 3 a second, whatever comes
    if (fl && (!L || L.ask('strobe'))) { try { flash(fl, hero ? 'page' : 'mask'); } catch (e) { /* one flash lost */ } }
  }

  root.VTThemePage = {
    msg, paint, frame, audio, locked: () => run.locked(),
    status: () => (KILL ? null : { ...run.status(), flashes: G.flashes, ...(G.beats ? { beats: G.beats } : null) }),
    debug: { G, run, strobe },                              // read-only state for the checks (every flash goes through audio(): the cap)
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
