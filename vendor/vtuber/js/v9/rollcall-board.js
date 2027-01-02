// V9 ROLL CALL: the board that takes the stream for 90 s (review/V9-ROLLCALL-NOTES.md).
// The host presses "Roll call" on the deck; LIVE Link runs it with the site and tells this page with two event kinds
// (js/mask-wire.js cleanRollcall): `rollcall` { phase: start | update | end | error, endsAt, present, count, moved,
// status } and `linked` { name: handle, text: username }. This file is the board itself:
//   VTRollcall.createModel()          the board's brain, no browser: event(e, t) -> taken?, view(t), active(t)
//   VTRollcall.rowsFor(view, places)  which name sits in which place (a place keeps its name; the newest stay on)
//   VTRollcall.endLine(view)          "12 present: their songs moved up"
//   VTRollcall.layer()                avatar.html only: the DOM layer (made on the first event, asleep otherwise)
// When it ends: at LIVE Link's `end`, or at an `error` whose endsAt is now (LIVE Link: "it is over"; any other error is a
// line on the board), or by itself 15 s past its zero when LIVE Link goes quiet. While LIVE Link is still ending (a slow
// site, a retry) it says so with a bare `update` every 5 s and the board waits for it, never past zero + 60 s.
// The deck's off switch (SETTINGS > Gifts > Roll call, ctx.off): no new board and no "Linked" toast; a board that is
// already up goes at once (controller ruling Dec 3: hidden on the next frame, the Mask glides home, nothing after it).
// The picture: title ROLL CALL, a countdown ring (a game timer: 90 ticks, a pop every second, hot in the last ten),
// "Say anything to check in", the QR + reactivvibeai.com/link-tiktok, names dropping in with check
// marks, the end beat. While it is up the Mask (or Ryo / Melanie) steps aside into the corner frame; in camera mode
// the board is glass over his real camera instead.
// OFF = NOTHING: until the first `rollcall` / `linked` event this file makes no element, no style, no frame callback and
// no request. Brand: warm black, crimson, chrome. Font: the Chakra Petch Bold that ships (vendor/fonts), for the labels
// AND the numbers, loaded under its own name ("RC Chakra Petch") so the stream never depends on what this PC has
// installed. Nothing is downloaded; the QR is a file made once (tools/make-qr.js), never computed here.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTRollcall = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const DURATION_MS = 90000;      // a roll call whose length LIVE Link did not say (an older LIVE Link: 90 s)
  // DEC 9 (the owner: "roll call is too short"): the length is the host's now (5 minutes as standard, his own up to 15),
  // LIVE Link says it in `endsAt`; the board draws whatever it is told, never longer than MAX_MS.
  const MAX_MS = 900000;
  /** the clock's figure: seconds up to 99, minutes:seconds above */
  const clockText = (sec) => { const s = Math.max(0, Math.round(Number(sec) || 0)); return s > 99 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s); };
  /** how many of the ring's 90 ticks are lit with `frac` of the time left (a 90 s roll call: one a second, as before) */
  const ticksLit = (frac) => Math.max(0, Math.min(90, Math.ceil((Number(frac) || 0) * 90 - 1e-6)));
  const FALLBACK_MS = 15000;      // no word from LIVE Link this long past the zero (or past its last word while it ends): the board closes its own roll call
  const FALLBACK_CAP_MS = 60000;  // ... and never later than this past the zero, whatever LIVE Link says
  const END_BEAT_MS = 9000;       // how long the end beat holds before the Mask comes back
  const SHORT_BEAT_MS = 2500;     // the end beat of a roll call that could not run (refused, nobody on it): the line, then gone
  const EXIT_MS = 700;            // the last of that: the board leaves, the Mask grows back
  const TOAST_MS = 4000, TOAST_QUEUE = 5;
  const STAGGER_MS = 120, STAGGER_MAX_MS = 1600;      // names that arrive together land one after the other
  const LINK_URL = 'reactivvibeai.com/link-tiktok';
  const PLACES = { port: 7, land: 18 };
  const keyOf = (p) => (p.handle ? '@' + p.handle.toLowerCase() : 'u:' + p.username.toLowerCase());

  // ------------------------------------------------------------------ the brain
  function createModel() {
    let run = null;               // { startAt, endsAt, heardAt, names: [{ username, handle, key, at }], count, moved, status, doneAt, endKind, beat }
    const toasts = [];            // { text, sub, from }
    let off = false;              // the deck's switch is off: no new board, no toast
    const api = { starts: 0 };
    const open = (t, endsAt, status) => {
      const ok = typeof endsAt === 'number' && endsAt > t + 3000 && endsAt <= t + MAX_MS + 1500;
      run = { startAt: t, endsAt: ok ? endsAt : t + DURATION_MS, heardAt: t, names: [], count: 0, moved: 0, status: status || '', doneAt: 0, endKind: '', beat: END_BEAT_MS };
      api.starts++;
    };
    const setNames = (list, t) => {
      if (!Array.isArray(list)) return;
      const old = new Map(run.names.map((n) => [n.key, n]));
      let fresh = 0;
      run.names = list.map((p) => {
        const key = keyOf(p), was = old.get(key);
        if (was) return was;
        return { username: p.username || '@' + p.handle, handle: p.handle || '', key, at: t + Math.min(STAGGER_MAX_MS, fresh++ * STAGGER_MS) };
      });
    };
    const finish = (t, kind) => {
      run.doneAt = t; run.endKind = kind;
      // nothing to show (refused, or nobody on it and no answer): the line, then the Mask is back
      run.beat = kind !== 'end' && !run.count && !run.names.length ? SHORT_BEAT_MS : END_BEAT_MS;
    };
    /** when the board closes its own roll call: 15 s past the zero, or past LIVE Link's last word if it is still ending; never past zero + 60 s */
    const dueAt = (r) => Math.min(r.endsAt + FALLBACK_CAP_MS, Math.max(r.endsAt, r.heardAt) + FALLBACK_MS);
    /** the board's time has passed: the fallback end, and the board gone after its end beat */
    const settle = (t) => {
      if (!run) return;
      if (!run.doneAt && t >= dueAt(run)) finish(dueAt(run), 'timeout');
      if (run.doneAt && t - run.doneAt > run.beat && !heldAt) run = null;      // (an end beat waits out the countdown's last seconds)
    };
    /** the deck's switch: off = the toasts and a board that is up go now (controller ruling Dec 3), no new board;
     *  its later update / end find nothing running and are dropped; on again does not bring it back */
    // Keep a viewer who said HERE separate from formal attendance. No board
    // check-in or queue position is granted by this local welcome.
    const hereAt = new Map(), waiting = new Map();
    let card = null, seq = 0, shown = 0, skipped = 0, duplicates = 0;
    const pruneHere = t => {
      for (const [key, at] of hereAt) if (t - at >= 60000) hereAt.delete(key);
      if (heldAt) return;      // (held: nobody waiting is dropped, the card on screen is not used up)
      for (const [key, row] of waiting) {
        if (t - row.at < 65000) break;
        waiting.delete(key); skipped++;
      }
      if (card && t >= card.from + card.duration) card = null;
    };
    function welcome(e, t) {
      if (off || !e.name) return false;
      const name = Array.from(String(e.name).normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim().replace(/^@+/, '')).slice(0, 40).join('');
      if (!name) return false;
      // Sharing a nickname must not merge two different TikTok handles.
      // This key is local to the welcome queue, never a check-in identity.
      const handle = typeof e.handle === 'string' && /^[A-Za-z0-9._]{1,40}$/.test(e.handle) ? e.handle.toLowerCase() : '';
      const key = typeof e.uid === 'string' && /^[1-9]\d{0,31}$/.test(e.uid) ? 'u:'+e.uid :
        handle ? 'h:'+handle : 'n:'+name.toLowerCase();
      pruneHere(t);
      if (hereAt.has(key) || waiting.has(key)) { duplicates++; return false; }
      if (waiting.size >= 256) { skipped++; return false; }
      waiting.set(key, { name, display:e.display === true, at:t });
      if (key[0] === 'u') try { root.RVMochiLive?.greet?.(e.uid); } catch { /* the banner works alone */ }
      return true;
    }
    // The crowd owns the one timer: a name is up exactly while that viewer's Mochi stands big in front with its name on.
    // A long queue is said at once: two names and "and 4 more". Without a crowd (door null) the cards below run alone.
    const shownAs = row => row.display ? row.name : '@'+row.name;
    function showDoor(door, t) {
      if (card && (!card.door || card.door !== door.id)) { if (!card.door) return null; card = null; }
      if (!door.id) return null;
      for (const [key, row] of waiting) {
        const uid = key[0] === 'u' ? key.slice(2) : '', is = uid ? door.state(uid) : '';
        if (is !== 'big' && is !== 'more') continue;
        if (!card) card = { id:++seq, door:door.id, from:t, rows:[], more:0, names:[], duration:Infinity };
        waiting.delete(key); hereAt.set(key,t); shown++;
        if (is === 'big') card.rows.push({ uid, name:shownAs(row) }); else card.more++;
      }
      if (!card) return null;
      card.names = card.rows.filter(row => door.state(row.uid) === 'big').map(row => row.name);
      if (!card.names.length) return null;
      if (card.more) card.names.push('and ' + card.more + ' more');
      return { text:card.names.length === 1 ? card.names[0] + ' is HERE' : card.names.join('  ·  '), sub:'', names:card.names.slice(), age:door.age, duration:door.age+door.left, here:true, serial:card.id };
    }
    // Rows the crowd will bring forward (or already has) are not for the cards below.
    const comes = (door, key, row, t) => {
      if (!door || key[0] !== 'u') return false;
      const is = door.state(key.slice(2));
      if (is === 'done') { waiting.delete(key); hereAt.set(key,t); return true; }
      return is !== 'none' || t - row.at < 2500;
    };
    function showHere(t) {
      pruneHere(t);
      let door = null; try { door = root.RVMochiLive?.arrival?.() || null; } catch { /* as without a crowd */ }
      if (door) { const up = showDoor(door,t); if (up) return up; }
      if (card?.door) { if (door && door.id === card.door) return null; card = null; }   // its Mochi is just landing
      if (!card && door && ![...waiting].filter(([key,row]) => !comes(door,key,row,t)).length) return null;
      if (!card && waiting.size) card = { id:++seq, from:t, names:[], duration:waiting.size>15 ? 1650 : waiting.size>3 ? 2050 : 3300 };
      if (!card) return null;
      if (t - card.from < 550) {
        for (const [key, row] of waiting) {
          if (card.names.length >= 3) break;
          if (comes(door,key,row,t)) continue;
          waiting.delete(key);
          card.names.push(shownAs(row));
          hereAt.set(key,t);
          shown++;
        }
      }
      const text = card.names.length === 1 ? card.names[0] + ' is HERE' : card.names.join('  ·  ');
      return { text, sub:'', names:card.names.slice(), age:t-card.from, duration:card.duration, here:true, serial:card.id };
    }
    api.resetWelcomes = () => {
      waiting.clear(); hereAt.clear(); card=null;
      shown=0; skipped=0; duplicates=0;
    };
    api.welcomeStatus = () => ({shown, waiting:waiting.size, skipped, repeats:duplicates});
    // SHOW 3.1 (REVIEW-B, Dec 19): the countdown's last seconds and WE ARE LIVE hold the stream for the opener. hold(true, t)
    // keeps everything (check-ins still count; Linked toasts, HERE welcomes and an end beat wait); hold(false, t) plays them
    // from now, one after the other: a toast or HERE card that was on screen plays again in full.
    let heldAt = 0;
    api.hold = (on, t) => {
      if (!Number.isFinite(t)) return;
      if (on) { if (!heldAt) heldAt = t || 1e-9; return; }
      if (!heldAt) return;
      const t0 = heldAt, d = Math.max(0, t - t0); heldAt = 0;
      let next = t; const keep = [];
      for (const x of toasts) { if (x.from + TOAST_MS <= t0) continue; x.from = next; next += TOAST_MS; keep.push(x); }
      toasts.length = 0; toasts.push(...keep);
      for (const row of waiting.values()) row.at += d;
      if (card) card.from = t;
      if (run && run.doneAt) run.doneAt = run.doneAt >= t0 ? t : run.doneAt + d;
    };
    api.held = () => !!heldAt;
    api.setOff = (v) => { off = !!v; if (off) { toasts.length = 0; waiting.clear(); hereAt.clear(); card = run = null; } };
    api.event = (e, t) => {
      if (!e || typeof e !== 'object' || !Number.isFinite(t)) return false;
      if (e.type === 'here') return welcome(e,t);
      if (e.type === 'linked') {
        if (!e.name || off) return false;
        while (!heldAt && toasts.length && toasts[0].from + TOAST_MS <= t) toasts.shift();
        if (toasts.length >= TOAST_QUEUE) return false;
        const last = toasts[toasts.length - 1];
        toasts.push({ text: 'Linked: @' + e.name, sub: e.text || '', from: last ? Math.max(t, last.from + TOAST_MS) : t });
        return true;
      }
      if (e.type !== 'rollcall') return false;
      settle(t);
      const live = !!run && !run.doneAt;
      if (e.phase === 'start') {
        if (run || off) return false;                   // one runs (or its end beat plays): no second board, the clock is not reset
        open(t, e.endsAt, e.status);
        if (e.present) { setNames(e.present, t); run.count = typeof e.count === 'number' ? e.count : run.names.length; }
        return true;
      }
      if (e.phase === 'error') {
        const over = typeof e.endsAt === 'number' && e.endsAt <= t;   // LIVE Link: the roll call is over (refused, or the site would not finish it)
        if (!run) { if (over || off) return false; open(t, e.endsAt, ''); }   // the start was lost on the way: the board still opens and says so
        else if (!live) return false;
        run.status = e.status || 'Roll call hit a problem.';
        run.heardAt = t;
        if (over) finish(t, 'error');                   // it ends here, with the line
        return true;
      }
      if (!live) return false;                          // an update / end with no roll call running
      run.heardAt = t;                                  // LIVE Link is still at it (a bare `update` while it ends says just that)
      if (e.present) setNames(e.present, t);
      if (typeof e.count === 'number') run.count = e.count; else if (e.present) run.count = run.names.length;
      if (typeof e.status === 'string') run.status = e.status;
      if (e.phase === 'update') {
        // the site's own clock (a little off ours) is taken; never longer than a roll call, never already over
        if (typeof e.endsAt === 'number' && t < run.endsAt && e.endsAt > t + 1000 && e.endsAt <= run.startAt + MAX_MS + 1500) run.endsAt = e.endsAt;
        return true;
      }
      if (typeof e.moved === 'number') run.moved = e.moved;
      else if (e.phase === 'end') run.songs = false;      // (automatic check-in: the roll call ran in LIVE Link, no song was promised a move)
      finish(t, 'end');
      return true;
    };
    api.view = (t, statusOnly=false) => {
      const out = { on: false, t, phase: '', left: 0, frac: 0, names: [], count: 0, moved: 0, status: '', endKind: '', age: 0, doneAge: 0, exiting: false, toast: null };
      if (!Number.isFinite(t)) return out;
      settle(t);
      for (const x of toasts) if (t >= x.from && t < x.from + TOAST_MS) { out.toast = { text: x.text, sub: x.sub, age: t - x.from }; break; }
      if (!out.toast && !statusOnly) out.toast = showHere(t);
      else if (out.toast && card && !statusOnly) card.from = t;
      if (!run) return out;
      const total = run.endsAt - run.startAt, leftMs = Math.max(0, run.endsAt - t);
      out.on = true; out.phase = run.doneAt ? 'done' : leftMs > 0 ? 'run' : 'tally';
      out.left = Math.ceil(leftMs / 1000 - 1e-6) || 0; out.frac = Math.min(1, leftMs / total);
      out.names = run.names; out.count = run.count; out.moved = run.moved; out.status = run.status; out.endKind = run.endKind; if (run.songs === false) out.songs = false;
      out.age = t - run.startAt; out.doneAge = run.doneAt ? t - run.doneAt : 0; out.exiting = !!run.doneAt && t - run.doneAt > run.beat - EXIT_MS;
      return out;
    };
    /** is there anything to draw at t (a board, or a toast now or still waiting)? */
    api.active = (t) => { settle(t); pruneHere(t); return !!run || !!card || !!waiting.size || (heldAt ? toasts.length > 0 : toasts.some((x) => t < x.from + TOAST_MS)); };
    return api;
  }

  /**
   * Which name sits in which of the board's places. Up to `places` names: in check-in order. More: name number j sits
   * in place j % places and the newest `places` names are on, so a new check-in replaces ONE row (the oldest) and
   * every other row stays where it is. -> [{ slot, username, handle, key, at, landed, check }]
   */
  function rowsFor(view, places) {
    const names = (view && view.names) || [], n = names.length, all = Math.max(1, places | 0), t = view ? view.t : 0;
    // more came than there are places: the last place says how many more
    const total = Math.max(n, (view && view.count) || 0), over = all > 1 && total > all && n >= all, cap = over ? all - 1 : all;
    const rows = [];
    for (let j = Math.max(0, n - cap); j < n; j++) { const p = names[j]; rows.push({ slot: n > cap ? j % cap : j, username: p.username, handle: p.handle, key: p.key, at: p.at, landed: t >= p.at, check: true }); }
    if (over) rows.push({ slot: cap, username: '+' + (total - cap) + ' more', handle: '', key: 'more', at: 0, landed: true, check: true, more: true });
    return rows.sort((a, b) => a.slot - b.slot);
  }

  /** the end beat, in words */
  function endLine(v) {
    const n = (v && v.count) || 0, moved = (v && v.moved) || 0, kind = v && v.endKind;
    // the site never finished it (LIVE Link gave up, or no answer 15 s past zero): the songs are not known to have moved (the
    // site may still finish it on its side, as LIVE Link's own line says), so the plate claims nothing about them
    if (kind === 'error' || kind === 'timeout') return n ? n + ' present: ' + (kind === 'error' ? 'songs not confirmed' : 'no answer from ReactivVibe') : 'Roll call could not finish';
    if (!n) return 'Thank you: see you at the next roll call';
    if (v.songs === false) return n + ' present: thank you for being here';
    if (!moved) return n + ' present: no waiting songs to move';
    if (moved < n) return n + ' present: ' + moved + (moved === 1 ? ' song' : ' songs') + ' moved up';   // walk-ins are present too, only linked viewers' songs move
    return n + ' present: ' + (n === 1 ? 'their song' : 'their songs') + ' moved up';
  }
  /** the end plate's two lines. SHOW FIX 6 (Dec 4): a roll call LIVE Link refused or gave up on, with nobody on it, ends on the
   *  REASON LIVE Link gave (its last line), never on a bare "could not finish": "cause: what to do" is the plate as it is
   *  ("Roll call works when your TikTok LIVE is on" / "go LIVE first"); any other line goes under the old words */
  const endParts = (v) => {
    const s = endLine(v), k = s.indexOf(': ');
    if (v && v.endKind === 'error' && !v.count) {
      const why = typeof v.status === 'string' ? v.status.trim().replace(/\.+$/, '') : '', c = why.indexOf(': ');
      if (why) return c > 0 ? [why.slice(0, c), why.slice(c + 2)] : [s, why];
    }
    return k < 0 ? [s, v && (v.endKind === 'error' || v.endKind === 'timeout') ? '' : v && v.songs === false ? 'Say anything next time' : 'Link your TikTok to count next time'] : [s.slice(0, k), s.slice(k + 2)];
  };

  // ------------------------------------------------------------------ the layer (avatar.html)
  const doc = root.document;
  // Linking is optional. This cue carries no check-in command, viewer
  // information, website request, countdown or song action.
  let linkPanel=null,linkTimer=null,linkTick=null,linkAt=null;
  // Dec 25: the card stood on the host's mouth. Sizes and places are in the 720 x 1280 picture; the code itself is 150 (225 px on a 1080 stream) in each shape.
  const LINK_SHAPES=[{shape:'wide',w:518,h:154,xs:[71]},{shape:'slim',w:280,h:154,xs:[340,40]},{shape:'tile',w:160,h:192,xs:[40,460]}],LINK_TOP=198,LINK_LOW=798,LINK_UNDER=262;      // LINK_UNDER: the row under the small song bar
  /** where the card stands: clear of the face, the film, the boss bars, signs and cards, above TikTok's comments. `last` stays while it is still clear */
  function linkPlace(room,last){
    const f=Number.isFinite(room?.face?.eye)?room.face:{x:360,eye:560,faceW:180,faceH:200},taken=(room?.taken||[]).filter(r=>r&&r.w>0&&r.h>0);
    const hits=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
    // a camera face (Face Cam) is measured from its middle, so its sides, brow and chin are farther out than a drawn host's
    const [side,brow,chin]=f.real?[1,.62,1.02]:[.64,.24,.58];
    const face=m=>({x:f.x-(side+m)*f.faceW,y:f.eye-(brow+m)*f.faceH,w:2*(side+m)*f.faceW,h:(brow+chin+2*m)*f.faceH});
    const clear=(p,m)=>!hits(p,face(m))&&!taken.some(r=>hits(p,r));
    if(last&&last.y>=LINK_TOP&&clear(last,0))return last;
    const near=face(.02),edges=[near,...taken];
    for(const s of LINK_SHAPES){
      const ys=[LINK_LOW-s.h,LINK_UNDER,...edges.map(r=>Math.ceil(r.y+r.h)+4),LINK_TOP,...edges.map(r=>Math.floor(r.y-s.h)-4)].filter(y=>y>=LINK_TOP&&y+s.h<=LINK_LOW);
      for(const y of ys)for(const x of s.xs){const p={shape:s.shape,x,y,w:s.w,h:s.h,qr:150};if(clear(p,.02))return p;}
    }
    // A face that fills the picture: the tile goes to the corner farthest from its middle.
    const s=LINK_SHAPES[2],mid=f.eye+.17*f.faceH;let best=null,far=-1;
    for(const x of s.xs)for(const y of [LINK_TOP,LINK_LOW-s.h]){
      const p={shape:'tile',x,y,w:s.w,h:s.h,qr:150},d=Math.hypot(x+s.w/2-f.x,y+s.h/2-mid)-(taken.some(r=>hits(p,r))?1e4:0);
      if(best===null||d>far){best=p;far=d;}
    }
    return best;
  }
  function linkMove(){
    if(!linkPanel)return;
    // The roll call board shows this code itself: never two. The card waits, and the board's own code grows and glows instead.
    let up=false;try{up=!!theLayer?.up?.();theLayer?.call?.(up);}catch{/* no board */}
    linkPanel.style.display=up?'none':'flex';
    if(up){if(linkAt)try{root.RVStage?.link?.(null);}catch{/* no stage */}linkAt=null;return;}
    let room=null;try{room=root.RVStage?.linkRoom?.()||null;}catch{/* the middle of the picture is taken as the face */}
    const p=linkPlace(room,linkAt);
    if(linkAt&&p.shape===linkAt.shape&&p.x===linkAt.x&&p.y===linkAt.y)return;
    linkAt=p;linkPanel.dataset.shape=p.shape;
    const s=linkPanel.style,u='min(100vw,56.25vh)/720';
    s.left='calc(50% + '+(p.x-360)+'*'+u+')';s.top='calc(50% + '+(p.y-640)+'*'+u+')';s.width='calc('+p.w+'*'+u+')';s.height='calc('+p.h+'*'+u+')';
    s.flexDirection=p.shape==='tile'?'column':'row';s.gap=p.shape==='wide'?'2.2em':p.shape==='slim'?'1.2em':'.6em';s.padding=p.shape==='wide'?'0 1.6em 0 .2em':p.shape==='slim'?'0 .5em 0 .2em':'.5em';
    const [name,title,text,url]=linkPanel.lastElementChild.children,wide=p.shape==='wide';
    name.style.display=url.style.display=text.style.display=wide?'':'none';
    title.textContent=wide?'Join the front row':p.shape==='tile'?'Scan to link':'Scan to link your TikTok';title.style.fontSize=wide?'3.6em':p.shape==='tile'?'2.9em':'3em';
    linkPanel.lastElementChild.style.textAlign=p.shape==='tile'?'center':'';
    try{root.RVStage?.link?.({x:p.x,y:p.y,w:p.w,h:p.h});}catch{/* the bar and the timer stay where they are */}
  }
  function linking(on){
    if(linkTimer!=null)root.clearTimeout(linkTimer);
    linkTimer=null;
    if(!on){
      if(linkTick!=null)root.clearInterval(linkTick);linkTick=null;linkAt=null;
      if(linkPanel)try{theLayer?.call?.(false);root.RVStage?.link?.(null);}catch{/* no stage */}
      linkPanel?.remove();linkPanel=null;return;
    }
    if(!doc?.body||linkPanel)return;
    const panel=doc.createElement('div'),qr=doc.createElement('img');
    panel.id='rcLinkCard';
    panel.style.cssText='position:fixed;pointer-events:none;z-index:112;display:flex;align-items:center;box-sizing:border-box;overflow:hidden;background:linear-gradient(132deg,#411321,#180c12 64%);border:.28em solid #cb475a;border-radius:1.6em;box-shadow:0 1em 3em #0008;color:#fff3e9;transition:left .35s,top .35s;font:600 min(1vw,.5625vh)/1.15 "DK Chakra Petch",Bahnschrift,sans-serif';
    qr.src=HERE+'assets/v9/rollcall/link-qr.svg';
    qr.alt='Link TikTok to ReactivVibeAI';
    // the picture has its own white rim, so the squares may use the whole tile
    qr.style.cssText='display:block;flex:none;width:20.83em;height:20.83em;background:white;border-radius:.8em;image-rendering:pixelated';
    const copy=doc.createElement('div');copy.style.cssText='min-width:0';
    copy.innerHTML='<b style="color:#ffb497;font-size:2.1em;letter-spacing:.1em">REACTIVVIBEAI</b><div style="font-weight:800;font-size:3.6em;margin:.2em 0">Join the front row</div><div style="font-size:2.28em;line-height:1.25">Link your TikTok, then say hi. Your Mochi joins the show!</div><div style="margin-top:.48em;color:#ffbcab;font-size:2.18em"></div>';
    copy.lastElementChild.textContent=LINK_URL;
    panel.append(qr,copy);doc.body.appendChild(panel);linkPanel=panel;
    linkMove();linkTick=root.setInterval(linkMove,250);
    linkTimer=root.setTimeout(()=>linking(false),20000);
  }
  const HERE = (doc && doc.currentScript && doc.currentScript.src) ? doc.currentScript.src.replace(/js\/v9\/[^/]*$/, '') : '';
  const FACE = 'RC Chakra Petch';      // vendor/fonts/ChakraPetch-Bold.woff2, made a FontFace in build()
  const LABEL = '"' + FACE + '", sans-serif';
  const NUM = LABEL;
  // sizes are in em; 1 em = a 108th of the short side (10 px at 1080)
  const CSS = [
    '#rcRoot{position:fixed;inset:0;z-index:40;pointer-events:none;overflow:hidden;display:none;font-family:' + LABEL + ';font-weight:700;color:#fff3ee;contain:layout style;-webkit-font-smoothing:antialiased}',
    '#rcRoot.rc-show{display:block}',
    '#rcRoot *{box-sizing:border-box}',
    // the backdrop: warm black, a crimson glow, chrome hairlines, a slow light that crosses it
    '.rc-back{position:absolute;inset:0;background:radial-gradient(120% 80% at 12% 8%,#5a0d18 0%,#2a0810 34%,#0d0605 68%),#0d0605;opacity:0;transition:opacity .45s ease}',
    '.rc-on .rc-back{opacity:1}.rc-cam .rc-back{opacity:.84}.rc-exit .rc-back{opacity:0;transition-duration:.6s}',
    '.rc-back::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,235,225,.045) 0 .12em,transparent .12em 3.4em);-webkit-mask-image:linear-gradient(180deg,#000,transparent 85%);mask-image:linear-gradient(180deg,#000,transparent 85%)}',
    '.rc-back::after{content:"";position:absolute;top:-20%;bottom:-20%;left:0;width:34em;background:linear-gradient(90deg,transparent,rgba(255,90,110,.13),rgba(255,240,232,.10),transparent);transform:translateX(-40em) skewX(-18deg);animation:rcSweep 7s linear infinite;will-change:transform}',
    '@keyframes rcSweep{to{transform:translateX(230em) skewX(-18deg)}}',
    '.rc-vig{position:absolute;inset:0;box-shadow:inset 0 0 18em 2em #000;opacity:.9}',
    '.rc-beat{position:absolute;inset:0;background:radial-gradient(80% 60% at 50% 40%,transparent 40%,rgba(224,31,61,.34) 100%);opacity:0}',
    '.rc-hot .rc-beat.a{animation:rcBeat 1s ease-out}.rc-hot .rc-beat.b{animation:rcBeat2 1s ease-out}',
    '@keyframes rcBeat{0%{opacity:1}100%{opacity:0}}@keyframes rcBeat2{0%{opacity:1}100%{opacity:0}}',
    // everything on the board sits in .rc-in and leaves together
    '.rc-in{position:absolute;inset:0;opacity:0;transition:opacity .3s ease}.rc-on .rc-in{opacity:1}.rc-exit .rc-in{opacity:0;transform:scale(1.04);transition:opacity .5s ease,transform .6s ease}',
    '.rc-blk{position:absolute}',
    // the title
    '.rc-kick{font-size:2.5em;letter-spacing:.42em;color:#d9c8c0;white-space:nowrap;display:flex;align-items:center;gap:.7em;opacity:0}',
    '.rc-kick i{display:block;width:.62em;height:.62em;border-radius:50%;background:#ff2d4d;box-shadow:0 0 .7em #ff2d4d;animation:rcDot 1.2s ease-in-out infinite}',
    '@keyframes rcDot{50%{opacity:.25}}',
    '.rc-on .rc-kick{animation:rcRise .5s .1s cubic-bezier(.2,.9,.2,1) both}',
    '.rc-title{font-size:13.4em;line-height:.86;letter-spacing:-.01em;white-space:nowrap;margin-top:.1em;text-transform:uppercase;display:flex;gap:.3em}',
    '.rc-port .rc-title{flex-direction:row;gap:.18em}.rc-title div{display:flex}',
    '.rc-port .rc-kick{font-size:2em;letter-spacing:.26em}.rc-port .rc-link{gap:1.5em}.rc-port .rc-how small,.rc-port .rc-how span{display:none}.rc-port .rc-how b{font-size:2.35em;line-height:1.1}.rc-port .rc-count b{font-size:5.2em}.rc-port .rc-who b{font-size:3.7em}.rc-port .rc-who small{font-size:2.1em}.rc-port .rc-hint{font-size:2.75em;letter-spacing:.03em}.rc-port .rc-wait span{letter-spacing:.08em;line-height:1.3}.rc-port .rc-band b{font-size:3.45em;line-height:1}.rc-port .rc-band span{display:inline}.rc-port .rc-wait{font-size:1em}',
    'html.rc-aside #maskmsl,html.rc-aside #maskmslTags,html.rc-aside #rvBroadcast{transform-origin:0 0!important;transform:translate(var(--rc-tx),var(--rc-ty)) scale(var(--rc-s))!important;left:0!important;top:0!important;z-index:42!important}',

    '.rc-title span{display:inline-block;background:linear-gradient(180deg,#ffffff 0%,#f2e6e0 38%,#9c8c86 52%,#e9dcd6 60%,#ffffff 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 .05em 0 #7c1022) drop-shadow(0 0 .22em rgba(224,31,61,.55));opacity:0}',
    '.rc-on .rc-title span{animation:rcSlam .52s cubic-bezier(.16,1.2,.3,1) both}',
    '@keyframes rcSlam{0%{opacity:0;transform:translateY(-.9em) scale(1.5) rotate(-6deg)}60%{opacity:1}100%{opacity:1;transform:none}}',
    '@keyframes rcRise{0%{opacity:0;transform:translateY(1.2em)}100%{opacity:1;transform:none}}',
    '.rc-bar{height:.9em;margin-top:1.3em;background:linear-gradient(90deg,#ff2d4d,#e01f3d 55%,#7c1022);transform-origin:0 50%;transform:scaleX(0) skewX(-24deg);box-shadow:0 0 1.6em rgba(224,31,61,.8)}',
    '.rc-on .rc-bar{animation:rcWipe .55s .55s cubic-bezier(.2,.9,.2,1) both}',
    '@keyframes rcWipe{to{transform:scaleX(1) skewX(-24deg)}}',
    // the instruction band
    '.rc-band{display:flex;align-items:center;justify-content:center;text-align:center;padding:0 1.6em;background:linear-gradient(180deg,#ff3b57 0%,#e01f3d 46%,#a3142b 100%);border:.14em solid #ff8a9a;border-radius:1.1em;box-shadow:0 .5em 2.4em rgba(224,31,61,.55),inset 0 .12em 0 rgba(255,255,255,.55),inset 0 -.7em 1.4em rgba(60,6,14,.55);text-shadow:0 .08em 0 #5a0a16;overflow:hidden;clip-path:inset(0 100% 0 0)}',
    '.rc-on .rc-band{animation:rcBand .6s .6s cubic-bezier(.2,.9,.2,1) both}',
    '@keyframes rcBand{to{clip-path:inset(0 0 0 0)}}',
    '.rc-band b{font-size:3.5em;line-height:1.08;letter-spacing:.035em;text-transform:uppercase;font-weight:700}',
    '.rc-band b span{white-space:nowrap}',
    '.rc-band b u{text-decoration:none;color:#fff;background:#190707;border-radius:.2em;padding:0 .22em;box-shadow:inset 0 0 0 .05em #ff8a9a}',
    '.rc-band::after{content:"";position:absolute;top:0;bottom:0;left:0;width:9em;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);transform:translateX(-12em) skewX(-20deg);animation:rcShine 4.5s 1.6s ease-in-out infinite}',
    '@keyframes rcShine{0%{transform:translateX(-12em) skewX(-20deg)}22%,100%{transform:translateX(110em) skewX(-20deg)}}',
    // the line under it: how "here" works, or what is wrong (plain words)
    '.rc-hint{display:flex;align-items:center;gap:.8em;font-size:2.35em;letter-spacing:.06em;color:#cdbdb6;white-space:nowrap;opacity:0}',
    '.rc-on .rc-hint{animation:rcRise .5s .95s both}',
    '.rc-hint b{color:#fff;background:#e01f3d;border-radius:.25em;padding:.02em .4em;letter-spacing:.1em}',
    '.rc-stat{display:none;align-items:center;gap:.7em;font-size:2.3em;letter-spacing:.03em;color:#fff3ee;background:#1c0b0b;border:.09em solid #c9b9b2;border-left:.5em solid #ff2d4d;border-radius:.5em;padding:.32em .8em;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
    '.rc-warn .rc-stat{display:flex;animation:rcRise .35s both}.rc-warn .rc-hint{display:none}',
    '.rc-stat i{flex:none;width:1.25em;height:1.25em;border-radius:50%;background:#ff2d4d;color:#190707;font-style:normal;font-size:.9em;line-height:1.25em;text-align:center}',
    // the ring
    '.rc-ring{opacity:0}.rc-on .rc-ring{animation:rcRing .7s .3s cubic-bezier(.2,1.1,.3,1) both}',
    '@keyframes rcRing{0%{opacity:0;transform:scale(.4) rotate(-90deg)}100%{opacity:1;transform:none}}',
    '.rc-ring svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
    '.rc-arc{transition:stroke .4s}.rc-hot .rc-arc{stroke:#ff5a72}',
    '.rc-spin{transform-origin:100px 100px;animation:rcSpin 6s linear infinite}@keyframes rcSpin{to{transform:rotate(360deg)}}',
    '.rc-tally .rc-spin{animation-duration:.9s}',
    '.rc-num{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:' + NUM + ';line-height:1}',
    '.rc-num b{font-size:var(--rc-n,9em);font-weight:700;letter-spacing:-.02em;color:#fff;text-shadow:0 0 .35em rgba(255,60,85,.75),0 .05em 0 #7c1022;font-variant-numeric:tabular-nums}',
    '.rc-num small{font-family:' + LABEL + ';font-size:1.9em;letter-spacing:.34em;margin:.25em 0 0 .34em;color:#d9c8c0}',
    '.rc-num b.a{animation:rcPop .34s cubic-bezier(.2,1.6,.4,1)}.rc-num b.b{animation:rcPop2 .34s cubic-bezier(.2,1.6,.4,1)}',
    '@keyframes rcPop{0%{transform:scale(1.22)}100%{transform:none}}@keyframes rcPop2{0%{transform:scale(1.22)}100%{transform:none}}',
    '.rc-hot .rc-num b{color:#ffe1e5;text-shadow:0 0 .5em #ff2d4d,0 0 .12em #fff}',
    '.rc-hot .rc-num b.a{animation:rcHot .5s cubic-bezier(.2,1.6,.4,1)}.rc-hot .rc-num b.b{animation:rcHot2 .5s cubic-bezier(.2,1.6,.4,1)}',
    '@keyframes rcHot{0%{transform:scale(1.5) rotate(-4deg)}100%{transform:none}}@keyframes rcHot2{0%{transform:scale(1.5) rotate(4deg)}100%{transform:none}}',
    '.rc-ping{position:absolute;inset:6%;border-radius:50%;border:.5em solid #ff2d4d;opacity:0}',
    '.rc-hot .rc-ping.a{animation:rcPing .9s ease-out}.rc-hot .rc-ping.b{animation:rcPing2 .9s ease-out}',
    '@keyframes rcPing{0%{opacity:.9;transform:scale(.86)}100%{opacity:0;transform:scale(1.45)}}@keyframes rcPing2{0%{opacity:.9;transform:scale(.86)}100%{opacity:0;transform:scale(1.45)}}',
    '.rc-ok{position:absolute;inset:0;opacity:0}.rc-ok path{stroke-dasharray:1;stroke-dashoffset:1}',
    '.rc-done .rc-ok{opacity:1}.rc-done .rc-ok path{animation:rcDraw .5s .15s cubic-bezier(.3,.9,.3,1) forwards}',
    '@keyframes rcDraw{to{stroke-dashoffset:0}}',
    '.rc-done .rc-num,.rc-done .rc-spin{opacity:0;transition:opacity .2s}',
    // the count
    '.rc-count{display:flex;align-items:baseline;gap:.9em;white-space:nowrap;opacity:0}.rc-on .rc-count{animation:rcRise .5s .8s both}',
    '.rc-count small{font-size:2.5em;letter-spacing:.4em;color:#d9c8c0}',
    '.rc-count b{font-family:' + NUM + ';font-size:6.2em;line-height:.9;color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 0 .4em rgba(255,60,85,.7)}',
    '.rc-count b.a{animation:rcPop .4s cubic-bezier(.2,1.6,.4,1)}.rc-count b.b{animation:rcPop2 .4s cubic-bezier(.2,1.6,.4,1)}',
    '.rc-count u{flex:1;height:.14em;align-self:center;background:linear-gradient(90deg,#c9b9b2,transparent);text-decoration:none}',
    // the names
    '.rc-grid{display:grid;gap:var(--rc-gap,.8em) 1.4em}',
    '.rc-slot{position:relative;border-radius:.9em;background:none;opacity:0}',
    '.rc-on .rc-slot{animation:rcSlot .4s calc(.85s + var(--i) * 35ms) both}@keyframes rcSlot{0%{opacity:0;transform:scaleX(.6)}100%{opacity:1;transform:none}}',
    '.rc-chip{position:absolute;inset:0;display:none;align-items:center;gap:1.1em;padding:0 1.2em 0 1em;border-radius:.9em;background:linear-gradient(100deg,#2b0d12 0%,#1a0a0a 55%,#140808 100%);box-shadow:inset 0 0 0 .13em #c9b9b2,inset 0 .16em 0 rgba(255,255,255,.28),0 .5em 1.6em rgba(0,0,0,.55)}',
    '.rc-slot.in .rc-chip{display:flex;animation:rcDrop .62s cubic-bezier(.2,1.25,.35,1) both}',
    '@keyframes rcDrop{0%{opacity:0;transform:translateY(-135%) scale(1.14) rotate(-2.5deg)}55%{opacity:1}72%{transform:translateY(7%) scale(.985)}100%{opacity:1;transform:none}}',
    '.rc-chip::after{content:"";position:absolute;inset:0;border-radius:.9em;background:linear-gradient(100deg,#fff,#ff8a9a);opacity:0}',
    '.rc-slot.in .rc-chip::after{animation:rcFlash .7s .28s ease-out both}@keyframes rcFlash{0%{opacity:.9}100%{opacity:0}}',
    '.rc-tick{flex:none;position:relative;width:4em;height:4em;border-radius:.8em;background:linear-gradient(180deg,#ff3b57,#c0182f);box-shadow:0 0 1.2em rgba(224,31,61,.75),inset 0 .14em 0 rgba(255,255,255,.5)}',
    '.rc-tick svg{position:absolute;inset:12%;width:76%;height:76%}.rc-tick path{stroke-dasharray:1;stroke-dashoffset:1}',
    '.rc-slot.in .rc-tick path{animation:rcDraw .32s .42s cubic-bezier(.3,.9,.3,1) forwards}',
    '.rc-slot.in .rc-tick{animation:rcStamp .4s .36s cubic-bezier(.2,1.7,.4,1) both}@keyframes rcStamp{0%{transform:scale(.3) rotate(-30deg)}100%{transform:none}}',
    '.rc-who{min-width:0;flex:1;display:flex;flex-direction:column;justify-content:center;line-height:1.05}',
    '.rc-who b{font-size:3.1em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff;letter-spacing:.01em}',
    '.rc-who small{font-family:' + LABEL + ';font-weight:700;font-size:1.85em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#cdbdb6;margin-top:.12em}',
    '.rc-done .rc-slot.in .rc-chip{animation:rcWave .7s calc(.5s + var(--i) * 60ms) ease-out both}@keyframes rcWave{0%{transform:none}35%{transform:scale(1.045);box-shadow:inset 0 0 0 .16em #fff,0 0 2em rgba(255,60,85,.8)}100%{transform:none}}',
    '.rc-done .rc-slot.in .rc-chip::after,.rc-done .rc-slot.in .rc-tick,.rc-done .rc-slot.in .rc-tick path{animation:none}.rc-done .rc-tick path{stroke-dashoffset:0}',
    '.rc-wait{text-align:center;opacity:0}.rc-wait span{display:inline-block;font-size:2.6em;letter-spacing:.3em;padding:.55em .9em .55em 1.2em;color:#e6d6cf;background:rgba(13,6,5,.88);border-radius:.6em;box-shadow:inset 0 0 0 .07em rgba(255,90,114,.45),0 0 1.6em rgba(0,0,0,.8)}',
    '.rc-none .rc-wait{animation:rcRise .5s 1.4s cubic-bezier(.2,.9,.2,1) both}.rc-none .rc-wait span{animation:rcWait 2.2s 1.9s ease-in-out infinite}',
    '@keyframes rcWait{0%,100%{color:#9c8a83;box-shadow:inset 0 0 0 .07em rgba(255,90,114,.3),0 0 1.6em rgba(0,0,0,.8)}50%{color:#fff3ee;box-shadow:inset 0 0 0 .07em rgba(255,90,114,.85),0 0 1.6em rgba(224,31,61,.45)}}',
    // how to link: the QR and the short address
    '.rc-link{display:flex;align-items:center;gap:2em;opacity:0}.rc-on .rc-link{animation:rcRise .55s 1.05s cubic-bezier(.2,.9,.2,1) both}',
    '.rc-qr{flex:none;background:#fffaf7;border-radius:1.2em;padding:1.1em;box-shadow:0 0 0 .22em #c9b9b2,0 0 0 .5em #190707,0 0 0 .64em #e01f3d,0 .8em 2.6em rgba(0,0,0,.6)}',
    '.rc-qr img{display:block;width:100%;height:100%;image-rendering:pixelated}',
    // the Link QR key while the board is up: this code comes forward (it stays still and sharp to scan, only its rim glows)
    '.rc-qr{transition:transform .45s cubic-bezier(.3,1.4,.5,1);transform-origin:0 100%}.rc-how{transition:opacity .3s}.rc-call .rc-qr img{image-rendering:auto}.rc-call .rc-qr{padding:.3em;position:relative;z-index:3;transform:scale(1.5);animation:rcCall 1.1s ease-in-out infinite alternate}.rc-port.rc-call .rc-how{opacity:0}',
    '@keyframes rcCall{to{box-shadow:0 0 0 .22em #fff,0 0 0 .5em #190707,0 0 0 .8em #ff3d5e,0 0 3.4em rgba(255,61,94,.9)}}',
    '.rc-how{min-width:0;display:flex;flex-direction:column;gap:.5em}',
    '.rc-how small{font-size:2.3em;letter-spacing:.3em;color:#ff5a72}',
    '.rc-how b{font-size:3.25em;line-height:1.02;color:#fff;letter-spacing:.005em}',
    '.rc-how b i{font-style:normal;white-space:nowrap;color:#ff5a72}',
    '.rc-land .rc-link{flex-direction:column;align-items:flex-start;gap:1.5em}.rc-land .rc-how b{font-size:2.5em}.rc-land .rc-how span{font-size:1.8em}',
    '.rc-land .rc-count{flex-direction:column;align-items:flex-start;gap:.4em}.rc-land .rc-count b{font-size:17em}.rc-land .rc-count u{display:none}.rc-land .rc-count small{font-size:3em}',
    '.rc-how span{font-family:' + LABEL + ';font-weight:700;font-size:2.05em;line-height:1.25;color:#cdbdb6}',
    // the corner the Mask steps into
    '.rc-pip{border-radius:1.4em;background:#000;opacity:0;transition:opacity .4s .2s}.rc-on .rc-pip{opacity:1}.rc-exit .rc-pip,.rc-cam .rc-pip{opacity:0;transition:opacity .2s}',
    '.rc-frame{border-radius:1.4em;box-shadow:inset 0 0 0 .2em #c9b9b2,inset 0 0 0 .45em #190707,inset 0 0 0 .58em #e01f3d,0 0 3em rgba(224,31,61,.5);opacity:0;transition:opacity .4s .5s}.rc-on .rc-frame{opacity:1}.rc-exit .rc-frame,.rc-cam .rc-frame{opacity:0;transition:opacity .15s}',
    '.rc-frame::after{content:"LIVE";position:absolute;left:1.2em;top:1.2em;font-size:1.7em;letter-spacing:.3em;padding:.2em .5em .16em .8em;border-radius:.3em;background:#e01f3d;color:#fff}',
    // the end beat
    '.rc-fin{display:flex;align-items:center;justify-content:center;gap:2.6em;padding:0 3em;background:linear-gradient(180deg,#ff3b57 0%,#e01f3d 42%,#8f1226 100%);box-shadow:0 0 0 .22em #ffd3d9,0 0 0 .6em #190707,0 0 0 .8em #c9b9b2,0 0 9em rgba(224,31,61,.9),0 2em 5em rgba(0,0,0,.7);opacity:0;transform:translateX(-130%) skewX(-10deg);overflow:hidden}',
    '.rc-done .rc-fin{animation:rcFin .7s .25s cubic-bezier(.16,1.15,.3,1) both}@keyframes rcFin{0%{opacity:1;transform:translateX(-130%) skewX(-10deg)}100%{opacity:1;transform:skewX(-10deg)}}',
    '.rc-fin>*{transform:skewX(10deg)}',
    '.rc-fin::after{content:"";position:absolute;top:0;bottom:0;left:0;width:14em;background:linear-gradient(90deg,transparent,rgba(255,255,255,.7),transparent);transform:translateX(-20em);animation:none}',
    '.rc-done .rc-fin::after{animation:rcFinShine 1.1s .9s ease-out both}@keyframes rcFinShine{to{transform:translateX(200em)}}',
    '.rc-fin em{font-style:normal;font-family:' + NUM + ';font-size:var(--rc-fn,17em);line-height:.9;color:#fff;text-shadow:0 .05em 0 #5a0a16,0 0 .3em rgba(255,255,255,.55);font-variant-numeric:tabular-nums}',
    '.rc-fin div{display:flex;flex-direction:column;min-width:0}',
    '.rc-fin div b{font-size:var(--rc-fb,6.6em);line-height:.95;letter-spacing:.02em;text-transform:uppercase;color:#fff;text-shadow:0 .06em 0 #5a0a16}',
    '.rc-fin div span{font-size:var(--rc-fs,3.3em);line-height:1.1;letter-spacing:.07em;text-transform:uppercase;color:#190707;background:#fffaf7;border-radius:.2em;padding:.14em .5em .08em;margin-top:.3em;align-self:flex-start}',
    '.rc-fin.solo em{display:none}.rc-fin.solo div{align-items:center;text-align:center}.rc-fin.solo div span{align-self:center}',
    '.rc-done .rc-count,.rc-done .rc-hintbox{transition:opacity .4s;opacity:0}',   // who came stays bright under the end plate
    '.rc-sparks{position:absolute;width:0;height:0}',
    '.rc-sparks i{position:absolute;left:-.45em;top:-.45em;width:.9em;height:.9em;border-radius:.16em;background:var(--c);opacity:0}',
    '.rc-done .rc-sparks i{animation:rcSpark 1.5s calc(.55s + var(--d)) cubic-bezier(.1,.7,.3,1) both}',
    '@keyframes rcSpark{0%{opacity:1;transform:translate(0,0) rotate(0) scale(1.3)}80%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--r)) scale(.5)}}',
    // "Linked: @handle"
    '#rcToast{position:fixed;left:50%;z-index:43;pointer-events:none;display:none;align-items:center;gap:1.1em;max-width:88%;padding:.9em 1.9em .9em 1em;border-radius:1.5em;background:linear-gradient(180deg,#2b0d12,#140808);box-shadow:inset 0 0 0 .14em #c9b9b2,inset 0 .16em 0 rgba(255,255,255,.3),0 0 2.6em rgba(224,31,61,.65),0 .8em 2em rgba(0,0,0,.6);font-family:' + LABEL + ';font-weight:700;color:#fff;transform:translateX(-50%);white-space:nowrap}',
    '#rcToast.in{display:flex;animation:rcToastIn .5s cubic-bezier(.2,1.3,.35,1) both}#rcToast.out{display:flex;animation:rcToastOut .35s ease-in both}',
    '@keyframes rcToastIn{0%{opacity:0;transform:translateX(-50%) translateY(-1.6em) scale(.8)}100%{opacity:1;transform:translateX(-50%)}}@keyframes rcToastOut{to{opacity:0;transform:translateX(-50%) translateY(-1em) scale(.92)}}',
    '#rcToast .rc-tick{width:4.4em;height:4.4em}#rcToast.in .rc-tick path{animation:rcDraw .32s .25s cubic-bezier(.3,.9,.3,1) forwards}',
    '#rcToast b{font-size:3.9em;letter-spacing:.01em;overflow:hidden;text-overflow:ellipsis}#rcToast small{font-family:' + LABEL + ';font-weight:700;font-size:2.4em;color:#cdbdb6;margin-left:.2em;overflow:hidden;text-overflow:ellipsis}',
    '#rcToast[data-here=yes]{left:46.5%;max-width:76%;padding:.65em 1.6em .65em .8em;gap:1.2em;background:linear-gradient(110deg,#3a090e,#1a1110 65%);border-radius:1.1em}',
    '#rcToast[data-here=yes] b{min-width:0;font-size:3.55em;line-height:1.14;letter-spacing:0}#rcToast[data-here=yes] b span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rcToast[data-here=yes] small{flex:none;font-size:2.3em;color:#ffcd8c;letter-spacing:.08em}#rcToast[data-here=yes] .rc-tick{flex:none;width:3.9em;height:3.9em}',
    // REVIEW-B: the compact roll call while a long countdown runs (under its clock and callouts, above the host's pod)
    '#rcMini{position:fixed;z-index:42;pointer-events:none;display:none;align-items:center;gap:1.5em;padding:0 1.8em 0 1.1em;box-sizing:border-box;border-radius:1.2em;background:linear-gradient(90deg,rgba(43,13,18,.93),rgba(20,8,8,.84));box-shadow:inset 0 0 0 .14em #c9b9b2,0 0 2.2em rgba(224,31,61,.45),0 .6em 1.6em rgba(0,0,0,.55);font-family:' + LABEL + ';font-weight:700;color:#fff3ee;white-space:nowrap;overflow:hidden;-webkit-font-smoothing:antialiased;transition:opacity .2s}',
    '#rcMini.on{display:flex;animation:rcMiniIn .45s cubic-bezier(.2,1.2,.35,1) backwards}#rcMini.tq{opacity:0}@keyframes rcMiniIn{0%{opacity:0;transform:translateY(-1.2em) scale(.92)}}',
    // A film plays (Dec 25: "the UI's got to be underneath the video"): the strip and the toasts stand beside the small host
    'body.rv-film #rcMini{left:calc(50% - min(100vw,56.25vh)*.078)!important;top:calc(50% + min(177.7778vw,100vh)*.025)!important;width:calc(min(100vw,56.25vh)*.433)!important;height:14em!important;flex-wrap:wrap;align-content:center;gap:.5em 1.1em;padding:0 1.4em}body.rv-film #rcMini i{display:none}',
    'body.rv-film #rcMini span{order:-1;flex:1 0 100%;white-space:nowrap;font-size:2.9em;color:#fff3ee}body.rv-film #rcMini em{margin-right:auto;min-width:0;text-align:left}',
    'body.rv-film #rcToast{top:calc(50% + min(177.7778vw,100vh)*.05)!important}',
    '#rcMini i{flex:none;font-style:normal;font-size:2.4em;letter-spacing:.14em;padding:.2em .5em .14em;border-radius:.25em;background:#e01f3d;color:#fff}',
    '#rcMini em{flex:none;font-style:normal;font-family:' + NUM + ';font-size:3.6em;min-width:2.4em;text-align:center;font-variant-numeric:tabular-nums}',
    '#rcMini span{flex:1;min-width:0;white-space:normal;font-size:2.2em;line-height:1.12;letter-spacing:.03em;color:#e8dcd6;overflow:hidden}',
    '#rcMini b{flex:none;font-family:' + NUM + ';font-size:4.2em;line-height:1;font-variant-numeric:tabular-nums}#rcMini small{flex:none;font-size:1.9em;letter-spacing:.18em;color:#cdbdb6;margin-left:-.4em}',
    // the Mask (or the hero) steps aside into the corner frame, above the board's backdrop; and grows back at the end
    'html.rc-move #maskc,html.rc-move #maskhud,html.rc-move #maskcam,html.rc-move #stage{transition:transform .8s cubic-bezier(.22,1,.36,1);transform-origin:0 0;will-change:transform}',
    'html.rc-aside #maskc,html.rc-aside #maskhud,html.rc-aside #maskcam,html.rc-aside #stage{transform:translate(var(--rc-tx),var(--rc-ty)) scale(var(--rc-s));z-index:41}',
    'html.rc-back2 #maskc,html.rc-back2 #maskhud,html.rc-back2 #maskcam,html.rc-back2 #stage{z-index:41}',
    'html.rc-aside #maskc,html.rc-aside #maskhud,html.rc-aside #stage{border-radius:calc(1.4em / var(--rc-s))}',
    // The crowd answers the roll call in front of the board, at the feet of the host's window. The host's face and the names stay clear.
    'html.rc-crowd #rv-mochi-crowd{z-index:42!important}',
    '@media (orientation:portrait){html.rc-crowd.rc-aside #rv-mochi-crowd{transform:translate(-50%,-50%) translate(-12%,3%) scale(.95)!important}}',
    'html.rc-move #maskNames{opacity:0!important;transition:opacity .2s}',
    '@media (prefers-reduced-motion:reduce){#rcRoot *,#rcToast{animation-duration:.01s!important;animation-delay:0s!important}}',
  ].join('\n');
  // the two layouts, in em (portrait: 108 x 192, the middle is TikTok's safe zone; landscape: 192 x 108)
  const LAYOUT = {
    port: {
      head:[6,28.5,42,15],ring:[48.5,28,15.8,15.8],band:[6,45.3,87,7.8],hint:[6.4,54,86,4.6],
      count:[6,59.6,87,5.2],grid:[6,67,41,63],cols:1,rows:7,link:[66,28,27,15.5],qr:14.2,
      pip:[49,66.5,44,78.2],fin:[-6,44,120,19],toast:40,toastOn:59,num:'5.7em',title:'7.3em',mini:[7,70.3,85,6.8],
    },
    land: {
      head: [8, 6.5, 70, 18], ring: [8, 47, 48, 48], band: [8, 26, 68, 9.6], hint: [8.4, 38, 68, 4.4],
      count: [84, 73.5, 40, 28], grid: [84, 7, 100, 60.6], cols: 3, rows: 6, link: [60, 47.5, 26, 47], qr: 22,
      pip: [126.4, 71.2, 57.6, 32.4], fin: [80, 20, 120, 32], toast: 6, toastOn: 37.2, num: '16em', title: '12.6em', mini: [36, 92, 120, 9],
    },
  };
  const CHECK = '<svg viewBox="0 0 24 24" fill="none"><path pathLength="1" d="M4.5 12.8 9.8 18 19.6 6.6" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  let theLayer = null;
  /** the one layer of this page (made on the first event) */
  function layer() { if (!theLayer && doc && doc.body) theLayer = createLayer(); return theLayer; }

  function createLayer(opts) {
    // (window.__rcClock: the proof tool's clock, tools/v9-rollcall-render.mjs; never set by the product)
    const o = opts || {}, now = o.now || (() => (typeof root.__rcClock === 'function' ? Number(root.__rcClock()) : Date.now()));
    const raf = o.raf || ((fn) => root.requestAnimationFrame(fn));
    // DEC 12: a HERE check-in rings a short bright two-note chime (made here, nothing downloaded)
    let actx = null;
    function chime() {
      root.RVPictureSound?.play('chime');
      try {
        const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
        if (!actx) actx = new AC(); const t0 = actx.currentTime;
        for (const [f, d] of [[880, 0], [1320, 0.09]]) { const os = actx.createOscillator(), g = actx.createGain(); os.type = 'triangle'; os.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.18, t0 + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.35); os.connect(g).connect(actx.destination); os.start(t0 + d); os.stop(t0 + d + 0.4); }
      } catch (e) { /* no sound on this page */ }
    }
    const model = createModel();
    const html = doc.documentElement;
    let el = null, toastEl = null, miniEl = null, looping = false, cam = false, shown = false, lay = '', L = null, fs = 10;
    const slots = [], S = { sec: -1, count: -1, status: null, phase: '', hot: false, toast: '', flip: false, cflip: false, none: null, doneSet: false, aside: false, mini: false, msec: '', mcount: -1 };
    const q = (cls) => el.querySelector('.' + cls);
    function build() {
      const st = doc.createElement('style'); st.id = 'rcStyle'; st.textContent = CSS; doc.head.appendChild(st);
      try { if (typeof FontFace !== 'undefined' && doc.fonts) { const f = new FontFace(FACE, 'url(' + HERE + 'vendor/fonts/ChakraPetch-Bold.woff2) format("woff2")', { weight: '100 900' }); doc.fonts.add(f); f.load().catch(() => null); } } catch (e) { /* the fallback font */ }
      el = doc.createElement('div'); el.id = 'rcRoot';
      let li = 0;
      const title = ['ROLL', 'CALL'].map((w) => '<div>' + w.split('').map((c) => '<span style="animation-delay:' + (160 + li++ * 45) + 'ms">' + c + '</span>').join('') + '</div>').join('');
      const sparks = Array.from({ length: 34 }, (_, i) => {
        const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.21, d = 30 + ((i * 37) % 46), c = ['#ffffff', '#ff5a72', '#e01f3d', '#d9c8c0'][i % 4];
        return '<i style="--x:' + (Math.cos(a) * d).toFixed(1) + 'em;--y:' + (Math.sin(a) * d * 0.8 + 8).toFixed(1) + 'em;--r:' + ((i * 97) % 720 - 360) + 'deg;--d:' + ((i * 13) % 180) + 'ms;--c:' + c + '"></i>';
      }).join('');
      el.innerHTML = '<div class="rc-back"></div><div class="rc-vig"></div><div class="rc-beat"></div><div class="rc-blk rc-pip"></div>'
        + '<div class="rc-in">'
        + '<div class="rc-blk rc-head"><div class="rc-kick"><i></i><span>REACTIVVIBEAI LIVE</span></div><div class="rc-title">' + title + '</div><div class="rc-bar"></div></div>'
        + '<div class="rc-blk rc-ring"><svg viewBox="0 0 200 200"><defs><linearGradient id="rcG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a72"/><stop offset="1" stop-color="#c0182f"/></linearGradient>'
        + '<mask id="rcM"><circle class="rc-lit" cx="100" cy="100" r="93" fill="none" stroke="#fff" stroke-width="9" pathLength="90" stroke-dasharray="90 90" transform="rotate(-90 100 100)"/></mask></defs>'
        + '<circle cx="100" cy="100" r="93" fill="none" stroke="#4a2a26" stroke-width="5" pathLength="90" stroke-dasharray="0.3 0.7" transform="rotate(-90 100 100)"/>'
        + '<circle cx="100" cy="100" r="93" fill="none" stroke="#f2e6e0" stroke-width="5" pathLength="90" stroke-dasharray="0.3 0.7" transform="rotate(-90 100 100)" mask="url(#rcM)"/>'
        + '<circle cx="100" cy="100" r="79" fill="#120707" stroke="#2c1512" stroke-width="11"/>'
        + '<circle class="rc-arc" cx="100" cy="100" r="79" fill="none" stroke="url(#rcG)" stroke-width="11" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" transform="rotate(-90 100 100)" style="filter:drop-shadow(0 0 5px rgba(255,45,77,.85))"/>'
        + '<g class="rc-head2"><circle cx="100" cy="21" r="7.5" fill="#fff" style="filter:drop-shadow(0 0 6px #ff2d4d)"/></g>'
        + '<g class="rc-spin"><path d="M100 36 A64 64 0 0 1 164 100" fill="none" stroke="rgba(255,240,232,.22)" stroke-width="2.2" stroke-linecap="round"/><path d="M100 164 A64 64 0 0 1 36 100" fill="none" stroke="rgba(255,90,114,.3)" stroke-width="2.2" stroke-linecap="round"/></g>'
        + '</svg><div class="rc-ping"></div><div class="rc-num"><b>90</b><small>SEC</small></div>'
        + '<svg class="rc-ok" viewBox="0 0 200 200"><circle cx="100" cy="100" r="79" fill="#e01f3d" stroke="#ffd3d9" stroke-width="5"/><path pathLength="1" d="M62 104 89 130 140 72" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        + '<div class="rc-sparks" style="left:50%;top:50%">' + sparks + '</div></div>'
        + '<div class="rc-blk rc-band"><b><span>Say anything</span> <span>to check in</span></b></div>'
        + '<div class="rc-blk rc-hintbox"><div class="rc-hint">Mochi on screen? <b>YOU&rsquo;RE IN</b></div><div class="rc-stat"><i>!</i><span></span></div></div>'
        + '<div class="rc-blk rc-count"><small>PRESENT</small><b>0</b><u></u></div>'
        + '<div class="rc-blk rc-grid"></div><div class="rc-blk rc-wait"><span>WAITING FOR THE FIRST NAME</span></div>'
        + '<div class="rc-blk rc-link"><div class="rc-qr"><img alt="" src="' + HERE + 'assets/v9/rollcall/link-qr.svg"></div><div class="rc-how"><small>NEW HERE?</small><b>Scan to link</b><span>Connect your TikTok account to ReactivVibeAI.</span></div></div>'
        + '<div class="rc-blk rc-fin"><em>0</em><div><b></b><span></span></div></div>'
        + '</div><div class="rc-blk rc-frame"></div>';
      doc.body.appendChild(el);
      toastEl = doc.createElement('div'); toastEl.id = 'rcToast';
      toastEl.innerHTML = '<div class="rc-tick">' + CHECK + '</div><b></b><small></small>';
      doc.body.appendChild(toastEl);
      miniEl = doc.createElement('div'); miniEl.id = 'rcMini';
      miniEl.innerHTML = '<i>ROLL CALL</i><em></em><span>Say anything to check in</span><b>0</b><small>PRESENT</small>';
      doc.body.appendChild(miniEl);
      root.addEventListener('resize', () => { lay = ''; });
    }
    const place = (node, r) => { if (node && r) node.style.cssText += ';left:' + r[0] + 'em;top:' + r[1] + 'em;width:' + r[2] + 'em;' + (r[3] ? 'height:' + r[3] + 'em' : ''); };
    /** the layout for this page's shape (again after a resize) */
    function fit() {
      const W = root.innerWidth || 1080, H = root.innerHeight || 1920, which = W >= H ? 'land' : 'port';
      const key = which + W + 'x' + H; if (key === lay) return; lay = key;
      L = LAYOUT[which]; fs = Math.min(W, H) / 108;
      // a shape between the two (a square, a 4:3 page): the same layout, made smaller so nothing is cut off
      const need = which === 'land' ? [192, 108] : [108, 192]; fs = Math.min(fs, W / need[0], H / need[1]);
      const ox = (W - need[0] * fs) / 2, oy = (H - need[1] * fs) / 2;
      el.style.fontSize = fs + 'px'; toastEl.style.fontSize = fs + 'px';
      el.classList.toggle('rc-land', which === 'land'); el.classList.toggle('rc-port', which === 'port');
      const inner = q('rc-in'); inner.style.left = ox + 'px'; inner.style.top = oy + 'px'; inner.style.right = 'auto'; inner.style.bottom = 'auto'; inner.style.width = need[0] + 'em'; inner.style.height = need[1] + 'em';
      for (const n of el.querySelectorAll('.rc-blk')) n.style.cssText = '';
      place(q('rc-head'), L.head); place(q('rc-ring'), L.ring); place(q('rc-band'), L.band); place(q('rc-hintbox'), L.hint);
      place(q('rc-count'), L.count); place(q('rc-grid'), L.grid); place(q('rc-link'), L.link); place(q('rc-fin'), L.fin);
      const g = L.grid; place(q('rc-wait'), [g[0], g[1] + g[3] / 2 - 3, g[2], 0]);
      q('rc-title').style.fontSize = L.title; q('rc-num').style.setProperty('--rc-n', L.num);
      const qr = q('rc-qr'); qr.style.width = L.qr + 'em'; qr.style.height = L.qr + 'em';
      const grid = q('rc-grid'); grid.style.gridTemplateColumns = 'repeat(' + L.cols + ',minmax(0,1fr))'; grid.style.gridTemplateRows = 'repeat(' + L.rows + ',minmax(0,1fr))';
      const n = L.cols * L.rows;
      if (slots.length !== n) {
        grid.textContent = ''; slots.length = 0;
        for (let i = 0; i < n; i++) {
          const s = doc.createElement('div'); s.className = 'rc-slot'; s.style.setProperty('--i', String(i));
          s.innerHTML = '<div class="rc-chip"><div class="rc-tick">' + CHECK + '</div><div class="rc-who"><b></b><small></small></div></div>';
          grid.appendChild(s); slots.push({ el: s, key: '', b: s.querySelector('b'), small: s.querySelector('small') });
        }
      }
      // the corner: the page's own picture, made small (the same shape as the page)
      const p = L.pip, s = (p[2] * fs) / W, px = ox + p[0] * fs, py = oy + p[1] * fs, ph = H * s;
      for (const c of ['rc-pip', 'rc-frame']) { const n2 = q(c); n2.style.cssText = 'left:' + px + 'px;top:' + py + 'px;width:' + (W * s) + 'px;height:' + ph + 'px'; }
      html.style.setProperty('--rc-tx', px + 'px'); html.style.setProperty('--rc-ty', py + 'px'); html.style.setProperty('--rc-s', String(s));
      toastEl.dataset.off = String(oy + L.toast * fs); toastEl.dataset.on = String(oy + L.toastOn * fs);
      const m = L.mini; miniEl.style.cssText = 'font-size:' + fs + 'px;left:' + (ox + m[0] * fs) + 'px;top:' + (oy + m[1] * fs) + 'px;width:' + (m[2] * fs) + 'px;height:' + (m[3] * fs) + 'px';
      toastEl.dataset.mini = String(oy + m[1] * fs);
    }
    const flip = (node, which) => { node.classList.remove('a', 'b'); node.classList.add(S[which] ? 'a' : 'b'); S[which] = !S[which]; };
    // SHOW 3.1 (sweep B2 + REVIEW-B, Dec 19): the countdown is the show opener and always wins. A long countdown (default
    // 10 min) keeps the roll call live in a compact strip under its clock ('mini'); its last 12 s, the zero's burn and WE ARE
    // LIVE (the reveal) take the whole stream ('hide': nothing of the board, toasts and welcomes wait, check-ins still count).
    // After that the board comes back if its roll call still has time (or its end beat to play).
    const HIDE_LAST_S = 12, TF_CAP_MS = 20000;
    let prevCd = '', tfAt = 0, cardAt = -1e15;
    const cdMode = (left) => { const m = left > HIDE_LAST_S ? 'mini' : left > 0 ? 'hide' : (prevCd || 'mini'); prevCd = m; return m; };
    const filmUp = () => { try { return !!root.RVWatchParty?.stage?.film?.(); } catch (e) { return false; } };
    const countdownMode = () => {
      let m = '';
      const t = now();
      try {
        const P = root.VTShowPage, s = P && typeof P.status === 'function' ? P.status() : null;
        // the Mask's card and its transform (the burn) count only while the Mask still draws (REVIEW-B R2-1); transform ≤ 20 s
        const d = P && P.debug, fresh = !d || !Number.isFinite(d.drawAt) || root.performance.now() - d.drawAt < 1200;
        if (s && s.state === 'card' && fresh) { m = cdMode(s.left); cardAt = t; }
        if (s && s.running && fresh && (tfAt || t - cardAt < 5000)) { if (!tfAt) tfAt = t; if (t - tfAt < TF_CAP_MS) m = 'hide'; } else tfAt = 0;
      } catch (e) { /* no Mask page */ }
      if (m !== 'hide') {
        try {
          const A = root.VTShowAny, s = A && typeof A.status === 'function' ? A.status() : null;
          if (s && s.state === 'reveal') m = 'hide';
          else if (s && s.state === 'card') m = cdMode(s.left);
        } catch (e) { /* no any-host countdown */ }
      }
      if (!m) prevCd = '';
      if (!m && filmUp()) m = 'mini';
      return m;
    };
    /** the PRESENT number: it climbs as the names land */
    const countOf = (v, t) => { const landed = v.names.length ? v.names.reduce((n, p) => n + (t >= p.at ? 1 : 0), 0) : 0; return Math.max(0, v.count - (v.names.length - landed)); };
    function draw() {
      const t = now(), cd = countdownMode(), held = cd === 'hide';
      model.hold(held, t);
      const v = model.view(t, held), on = v.on && !cd, mini = v.on && cd === 'mini' && !linkPanel;
      if (held) v.toast = null;
      if (mini !== S.mini) { S.mini = mini; miniEl.className = mini ? 'on' : ''; S.msec = ''; S.mcount = -1; }
      if (mini) {
        fit();
        const ms = v.phase === 'run' ? clockText(v.left) : v.phase === 'done' ? '\u2713' : '\u2026';
        if (ms !== S.msec) { S.msec = ms; miniEl.children[1].textContent = ms; }
        const c = countOf(v, t); if (c !== S.mcount) { S.mcount = c; miniEl.children[3].textContent = String(c); }
      }
      if (on !== shown) {
        shown = on;
        html.classList.toggle('rc-crowd',shown);
        if (shown) {
          lay = ''; fit();
          for (const s of slots) { s.key = ''; s.el.classList.remove('in'); }
          Object.assign(S, { sec: -1, count: -1, status: null, phase: '', hot: false, none: null, doneSet: false });
          el.classList.remove('rc-on', 'rc-exit', 'rc-done', 'rc-hot', 'rc-tally', 'rc-warn', 'rc-none');
          el.classList.toggle('rc-cam', cam); el.classList.add('rc-show');
          void el.offsetWidth;                          // the entrance animations start from here
          el.classList.add('rc-on');
          html.classList.remove('rc-back2', 'rc-move');   // (a glide home from a switched-off board may still be running)
          if (!cam) { html.classList.add('rc-move'); void html.offsetWidth; html.classList.add('rc-aside'); S.aside = true; }
        } else {
          el.classList.remove('rc-show', 'rc-on', 'rc-exit');
          if (html.classList.contains('rc-aside')) {
            // switched off on the deck mid-board: the board goes now; the Mask glides home the way the normal exit does
            // (never a jump on stream), then the move is put away
            html.classList.add('rc-back2'); html.classList.remove('rc-aside');
            root.setTimeout(() => { if (!shown) html.classList.remove('rc-move', 'rc-back2'); }, 850);
          } else html.classList.remove('rc-move', 'rc-aside', 'rc-back2');
          S.aside = false;
        }
      }
      if (shown) {
        fit();
        // the clock
        const sec = v.phase === 'run' ? v.left : 0;
        q('rc-arc').style.strokeDashoffset = String(1 - v.frac);
        q('rc-head2').style.transform = 'rotate(' + (v.frac * 360).toFixed(2) + 'deg)'; q('rc-head2').style.transformOrigin = '100px 100px';
        q('rc-head2').style.opacity = v.phase === 'run' ? '1' : '0';
        if (sec !== S.sec) {
          S.sec = sec;
          const b = q('rc-num').firstChild; b.textContent = clockText(sec); flip(b, 'flip');
          b.style.fontSize = sec > 99 ? 'calc(var(--rc-n, 9em) * .62)' : ''; q('rc-num').lastChild.textContent = sec > 99 ? 'MIN' : 'SEC';      // (DEC 9: "4:59 MIN" fits the ring; "59 SEC" as before)
          q('rc-lit').setAttribute('stroke-dasharray', ticksLit(v.phase === 'run' ? v.frac : 0) + ' 90');
          const hot = v.phase === 'run' && sec <= 10;
          if (hot !== S.hot) { S.hot = hot; el.classList.toggle('rc-hot', hot); }
          if (hot) { for (const c of ['rc-ping', 'rc-beat']) { const n = q(c); n.classList.remove('a', 'b'); n.classList.add(S.flip ? 'a' : 'b'); } }
        }
        if (v.phase !== S.phase) {
          S.phase = v.phase;
          el.classList.toggle('rc-tally', v.phase === 'tally');
          q('rc-num').lastChild.textContent = v.phase === 'tally' ? 'COUNTING' : 'SEC';
          q('rc-band').innerHTML = v.phase === 'done' ? '<b><span>Roll call</span> <span>closed</span></b>' : '<b><span>Say anything</span> <span>to check in</span></b>';
          if (v.phase !== 'run') { S.hot = false; el.classList.remove('rc-hot'); }
        }
        // the names
        const rows = rowsFor(v, slots.length), by = new Map(rows.map((r) => [r.slot, r]));
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i], r = by.get(i), key = r && r.landed ? r.key : '';
          if (key === s.key) { if (key === 'more' && s.b.textContent !== r.username) s.b.textContent = r.username; continue; }
          s.key = key; s.el.classList.remove('in');
          if (key) { s.b.textContent = r.username; s.small.textContent = r.handle ? '@' + r.handle : ''; s.small.style.display = r.handle && ('@' + r.handle).toLowerCase() !== r.username.toLowerCase() ? '' : 'none'; void s.el.offsetWidth; s.el.classList.add('in'); }
        }
        const count = countOf(v, t);      // the number climbs as the names land
        if (count !== S.count) { S.count = count; const b = q('rc-count').children[1]; b.textContent = String(count); flip(b, 'cflip'); }
        const none = v.phase === 'run' && !v.names.length;
        if (none !== S.none) { S.none = none; el.classList.toggle('rc-none', none); }
        if (v.status !== S.status) { S.status = v.status; q('rc-stat').lastChild.textContent = v.status; el.classList.toggle('rc-warn', !!v.status); }
        // the end beat
        if (v.phase === 'done') {
          if (!S.doneSet) {
            S.doneSet = true;
            const parts = endParts(v), fin = q('rc-fin'), solo = !v.count;
            fin.classList.toggle('solo', solo);
            fin.querySelector('b').textContent = solo ? parts[0] : 'PRESENT'; fin.querySelector('span').textContent = parts[1]; fin.querySelector('span').style.display = parts[1] ? '' : 'none';
            const digits = String(v.count).length;
            fin.style.setProperty('--rc-fn', (digits > 2 ? 12.5 : 17) + 'em'); fin.style.setProperty('--rc-fb', (solo ? (parts[0].length > 30 ? 3.5 : 4.6) : 6.6) + 'em');   // (a long reason still fits the plate)
            el.classList.add('rc-done');
          }
          // the number counts up as the plate lands
          const k = Math.min(1, Math.max(0, (v.doneAge - 450) / 900)), shownN = Math.round(v.count * (1 - Math.pow(1 - k, 3)));
          const em = q('rc-fin').firstChild; if (em.textContent !== String(shownN)) em.textContent = String(shownN);
          if (v.exiting && !el.classList.contains('rc-exit')) { el.classList.add('rc-exit'); if (S.aside) { html.classList.add('rc-back2'); html.classList.remove('rc-aside'); } }
        }
      }
      // Advance the chime once per visible group. Confirmation messages take priority.
      const tk = v.toast ? (v.toast.here ? 'here-' + v.toast.serial : 'link-' + v.toast.text + '|' + v.toast.sub) : '';
      if (tk) {
        if (!shown) fit();
        toastEl.style.top = (shown ? toastEl.dataset.on : mini ? toastEl.dataset.mini : toastEl.dataset.off) + 'px';
        if (v.toast.here && (tk !== S.toast || toastEl.children[1].childElementCount !== v.toast.names.length)) {
          toastEl.dataset.here = 'yes';
          const list = toastEl.children[1];
          list.textContent = '';
          for (const name of v.toast.names) {
            const row=doc.createElement('span'); row.textContent=name; row.dir='auto'; list.appendChild(row);
          }
          toastEl.children[2].textContent = v.toast.names.length===1 ? 'is HERE' : 'are HERE'; toastEl.children[2].style.display = '';
        }
      }
      miniEl.classList.toggle('tq', mini && !!tk);      // (a toast takes the strip's place while it plays)
      if (tk !== S.toast) {
        if (tk) {
          if (v.toast.here) chime();
          else {
            delete toastEl.dataset.here;
            toastEl.children[1].textContent = v.toast.text; toastEl.children[2].textContent = v.toast.sub;
            toastEl.children[2].style.display = v.toast.sub ? '' : 'none';
          }
          toastEl.className = ''; void toastEl.offsetWidth; toastEl.className = 'in';
        } else toastEl.className = '';
        S.toast = tk;
      } else if (tk && v.toast.age > (v.toast.duration || TOAST_MS) - 380 && toastEl.className === 'in') toastEl.className = 'out';
    }
    function loop() {
      if (!model.active(now())) { looping = false; try { draw(); } catch (e) { /* asleep */ } return; }
      try { draw(); } catch (e) { /* the next frame */ }
      raf(loop);
    }
    const api = {
      model,
      /** a `rollcall` / `linked` event (already cleaned). ctx.cam = camera mode is on (the board is glass, nothing steps aside);
       *  ctx.off = the deck's Roll call switch is off (no new board, no toast) */
      event(e, ctx) {      // (e.type 'here': DEC 12, a chat HERE)
        model.setOff(!!(ctx && ctx.off));
        const took = model.event(e, now());
        if (!took) return false;

        if (!el) build();
        if (!shown) cam = !!(ctx && ctx.cam);
        if (!looping) { looping = true; raf(loop); }
        return true;
      },
      /** the deck's switch changed (the window's message): off hides a toast or a board at once (the frame loop, running
       *  while either is up, draws it away on its next frame and stops; the Mask steps back from its corner) */
      off(v) { model.setOff(!!v); },
      /** one frame now (the proof tools step the clock themselves) */
      draw() { if (el) draw(); },
      /** for the VTuber window (inside the Mask's answer): null while nothing is up */
      /** the full board is on the picture right now (not the small strip) */
      up() { return shown; },
      call(v) { if (el) el.classList.toggle('rc-call', !!v); },
      resetWelcomes() { model.resetWelcomes(); },
      welcomeStatus() { return model.welcomeStatus(); },
      status() { const v = model.view(now(), true); return v.on ? { on: true, phase: v.phase, left: v.left, count: v.count, status: v.status || '' } : null; },   // (status: LIVE Link's line, for the deck: SHOW FIX 6)
    };
    return api;
  }

  return { linking,linkPlace,linkVisible:()=>!!linkPanel,boardUp:()=>!!theLayer?.up?.(),DURATION_MS, MAX_MS, clockText, ticksLit, FALLBACK_MS, FALLBACK_CAP_MS, END_BEAT_MS, SHORT_BEAT_MS, EXIT_MS, TOAST_MS, TOAST_QUEUE, LINK_URL, PLACES, createModel, rowsFor, endLine, endParts, layer, createLayer: doc ? createLayer : null };
});
