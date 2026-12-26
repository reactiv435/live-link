// DEC 9 HANDS: THE "HANDS" CARD for the one-screen board (branch dec9-board; this file is the thin hook, the board is not
// edited here). One row per gesture: a switch, what the gesture is, the action it fires (picked from the list), a Test
// button. Under them: Rave colours, the cooldown, Reset. Pure logic first (Node tests it), then mount() for the page.
//
//   INT (for the merge):
//     board page (control.html / the board's Looks or Boss area):
//       <script src="js/v9/hand-powers.js"></script><script src="js/v9/hands-card.js"></script>
//       VTHandsCard.mount(element, { send: (msg) => <the board's own send to the avatar page> });
//       It keeps the map in localStorage 'vt-hand-powers' and sends { type: 'v9-handpowers', map } on every change and
//       once at mount (so a reconnect gets it); a Test press sends { type: 'v9-handpowers', test: '<action>' }.
//     avatar page (avatar.html), after js/v9/mask-hands.js:
//       <script src="js/v9/hand-powers.js"></script><script src="js/v9/fx-hand-powers.js"></script>
//       on that message: VTHandsCard.apply(msg)   (= VTHandPowersFx.setMap(msg.map) / VTHandPowersFx.fire(msg.test))
//       and pick the effect: mask.handsFx(true, { effect: 'hand-powers' })   (a "Powers" entry in the hand-effect picker)
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandsCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const PW = root.VTHandPowers || (typeof require === 'function' ? require('./hand-powers.js') : null);
  const KEY = PW.STORE_KEY, LINE = PW.LINE;

  /** what the card shows for a map */
  function model(map) {
    const m = PW.normalize(map), options = Object.keys(PW.ACTIONS).map((id) => ({ id, label: PW.ACTIONS[id].label }));
    return { map: m, rave: m.rave, cooldown: m.cooldown, glove: m.glove, gloveDrop: m.gloveDrop, camTrails: m.camTrails, gloves: (PW.GLOVE_MODES || []).map((g) => ({ id: g.id, label: g.label })), rows: PW.GESTURES.map((g) => ({ id: g.id, label: g.label, hint: g.hint, on: m.g[g.id].on, action: m.g[g.id].action, isDefault: m.g[g.id].action === g.def, options })) };
  }
  /** one change by the host -> the new map (the old one is not touched) */
  function change(map, c) {
    if (c && c.reset) return PW.normalize(null);
    const m = PW.normalize(map);
    if (c && c.gesture && m.g[c.gesture]) { if (c.on !== undefined) m.g[c.gesture].on = !!c.on; if (c.action !== undefined && PW.ACTIONS[c.action]) m.g[c.gesture].action = c.action; }
    if (c && c.rave !== undefined) m.rave = !!c.rave;
    if (c && c.cooldown !== undefined) m.cooldown = Number(c.cooldown);
    if (c && c.glove !== undefined) m.glove = c.glove;          // (v3 gloving: normalize() refuses a mode that is not one)
    if (c && c.gloveDrop !== undefined) m.gloveDrop = !!c.gloveDrop;
    if (c && c.camTrails !== undefined) m.camTrails = !!c.camTrails;
    return PW.normalize(m);
  }
  function load(store) { try { return PW.normalize(JSON.parse((store || root.localStorage).getItem(KEY))); } catch (e) { return PW.normalize(null); } }
  function save(map, store) { try { (store || root.localStorage).setItem(KEY, JSON.stringify(PW.normalize(map))); } catch (e) { /* private window */ } }
  /** the avatar page's side of the line */
  function apply(msg) {
    const fx = root.VTHandPowersFx; if (!fx || !msg || msg.type !== LINE) return false;
    if (msg.map) fx.setMap(msg.map);
    if (typeof msg.test === 'string') fx.fire(msg.test);
    return true;
  }

  const CSS = `
  .hc{font-family:"Chakra Petch",system-ui,sans-serif;color:#e9e4e1;background:#0b0808;border:1px solid #2a1a18;border-radius:10px;padding:10px 12px;max-width:560px}
  .hc h3{margin:0 0 6px;font:600 13px "Oxanium",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#f1ebe8;display:flex;justify-content:space-between;align-items:center}
  .hc h3 small{font:500 10px "Chakra Petch",sans-serif;letter-spacing:.04em;color:#8d807b;text-transform:none}
  .hc-row{display:grid;grid-template-columns:34px 1fr 190px 44px;gap:8px;align-items:center;padding:3px 0;border-top:1px solid #1b1211}
  .hc-row.off .hc-name,.hc-row.off select{opacity:.38}
  .hc-name{font-size:12px;line-height:1.15}.hc-name i{display:block;font-style:normal;font-size:10px;color:#8d807b}
  .hc select{background:#140d0c;color:#e9e4e1;border:1px solid #3a2421;border-radius:6px;font:500 11px "Chakra Petch",sans-serif;padding:4px 6px;width:100%}
  .hc select.changed{border-color:#d4162a;color:#fff}
  .hc-sw{width:32px;height:18px;border-radius:9px;border:1px solid #4a2c28;background:#1a1110;position:relative;cursor:pointer;padding:0}
  .hc-sw::after{content:"";position:absolute;left:2px;top:2px;width:12px;height:12px;border-radius:50%;background:#6f625e;transition:left .12s,background .12s}
  .hc-sw[aria-checked="true"]{background:#5a0b13;border-color:#d4162a}.hc-sw[aria-checked="true"]::after{left:16px;background:#fff}
  .hc-btn{background:#1a1110;color:#cfc6c2;border:1px solid #3a2421;border-radius:6px;font:600 10px "Oxanium",sans-serif;letter-spacing:.08em;padding:4px 0;cursor:pointer}
  .hc-btn:hover{border-color:#d4162a;color:#fff}
  .hc-foot{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid #2a1a18;font-size:11px}
  .hc-foot label{display:flex;gap:6px;align-items:center}.hc-foot input[type=range]{accent-color:#d4162a;width:120px}.hc-foot .hc-btn{padding:4px 10px;margin-left:auto}`;

  /** the card on a page. o = { send(msg), store } -> { map(), set(map), el } */
  function mount(el, o) {
    const opt = o || {}, doc = el.ownerDocument, send = typeof opt.send === 'function' ? opt.send : () => {};
    let map = load(opt.store);
    if (!doc.getElementById('hc-css')) { const st = doc.createElement('style'); st.id = 'hc-css'; st.textContent = CSS; doc.head.appendChild(st); }
    const mk = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    function commit(c) { map = change(map, c); save(map, opt.store); send({ type: LINE, map }); draw(); }
    function draw() {
      const M = model(map); el.textContent = '';
      const box = mk('div', 'hc'), h = mk('h3', '', 'Hands'); h.appendChild(mk('small', '', 'each hand move fires its own power')); box.appendChild(h);
      for (const r of M.rows) {
        const row = mk('div', 'hc-row' + (r.on ? '' : ' off'));
        const sw = mk('button', 'hc-sw'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(r.on)); sw.setAttribute('aria-label', r.label + ' on or off'); sw.onclick = () => commit({ gesture: r.id, on: !r.on });
        const name = mk('div', 'hc-name', r.label); name.appendChild(mk('i', '', r.hint));
        const sel = mk('select', r.isDefault ? '' : 'changed'); sel.setAttribute('aria-label', 'action for ' + r.label);
        for (const a of r.options) { const op = mk('option', '', a.label); op.value = a.id; if (a.id === r.action) op.selected = true; sel.appendChild(op); }
        sel.onchange = () => commit({ gesture: r.id, action: sel.value });
        const tb = mk('button', 'hc-btn', 'TEST'); tb.type = 'button'; tb.title = 'fire this power now'; tb.onclick = () => send({ type: LINE, test: r.action });
        row.append(sw, name, sel, tb); box.appendChild(row);
      }
      const foot = mk('div', 'hc-foot');
      const rl = mk('label', '', ''), rs = mk('button', 'hc-sw'); rs.type = 'button'; rs.setAttribute('role', 'switch'); rs.setAttribute('aria-checked', String(M.rave)); rs.onclick = () => commit({ rave: !M.rave }); rl.append(rs, doc.createTextNode('Rave colours'));
      const cl = mk('label', '', ''), cr = mk('input'); cr.type = 'range'; cr.min = '0.25'; cr.max = '4'; cr.step = '0.25'; cr.value = String(M.cooldown); cr.onchange = () => commit({ cooldown: Number(cr.value) }); cl.append(doc.createTextNode('Cooldown x' + M.cooldown), cr);
      const rb = mk('button', 'hc-btn', 'RESET'); rb.type = 'button'; rb.onclick = () => commit({ reset: true });
      // V3 GLOVING: the glove's colour mode (crimson is the brand; the rest are the LED-glove looks), and whether the music's drop flips it
      const gl2 = mk('label', '', ''), gs = mk('select', M.glove === 'crimson' ? '' : 'changed'); gs.setAttribute('aria-label', 'glove colours');
      for (const g of M.gloves) { const op = mk('option', '', g.label); op.value = g.id; if (g.id === M.glove) op.selected = true; gs.appendChild(op); }
      gs.onchange = () => commit({ glove: gs.value }); gl2.append(doc.createTextNode('Glove'), gs);
      const dl = mk('label', '', ''), ds = mk('button', 'hc-sw'); ds.type = 'button'; ds.setAttribute('role', 'switch'); ds.setAttribute('aria-checked', String(M.gloveDrop)); ds.title = 'the song\'s drop flips the glove to its next look (never from crimson)'; ds.onclick = () => commit({ gloveDrop: !M.gloveDrop }); dl.append(ds, doc.createTextNode('Drop flips'));
      const tl = mk('label', '', ''), ts = mk('button', 'hc-sw'); ts.type = 'button'; ts.setAttribute('role', 'switch'); ts.setAttribute('aria-checked', String(M.camTrails)); ts.title = 'light trails over the camera picture (only on fast moves); off = his hands stay clean on camera'; ts.onclick = () => commit({ camTrails: !M.camTrails }); tl.append(ts, doc.createTextNode('Trails on camera'));
      foot.append(rl, gl2, dl, tl, cl, rb); box.appendChild(foot); el.appendChild(box);
    }
    draw(); send({ type: LINE, map });
    return { el, map: () => PW.normalize(map), set: (m) => { map = PW.normalize(m); save(map, opt.store); draw(); } };
  }
  return { model, change, load, save, apply, mount, KEY, LINE };
});
