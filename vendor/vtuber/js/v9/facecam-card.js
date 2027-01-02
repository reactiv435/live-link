// DEC 11 FACE CAM: THE ONE BUTTON and THE FACE CAM CARD in the VTuber window.
// ONE CLICK ("if I can't figure it out ain't no one going to"): the FACE CAM button picks the Mask's page, switches camera mode on
// (his real face is the picture, nothing drawn over it) and his face gestures + hand effects on. Press again = off.
// The card under it: every face gesture -> the effect it fires (a list), its switch and its sensitivity, the tongue's threshold,
// Reset, and a Test button per effect (fires it on his face now, no face needed).
//
// THE STABLE COMMAND (for the board / the SHOW tab, branch show-ui), in this window:
//   VTFaceCamCard.command({ faceCam: true | false, preset: 'default' | 'chill' | 'wild', hands: 'auto' | 'powers' | 'camhands' | 'off' })
//   or  window.dispatchEvent(new CustomEvent('vt-facecam', { detail: { faceCam: true, preset: 'wild' } }))
//   -> { on, preset, hands, live }   (live = camera mode really on). Every field is optional; faceCam missing = leave on/off as is.
//   VTFaceCamCard.status() -> the same, without changing anything.
// THE WIRE (this window -> the avatar page): `faceCam: { on: true, map, preset?, hands?, test? }` in the `avatar` message,
// only with camera mode and only while on (js/vtuber.js asks VTFaceCamCard.fields(m)); js/logic.js keeps it through
// VTFaceCam.cleanWire. The avatar page hangs js/v9/face-cam-cam.js on camera mode's layer (docs/FACECAM-HOOK.patch).
// HANDS: decided ON THE AVATAR PAGE (js/v9/face-cam-cam.js, handsRoute: the one switch point): the hand powers on their
// see-through host (VTHandPowersFx.mountTransparent, branch hands-v3) when the page has them, else Camera Hands' fire + trails.
// Kept in this window: localStorage 'vt-facecam' (on, pulse, preset, map, hands). (No face outline: the owner said no, Dec 11; it is gone, not just off.)
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceCamCard = api;
  if (root.document && root.document.getElementById) api.boot(root);
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const FC = root.VTFaceCam || (typeof require === 'function' ? require('./face-cam.js') : null);
  const STORE = 'vt-facecam', HANDS = ['auto', 'powers', 'camhands', 'off'];
  const S = { on: false, pulse: true, preset: 'default', hands: 'auto', map: {}, test: null, vt: null, paint: null };

  const cleanMap = (v) => (FC ? FC.cleanPatch(v) : {});
  const okPreset = (p) => !!(FC && typeof p === 'string' && FC.PRESETS[p]);
  function clean(v) { const q = v && typeof v === 'object' ? v : {}; return { on: q.on === true, pulse: q.pulse !== false, preset: okPreset(q.preset) ? q.preset : 'default', hands: HANDS.includes(q.hands) ? q.hands : 'auto', map: cleanMap(q.map) }; }
  /** the whole map as it stands (defaults, the preset, his changes), for the card's rows */
  function full() { const m = FC ? FC.cleanMap(null) : {}; if (!FC) return m; for (const [g, p] of Object.entries(FC.wireMap({ preset: S.preset, map: S.map }))) Object.assign(m[g], p); return m; }
  /** js/vtuber.js avatarMessage: `faceCam` only while it is on and camera mode is on */
  function fields(m) {
    if (!m || m.camMode !== true || !S.on) return;
    m.faceCam = { on: true, map: cleanMap(S.map) };
    if (S.preset !== 'default') m.faceCam.preset = S.preset;
    if (S.hands !== 'auto') m.faceCam.hands = S.hands;
    if (!S.pulse) m.faceCam.pulse = false;
    if (S.test && Date.now()-S.test.at<1000) {
      m.faceCam.test={fx:S.test.fx,n:S.test.n,at:S.test.at};
    }
  }
  function load(store) {
    try {
      const saved=JSON.parse((store || root.localStorage).getItem(STORE)),v=clean(saved);
      // The original card enabled every trigger by default. Preserve custom
      // destinations and sensitivity, but require a host to explicitly arm
      // optional powers on this card before they can run again.
      if(saved && saved.faceVersion!==2){
        for(const [id,p] of Object.entries(v.map)){
          if(id==='smile'&&p.fx==='sparkleTears')p.fx='smileLight';
          const def=FC?.DEFAULT_MAP?.[id];
          if(!def?.enabled || (p.fx && p.fx!==def.fx && p.fx!=='none'))p.enabled=false;
        }
      }
      Object.assign(S,v);
    } catch (e) { Object.assign(S,clean(null)); }
    return state();
  }
  function save(store) { try { (store || root.localStorage).setItem(STORE, JSON.stringify({ faceVersion: 2, on: S.on, pulse: S.pulse, preset: S.preset, hands: S.hands, map: S.map })); } catch (e) { /* a private window */ } }
  function state() { return { on: S.on, pulse: S.pulse, preset: S.preset, hands: S.hands, map: JSON.parse(JSON.stringify(S.map)) }; }
  function setGesture(g, patch) { if (!FC || !FC.GESTURES.includes(g)) return false; const c = cleanMap({ [g]: patch || {} })[g]; if (!c) return false; S.map[g] = Object.assign({}, S.map[g] || {}, c); return true; }      // (a bad value is dropped; what was set stays)
  function test(fx) { if (!FC || !FC.FX_IDS.includes(fx)) return false; S.test = { fx, n: Date.now(), at: Date.now() }; return true; }
  function status(vt) { const v = vt || S.vt; return { on: S.on, preset: S.preset, hands: S.hands, live: !!(S.on && v?.settings?.mask && v.settings.camMode && !v.settings.groupCam) }; }

  let returnCharacter='';
  /** the ONE CLICK: everything Face Cam needs, on (or off) */
  function go(vt, on, store) {
    S.on = !!on; S.test=null; save(store);
    if (S.on) {
      if (vt.settings && !vt.settings.mask && vt.setCharacter) {returnCharacter=vt.settings.character;vt.setCharacter('mask');}
      if (vt.setCamMode) vt.setCamMode(true);
      if (vt.live && !vt.live.on && vt.setOn) vt.setOn(true);
    } else if (vt.setCamMode) {
      vt.setCamMode(false);
      if(returnCharacter&&vt.settings?.mask)vt.setCharacter?.(returnCharacter);
      returnCharacter='';
    }
    try { vt.claim && vt.claim(); vt.sendAvatar && vt.sendAvatar(); } catch (e) { /* the next message carries it */ }
    return S.on;
  }
  /** THE STABLE COMMAND (board / SHOW tab): { faceCam?: bool, preset?, hands? } -> status */
  function command(c, vt, store) {
    const q = c && typeof c === 'object' ? c : {}, v = vt || S.vt;
    let changed = false;
    if (okPreset(q.preset) && q.preset !== S.preset) { S.preset = q.preset; changed = true; }
    if (HANDS.includes(q.hands) && q.hands !== S.hands) { S.hands = q.hands; changed = true; }
    if (typeof q.pulse === 'boolean' && q.pulse !== S.pulse) { S.pulse = q.pulse; changed = true; }      // the edge beat pulse
    if (typeof q.faceCam === 'boolean' && v) go(v, q.faceCam, store);
    else if (changed) { save(store); try { v && v.claim && v.claim(); v && v.sendAvatar && v.sendAvatar(); } catch (e) { /* the next message */ } }
    if (S.paint) S.paint();
    return status(v);
  }

  function boot(win) {
    const doc = win.document;
    win.addEventListener && win.addEventListener('vt-facecam', (e) => { try { command(e && e.detail); } catch (x) { /* a bad command */ } });
    const run = () => {
      const vt = win.__vt; if (!vt) return false; S.vt = vt;
      const btn = doc.getElementById('fcGo'), card = doc.getElementById('faceCamCard'); if (!btn || !card || !FC) return false;
      if (card.dataset.ready === '1') return true; card.dataset.ready = '1';
      load();
      const send = () => { save(); try { vt.claim && vt.claim(); vt.sendAvatar && vt.sendAvatar(); } catch (e) { /* the next one */ } };
      btn.addEventListener('click', () => { go(vt, !(S.on && vt.settings && vt.settings.camMode)); paint(); btn.blur(); });
      const rows = doc.getElementById('fcRows'), opts = FC.FX_IDS.map((id) => `<option value="${id}">${FC.EFFECTS[id].label}</option>`).join('');
      rows.innerHTML = '';
      for (const g of FC.GESTURES) {
        const r = doc.createElement('div'); r.className = 'fc-row'; r.dataset.g = g;
        r.innerHTML = `<button class="plain switch fc-sw"><span></span><i></i></button><select class="fc-fx">${opts}</select><input class="fc-sens" type="range" min="0.5" max="2" step="0.05" title="Sensitivity"><button class="opt fc-test">Test</button>`;
        r.querySelector('span').textContent = FC.DEFAULT_MAP[g].label;
        r.querySelector('.fc-sw').addEventListener('click', (e) => { const m = full()[g]; setGesture(g, { enabled: !m.enabled }); send(); paint(); e.currentTarget.blur(); });
        r.querySelector('.fc-fx').addEventListener('change', (e) => { setGesture(g, { fx: e.target.value }); send(); paint(); });
        r.querySelector('.fc-sens').addEventListener('change', (e) => { setGesture(g, { sens: +e.target.value }); send(); });
        r.querySelector('.fc-test').addEventListener('click', (e) => { if (test(full()[g].fx)) send(); e.currentTarget.blur(); });
        rows.appendChild(r);
      }
      const tg = doc.getElementById('fcTongue'); if (tg) tg.addEventListener('change', (e) => { setGesture('tongue', { tongueGap: +e.target.value }); send(); });
      const rs = doc.getElementById('fcReset'); if (rs) rs.addEventListener('click', () => { S.map = {}; S.preset = 'default'; send(); paint(); rs.blur(); });
      const pu = doc.getElementById('fcPulse'); if (pu) pu.addEventListener('click', () => { S.pulse = !S.pulse; send(); paint(); pu.blur(); });
      const ps = doc.getElementById('fcPreset'); if (ps) { ps.innerHTML = Object.keys(FC.PRESETS).map((k) => `<option value="${k}">${k[0].toUpperCase() + k.slice(1)}</option>`).join(''); ps.addEventListener('change', (e) => { if (okPreset(e.target.value)) { S.preset = e.target.value; send(); paint(); } }); }
      function paint() {
        const live = S.on && !!(vt.settings && vt.settings.camMode), m = full();
        btn.classList.toggle('sel', live); btn.setAttribute('aria-pressed', live ? 'true' : 'false');
        const bt = doc.getElementById('fcGoText'); if (bt) bt.textContent = live ? 'FACE CAM: ON' : 'FACE CAM';
        card.hidden = !live;
        for (const r of rows.children) {
          const p = m[r.dataset.g];
          r.querySelector('.fc-sw').classList.toggle('sel', !!p.enabled);
          const sel = r.querySelector('.fc-fx'); if (doc.activeElement !== sel) sel.value = p.fx;
          const sn = r.querySelector('.fc-sens'); if (doc.activeElement !== sn) sn.value = String(p.sens);
        }
        if (tg && doc.activeElement !== tg) tg.value = String(m.tongue.tongueGap);
        if (pu) pu.classList.toggle('sel', S.pulse);
        const ps2 = doc.getElementById('fcPreset'); if (ps2 && doc.activeElement !== ps2) ps2.value = S.preset;
      }
      S.paint = paint; paint(); win.setInterval(paint, 500);
      return true;
    };
    if (run()) return;
    let n = 0; const t = win.setInterval(() => { if (run() || ++n > 120) win.clearInterval(t); }, 250);
  }
  return { STORE, HANDS, clean, cleanMap, fields, load, save, state, setGesture, test, go, command, status, boot, full, set(on) { S.on = !!on; } };
});
