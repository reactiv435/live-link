// V9 SHOW BOARD (Dec 9): the one-screen control board over the deck. The owner: "everything just in one centralized
// location even if it's small buttons ... like Control Board". js/v9-board-logic.js has the map (GROUPS) and the sounds.
// HOW: every board button presses the deck's OWN control (js/v9-deck.js, js/v9-journey-deck.js, the window's galaxy and
// gift-turret buttons): a tap = its click(), a hold (the moves, the hyper beam) = its own pointer down / up, a chip = the
// deck chip's click(), a slider = the deck slider's value + input / change. Each 250 ms the board copies back what the
// deck shows: lit (on), greyed (disabled) and why (its title / reason line). Nothing is re-implemented, nothing new is
// sent for the show: same messages, same settings, same keys. The deck keeps running under the board as it was.
// Settings = deck 2's SETTINGS tab (the drawer), with "Back to the board" on top. The board's own part is the
// soundboard: it sends { t: 'v9-sfx' } on the relay and the avatar page plays it (js/v9-board-sfx.js).
// Kill switch: vtuber.html?board=0 = the deck as it was. The board remembers board / deck view (localStorage vt-board).
'use strict';
(function () {
  const START_WAIT_MS = 15000, SYNC_MS = 250;
  function boot() {
    if (window.VTBoard) return true;
    const B = window.VTBoardLogic, D = window.VTDeckLogic, L = window.VTLogic, vt = window.__vt, deck = window.VTDeck;
    if (/[?&]board=0(?:&|$)/.test(location.search)) return true;
    if (!B || !vt || !deck || !document.getElementById('dk')) return false;
    const K = window.VTDeck2Logic || null;
    const html = document.documentElement, $ = (id) => document.getElementById(id);
    const S = vt.settings;
    const errors = [];
    const guard = (name, fn) => { try { return fn(); } catch (e) { if (errors.length < 40) errors.push(name + ': ' + (e && e.message ? e.message : e)); return undefined; } };
    const mk = (tag, cls, id) => { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; return e; };
    const T = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
    // a detail line shows only when it fits whole (never cut with dots); a longer one stays in the tooltip
    const sub = (el, t) => { if (!el) return; T(el, t); C(el, 'bd-long', (t || '').length > 15); };
    const C = (el, c, on) => { if (el && el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
    const A = (el, k, v) => { if (el && el.getAttribute(k) !== v) { if (v === null) el.removeAttribute(k); else el.setAttribute(k, v); } };
    const G = (D && D.GLOBAL_KEYS) || {};
    const thumb = (kind, id) => (K && typeof K.thumbFor === 'function' ? K.thumbFor(kind, id) : '');

    // ---------------------------------------------------------------- kept preferences
    let pref = B.cleanPref(null);
    try { pref = B.cleanPref(JSON.parse(localStorage.getItem(B.PREF) || 'null')); } catch (e) { /* defaults */ }
    const savePref = () => { try { localStorage.setItem(B.PREF, JSON.stringify(pref)); } catch (e) { /* not kept */ } };

    // ---------------------------------------------------------------- the deck's element as the board reads it
    /** the deck's reason for a greyed control: its own reason line (data-why) or its title */
    function whyOf(el) {
      if (!el) return 'Not in this build.';
      const w = el.querySelector && el.querySelector('[data-why]:not([hidden])');
      return ((w && w.textContent.trim()) || el.title || '').trim();
    }
    function subOf(el) {
      if (!el || !el.querySelector) return '';
      const s = el.querySelector('small:not([hidden])');
      return s ? s.textContent.trim() : '';
    }
    const litOf = (el, rule) => {
      if (!el) return false;
      if (rule === 'shown') return /hide/i.test(el.textContent || '');
      return el.classList.contains('on') || el.classList.contains('sel') || el.classList.contains('now');
    };
    const offOf = (el) => !el || !!el.disabled || el.getAttribute('aria-disabled') === 'true';
    const press = (el) => { if (!el || offOf(el)) return false; el.click(); return true; };
    const PO = { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 41, isPrimary: true, pointerType: 'mouse' };
    const down = (el) => { if (!el || offOf(el)) return false; el.dispatchEvent(new PointerEvent('pointerdown', PO)); return true; };
    const up = (el) => { if (el) el.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, PO, { buttons: 0 }))); };

    // ---------------------------------------------------------------- the board
    const root = mk('div', 'bd', 'bd'); root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Show board');
    const mirrors = [];            // () => void, run every SYNC_MS while the board shows
    const pads = [];               // { b, src, rule }: a board button mirrored from a deck element

    /** one board pad for the deck element id `src` */
    function pad(it) {
      const b = mk('button', 'bd-b ' + (it.kind === 'sw' ? 'bd-sw' : 'bd-tap') + ' bd-w' + (it.w || 1) + (it.big ? ' bd-big' : '') + (it.key || it.gk ? ' bd-hask' : ''), it.id); b.type = 'button';
      b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = it.label;
      b.insertAdjacentHTML('afterbegin', icon(it.label + ' ' + it.src)); b.classList.add('bd-ico'); b.setAttribute('aria-label', it.label);
      const kl = it.key || (it.gk && G[it.gk] ? G[it.gk].replace('Ctrl+Alt+', '^') : '');
      if (kl) { const k = mk('span', 'bd-k'); k.textContent = kl; k.title = it.gk && G[it.gk] ? G[it.gk] + ' works from any window (LIVE Link)' : 'This window: ' + kl; b.appendChild(k); }
      b.addEventListener('click', () => { if (press($(it.src))) after(); });
      pads.push({ b, src: it.src, rule: it.lit, label: it.label, why: it.why || '' });
      return b;
    }
    // the pad icons (owner 12-09: "if it's too hard to read ... just do like an icon"): one stroke glyph per kind,
    // matched on the pad's own name, so a pad the deck adds later still gets one (the spark is the fallback)
    const ICONS = [
      [/mouth|chomp|bite|eat/i, '<path d="M3 9c3-4 15-4 18 0-3 7-15 7-18 0z"/><path d="M7 9.5l1.5 2 1.5-2 1.5 2 1.5-2 1.5 2 1.5-2"/>'],
      [/hyper|beam|laser/i, '<circle cx="5" cy="12" r="3"/><path d="M8 10.5h13M8 13.5h13M17 8l4 4-4 4"/>'],
      [/swat|slap|punch|hit/i, '<path d="M7 20v-7l-2-3 1.5-1.5L9 11V5a1.5 1.5 0 013 0v5-6a1.5 1.5 0 013 0v6-4a1.5 1.5 0 013 0v9c0 3-2 5-5 5H9z"/>'],
      [/blast|boom|bomb|nova|explo/i, '<path d="M12 2l2 6 6-2-4 5 6 3-7 1 1 7-4-5-4 5 1-7-7-1 6-3-4-5 6 2z"/>'],
      [/goo|slime|\btar\b|drip/i, '<path d="M4 4h16v5c0 2-2 2-2 4s-2 3-2 1-2-2-2 0v5c0 2-3 2-3 0v-7c0-2-2-2-2 0s-3 2-3-1V4z"/>'],
      [/fire|flame|burn/i, '<path d="M12 22c-4 0-7-3-7-7 0-5 5-7 4-12 3 2 5 5 5 8 1-1 2-3 2-4 2 2 3 5 3 8 0 4-3 7-7 7z"/>'],
      [/melt/i, '<path d="M4 8c0-3 16-3 16 0v3c0 2-2 2-2 4s-2 2-2 0-2-2-2 1v3c0 2-3 2-3 0v-4c0-2-2-2-2 0s-3 1-3-1z"/>'],
      [/crack|break|shatter/i, '<path d="M12 2l-2 6 4 3-3 4 2 3-1 4M10 8L5 10M14 11l5-1M11 15l-5 2"/>'],
      [/galaxy|spin|orbit/i, '<circle cx="12" cy="12" r="2"/><path d="M12 4c5 0 8 3 8 6M12 20c-5 0-8-3-8-6M4 9c1-3 4-5 8-5M20 15c-1 3-4 5-8 5"/>'],
      [/shake|wobble|quake/i, '<path d="M3 12h3l2-5 3 10 3-10 2 5h5"/>'],
      [/vis|viz|bars?\b|ridges|helix|orb\b/i, '<path d="M5 20V10M9 20V4M13 20v-8M17 20V7M21 20v-4"/>'],
      [/worm|journey|portal|black hole|vortex/i, '<path d="M12 12m-1 0a1 1 0 102 0 3 3 0 00-5 0 5 5 0 009 0 7 7 0 00-13 0 9 9 0 0017 0"/>'],
      [/ember/i, '<path d="M12 21c-3 0-5-2-5-5 0-4 4-5 3-9 2 1 4 4 4 6 1-1 1-2 1-3 2 2 2 4 2 6 0 3-2 5-5 5z"/>'],
      [/chrome|metal/i, '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 016.9 4H12M5.1 8L8.5 14M12 20l3.5-6"/>'],
      [/camera|cam\b/i, '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'],
      [/shuffle|random|surprise/i, '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>'],
      [/hand/i, '<path d="M7 20v-7l-2-3 1.5-1.5L9 11V5a1.5 1.5 0 013 0v5-6a1.5 1.5 0 013 0v6-4a1.5 1.5 0 013 0v9c0 3-2 5-5 5H9z"/>'],
      [/fight|boss|turret|missile|gift/i, '<path d="M4 20l6-6M14 10l6-6M14 4h6v6M7 13l4 4M3 21l2-2"/>'],
      [/music|song|beat/i, '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'],
      [/vote|poll/i, '<path d="M4 4h16v16H4z"/><path d="M8 12l3 3 5-6"/>'],
      [/roll call|rollcall/i, '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>'],
      [/chat|puppet|comment/i, '<path d="M4 5h16v11H9l-5 4z"/>'],
      [/count|timer|min\b|clock/i, '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>'],
      [/transform|morph/i, '<path d="M4 12a8 8 0 0114-5M20 12a8 8 0 01-14 5M18 3v4h-4M6 21v-4h4"/>'],
      [/sign/i, '<path d="M4 4h16v10H4zM12 14v7M8 21h8"/>'],
      [/overlay|layer/i, '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>'],
      [/fade|volume|vol\b/i, '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6"/>'],
      [/strobe|flash|light/i, '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
      [/key/i, '<path d="M14 10a4 4 0 11-1.2-2.8L21 15v3h-3v-2h-2v-2"/>'],
      [/reset|clear/i, '<path d="M4 12a8 8 0 108-8H7M7 1v6h6"/>'],
      [/spark|star|shine/i, '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>'],
    ];
    function icon(name) {
      const hit = ICONS.find(([re]) => re.test(name || ''));
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (hit ? hit[1] : ICONS[ICONS.length - 1][1]) + '</svg>';
    }
    /** a hold pad mirrored from a deck pad element (moves, hyper beam) or a tap pad (attacks) */
    function holdPad(el, hold) {
      const b = mk('button', 'bd-b bd-hask ' + (hold ? 'bd-sw' : 'bd-tap')); b.type = 'button';
      b.innerHTML = '<b></b><small></small>';
      const nameEl = el.querySelector('b'); const nm = (nameEl ? nameEl.textContent : el.textContent).trim(); b.firstChild.textContent = nm;
      b.insertAdjacentHTML('afterbegin', icon(nm + ' ' + (el.dataset.atk || el.dataset.move || '')));
      b.setAttribute('aria-label', nm);
      const wk = el.querySelector('[data-wk]'); const k = mk('span', 'bd-k'); b.appendChild(k);
      if (hold) {
        let held = false;
        b.addEventListener('pointerdown', (e) => { if (e.button || b.disabled) return; try { b.setPointerCapture(e.pointerId); } catch (err) { /* none */ } held = down(el); C(b, 'bd-down', held); after(); });
        const let_ = () => { if (!held) return; held = false; up(el); C(b, 'bd-down', false); after(); };
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, let_);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !held) { e.preventDefault(); held = down(el); C(b, 'bd-down', held); } });
        b.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); let_(); } });
        window.addEventListener('blur', let_);
      } else {
        b.addEventListener('click', () => {
          // a tap attack: the deck pad's own click (it fires on click)
          if (press(el)) { b.classList.remove('bd-flash'); void b.offsetWidth; b.classList.add('bd-flash'); after(); }
        });
      }
      mirrors.push(() => {
        const off = offOf(el); b.disabled = off; A(b, 'title', off ? whyOf(el) : (el.title || ''));
        C(b, 'bd-lit', litOf(el)); sub(b.querySelector('small'), subOf(el)); T(k, wk ? wk.textContent : ''); k.hidden = !(wk && wk.textContent);
      });
      return b;
    }
    /** a row of chips mirrored from the deck row `it.src` (children buttons; a click = the deck chip's click) */
    function chips(it) {
      const box = mk('div', 'bd-chips bd-w' + (it.w || 4) + (it.compact ? ' bd-compact' : '') + (it.thumbs ? ' bd-pics' : ''), it.id);
      let sig = '';
      function rebuild(src) {
        box.textContent = '';
        for (const c of src.children) {
          if (c.tagName !== 'BUTTON' || c.classList.contains('more')) continue;
          const ch = mk('button', 'bd-chip'); ch.type = 'button';
          const lab = (c.querySelector('span') || c).textContent.trim() || c.title || '';
          ch.textContent = lab; ch.title = c.title || lab;
          const id = c.dataset.style !== undefined ? c.dataset.style : c.dataset.face !== undefined ? c.dataset.face : '';
          const pic = it.thumbs && c.dataset.style !== undefined ? thumb('style', id) : '';
          if (pic) ch.style.backgroundImage = 'url("' + pic + '")';
          else if (c.dataset.theme || c.dataset.hex) { const bg = c.style.background || c.style.backgroundColor; if (bg) { ch.style.background = bg; ch.classList.add(c.dataset.hex ? 'bd-swatch' : 'bd-theme'); } }
          ch.addEventListener('click', () => { if (press(c)) after(); });
          ch._src = c; box.appendChild(ch);
        }
      }
      mirrors.push(() => {
        const src = $(it.src); if (!src) { box.hidden = true; return; }
        box.hidden = false;
        const s = Array.from(src.children).map((c) => c.textContent + (c.dataset.style || c.dataset.face || c.dataset.bg || '')).join('|');
        if (s !== sig) { sig = s; rebuild(src); }
        for (const ch of box.children) { const c = ch._src; const off = offOf(c); ch.disabled = off; C(ch, 'bd-lit', litOf(c)); A(ch, 'title', off ? whyOf(c) || c.title : (c.title || ch.textContent)); }
      });
      return box;
    }
    function range(it) {
      const w = mk('label', 'bd-range bd-w' + (it.w || 2), it.id);
      const sp = mk('span'); sp.textContent = it.label; const inp = mk('input'); inp.type = 'range'; inp.setAttribute('aria-label', it.label); const out = mk('output');
      w.appendChild(sp); w.appendChild(inp); w.appendChild(out);
      const send = (ev) => { const s = $(it.src); if (!s || s.disabled) return; s.value = inp.value; s.dispatchEvent(new Event(ev, { bubbles: true })); after(); };
      inp.addEventListener('input', () => { out.textContent = inp.value; send('input'); });
      inp.addEventListener('change', () => send('change'));
      let busy = false; inp.addEventListener('pointerdown', () => { busy = true; }); window.addEventListener('pointerup', () => { busy = false; });
      mirrors.push(() => {
        const s = $(it.src); if (!s) { w.hidden = true; return; } w.hidden = false;
        for (const a of ['min', 'max', 'step']) if (s.getAttribute(a) !== null && inp.getAttribute(a) !== s.getAttribute(a)) inp.setAttribute(a, s.getAttribute(a));
        if (!busy && document.activeElement !== inp && inp.value !== s.value) inp.value = s.value;
        T(out, inp.value); inp.disabled = s.disabled; A(w, 'title', s.disabled ? whyOf(s.closest('label') || s) : (s.closest('[title]') || s).title || '');
      });
      return w;
    }
    function select(it) {
      const sel = mk('select', 'bd-w' + (it.w || 2), it.id); sel.setAttribute('aria-label', it.label);
      let sig = '';
      sel.addEventListener('change', () => { const s = $(it.src); if (!s || s.disabled) return; s.value = sel.value; s.dispatchEvent(new Event('change', { bubbles: true })); after(); });
      mirrors.push(() => {
        const s = $(it.src); if (!s) { sel.hidden = true; return; } sel.hidden = false;
        const g = Array.from(s.options).map((o) => o.value + '=' + o.text).join('|');
        if (g !== sig) { sig = g; sel.textContent = ''; for (const o of s.options) { const n = mk('option'); n.value = o.value; n.textContent = o.text; sel.appendChild(n); } }
        if (document.activeElement !== sel && sel.value !== s.value) sel.value = s.value;
        sel.disabled = s.disabled; A(sel, 'title', s.title || it.label);
      });
      return sel;
    }
    function text(it) {
      const inp = mk('input', 'bd-text bd-w' + (it.w || 2), it.id); inp.type = 'text'; inp.setAttribute('aria-label', it.label); inp.placeholder = it.label;
      inp.addEventListener('input', () => { const s = $(it.src); if (!s || s.disabled) return; s.value = inp.value; s.dispatchEvent(new Event('input', { bubbles: true })); });
      // Enter / leaving the box = the deck box's own change (the roll call minutes commit on change)
      inp.addEventListener('change', () => { const s = $(it.src); if (!s || s.disabled) return; s.value = inp.value; s.dispatchEvent(new Event('change', { bubbles: true })); after(); });
      mirrors.push(() => { const s = $(it.src); if (!s) { inp.hidden = true; return; } inp.hidden = false; if (s.maxLength > 0) inp.maxLength = s.maxLength; if (document.activeElement !== inp && inp.value !== s.value) inp.value = s.value; inp.disabled = s.disabled; A(inp, 'title', s.placeholder || it.label); });
      return inp;
    }
    function step(it) {
      const w = mk('div', 'bd-step bd-w' + (it.w || 1), it.id);
      const dn = mk('button'); dn.type = 'button'; dn.textContent = '-'; dn.title = 'One minute less';
      const n = mk('b'); n.innerHTML = '<span></span><small>min</small>';
      const upb = mk('button'); upb.type = 'button'; upb.textContent = '+'; upb.title = 'One minute more';
      dn.addEventListener('click', () => { if (press($(it.down))) after(); }); upb.addEventListener('click', () => { if (press($(it.up))) after(); });
      w.appendChild(dn); w.appendChild(n); w.appendChild(upb);
      mirrors.push(() => { const s = $(it.src); T(n.firstChild, s ? s.textContent.trim() : '-'); dn.disabled = offOf($(it.down)); upb.disabled = offOf($(it.up)); });
      return w;
    }
    function readout(it) {
      const r = mk('div', 'bd-read bd-w' + (it.w || 1), it.id);
      mirrors.push(() => { const s = $(it.src); const t = s && !s.hidden ? s.textContent.trim() : ''; T(r, t || '--:--'); });
      return r;
    }
    function pickTile(it) {
      const b = mk('button', 'bd-pick bd-w4', it.id); b.type = 'button';
      b.innerHTML = '<span><u></u><b></b></span><em>Pick</em>'; b.querySelector('u').textContent = it.label + ' on now';
      b.addEventListener('click', () => openPicker(it.which));
      mirrors.push(() => {
        const cur = nowOf(it.which);
        T(b.querySelector('b'), cur.name || '-');
        const bg = cur.pic ? 'url("' + cur.pic + '")' : '';
        if (b.style.backgroundImage !== bg && !(bg === '' && !b.style.backgroundImage)) b.style.backgroundImage = bg;
        A(b, 'title', 'On stream now: ' + (cur.name || '-') + '. Click: see every ' + (it.which === 'worlds' ? 'world' : 'look') + ' big, with pictures.');
      });
      return b;
    }
    /** the look / world on stream now: { name, pic } (from the deck's lit tile) */
    function nowOf(which) {
      if (which === 'worlds') {
        const on = document.querySelector('#dkBgs .on');
        return on ? { name: on.title || on.textContent.trim(), pic: thumb('bg', on.dataset.bg) } : { name: '', pic: '' };
      }
      const on = document.querySelector('#dkFaces .on');
      const who = document.querySelector('#dkChars .on');
      if (!on) return { name: who ? who.textContent.trim() : '', pic: '' };
      return { name: (who ? who.textContent.trim() + ' · ' : '') + (on.title || on.textContent.trim()), pic: on.dataset.style !== undefined ? thumb('style', on.dataset.style) : '' };
    }

    // ---------------------------------------------------------------- the top bar
    const top = mk('header', 'bd-top');
    const brand = mk('div', 'bd-brand'); brand.innerHTML = '<b>Show board</b><small>ReactivVibe</small>'; top.appendChild(brand);
    const power = mk('button', 'bd-power', 'bdPower'); power.type = 'button'; power.innerHTML = '<span>OFF</span><small>Avatar · Space</small>';
    power.addEventListener('click', () => { if (press($('dkPower'))) after(); });
    top.appendChild(power);
    const chars = mk('div', 'bd-chars', 'bdChars');
    for (const c of ['ryo', 'melanie', 'mask']) {
      const b = mk('button', 'bd-b bd-sw'); b.type = 'button'; b.dataset.c = c; b.innerHTML = '<b></b>';
      b.firstChild.textContent = c === 'ryo' ? 'Ryo' : c === 'melanie' ? 'Melanie' : 'Mask';
      b.addEventListener('click', () => { if (press(document.querySelector('#dkChars [data-c="' + c + '"]'))) after(); });
      chars.appendChild(b);
    }
    top.appendChild(chars);
    const now = mk('div', 'bd-now');
    const nowLook = mk('button', 'bd-nowtile', 'bdNowLook'), nowWorld = mk('button', 'bd-nowtile', 'bdNowWorld');
    for (const [b, lab, which] of [[nowLook, 'Look', 'looks'], [nowWorld, 'World', 'worlds']]) {
      b.type = 'button'; b.innerHTML = '<u></u><b></b>'; b.firstChild.textContent = lab; b.addEventListener('click', () => openPicker(which)); now.appendChild(b);
      b.style.setProperty('--tone', which === 'worlds' ? '#ff7a2e' : '#ff3b57');
    }
    top.appendChild(now);
    const status = mk('div', 'bd-status', 'bdStatus');
    // the status labels are icons (owner 12-09: an icon, not a squeezed word); the name is the tooltip, the value gets the room
    const STI = {
      Link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>',
      'On air': '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M5 5a10 10 0 000 14M19 5a10 10 0 010 14"/>',
      Eat: '<path d="M3 10c3-4 15-4 18 0-3 7-15 7-18 0z"/><path d="M7 10.5l1.5 2 1.5-2 1.5 2 1.5-2 1.5 2 1.5-2"/>',
      Track: '<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><circle cx="12" cy="11" r="3"/><path d="M7.5 18a5 5 0 019 0"/>',
      Music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
      OBS: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
      Sounds: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/>',
      FPS: '<path d="M4 16a8 8 0 1116 0"/><path d="M12 16l4-5"/>',
    };
    const ST = [['dkStLink', 'Link'], ['dkStSong', 'On air'], ['dkStEat', 'Eat'], ['dkStTrack', 'Track'], ['dkStMusic', 'Music'], ['dkStObs', 'OBS'], ['', 'Sounds'], ['dkStFps', 'FPS']];
    const stEls = [];
    // a status value is one line that never ends in dots and never moves: too long, it keeps its leading whole words
    // ("Linked to your studio" -> "Linked"); a single word that still does not fit leaves just the icon and its light.
    // The full text is always the tooltip.
    function stText(s, t) {
      const b = s.children[2], sp = b.firstChild; if (s.dataset.t === t) return; s.dataset.t = t;
      C(s, 'bd-ionly', false); sp.textContent = t;
      const fits = () => sp.offsetWidth <= b.clientWidth + 0.5;
      if (!fits()) { const w = t.split(/\s+/); while (w.length > 1 && !fits()) { w.pop(); sp.textContent = w.join(' ').replace(/[\s,:;(\u00b7-]+$/, ''); } }
      if (!fits()) C(s, 'bd-ionly', true);
      A(s, 'aria-label', s.dataset.name + ': ' + t);
    }
    for (const [id, lab] of ST) {
      const s = mk('div', 'bd-st'); s.dataset.name = lab; s.title = lab;
      s.innerHTML = '<i></i><u><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + STI[lab] + '</svg></u><b><span></span></b>';
      status.appendChild(s); stEls.push([id, s]);
    }
    top.appendChild(status);
    const tools = mk('div', 'bd-tools');
    const keysB = mk('button', '', 'bdKeys'); keysB.type = 'button'; keysB.textContent = 'Keys ?'; keysB.title = 'Every key and what it does';
    const resetB = mk('button', '', 'bdReset'); resetB.type = 'button'; resetB.textContent = 'Reset show'; resetB.title = 'Puts the show back to its default. Click twice (it asks first).';
    const deckB = mk('button', '', 'bdDeck'); deckB.type = 'button'; deckB.textContent = 'Tabs view'; deckB.title = 'The deck with its six tabs (the board comes back with the button on top)';
    const setB = mk('button', 'bd-set', 'bdSettings'); setB.type = 'button'; setB.textContent = 'Settings'; setB.title = 'Set-once settings: camera, OBS, gifts, keys, colours, sign files';
    const scB = mk('button', 'bd-scenes', 'bdScenes'); scB.type = 'button'; scB.innerHTML = 'Scenes <kbd>F8</kbd>'; scB.title = 'Save a whole setup and fire it with one key (Shift+1..8)';
    scB.addEventListener('click', () => openArea('scenes'));
    for (const b of [scB, keysB, resetB, deckB, setB]) tools.appendChild(b);
    top.appendChild(tools);
    root.appendChild(top);

    // ---------------------------------------------------------------- the groups
    const grid = mk('div', 'bd-grid', 'bdGrid');
    for (const g of B.GROUPS) {
      const sec = mk('section', 'bd-grp', 'bdGrp-' + g.id); sec.dataset.tone = g.tone;
      sec.innerHTML = '<div class="bd-h"><b></b><small></small></div>'; sec.querySelector('b').textContent = g.title; sec.querySelector('small').textContent = g.sub;
      const cells = mk('div', 'bd-cells');
      buildItems(g.items, cells, '');
      sec.appendChild(cells); grid.appendChild(sec);
    }
    /** the items of a group into `cells`; `sfx` = '' on the board, 'Deep' on an area page (ids stay unique) */
    function buildItems(list, cells, sfx) {
      for (const it0 of list) {
        const it = sfx ? Object.assign({}, it0, { id: it0.id + sfx }) : it0;
        guard('item ' + it.id, () => {
          let el = null; const before = cells.lastChild;
          if (it.t === 'btn') el = pad(it);
          else if (it.t === 'chips') { const cap = mk('div', 'bd-cap'); cap.textContent = it.label; cells.appendChild(cap); el = chips(it); }
          else if (it.t === 'range') el = range(it);
          else if (it.t === 'select') el = select(it);
          else if (it.t === 'text') el = text(it);
          else if (it.t === 'step') el = step(it);
          else if (it.t === 'read') el = readout(it);
          else if (it.t === 'pick') el = pickTile(it);
          else if (it.t === 'atk' || it.t === 'moves') {
            const cap = mk('div', 'bd-cap'); cap.textContent = it.label; cells.appendChild(cap);
            el = mk('div', 'bd-pads bd-w4' + (it.t === 'atk' ? ' bd-one' : ''), it.id);
            const src = $(it.src);
            const kids = src ? Array.from(src.querySelectorAll(it.t === 'atk' ? '[data-atk]' : ':scope > [data-move]')) : [];
            for (const k of kids) el.appendChild(holdPad(k, it.t === 'moves' || (D && D.ATTACKS && (D.ATTACKS.find((a) => a.name === k.dataset.atk) || {}).kind === 'hold')));
            if (!kids.length) { const p = mk('div', 'bd-cap'); p.textContent = 'Not in this build.'; el.appendChild(p); }
          }
          if (el) cells.appendChild(el);
          if (el && it.opt) {
            // the item and its caption show only once the deck control exists (it arrives with another Dec 9 merge)
            const mine = []; for (let n = before ? before.nextSibling : cells.firstChild; n; n = n.nextSibling) mine.push(n);
            const vis = () => { const e = $(it.src); const has = !!e && !e.hidden; for (const n of mine) n.hidden = !has; };
            vis(); mirrors.push(vis);
          }
        });
      }
    }

    // ---------------------------------------------------------------- the soundboard
    const sfxSec = mk('section', 'bd-grp', 'bdGrp-sounds'); sfxSec.dataset.tone = 'toxic';
    sfxSec.innerHTML = '<div class="bd-h"><b>Sounds</b><small>our own · goes to the stream</small></div>';
    const sc = mk('div', 'bd-cells');
    const sfxTop = mk('div', 'bd-sfxtop');
    const vol = mk('label', 'bd-range'); vol.innerHTML = '<span>Volume</span><input type="range" min="0" max="100" step="1" aria-label="Sound volume"><output></output>';
    const volIn = vol.querySelector('input'), volOut = vol.querySelector('output');
    volIn.value = String(Math.round(pref.vol * 100)); volOut.textContent = volIn.value;
    volIn.addEventListener('input', () => { pref.vol = Number(volIn.value) / 100; volOut.textContent = volIn.value; savePref(); });
    const keysSw = mk('button', 'bd-keysw', 'bdSfxKeys'); keysSw.type = 'button'; keysSw.title = 'Keys 1-0 play the ten pinned sounds (never while you type; a key the show already uses stays the show\'s)';
    keysSw.addEventListener('click', () => { pref.keys = !pref.keys; savePref(); paintKeys(); });
    const stopB = mk('button', 'bd-stop', 'bdSfxStop'); stopB.type = 'button'; stopB.textContent = 'Stop all'; stopB.title = 'Stops every sound now (Esc on the board)';
    stopB.addEventListener('click', () => stopAll());
    sfxTop.appendChild(vol); sfxTop.appendChild(keysSw); sfxTop.appendChild(stopB);
    sc.appendChild(sfxTop);
    const pinCap = mk('div', 'bd-cap'); pinCap.textContent = 'Pinned · keys 1-0 · tap the star to pin'; sc.appendChild(pinCap);
    const pinRow = mk('div', 'bd-pins', 'bdPins'); sc.appendChild(pinRow);
    const sfxBtns = new Map();      // id -> [buttons]
    function sfxButton(id, slot) {
      const s = B.soundOf(id);
      const b = mk('button', 'bd-sfx'); b.type = 'button'; b.dataset.sfx = id; b.style.setProperty('--dur', (s ? s.dur : 2) + 's');
      b.innerHTML = (slot >= 0 ? '<kbd></kbd>' : '') + '<span></span>' + (slot < 0 ? '<button type="button" class="bd-pin" title="Pin to keys 1-0">&#9733;</button>' : '') + '<i></i>';
      if (slot >= 0) b.querySelector('kbd').textContent = B.PIN_KEYS[slot];
      b.querySelector('span').textContent = s ? s.label : id;
      b.title = (s ? s.label : id) + (slot >= 0 ? ' (key ' + B.PIN_KEYS[slot] + ')' : '');
      b.addEventListener('click', (e) => {
        if (e.target.classList.contains('bd-pin')) { e.stopPropagation(); pref.pins = B.togglePin(pref.pins, id); savePref(); buildPins(); paintPins(); return; }
        playSfx(id);
      });
      if (!sfxBtns.has(id)) sfxBtns.set(id, []);
      sfxBtns.get(id).push(b);
      return b;
    }
    function buildPins() {
      for (const [id, list] of sfxBtns) sfxBtns.set(id, list.filter((b) => !pinRow.contains(b)));
      pinRow.textContent = '';
      pref.pins.forEach((id, i) => {
        if (id) pinRow.appendChild(sfxButton(id, i));
        else { const e = mk('button', 'bd-sfx bd-empty'); e.type = 'button'; e.disabled = true; e.innerHTML = '<kbd></kbd><span>empty</span>'; e.querySelector('kbd').textContent = B.PIN_KEYS[i]; pinRow.appendChild(e); }
      });
    }
    function paintPins() { for (const b of sc.querySelectorAll('.bd-pin')) { const id = b.closest('[data-sfx]').dataset.sfx; const on = pref.pins.includes(id); C(b, 'bd-pinned', on); b.title = on ? 'Unpin (frees its key)' : 'Pin to keys 1-0'; } }
    function paintKeys() { keysSw.textContent = pref.keys ? 'Keys 1-0 on' : 'Keys off'; C(keysSw, 'bd-lit', pref.keys); }
    for (const [cat, label] of B.SOUND_CATS) {
      const box = mk('div', 'bd-sfxcat'); const cap = mk('div', 'bd-cap'); cap.textContent = label; box.appendChild(cap);
      for (const s of B.SOUNDS) if (s.cat === cat) box.appendChild(sfxButton(s.id, -1));
      sc.appendChild(box);
    }
    buildPins(); paintPins(); paintKeys();
    sfxSec.appendChild(sc); grid.appendChild(sfxSec);
    root.appendChild(grid);

    // the window's own sentence (the deck's ticker), and the sound line
    const foot = mk('div', 'bd-foot', 'bdFoot'); foot.innerHTML = '<b>Board</b><span></span><em></em>'; root.appendChild(foot);
    let sayText = '', sayUntil = 0;
    const say = (t) => { sayText = t; sayUntil = performance.now() + 3500; };

    // ---------------------------------------------------------------- the sounds: the relay to the avatar page
    // its own socket (the same address and cookie as the window's; the relay takes it as the window's page). Nothing is
    // sent while it is closed (a sound played late would land in the wrong moment).
    let sock = null, sockRetry = null, sfxN = Date.now() % 100000;
    const rate = B.rateNew();
    function connect() {
      sockRetry = null;
      try { sock = new WebSocket('ws://' + location.host + '/ws'); } catch (e) { sock = null; sockRetry = setTimeout(connect, 2000); return; }
      sock.onclose = () => { sock = null; if (!sockRetry) sockRetry = setTimeout(connect, 1500); };
      sock.onerror = () => { try { sock && sock.close(); } catch (e) { /* closing */ } };
      sock.onmessage = () => { /* the board only sends */ };
      sock.onopen = () => { try { if (window.VTFxTune && window.VTFxTune.version() > 0) sendTune(); } catch (e) { /* the fine controls wait for the next move */ } };
    }
    const sendSfx = (m) => { if (!m || !sock || sock.readyState !== 1) return false; sock.send(JSON.stringify(m)); return true; };
    const avatarAlive = () => vt.st && performance.now() - vt.st.ackAt < 4000;
    function playSfx(id) {
      const s = B.soundOf(id); if (!s) return false;
      if (!B.rateOk(rate, performance.now())) { say('Easy: ' + B.MAX_PER_S + ' sounds a second at most.'); return false; }
      const ok = sendSfx(B.playMessage(id, pref.vol, ++sfxN));
      if (!ok) { say('Sound not sent: the window is not linked to the avatar page yet.'); return false; }
      for (const b of sfxBtns.get(id) || []) { b.classList.remove('bd-play'); void b.offsetWidth; b.classList.add('bd-play'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('bd-play'), s.dur * 1000 + 80); }
      say(avatarAlive() ? s.label + ' → stream' : s.label + ': sent, but the avatar page is not answering (is it in OBS?)');
      return true;
    }
    function stopAll() {
      sendSfx(B.stopMessage());
      for (const list of sfxBtns.values()) for (const b of list) { clearTimeout(b._t); b.classList.remove('bd-play'); }
      say('Every sound stopped.');
    }
    // keys 1-0: the ten pinned sounds (capture phase: before the window's own keys; only when nothing else wants the key)
    window.addEventListener('keydown', (e) => {
      if (!html.classList.contains('bd-on') || html.classList.contains('bd-away') || e.defaultPrevented) return;
      const typing = K && typeof K.typingIn === 'function' ? K.typingIn(e.target) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
      if (e.code === 'Escape' && !typing && pickBox.hidden && deep.hidden) { stopAll(); return; }
      const taken = L && typeof L.keyAction === 'function' ? L.keyAction(S.v8Keys, e.code) : '';
      const slot = B.hotkeySlot({ code: e.code, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey, repeat: e.repeat, typing,
        keyWait: !!(vt.v8 && vt.v8.keyWait), on: pref.keys, mask: !!S.mask, taken });
      if (slot < 0 || !pref.pins[slot]) return;
      e.preventDefault(); e.stopImmediatePropagation();
      playSfx(pref.pins[slot]);
    }, true);

    // ---------------------------------------------------------------- the big picker
    const pickBox = mk('div', '', 'bdPick'); pickBox.hidden = true; pickBox.setAttribute('role', 'dialog');
    pickBox.innerHTML = '<div class="bp-box"><div class="bp-head"><b></b><small></small><button type="button" id="bdPickClose">Close · Esc</button></div><div class="bp-body"></div></div>';
    const pickBody = pickBox.querySelector('.bp-body');
    let pickWhich = '';
    pickBox.addEventListener('click', (e) => { if (e.target === pickBox) closePicker(); });
    pickBox.querySelector('#bdPickClose').addEventListener('click', closePicker);
    function openPicker(which) {
      const P = B.PICKER[which]; if (!P) return;
      pickWhich = which; pickBody.textContent = '';
      pickBox.querySelector('b').textContent = P.title;
      pickBox.querySelector('small').textContent = 'One click puts it on stream. The one on now is lit.';
      for (const [title, srcId, , kind] of P.rows) {
        const src = $(srcId); if (!src) continue;
        const kids = Array.from(src.children).filter((c) => c.tagName === 'BUTTON' && !c.classList.contains('more'));
        if (!kids.length) continue;
        const sec = mk('div', 'bp-sec'); const u = mk('u'); u.textContent = title; sec.appendChild(u);
        const tiles = mk('div', 'bp-tiles' + (kind ? '' : ' small'));
        for (const c of kids) {
          const t = mk('button', 'bp-t'); t.type = 'button';
          const name = (c.querySelector('span') || c).textContent.trim() || c.title || '';
          t.innerHTML = '<span></span>'; t.firstChild.textContent = name; t.title = c.title || name;
          const id = kind === 'bg' ? c.dataset.bg : c.dataset.style;
          const pic = kind && id !== undefined ? thumb(kind, id) : '';
          if (pic) t.style.backgroundImage = 'url("' + pic + '")';
          else if (c.dataset.hex || c.dataset.theme) { const bg = c.style.background || c.style.backgroundColor; if (bg) t.style.background = bg; if (c.dataset.hex) { t.classList.add('bp-sw'); t.firstChild.textContent = ''; } }
          t._src = c;
          t.addEventListener('click', () => { if (press(c)) { after(); paintPicker(); setTimeout(closePicker, 260); } });
          tiles.appendChild(t);
        }
        sec.appendChild(tiles); pickBody.appendChild(sec);
      }
      paintPicker();
      pickBox.hidden = false;
      const first = pickBody.querySelector('.bp-t.bd-lit') || pickBody.querySelector('.bp-t'); if (first) first.focus();
    }
    function paintPicker() { for (const t of pickBody.querySelectorAll('.bp-t')) { const c = t._src; C(t, 'bd-lit', litOf(c)); t.disabled = offOf(c); if (t.disabled) t.title = whyOf(c) || t.title; } }
    function closePicker() { pickBox.hidden = true; pickWhich = ''; }
    window.addEventListener('keydown', (e) => { if (!pickBox.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePicker(); } }, true);

    // ---------------------------------------------------------------- the area pages (owner 12-09: "go in more in depth")
    // One click on a group's title (or F1..F6) opens that area as a full page: every one of its controls at a big size, every
    // picture of its looks / worlds, and every set-once setting of that area (the drawer's own controls, mirrored here), so
    // nothing needs the Settings drawer mid-show. The board's top level stays the fast one-screen view.
    const AREAS = [
      { id: 'looks', key: 'F1', pick: 'looks', set: [['Mask colour', 'colourCard'], ['Colour wheel', 'wheelBox'], ['Colour follows the music', 'colourMusicBox']] },
      { id: 'worlds', key: 'F2', pick: 'worlds', set: [['Galaxy', 'galaxyCard'], ['Visualizer', 'vizBox'], ['Shuffle', 'shuffleCard'], ['Framing', 'placeCard'], ['Camera line-up', 'camAlignRow'], ['Camera', 'camBox']] },
      { id: 'boss', key: 'F3', set: [['Gift turret', 'mslCard'], ['Puppet show + fight', 'v8Card']] },
      { id: 'chat', key: 'F4', set: [['Votes · roll call · chat moves', 'v8Card'], ['Gift reactions', 'gifts'], ['Gift sounds', 'giftSounds'], ['Show keys', 'v8KeysBox'], ['Try it', 'tries']] },
      { id: 'show', key: 'F6', set: [['Mic', 'micDevice'], ['Mic level', 'dkMicSens'], ['Noise gate', 'dkMicGate'], ['Mic on / off', 'dkMicOn'], ['Opening + countdown', 'showCard'], ['Hype bar & Now Playing', 'hypeBarCard'], ['Show sign', 'signCard'], ['Sign colour key', 'signKeyBox'], ['Live overlay', 'overlayCard']] },
      { id: 'sounds', key: 'F7' },
      { id: 'scenes', key: 'F8', title: 'Scenes' },
    ];
    const deep = mk('div', '', 'bdDeep'); deep.hidden = true; deep.setAttribute('role', 'dialog');
    deep.innerHTML = '<div class="bdd-head"><nav class="bdd-tabs"></nav><button type="button" class="bdd-close">Back to the board · Esc</button></div><div class="bdd-body"></div>';
    const deepTabs = deep.querySelector('.bdd-tabs'), deepBody = deep.querySelector('.bdd-body');
    deep.querySelector('.bdd-close').addEventListener('click', () => closeArea());
    const pages = new Map();          // area id -> its page (built on first open, then kept: its mirrors stay registered once)
    let deepNow = '';
    for (const a of AREAS) {
      const g = B.GROUPS.find((x) => x.id === a.id);
      const t = mk('button', 'bdd-tab'); t.type = 'button'; t.dataset.area = a.id; t.dataset.tone = g ? g.tone : 'toxic';
      t.innerHTML = '<b></b><kbd></kbd>'; t.firstChild.textContent = g ? g.title : (a.title || 'Sounds'); t.lastChild.textContent = a.key;
      t.title = 'Open ' + t.firstChild.textContent + ' (' + a.key + ')';
      t.addEventListener('click', () => openArea(a.id)); deepTabs.appendChild(t);
    }
    /** the label a deck / drawer control shows (its own words, never invented) */
    function labelOf(el) {
      const own = (el.getAttribute('aria-label') || '').trim(); if (own) return own;
      const lab = el.closest('label'); if (lab && lab.textContent.trim() && el.tagName !== 'BUTTON') return lab.textContent.replace(/\s+/g, ' ').trim();
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim(); if (t) return t;
      return (el.title || el.placeholder || el.id || '').trim();
    }
    /** every control inside a drawer box, mirrored (a click / a value goes to the drawer's own control) */
    function proxyAll(box, into) {
      const els = box.matches('button, input, select, textarea') ? [box] : Array.from(box.querySelectorAll('button, input, select, textarea'));
      for (const el of els) {
        if (el.type === 'hidden' || el.type === 'file' || el.type === 'password') continue;    // the OBS password stays in the drawer
        let c = null;
        if (el.tagName === 'BUTTON') {
          c = mk('button', 'bd-b bd-tap bd-ico bdd-pad'); c.type = 'button'; c.innerHTML = icon(labelOf(el)) + '<b></b>'; c.lastChild.textContent = labelOf(el);
          c.addEventListener('click', () => { if (press(el)) after(); });
          mirrors.push(() => { c.hidden = el.hidden || !el.isConnected; c.disabled = offOf(el); C(c, 'bd-lit', litOf(el)); A(c, 'title', offOf(el) ? whyOf(el) : (el.title || labelOf(el))); });
        } else if (el.type === 'checkbox' || el.type === 'radio') {
          c = mk('button', 'bd-b bd-sw bd-ico bdd-pad'); c.type = 'button'; c.innerHTML = icon(labelOf(el)) + '<b></b>'; c.lastChild.textContent = labelOf(el);
          c.addEventListener('click', () => { if (el.disabled) return; el.click(); after(); });
          mirrors.push(() => { c.hidden = !el.isConnected; c.disabled = el.disabled; C(c, 'bd-lit', el.checked); });
        } else if (el.tagName === 'SELECT') {
          c = mk('label', 'bdd-field'); c.innerHTML = '<span></span><select></select>'; c.firstChild.textContent = labelOf(el);
          const sel = c.lastChild; let sig = '';
          sel.addEventListener('change', () => { el.value = sel.value; el.dispatchEvent(new Event('change', { bubbles: true })); after(); });
          mirrors.push(() => { const g = Array.from(el.options).map((o) => o.value + '=' + o.text).join('|'); if (g !== sig) { sig = g; sel.textContent = ''; for (const o of el.options) { const n = mk('option'); n.value = o.value; n.textContent = o.text; sel.appendChild(n); } } if (document.activeElement !== sel) sel.value = el.value; sel.disabled = el.disabled; });
        } else {
          c = mk('label', 'bdd-field'); c.innerHTML = '<span></span><input><output></output>'; c.firstChild.textContent = labelOf(el);
          const inp = c.children[1], out = c.children[2];
          for (const k of ['type', 'min', 'max', 'step', 'maxLength', 'placeholder', 'inputMode']) if (el[k] !== undefined && el[k] !== '' && el[k] !== -1) inp[k] = el[k];
          const ev = el.type === 'range' || el.type === 'color' ? 'input' : 'change';
          inp.addEventListener('input', () => { el.value = inp.value; el.dispatchEvent(new Event('input', { bubbles: true })); if (el.type === 'range') out.textContent = inp.value; });
          if (ev === 'change') inp.addEventListener('change', () => { el.value = inp.value; el.dispatchEvent(new Event('change', { bubbles: true })); after(); });
          mirrors.push(() => { if (document.activeElement !== inp && inp.value !== el.value) inp.value = el.value; inp.disabled = el.disabled; out.textContent = el.type === 'range' ? el.value : ''; });
        }
        into.appendChild(c);
      }
    }
    /** every picture of the looks / worlds, as on the big picker (one click = on stream; the page stays open) */
    function pictures(which, into) {
      const P = B.PICKER[which]; if (!P) return;
      for (const [title, srcId, , kind] of P.rows) {
        const src = $(srcId); if (!src) continue;
        const kids = Array.from(src.children).filter((c) => c.tagName === 'BUTTON' && !c.classList.contains('more')); if (!kids.length) continue;
        const sec = mk('div', 'bp-sec'); const u = mk('u'); u.textContent = title; sec.appendChild(u);
        const tiles = mk('div', 'bp-tiles' + (kind ? '' : ' small'));
        for (const c of kids) {
          const t = mk('button', 'bp-t'); t.type = 'button'; const name = (c.querySelector('span') || c).textContent.trim() || c.title || '';
          t.innerHTML = '<span></span>'; t.firstChild.textContent = name; t.title = c.title || name;
          const id = kind === 'bg' ? c.dataset.bg : c.dataset.style; const pic = kind && id !== undefined ? thumb(kind, id) : '';
          if (pic) t.style.backgroundImage = 'url("' + pic + '")';
          else if (c.dataset.hex || c.dataset.theme) { const bg = c.style.background || c.style.backgroundColor; if (bg) t.style.background = bg; if (c.dataset.hex) { t.classList.add('bp-sw'); t.firstChild.textContent = ''; } }
          t.addEventListener('click', () => { if (press(c)) after(); });
          mirrors.push(() => { C(t, 'bd-lit', litOf(c)); t.disabled = offOf(c); });
          tiles.appendChild(t);
        }
        sec.appendChild(tiles); into.appendChild(sec);
      }
    }
    // ---------------------------------------------------------------- fine controls (owner 12-09: per-effect strength, size, speed, colour)
    // js/v9/fx-tune.js holds them; every slider starts at today's look (100 %, the effect's own colour) and nothing changes until one
    // moves. They are kept in this window (localStorage) and sent on the relay as { t: 'v9-fxtune', tune } (the avatar page's effects
    // read them while they draw; server.js keeps the newest one for a page that loads again). Boss page: the attacks; Chat · Moves: the
    // moves; Show: the transforms. A double click on a slider puts it back to 100 %.
    const FT = window.VTFxTune || null;
    const FINE = { boss: ['boss', 'Attacks'], chat: ['moves', 'Moves'], show: ['transform', 'Transforms'] };
    if (FT) { try { FT.apply(JSON.parse(localStorage.getItem(FT.KEY) || '{}')); } catch (e) { FT.apply({}); } }
    const fineSync = [];
    function sendTune() { if (!FT) return false; const snap = FT.snapshot(); try { localStorage.setItem(FT.KEY, JSON.stringify(snap)); } catch (e) { /* full */ } return sendSfx({ t: FT.MSG, tune: snap }); }
    function finePage(group, title) {
      const sec = mk('section', 'bdd-sec bdd-fine'); sec.innerHTML = '<h3></h3>'; sec.firstChild.textContent = 'Fine controls · ' + title + ' · strength, size, speed, colour';
      const grid3 = mk('div', 'bdd-set');
      for (const e of FT.EFFECTS.filter((x) => x.group === group)) {
        const box = mk('div', 'bdd-box'); box.dataset.fx = e.id; const u = mk('u'); u.textContent = e.label; box.appendChild(u);
        for (const p of e.params) {
          if (p === 'colour') {
            const f = mk('label', 'bdd-field bdd-col'); f.innerHTML = '<span>Colour</span><input type="color"><button type="button" class="bd-b bdd-own"><b>Own</b></button>';
            const inp = f.children[1], own = f.children[2]; inp.setAttribute('aria-label', e.label + ' colour'); own.title = 'Lit = the effect\'s own colour. Pick a colour to change it; press this to go back to its own.';
            const paint = () => { const c = FT.get(e.id).colour; C(own, 'bd-lit', !c); if (document.activeElement !== inp) inp.value = c || '#c8102e'; };
            inp.addEventListener('input', () => { FT.set(e.id, 'colour', inp.value); sendTune(); paint(); });
            own.addEventListener('click', (ev) => { ev.preventDefault(); FT.set(e.id, 'colour', ''); sendTune(); paint(); });
            fineSync.push(paint); box.appendChild(f); continue;
          }
          const P = FT.PARAMS[p], r = FT.rangeOf(e.id, p);
          const f = mk('label', 'bdd-field'); f.innerHTML = '<span></span><input type="range"><output></output>'; f.firstChild.textContent = P.label;
          const inp = f.children[1], out = f.children[2]; inp.min = String(r[0]); inp.max = String(r[1]); inp.step = String(P.step); inp.setAttribute('aria-label', e.label + ' ' + P.label.toLowerCase());
          const paint = () => { const v = FT.get(e.id)[p]; if (document.activeElement !== inp) inp.value = String(v); out.textContent = Math.round(v * 100) + '%'; };
          inp.addEventListener('input', () => { const v = FT.set(e.id, p, inp.value); out.textContent = Math.round(v * 100) + '%'; sendTune(); });
          inp.addEventListener('dblclick', () => { FT.set(e.id, p, 1); sendTune(); paint(); });
          fineSync.push(paint); box.appendChild(f);
        }
        const rs = mk('button', 'bd-b bd-tap bd-ico bdd-pad bdd-reset'); rs.type = 'button'; rs.innerHTML = icon('reset') + '<b>Back to today\'s look</b>';
        rs.addEventListener('click', () => { FT.reset(e.id); sendTune(); for (const f of fineSync) f(); after(); });
        mirrors.push(() => { rs.disabled = FT.isDefault(e.id); });
        box.appendChild(rs); grid3.appendChild(box);
      }
      sec.appendChild(grid3);
      for (const f of fineSync) f();
      return sec;
    }
    function buildPage(a) {
      const page = mk('div', 'bdd-page'); page.dataset.area = a.id;
      if (a.id === 'scenes') { page.appendChild(scenesPage()); return page; }
      const g = B.GROUPS.find((x) => x.id === a.id);
      const live = mk('section', 'bdd-sec'); live.innerHTML = '<h3>Live controls</h3>';
      if (g) { const cells = mk('div', 'bd-cells bdd-cells'); buildItems(g.items, cells, 'Deep'); live.appendChild(cells); }
      else {          // the sounds: every one, big, by category, each with its pin star
        const cells = mk('div', 'bdd-sounds');
        for (const [cat, label] of B.SOUND_CATS) {
          const box = mk('div', 'bd-sfxcat'); const cap = mk('div', 'bd-cap'); cap.textContent = label; box.appendChild(cap);
          for (const x of B.SOUNDS) if (x.cat === cat) box.appendChild(sfxButton(x.id, -1));
          cells.appendChild(box);
        }
        live.appendChild(cells); paintPins();
      }
      page.appendChild(live);
      if (FT && FINE[a.id]) { const fx = guard('fine ' + a.id, () => finePage(FINE[a.id][0], FINE[a.id][1])); if (fx) page.appendChild(fx); }
      if (a.id === 'show') page.appendChild(obsBox);      // OBS scenes (Dec 10): one big button per scene
      if (a.pick) { const pics = mk('section', 'bdd-sec'); pics.innerHTML = '<h3>Every ' + (a.pick === 'looks' ? 'look' : 'world') + '</h3>'; pictures(a.pick, pics); page.appendChild(pics); }
      if (a.set && a.set.length) {
        const st = mk('section', 'bdd-sec'); st.innerHTML = '<h3>Settings for this area</h3>';
        const grid2 = mk('div', 'bdd-set');
        for (const [title, id] of a.set) {
          const box = $(id); if (!box) continue;
          const f = mk('div', 'bdd-box'); const u = mk('u'); u.textContent = title; f.appendChild(u);
          // Off-profile URL controls must stay unavailable in this mirror as well as the drawer.
          if (id === 'overlayCard') mirrors.push(() => { f.hidden = box.hidden; });
          proxyAll(box, f); if (f.children.length > 1) grid2.appendChild(f);
        }
        st.appendChild(grid2); page.appendChild(st);
      }
      return page;
    }
    function openArea(id) {
      const a = AREAS.find((x) => x.id === id); if (!a) return;
      if (!pages.has(id)) guard('area ' + id, () => pages.set(id, buildPage(a)));
      deepNow = id; deepBody.textContent = ''; if (pages.get(id)) deepBody.appendChild(pages.get(id));
      for (const t of deepTabs.children) C(t, 'bd-lit', t.dataset.area === id);
      deep.dataset.tone = (B.GROUPS.find((x) => x.id === id) || { tone: 'toxic' }).tone;
      deep.hidden = false; C(html, 'bd-deep', true); after();
    }
    function closeArea() { deep.hidden = true; deepNow = ''; C(html, 'bd-deep', false); }
    for (const sec of grid.children) {
      const id = sec.id.replace('bdGrp-', ''), a = AREAS.find((x) => x.id === id); if (!a) continue;
      const h = sec.querySelector('.bd-h'); const open = mk('button', 'bd-open'); open.type = 'button';
      open.innerHTML = '<span>All</span><kbd></kbd>'; open.lastChild.textContent = a.key; open.title = 'Open every ' + h.querySelector('b').textContent + ' control (' + a.key + ')';
      open.addEventListener('click', () => openArea(id)); h.appendChild(open);
      h.querySelector('b').addEventListener('click', () => openArea(id)); h.querySelector('b').style.cursor = 'pointer';
    }
    window.addEventListener('keydown', (e) => {
      if (!html.classList.contains('bd-on') || html.classList.contains('bd-away') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const a = AREAS.find((x) => x.key === e.code);      // F1-F4, F6, F7 (F5 is the window's reload: never taken)
      if (a && L && typeof L.keyAction === 'function' && L.keyAction(S.v8Keys, e.code)) return;   // a show key he set wins
      if (a) { e.preventDefault(); e.stopImmediatePropagation(); if (deepNow === a.id) closeArea(); else openArea(a.id); return; }
      if (e.code === 'Escape' && !deep.hidden && pickBox.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeArea(); }
    }, true);


    // ---------------------------------------------------------------- OBS scenes (Dec 10: "scene switching from the board")
    // One big button per OBS scene on the Show page (F6), the one on air lit; a board Scene (F8) can carry one OBS scene.
    // The list and the switch are the VTuber's own server's (/api/vt/obs-scenes, /api/vt/obs-scene), which uses the OBS
    // link it already has, and only while the host's "OBS control" switch is on in LIVE Link. Off = this block says so
    // and how to turn it on. NOTHING here switches by itself: a scene goes on air only from a click on its button, or
    // from firing a board Scene he saved with an OBS scene in it. Loading, polling and repainting never switch.
    const OBS_MS = 2500;
    let obsSt = null, obsBusy = '', obsKey = '', obsAsked = 0, obsSwitches = 0;
    const obsCards = [];              // the Scenes page's cards repaint their OBS list when OBS's scenes change
    const obsBox = mk('section', 'bdd-sec bdd-obsbox', 'bdObs');
    obsBox.innerHTML = '<h3>OBS scenes</h3><p class="bdd-obsline"><i></i><b></b><span></span></p><div class="bdd-obs"></div>';
    const obsLine = obsBox.querySelector('.bdd-obsline'), obsGrid = obsBox.querySelector('.bdd-obs');
    function paintObs() {
      const v = B.obsView(obsSt);
      obsBox.dataset.mode = v.mode; T(obsLine.children[1], v.line); T(obsLine.children[2], v.how);
      const list = v.mode === 'on' ? obsSt.scenes : [];
      const key = v.mode + '|' + JSON.stringify(list);
      if (key !== obsKey) {
        obsKey = key; obsGrid.textContent = '';
        for (const name of list) {
          const b = mk('button', 'bdd-obsbtn'); b.type = 'button'; b.dataset.scene = name; b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = name;
          b.addEventListener('click', () => { obsSwitch(name, ''); });
          obsGrid.appendChild(b);
        }
        for (const f of obsCards) guard('obs card', f);
      }
      for (const b of obsGrid.children) {
        const on = obsSt && obsSt.program === b.dataset.scene, busy = obsBusy === b.dataset.scene;
        C(b, 'bd-lit', on); C(b, 'bd-busy', busy); b.disabled = !!obsBusy; T(b.lastChild, busy ? 'switching' : on ? 'ON AIR' : ''); A(b, 'aria-pressed', on ? 'true' : 'false');
        A(b, 'title', on ? b.dataset.scene + ' is on air in OBS' : 'Put ' + b.dataset.scene + ' on air in OBS');
      }
    }
    /** a Scene card's OBS list: "no change", OBS's scenes now, and the saved one even when OBS does not list it now */
    function obsSlotPaint(sel, sc) {
      const saved = sc ? B.cleanObsSlot(sc.obs) : '', list = obsSt && obsSt.control && obsSt.obs === 'ok' ? obsSt.scenes : [];
      const want = [['', 'OBS: no change']].concat(list.map((n) => [n, 'OBS: ' + n]));
      if (saved && !list.includes(saved)) want.push([saved, 'OBS: ' + saved + (list.length ? ' (not in OBS now)' : '')]);
      const key = JSON.stringify(want);
      if (sel.dataset.k !== key) { sel.dataset.k = key; sel.textContent = ''; for (const [val, text] of want) { const o = mk('option'); o.value = val; o.textContent = text; sel.appendChild(o); } }
      if (document.activeElement !== sel) sel.value = saved;
      sel.disabled = !sc;
      const v = B.obsView(obsSt); sel.title = v.mode === 'on' ? 'Firing this Scene also puts this OBS scene on air' : v.line + (v.how ? '. ' + v.how : '');
    }
    function obsPoll() {
      if (document.hidden || obsBusy) return Promise.resolve(obsSt);
      const n = ++obsAsked;
      return fetch('/api/vt/obs-scenes', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null).then((j) => {
        if (n !== obsAsked || obsBusy) return obsSt;
        obsSt = B.cleanObsScenes(j); guard('obs', paintObs); return obsSt;
      });
    }
    /** put an OBS scene on air: only ever called from a click on its button or from firing a saved board Scene */
    function obsSwitch(name, from) {
      name = B.cleanObsSlot(name); if (!name || obsBusy) return Promise.resolve(false);
      const who = from ? from + ': ' : '';
      if (!obsSt || !obsSt.control) { say(who + B.obsRefusal('off', name)); return Promise.resolve(false); }
      obsBusy = name; obsSwitches++; guard('obs', paintObs);
      return fetch('/api/vt/obs-scene', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene: name }), signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined })
        .then((r) => r.json().then((j) => ({ ok: r.ok, j }), () => ({ ok: false, j: {} })), () => ({ ok: false, j: { error: 'net' } }))
        .then(({ ok, j }) => {
          obsBusy = '';
          if (ok && j && j.ok) { if (obsSt) obsSt.program = String(j.program || name); say(who + 'OBS: ' + name + ' is on air'); }
          else say(who + B.obsRefusal(j && j.error, name));
          guard('obs', paintObs); obsPoll(); after();
          return !!(ok && j && j.ok);
        });
    }
    /** the top strip's OBS cell while OBS control is on: the scene on air ('' = the deck's own words stay) */
    const obsOnAir = () => (obsSt && obsSt.control && obsSt.obs === 'ok' && obsSt.program ? obsSt.program : '');
    paintObs();

    // ---------------------------------------------------------------- scenes (owner 12-09: "save a whole setup, fire it with one key")
    // A scene = what is lit on the deck right now: the character, every picture row (face, theme, hype look, world,
    // visualizer, shuffle, bars, mask colour, transform) and the show switches, plus the board's sound volume and an optional
    // sound. Firing one presses the deck's own chips and switches that differ (nothing is written behind the deck's back).
    // Shift+1..8 fires a scene (only when that key is not a show key he set). Saved in this window (localStorage).
    const SC_KEY = 'vt-board-scenes', SC_N = 8;
    const SC_ROWS = ['dkChars', 'dkFaces', 'dkThemes', 'dkHypeLook', 'dkBgs', 'dkVizPick', 'dkShuffleAmt', 'dkBarsPick', 'dkCols', 'dkTfPick'];
    const SC_SW = ['dkViz', 'dkGalaxy', 'dkStrobe', 'dkShuffle', 'dkHandFx', 'dkJourney', 'dkCamMode', 'dkSmartCam', 'dkSignOn', 'dkOverlayOn',
      'dkV8On', 'dkV8Chat', 'dkV8Hands', 'dkV8Orbit', 'dkFightSong', 'dkHandMoves', 'dkBossMusic', 'dkVoteRand', 'dkCBeat', 'dkGShift'];
    let scenes = [];
    try { scenes = JSON.parse(localStorage.getItem(SC_KEY) || '[]'); } catch (e) { scenes = []; }
    if (!Array.isArray(scenes)) scenes = [];
    while (scenes.length < SC_N) scenes.push(null);
    const saveScenes = () => { try { localStorage.setItem(SC_KEY, JSON.stringify(scenes.slice(0, SC_N))); } catch (e) { /* full */ } };
    const dataOf = (el) => Object.assign({}, el.dataset);
    function captureScene(name) {
      const sc = { name: name || 'Scene', at: Date.now(), rows: {}, sw: {}, vol: pref.vol, sound: '' };
      for (const id of SC_ROWS) { const r = $(id); if (!r) continue; const on = Array.from(r.children).find((c) => c.tagName === 'BUTTON' && litOf(c)); if (on) sc.rows[id] = dataOf(on); }
      for (const id of SC_SW) {
        if(id==='dkSignOn'&&window.location?.host==='127.0.0.1:8797')continue;
        const e = $(id); if (e) sc.sw[id] = litOf(e);
      }
      return sc;
    }
    function sameData(el, d) { const k = Object.keys(d); return k.length > 0 && k.every((x) => el.dataset[x] === d[x]); }
    function fireScene(i) {
      const sc = scenes[i]; if (!sc) { say('Scene ' + (i + 1) + ' is empty: open Scenes (F8) and press Save.'); return false; }
      const steps = [];
      for (const id of SC_ROWS) {
        const d = sc.rows && sc.rows[id]; if (!d) continue;
        steps.push(() => { const r = $(id); if (!r) return; const c = Array.from(r.children).find((x) => x.tagName === 'BUTTON' && sameData(x, d)); if (c && !litOf(c)) press(c); });
      }
      // A saved background cannot silently switch an operator's sign on or off.
      for (const id of Object.keys(sc.sw || {})) {
        if(id==='dkSignOn'&&window.location?.host==='127.0.0.1:8797')continue;
        steps.push(() => { const e = $(id); if (e && litOf(e) !== !!sc.sw[id]) press(e); });
      }
      if (typeof sc.vol === 'number') { pref.vol = Math.max(0, Math.min(1, sc.vol)); volIn.value = String(Math.round(pref.vol * 100)); volOut.textContent = volIn.value; savePref(); }
      if (sc.sound) steps.push(() => playSfx(sc.sound));
      // one deck press per 70 ms: each one settles (the deck re-renders) before the next
      steps.forEach((f, k) => setTimeout(() => { guard('scene', f); after(); }, k * 70));
      say('Scene ' + (i + 1) + ': ' + sc.name);
      if (B.cleanObsSlot(sc.obs)) obsSwitch(sc.obs, 'Scene ' + (i + 1));      // his saved OBS scene goes on air with it (only while OBS control is on)
      return true;
    }
    function sceneSummary(sc) {
      if (!sc) return 'Empty';
      const name = (id, d) => { const r = $(id); const c = r && Array.from(r.children).find((x) => x.tagName === 'BUTTON' && sameData(x, d)); return c ? (c.querySelector('span') || c).textContent.trim() || c.title : ''; };
      const parts = [];
      for (const id of ['dkChars', 'dkFaces', 'dkBgs', 'dkThemes']) if (sc.rows && sc.rows[id]) { const n = name(id, sc.rows[id]); if (n) parts.push(n); }
      const on = Object.keys(sc.sw || {}).filter((k) => sc.sw[k]).length;
      return parts.join(' · ') + (parts.length ? ' · ' : '') + on + ' switches on' + (sc.sound ? ' · sound: ' + ((B.soundOf(sc.sound) || {}).label || sc.sound) : '') + (B.cleanObsSlot(sc.obs) ? ' · OBS: ' + sc.obs : '');
    }
    function scenesPage() {
      const box = mk('section', 'bdd-sec'); box.innerHTML = '<h3>Scenes · save the whole setup, fire it with one key</h3>';
      const grid3 = mk('div', 'bdd-scenes');
      for (let i = 0; i < SC_N; i++) {
        const card = mk('div', 'bdd-scene'); card.dataset.i = String(i);
        card.innerHTML = '<button type="button" class="bdd-fire"><kbd></kbd><b></b><small></small></button>'
          + '<div class="bdd-row"><input type="text" maxlength="24" aria-label="Scene name"><select aria-label="Sound when it fires"></select></div>'
          + '<div class="bdd-row"><select class="bdd-obssel" aria-label="OBS scene when it fires"></select></div>'
          + '<div class="bdd-row"><button type="button" class="bdd-save">Save what is on now</button><button type="button" class="bdd-clear">Clear</button></div>';
        const fire = card.querySelector('.bdd-fire'), nameIn = card.querySelector('input'), snd = card.querySelector('select'), obsSel = card.querySelector('.bdd-obssel');
        fire.querySelector('kbd').textContent = 'Shift+' + (i + 1);
        const o0 = mk('option'); o0.value = ''; o0.textContent = 'No sound'; snd.appendChild(o0);
        for (const x of B.SOUNDS) { const o = mk('option'); o.value = x.id; o.textContent = x.label; snd.appendChild(o); }
        const paint = () => { const sc = scenes[i]; fire.querySelector('b').textContent = sc ? sc.name : 'Scene ' + (i + 1); fire.querySelector('small').textContent = sceneSummary(sc); fire.disabled = !sc; C(card, 'bd-empty', !sc); if (document.activeElement !== nameIn) nameIn.value = sc ? sc.name : ''; snd.value = sc && sc.sound ? sc.sound : ''; snd.disabled = !sc; obsSlotPaint(obsSel, sc); };
        obsSel.addEventListener('change', () => { if (scenes[i]) { scenes[i].obs = B.cleanObsSlot(obsSel.value); saveScenes(); paint(); } });
        obsCards.push(paint);
        fire.addEventListener('click', () => { fireScene(i); });
        card.querySelector('.bdd-save').addEventListener('click', () => { const keep = scenes[i]; scenes[i] = captureScene(nameIn.value.trim() || (keep && keep.name) || 'Scene ' + (i + 1)); if (keep && keep.sound) scenes[i].sound = keep.sound; if (keep && keep.obs) scenes[i].obs = keep.obs; saveScenes(); paint(); say('Scene ' + (i + 1) + ' saved.'); });
        card.querySelector('.bdd-clear').addEventListener('click', () => { scenes[i] = null; saveScenes(); paint(); });
        nameIn.addEventListener('change', () => { if (scenes[i]) { scenes[i].name = nameIn.value.trim() || 'Scene ' + (i + 1); saveScenes(); paint(); } });
        snd.addEventListener('change', () => { if (scenes[i]) { scenes[i].sound = snd.value; saveScenes(); paint(); } });
        paint(); grid3.appendChild(card);
      }
      box.appendChild(grid3);
      const note = mk('p', 'bdd-note'); note.textContent = 'Saving keeps the character, face, theme, hype look, world, visualizer, shuffle, bars, Mask colour, transform, the show switches and the sound volume. Firing presses only what differs. A Scene can also put one OBS scene on air (pick it in the Scene\'s OBS list; it needs OBS control switched on in LIVE Link).';
      box.appendChild(note);
      return box;
    }
    // Shift+1..8 = fire a scene (never while typing, never on a key the show already uses)
    window.addEventListener('keydown', (e) => {
      if (!html.classList.contains('bd-on') || html.classList.contains('bd-away') || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const m = /^Digit([1-8])$/.exec(e.code); if (!m) return;
      const typing = K && typeof K.typingIn === 'function' ? K.typingIn(e.target) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
      if (typing || (vt.v8 && vt.v8.keyWait)) return;
      if (L && typeof L.keyAction === 'function' && L.keyAction(S.v8Keys, e.code)) return;
      e.preventDefault(); e.stopImmediatePropagation(); fireScene(Number(m[1]) - 1);
    }, true);

    // ---------------------------------------------------------------- views: board / deck tabs / settings / key sheet
    const back = mk('button', '', 'bdBack'); back.type = 'button'; back.hidden = true; back.textContent = '◀ Back to the show board';
    back.addEventListener('click', () => toBoard());
    let away = '';            // '' (board showing) | 'settings' | 'deck' | 'keys'
    const D2 = () => window.VTDeck2 || null;
    function setAway(a) {
      away = a; C(html, 'bd-away', !!a); back.hidden = !a || a === 'keys' || !html.classList.contains('bd-on');
      if (!a) after();
    }
    function toBoard() {
      if (away === 'settings') guard('closeSet', () => { if (D2()) D2().show('live'); else deck.closeSet(); });
      if (away === 'keys') guard('closeSheet', () => D2() && D2().closeSheet());
      if (pref.view !== 'board') { pref.view = 'board'; savePref(); }
      C(html, 'bd-on', true); setAway('');
    }
    setB.addEventListener('click', () => { setAway('settings'); guard('openSet', () => { if (D2()) D2().show('settings'); else deck.openSet(); }); });
    deckB.addEventListener('click', () => { pref.view = 'deck'; savePref(); setAway('deck'); guard('live', () => D2() && D2().show('live')); });
    keysB.addEventListener('click', () => { if (!D2()) return; setAway('keys'); guard('openSheet', () => D2().openSheet()); });
    resetB.addEventListener('click', () => { const r = $('dk2Reset'); if (!r) { say('Reset show is not in this build.'); return; } r.click(); after(); });
    // the drawer closed by itself (Esc, its Close) / the key sheet closed: back to the board
    const dkRoot = $('dk');
    new MutationObserver(() => { if (away === 'settings' && !dkRoot.classList.contains('dk-set') && !(D2() && D2().tab() === 'settings')) setAway(''); })
      .observe(dkRoot, { attributes: true, attributeFilter: ['class'] });
    const sheetWatch = () => { const sh = $('dk2Sheet'); if (sh) new MutationObserver(() => { if (away === 'keys' && sh.hidden) setAway(''); }).observe(sh, { attributes: true, attributeFilter: ['hidden'] }); };
    // the deck switched to Classic controls: the board steps aside too (the window is today's again)
    new MutationObserver(() => { if (!html.classList.contains('dk-on') && html.classList.contains('bd-on') && !away) setAway('deck'); })
      .observe(html, { attributes: true, attributeFilter: ['class'] });

    // owner 12-09: "anything too small to read should just be an icon": a board pad whose name does not fit whole at this
    // window size shows only its icon (bigger); the name stays in the tooltip. Measured again on every resize.
    function fitPads() {
      if (!html.classList.contains('bd-on')) return;
      for (const b of root.querySelectorAll('.bd-b.bd-ico')) C(b, 'bd-iconly', false);
      for (const b of root.querySelectorAll('.bd-b.bd-ico')) { const n = b.querySelector(':scope > b'); if (n && n.offsetParent !== null && n.scrollWidth > n.clientWidth + 1) C(b, 'bd-iconly', true); }
      for (const [, s] of stEls) { delete s.dataset.t; }
      after();
    }
    let fitT = 0;
    window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitPads, 120); });
    // ---------------------------------------------------------------- the refresh (every SYNC_MS while it shows)
    function refresh() {
      if (!html.classList.contains('bd-on') || away) return;
      guard('power', () => { const p = $('dkPower'); C(power, 'bd-lit', litOf(p)); T(power.firstChild, litOf(p) ? 'ON' : 'OFF'); power.disabled = offOf(p); A(power, 'title', offOf(p) ? whyOf(p) : 'Avatar on / off (Space)'); });
      guard('chars', () => { for (const b of chars.children) { const d = document.querySelector('#dkChars [data-c="' + b.dataset.c + '"]'); C(b, 'bd-lit', litOf(d)); b.disabled = offOf(d); } });
      guard('pads', () => { for (const p of pads) { const el = $(p.src); const off = offOf(el); p.b.disabled = off; C(p.b, 'bd-lit', litOf(el, p.rule)); A(p.b, 'title', off ? (whyOf(el) || p.why || 'Not available right now.') : (el && el.title) || p.label); sub(p.b.querySelector('small'), el ? (p.rule === 'shown' ? (litOf(el, 'shown') ? 'on screen' : 'hidden') : subOf(el)) : 'not in this build'); } });
      guard('link-card', () => {
        const src=$('dkRollcall'),button=$('bdRollcall');
        if (!button||src?.dataset.automatic!=='true')return;
        const label=src.querySelector('.dk-rct b')?.textContent||'Link QR';
        T(button.querySelector('b'),label);A(button,'aria-label',label);
      });
      for (const m of mirrors) guard('mirror', m);
      guard('now', () => {
        for (const [b, which] of [[nowLook, 'looks'], [nowWorld, 'worlds']]) {
          const cur = nowOf(which); T(b.children[1], cur.name || '-');
          const bg = cur.pic ? 'url("' + cur.pic + '")' : 'none'; if (b.style.backgroundImage !== bg && !(bg === 'none' && !b.style.backgroundImage)) b.style.backgroundImage = bg;
        }
      });
      guard('status', () => {
        for (const [id, s] of stEls) {
          if (!id) { const ok = sock && sock.readyState === 1, alive = avatarAlive(); s.dataset.s = ok && alive ? 'ok' : ok ? 'warn' : 'off'; stText(s, ok && alive ? 'Ready' : ok ? 'Avatar page?' : 'Not linked'); continue; }
          const d = $(id); if (!d) { s.hidden = true; continue; }
          s.dataset.s = d.dataset.s || 'off'; const v = d.querySelector('b, .dk-num');
          const air = id === 'dkStObs' ? obsOnAir() : '';      // OBS control on: the cell names the scene on air
          stText(s, air || (v ? v.textContent.trim() : '')); A(s, 'title', air ? 'OBS: ' + air + ' is on air (Show, F6: every scene)' : s.dataset.name + ': ' + (s.dataset.t || '') + (d.title && d.title !== s.dataset.t ? ' — ' + d.title : '') + (id === 'dkStObs' && obsSt && !obsSt.control ? ' — OBS control off (Show, F6, says how to turn it on)' : ''));
        }
        // one cell's new text can move the others: any value that no longer fits is redone on the next tick
        for (const [, s] of stEls) { if (s.hidden || s.classList.contains('bd-ionly')) continue; const b = s.children[2]; if (b.firstChild.offsetWidth > b.clientWidth + 0.5) delete s.dataset.t; }
      });
      guard('reset', () => { const r = $('dk2Reset'); if (r) { T(resetB, r.textContent.trim() || 'Reset show'); C(resetB, 'bd-arm', !/^reset show$/i.test(r.textContent.trim())); } else resetB.disabled = true; });
      guard('foot', () => { const tick = $('dkTick'); const t = performance.now() < sayUntil ? sayText : (tick ? tick.textContent.trim() : ''); T(foot.children[1], t || 'Every button here is the deck\'s own: lit = on now; greyed = hover it for why.'); T(foot.children[2], pref.keys ? 'Keys 1-0: pinned sounds · Esc: stop sounds' : 'Esc: stop sounds'); });
      if (!pickBox.hidden) guard('picker', paintPicker);
    }
    let timer = null, raf = 0;
    function after() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; refresh(); }); }

    // ---------------------------------------------------------------- start
    document.body.appendChild(root); root.appendChild(deep);      // inside #bd: the board's styles reach its pads
    document.body.appendChild(pickBox); document.body.appendChild(back);
    connect(); sheetWatch();
    timer = setInterval(() => { if (!html.classList.contains('rd-over')) refresh(); }, SYNC_MS);      // the desk covers this board (host28/live-desk.js): nothing to draw
    const obsTimer = setInterval(obsPoll, OBS_MS); obsPoll();      // reads only: the list and the scene on air
    if (pref.view === 'board') { C(html, 'bd-on', true); setAway(html.classList.contains('dk-on') ? '' : 'deck'); }
    else { C(html, 'bd-on', true); setAway('deck'); }
    refresh(); requestAnimationFrame(() => requestAnimationFrame(fitPads));
    window.VTBoard = {
      fine: { set: (id, p, v) => { const r = FT ? FT.set(id, p, v) : undefined; sendTune(); for (const f of fineSync) f(); return r; }, get: (id) => (FT ? FT.get(id) : null), snapshot: () => (FT ? FT.snapshot() : {}), reset: (id) => { if (FT) FT.reset(id); sendTune(); for (const f of fineSync) f(); }, send: () => sendTune() },
      show: toBoard, away: () => away, refresh, errors, openPicker, closePicker, openArea, closeArea, area: () => deepNow, scenes: () => JSON.parse(JSON.stringify(scenes)), fireScene, captureScene, play: playSfx, stop: stopAll,
      pins: () => pref.pins.slice(), pref: () => JSON.parse(JSON.stringify(pref)), socket: () => (sock ? sock.readyState : -1),
      stopTimer: () => { clearInterval(timer); clearInterval(obsTimer); }, fitPads,
      obs: () => (obsSt ? JSON.parse(JSON.stringify(obsSt)) : null), obsPoll, obsSwitch, obsSwitches: () => obsSwitches,
    };
    return true;
  }
  // start once the deck (and deck 2) are built: they start at DOMContentLoaded; wait for them, at most START_WAIT_MS
  const t0 = Date.now();
  function tryBoot() { let ok = false; try { ok = boot(); } catch (e) { ok = true; window.__bdBootError = String(e && e.stack || e); } if (!ok && Date.now() - t0 < START_WAIT_MS) setTimeout(tryBoot, 120); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(tryBoot, 0)); else setTimeout(tryBoot, 0);
})();
