// SMOOTH HANDS, the one-click switch on the one-click page (vtuber.html) and, with it, on the control deck.
// The setting itself lives in the tracker (tracking/tracker.js, "smoothHands": off by default, kept in the tracker's own
// saved settings); this file only draws the switch and flips it through the tracker's own hook, the way vtuber.js
// drives every other tracker choice. It sits right under "Mirror" and follows that switch wherever the page puts it
// (the classic Settings list, or the deck's SETTINGS > Tracking), so the deck shows it without a change to the deck.
// Classic script, loaded last by vtuber.html. Touches nothing but its own two nodes.
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const frame = document.getElementById('trk'), mirror = document.getElementById('mirror');
  if (!frame || !mirror || document.getElementById('smoothHands')) return;
  const T = () => { try { const w = frame.contentWindow; return w && w.__tracker ? w.__tracker : null; } catch (e) { return null; } };

  const btn = document.createElement('button');
  btn.className = 'plain switch'; btn.id = 'smoothHands'; btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  const label = document.createElement('span'); label.textContent = 'Smooth hands';
  btn.appendChild(label); btn.appendChild(document.createElement('i'));
  const hint = document.createElement('p');
  hint.className = 'hint'; hint.id = 'smoothHandsHint';
  const OFF_TEXT = 'The hand-tracking upgrade: steadier hands, up to 60 checks a second, fewer drop-outs. Off = the hands exactly as before.';
  hint.textContent = OFF_TEXT;

  let on = false;
  function show(state) {
    const s = state && state.settings ? state.settings.smoothHands === 'on' : on;
    on = s;
    btn.classList.toggle('sel', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const n = state && state.stats ? state.stats.smoothHands : null;
    if (!on) hint.textContent = OFF_TEXT;
    else if (n) hint.textContent = 'On: ' + Math.round(n.handFps) + ' hand checks a second' + (n.live ? ' in a lane of their own' : n.wanted ? ' (the fast lane is starting)' : ' (the fast lane runs while a hand effect is on)') + ', face ' + Math.round(state.stats.faceFps) + ' a second. Turn it off and the hands are exactly as before.';
    else hint.textContent = 'On. Turn it off and the hands are exactly as before.';
  }
  function place() {
    if (!mirror.parentNode) return;
    if (mirror.nextSibling !== btn) mirror.parentNode.insertBefore(btn, mirror.nextSibling);
    if (btn.nextSibling !== hint) btn.parentNode.insertBefore(hint, btn.nextSibling);
  }
  function tick() {
    place();
    const t = T();
    if (!t) return;
    let state = null;
    try { state = t.state(); } catch (e) { return; }
    show(state);
  }
  btn.addEventListener('click', () => {
    const t = T();
    if (!t) { hint.textContent = 'The tracker is starting. Try again in a second.'; return; }
    try { t.set({ smoothHands: on ? 'off' : 'on' }); } catch (e) { return; }
    on = !on;
    show(null);
  });
  place();
  tick();
  setInterval(tick, 500);
})();
