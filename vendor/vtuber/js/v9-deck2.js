// V9 DECK 2 (Dec 5): the control deck brought together: ONE deck, six tabs (js/v9-deck2-logic.js has the map).
// The owner: "I can control it quick, I have all the controls at my fingertips and are easy to understand and find and
// use throughout the show". So: LIVE is the front page with every show control as a one-click button, lit when on;
// LOOKS is a picture picker (a tile per face and per world, the one on now lit); a strip says what is on now on every
// tab; a key sheet lists every key; "Reset show" puts the show back to its default (it asks first).
// HOW: this file MOVES the deck's own buttons (js/v9-deck.js made and wired them) into the tabs. Nothing is copied and
// nothing is re-wired: every id, message, setting and key is the deck's own, and its 200 ms sync keeps lighting them.
// Kill switch: vtuber.html?deck2=0 = the deck as it was (three zones). ?deck=0 / Classic controls: as before.
// LOADS BEFORE js/vtuber.js (the tags after it are pinned: the deck right after it, then Smooth hands, last), STARTS AFTER both: at
// DOMContentLoaded the deck is built and the Smooth hands switch is in it, so the switch moves with its block.
'use strict';
(function () {
 function boot() {
  if (window.VTDeck2) return;
  const html = document.documentElement;
  const K = window.VTDeck2Logic, D = window.VTDeckLogic, L = window.VTLogic, vt = window.__vt, deck = window.VTDeck, TH = window.VTTheme || null;
  const root = document.getElementById('dk');
  if (!K || !D || !L || !vt || !deck || !root || /[?&]deck2=0(?:&|$)/.test(location.search)) return;
  const $ = (id) => document.getElementById(id);
  const S = vt.settings;
  const errors = [];
  const guard = (name, fn) => { try { return fn(); } catch (e) { if (errors.length < 40) errors.push(name + ': ' + (e && e.message ? e.message : e)); } };
  const mk = (tag, cls, id) => { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; return e; };
  const T = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const C = (el, c, on) => { if (el && el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
  const isOn = (id) => { const e = $(id); return !!e && e.classList.contains('on'); };
  const deckOn = () => html.classList.contains('dk-on');
  const grid = $('dkDeck'), zones = $('dkZones'), status = $('dkStatus');
  if (!grid || !zones || !status) return;

  // ---------------------------------------------------------------- the bar: six tabs, what is on now, keys, reset
  const head = mk('div', 'dk2-head', 'dk2Head');
  const bar = mk('div', 'dk2-bar dk-glass', 'dk2Bar');
  const nav = mk('nav', 'dk2-tabs', 'dk2Tabs'); nav.setAttribute('aria-label', 'Deck tabs');
  for (const t of K.TABS) {
    const b = mk('button', '', 'dk2Tab-' + t.id); b.type = 'button'; b.dataset.tab = t.id; b.title = t.label + ': ' + t.sub + ' (' + K.tabKeyLabel(t.id) + ')';
    b.innerHTML = '<b></b><small></small><span class="dk-k"></span>';
    b.children[0].textContent = t.label; b.children[1].textContent = t.sub; b.children[2].textContent = K.tabKeyLabel(t.id);
    nav.appendChild(b);
  }
  const nowBox = mk('div', 'dk2-now', 'dk2Now'); nowBox.title = 'What is on stream now';
  const tools = mk('div', 'dk2-tools');
  const keysBtn = mk('button', 'dk-mini', 'dk2Keys'); keysBtn.type = 'button'; keysBtn.innerHTML = 'Keys <span class="dk-k">?</span>'; keysBtn.title = 'Every key and what it does';
  const resetBtn = mk('button', 'dk-mini', 'dk2Reset'); resetBtn.type = 'button'; resetBtn.textContent = 'Reset show'; resetBtn.title = 'Puts the show back to its default. It asks first.';
  tools.appendChild(keysBtn); tools.appendChild(resetBtn);
  bar.appendChild(nav); bar.appendChild(nowBox); bar.appendChild(tools);
  head.appendChild(bar);
  const resetBox = mk('div', 'dk2-reset dk-glass', 'dk2ResetBox'); resetBox.hidden = true; resetBox.setAttribute('role', 'status');
  head.appendChild(resetBox);

  // ---------------------------------------------------------------- the six panels and their sections
  const panels = mk('div', 'dk2-panels', 'dk2Panels');
  const bodies = {};
  for (const t of K.TABS) {
    const p = mk('section', 'dk2-panel', 'dk2Panel-' + t.id); p.dataset.tab = t.id; p.hidden = t.id !== 'live';
    for (const [sec, title] of K.SECTIONS[t.id]) {
      const s = mk('div', 'dk2-sec dk-glass'); s.dataset.sec = sec;
      if (title) { const h = mk('h3', 'dk2-h'); h.textContent = title; s.appendChild(h); }
      const body = mk('div', 'dk2-body'); s.appendChild(body); bodies[t.id + '/' + sec] = body;
      p.appendChild(s);
    }
    panels.appendChild(p);
  }
  grid.insertBefore(head, zones); grid.insertBefore(panels, zones);

  // ---------------------------------------------------------------- move the deck's own blocks into the tabs
  const TAKE = { blk: '.dk-blk', col: '.dk-col', group: '.dk-lgroup, .dk-blk', strobe: '.dk-strobe' };
  const placed = [], missing = [];
  function place(p) {
    const a = $(p.at); if (!a) return false;
    const n = p.take === 'self' ? a : a.closest(TAKE[p.take]);
    const body = bodies[p.tab + '/' + p.sec];
    if (!n || !body || body.contains(n)) return !!n;
    body.appendChild(n); placed.push(p.at); return true;
  }
  /** a quick cell: a caption (what it is, and its state), then the deck's own button */
  function cell(id, cap, key) {
    const b = $(id); if (!b || b.parentNode.classList.contains('dk2-cell')) return;
    const c = mk('div', 'dk2-cell'); c.dataset.for = id;
    const h = mk('div', 'dk2-cap'); h.innerHTML = '<span></span>' + (key ? '<span class="dk-k"></span>' : '');
    h.children[0].textContent = cap; if (key) { h.children[1].textContent = key; h.children[1].title = 'Key: ' + key + ' (while this window is in front)'; }
    const st = mk('em', 'dk2-state');
    b.parentNode.insertBefore(c, b); c.appendChild(h); c.appendChild(st); c.appendChild(b);
  }
  const late = [];
  for (const p of K.PLACE) { if (p.take === 'park') continue; if (!guard('place ' + p.at, () => place(p))) late.push(p); }
  guard('cells', () => {
    const VS = window.VTSign || null, kk = (VS && VS.KEYS) || { sign: { label: 'S' }, overlay: { label: 'H' } };
    cell('dkViz', 'Mask face', ''); cell('dkSignHide', 'Show sign', kk.sign.label);
    // the Sign pad of the moves row is not shown on LIVE (one Sign show / hide, here): its any-window key is printed on this cell
    { const sh = $('dkSignHide'), signCap = sh && sh.parentNode.classList.contains('dk2-cell') && sh.parentNode.querySelector('.dk2-cap'), gk = D.GLOBAL_KEYS && D.GLOBAL_KEYS.sign;
      if (signCap && gk && !signCap.querySelector('.dk-k.g')) { signCap.insertAdjacentHTML('beforeend', '<span class="dk-k g" id="dkSignLiveGlobal"></span>'); const c = signCap.lastChild; c.hidden=!S.mask; c.textContent = gk; c.title = 'Mask or Camera with LIVE Link'; } } cell('dkOverlayHide', 'Live overlay', kk.overlay.label);
  });
  // the roll call's off switch sat under a heading in SETTINGS > Gifts: its sentence comes with it, the bare heading hides
  guard('rcOn', () => {
    const rc = $('dkRcOn'), pane = root.querySelector('.dk-pane[data-pane="gifts"]'); if (!rc || !pane) return;
    const hs = Array.from(pane.querySelectorAll('h3')).filter((h) => ['Name cards','Roll call'].includes(h.textContent.trim()));
    for (const h of hs) { const p = h.nextElementSibling; h.hidden = true; if (p && p.tagName === 'P') { p.classList.add('dk2-hint'); rc.parentNode.appendChild(p); } }
  });
  guard('titles', () => {
    for (const key of Object.keys(bodies)) { const body = bodies[key], h = body.parentNode.querySelector('.dk2-h'); if (!h) continue;
      const kids = Array.from(body.children).filter((c) => !c.classList.contains('dk2-hint'));
      if (kids.length === 1 && kids[0].querySelector(':scope > .dk-lbl') && !/^(live|looks)\//.test(key)) h.hidden = true; }
  });
  // "On stream now": the stream's small picture, then the look and the world on now, big (a click opens the picker)
  const nowLook = mk('button', 'dk2-big', 'dk2NowLook'), nowWorld = mk('button', 'dk2-big', 'dk2NowWorld');
  for (const [b, lab] of [[nowLook, 'Look'], [nowWorld, 'World']]) { b.type = 'button'; b.innerHTML = '<u></u><b></b><small>change</small>'; b.children[0].textContent = lab; b.title = 'On stream now. Click: pick another on the Looks tab.'; b.addEventListener('click', () => show('looks')); bodies['live/now'].appendChild(b); }
  // the camera question ("click the picture that shows you") sat in the old strip: it shows under the bar, on every tab
  guard('ask', () => { const ask = $('dkAsk'); if (ask) head.appendChild(ask); });
  // the galaxy's own card (the window's: key, black hole, supernova, colours, the Mask while it is out, chat): it was
  // only in Classic controls. It is shown on VISUALS while the deck shows, and goes back to its spot for Classic controls.
  const galBody = bodies['visuals/galaxy'];
  const galWait = mk('p', 'dk2-hint dk-why', 'dk2GalWait'); galWait.textContent = 'The galaxy is the Mask\'s: pick the Mask (top bar).'; galWait.hidden = true; galBody.appendChild(galWait);
  const galBox = mk('div', 'dk-classic'); galBox.dataset.classic = 'galaxy'; galBody.appendChild(galBox);
  let galHome = null;
  function parkGalaxy(inDeck) {
    const card = $('galaxyCard'); if (!card) return;
    if (inDeck && !galHome && card.parentNode) { galHome = document.createComment('dk2:galaxyCard'); card.parentNode.insertBefore(galHome, card); galBox.appendChild(card); }
    else if (!inDeck && galHome) { if (galHome.parentNode) { galHome.parentNode.insertBefore(card, galHome); galHome.parentNode.removeChild(galHome); } galHome = null; }
  }
  // SETTINGS: the deck's drawer is the tab (opened and closed the deck's own way, so the window loads what "More" loads)
  let tab = 'live';
  function show(id) {
    if (!K.TAB_IDS.includes(id)) return;
    tab = id;
    for (const b of nav.children) { C(b, 'on', b.dataset.tab === id); b.setAttribute('aria-pressed', b.dataset.tab === id ? 'true' : 'false'); }
    for (const p of panels.children) p.hidden = p.dataset.tab !== id;
    root.dataset.tab = id;
    const set = root.classList.contains('dk-set');
    if (id === 'settings' && !set) guard('openSet', () => deck.openSet()); else if (id !== 'settings' && set) guard('closeSet', () => deck.closeSet());
    after();
  }
  nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); });
  // the deck opens or closes its drawer by itself too (the alert's "OBS link", "Any other colour", Esc, Close): follow it
  new MutationObserver(() => {
    const set = root.classList.contains('dk-set');
    if (set && tab !== 'settings') show('settings'); else if (!set && tab === 'settings') show('live');
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  // Classic controls and back: the galaxy card goes home / comes back; the deck opens on LIVE
  new MutationObserver(() => { guard('park', () => parkGalaxy(deckOn())); if (deckOn()) { start(); after(); } else { stop(); closeSheet(); } }).observe(html, { attributes: true, attributeFilter: ['class'] });

  // ---------------------------------------------------------------- the picker: picture tiles (assets/ui/thumbs)
  function pictures() {
    for (const [boxId, kind, key] of [['dkBgs', 'bg', 'bg'], ['dkFaces', 'style', 'style']]) {
      const box = $(boxId); if (!box) continue;
      for (const th of box.children) {
        const id = th.dataset[key]; if (id === undefined || th.dataset.pic === id) continue;
        th.dataset.pic = id;
        const src = K.thumbFor(kind, id);
        if (src) { th.style.background = '#0b0706 url("' + src + '") center / cover no-repeat'; th.classList.add('dk2-pic'); }
      }
    }
  }
  const bgOf = (boxId) => { const on = document.querySelector('#' + boxId + ' .on'); return on ? { title: on.title || on.textContent.trim(), bg: on.style.background } : null; };

  // ---------------------------------------------------------------- the key sheet
  const sheet = mk('div', 'dk2-sheet', 'dk2Sheet'); sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Every key');
  root.appendChild(sheet);
  function openSheet() {
    const keys = {}; for (const a of L.V8_ACTIONS || []) keys[a] = L.keyLabel((S.v8Keys || {})[a]);
    const VS = window.VTSign || null, tk = D.THEME_KEYS;
    const groups = K.keySheet({ actions: L.V8_ACTIONS, keys, global: S.mask ? D.GLOBAL_KEYS : {...D.GLOBAL_KEYS,sign:''}, theme: { next: tk.next.label, prev: tk.prev.label, strobe: tk.strobe.label }, sign: VS && VS.KEYS ? VS.KEYS.sign.label : 'S', overlay: VS && VS.KEYS ? VS.KEYS.overlay.label : 'H', smart: 'K' });
    sheet.textContent = '';
    const card = mk('div', 'dk2-sheetcard dk-glass');
    const top = mk('header'); top.innerHTML = '<h2 class="dk-chrome">Keys</h2><p>Every key and what it does. The key is also printed on its button.</p>';
    const x = mk('button', 'dk-mini', 'dk2SheetClose'); x.type = 'button'; x.innerHTML = 'Close <span class="dk-k">Esc</span>'; x.addEventListener('click', closeSheet); top.appendChild(x);
    card.appendChild(top);
    const cols = mk('div', 'dk2-sheetcols');
    for (const g of groups) {
      const col = mk('div', 'dk2-sheetcol'); col.dataset.group = g.id;
      const h = mk('h3'); h.textContent = g.title; col.appendChild(h);
      if (g.note) { const n = mk('p'); n.textContent = g.note; col.appendChild(n); }
      for (const [what, key] of g.rows) { const r = mk('div', 'dk2-keyrow'); const a = mk('span'), k = mk('span', 'dk-k' + (g.id === 'global' ? ' g' : '')); a.textContent = what; k.textContent = key; r.appendChild(a); r.appendChild(k); col.appendChild(r); }
      cols.appendChild(col);
    }
    card.appendChild(cols); sheet.appendChild(card); sheet.hidden = false;
  }
  function closeSheet() { sheet.hidden = true; }
  keysBtn.addEventListener('click', () => (sheet.hidden ? openSheet() : closeSheet()));
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

  // ---------------------------------------------------------------- reset to the show default (it asks, then does)
  const rst = K.resetNew();
  const SAYS = Object.fromEntries(K.SHOW_DEFAULT); SAYS.intensity = 'Strobe intensity back to 60';
  const shownNow = (id) => { const b = $(id); return !!b && /hide/i.test(b.textContent); };      // the button offers "Hide" = the layer is showing
  function readState() {
    const th = document.querySelector('#dkThemes .on');
    return {
      on: isOn('dkPower'), mask: !!S.mask, viz: isOn('dkViz'), galaxyOut: isOn('dkGalaxy'), journeyOn: isOn('dkJourney'), melting: isOn('dkMelt30'), camMode: isOn('dkCamMode'),
      strobe: isOn('dkStrobe'), intensity: Number(($('dkStrobeAmt') || {}).value), theme: th ? th.dataset.theme : '',
      signOn: isOn('dkSignOn'), signShown: shownNow('dkSignHide'), overlayOn: isOn('dkOverlayOn'), overlayShown: shownNow('dkOverlayHide'),
      puppet: isOn('dkV8On'), rollcall: isOn('dkRcOn'),
    };
  }
  const tap = (id) => { const b = typeof id === 'string' ? $(id) : id; if (!b || b.disabled) return false; b.click(); return true; };
  const DO = {
    face: () => tap('dkViz'), galaxy: () => tap('dkGalaxy'), journey: () => tap('dkJourney'), melt: () => tap('dkMelt30'), camMode: () => tap('dkCamMode'),
    strobe: () => tap('dkStrobe'), theme: () => tap(document.querySelector('#dkThemes [data-theme="' + ((TH && TH.DEFAULT) || 'crimson') + '"]')),
    intensity: () => { const r = $('dkStrobeAmt'); if (!r || r.disabled) return false; r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); return true; },
    sign: () => tap('dkSignHide'), overlay: () => tap('dkOverlayHide'), puppet: () => tap('dkV8On'), rollcall: () => tap('dkRcOn'),
  };
  function resetSay(title, lines, foot) {
    resetBox.textContent = '';
    const h = mk('b'); h.textContent = title; resetBox.appendChild(h);
    if (lines.length) { const ul = mk('ul'); for (const l of lines) { const li = mk('li'); li.textContent = l; ul.appendChild(li); } resetBox.appendChild(ul); }
    if (foot) { const f = mk('small'); f.textContent = foot; resetBox.appendChild(f); }
    resetBox.hidden = false;
  }
  let resetHideAt = 0;
  resetBtn.addEventListener('click', () => {
    const plan = K.resetPlan(readState());
    const step = K.resetClick(rst, performance.now());
    if (step === 'wait') return;      // the second half of a double click: it still asks
    if (step === 'arm') {
      if (!plan.length) { rst.armed = false; resetSay('The show is at its default already.', [], 'Nothing was changed.'); resetHideAt = performance.now() + 3500; }
      else { resetSay('Reset the show to its default? Click "Yes, reset" within 5 seconds.', plan.map((k) => SAYS[k] || k), 'Your look, your world, your place in the picture, your keys and your gifts are not touched. A boss fight that is running is left alone.'); resetHideAt = 0; }
    } else {
      const done = [], held = [];
      for (const k of plan) (guard('reset ' + k, () => DO[k] && DO[k]()) ? done : held).push(SAYS[k] || k);
      resetSay(held.length ? 'Reset done, except what is greyed right now:' : 'Reset done.', held.length ? held : done, held.length ? 'Those buttons are greyed at the moment: press them when they light.' : '');
      resetHideAt = performance.now() + 4500;
    }
    after();
  });

  // ---------------------------------------------------------------- keys: Alt + 1..6 = the tabs, ? = the key sheet, Esc closes it
  const typing = (e) => K.typingIn(e.target);
  window.addEventListener('keydown', (e) => {
    if (!deckOn() || e.repeat || (vt.v8 && vt.v8.keyWait)) return;
    if (e.code === 'Escape' && !sheet.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeSheet(); return; }
    const t = K.tabForKey(e, !!(vt.v8 && vt.v8.keyWait));
    if (t) { e.preventDefault(); show(t); return; }
    if (e.key === '?' && !e.ctrlKey && !e.altKey && !e.metaKey && !typing(e)) { e.preventDefault(); if (sheet.hidden) openSheet(); else closeSheet(); }
  }, true);

  // ---------------------------------------------------------------- the sync: the strip, the big tiles, the captions (the deck lights its own buttons)
  let pending = 0, loop = 0;
  const after = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; sync(); }); };
  function sync() {
    if (!deckOn()) return;
    guard('late', () => { for (let i = late.length - 1; i >= 0; i--) if (place(late[i])) late.splice(i, 1); const j = $('dkJourneyRow'), eat = $('dkEat'), blk = eat && eat.closest('.dk-blk'); if (j && blk && blk.parentNode === bodies['live/show'] && blk.nextElementSibling !== j) bodies['live/show'].insertBefore(j, blk.nextSibling); });
    guard('pictures', pictures);
    guard('now', () => {
      const st = readState();
      const who = document.querySelector('#dkChars button.on'), face = bgOf('dkFaces'), world = bgOf('dkBgs'), mus = $('dkStMusic');
      const whoName = who ? who.textContent.trim() : '';
      const look = S.mask ? (face ? face.title : 'Mask') : whoName + (face && face.title && !/^auto/i.test(face.title) ? ': ' + face.title : '');
      const cells = K.nowStrip({ on: st.on, who: whoName, look, world: world ? world.title : '', music: ($('dkMusicText') || {}).textContent, musicOn: !!mus && mus.dataset.s !== 'off' && mus.dataset.s !== 'warn',
        strobe: st.strobe, strobeSays: ($('dkStrobeSub') || {}).textContent, overlayOn: st.overlayOn, overlayShown: st.overlayShown, signOn: st.signOn, signShown: st.signShown });
      if (nowBox.children.length !== cells.length) { nowBox.textContent = ''; for (const c of cells) { const d = mk('div', 'dk2-nc'); d.dataset.now = c.id; d.innerHTML = '<u></u><b></b>'; d.children[0].textContent = c.label; nowBox.appendChild(d); } }
      cells.forEach((c, i) => { const d = nowBox.children[i]; T(d.children[1], c.text); C(d, 'lit', c.lit); d.title = c.label + ': ' + c.text; });
      // the two big tiles: the picture of the tile that is on, and its name
      for (const [b, v, fallback] of [[nowLook, S.mask ? face : null, look || 'Avatar off'], [nowWorld, world, 'None picked']]) {
        T(b.children[1], v ? v.title : fallback);
        const bg = v ? v.bg : ''; if (b.dataset.bg !== bg) { b.dataset.bg = bg; b.style.background = bg || ''; }
      }
      if (!S.mask) T(nowLook.children[1], look || 'Avatar');
      // the quick cells' captions say the state in a word; the cell is lit when it is on
      const capSay = (id, word, lit) => { const b = $(id), c = b && b.parentNode; if (!c || !c.classList.contains('dk2-cell')) return; T(c.querySelector('.dk2-state'), word); C(c, 'lit', lit); C(c, 'off', !!b.disabled); };
      capSay('dkSignHide', !st.signOn ? 'off' : st.signShown ? 'showing' : 'hidden', st.signOn && st.signShown);
      capSay('dkOverlayHide', !st.overlayOn ? 'off' : st.overlayShown ? 'showing' : 'hidden', st.overlayOn && st.overlayShown);
      capSay('dkViz', !st.mask ? 'the Mask only' : st.viz ? 'Visualizer on' : 'face showing', st.mask && !st.viz);
      const card = $('galaxyCard'); galWait.hidden = !card || !card.hidden;
    });
    guard('reset', () => {
      const armed = K.resetTick(rst, performance.now());
      T(resetBtn, armed ? 'Yes, reset' : 'Reset show'); C(resetBtn, 'on', armed);
      if (!armed && !resetBox.hidden && (resetHideAt ? performance.now() > resetHideAt : true)) resetBox.hidden = true;
    });
  }
  function start() { if (!loop) loop = setInterval(sync, 250); }
  function stop() { clearInterval(loop); loop = 0; }
  root.addEventListener('click', after);

  root.classList.add('dk2');
  guard('park', () => parkGalaxy(deckOn()));
  show('live');
  if (deckOn()) { start(); sync(); }
  window.VTDeck2 = { show, tab: () => tab, sync, errors, placed: () => placed.slice(), late: () => late.map((p) => p.at), openSheet, closeSheet, readState };
 }
 // a start that fails must never leave him with half a deck: say it once and show the deck as it was (?deck2=0)
 function safeBoot() {
  try { boot(); } catch (e) {
   console.error('V9 deck 2 could not start; the deck as it was is shown.', e);
   if (!/[?&]deck2=0/.test(location.search)) location.replace(location.pathname + location.search + (location.search ? '&' : '?') + 'deck2=0' + location.hash);
  }
 }
 if (window.VTDeck && document.readyState !== 'loading') safeBoot(); else document.addEventListener('DOMContentLoaded', safeBoot);
})();
