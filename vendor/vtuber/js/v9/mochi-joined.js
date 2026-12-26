// SHOW 3.1 MOCHI JOINED (19 Dec): when a linked, visible viewer's Mochi is seated on stage for the first time this show,
// a two-line pill says so ("@name" / "Mochi joined!", 23/20 px: readable on a phone) with that viewer's own Mochi in a medallion.
// Fed ONLY by js/mochi/live.js at admission (RVMochiJoined.admit), which is reached by a real linked guest alone: Test
// Mochis, the 2.9 fitting prop and a stale replay never get a seat, so they never get here. No storage, no network, no
// sound, no events out. Name = plain canvas text (the Mochi name tag's own cleaning), never markup.
// Rules: once per viewer per page (= per show), so a re-seat after a removal, a crowd expiry or a host switch that
// re-admits the same people is silent; a full roster that seats 2+ guests at once on an EMPTY stage, or the page's first
// seating when it is a full roster (a reload with guests seated), is a replay: only marked seen. 1-2 joiners wait 1.9 s so
// the crowd's own "♥ name" entry plate goes first. A burst shows up to two names and one total with no competing counts.
// At most one pill every ~2.5 s. Anything older than 20 s is dropped. During the Hatter / show countdown (GET READY .. WE ARE LIVE) its own
// WELCOME plate already greets new viewers: dropped, then quiet 3.5 s after it; a Mask burn alone only makes it wait.
// While roll call's toast is up: a viewer whose exact name it shows is dropped (roll call said it), others wait. Waits while a review card covers the
// spot. Place (720 x 1280 portrait): right of TikTok's chat column (x 472-706), above the tallest possible guest label.
// When this reaches the card area, yield to the host's face, Hype and the active reveal. RVMochiJoined.setOn(false)
// turns it off (default ON; there is no desk switch: the deck's settings live in locked files).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) { const live = api.create({ root }); root.RVMochiJoined = live; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const GAP = 2.5, SHOW = 3.0, MAX_AGE = 20, CD_QUIET = 3.5, SEEN_MAX = 4000, ENTRY_WAIT = 1.9;
  const W = 720, H = 1280, PILL_H = 90, LEFT = 472, RIGHT = 706, TOP_MIN = 804, TOP_MAX = 866;
  const FACE = 'MJ Chakra Petch', LABEL = '"' + FACE + '", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif';

  /** the Mochi name tag's cleaning (js/mochi/live.js receive): controls and bidi overrides out, 40 code points, trimmed */
  function cleanName(v) {
    if (typeof v !== 'string') return '';
    let s = Array.from(v.trim().replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]/g, '')).slice(0, 40).join('').trim();
    s = s.replace(/^@+/, '').trim();
    return s;
  }
  /** a display cut: at most n code points, then an ellipsis */
  const cut = (s, n) => { const a = Array.from(s); return a.length > n ? a.slice(0, n - 1).join('') + '\u2026' : s; };
  const at = (s) => '@' + s;

  /** the lines the pill says for a list of fresh joiners (pure: the tests read it). names = the plain names on line 1
   *  (the drawer may shorten them further to fit), sep joins them, top = line 1 at the default cut, bottom = line 2 */
  function words(list) {
    const n = list.length;
    if (!n) return null;
    if (n === 1) return { names: [list[0].name], sep: '', top: at(cut(list[0].name, 14)), bottom: 'Mochi joined!' };
    if (n === 2) return { names: [list[0].name, list[1].name], sep: ' & ', top: at(cut(list[0].name, 7)) + ' & ' + at(cut(list[1].name, 7)), bottom: 'Mochis joined!' };
    return { names: [list[0].name, list[1].name], sep: ', ', top: at(cut(list[0].name, 7)) + ', ' + at(cut(list[1].name, 7)), bottom: '+' + (n - 2) + ' more joined!' };
  }
  /** line 1 cut to a width: the longest name loses a letter until it fits (measure = px of a string) */
  function fitNames(w, measure, max) {
    const parts = w.names.map((s) => Array.from(s)), line = () => parts.map((a, i) => at(a.join('') + (a.length < Array.from(w.names[i]).length ? '\u2026' : ''))).join(w.sep);
    for (let k = 0; k < 80 && measure(line()) > max; k++) { let j = 0; for (let i = 1; i < parts.length; i++) if (parts[i].length > parts[j].length) j = i; if (parts[j].length <= 2) break; parts[j].pop(); }
    return line();
  }

  function verifiedRows(list) {
    if (!Array.isArray(list)) return [];
    const rows = [],from = new Set(),to = new Set();
    for (const x of list.slice(0, 30)) {
      if (!x || typeof x.title !== 'string' || !Number.isSafeInteger(x.from) || x.from < 1 ||
          !Number.isSafeInteger(x.to) || x.to < 1 || x.to > x.from || x.from > 1000000 ||
          from.has(x.from) || to.has(x.to)) continue;
      const title = Array.from(x.title.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\u200e\u200f\u061c]/g, ' ')
        .replace(/\s+/g, ' ').trim()).slice(0, 100).join('');
      if (title) { from.add(x.from); to.add(x.to); rows.push({ title, from:x.from, to:x.to }); }
    }
    return rows;
  }
  const overlaps = (b, r) => !!(r && r.w>0 && r.h>0 && r.x < b.x+b.w && r.x+r.w>b.x && r.y < b.y+b.h && r.y+r.h>b.y);
  const PAGE = 3, LATE = 12;
  function create(env) {
    const R = (env && env.root) || root || {};
    const now = (env && env.now) || (() => (R.performance && R.performance.now ? R.performance.now() : Date.now()) / 1000);
    const doc = env && 'doc' in env ? env.doc : R.document;
    const seen = new Set(), queue = [];
    let on = true, first = true, lastStart = -Infinity, banner = null, cdUntil = -Infinity, timer = 0, frame = 0, watch = 0;
    let canvas = null, ctx = null, art = null, artAsked = false, crowdN = 0, fontAsked = false;
    const shown = [];      // what was put on screen (the tests and the proof read it): { at, top, bottom, uids }

    // ---------------------------------------------------------------- what else is on screen
    /** 'card' = a countdown is up (GET READY .. WE ARE LIVE: the card or its reveal); 'run' = only a Mask burn/transform is
     *  running (e.g. a Mask toggle mid-show: wait, never drop); '' = neither */
    function countdownUp() {
      let k = '';
      for (const P of [R.VTShowPage, R.VTShowAny]) {
        try { const s = P && P.status && P.status(); if (s && (s.state === 'card' || s.state === 'reveal')) return 'card'; if (s && s.running) k = 'run'; } catch (e) { /* not that one */ }
      }
      return k;
    }
    /** roll call's own toast ("Linked: @name" or a HERE welcome) is up: null when not, else the exact names it shows
     *  (rollcall-board.js: the <b> holds "Linked: @name", or one <span> per HERE name), lower-cased, without the @ */
    function rollcallToast() {
      try {
        const el = doc && doc.getElementById && doc.getElementById('rcToast');
        if (!el || (el.className !== 'in' && el.className !== 'out')) return null;
        const b = el.children && el.children[1], names = new Set(), add = (x) => { const v = cleanName(String(x || '').replace(/^\s*Linked:\s*/i, '')).toLowerCase(); if (v) names.add(v); };
        const spans = b && b.children ? Array.from(b.children) : [];
        if (spans.length) for (const c of spans) add(c.textContent); else if (b) add(b.textContent);
        return names;
      } catch (e) { /* no board on this page */ }
      return null;
    }
    function crowdShown() {
      if (env && env.crowdShown) return env.crowdShown();
      try { const c = doc && doc.getElementById && doc.getElementById('rv-mochi-crowd'); return !!(c && !c.hidden); } catch (e) { return false; }
    }
    function box() {
      // The two layouts preserve seat slots, even after a guest leaves.
      // Cover both skylines without asking for status while seats are changing.
      let top = 440;
      const packed = crowdN > 2;
      try {
        const M = R.MochiPerformance;
        if (M && M.seat && packed) {
          for (const layout of ['wide','clear']) for (let i = 0; i < 30; i++) {
            const s = M.seat(i, 30, layout);
            if (s && (s.x + .75 * s.h) * 2 >= LEFT) top = Math.min(top, s.top - .3 * s.h);
          }
        }
      } catch (e) { /* the default */ }
      const y = Math.max(packed ? 564 : TOP_MIN, Math.min(TOP_MAX, Math.round(top * 2 - 36 - PILL_H)));
      return { x: LEFT, y, w: RIGHT - LEFT, h: PILL_H };
    }
    function cardInTheWay(b) {
      try {
        const r = R.RVReviewMoments && R.RVReviewMoments.rect && R.RVReviewMoments.rect();
        if (r && r.w > 0 && r.h > 0 && r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y) return true;
      } catch (e) { /* none */ }
      return false;
    }

    // ---------------------------------------------------------------- the queue
    /** live.js, at admission: the guests just given a seat ({ uid, name, look }), and the packet's shape */
    // A fresh seat may precede its verified queue result. No standalone
    // display by uid, no replay after withdrawal, and no titles in status().
    const eligible = new Map();
    const receiptReady=()=>R.RVSongHype?.arrivalReady?.()!==false;
    // The crowd may coast through a reconnect. Its song list must not.
    function clearSongs(){
      eligible.clear();
      for(let i=queue.length-1;i>=0;i--)if(queue[i].rows)queue.splice(i,1);
      if(banner?.rows){banner=null;if(canvas)canvas.hidden=true;draw();}
    }
    // The first sighting can lack a public name. Only a later verified
    // row for this exact seat can correct an unfinished greeting or card.
    function refreshName(uid,value){
      const name=cleanName(value);
      if(!name)return;
      const update=g=>{if(g?.uid===uid)g.name=name;};
      if(banner?.list.some(g=>g.uid===uid&&g.name!==name)){
        banner.list.forEach(update);
        banner.w=words(banner.list);banner.rec.top=banner.w.top;
        banner.name=null;banner.lay=null;banner.rec.drawn='';
      }
      update(eligible.get(uid));
      queue.forEach(update);
    }
    // voteAt is the desktop handoff time. Convert it once to a monotonic
    // deadline. Other cards, fresh room pulses and page turns cannot renew it.
    function receiptUntil(t,voteAt){
      if(!Number.isSafeInteger(voteAt)||voteAt<=0)return Infinity; // untimed local preview
      return t+MAX_AGE-Math.max(0,Date.now()-voteAt)/1000;
    }
    function attachSongs(uid, songs, voteAt) {
      const t=now(),g=eligible.get(uid);
      if (!on || !g || !receiptReady() || t<g.at || t-g.at>LATE || countdownUp()==='card') return false;
      const rows=verifiedRows(songs);
      if (!rows.length) return false;
      eligible.delete(uid);
      const waiting=queue.includes(g);
      const q=waiting?g:{uid,name:g.name,look:g.look,at:t,due:t};
      q.rows=rows; q.page=0; q.until=receiptUntil(t,voteAt);
      if(!waiting)queue.push(q);
      pump();
      return true;
    }
    function receiptBlocked(b){
      if(cardInTheWay(b))return true;
      try{
        return !!(R.RVStage?.reserve?.() || R.RVTimerStage?.celebrating?.() ||
          overlaps(b,R.RVSongHype?.occupiedBox?.()) ||
          R.RVStage?.coversFace?.({x:1.5*b.x,y:1.5*b.y,w:1.5*b.w,h:1.5*b.h}));
      }catch{return true;}
    }
    function greetingBlocked(b) {
      return b.y < TOP_MIN ? receiptBlocked(b) : cardInTheWay(b);
    }
    function receiptBox(rows,previous=null) {
      const h=69+46*rows.length;
      const row=R.RVStage?.audienceRow;
      // Keep the sheet clear of the guest skyline, even in a full room.
      const limit=crowdN>2?Math.min(788,box().y+PILL_H-8):788;
      const y=row?row(h,true,limit,previous):788-h;
      return Number.isFinite(y)?{x:40,y,w:576,h}:null;
    }
    function retire(t) {
      const b=banner;
      if (!b) return;
      if (b.rows) {
        const cd=countdownUp(),toast=rollcallToast(),g=b.list[0];
        const dropped=cd==='card'||!receiptReady()||t>=g.until;
        const finished=t>=b.at+b.duration;
        if(!dropped&&!finished&&!cd&&!toast&&crowdShown()&&
           receiptBox(b.rows,b.box.y)?.y===b.box.y&&!receiptBlocked(b.box))return;
        if(cd==='card')cdUntil=t+CD_QUIET;
        if(!dropped){
          if(finished){
            g.page++;
            // Untimed local previews can still page through the entire list.
            for(const waiter of queue)if(waiter.rows&&waiter.until===Infinity)
              waiter.at+=Math.max(0,b.at+b.duration-Math.max(waiter.at,b.at));
          }
          // One page per turn. A later admission can never erase a
          // viewer's song list by merging it into an ordinary group pill.
          if(g.page*g.perPage<g.rows.length){
            if(finished&&g.until===Infinity)g.at=b.at+b.duration;
            g.due=t;
            queue.push(g);
          }
        }
      }else if(t<b.at+b.duration)return;
      banner=null;
      if(canvas)canvas.hidden=true;
    }
    function admit(list, info) {
      if (!Array.isArray(list) || !list.length) return 0;
      const t = now(), o = info && typeof info === 'object' ? info : {};
      if (Number.isFinite(o.n)) {
        const grew = crowdN <= 2 && o.n > 2;
        crowdN = o.n;
        if (grew && banner && !banner.rows) banner.box = box();
      }
      // a full roster seating 2+ at once on an empty stage = a replay (a reconnect / preview fixture): seen, silent. The
      // page's FIRST seating, if it comes as a full roster, is a replay at any size (a reload with guests already seated).
      const replay = o.roster === true && o.before === 0 && (list.length >= 2 || first);
      first = false;
      const cd = countdownUp() === 'card';
      if (cd) cdUntil = t + CD_QUIET;
      // 1-2 joiners: the crowd shows its own "♥ name" entry plate for 1.83 s (live.js focusFor): the pill follows it
      const due = t + (list.length <= 2 ? ENTRY_WAIT : 0);
      let added = 0;
      for (const g of list.slice(0, 30)) {
        if (!g || typeof g.uid !== 'string' || !/^[1-9]\d{0,31}$/.test(g.uid)) continue;
        if (seen.has(g.uid)) continue;
        seen.add(g.uid); if (seen.size > SEEN_MAX) seen.delete(seen.values().next().value);
        if (!on || replay || cd || o.test || o.stale) continue;
        const name = cleanName(g.name);
        if (!name) continue;
        const look = g.look && typeof g.look === 'object' && !Array.isArray(g.look) ? g.look : {};
        const entry={uid:g.uid,name,look,at:t,due},rows=receiptReady()?verifiedRows(g.songs):[];
        if(rows.length){entry.rows=rows;entry.page=0;entry.until=receiptUntil(t,o.voteAt);}
        else eligible.set(g.uid,entry);
        queue.push(entry); added++;
      }
      // while a countdown may be up, look at it once a second so its end (WE ARE LIVE) starts the quiet
      if (!watch && R.setInterval && !(env && env.manual)) watch = R.setInterval(() => { if (countdownUp() === 'card') cdUntil = now() + CD_QUIET; }, 1000);
      if (added) { R.RVStage?.redraw?.(); askArt(); askFont(); pump(); }
      return added;
    }
    /** one step of the scheduler: returns what it did ('' | 'shown' | 'wait:<why>') */
    function pump() {
      const t = now();
      const cd = countdownUp();
      if (cd === 'card') cdUntil = t + CD_QUIET;      // the quiet runs from the countdown's last frame (WE ARE LIVE)
      for(const [id,g] of eligible)if(t-g.at>LATE||cd==='card')eligible.delete(id);
      if(!receiptReady())clearSongs();
      retire(t);
      // Don't flash a position that has less than one readable turn left.
      for(let i=queue.length-1;i>=0;i--){
        const g=queue[i];
        if(t-g.at>MAX_AGE||g.rows&&g.until-t<GAP)queue.splice(i,1);
      }
      if (cd === 'card') { queue.length = 0; return idle('drop:countdown'); }
      if (!queue.length || !on) return idle('');
      if (banner) return later('wait:showing');
      if (t - lastStart < GAP) return later('wait:gap');
      if (cd === 'run') return later('wait:mask');
      if (t < cdUntil) return later('wait:countdown-quiet');
      const toast = rollcallToast();
      if (toast) {
        for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].rows&&toast.has(queue[i].name.toLowerCase())) queue.splice(i,1); // suppress duplicate greeting, keep the song update
        return queue.length ? later('wait:rollcall') : idle('drop:rollcall');
      }
      if (!queue.some((x) => t >= x.due)) return later('wait:entry');
      if (!crowdShown()) return later('wait:crowd');
      // Always let another waiting guest go before a continuation, but
      // preserve the original grouped greeting for guests with no songs.
      const ready=queue.filter(g=>t>=g.due);
      const ordinary=ready.find(g=>!g.rows);
      const pill=ordinary&&box();
      const free=ordinary&&!greetingBlocked(pill);
      let next=free&&shown[shown.length-1]?.page?ordinary:ready[0];
      let rows=null,b=pill,perPage=next.perPage||PAGE;
      // When the face and branding leave a narrow band, paginate before
      // starting. Keep that page size throughout so a turn cannot skip a song.
      if(next.rows)for(;perPage>0;perPage--){
        rows=next.rows.slice(next.page*perPage,(next.page+1)*perPage);
        b=receiptBox(rows);
        if(b||next.perPage)break;
      }
      if(rows&&(!b||receiptBlocked(b))){
        if(!free)return later('wait:card');
        next=ordinary;rows=null;b=pill;
      }
      if(!rows&&!free)return later('wait:card');
      const list = [];
      for (let i=0;i<queue.length;) {
        const g=queue[i];
        if (rows?g===next:!g.rows&&t>=g.due) list.push(queue.splice(i,1)[0]); else i++;
      }
      const w=words(list);
      const duration=rows?Math.min(next.until-t,3.1+.79*rows.length+Math.min(3,Math.max(0,...rows.map(s=>(Array.from(s.title).length-24)*.055)))):SHOW;
      const rec = { at:t,top:w.top,bottom:w.bottom,uids:list.map(x=>x.uid),box:b,drawn:'' };
      if(rows){
        next.perPage=perPage;
        rec.page=next.page+1; rec.pages=Math.ceil(next.rows.length/perPage); rec.count=rows.length;
        rec.bottom='Song queue';
      }
      banner = { at:t,list,w,box:b,rec,duration,rows };
      lastStart = t;
      shown.push(rec);
      if (shown.length > 50) shown.shift();
      start();
      later('');
      return 'shown';
    }
    function later(why) {
      if (!timer && R.setTimeout && !(env && env.manual)) timer = R.setTimeout(() => { timer = 0; pump(); }, 250);
      return why;
    }
    function idle(why) { return why; }

    // ---------------------------------------------------------------- drawing (its own canvas, the crowd's 9:16 fit, z 5)
    function askFont() {
      if (fontAsked || !doc || typeof R.FontFace === 'undefined' || !doc.fonts) return;
      fontAsked = true;
      try {
        const src = (doc.currentScript && doc.currentScript.src) || HERE || '';
        const f = new R.FontFace(FACE, 'url(' + src.replace(/js\/v9\/[^/]*$/, '') + 'vendor/fonts/ChakraPetch-Bold.woff2) format("woff2")', { weight: '100 900' });
        doc.fonts.add(f); f.load().catch(() => null);
      } catch (e) { /* the fallback font */ }
    }
    function askArt() {
      if (artAsked || !R.MochiDoll || !R.MochiDoll.prepare || !doc || (env && env.manual)) return;
      artAsked = true;
      try { R.MochiDoll.prepare('assets/mochi/', 112).then((a) => { art = a; }).catch(() => { art = null; }); } catch (e) { art = null; }
    }
    function surface() {
      if (ctx || !doc || !doc.createElement || (env && env.manual)) return ctx;
      try {
        canvas = doc.createElement('canvas'); canvas.id = 'rv-mochi-joined'; canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100vw,56.25vh);height:min(177.7777778vw,100vh);pointer-events:none;z-index:5';
        canvas.width = W; canvas.height = H; canvas.hidden = true;
        ctx = canvas.getContext('2d', { alpha: true });
        doc.body.appendChild(canvas);
      } catch (e) { ctx = null; }
      return ctx;
    }
    function start() {
      if (!surface()) return;
      canvas.hidden = false;
      if (!frame && R.requestAnimationFrame) frame = R.requestAnimationFrame(tick);
    }
    function tick() { frame = 0; const live = draw(); if (live && R.requestAnimationFrame) frame = R.requestAnimationFrame(tick); else if (!live) pump(); }
    const ease = (v) => { v = Math.max(0, Math.min(1, v)); return 1 - Math.pow(1 - v, 3); };
    const back = (v) => { v = Math.max(0, Math.min(1, v)); const c = 1.9; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); };
    function round(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    const COAT = { moon: '#f4ece4', rose: '#f6b9c4', velvet: '#6b2a36', pinto: '#e9dccb', frost: '#dfe7ea', pulse: '#ff5a6e', lilac: '#e6cfe0', wild: '#b98b62' };
    // Only the frame follows the host. Guest artwork and queue movement keep their own colours.
    function panelColours() {
      const palette = R.RVColours, theme = palette?.panels?.();
      return theme && theme !== 'crimson' ? palette.paint(theme) : null;
    }
    function medal(c, g, x, y, r, t, k, p) {
      c.save();
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath();
      const bg = c.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r);
      bg.addColorStop(0, p?.[7] || '#5a1420'); bg.addColorStop(1, p?.[8] || '#170709');
      c.fillStyle = bg; c.fill();
      c.save(); c.clip();
      let drew = false;
      if (art && R.MochiDoll && R.MochiDoll.draw) {
        try { R.MochiDoll.draw(c, art, g.look, x, y + r * 1.02, r * 1.62, t, -1, 0, { id: k, hello: 1 }); drew = true; } catch (e) { drew = false; }
      }
      if (!drew) {      // the art is still waking: the viewer's coat colour as a soft Mochi blob
        c.fillStyle = COAT[g.look && g.look.coat] || '#f4ece4';
        c.beginPath(); c.ellipse(x, y + r * .35, r * .62, r * .55, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(x - r * .25, y - r * .35, r * .14, r * .38, -.25, 0, Math.PI * 2); c.ellipse(x + r * .25, y - r * .35, r * .14, r * .38, .25, 0, Math.PI * 2); c.fill();
      }
      c.restore();
      c.lineWidth = 3; c.strokeStyle = '#d9cbc4'; c.beginPath(); c.arc(x, y, r - 1.5, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 1.5; c.strokeStyle = p?.[1] || 'rgba(255,60,85,.9)'; c.beginPath(); c.arc(x, y, r + 1.5, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    function fitText(c, s, max) { if (c.measureText(s).width <= max) return s; const a = Array.from(s); while (a.length > 1 && c.measureText(a.join('') + '\u2026').width > max) a.pop(); return a.join('') + '\u2026'; }
    function receipt(b, t, age, alpha, inK, outK) {
      const c=ctx,{x,y,w,h}=b.box,g=b.list[0],p=panelColours();
      const stationary=b.still??(b.still=!!R.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      c.save();c.globalAlpha=alpha;c.translate(x,y+(stationary?0:(1-inK)*8+outK*6));
      const bg=c.createLinearGradient(0,0,w,h);
      bg.addColorStop(0,p?.[5]||'#46101e');bg.addColorStop(.38,p?.[4]||'#210d16');bg.addColorStop(1,p?.[8]||'#0f1017');
      c.shadowColor='rgba(0,0,0,.74)';c.shadowBlur=14;
      round(c,0,0,w,h,17);c.fillStyle=bg;c.fill();c.shadowBlur=0;
      c.strokeStyle=p?.[2]||'#ccaaa1';c.lineWidth=1.75;c.stroke();
      c.clip();
      const rim=c.createLinearGradient(0,0,w,0);
      rim.addColorStop(0,p?.[7]||'#ec2447');rim.addColorStop(.82,p?.[5]||'#7a1228');rim.addColorStop(1,p?.[4]||'#400c1d');
      c.fillStyle=rim;c.fillRect(0,0,w,54);
      medal(c,g,33,28,21,t,0,p);
      c.textBaseline='middle';c.textAlign='left';c.fillStyle='#fff';c.font='700 25px '+LABEL;
      if(!b.name)b.name=fitText(c,at(g.name),260);
      c.fillText(b.name,65,29,260);
      c.textAlign='right';c.font='700 19px '+LABEL;c.fillStyle=p?.[3]||'#ffe1c1';
      c.fillText('SONG QUEUE'+(b.rec.pages>1?'   '+b.rec.page+' / '+b.rec.pages:''),w-17,29,214);
      if(!b.layout)b.layout=b.rows.map(row=>{
        const pos='#'+row.to,prev=row.from===row.to?'':'#'+row.from+' → ';
        c.font='700 25px '+LABEL;
        const endWidth=c.measureText(pos).width;
        c.font='700 21px '+LABEL;
        const oldWidth=c.measureText(prev).width;
        const ratio=Math.min(1,245/(oldWidth+endWidth||1));
        const room=w-50-(oldWidth+endWidth)*ratio;
        c.font='700 23px '+LABEL;
        const overflow=Math.max(0,c.measureText(row.title).width-room);
        return {pos,prev,endWidth,oldWidth,ratio,room,overflow};
      });
      b.rows.forEach((row,i)=>{
        const cy=80+46*i,lay=b.layout[i],rise=stationary?1:ease((age-.065*i)/.28);
        c.save();c.globalAlpha*=rise;
        c.translate((1-rise)*-9,0);
        if(i){c.fillStyle='rgba(255,226,211,.15)';c.fillRect(16,cy-23,w-32,1);}
        c.fillStyle=row.to===row.from?'#dac4bd':'#ff5467';c.fillRect(9,cy-10,3,20);
        c.save();c.beginPath();c.rect(20,cy-21,lay.room,42);c.clip();
        c.fillStyle='#fffafa';c.textAlign='left';c.font='700 23px '+LABEL;
        const progress=Math.min(1,Math.max(0,(age-1)/(b.duration-2)));
        const scroll=stationary?Math.floor(progress*Math.ceil(lay.overflow/lay.room))*lay.room:progress*lay.overflow;
        c.fillText(row.title,20-Math.min(scroll,lay.overflow),cy+1);c.restore();
        c.textAlign='right';c.fillStyle='#d9c7c7';c.font='700 21px '+LABEL;
        if(lay.prev)c.fillText(lay.prev,w-17-lay.endWidth*lay.ratio,cy+1,lay.oldWidth*lay.ratio);
        c.fillStyle=lay.prev?'#ffdb8a':'#fff';c.font='700 25px '+LABEL;
        c.fillText(lay.pos,w-17,cy+1,lay.endWidth*lay.ratio);c.restore();
      });
      c.fillStyle=p?.[1]||'#fe375a';c.fillRect(0,h-4,w*(1-age/b.duration),4);c.restore();
    }
    /** paints the current pill; returns true while one is on screen */
    function draw() {
      if (!ctx) return false;
      const t = now();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      if(banner?.rows)retire(t);
      const b = banner;
      if (!b || t >= b.at + b.duration) { if (canvas) canvas.hidden = true; return false; }
      const age = t - b.at, inK = back(age / .38), outK = ease((age - (b.duration - .32)) / .32), alpha = Math.min(1, age / .12) * (1 - outK);
      if(b.rows){receipt(b,t,age,alpha,inK,outK);return true;}
      // A new reveal or a host leaning in takes priority even mid-greeting.
      if (greetingBlocked(b.box)) return true;
      const { y, h } = b.box, r = 26, n = b.list.length, medW = 2 * r + 8;
      ctx.save();
      ctx.globalAlpha = alpha;
      // phone-readable (a 720-wide canvas is ~0.54 pt/px on a phone): line 1 23 px, line 2 20 px. Laid out once per pill:
      // the words measured, the pill sized to them, right-aligned at RIGHT, never left of LEFT (TikTok's chat column).
      let lay = b.lay;
      if (!lay) {
        const maxText = RIGHT - LEFT - medW - 22, meas = (x) => ctx.measureText(x).width, parts = b.w;
        ctx.font = '700 23px ' + LABEL;
        let top = fitNames(parts, meas, maxText), bottomText = parts.bottom;
        // Keep a single full name when the pair is hard to read.
        const stub = (line) => line.split(parts.sep).some((x) => /\u2026$/.test(x) && Array.from(x).length < 8);
        if (parts.names.length > 1 && (stub(top) || meas(top) > maxText)) {
          top = fitNames({ names: [parts.names[0]], sep: '' }, meas, maxText);

        }
        if (n > 1) bottomText = n + ' joined!';
        const tw = meas(top);
        ctx.font = '700 20px ' + LABEL;
        const bottom = fitText(ctx, bottomText, maxText), bw = meas(bottom);
        lay = { top, bottom, w: Math.min(RIGHT - LEFT, Math.max(tw, bw) + medW + 22) };
        b.rec.drawn = top + ' | ' + bottom;
        let ready = true; try { ready = !doc.fonts || doc.fonts.check('700 23px "' + FACE + '"'); } catch (e) { /* measure again next frame */ }
        if (ready) b.lay = lay;      // (until the font has loaded, measured again each frame)
      }
      const { top, bottom, w } = lay, px = RIGHT - w;
      const cy = y + h / 2 + (1 - inK) * 26 + outK * 10, sc = .86 + .14 * Math.min(1, inK);
      ctx.translate(px + w / 2, cy); ctx.scale(sc, sc); ctx.translate(-(px + w / 2), -cy);
      const py = cy - h / 2;
      const p = panelColours();
      ctx.shadowColor = p ? p[1] + '9e' : 'rgba(224,31,61,.62)'; ctx.shadowBlur = 24;
      round(ctx, px, py, w, h, h / 2);
      const bg = ctx.createLinearGradient(px, py, px + w, py + h);
      bg.addColorStop(0, p?.[5] || '#3a090e'); bg.addColorStop(.62, p?.[4] || '#1a1110'); bg.addColorStop(1, p?.[8] || '#120808');
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      ctx.lineWidth = 3; ctx.strokeStyle = p?.[2] || '#c9b9b2'; ctx.stroke();
      ctx.save(); round(ctx, px + 5, py + 3, w - 10, h * .4, h * .3); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill(); ctx.restore();
      // Keep the moving highlight dim behind the two lines of text.
      if (age < .9) { ctx.save(); round(ctx, px, py, w, h, h / 2); ctx.clip(); const sx = px - 80 + (w + 160) * ease(age / .9);
        const sg = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0), clear = p ? p[1] + '00' : 'rgba(255,70,95,0)';
        sg.addColorStop(0, clear); sg.addColorStop(.5, p ? p[1] + '24' : 'rgba(255,120,140,.35)'); sg.addColorStop(1, clear);
        ctx.fillStyle = sg; ctx.fillRect(sx - 60, py, 120, h); ctx.restore(); }
      // One count in the text instead of two different remainders.
      medal(ctx, b.list[0], px + 8 + r, cy, r, t, 0, p);
      // the words: plain canvas text only
      const tx = px + medW + 8;
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
      ctx.font = '700 23px ' + LABEL; ctx.fillStyle = '#ffffff';
      ctx.fillText(top, tx, py + 38);
      ctx.font = '700 20px ' + LABEL; ctx.fillStyle = p?.[3] || '#ffcd8c';
      ctx.fillText(bottom, tx + 1, py + 70);
      ctx.restore();
      return true;
    }
    const HERE = doc && doc.currentScript && doc.currentScript.src ? doc.currentScript.src : '';

    // A withdrawal must also retire an introduction waiting behind a grade,
    // including a group pill already composited on the broadcast.
    function withdraw(uid) {
      const matches=x=>uid===undefined||x.uid===uid;
      if(uid===undefined)eligible.clear();else eligible.delete(uid);
      for(let i=queue.length-1;i>=0;i--)if(matches(queue[i]))queue.splice(i,1);
      if(banner&&banner.list.some(matches)){
        banner=null;
        if(canvas)canvas.hidden=true;
        draw();
      }
    }
    function setOn(v) { on = v !== false; if (!on) { eligible.clear(); queue.length = 0; banner = null; draw(); } return on; }
    function status() { return { on, queued: queue.length, showing: !!banner, seen: seen.size, shown: shown.slice(-10), cdQuiet: Math.max(0, cdUntil - now()) }; }
    return { admit, attachSongs, refreshName, pump, withdraw, clearSongs, setOn, status, busy:()=>!!(banner||queue.length), words, cleanName, fitNames, _shown: shown };
  }
  return { create, words, cleanName, fitNames, GAP, SHOW, MAX_AGE };
});
