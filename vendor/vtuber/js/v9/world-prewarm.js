// WORLD PREWARM (Dec 11, branch show-ui): the 3D worlds are built BEFORE he goes live, so switching to one on air is instant.
// Measured on dec9-int: the first switch into helix3d (cold) = 21 long tasks, p95 133 ms for seconds (its scripts, models,
// shaders and post chain being made on the page's one thread, under the live Mask). The world host (js/v9/world3d-host.js)
// already warms a world fully before it says 'ready', and keeps a world that was made but never drawn (it only lets go of a
// world 1.5 s after it was last DRAWN). So: ask the host to make them, one at a time, while he gets ready; the frame that
// first shows one pays nothing.
//   The VTuber window sends { t: 'show-prewarm', worlds: ['helix3d', ...] } (the SHOW tab, when it sees the avatar page answer).
//   Here: one world at a time, each started from an idle callback (requestIdleCallback; setTimeout where there is none),
//   polled every 250 ms until 'ready' / 'fail', then the next. A world already ready, already on screen, or unknown is skipped.
//   Each world is warmed once per page load (a second message does not do it again).
// Pure part (Node tests it): plan(). Page part: create(host, size).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTWorldPrewarm = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const MAX = 1;
  /** which of `want` to warm: known 3D worlds only, no repeats, not the one on screen, not done / failed before; at most MAX */
  function plan(want, o) {
    const x = o || {}, known = x.known || [], seen = new Set(), out = [];
    for (const id of Array.isArray(want) ? want : []) {
      if (typeof id !== 'string' || seen.has(id)) continue; seen.add(id);
      if (!known.includes(id) || id === x.current || (x.done && x.done.includes(id)) || (x.failed && x.failed.includes(id))) continue;
      out.push(id); if (out.length >= MAX) break;
    }
    return out;
  }
  /** host = VTWorld3D.host; size() -> [w, h] of the Mask's canvas; current() -> the world on screen */
  function create(host, size, current, o) {
    const G = typeof window !== 'undefined' ? window : globalThis;
    const idle = (f) => (typeof G.requestIdleCallback === 'function' ? G.requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 50));
    const S = { queue: [], busy: '', done: [], failed: [], ms: {}, startAt: 0, asked: 0 };
    const known = () => { const W = G.VTWorld3D; return W && Array.isArray(W.IDS) ? W.IDS : []; };
    function next() {
      if (S.busy || !S.queue.length) return;
      const id = S.queue.shift();
      if (id === (current && current())) { next(); return; }
      S.busy = id; S.startAt = performance.now();
      idle(() => poll(id));
    }
    function poll(id) {
      // An idle callback may have been posted in private and run on air.
      // Leave the world eligible for a later private request.
      if (o && o.allowed && !o.allowed()) { S.busy = ''; S.queue.length = 0; return; }
      let st = 'fail'; const [w, h] = size ? size() : [1080, 1920];
      try { st = host.state(id, w, h); } catch (e) { st = 'fail'; }
      if (st === 'wait') { setTimeout(() => idle(() => poll(id)), 250); return; }
      S.ms[id] = Math.round(performance.now() - S.startAt);
      (st === 'ready' ? S.done : S.failed).push(id); S.busy = '';
      if (o && o.onDone) { try { o.onDone(id, st); } catch (e) { /* the caller's */ } }
      next();
    }
    function ask(worlds) {
      S.asked++;
      const add = plan(worlds, { known: known(), current: current && current(), done: S.done.concat(S.queue, S.busy ? [S.busy] : []), failed: S.failed });
      S.queue.push(...add); next(); return add;
    }
    return { ask, status: () => ({ busy: S.busy, queue: S.queue.slice(), done: S.done.slice(), failed: S.failed.slice(), ms: Object.assign({}, S.ms) }) };
  }
  return { plan, create, MAX };
});
