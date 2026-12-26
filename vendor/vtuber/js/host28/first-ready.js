// THE FIRST START ON A PC (Dec 25). The tracker's readers are prepared on the start screen, one after the other
// (tracking/lib/build-queue.js). This file tells it what is on (a song, a countdown, a Mask being made) and tells the host
// honestly what is going on: "Getting ready, first time only", then "Ready". It never blocks a key and never opens a camera.
(function (root) {
  'use strict';
  const KEY = 'rv-first-ready';
  /** what the start screen says, or null for nothing */
  function word(s) {
    if (s.song || s.countdown || s.failed || s.known) return null;
    if (s.face && s.body) return s.shown && s.readyFor < 5000 ? { text: 'Ready', done: true } : null;
    return s.since < 1500 ? null : { text: 'Getting ready, first time only', sub: 'The picture may pause. All keys work.', done: false };
  }
  if (typeof module === 'object' && module.exports) { module.exports = { word }; return; }
  const doc = root.document, ask = (f) => { try { return f(); } catch (e) { return undefined; } };
  const born = root.performance.now();
  let song = false, songAt = -1e9, known = ask(() => root.localStorage.getItem(KEY)) === '1', readyAt = 0, shown = false, chip = null;
  const songOn = () => song && root.performance.now() - songAt < 20000;
  const countdown = () => ask(() => root.RVOpening.state().up) === true;
  function mask() {                         // a saved Mask is being made: it has the graphics card first
    const v = root.__vt, s = v && v.settings, a = v && v.st && v.st.maskAck;
    if (!s || !s.mask) return false;
    return a ? a.error === 'loading' : root.performance.now() - born < 20000;
  }
  const facts = () => ({ song: songOn(), countdown: countdown(), mask: mask(), on: ask(() => root.__vt.live.on) === true });
  function paint() {
    const t = ask(() => root.document.getElementById('trk').contentWindow.__tracker.preparing()), stage = doc.querySelector('#rdLive .rd-stage');
    if (!t || !stage) return;
    const now = root.performance.now();
    if (t.face && t.body && !readyAt) { readyAt = now; ask(() => root.localStorage.setItem(KEY, '1')); }
    const w = word({ known: known, since: now - born, face: t.face, body: t.body, failed: t.failed, readyFor: readyAt ? now - readyAt : 0, shown, ...facts() });
    if (w && !chip) {
      const css = doc.createElement('style');
      css.textContent = '#rdFirst{position:absolute;left:8px;right:8px;top:6px;z-index:3;pointer-events:none;display:grid;gap:0;justify-items:center;text-align:center;padding:4px 6px;border-radius:9px;' +
        'background:linear-gradient(#1b1013f2,#0b0709f2);border:1px solid #c99a4a;box-shadow:0 6px 16px #000a,inset 0 1px #ffe2a033;color:#ffe7b8;white-space:nowrap;font:700 13.5px/1.25 RDHead,Oxanium,sans-serif}' +
        '#rdFirst[hidden]{display:none}#rdFirst[data-slim=yes]{font-size:12px}#rdFirst[data-slim=yes] small{display:none}#rdFirst small{font:500 11.5px/1.3 "Segoe UI",sans-serif;color:#e8dcd6}#rdFirst[data-done=yes]{border-color:#5fd08a;color:#c9ffdc}';
      doc.head.append(css);
      chip = doc.createElement('div'); chip.id = 'rdFirst'; chip.hidden = true; chip.setAttribute('role', 'status'); chip.append(doc.createElement('b'), doc.createElement('small')); stage.append(chip);
    }
    if (!chip) return;
    if (chip.parentNode !== stage) stage.append(chip);
    if (chip.hidden === !!w) chip.hidden = !w;
    if (!w) return;
    shown = true;
    const slim = stage.clientWidth < 255 ? 'yes' : 'no';
    if (chip.dataset.slim !== slim) chip.dataset.slim = slim;
    const [b, small] = chip.children;
    if (b.textContent !== w.text) { b.textContent = w.text; small.textContent = w.sub || ''; small.hidden = !w.sub; chip.dataset.done = w.done ? 'yes' : 'no'; }
  }
  root.setInterval(paint, 500);
  root.RVFirstReady = Object.freeze({ word, facts,
    /** the newest show state (js/host28/review-board.js observe) */
    show(s) { song = !!(s && s.onAir === true); songAt = root.performance.now(); } });
})(typeof window !== 'undefined' ? window : globalThis);
