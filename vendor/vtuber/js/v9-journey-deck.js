// V9 JOURNEY in the VTuber window (task J, Dec 4 2026): ONE Journey pad and the three visuals' own pads, on the deck's
// ON AIR zone under Eat it. A new file on purpose: js/v9-deck.js and its inventory are not touched (it adds its own row).
//
//   Journey      one tap: his Mask face -> Wormhole -> Ember nebula -> Liquid chrome -> his face, each change on the
//                song's next big drop (8 to 25 s each; no music: 15 s each). Tap again: back to his face now.
//   a visual     one tap: that visual now, until he taps it again (or any face look, the Mask's face, the boss fight).
//
// The window only SAYS what he pressed: `journey: { mode, name, n }` in its `avatar` message (js/vtuber.js asks
// VTJourneyCard.fields; no press yet = no field = the message as before). The avatar page runs it (js/v9/journey-page.js,
// where the music is heard) and tells back what it is doing (`journey` in the Mask's answer): the pads light from that.
// Pressing a face look or the boss fight while one is on tells the page "off" in the same click, so the same look pressed
// again also brings his face back.
(function () {
  'use strict';
  const NAMES = { wormhole: ['Wormhole', 'crimson tunnel dive'], ember: ['Ember nebula', 'ember + gold galaxy'], chrome: ['Liquid chrome', 'chrome + crimson ocean'] };
  const ORDER = ['wormhole', 'ember', 'chrome'];
  const J = { mode: 'off', name: '', n: 0, askedAt: -1e9, asked: '' };
  const now = () => performance.now();
  const vt = () => window.__vt || null;
  window.VTJourneyCard = {
    /** js/vtuber.js avatarMessage (the Mask's part): what he pressed last. Nothing pressed yet = nothing added. */
    fields(m) { if (J.n > 0) m.journey = { mode: J.mode, name: J.name, n: J.n }; },
    holdWorld(){ J.mode='off';J.name='';J.n++;J.askedAt=now(); },
    state: () => ({ ...J }),
  };
  if (typeof document === 'undefined') return;

  const ack = () => { const v = vt(); if (!v || !v.live.on || !v.st.maskAck || now() - v.st.maskAckAt > 3500) return null; return v.st.maskAck; };
  const jAck = () => { const k = ack(); return k && k.journey && typeof k.journey === 'object' ? k.journey : null; };
  /** why the pads cannot be used right now ('' = they can) */
  function why() {
    const v = vt(); if (!v) return 'The window is loading.';
    if (!v.settings.mask) return 'Pick the Mask first.';
    if (!v.live.on) return 'Turn the avatar ON first.';
    if (v.settings.camMode) return 'Camera mode is on: the Mask face only.';
    const k = ack(); if (!k) return 'The Mask is loading.';
    if (!k.journey) return 'Reload the avatar page in OBS once.';
    if (k.v8 && k.v8.fight && k.v8.fight.phase && k.v8.fight.phase !== 'idle') return 'After the boss fight.';
    return '';
  }
  /** what the avatar page says is on (or, for a moment after a press, what he just asked for) */
  function shown() {
    const k = jAck(), fresh = now() - J.askedAt < 1500;
    if (fresh) return { mode: J.mode, on: J.mode === 'visual' ? J.name : k ? k.on : null, left: k ? k.left : 0, asked: true, music: k ? k.music : false };
    return k ? { mode: k.mode, on: k.on || null, left: k.left || 0, asked: false, music: !!k.music } : { mode: 'off', on: null, left: 0, asked: false, music: false };
  }
  function send(mode, name) {
    const v = vt(); if (!v) return;
    J.mode = mode; J.name = name || ''; J.n++; J.askedAt = now();
    try { v.claim(); v.sendAvatar(); } catch (e) { /* the next message carries it */ }
    paint();
  }
  function pressJourney() { if (why()) return; const s = shown(); send(s.mode === 'journey' ? 'off' : 'journey', ''); }
  function pressVisual(name) { if (why()) return; const s = shown(); send(s.on === name && s.mode !== 'off' ? 'off' : 'visual', name); }

  // ---------------------------------------------------------------- the row
  const ICON = {
    journey: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="16.5" stroke="currentColor" stroke-width="3" opacity=".4"/><circle class="dk-rcarc" cx="20" cy="20" r="16.5" stroke="#ff4a63" stroke-width="3.4" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" transform="rotate(-90 20 20)"/><path d="M11 24.5c3.5-9 7-9 9-4.5s5.500 4.500 9-4.500" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/><circle cx="11" cy="24.500" r="2.300" fill="#ffb347"/><circle cx="29" cy="15.500" r="2.300" fill="#ffb347"/></svg>',
    wormhole: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="16" stroke="#ff4a63" stroke-width="2.600"/><circle cx="21" cy="19" r="10.500" stroke="#ff4a63" stroke-width="2.200" opacity=".8"/><circle cx="22" cy="18" r="5.500" stroke="#ffb347" stroke-width="2"/><circle cx="22.500" cy="17.500" r="1.800" fill="#fff"/></svg>',
    ember: '<svg viewBox="0 0 40 40" fill="none"><path d="M20 20c0-6 5-9 10-7M20 20c6 0 9 5 7 10M20 20c0 6-5 9-10 7M20 20c-6 0-9-5-7-10" stroke="#ff7a2e" stroke-width="2.600" stroke-linecap="round"/><circle cx="20" cy="20" r="3.200" fill="#ffd27a"/><circle cx="31" cy="27" r="1.300" fill="#ffb347"/><circle cx="9" cy="13" r="1.300" fill="#ffb347"/><circle cx="27" cy="8" r="1" fill="#ffb347"/></svg>',
    chrome: '<svg viewBox="0 0 40 40" fill="none"><path d="M4 17c5-5 8 5 13 0s8 5 13 0 4-1 6-2" stroke="#e8e0d8" stroke-width="2.800" stroke-linecap="round"/><path d="M4 25c5-5 8 5 13 0s8 5 13 0 4-1 6-2" stroke="#ff4a63" stroke-width="2.800" stroke-linecap="round"/><path d="M20 4.500c2.200 3 3.600 4.800 3.600 6.800a3.600 3.600 0 0 1-7.200 0c0-2 1.400-3.800 3.600-6.800Z" fill="#e8e0d8"/></svg>',
  };
  const pads = {};
  function pad(id, key, title, sub) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dk-pad dk-rollcall dk-jr' + (key === 'journey' ? ' dk-jr-main' : ''); b.id = id;
    b.innerHTML = '<span class="dk-rcico">' + ICON[key] + '</span><span class="dk-rct"><b>' + title + '</b><small></small></span>';
    b.dataset.sub = sub;
    b.addEventListener('click', () => { if (b.disabled) return; if (key === 'journey') pressJourney(); else pressVisual(key); });
    pads[key] = b; return b;
  }
  function mount() {
    const eat = document.getElementById('dkEat'), blk = eat && eat.parentNode;
    if (!blk || !blk.parentNode || document.getElementById('dkJourneyRow')) return !!document.getElementById('dkJourneyRow');
    const css = document.createElement('style'); css.id = 'dkJourneyCss';
    css.textContent = '#dk .dk-blk.dk-jrrow{flex-direction:row;align-items:stretch;gap:.5rem}'
      + '#dk .dk-jr{flex:1 1 0;width:auto;min-width:0;padding:.38rem .55rem;gap:.5rem}'
      + '#dk .dk-jr.dk-jr-main{flex:1.35 1 0}'
      + '#dk .dk-jr .dk-rcico{width:2.150rem;height:2.150rem}'
      + '#dk .dk-jr .dk-rct b{font-size:.96rem;letter-spacing:.09em}'
      + '#dk .dk-jr.dk-ask .dk-rcico{animation:none}'
      + '#dk .dk-jr.dk-jr-next{border-color:rgba(255,179,71,.7)}'
      + '#dk .dk-jr{overflow:hidden}#dk .dk-jr .dk-rct{min-width:0;overflow:hidden}#dk .dk-jr .dk-rct b,#dk .dk-jr .dk-rct small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '@media (max-width:999px){#dk .dk-blk.dk-jrrow{flex-wrap:wrap}#dk .dk-jr,#dk .dk-jr.dk-jr-main{flex:1 1 40%}}';
    document.head.appendChild(css);
    const row = document.createElement('div'); row.className = 'dk-blk dk-jrrow'; row.id = 'dkJourneyRow';
    row.appendChild(pad('dkJourney', 'journey', 'Journey', 'face, 3 visuals, face'));
    for (const n of ORDER) row.appendChild(pad('dkJr-' + n, n, NAMES[n][0], NAMES[n][1]));
    blk.parentNode.insertBefore(row, blk.nextSibling);
    return true;
  }
  const T = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  function paint() {
    if (!pads.journey) return;
    const w = why(), s = w ? { mode: 'off', on: null, left: 0, asked: false, music: false } : shown(), k = jAck();
    const jb = pads.journey, jOn = s.mode === 'journey';
    for (const key of Object.keys(pads)) {
      const b = pads[key], small = b.querySelector('small');
      if (b.disabled !== !!w) b.disabled = !!w;
      b.classList.toggle('dk-off', !!w);
      let on = false, sub = b.dataset.sub, tip = '';
      if (key === 'journey') {
        on = jOn;
        sub = jOn ? (s.on ? NAMES[s.on][0] : 'starting') + (s.asked ? '' : ' · next in ' + (s.music ? 'up to ' : '') + Math.max(0, s.left | 0) + ' s') : sub;
        tip = jOn ? 'Tap: back to your Mask face now.' : 'One tap: your Mask face tears into the Wormhole, then the Ember nebula, then Liquid chrome, then your face again. Each change lands on the song\'s next big drop (8 to 25 seconds each; with no music 15 seconds each). Tap again, press any face look or start the boss fight: straight back to your face.';
        b.style.setProperty('--rcf', String(jOn && k && k.of ? Math.max(0, Math.min(1, (k.step + 1) / (k.of + 1))) : 0));
      } else {
        on = s.on === key && s.mode !== 'off';
        sub = on ? (jOn ? 'in the Journey' : 'tap: back to your face') : sub;
        tip = on ? 'Tap: back to your Mask face.' : 'One tap: your face turns into ' + NAMES[key][0] + ' now and stays there. Tap it again (or any face look): your face comes back. Gift missiles and the chat overlays go on as ever.';
        b.classList.toggle('dk-jr-next', jOn && !!k && k.next === key);
        b.style.setProperty('--rcf', on ? '1' : '0');
      }
      b.classList.toggle('on', on); b.classList.toggle('dk-ask', s.asked && on);
      T(small, w || sub); small.classList.toggle('dk-why', !!w);
      if (b.title !== (w || tip)) b.title = w || tip;
    }
  }
  // a face look or the boss fight pressed while a visual is on: the page is told "off" in the same click (capture: before
  // the button's own handler sends its message), so the very same look pressed again also brings his face back
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('#dkFaces button, #maskStyles button, #characters button, #dkFight, #v8Fight') : null;
    if (!t || t.disabled) return;
    const s = shown(); if (s.mode === 'off') return;
    J.mode = 'off'; J.name = ''; J.n++; J.askedAt = now();
    setTimeout(() => { const v = vt(); try { if (v) v.sendAvatar(); } catch (err) { /* the next message carries it */ } paint(); }, 0);
  }, true);

  let tries = 0;
  const start = () => { if (mount()) { paint(); setInterval(paint, 200); } else if (++tries < 50) setTimeout(start, 200); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
