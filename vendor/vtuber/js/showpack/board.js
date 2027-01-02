// DEC 9 SHOW PACK: THE "SHOW" CARD in the VTuber window. Six big buttons, one press each:
//   OPENER (Home)   NEXT SONG (PageDown)   SCORE (S)   DROP (Z)   CLIP (Q)   OUTRO (End)      Esc = everything off
// and a cheat sheet of the keys (H, or the "Keys" button) that only this window shows: nothing of it is on stream.
// A press sends { t: 'v9-showpack', do } on the relay (its own socket, as the soundboard does); the avatar page plays
// it (js/showpack/page.js). CLIP also asks LIVE Link to mark the moment ({ t: 'host-req', req: 'clip-that' }: the road
// the roll call uses, one-click.js HOST_REQUESTS); the app writes the same mark to a file.
// The song's title fills itself in from LIVE Link's show state when a song goes on air; who sent it and the score are
// his to type (one field each). A key he gave to a show move of his own (Show keys) always wins over these.
// WHERE: inside the one-screen board (#bdGrid) when that file is in the build, else a bar along the bottom of the
// window. Kill switch: vtuber.html?showpack=0.
'use strict';
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.VTShowPackBoard = api; if (root.document) api.boot(root); }
})(typeof self !== 'undefined' ? self : this, function () {
  /** the keys: one key each, no modifier. (Taken already: G F M C E B V J P L X U O D N, 1-0, F1-F8, Shift+1-8, Ctrl+Alt+0-9) */
  const KEYS = Object.freeze({ opener: 'Home', next: 'PageDown', score: 'KeyS', drop: 'KeyZ', clip: 'KeyQ', outro: 'End', sheet: 'KeyH', clear: 'Escape' });
  const KEY_LABEL = Object.freeze({ Home: 'Home', PageDown: 'PgDn', KeyS: 'S', KeyZ: 'Z', KeyQ: 'Q', End: 'End', KeyH: 'H', Escape: 'Esc' });
  const BUTTONS = Object.freeze([
    { id: 'opener', label: 'OPENER', sub: 'blackout \u00b7 atom \u00b7 title', tone: 'big' },
    { id: 'next', label: 'NEXT SONG', sub: 'who + what flies in' },
    { id: 'score', label: 'SCORE', sub: 'drumroll \u00b7 the number' },
    { id: 'drop', label: 'DROP', sub: 'beam \u00b7 strobe \u00b7 confetti', tone: 'hot' },
    { id: 'clip', label: 'CLIP', sub: 'marks the moment' },
    { id: 'outro', label: 'OUTRO', sub: 'thank you \u00b7 fade', tone: 'big' },
  ]);
  const SHEET = Object.freeze([
    ['Home', 'OPENER', 'Start of the show. About 12 seconds, ends in the first world.'],
    ['PgDn', 'NEXT SONG', 'The sting: song title + who sent it.'],
    ['S', 'SCORE', 'Type the score first. Drumroll, then the number lands.'],
    ['Z', 'DROP', 'Everything at once, on the next beat.'],
    ['Q', 'CLIP', 'CLIP badge on stream + a mark for LIVE Link\'s clips.'],
    ['End', 'OUTRO', 'Thank you, top supporters, fade to black. Stays black.'],
    ['Esc', 'SOUNDS OFF', 'Stops every sound effect. For the black after the outro press Show my picture.'],
    ['H', 'THIS SHEET', 'Only you see it. Never on stream.'],
  ]);
  /**
   * which show button a key press means, or '': never while typing, never with a modifier, never a held key,
   * never a key he set for a show move of his own (`taken`), never while the window waits for a key to learn.
   */
  function keyFor(e) {
    if (!e || e.repeat || e.ctrl || e.alt || e.meta || e.shift || e.typing || e.keyWait || e.taken) return '';
    for (const k of Object.keys(KEYS)) if (KEYS[k] === e.code) return k;
    return '';
  }
  /** End by itself blacked out whole shows (Dec 30): the key counts only when it is pressed again within 3 s. The button is one press as before. */
  function outroGuard() { let at = -1e9; return (t) => { const go = t - at <= 3000; at = go ? -1e9 : t; return go; }; }
  /** what hides the picture from the viewers right now, and the key that brings it back; null = nothing. held = the outro's black, show = the Mask page's show state */
  function hiddenBy(s) {
    if (s && s.held) return { by: 'outro', text: 'Your stream is black (Outro)', key: 'Show my picture' };
    if (s && s.outro) return { by: 'outro', text: 'The Outro is playing', key: 'Show my picture' };
    if (s && s.show && s.show.state === 'real') return { by: 'transform', text: 'Your mask is hidden (Transform)', key: 'Bring it back' };
    return null;
  }
  /** what a word of the stage says about the Outro; null = nothing. A stage page that has just opened shows the picture */
  function outroOf(m) {
    if (m.t === 'avatar-hello') return { outro: false, held: false };
    return m.t === 'v9-showpack-ack' ? { outro: m.main === 'outro', held: !!m.held } : null;
  }
  /** the message for a press, from what the card holds: -> { msg } or { why } (what he must do first) */
  function messageFor(id, f, Seq, n) {
    const m = { t: Seq.MSG, do: id, n, vol: Number.isFinite(f.vol) ? f.vol : 0.8 };
    if (id === 'opener') { const l = [f.title1, f.title2].map((x) => Seq.text(String(x || ''), 14)).filter(Boolean); if (l.length) m.title = l; }
    if (id === 'next') { m.title = Seq.text(String(f.song || ''), 60); m.name = Seq.text(String(f.sender || ''), 28); if (!m.title && !m.name) return { why: 'Type the song (or wait for LIVE Link to send it) first.' }; }
    if (id === 'score') { const s = Seq.cleanScore(f.score); if (s === null) return { why: 'Type the score first (0 to 10).' }; m.score = s; }
    const c = Seq.cleanCmd(m); if (!c) return { why: 'That press could not be sent.' };
    c.vol = m.vol;
    return { msg: c };
  }

  const CSS = `
#sp, #spSheet { --c: #ff1f3d; --c2: #b0001c; --ink: #f4efe9; --dim: #a39a93; font-family: "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif; color: var(--ink); box-sizing: border-box; }
#sp *, #spSheet * { box-sizing: border-box; }
#sp { display: grid; grid-template-rows: auto 1fr auto; gap: 6px; padding: 8px; border-radius: 12px; border: 1px solid rgba(255,31,61,.5); background: linear-gradient(180deg, #1a0a0c, #0b0505); min-width: 0; }
#sp.sp-float { position: fixed; left: 50%; bottom: 8px; transform: translateX(-50%); width: min(980px, calc(100vw - 16px)); z-index: 70; box-shadow: 0 10px 40px rgba(0,0,0,.7), 0 0 0 1px rgba(0,0,0,.6); }
#sp .sp-h { display: flex; align-items: center; gap: 8px; min-height: 22px; }
#sp .sp-h b { font: 800 14px/1 "Chakra Petch", sans-serif; letter-spacing: .22em; color: var(--c); }
#sp .sp-h i { flex: 1; font: 600 12px/1.2 "Chakra Petch", sans-serif; color: var(--dim); font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#sp .sp-h i.sp-warn { color: #fff; background: var(--c2); padding: 3px 8px; border-radius: 6px; animation: spBlink 1s steps(2) infinite; }
@keyframes spBlink { 50% { background: var(--c); } }
#sp .sp-h button { font: 700 11px/1 "Chakra Petch", sans-serif; letter-spacing: .1em; color: var(--ink); background: #241214; border: 1px solid rgba(255,255,255,.18); border-radius: 6px; padding: 5px 8px; cursor: pointer; }
#sp .sp-b { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
#sp.sp-in .sp-b { grid-template-columns: repeat(3, minmax(0, 1fr)); }
#sp .sp-btn { position: relative; min-height: 62px; padding: 8px 6px 6px; border-radius: 10px; border: 1px solid rgba(255,31,61,.55); background: linear-gradient(180deg, #33090f, #170507); color: var(--ink); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; overflow: hidden; }
#sp .sp-btn b { font: 800 clamp(13px, 1.5vw, 19px)/1 "Chakra Petch", sans-serif; letter-spacing: .08em; }
#sp .sp-btn small { font: 600 10px/1.1 "Chakra Petch", sans-serif; color: var(--dim); white-space: nowrap; }
#sp .sp-btn kbd { position: absolute; top: 4px; right: 5px; font: 700 10px/1 "Oxanium", "Chakra Petch", sans-serif; color: #fff; background: rgba(0,0,0,.55); border: 1px solid rgba(255,255,255,.25); border-radius: 4px; padding: 2px 5px; }
#sp .sp-btn[data-tone="hot"] { background: radial-gradient(130% 130% at 50% 0%, #ff3b55, #b0001c 55%, #3d0610); border-color: #ff8a9a; box-shadow: 0 0 16px rgba(255,31,61,.45), inset 0 1px 0 rgba(255,255,255,.3); }
#sp .sp-btn[data-tone="hot"] small { color: #ffd9dd; }
#sp .sp-btn[data-tone="big"] { border-color: rgba(233,226,220,.6); background: linear-gradient(180deg, #2c2725, #120f0e); }
#sp .sp-btn:hover { filter: brightness(1.2); }
#sp .sp-btn:active, #sp .sp-btn.sp-hit { transform: scale(.96); filter: brightness(1.5); }
#sp .sp-btn.sp-on { outline: 2px solid #fff; outline-offset: -3px; }
#sp .sp-btn.sp-nokey kbd { opacity: .35; text-decoration: line-through; }
#sp .sp-f { display: grid; grid-template-columns: 2.2fr 1.3fr .7fr 1fr 1fr; gap: 6px; }
#sp.sp-in .sp-f { grid-template-columns: 1.6fr 1fr .7fr; }
#sp.sp-in .sp-f .sp-t { display: none; }
#sp .sp-f label { display: flex; flex-direction: column; gap: 2px; font: 700 9px/1 "Chakra Petch", sans-serif; letter-spacing: .14em; color: var(--dim); text-transform: uppercase; min-width: 0; }
#sp .sp-f input { width: 100%; min-width: 0; height: 26px; padding: 0 7px; border-radius: 6px; border: 1px solid rgba(255,255,255,.2); background: #0d0707; color: var(--ink); font: 600 13px/1 "Chakra Petch", sans-serif; }
#sp .sp-f input:focus { outline: 1px solid var(--c); border-color: var(--c); }
#sp .sp-f input.sp-need { border-color: var(--c); box-shadow: 0 0 0 2px rgba(255,31,61,.35); }
#spSheet { position: fixed; inset: 0; z-index: 90; background: rgba(5,3,3,.86); display: flex; align-items: center; justify-content: center; }
#spSheet[hidden] { display: none; }
#spSheet .sp-card { width: min(640px, 92vw); border-radius: 14px; border: 1px solid rgba(255,31,61,.6); background: linear-gradient(180deg, #1c0b0d, #0a0505); padding: 18px 20px 14px; box-shadow: 0 20px 80px rgba(0,0,0,.8); }
#spSheet h2 { margin: 0 0 4px; font: 800 20px/1 "Chakra Petch", sans-serif; letter-spacing: .2em; color: var(--c); }
#spSheet p { margin: 0 0 12px; font: 600 12px/1.3 "Chakra Petch", sans-serif; color: var(--dim); }
#spSheet table { width: 100%; border-collapse: collapse; }
#spSheet td { padding: 7px 6px; border-top: 1px solid rgba(255,255,255,.08); font: 600 13px/1.25 "Chakra Petch", sans-serif; vertical-align: middle; }
#spSheet td:first-child { width: 78px; }
#spSheet td:nth-child(2) { width: 120px; font-weight: 800; letter-spacing: .08em; }
#spSheet td:last-child { color: var(--dim); }
#spSheet kbd { display: inline-block; min-width: 44px; text-align: center; font: 800 15px/1 "Oxanium", "Chakra Petch", sans-serif; color: #fff; background: #2a0d11; border: 1px solid rgba(255,31,61,.7); border-bottom-width: 3px; border-radius: 7px; padding: 6px 8px; }
`;

  function boot(root) {
    const doc = root.document, Seq = root.VTShowPackSeq;
    if (!Seq || !doc || root.VTShowPackBoard.live) return false;
    if (/[?&]showpack=0(?:&|$)/.test((root.location && root.location.search) || '')) return false;
    const start = () => {
      if (root.VTShowPackBoard.live || !doc.body) return;
      const $ = (id) => doc.getElementById(id);
      const mk = (tag, cls, id) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; return e; };
      const st = mk('style'); st.textContent = CSS; doc.head.appendChild(st);
      const card = mk('section', 'sp-float', 'sp'); card.setAttribute('aria-label', 'Show');
      card.innerHTML = '<div class="sp-h"><b>SHOW</b><i id="spSay">One press each. H = the keys.</i><button type="button" id="spKeys">Keys \u00b7 H</button></div><div class="sp-b"></div>'
        + '<div class="sp-f"><label>Song<input id="spSong" maxlength="60" placeholder="from LIVE Link, or type it"></label><label>Sent by<input id="spSender" maxlength="28" placeholder="@name"></label><label>Score<input id="spScore" inputmode="decimal" maxlength="4" placeholder="0-10"></label>'
        + '<label class="sp-t">Show title<input id="spT1" maxlength="14"></label><label class="sp-t">line 2<input id="spT2" maxlength="14"></label></div>';
      const row = card.querySelector('.sp-b'), btn = {};
      for (const b of BUTTONS) {
        const e = mk('button', 'sp-btn'); e.type = 'button'; e.dataset.id = b.id; if (b.tone) e.dataset.tone = b.tone;
        e.innerHTML = '<b></b><small></small><kbd></kbd>'; e.children[0].textContent = b.label; e.children[1].textContent = b.sub; e.children[2].textContent = KEY_LABEL[KEYS[b.id]];
        e.title = b.label + ' (' + KEY_LABEL[KEYS[b.id]] + ')'; e.addEventListener('click', () => press(b.id)); row.appendChild(e); btn[b.id] = e;
      }
      doc.body.appendChild(card);
      const sheet = mk('div', '', 'spSheet'); sheet.hidden = true; sheet.setAttribute('role', 'dialog');
      sheet.innerHTML = '<div class="sp-card"><h2>SHOW KEYS</h2><p>Only this window shows this. Keys work while you are not typing in a box.</p><table></table></div>';
      const tb = sheet.querySelector('table');
      for (const [k, name, what] of SHEET) { const tr = mk('tr'); tr.innerHTML = '<td><kbd></kbd></td><td></td><td></td>'; tr.children[0].firstChild.textContent = k; tr.children[1].textContent = name; tr.children[2].textContent = what; tb.appendChild(tr); }
      sheet.addEventListener('click', () => { sheet.hidden = true; });
      doc.body.appendChild(sheet);
      $('spKeys').addEventListener('click', () => { sheet.hidden = !sheet.hidden; });

      // what he typed is kept in this window
      const PREF = 'vt-showpack';
      let pref = {}; try { pref = JSON.parse(root.localStorage.getItem(PREF) || '{}') || {}; } catch (e) { pref = {}; }
      const save = () => { try { root.localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* not kept */ } };
      const T1 = $('spT1'), T2 = $('spT2'), song = $('spSong'), sender = $('spSender'), score = $('spScore');
      T1.value = typeof pref.t1 === 'string' ? pref.t1 : Seq.COPY.title[0]; T2.value = typeof pref.t2 === 'string' ? pref.t2 : Seq.COPY.title[1];
      for (const [el, k] of [[T1, 't1'], [T2, 't2']]) el.addEventListener('change', () => { pref[k] = el.value; save(); });
      // A manual field belongs only to the song context in which the host typed it.
      const draftFor = new Map();
      let draftEpoch = 0;
      for (const field of [song, sender, score]) field.addEventListener('input', () => {
        if (field.value) draftFor.set(field, draftEpoch); else draftFor.delete(field);
      });
      const sayEl = $('spSay'); let sayUntil = 0, warn = '';
      const paintSay = () => { const w = warn && performance.now() > sayUntil; if (w) sayEl.textContent = warn; sayEl.classList.toggle('sp-warn', !!w); };
      const say = (t) => { sayEl.textContent = t; sayEl.classList.remove('sp-warn'); sayUntil = performance.now() + 3500; setTimeout(() => { if (performance.now() >= sayUntil) { if (!warn) sayEl.textContent = 'One press each. H = the keys.'; paintSay(); } }, 3600); };

      // the default world: once, a saved plain Black becomes the show's first world (a Black he picks afterwards stays his)
      const worldOnce = () => {
        try {
          if (pref.world1) return true; const vt = root.__vt, L = root.VTLogic;
          if (!vt || !vt.settings || !L || typeof vt.setMaskBg !== 'function') return false;
          if (vt.settings.maskBg === 'black' && L.maskBgKnown(Seq.DEFAULT_WORLD)) vt.setMaskBg(Seq.DEFAULT_WORLD);
          pref.world1 = 1; save(); return true;
        } catch (e) { return true; }
      };
      let wTry = 0; const wTimer = setInterval(() => { if (worldOnce() || ++wTry > 40) clearInterval(wTimer); }, 500);

      // the relay
      let sock = null, retry = null, n = Date.now() % 1000000, onAirSong = '', expireSong = null;
      let linkedTitle = '', validUntil = 0;
      function clearLinkedSong() {
        clearTimeout(expireSong);
        if (!onAirSong) return;
        onAirSong = ''; ++draftEpoch;
        linkedTitle = ''; validUntil = 0;
        if (!draftFor.has(song)) song.value = '';
      }
      function onMsg(text) {
        let m; try { m = JSON.parse(text); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'v8-show') {
          if (!m.s) { clearLinkedSong(); return; }
          const s=m.s, age=Date.now()-m.rx;
          if (!Number.isSafeInteger(m.rx) || age < -1500 || age >= 15000 ||
              (s.context && s.context.state !== 'ready') || s.onAir !== true || !s.song?.id) {
            clearLinkedSong(); return;
          }
          const key=(s.context?.serial||0)+'/'+s.song.id;
          if (key !== onAirSong) { clearLinkedSong(); onAirSong=key; ++draftEpoch; }
          // Public artist credit is not a sender. A grade is always the host’s own decision.
          linkedTitle=Seq.text(s.song.title||'',60);
          validUntil=Math.min(m.rx,Date.now())+15000;
          if (!draftFor.has(song) && doc.activeElement !== song) song.value=linkedTitle;
          clearTimeout(expireSong);
          expireSong=setTimeout(clearLinkedSong,15000-Math.max(0,age));
        }
        else hear(m);
      }
      /** what the stage says. From the window's own connection (js/vtuber.js): this board's socket does not get it when host access is on */
      function hear(m) {
        const o = outroOf(m); if (!o) return;
        held = o.held; outro = o.outro; paintHidden();
        if (m.t === Seq.ACK) {
          warn = m.idle ? 'TRACKING LOST: the idle face is on air' : m.held ? 'OUTRO: the stream is black. Show my picture ends it.' : '';
          for (const b of BUTTONS) btn[b.id].classList.toggle('sp-on', m.main === b.id);
          paintSay();
        }
      }
      function connect() {
        retry = null;
        try { sock = new root.WebSocket('ws://' + root.location.host + '/ws'); } catch (e) { sock = null; retry = setTimeout(connect, 2000); return; }
        sock.onclose = () => { clearLinkedSong(); sock = null; if (!retry) retry = setTimeout(connect, 1500); };
        sock.onerror = () => { try { sock && sock.close(); } catch (e) { /* closing */ } };
        sock.onmessage = (e) => { if (typeof e.data === 'string') onMsg(e.data); };
      }
      const send = (m) => { if (!sock || sock.readyState !== 1) return false; sock.send(JSON.stringify(m)); return true; };
      const volNow = () => { try { const B = root.VTBoardLogic; const p = B && B.PREF ? JSON.parse(root.localStorage.getItem(B.PREF) || 'null') : null; const v = p && Number(p.vol); return Number.isFinite(v) ? Math.max(0, Math.min(1, v > 1 ? v / 100 : v)) : 0.8; } catch (e) { return 0.8; } };

      // the notice on the desk's own picture (never on stream)
      let held = false, outro = false, hiddenEl = null;
      function paintHidden() {
        const vt = root.__vt; let show = null;
        try { const st = vt && vt.settings; if (st && st.mask && !st.camMode && typeof vt.showAck === 'function') show = vt.showAck(); } catch (e) { show = null; }
        const h = hiddenBy({ held, outro, show });
        if (!hiddenEl) {
          if (!h) return;
          const stage = doc.querySelector('#rdLive .rd-stage'); if (!stage) return;
          hiddenEl = mk('button', '', 'rdHidden'); hiddenEl.type = 'button'; hiddenEl.innerHTML = '<span></span><b></b>'; hiddenEl.hidden = true;
          hiddenEl.addEventListener('click', () => {
            if (hiddenEl.dataset.by === 'outro') send({ t: Seq.MSG, do: 'clear', n: ++n });
            else { try { root.__vt.showCmd({ do: 'toMask' }); } catch (e) { /* the page is not there */ } }
          });
          stage.appendChild(hiddenEl);
        }
        if (hiddenEl.hidden !== !h) hiddenEl.hidden = !h;
        if (h && (hiddenEl.dataset.by !== h.by || hiddenEl.children[0].textContent !== h.text)) { hiddenEl.dataset.by = h.by; hiddenEl.children[0].textContent = h.text; hiddenEl.children[1].textContent = h.key; }
      }
      setInterval(paintHidden, 700);
      const endKey = outroGuard();

      function press(id) {
        if (id === 'sheet') { sheet.hidden = !sheet.hidden; return true; }
        if (id === 'clear') { if (!sheet.hidden) { sheet.hidden = true; return true; } const ok = send({ t: Seq.MSG, do: 'clear', n: ++n }); if (ok) say('Everything off.'); return ok; }
        const vs = root.__vt && root.__vt.settings;
        if (id === 'opener' && root.RVOpening && vs && (!vs.mask || vs.camMode)) { say('This 12 second title plays on a mask only. Use Opening for the countdown.'); return false; }
        if (id === 'next' || id === 'score') {
          if (onAirSong && Date.now() >= validUntil) clearLinkedSong();
          for (const field of id === 'next' ? [song, sender] : [score]) {
            if (draftFor.has(field) && draftFor.get(field) !== draftEpoch) {
              const label = field === song ? 'Song' : field === sender ? 'Sent by' : 'Score';
              say('Track changed. Edit or clear ' + label + ' before sending.');
              return false;
            }
          }
          if (id === 'next' && !draftFor.has(song)) song.value=linkedTitle;
        }
        const r = messageFor(id, { title1: T1.value, title2: T2.value, song: song.value, sender: sender.value, score: score.value, vol: volNow() }, Seq, ++n);
        if (!r.msg) { say(r.why); const el = id === 'score' ? score : song; el.classList.add('sp-need'); setTimeout(() => el.classList.remove('sp-need'), 2500); return false; }
        if (!send(r.msg)) { say('Not sent: the window is not linked to the avatar page yet.'); return false; }
        if (id === 'clip') send({ t: 'host-req', req: 'clip-that' });
        const b = btn[id]; if (b) { b.classList.add('sp-hit'); setTimeout(() => b.classList.remove('sp-hit'), 160); }
        say({ opener: 'OPENER is running (12 s).', next: 'NEXT SONG is on stream.', score: 'SCORE: ' + (r.msg.score !== undefined ? r.msg.score.toFixed(1) : '') + ' lands in 3.6 s.', drop: 'DROP!', clip: 'CLIP marked.', outro: 'OUTRO is running. It ends in black. Show my picture ends that.' }[id] || '');
        return true;
      }
      // the keys (capture: before the window's own; a key he set for a show move wins; never while typing)
      root.addEventListener('keydown', (e) => {
        if (e.defaultPrevented) return;
        const vt = root.__vt, L = root.VTLogic, K = root.VTDeck2Logic;
        const typing = K && typeof K.typingIn === 'function' ? K.typingIn(e.target) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || !!(e.target && e.target.isContentEditable);
        if (e.code === 'Enter' && typing && card.contains(e.target)) { e.target.blur(); return; }
        const taken = L && vt && vt.settings && typeof L.keyAction === 'function' ? L.keyAction(vt.settings.v8Keys, e.code) : '';
        const id = keyFor({ code: e.code, repeat: e.repeat, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey, typing, keyWait: !!(vt && vt.v8 && vt.v8.keyWait), taken: !!taken });
        if (!id) return;
        if (id === 'clear') { if (!sheet.hidden || !doc.querySelector('[role="dialog"]:not([hidden]):not(#spSheet)')) press('clear'); return; }      // Esc stays everyone's (the board stops its sounds on it too); with a picker open it only closes that
        e.preventDefault(); e.stopImmediatePropagation();
        if (id === 'opener' && root.RVOpening) { root.RVOpening.press(); return; }      // one meaning for Opening everywhere: the countdown (js/host28/opening.js)
        if (id === 'outro' && !endKey(root.performance.now())) { say('Press End again to play the outro. It ends in black.'); return; }
        press(id);
      }, true);
      // a show key of his own on one of ours: the button says so
      setInterval(() => { try { const vt = root.__vt, L = root.VTLogic; if (!vt || !L || typeof L.keyAction !== 'function') return; for (const b of BUTTONS) btn[b.id].classList.toggle('sp-nokey', !!L.keyAction(vt.settings.v8Keys, KEYS[b.id])); } catch (e) { /* as it was */ } }, 2000);
      // into the one-screen board when it is there (it builds itself up to 15 s after the page)
      let tries = 0; const dock = setInterval(() => { const g = $('bdGrid'); if (g) { clearInterval(dock); const sec = mk('section', 'bd-grp', 'bdGrp-showpack'); sec.dataset.tone = 'crimson'; card.classList.remove('sp-float'); card.classList.add('sp-in'); sec.appendChild(card); g.insertBefore(sec, g.firstChild); } else if (++tries > 40) clearInterval(dock); }, 500);
      connect();
      root.VTShowPackBoard.live = { press, card, sheet, say, hear };
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
    return true;
  }
  return { KEYS, KEY_LABEL, BUTTONS, SHEET, keyFor, messageFor, outroGuard, hiddenBy, outroOf, boot, live: null };
});
