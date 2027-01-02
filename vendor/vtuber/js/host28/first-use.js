// THE FIRST TIME (Dec 31). The first boost and the first review film of a show made the picture stand still for a third of a
// second, the second ones did not: the graphics card builds a small program for every new kind of 2D shape the first time it
// is drawn. Here those shapes are drawn once before the show, on a canvas nobody sees, a strip at a time, so that no single
// picture waits long. The film's screen and the first video clip of the page are made ready the same way (Jan 1). Only while nothing is on air. A show that starts sooner loses
// nothing: then the first time is the first time, as before. Off: RVFirstUse.on = false
(function (root) {
  'use strict';
  if (!root.document || !root.VTBoot) return;
  const GAP = 150, SLOW = 1000, CALM = 4000;
  const ask = (f) => { try { return f() || {}; } catch (e) { return {}; } }, now = () => root.performance.now();
  // name, who draws it: rehearse(g, step) -> true drawn, false not wanted or not loaded yet, null that was all of it
  const jobs = [['clip', () => root.RVBoostFilm], ['boost', () => root.RVReviewMoments], ['film', () => root.RVWatchParty], ['screen', () => ask(() => root.RVWatchParty.stage)]].map(([name, who]) => ({ name, who, step: 0, done: false }));
  let canvas = null, since = null, error = '';

  /** Off, or a face that has stood on the picture for a while with no show, no card and no other preparation under way */
  function quiet() {
    const P = ask(() => root.VTMaskPage.debug), h = ask(() => root.RVStageHold.status()), g = ask(() => root.RVMochiLive.status());
    const song = ask(() => root.VTBoot.latest('v8-show')).s;
    if (root.document.hidden || root.VTFaceTfRunning || (P.S && P.S.making) || (h.mode && h.mode !== 'clear')) return false;
    if (g.testLive === true || g.n > (g.test || 0) || (song && song.onAir === true)) return false;
    if (ask(() => root.RVWatchParty.stage.status()).on || ask(() => ({ up: root.RVReviewMoments.active() })).up) return false;
    if ([ask(() => root.VTShowPage.status()), ask(() => root.VTShowAny.status())].some((s) => s.running || (s.state && s.state !== 'off'))) return false;
    return true;                                       // (the Masks' programs take a minute or more and are made on other threads: this does not wait for them)
  }
  function beat() {
    let wait = SLOW;
    try {
      if (jobs.every((j) => j.done)) { if (canvas) canvas.width = canvas.height = 1; canvas = null; return; }
      if (!api.on || !quiet()) since = null;
      else {
        if (since === null) since = now();
        if (now() - since >= CALM) for (const j of jobs) {
          const who = j.who();
          if (j.done || !who || typeof who.rehearse !== 'function') continue;
          if (!canvas) { canvas = root.document.createElement('canvas'); canvas.width = 720; canvas.height = 1280; }
          const g = canvas.getContext('2d'); if (!g) { j.done = true; break; }
          let r; g.save();
          try { r = who.rehearse(g, j.step); } catch (e) { r = null; error = j.name + ': ' + String(e && e.message || e).slice(0, 100); } finally { g.restore(); }
          if (r === null) j.done = true;
          else if (r === true) j.step++;
          else continue;                                   // (not yet: the next one meanwhile)
          if (r && root.createImageBitmap) Promise.resolve(root.createImageBitmap(canvas, 0, 0, 1, 1)).then((b) => b.close && b.close(), () => {});      // the drawing goes to the card now, without a wait here
          wait = GAP; break;
        }
      }
    } catch (e) { error = String(e && e.message || e).slice(0, 100); }
    root.setTimeout(beat, wait);
  }
  const api = root.RVFirstUse = { on: true, status: () => ({ on: api.on, done: jobs.every((j) => j.done), steps: Object.fromEntries(jobs.map((j) => [j.name, j.done ? 'done' : j.step])), error }) };
  root.setTimeout(beat, SLOW);
})(typeof window !== 'undefined' ? window : globalThis);
