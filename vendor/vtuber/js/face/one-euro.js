// DEC 9 FACE: the One-Euro filter (Casiez, Roussel, Vogel 2012). Pure UMD, no DOM, no clock of its own.
// A low-pass whose cutoff RISES with the speed of the signal: at rest it is a slow filter (steady, no shimmer), on a
// fast move it opens up (near-zero lag), so a 1-frame twitch is not smeared away.
//   const f = VTOneEuro.create({ minCutoff: 1.5, beta: 0.4, dCutoff: 1.0 });
//   const y = f.filter(x, tSeconds);      // tSeconds = the CAPTURE time of the sample (uneven arrival does not matter)
//   f.reset(); f.value(); f.set({ minCutoff, beta });
//   minCutoff (Hz)  the cutoff at rest: lower = steadier and laggier on slow moves
//   beta            how fast the cutoff opens with speed (per unit/second): higher = less lag on fast moves
//   dCutoff (Hz)    the cutoff of the speed estimate itself
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTOneEuro = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const TAU = 2 * Math.PI;
  const alpha = (cutoff, dt) => { const r = TAU * cutoff * dt; return r / (r + 1); };
  function create(o) {
    const p = { minCutoff: 1.5, beta: 0.4, dCutoff: 1.0, ...(o || {}) };
    let x0 = NaN, dx0 = 0, y = NaN, t0 = NaN;
    return {
      filter(x, t) {
        if (!(x === x)) return y;                                   // a NaN sample: hold
        if (!(y === y) || !(t0 === t0)) { x0 = x; y = x; dx0 = 0; t0 = t; return y; }
        let dt = t - t0;
        if (!(dt > 1e-5)) return y;                                 // the same (or an older) stamp: nothing new
        if (dt > 0.25) { x0 = x; y = x; dx0 = 0; t0 = t; return y; } // a gap (tracking lost): start again, no glide
        t0 = t;
        const dx = (x - x0) / dt; x0 = x;
        dx0 += alpha(p.dCutoff, dt) * (dx - dx0);
        const cut = p.minCutoff + p.beta * Math.abs(dx0);
        y += alpha(cut, dt) * (x - y);
        return y;
      },
      reset() { x0 = NaN; y = NaN; dx0 = 0; t0 = NaN; },
      value: () => y,
      speed: () => dx0,
      set(q) { Object.assign(p, q || {}); },
      params: () => ({ ...p }),
    };
  }
  return { create, alpha };
});
