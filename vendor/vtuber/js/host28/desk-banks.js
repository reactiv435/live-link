// SHOW 3.1 DESK BANKS (banks lane, Dec 18): every show control within reach on the Performance desk.
// The owner, after the playtest: "where was all my other effects" · "Why can't I run this complete show from the application".
// 86 controls lived only on the old Show Board. This file puts them in the desk's banks, WITHOUT re-implementing one of them:
// every tile here PRESSES the deck's own control (the same element id the old board presses, js/v9-board-logic.js GROUPS),
// so the handler, the safety checks, the lit state and the greyed reason are the deck's own, read at runtime.
//   * MAP      what sits in which bank, and the deck id each tile presses (tests\..desk-banks walks it against the old board)
//   * CUES     the six show cues (Opener · Next song · Score · Drop · Clip · Outro): they press the Show tab's shMo-* buttons
//   * the browser part: builds the bank sections, the cue strip, the Favourites row, the All controls view with its search
//     box, and the "How it works" card. control-room.js places the pieces and calls paint().
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RVDeskBanks = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const B = (src, label, x) => Object.freeze(Object.assign({ t: 'btn', src, label }, x || {}));
  const CH = (src, label, x) => Object.freeze(Object.assign({ t: 'chips', src, label }, x || {}));
  const RG = (src, label) => Object.freeze({ t: 'range', src, label });
  const HOLD = (name, label) => Object.freeze({ t: 'hold', src: 'dkMoves', name, label });
  const CAM = 'Face Cam only. Press Use Face Cam first.';
  const GAL = 'Call the Galaxy first, then this.';
  /** the six show cues: [moment id, label, key]. Each presses #shMo-<id> (js/v9/show-tab.js), which presses the show pack's own button. */
  const CUES = Object.freeze([['opener', 'Opening', 'Home'], ['next', 'Next song', 'PgDn'], ['score', 'Score', 'S'], ['drop', 'Drop', 'Z'], ['clip', 'Clip', 'Q'], ['outro', 'Outro', 'End']].map(Object.freeze));
  /** the More page ("all"): the banks in a few titled groups, in the order they stand on the page. Only the first starts open. */
  const GROUPS = Object.freeze([
    { id: 'moves', title: 'Dances & hands', banks: ['dance', 'hands'], open: true },
    { id: 'looks', title: 'Lights & reactions', banks: ['lights', 'look'] },
    { id: 'show', title: 'Chat, show cues & boss fight', banks: ['crowd', 'show', 'boss'] },
    { id: 'sounds', title: 'Sounds', banks: ['sounds'] },
  ].map(Object.freeze));
  /** every section this file adds: { bank, id, title, sub, ctx (a control-room context that shows it, '' = always), items } */
  const MAP = Object.freeze([
    { bank: 'lights', id: 'back', title: 'Back lights', sub: 'Lamps, beams and fire behind you', items: [B('dkBackLights', 'Back lights')] },
    { bank: 'lights', id: 'lighting', title: 'Effect lighting', sub: 'Colours every effect', items: [CH('dkThemes', 'Effect lighting', { swatch: true })] },
    { bank: 'lights', id: 'beat', title: 'Beat lights', sub: 'Lit = on now', items: [B('dkStrobe', 'Strobe'), B('dkCBeat', 'Colour beat', { opt: true }), B('dkGShift', 'Gradient shift', { opt: true }), RG('dkStrobeAmt', 'Strobe amount')] },
    { bank: 'lights', id: 'hype', title: 'Hype look', sub: 'What a hype moment looks like', items: [CH('dkHypeLook', 'Hype look')] },
    { bank: 'crowd', id: 'chat', title: 'Chat', sub: 'Roll call · votes · eat it', items: [
      B('dkRollcall', 'Roll call'), B('dkVote', 'Vote now'), B('dkEat', 'Eat it'),
      CH('dkRcLen', 'Roll call length', { opt: true, cap: 'Roll call length' }), { t: 'text', src: 'dkRcMin', label: 'Minutes', opt: true }, B('dkLinkQr', 'Link QR', { opt: true }),
      { t: 'select', src: 'dkVoteWhich', label: 'Which vote' }, { t: 'text', src: 'dkOwnQ', label: 'Own question' }, { t: 'text', src: 'dkOwnA', label: 'Answers: a, b' }] },
    { bank: 'crowd', id: 'hide', title: 'Hide a Mochi', sub: 'Press a name: off for this LIVE. Press again to undo', items: [{ t: 'read', src: 'rvHideCount', label: 'Now' }, CH('rvHideList', 'Mochis up now')] },
    { bank: 'crowd', id: 'chatsw', title: 'Chat switches', sub: 'Lit = on now', items: [
      B('dkV8On', 'Mask tricks'), B('dkV8Chat', 'Chat sets off tricks'), B('dkVoteRand', 'Surprise votes'), B('dkRcOn', 'Name cards'), B('dkV8Orbit', 'Gifter photo circles'), B('dkV8Hands', 'Puppet hands'),
      // SHOW 3.1 (12-19, "nothing important more than one click deep"): these lived only on the old board's cards
      B('giftSounds', 'Gift sounds'), B('gxOn', 'Galaxy allowed'), B('gxChat', 'Chat steers galaxy')] },
    { bank: 'show', id: 'transform', title: 'Transform', sub: 'Pick the style, then press Transform', items: [
      B('dkTransform', 'Transform', { big: true }), CH('dkTfPick', 'Transform style'), B('dkTfBeat', 'On the beat', { opt: true })] },
    { bank: 'show', id: 'screen', title: 'Sign · Overlay', sub: 'Lit = showing now', items: [
      B('dkSignHide', 'Show sign', { lit: 'shown', key: 'S' }), B('dkSignOn', 'Sign on'), B('dkOverlayHide', 'Show overlay', { lit: 'shown', key: 'H' }), B('dkOverlayOn', 'Overlay on')] },
    { bank: 'show', id: 'timer', title: 'Countdown · Music', sub: 'Pre-show and breaks', items: [
      { t: 'step', src: 'dkMin', down: 'dkMinDown', up: 'dkMinUp', label: 'Minutes' }, B('dkCdStart', 'Countdown'), { t: 'read', src: 'dkCdLeft', label: 'Left' },
      B('dkCdMusic', 'Timer music'), B('dkCdFade', 'Fade out'), RG('dkCdVol', 'Music volume')] },
    { bank: 'show', id: 'safety', title: 'Safety', sub: 'Lit = on now', items: [B('shAuto', 'AUTO SAFE'), B('shSafe', 'Safe mode')] },
    { bank: 'boss', id: 'bossx', title: 'Boss extras', sub: 'Lit = on now', items: [
      B('v8WorldBeam', 'Beam in the world'), B('dkHandMoves', 'Hand moves'), B('mslOn', 'Gift turret'), CH('dkBarsPick', 'Bars', { cap: 'Bars' }), RG('dkBarsY', 'Bars up / down')] },
    { bank: 'look', id: 'maskmore', ctx: 'mask', title: 'More mask effects', sub: 'Hold the first three', items: [
      HOLD('melt', 'Melt move'), HOLD('crack', 'Crack'), HOLD('eat', 'Eat'),
      B('gxBlackhole', 'Black hole', { why: GAL }), B('gxSupernova', 'Supernova', { why: GAL }),
      B('dkJr-wormhole', 'Wormhole'), B('dkJr-ember', 'Ember'), B('dkJr-chrome', 'Chrome'),
      B('dkShuffle', 'Shuffle'), CH('dkShuffleAmt', 'Shuffle amount', { cap: 'Shuffle' })] },
    { bank: 'look', id: 'smart', ctx: 'cam', title: 'Camera', sub: '', items: [B('dkSmartCam', 'Smart cam', { key: 'K' })] },
    { bank: 'hands', id: 'camhands', title: 'Hand effects on Face Cam', sub: 'Your real hands draw these', items: [
      B('dkHandFx', 'Hand FX'), B('chAlbum', 'Album card', { why: CAM }), B('chViz', 'Hand visualizer', { why: CAM }), B('chHole', 'Black hole', { why: CAM }), B('chTrails', 'Light trails', { why: CAM }), B('chFire', 'Hand fire', { why: CAM })] },
  ].map((s) => Object.freeze(Object.assign({ ctx: '', sub: '' }, s, { items: Object.freeze(s.items.map(Object.freeze)) }))));
  /** old-board controls the desk already had before this pass, under another handle: [old board src, where it is on the desk, the text that proves it in control-room.js / live-desk.js] */
  const EQUIV = Object.freeze([
    ['dkFaces', 'On stage · Masks tray (one picture per face)', "galleries('mask'"],
    ['dkViz', 'Reactions · Music visualizer pads (Return to face ends it)', "btn('viz'"],
    ['dkVizPick', 'Reactions · Music visualizer pads', "btn('viz'"],
    ['dkGalaxy', 'Reactions · Galaxy', "control('dkGalaxy'"],
    ['dkJourney', 'Reactions · Journey', "control('dkJourney'"],
    ['dkMelt30', 'Reactions · Melt', "control('dkMelt30'"],
    ['dkCamMode', 'On stage · Face Cam tray · Use Face Cam', "data-do=\"face\""],
    ['dkFight', 'Boss · Start fight', "control('rvFight'"],
    ['dkAtk', 'Boss · Missiles, Hold beam, Swat, Blast, Laser (same v8Cmd)', "btn('attack','mouth'"],
    ['dkFightSong', 'Boss · Fight to song', "control('dkFightSong'"],
    ['dkBossMusic', 'Boss · Boss music', "control('rvMusic'"],
    ['dkMoves', 'Reactions · Goo, Fire head, Melt move, Crack, Eat (same v8Down)', "btn('hold','goo'"],
  ].map(Object.freeze));
  /** the two picture pickers of the old board are the desk's own trays */
  const TRAYS = Object.freeze({ looks: 'On stage · Hosts and Masks trays', worlds: 'On stage · Worlds tray (js/host28/worlds-panel.js)' });
  /** every deck id this file's tiles press or read */
  const SOURCES = Object.freeze(Array.from(new Set(MAP.reduce((a, s) => a.concat(s.items.reduce((b, it) => b.concat([it.src, it.down, it.up].filter(Boolean)), [])), []))));
  /** where an old-board source lives on the desk: { how: 'tile'|'equiv', bank, t } or null */
  function find(src) {
    for (const s of MAP) for (const it of s.items) if (it.src === src || it.down === src || it.up === src) return { how: 'tile', bank: s.bank, section: s.id, t: it.t, item: it };
    const e = EQUIV.find((x) => x[0] === src);
    return e ? { how: 'equiv', where: e[1], proof: e[2] } : null;
  }
  const HELP = Object.freeze([
    ['Pick who is on camera first', '3D hosts: dances, legs, kiss, stage lights. Masks: visualizers, galaxy, transform. Face Cam: your real face with reactions.'],
    ['Gestures & powers', 'Open Troubleshoot to see hand tracking and the move guide.'],
    ['Spellbook', 'In Performance, open Spellbook to learn every spell and practice its pattern.'],
    ['The show cues', 'The strip at the bottom: Opening, Next song, Score, Drop, Clip, Outro. One press each, and viewers see it at once (Clip only marks the moment). You can also use the keys Home, PgDn, S, Z, Q and End yourself. An AI helper must use the buttons with the mouse, never these keys.'],
    ['Banks', 'Dance, Hands, Reactions, Lights, Crowd, Show, Boss, Sounds. Press a bank name, then a tile. A lit tile is on right now.'],
    ['A grey tile says why', 'The reason is written on the tile. Usually it is "not with this character" or "start the portrait first".'],
    ['Boss fight', 'Open the Boss bank, press Start fight, then tap the attacks (hold the beam). The bank is there on every look; a tile greys with its reason where a look cannot do it.'],
    ['Fireworks are not a button', 'They burst when you Reveal a grade or hit the Golden Buzzer.'],
    ['Sounds', 'The six big pads are one tap. Everything else is under Sounds, 16 at a time.'],
    ['Worlds', 'On stage, Worlds tab. Auto worlds changes them for you.'],
    ['Find anything', 'All controls lists every control. Type a name in the search box.'],
    ['Favourites', 'Right-click any tile (or press Pin, then the tile) to keep it in the Favourites row above the banks. Do it again to remove it.'],
    ['Legs', 'Legs only move on a 3D host, and the camera has to see you head to shoes.'],
    ['The old board', 'It is still there: All controls, then Classic board. Back to desk returns.'],
  ].map(Object.freeze));
  const FAV_KEY = 'rv-desk-favourites', FAV_MAX = 12;
  /** kept favourites: a clean list of tile keys */
  function cleanFavs(v) { return Array.isArray(v) ? Array.from(new Set(v.filter((k) => typeof k === 'string' && k.length < 120))).slice(0, FAV_MAX) : []; }
  /** a short reason that fits on a tile */
  /** the deck's reasons name the old board's keys; the same reason in the desk's words */
  const DESK_WORDS = [[/pick MASK at the top/i, 'Masks only: On stage, Masks'], [/Turn the (avatar|mask and tracker) ON first|Turn on the mask and tracker/i, 'Start the portrait first'],
    [/Camera mode only|Turn Camera mode on first/i, 'Face Cam only: On stage, Face Cam'], [/Puppet show switch is off/i, 'Turn on Mask tricks first, in the Crowd bank'], [/did not start it/i, 'Boss is not loaded: reopen the app']];
  /** why a key is grey: its own words, then the reason written for it, then what its section says. Its hover text comes last, and its own name is never a reason. */
  const reasonOf = ({ own, written, section, title, name }) => [own, written, section, title].map((s) => String(s || '').trim()).find((s) => s && s !== name) || '';
  function shortWhy(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (!s) return 'Not available right now';
    for (const [re, say] of DESK_WORDS) if (re.test(s)) return say;
    const first = s.split(/(?<=[.!?])\s|\s·\s/)[0].replace(/[\s.:]+$/, '');
    return first.length > 64 ? first.slice(0, 61).trimEnd() + '…' : first;
  }
  /** does a tile's text match a search? every word must be found */
  function matches(text, q) { const t = String(text || '').toLowerCase(); return String(q || '').toLowerCase().split(/\s+/).filter(Boolean).every((w) => t.includes(w)); }
  /** a written guide cut at its numbered headings (title) and at the pages of the control list (page). The texts together are the whole guide, untouched. */
  function parts(all) {
    const at = [...String(all).matchAll(/^(?:(?:== )?(\d+\. [A-Z][A-Z ,&'-]{3,}.*)|PAGE: (.+))$/gm)].map((m) => [m.index, m[1] ? { title: m[1].replace(/ ==\s*$/, '').trim() } : { title: '', page: m[2].trim() }]);
    return [{ title: '', text: all.slice(0, at.length ? at[0][0] : undefined) }, ...at.map(([i, head], n) => ({ ...head, text: all.slice(i, at[n + 1]?.[0]) }))].filter((p) => p.text);
  }

  // ------------------------------------------------------------------------------------------------ the browser part
  function mount({ root, v, isCam, graphic, content, select, advanced, feedback, banks, bank, repaint, sounds }) {
    const doc = root.ownerDocument, $ = (id) => doc.getElementById(id);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const srcOf = (id) => $(id);
    // the old board's own reading of a deck control (js/v9-board.js): lit, greyed, and why
    const litOf = (el, rule) => !!el && (rule === 'shown' ? /hide/i.test(el.textContent || '') : el.classList.contains('on') || el.classList.contains('sel') || el.classList.contains('now') || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true');
    const offOf = (el) => !el || !!el.disabled || el.getAttribute('aria-disabled') === 'true';
    const whyOf = (el) => { if (!el) return 'Not in this build.'; const w = el.querySelector && el.querySelector('[data-why]:not([hidden]),small.dk-why'); return ((w && w.textContent.trim()) || el.title || '').trim(); };
    const ownWhy = (el) => { const w = el && el.querySelector && el.querySelector('[data-why]:not([hidden]),small.dk-why,#dkEatText'); return w ? w.textContent.trim() : ''; };
    const because = (k) => (window.RVDeskHelp && window.RVDeskHelp.because && window.RVDeskHelp.because(k)) || '';      // the desk's own list of reasons (desk-help.js)
    const sectionWhy = (el) => { const box = el && el.closest && el.closest('.dk-blk'), w = box && box.querySelector('.dk-lbl .dk-why'); return w ? w.textContent.trim() : ''; };
    const press = (el) => { if (offOf(el)) return false; el.click(); return true; };
    const kbd = (k) => (k ? `<kbd>${esc(k)}</kbd>` : '');
    function item(it) {
      const lab = esc(it.label);
      if (it.t === 'btn') return `<button type="button" class="bk-t${it.big ? ' bk-big' : ''}" data-mirror="${it.src}"${it.lit ? ' data-lit="' + it.lit + '"' : ''}${it.opt ? ' data-opt' : ''}${it.why ? ' data-fallback="' + esc(it.why) + '"' : ''}><i></i><span>${lab}</span>${kbd(it.key)}</button>`;
      if (it.t === 'hold') return `<button type="button" class="bk-t" data-hold="${it.name}"><i></i><span>${lab}</span></button>`;
      if (it.t === 'chips') return `<div class="mx-wall bk-grid bk-chips${it.swatch ? ' bk-swatches' : ''}" role="group" aria-label="${lab}" data-chips="${it.src}"${it.cap ? ' data-cap="' + esc(it.cap) + '"' : ''}></div>`;
      if (it.t === 'range') return `<label class="bk-range"><span>${lab}</span><input type="range" data-range="${it.src}" aria-label="${lab}"><output></output></label>`;
      if (it.t === 'select') return `<label class="bk-field"><span>${lab}</span><select data-pick="${it.src}" aria-label="${lab}"></select></label>`;
      if (it.t === 'text') return `<label class="bk-field"${it.opt ? ' data-opt' : ''}><span>${lab}</span><input type="text" data-text="${it.src}" aria-label="${lab}" placeholder="${lab}"></label>`;
      if (it.t === 'step') return `<div class="bk-step" role="group" aria-label="${lab}"><span>${lab}</span><button type="button" data-mirror="${it.down}" data-nopin aria-label="One minute less">−</button><output data-read="${it.src}">0</output><button type="button" data-mirror="${it.up}" data-nopin aria-label="One minute more">+</button></div>`;
      if (it.t === 'read') return `<div class="bk-read"><span>${lab}</span><output data-read="${it.src}"></output></div>`;
      return '';
    }
    function section(s) {
      const tiles = s.items.filter((it) => it.t === 'btn' || it.t === 'hold'), rest = s.items.filter((it) => it.t !== 'btn' && it.t !== 'hold');
      return `<div class="bk-sec" data-sec="${s.id}"${s.ctx ? ' data-context="' + s.ctx + '"' : ''}><h3>${esc(s.title)}${s.sub ? ' <small>' + esc(s.sub) + '</small>' : ''}</h3>` +
        (tiles.length ? `<div class="mx-wall bk-grid">${tiles.map(item).join('')}</div>` : '') + (rest.length ? `<div class="bk-row">${rest.map(item).join('')}</div>` : '') + '</div>';
    }
    /** the sections of one bank, as markup (control-room.js places them) */
    const html = (bankId) => MAP.filter((s) => s.bank === bankId).map(section).join('');
    const cues = `<div class="bk-cues" role="group" aria-label="Show cues"><b>Show cues</b>${CUES.map(([id, label, key]) => `<button type="button" class="bk-cue" data-target="shMo-${id}" data-cue="${id}"><span>${label}</span>${kbd(key)}</button>`).join('')}</div>`;
    const favRow = `<div class="bk-favs" hidden><b title="Your pinned tiles. Right-click any tile to pin or unpin it.">Favourites</b><div class="bk-favlist"></div></div>`;
    const allHead = `<div class="bk-allhead"><label class="bk-search">${graphic('gear')}<input type="search" id="bkSearch" placeholder="Search every control: strobe, vote, portal…" aria-label="Search every control" autocomplete="off" spellcheck="false"></label>` +
      `<button type="button" data-bk="pin" aria-pressed="false" title="Press Pin, then press any tile to keep it in Favourites. Right-click a tile does the same.">★ <span>Pin</span></button>` +
      `<button type="button" data-bk="help" title="How your effects work, in plain words">? <span>How it works</span></button>` +
      `<button type="button" data-bk="classic" title="The old full Show Board. Back to desk returns here.">${graphic('gear')}<span>Classic board</span></button><p class="bk-none" hidden>Nothing matches. Try one word, like “strobe”.</p></div>`;
    const allSounds = sounds && sounds.length ? `<div class="bk-sec bk-allonly" data-sec="allsounds"><h3>Every sound</h3><div class="mx-wall bk-grid">${sounds.map((s) => `<button type="button" class="bk-t" data-play="${s.id}"><i></i><span>${esc(s.label)}</span></button>`).join('')}</div></div>` : '';

    let favs = [], pinMode = false, query = '', pads = null, helpEl = null, favList = null, favBox = null, allOn = false;
    try { favs = cleanFavs(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { favs = []; }
    const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) { /* not kept */ } };
    /** a tile's stable name, or '' when it cannot be pinned */
    function keyOf(b) {
      if (!b || b.tagName !== 'BUTTON' || 'nopin' in b.dataset) return '';
      const d = b.dataset;
      if (d.chipOf) return 'chip:' + d.chipOf + ':' + d.chipI;
      for (const a of ['mirror', 'target', 'attack', 'hold', 'viz', 'play', 'sample', 'samplecard', 'maskface', 'mood', 'testmochi']) if (d[a]) return a + ':' + d[a];
      if (d.do && /^(dance-|stop|kiss|tongue|glasses|lights)/.test(d.do)) return 'do:' + d.do;
      return '';
    }
    const tiles = () => Array.from(pads.querySelectorAll('[data-bankbody] button, .bk-cues button')).filter((b) => keyOf(b));
    function togglePin(b) {
      const k = keyOf(b); if (!k) return false;
      const name = (b.querySelector('span') || b).textContent.trim();
      if (favs.includes(k)) { favs = favs.filter((x) => x !== k); feedback(name + ' removed from Favourites.'); }
      else if (favs.length >= FAV_MAX) { feedback('Favourites holds ' + FAV_MAX + '. Right-click one in the row to remove it first.'); return true; }
      else { favs.push(k); feedback(name + ' pinned to Favourites, above the banks.'); }
      saveFavs(); paintFavs(true); return true;
    }
    function paintFavs(rebuild) {
      if (!favList) return;
      const byKey = new Map(); for (const b of tiles()) if (!byKey.has(keyOf(b))) byKey.set(keyOf(b), b);
      if (rebuild || favList.children.length !== favs.length) {
        favList.textContent = '';
        for (const k of favs) { const c = doc.createElement('button'); c.type = 'button'; c.className = 'bk-fav'; c.dataset.fav = k; favList.append(c); }
      }
      for (const c of favList.children) {
        const o = byKey.get(c.dataset.fav);
        if (!o) { if (!c.textContent) c.innerHTML = '<span>' + esc(c.dataset.fav.split(':').pop()) + '</span>'; c.disabled = true; c.dataset.why = 'Not available right now'; continue; }
        if (c._of !== o || c._label !== o.textContent) {
          c._of = o; c._label = o.textContent;
          c.innerHTML = '<i></i><span>' + esc((o.querySelector('span') || o).textContent.trim()) + '</span>';
          // a favourite fires the tile it was pinned from (its own click); a hold pad keeps data-hold so press-and-hold works on it
          if (o.dataset.hold) c.dataset.hold = o.dataset.hold; else delete c.dataset.hold;
          if (o.style.getPropertyValue('--sw')) c.style.setProperty('--sw', o.style.getPropertyValue('--sw'));
        }
        c.disabled = o.disabled; select(c, o.getAttribute('aria-pressed') === 'true' || o.dataset.held === 'yes');
        c.title = (o.title || c.textContent) + ' · right-click to unpin';
        if (o.disabled) c.title = (o.dataset.why || shortWhy(o.title)) + ' · right-click to unpin';
      }
      favBox.hidden = !favs.length;
    }
    // A tile inside a part another look owns stays as the last block of paint() left it: grey, with that reason. The passes
    // above used to light it and grey it again four times a second, and every one of those changes redrew the page.
    const shut = (b) => 'ctxoff' in b.dataset;
    const auto = (b) => !!b.dataset.whyauto && b.dataset.why === b.dataset.whyauto;      // the reason on it is the one read from its title
    const elsewhere = (b, state) => { for (let x = b.closest('[data-context]'); x; x = x.parentElement && x.parentElement.closest('[data-context]')) if (!state[x.dataset.context]) return true; return false; };
    // ---- chips: a row rebuilt from the deck's own row whenever the deck changes it (the old board's rule)
    function paintChips(box) {
      const src = srcOf(box.dataset.chips);
      if (!src) { if (box.dataset.sig !== '!') { box.dataset.sig = '!'; box.innerHTML = '<button type="button" class="bk-chip" disabled data-nopin data-why="Not in this build">' + esc(box.getAttribute('aria-label')) + '</button>'; } return; }
      const kids = Array.from(src.children).filter((c) => c.tagName === 'BUTTON' && !c.classList.contains('more'));
      const sig = kids.map((c) => c.textContent + '~' + (c.title || '')).join('|');
      if (sig !== box.dataset.sig) {
        box.dataset.sig = sig;
        box.innerHTML = (box.dataset.cap ? '<em>' + esc(box.dataset.cap) + '</em>' : '') + kids.map((c, i) => {
          const lab = ((c.querySelector('span') || c).textContent.trim() || c.title || '').replace(/\s*NEW$/, '');
          const bg = c.dataset.theme || c.dataset.hex ? (c.style.background || c.style.backgroundColor) : '';
          return `<button type="button" class="bk-chip" data-chip-of="${box.dataset.chips}" data-chip-i="${i}"${bg ? ' style="--sw:' + esc(bg) + '"' : ''}><i></i><span>${esc(lab)}</span></button>`;
        }).join('');
      }
      const mine = box.querySelectorAll('button');
      kids.forEach((c, i) => { const b = mine[i]; if (!b || shut(b)) return; const off = offOf(c); b.disabled = off; select(b, litOf(c)); const why = off ? reasonOf({ own: ownWhy(c), section: sectionWhy(src), title: c.title, name: b.textContent.trim() }) : ''; b.title = off ? why || 'Not available right now' : (c.title || b.textContent); if (off) b.dataset.why = shortWhy(why); else delete b.dataset.why; });
    }
    const chipSrc = (b) => { const src = srcOf(b.dataset.chipOf); return src ? Array.from(src.children).filter((c) => c.tagName === 'BUTTON' && !c.classList.contains('more'))[Number(b.dataset.chipI)] : null; };
    // ---- the deck's attack / move pads decide whether the desk's attack and hold pads work, and why not (read every paint)
    function padOf(b) {
      const name = b.dataset.attack || b.dataset.hold;
      const atk = b.dataset.attack || name === 'hyper';
      const pad = doc.querySelector(atk ? '#dkAtk [data-atk="' + name + '"]' : '#dkMoves [data-move="' + name + '"]');
      return { pad, atk };
    }
    function paintPads() {
      const s = v.settings, on = v.live.on;
      for (const b of root.querySelectorAll('[data-attack],[data-hold]')) {
        if (b.dataset.fav || 'ownboss' in b.dataset || shut(b)) continue;      // ownboss: control-room.js answers for it
        const { pad, atk } = padOf(b);
        let why = '';
        if (pad) {
          b.disabled = !!pad.disabled;
          if (pad.disabled) why = (atk ? ($('dkAtkWhy') || {}).textContent : '') || whyOf(pad) || 'Not available with this look';
        } else if (b.disabled) why = !on ? 'Start the portrait first' : !s.mask || isCam() ? 'Not with this look' : !(s.v8 && s.v8.on) ? 'Turn on Mask tricks first, in the Crowd bank' : 'Not in this build';
        if (b.disabled) { b.dataset.why = shortWhy(why); b.title = why; } else { delete b.dataset.why; if (b.title && b.dataset.hadwhy) b.title = ''; }
        b.dataset.hadwhy = b.disabled ? '1' : '';
      }
    }
    const CTX_WHY = { mask: 'Masks only. Pick a mask first', hero: 'Hosts only (Melanie, Scientist, Ryo)', cam: 'Face Cam only. Press Use Face Cam', adult: 'Melanie or Scientist only', nomask: '' };
    /** called at the end of control-room's paint(): `state` = its context table (hero / mask / cam / adult / nomask) */
    function paint(state) {
      if (!pads) return;
      for (const box of pads.querySelectorAll('[data-chips]')) paintChips(box);
      for (const b of pads.querySelectorAll('[data-mirror]')) {
        if (b.dataset.fav || shut(b)) continue;
        const el = srcOf(b.dataset.mirror), off = offOf(el) || (!!el && el.hidden && !('opt' in b.dataset));
        b.hidden = 'opt' in b.dataset && (!el || el.hidden);
        b.disabled = off; select(b, litOf(el, b.dataset.lit));
        // Show sign / Show overlay: the deck's own word (Show … / Hide …) is the truth about what a press does now
        if (b.dataset.lit === 'shown' && el) { const say = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim(); const sp = b.querySelector('span'); if (sp && !b.dataset.noun) b.dataset.noun = sp.textContent.trim().split(' ').pop(); if (sp && say && say.length < 24) content(sp, say[0].toUpperCase() + say.slice(1).toLowerCase() + (/\s/.test(say) ? '' : ' ' + b.dataset.noun)); }
        const why = off ? el ? reasonOf({ own: ownWhy(el), written: because(b) || b.dataset.fallback, title: el.title, name: b.textContent.trim() }) || sectionWhy(el) : whyOf(el) : '';
        b.title = off ? why || 'Not available right now' : (el.title || '');
        if (off) b.dataset.why = shortWhy(why); else delete b.dataset.why;
      }
      for (const inp of pads.querySelectorAll('[data-range]')) {
        const s = srcOf(inp.dataset.range), out = inp.nextElementSibling;
        if (!s) { inp.disabled = true; continue; }
        for (const a of ['min', 'max', 'step']) if (s.getAttribute(a) !== null && inp.getAttribute(a) !== s.getAttribute(a)) inp.setAttribute(a, s.getAttribute(a));
        if (doc.activeElement !== inp && inp.value !== s.value) inp.value = s.value;
        inp.disabled = s.disabled; content(out, inp.value); inp.parentElement.title = s.disabled ? whyOf(s.closest('label') || s) : (s.title || '');
      }
      for (const sel of pads.querySelectorAll('[data-pick]')) {
        const s = srcOf(sel.dataset.pick); if (!s) { sel.disabled = true; continue; }
        const sig = Array.from(s.options).map((o) => o.value + '=' + o.textContent).join('|');
        if (sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.innerHTML = s.innerHTML; }
        if (doc.activeElement !== sel && sel.value !== s.value) sel.value = s.value;
        sel.disabled = s.disabled; sel.title = s.title || '';
      }
      for (const inp of pads.querySelectorAll('[data-text]')) {
        const s = srcOf(inp.dataset.text), box = inp.parentElement;
        if ('opt' in box.dataset) box.hidden = !s;
        if (!s) { inp.disabled = true; continue; }
        if (doc.activeElement !== inp && inp.value !== s.value) inp.value = s.value;
        inp.disabled = s.disabled || !!(s.closest('[hidden]')); if (s.placeholder && inp.placeholder !== s.placeholder) inp.placeholder = s.placeholder;
      }
      for (const out of pads.querySelectorAll('[data-read]')) { const s = srcOf(out.dataset.read); content(out, s ? (/^(INPUT|SELECT|OUTPUT)$/.test(s.tagName) ? s.value : s.textContent.trim()) || '–' : '–'); }
      paintPads();
      // All controls shows every bank at once, including the parts another look owns: those are greyed with the reason
      if (state) for (const box of pads.querySelectorAll('[data-context]')) {
        const live = !!state[box.dataset.context];
        box.hidden = !(live || (allOn && box.dataset.context !== 'nomask'));
        for (const b of box.querySelectorAll('button')) {
          if ('ownboss' in b.dataset) { if (shut(b)) delete b.dataset.ctxoff; continue; }
          if (!live) { if (!b.disabled || !b.dataset.why || (!shut(b) && auto(b))) { b.dataset.ctxoff = '1'; b.disabled = true; b.dataset.why = CTX_WHY[box.dataset.context] || 'Not with this look'; b.title = b.dataset.why; } }
          else if (shut(b) && !elsewhere(b, state)) { delete b.dataset.ctxoff; delete b.dataset.why; b.title = (b.dataset.target && (srcOf(b.dataset.target) || {}).title) || ''; if (!b.dataset.target && !b.dataset.mirror && !b.dataset.hold && !b.dataset.attack) b.disabled = false; }
        }
      }
      // any other greyed tile in the banks: say why on the tile (its own title is the deck's reason). Read again on every pass
      // while the key stays grey, so it follows the deck; a reason somebody else wrote is left alone.
      for (const b of pads.querySelectorAll('[data-bankbody] button:disabled, .bk-cues button:disabled')) if (!b.dataset.why || auto(b)) { const d = b.dataset, say = d.sample ? 'Start Mochi voices first' : d.play ? 'Needs the LIVE Link app' : shortWhy(because(b) || b.title || (d.cue ? 'Start the portrait first' : '')); if (d.why !== say) d.why = say; if (d.whyauto !== say) d.whyauto = say; }
      for (const b of pads.querySelectorAll('button[data-whyauto]:enabled')) { delete b.dataset.why; delete b.dataset.whyauto; }
      paintFavs(false);
      if (allOn) filter();
    }
    function filter() {
      const q = query.trim(); let hits = 0;
      pads.dataset.q = q ? 'yes' : '';
      for (const body of pads.querySelectorAll('[data-bankbody]')) {
        if (body.dataset.bankbody === 'all') continue;
        let n = 0; const bankName = body.dataset.banktitle || '';
        for (const b of body.querySelectorAll('button')) {
          const sec = b.closest('.bk-sec,[data-context]'), head = sec && sec.querySelector('h2,h3');
          const hit = !q || matches(b.textContent + ' ' + (b.title || '') + ' ' + bankName + ' ' + (head ? head.textContent : ''), q);
          if (q && !hit) b.dataset.miss = '1'; else delete b.dataset.miss;
          if (hit && !b.hidden && keyOf(b)) n++;
        }
        body.dataset.empty = q && !n ? '1' : ''; hits += n;
      }
      const none = pads.querySelector('.bk-none'); if (none) none.hidden = !(q && !hits);
    }
    /** show / leave the All controls view (control-room's bank() calls this) */
    function all(on) {
      if (!pads) return;
      allOn = !!on; pads.dataset.all = allOn ? 'yes' : '';
      if (!allOn) { query = ''; const s = $('bkSearch'); if (s) s.value = ''; pads.dataset.q = ''; for (const b of pads.querySelectorAll('[data-miss]')) delete b.dataset.miss; for (const b of pads.querySelectorAll('[data-empty]')) b.dataset.empty = ''; }
    }
    function help() {
      if (!helpEl) {
        helpEl = doc.createElement('dialog'); helpEl.className = 'bk-help'; helpEl.setAttribute('aria-label', 'How it works');
        helpEl.innerHTML = `<header><b>How it works</b><button type="button" data-bk="tour">Show me around</button><button type="button" data-bk="gestures">Troubleshoot gestures</button><button type="button" data-bk="hostguide">Host guide</button><button type="button" data-bk="helpclose" aria-label="Close">Close</button></header><section class="bk-ai"><h3>Skydive and other AI helpers</h3><p>Copy the short text and paste it into Skydive once. It then knows this app and what never to press. The full guide opens here for any helper that can see your screen.</p><div><button type="button" data-bk="aicopy">Copy for Skydive</button><button type="button" data-bk="aiguide">Open the full guide</button></div></section><ol>${HELP.map(([h, t]) => `<li><b>${esc(h)}</b><span>${esc(t)}</span></li>`).join('')}</ol>`;
        root.append(helpEl);
        helpEl.addEventListener('click', (e) => { if (e.target === helpEl) helpEl.close(); const g = e.target.closest?.('[data-bk="hostguide"],[data-bk="aiguide"],[data-bk="aicopy"],[data-bk="guidecopy"],[data-bk="guidetop"],[data-bk="guideback"],[data-part]'); if (g) { e.stopPropagation(); guide(g); } });
        root.ownerDocument.defaultView.RVReadingKeys = guard;      // called by the first key listener of vtuber.html
      }
      if (helpEl.open) helpEl.close(); else if (helpEl.showModal) helpEl.showModal(); else helpEl.setAttribute('open', '');
    }
    // The written guides, read inside the Help window. The one for AI assistants is plain text on the page, so a helper that can
    // see or read this screen gets all of it; Copy puts it on the clipboard for any other one.
    const GUIDES = { hostguide: ['Host guide', 'guides/HOST-GUIDE.txt'], aiguide: ['Guide for Skydive and AI helpers', 'guides/AI-GUIDE.txt'], aicopy: ['Text for Skydive', 'guides/SKYDIVE-START.txt'] };
    const load = async (url) => { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status)); return r.text(); };
    // Keys keep their live meaning on the desk (Page Down starts Next song), so while this window is open none of them gets past it:
    // the reading keys move the text, Esc closes, Tab, Enter and copying work as usual.
    function guard(e) {
      if (!helpEl.open) return; e.stopImmediatePropagation(); if (e.ctrlKey || e.altKey || e.metaKey || /^(Tab|Enter|NumpadEnter|Escape)$/.test(e.code)) return;
      const page = helpEl.clientHeight * .85, by = { PageDown: page, PageUp: -page, Space: e.target.closest?.('button') ? 0 : page, ArrowDown: 60, ArrowUp: -60, Home: -1e6, End: 1e6 }[e.code];
      if (by === undefined) return; if (by) { e.preventDefault(); helpEl.scrollTop += by; }
    }
    const said = (key, word) => { const was = key.dataset.word || (key.dataset.word = key.textContent); key.textContent = word; clearTimeout(key._t); key._t = setTimeout(() => { key.textContent = was; }, 3000); };
    async function guide(key) {
      let k = key.dataset.bk, box = helpEl.querySelector('.bk-guide');
      if (k === 'guideback') { box?.remove(); helpEl.classList.remove('reading'); helpEl.scrollTop = 0; return; }
      if (k === 'guidetop') { helpEl.scrollTop = 0; return; }
      if (key.dataset.part) { box?.querySelector('[data-at="' + key.dataset.part + '"]')?.scrollIntoView({ block: 'start' }); return; }
      if (k === 'aicopy') { try { await root.ownerDocument.defaultView.navigator.clipboard.writeText(await load(GUIDES.aicopy[1])); said(key, 'Copied. Paste it in Skydive'); return; } catch { /* shown below, to copy by hand */ } }
      if (k === 'guidecopy') { const t = box?.querySelector('pre'); if (!t) return;
        try { await root.ownerDocument.defaultView.navigator.clipboard.writeText(t.textContent); said(key, 'Copied'); } catch { const r = doc.createRange(); r.selectNodeContents(t); const s = doc.getSelection(); s.removeAllRanges(); s.addRange(r); said(key, 'Selected. Press Ctrl+C'); }
        return; }
      const [name, url] = GUIDES[k]; box?.remove(); box = doc.createElement('section'); box.className = 'bk-guide'; box.setAttribute('aria-label', name);
      box.innerHTML = '<div><b>' + name + '</b><button type="button" data-bk="guidetop">Contents</button><button type="button" data-bk="guidecopy">Copy it all</button><button type="button" data-bk="guideback">Back</button></div><div class="bk-toc" role="navigation" aria-label="Contents" hidden></div><pre tabindex="0">Opening...</pre>';
      helpEl.append(box); helpEl.classList.add('reading'); helpEl.scrollTop = 0; const pre = box.querySelector('pre'), nav = box.querySelector('.bk-toc');
      try { const list = parts(await load(url)); pre.textContent = '';
        list.forEach((p, i) => { const s = doc.createElement('span'); s.textContent = p.text; if (p.title || p.page) { s.dataset.at = i; const b = doc.createElement('button'); b.type = 'button'; b.dataset.part = i; b.textContent = p.title || p.page; if (p.page) { b.className = 'bk-page'; if (!nav.querySelector('.bk-page')) { const h = doc.createElement('small'); h.textContent = 'Every control, page by page'; nav.append(h); } } nav.append(b); } pre.append(s); });
        nav.hidden = !nav.childElementCount; box.querySelector('[data-bk="guidetop"]').hidden = nav.hidden;
      } catch { pre.textContent = 'This guide did not open. The same text is in the main LIVE Link window: press the gear, then Open the full guide.'; }
    }
    function setPin(on) { pinMode = !!on; pads.dataset.pin = pinMode ? 'yes' : ''; for (const b of root.querySelectorAll('[data-bk="pin"]')) select(b, pinMode); if (pinMode) feedback('Pin is on: press any tile to add it to Favourites. Press Pin again when done.'); }
    /** after control-room has placed the markup */
    function wire(padsEl) {
      pads = padsEl; favBox = pads.querySelector('.bk-favs'); favList = pads.querySelector('.bk-favlist');
      for (const [id, name] of banks) { const body = pads.querySelector('[data-bankbody="' + id + '"]'); if (body) body.dataset.banktitle = name; }
      // the More page: one title key per group. The state only counts there (control-room.css), so a bank opened by name is always whole.
      for (const g of GROUPS) {
        const parts = g.banks.map((id) => pads.querySelector('[data-bankbody="' + id + '"]')).filter(Boolean); if (!parts.length) continue;
        const h = doc.createElement('button'), set = (on) => { h.setAttribute('aria-expanded', String(on)); for (const p of parts) p.dataset.shut = on ? '' : 'yes'; };
        h.type = 'button'; h.className = 'bk-group'; h.dataset.nopin = ''; h.dataset.bkGroup = g.id; h.title = 'Open or close this group'; h.innerHTML = '<span>' + esc(g.title) + '</span><i aria-hidden="true"></i>';
        h.addEventListener('click', () => set(h.getAttribute('aria-expanded') !== 'true'));
        parts[0].before(h); set(!!g.open);
      }
      // header: How it works, left of All controls
      const adv = root.querySelector('.rd-main [data-do="advanced"]');
      if (adv && !root.querySelector('.rd-main [data-bk="help"]')) { const h = doc.createElement('button'); h.type = 'button'; h.dataset.bk = 'help'; h.className = 'bk-helpkey'; h.title = 'How your effects work, in plain words'; h.setAttribute('aria-label', 'How it works'); h.innerHTML = '<b>?</b><span>How it works</span>'; adv.before(h); }
      // pin mode: the next tile press pins instead of firing (capture, so nothing else sees it)
      const grab = (e) => {
        if (!pinMode) return; const b = e.target.closest && e.target.closest('button'); if (!b || !pads.contains(b) || b.dataset.bk || b.dataset.bank) return;
        const k = b.dataset.fav || keyOf(b); if (!k) return;
        e.stopPropagation(); e.preventDefault();
        if (e.type === 'click') { if (b.dataset.fav) { favs = favs.filter((x) => x !== k); saveFavs(); paintFavs(true); } else togglePin(b); }
      };
      for (const t of ['click', 'pointerdown']) root.addEventListener(t, grab, true);
      root.addEventListener('contextmenu', (e) => {
        const b = e.target.closest && e.target.closest('button'); if (!b || !pads.contains(b)) return;
        if (b.dataset.fav) { e.preventDefault(); favs = favs.filter((x) => x !== b.dataset.fav); saveFavs(); paintFavs(true); feedback('Removed from Favourites.'); }
        else if (keyOf(b)) { e.preventDefault(); togglePin(b); }
      });
      root.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return;
        const d = b.dataset;
        if (d.bk === 'gestures') {
          helpEl?.close?.(); root.dispatchEvent(new CustomEvent('rv-gesture-guide')); return;
        }
        if (d.bk === 'help' || d.bk === 'helpclose') { help(); return; }
        if (d.bk === 'pin') { setPin(!pinMode); return; }
        if (d.bk === 'classic') { advanced(); return; }
        if (d.fav) { if (!d.hold && b._of && !b._of.disabled) { b._of.click(); repaint(); } return; }
        if (d.mirror) { if (!press(srcOf(d.mirror))) feedback((b.textContent.trim() || 'That') + ' is not ready: ' + shortWhy(whyOf(srcOf(d.mirror))) + '.'); }
        else if (d.chipOf) press(chipSrc(b));
        else return;
        repaint();
      });
      const send = (inp, ev) => { const s = srcOf(inp.dataset.range || inp.dataset.text || inp.dataset.pick); if (!s || s.disabled) return; s.value = inp.value; s.dispatchEvent(new Event(ev, { bubbles: true })); };
      pads.addEventListener('input', (e) => {
        const t = e.target;
        if (t.id === 'bkSearch') { query = t.value; filter(); return; }
        if (t.dataset.range) { send(t, 'input'); content(t.nextElementSibling, t.value); } else if (t.dataset.text) send(t, 'input');
      });
      pads.addEventListener('change', (e) => { const t = e.target; if (t.dataset.range || t.dataset.text || t.dataset.pick) { send(t, 'change'); repaint(); } });
      // typing in the desk's own boxes must never fire the show's keys
      pads.addEventListener('keydown', (e) => { const t = e.target; if (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'SELECT') { e.stopPropagation(); if (e.key === 'Escape' && t.id === 'bkSearch') { t.value = ''; query = ''; filter(); } } });
      paintFavs(true);
    }
    return { html, cues, favRow, allHead, allSounds, wire, paint, all, help, focusSearch: () => { const s = $('bkSearch'); if (s) { s.focus({ preventScroll: true }); s.select(); } }, favs: () => favs.slice(), keyOf };
  }
  return { MAP, GROUPS, CUES, EQUIV, TRAYS, SOURCES, HELP, FAV_KEY, FAV_MAX, find, cleanFavs, shortWhy, matches, parts, mount, reasonOf };
});
