// THE FIRST PICTURE IS THE LOOK HE CHOSE (Dec 31). The emblem (js/host28/stage-hold.js) opens once a Mask draws steadily. A Mask
// starts as plain Classic, in front of a stand-in room, and grows into the chosen look: that used to happen while the page stood
// still behind the emblem. With the programs ready early (js/host28/mask-ready.js) viewers saw it. Now a covered Mask is finished
// at once, unseen, and the emblem hears about its pictures only when the look is whole and the chosen room is in.
//   ask(mask, { style, covered, room, skip, hosts, now }) -> may this picture count for the emblem?
//        covered = nothing of the Mask can be seen; room = is a room still on its way in?; skip = another layer owns the picture;
//        hosts = looks whose loading the emblem itself waits for (stage-hold.js guard): only made whole here
//   away()     the Mask left the picture: the next time it is looked at again
//   waiting(now) it is drawing, and not whole yet (one that stopped drawing is not waited for: the emblem's own patience counts)
// ONE LOOK AFTER ANOTHER on the same Mask: a cable look (js/v9/mask-cables.js) waits until the one before it has gone, while
// styleStats() names the new one with the numbers of the old one, and styleSnap() makes the OLD one whole. So a look that may still
// be on is taken off first (Classic, snapped), then the chosen one is put on, and its numbers are read after its first picture.
// "Whole" is read from the picture after the snap, and a look that does not hold there (its own parts still come) is looked at again.
// A look that fails counts at once, and nothing is waited for longer than MOST: a plain picture is better than none.
(function (root) {
  'use strict';
  const MOST = 10000, STEP = 250;      // ms; a page that stood still says nothing about the look, so one picture counts as STEP at most
  const STUCK = 3000;
  const EMBERS = 1200;                 // a look with embers (Scarecrow) that is snapped in before it is half there plays them: it gets this long to be half there
  const CHANGE = 4000;                 // drawing time after which a change that was played in the open is over (one goes in 1.5 s, the next comes in 2)
  const ASIDE = 3;                     // whole, and still nothing to see in so many pictures: it steps aside for something else (the Visualizer), nobody waits for that
  const BRAIN = 1000, BRAINY = ['classic', 'core'];      // the brain of light (js/v9/mask-brain.js) comes up within 0.9 s of its first picture
  // Classic's and Core's new face (js/v9/mask-material.js): its pictures come from the disk. A face that is late stays the old one until the next cut, so the emblem waits for it (Jan 1)
  const fresh = (look) => !root.RVMaterial || !root.RVMaterial.settled || root.RVMaterial.settled(look);
  function create({ material = fresh, brain = () => (root.RVMaskParts && root.RVMaskParts.brain === false) || !root.VTMaskBrain ? null : root.VTMaskBrain.status() } = {}) {
    let mask = null, look = '', done = false, waits = false, at = 0, waited = 0, made = 0, lit = 0, snapped = false, last = 1, aside = 0;
    let of = null, worn = '', seen = '', since = 0, open = 0;      // the look that is on by itself on this Mask ('' = perhaps two of them), and since when it was picked in the open
    const snap = (m) => { m.styleSnap(); snapped = true; last = 1; };
    /** seen by everybody (or another layer has the picture): only remembered, for the next time behind the emblem */
    function outside(m, style, o) {
      if (of !== m) { of = m; worn = seen = style; } else if (o.skip || seen !== style) { seen = style; since = 0; worn = ''; } else if (!worn && (since += Math.min(STEP, Math.max(0, o.now - open))) > CHANGE) worn = style;
      open = o.now;
    }
    /** a new pick behind the emblem. true = another look may still be on: it is gone now, and the chosen one starts with the next picture */
    function change(m, style, o) {
      const other = of === m && worn !== style; of = m; worn = seen = style;
      if (!other || (o.hosts && o.hosts.includes(style)) || typeof m.setStyle !== 'function' || typeof m.styleSnap !== 'function') return false;      // (the private looks take over at the snap by themselves)
      ask1(() => { m.setStyle('classic'); m.styleSnap(); }); ask1(() => m.setStyle(style)); return true;
    }
    const ask1 = (f) => { try { return f(); } catch (e) { return null; } };
    function whole(m, o, step) {
      const q = ask1(() => m.styleStats()), dark = BRAINY.includes(look) ? ask1(brain) : null;
      let ok = true;
      if (!q || q.failed) ok = true;
      else if (look === 'classic') { if (q.shown > 0.002) { ask1(() => m.styleSnap()); ok = false; } }      // the look before it is still leaving
      else if (typeof q.ready !== 'boolean' || typeof m.styleSnap !== 'function') ok = true;                // an older Mask that does not say
      else if (!q.ready && o.hosts && o.hosts.includes(look)) return true;
      else if (q.style !== look || !q.ready) ok = snapped = false;
      else if (!snapped) {
        made += step; ok = false;
        if (q.ash === undefined || q.shown >= 0.5 || made > EMBERS) snap(m);      // whole in the next picture
      } else if (q.ash > 0.05) ok = false;
      else if (o.hosts && o.hosts.includes(look)) ok = true;
      else if (q.shown >= 0.99) { ok = q.shown >= last; last = q.shown; aside = 0; }      // (less than in the picture before: it is on its way out again)
      else { aside = q.shown < 0.5 ? aside + 1 : 0; ok = aside >= ASIDE; if (!ok) snap(m); }
      if (dark && !dark.failed) { if (dark.ready) lit += step; if (lit < BRAIN) ok = false; }
      if (BRAINY.includes(look) && q && !q.failed && ask1(() => material(look)) === false) ok = false;
      return ok && !(o.room && ask1(o.room));
    }
    function ask(m, o) {
      const t = o.now, style = o.style || 'classic';
      if (!o.covered || o.skip) { outside(m, style, o); if (!o.covered) { mask = m; look = style; done = true; } waits = false; return true; }
      if (mask !== m || look !== style) { mask = m; look = style; done = snapped = false; at = t; waited = made = lit = aside = 0; if (change(m, style, o)) { waits = true; return false; } }
      if (done) return true;
      const step = Math.min(STEP, Math.max(0, t - at)); at = t; waited += step;
      done = waited >= MOST || ask1(() => whole(m, o, step)) !== false;
      waits = !done; return done;
    }
    return { ask, away() { mask = null; done = waits = false; }, waiting: (t) => waits && t - at < STUCK };
  }
  root.RVWholeLook = Object.freeze({ create, MOST });
  if (typeof module === 'object' && module && module.exports) module.exports = root.RVWholeLook;
})(typeof window !== 'undefined' ? window : globalThis);
