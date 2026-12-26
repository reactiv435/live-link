// DEC 9 CAMERA HANDS: THE "CAMERA HANDS" CARD in the VTuber window (and its five board switches). Five switches for the
// effects his real hands make on camera mode's layer (js/v9/hand-ar.js, hand-ar-cam.js): ALBUM (pinch the song's cover into a
// card), VISUALIZER (an open palm held up), BLACK HOLE (a held fist), TRAILS (fingertips), FIRE (an open hand pushed at the
// camera). All off until he switches one on.
//
// The window only SAYS what is on: `camHands: { album, viz, hole, trails, fire }` in its `avatar` message (js/vtuber.js asks
// VTCamHandsCard.fields(m); no switch on = no field = the message as before). The avatar page (js/mask-page.js camHandsApply)
// hangs the effects on camera mode's layer; the tracker (tracking/worker-hub.js) sends his hands while any switch is on.
// Kept in this window (localStorage 'vt-camhands'). The switches only act in camera mode (the card says so).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTCamHandsCard = api;
  if (root.document) api.boot(root);
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const KEYS = Object.freeze(['album', 'viz', 'hole', 'trails', 'fire']);
  const STORE = 'vt-camhands';
  const LABEL = Object.freeze({ album: 'Album card', viz: 'Visualizer', hole: 'Black hole', trails: 'Light trails', fire: 'Fire' });
  const HINT = Object.freeze({
    album: 'Pinch with both hands: the song\'s cover becomes a card you hold.',
    viz: 'An open palm held up calls the music\'s bars above it; a second hand stretches them wide.',
    hole: 'Hold a fist: a black hole charges above it and bends your picture.',
    trails: 'Your fingertips leave long-exposure light trails.',
    fire: 'An open hand pushed at the camera throws fire.',
  });
  const S = { on: { album: false, viz: false, hole: false, trails: false, fire: false } };

  /** whatever was saved or sent -> the five switches (anything but `true` is off) */
  function clean(v) { const o = {}; for (const k of KEYS) o[k] = !!v && typeof v === 'object' && v[k] === true; return o; }
  const anyOn = (v) => KEYS.some((k) => !!v && v[k] === true);
  /** js/vtuber.js avatarMessage (the Mask's part): `camHands` only while a switch is on and camera mode is on (no field = none of it) */
  function fields(m) { if (m && m.camMode === true && anyOn(S.on)) m.camHands = clean(S.on); }
  function load(store) { try { S.on = clean(JSON.parse((store || root.localStorage).getItem(STORE))); } catch (e) { S.on = clean(null); } return S.on; }
  function save(store) { try { (store || root.localStorage).setItem(STORE, JSON.stringify(S.on)); } catch (e) { /* a private window */ } }

  function boot(win) {
    const doc = win.document;
    const run = () => {
      const vt = win.__vt; if (!vt) return false;
      const card = doc.getElementById('camHandsCard'), note = doc.getElementById('chNote'); if (!card || !note) return false;
      if (card.dataset.ready === '1') return true; card.dataset.ready = '1';
      load();
      const btn = {};
      for (const k of KEYS) {
        const b = doc.getElementById('ch' + k.charAt(0).toUpperCase() + k.slice(1)); if (!b) continue;
        b.title = HINT[k];
        b.addEventListener('click', () => { S.on[k] = !S.on[k]; save(); try { vt.claim && vt.claim(); vt.sendAvatar && vt.sendAvatar(); } catch (e) { /* the next message carries it */ } paint(); b.blur(); });
        btn[k] = b;
      }
      function paint() {
        const cam = !!(vt.settings && vt.settings.mask && vt.settings.camMode);
        card.hidden = !(vt.settings && vt.settings.mask);
        note.textContent = cam ? 'Your hands draw these on your camera. Each switch is its own effect.' : 'Switch Camera mode on: these draw on your real camera picture.';
        for (const k of KEYS) { if (!btn[k]) continue; btn[k].classList.toggle('sel', !!S.on[k]); btn[k].disabled = !cam; btn[k].setAttribute('aria-pressed', S.on[k] ? 'true' : 'false'); }
      }
      paint(); win.setInterval(paint, 500);
      return true;
    };
    if (run()) return;
    let n = 0; const t = win.setInterval(() => { if (run() || ++n > 120) win.clearInterval(t); }, 250);
  }
  load();
  return { KEYS, LABEL, HINT, STORE, clean, anyOn, fields, load, save, boot, state: () => ({ ...S.on }), set(k, v) { if (KEYS.includes(k)) S.on[k] = !!v; } };
});
