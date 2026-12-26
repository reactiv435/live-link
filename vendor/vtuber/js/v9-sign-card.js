// V9 SHOW SIGN + LIVE OVERLAY: the two cards in the VTuber window (vtuber.html). js/vtuber.js owns the settings, the relay
// and the `avatar` message; this file owns everything on the two cards:
//   SHOW SIGN: upload (the file goes to this PC's own server, /api/signs, and nowhere else), up to 6 kept, pick / delete,
//              a live preview with the key applied, key colour + three sliders, where it sits (drag, or the sliders),
//              "trim the empty green" (the sign is found in the file by itself), the switch, SHOW / HIDE (S; Ctrl+Alt+0).
//   LIVE OVERLAY:  the address (https only), the switch, where it sits and how big the page is drawn, SHOW / HIDE (H; no standard LIVE Link key).
// The avatar page (js/v9-sign-layer.js) draws both and reports back in its answers (`sign`).
// Nothing here runs a camera or a microphone, and the only request that leaves this page goes to this PC's own server.
(function (root) {
  'use strict';
  const VS = root.VTSign, SL = root.VTSignLayer, doc = root.document;
  if (!VS || !doc) return;
  const $ = (id) => doc.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const T = {
    signOn: 'Use your own looping video or picture across all avatars and cameras on this computer. Your crop and position follow you. Press S to hide it or bring it back.',
    overlayOn: 'Your live overlay page, shown over the picture. It hides by itself during the countdown. Any sound the page plays goes into your stream too.',
    off: 'Turn the avatar or camera effects on first.', wait: 'Waiting for the picture in OBS…', none: 'Upload your sign as a video or picture on a pure green background. Green inside the design will disappear too.',
    full: 'You already keep 6 signs. Delete one first.', big: 'That file is over 60 MB. Export it shorter or smaller (1080 wide is plenty) and try again.',
    type: 'That file is not one this takes. Use a video (mp4, webm) or a picture (png, gif, jpg).', noPlace: 'Signs cannot be kept in this window (a test run).',
    failed: 'The upload did not finish. Try again.', unread: 'The picture size of that file could not be read. Export it again as MP4 (H.264), WebM, PNG or JPG and upload that.', empty: 'The key takes the whole picture away. Is the background pure green? Pick the background colour with "Key colour", or lower "Key strength".',
    url: 'Paste the address of your live overlay page. It must start with https://', urlBad: 'That address cannot be used. It must start with https:// and be a page on the internet (not this PC).',
    overlayNote: 'Move the bar or the whole page. Gold marks the clearest area for TikTok text. Confirm the actual page in OBS.',
  };
  const C = { ctx: null, list: [], can: true, note: '', noteAt: -1e9, busy: false, arm: '', armAt: 0, pv: null, activeAt: -1e9, raf: 0, find: 0, findTimer: 0, drag: null, overlayNote: '', localError: '', urlShown: null };
  const fresh = () => root.performance.now();
  const S = () => C.ctx.settings, live = () => C.ctx.live;
  const say = (t) => { C.note = t; C.noteAt = fresh(); render(); };
  function ack() {
    const st = C.ctx.st, mask = S().mask;
    const page = mask ? st.maskAck : st.heroAck, at = mask ? st.maskAckAt : st.heroAckAt;
    if (!page || (!mask && page.character !== S().character) || !(fresh() - at < 3500)) return null;
    return page.sign || null;
  }
  // Show 3.1 intentionally uses a disposable browser partition. The signed
  // desktop scope, not the calibration slot or avatar, owns this preference.
  let owner='',epoch=0,readPending=false,loaded=false,againAt=0,legacy=[],last='',pending=null,writing=false;
  const privateDesk=root.location?.host==='127.0.0.1:8797';
  const inScope=()=>C.ctx?.st?.srv?.lookScope===owner&&!!owner;
  // A partial heartbeat can keep a verified picture. It cannot authorize an edit.
  const canShow=()=>!privateDesk||!!owner&&loaded&&(inScope()||C.ctx?.st?.srv?.lookScope===undefined);
  const canEdit=()=>!privateDesk&&!owner||loaded&&inScope();
  // A replacement can arrive with the same name and no intervening empty
  // avatar message. Change this opaque tag on import or scope load only.
  function newMedia(){
    if(!privateDesk||!loaded||!inScope())return;
    C.mediaRevision=root.crypto?.randomUUID?.()||'';
    closePreview();C.localError='';C.empty=false;
  }
  const headers=()=>({'X-VTuber-Sign':'1',...(owner?{'X-VTuber-Profile':owner}:{})});
  async function preference(op,sign){
    const r=await fetch('/api/vt/sign-preference',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({lookScope:owner,op,sign})});
    return r.json();
  }
  async function saveChoice(){
    if(writing)return;
    writing=true;
    try{
      while(pending&&inScope()){
        const item=pending;pending=null;
        const res=await preference('save',item.sign).catch(()=>null);
        if(item.epoch!==epoch)continue;
        if(res?.ok)last=item.key;
        else if(!pending){say('Sign changes are only in this session. Check the host connection and save again.');}
      }
    }finally{writing=false;}
  }
  function remember(){
    if(!loaded||!owner)return;
    const sign=VS.cleanSignSettings(S().sign),key=JSON.stringify(sign);
    if(key===last&&!writing)return;
    pending={sign,key,epoch};saveChoice();
  }
  async function useLegacy(name,e){
    if(!e?.isTrusted||!loaded||!inScope()||C.busy||!legacy.includes(name))return;
    const ticket=epoch;
    C.busy=true;say('Preparing your saved sign...');
    const first=!S().sign.file;
    const sign=VS.cleanSignSettings({...S().sign,file:name,crop:null,on:first||S().sign.on});
    if(first&&!S().sign.frame)Object.assign(sign,VS.fit('sign',sign,16/9,enabled('overlay',S())?VS.overlayVisible(S().overlay):null));
    const answer=await preference('adopt',sign).catch(()=>null);
    if(ticket!==epoch)return;
    C.busy=false;
    if(!answer?.ok||!inScope()){
      say(({space:'Not enough free space on this PC.',full:T.full,conflict:'A different sign already has that name.'})[answer?.error]||
        'Could not save that sign for this host. Check the connection and try again.');return;
    }
    C.ctx.claim();closePreview();C.localError='';C.empty=false;
    newMedia();
    S().sign=sign;if(first)live().signShow=true;last=JSON.stringify(sign);
    push();loadList();touch();findSoon(100);say('Saved for this host.');
  }
  function syncOwner(inMessage=false){
    const srv=C.ctx?.st?.srv;
    if(!srv?.hostSign)return;
    if(typeof srv.lookScope!=='string'||!/^[a-f0-9]{32}$/.test(srv.lookScope)){
      // An explicit sign-out must retire the last selection. A partial
      // relay update containing no scope is not a sign-out.
      if(owner&&(srv.lookScope===''||privateDesk&&srv.lookScope!==undefined)){
        owner='';epoch++;loaded=readPending=false;pending=null;last='';legacy=[];
        C.mediaRevision='';
        C.list=[];C.busy=C.can=false;C.localError=C.note=C.arm='';tilesKey='';
        clearTimeout(C.findTimer);closePreview();S().sign=VS.cleanSignSettings(null);
        if(!inMessage)C.ctx.sendAvatar();
      }
      return;
    }
    if(srv.lookScope!==owner){
      const changed=!!owner;
      owner=srv.lookScope;epoch++;pending=null;last='';legacy=[];loaded=readPending=false;againAt=0;
      C.mediaRevision='';
      C.busy=false;C.list=[];C.can=false;C.arm=C.localError=C.note='';C.empty=false;tilesKey='';
      clearTimeout(C.findTimer);closePreview();S().sign=VS.cleanSignSettings(null);
      if(changed){live().signShow=true;if(!inMessage)C.ctx.sendAvatar();}
    }
    if(loaded){if(pending&&!writing)saveChoice();return;}
    if(readPending||fresh()<againAt)return;
    const ticket=epoch;
    readPending=true;
    preference('read').catch(()=>null).then(res=>{
      if(ticket!==epoch)return;
      readPending=false;
      if(!inScope()||!Array.isArray(res?.legacy)){
        againAt=fresh()+4000;return;
      }
      loaded=true;legacy=res.legacy.filter(VS.isSignName);
      newMedia();
      S().sign=VS.cleanSignSettings(res.selected);
      last=JSON.stringify(S().sign);
      if(res.missing)C.localError='Saved sign file unavailable on this PC. Choose a replacement or restore the file.';
      loadList();C.ctx.sendAvatar();render();
      if(S().sign.file&&S().sign.trim&&!S().sign.crop&&!res.missing)findSoon(1500);
    });
  }
  const push = () => { remember(); C.ctx.save(); C.ctx.sendAvatar(); render(); };

  // ------------------------------------------------------------------ what js/vtuber.js asks
  /** whatever was saved, made valid (nothing saved = both off) */
  function init(settings) { settings.sign = VS.cleanSignSettings(settings.sign); settings.overlay = VS.cleanOverlaySettings(settings.overlay); }
  /** the two fields of the `avatar` message (only while a feature is on and has something to show) */
  function fields(m, settings, lv) {
    syncOwner(true);
    const s = canShow() && VS.signField(settings.sign, lv.signShow !== false);
    const h = m.mask === true && VS.overlayField(settings.overlay, lv.overlayShow !== false);
    if(s && C.mediaRevision)s.mediaRevision=C.mediaRevision;
    if (s) m.sign = s;
    if (h) m.overlay = h;
  }
  /** this page was loaded again mid-show: a sign he had hidden stays hidden */
  function adopt(a, lv) { if (a && a.sign) lv.signShow = a.sign.show !== false; if (a && a.overlay) lv.overlayShow = a.overlay.show !== false; }
  /** SHOW / HIDE: the button, the key in this window, or LIVE Link's key from any window */
  function toggle(what) {
    if (!C.ctx || (what === 'overlay' && !S().mask)) return false;
    const lv = live();
    if (what === 'sign') { if (!S().sign.on || !S().sign.file) return false; C.ctx.claim(); lv.signShow = lv.signShow === false; }
    else if (what === 'overlay') { if (!S().overlay.on || !S().overlay.url) return false; C.ctx.claim(); lv.overlayShow = lv.overlayShow === false; }
    else return false;
    C.ctx.sendAvatar(); render();
    return true;
  }

  // ------------------------------------------------------------------ the saved signs (this PC's own server)
  async function loadList() {
    const ticket=epoch;
    try { const r = await fetch('/api/signs', { cache: 'no-store',headers:owner?{'X-VTuber-Profile':owner}:{} }); const j = r.ok ? await r.json() : null; if(ticket===epoch && j && Array.isArray(j.signs)&&(!owner||j.can!==false)) { C.list = j.signs.filter((x) => x && VS.isSignName(x.name)); C.can = j.can !== false; } } catch (e) { /* the list stays as it was */ }
    // Empty and unavailable are not deletion receipts. Preserve the crop, choice and position.
    render();
  }
  async function upload(file) {
    if (!file || C.busy || !canEdit()) return;
    const ticket=epoch;
    if (!VS.safeSignName(file.name)) { say(T.type); return; }
    if (file.size > VS.SIGN_MAX_BYTES) { say(T.big); return; }
    if (C.list.length >= VS.SIGN_KEEP) { say(T.full); return; }
    C.busy = true; say('Saving "' + file.name.slice(0, 40) + '" on this PC ...');
    let res = null, j = null;
    try { res = await fetch('/api/signs/' + encodeURIComponent(file.name), { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', ...headers() }, body: file }); j = await res.json().catch(() => null); } catch (e) { res = null; }
    if(ticket!==epoch)return;
    C.busy = false;
    if (!res || !res.ok || !j || !VS.isSignName(j.name)) { say(!res ? T.failed : j && j.error === 'pixels' ? VS.pixelProblem(j.w, j.h) || T.type : j && j.error === 'unread' ? T.unread : res.status === 413 ? T.big : res.status === 415 ? T.type : res.status === 409 ? T.full : res.status === 503 ? T.noPlace : T.failed); return; }
    if (Array.isArray(j.signs)) C.list = j.signs;
    newMedia();
    C.ctx.claim();
    const first = !S().sign.file;
    pick(j.name, first);
    say(first ? 'Saved, and switched on. Look at the preview: is the green gone?' : 'Saved and picked.');
  }
  function pick(name, switchOn) {
    if(!canEdit()||owner&&!C.list.some(x=>x.name===name))return;
    const s = S().sign;
    if (!VS.isSignName(name)) return;
    C.ctx.claim();
    if(!s.file&&!s.frame)Object.assign(s,VS.fit('sign',s,16/9,enabled('overlay',S())?VS.overlayVisible(S().overlay):null));
    if (s.file !== name) { s.file = name; s.crop = null; C.localError = ''; closePreview(); }
    if (switchOn) { s.on = true; live().signShow = true; }
    push(); touch(); findSoon(50);
  }
  async function remove(name) {
    if(C.busy||!canEdit())return;
    const ticket=epoch;
    if (C.arm !== name || fresh() > C.armAt) { C.arm = name; C.armAt = fresh() + 4000; render(); setTimeout(render, 4100); return; }
    C.arm = '';
    let j = null;
    try { const r = await fetch('/api/signs/' + encodeURIComponent(name), { method: 'DELETE', headers: headers() }); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    if(ticket!==epoch)return;
    if (!j) { say('That sign could not be deleted. Try again.'); return; }
    if (Array.isArray(j.signs)) C.list = j.signs;
    const s = S().sign;
    if (s.file === name) { C.ctx.claim(); s.file = ''; s.crop = null; closePreview(); push(); }
    say('Deleted from this PC.');
  }

  // ------------------------------------------------------------------ the preview (the key applied), only while he is at the card
  const AT_CARD_MS = 20000;
  function touch() { C.activeAt = fresh(); if (!C.raf) C.raf = root.requestAnimationFrame(frame); }
  function closePreview() { const p = C.pv; C.pv = null; if (!p) return; try { p.src.close(); } catch (e) { /* gone */ } }
  function openPreview() {
    const s = S().sign;
    if (!SL || !canShow() || !s.file || (C.pv && C.pv.file === s.file)) return;
    closePreview();
    const p = C.pv = { file: s.file, src: null, ready: false, drawn: false, key: '' };
    if (!C.keyer) { try { C.keyer = SL.createKeyer($('signKey')); } catch (e) { C.localError = 'This PC could not start the graphics for the preview.'; return; } }
    p.src = SL.openSource(s.file, { ready: () => { p.ready = true; render(); }, error: (text) => { C.localError = text; render(); } });
  }
  const aspectNow = () => { const p = C.pv, s = S().sign, c = (s.trim && s.crop) || [0, 0, 1, 1]; return p && p.ready ? (p.src.w * (c[2] - c[0])) / Math.max(1, p.src.h * (c[3] - c[1])) : 16 / 9; };
  const otherKey=key=>key==='sign'?'overlay':'sign';
  // The private editor drafts contain just the two rectangles. Use the current output
  // profile to exclude a dormant URL from hit testing, Fit and collision warnings.
  const configured=(k,settings)=>k==='sign'?!!settings.sign.file:k==='overlay'&&!!S().mask&&!!settings.overlay.url;
  const enabled=(key,settings)=>configured(key,settings)&&settings[key].on&&live()[key+'Show']!==false;
  function placeInfo(key,settings=S()){
    const pair=VS.layout(settings.sign,settings.overlay,aspectNow()),other=otherKey(key);
    const r=pair[key],near=enabled(other,settings)?pair[other]:null;
    const alerts=VS.risks(r,near),edges=alerts.filter(s=>s!=='overlap');
    const words=[];
    if(edges.length)words.push('May sit under '+edges.join(', ')+'.');
    if(alerts.includes('overlap'))words.push('Touches the '+(key==='overlay'?'show sign':'live overlay')+'.');
    return {r,near,move:VS.moveTo(r),alert:words.length>0,description:words.join(' ')||'Inside the TikTok guides.'};
  }
  function placeReadout(key){
    const info=placeInfo(key),r=info.r;
    const el=$(key+'Risk'),fit=$(key+'Fit');
    if(el){
      const msg=info.description;
      if(el.textContent!==msg)el.textContent=msg;
      el.dataset.warn=String(info.alert);
    }
    if(fit)fit.disabled=!configured(key,S());
    return info;
  }
  function fitLayer(key,settings=S()){
    const info=placeInfo(key,settings);
    return VS.fit(key,settings[key],aspectNow(),info.near);
  }
  // Work in the same 1080 x 1920 coordinates for both canvases, even
  // when a host has resized the deck, changed DPI, or zoomed the window.
  function point(cv,e){
    const b=cv.getBoundingClientRect();
    const kx=b.width/Math.max(1,cv.offsetWidth||b.width),ky=b.height/Math.max(1,cv.offsetHeight||b.height);
    const w=(cv.clientWidth||b.width)*kx,h=(cv.clientHeight||b.height)*ky;
    return [(e.clientX-b.left-(cv.clientLeft||0)*kx)/w*VS.FRAME.w,
      (e.clientY-b.top-(cv.clientTop||0)*ky)/h*VS.FRAME.h];
  }
  function dragOn(cv,read,choose,apply){
    let drag=null;
    const picked=(e)=>{
      const [x,y]=point(cv,e),state=read(),boxes=VS.layout(state.sign,state.overlay,aspectNow());
      for(const key of choose()){
        const r=boxes[key];
        if(configured(key,state)&&x>=r.x-22&&x<=r.x+r.w+22&&y>=r.y-22&&y<=r.y+r.h+22)
          return {key,r,dx:x-r.x,dy:y-r.y,id:e.pointerId};
      }
      return null;
    };
    cv.addEventListener('pointerdown',e=>{
      if(drag||e.button>0||e.isPrimary===false)return;
      touch();drag=picked(e);if(!drag)return;
      cv.focus?.({preventScroll:true});cv.setPointerCapture?.(e.pointerId);
      cv.classList.add('drag');e.preventDefault();
    });
    cv.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const [x,y]=point(cv,e),{key,r,dx,dy}=drag;
      apply(key,VS.moveTo(r,x-dx,y-dy));
    });
    const end=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      drag=null;cv.classList.remove('drag');
    };
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(ev,end);
    cv.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      const key=choose()[0],s=read();
      if(!delta||!configured(key,s))return;
      e.preventDefault();e.stopPropagation();
      const n=e.shiftKey?10:1,r=placeInfo(key,s).r;
      apply(key,VS.moveTo(r,r.x+delta[0]*n,r.y+delta[1]*n));
    });
  }
  function drawStage(cv,mine,state=S(),editor=false){
    const x=cv.getContext('2d'),W=cv.width,H=cv.height,sx=W/VS.FRAME.w,sy=H/VS.FRAME.h,guide=VS.GUIDES;
    const boxes=VS.layout(state.sign,state.overlay,aspectNow()),p=C.pv;
    x.clearRect(0,0,W,H);x.save();x.scale(sx,sy);
    if(!editor){
      x.fillStyle='#110b0a';x.fillRect(0,0,1080,1920);
      x.fillStyle='#281915';x.beginPath();x.ellipse(540,897,220,283,0,0,6.2832);x.fill();
      x.fillStyle='#5e2828';x.globalAlpha=.34;
      x.fillRect(0,0,1080,244);x.fillRect(940,420,140,1360);x.fillRect(0,1000,640,144);x.fillRect(0,1180,860,620);x.fillRect(0,1805,1080,115);
      x.globalAlpha=1;x.textAlign='center';x.textBaseline='middle';x.font='600 46px "Segoe UI",sans-serif';
      x.fillStyle='#caa895';x.fillText('LIVE',540,125);x.fillText('GIFTS',312,1070);x.fillText('CHAT',396,1430);
      x.setLineDash([18,16]);x.strokeStyle='#e5b577';x.lineWidth=4;
      x.strokeRect(guide.x0,guide.y0,guide.x1-guide.x0,guide.y1-guide.y0);x.setLineDash([]);
    }
    for(const key of (mine?[otherKey(mine),mine]:['sign','overlay'])){
      if(!configured(key,state)||(!mine&&!enabled(key,state)))continue;
      if(!mine&&['hidden','aside','off','error'].includes(ack()?.[key]?.state))continue;
      const r=boxes[key],selected=key===mine;
      const other=otherKey(key),risk=VS.risks(r,enabled(other,state)?boxes[other]:null).length;
      const col=selected?(risk?'#ff514b':'#ffd484'):'#c5ada1';
      x.globalAlpha=selected||enabled(key,state)?1:.33;
      if(key==='sign'&&p?.ready&&p.drawn&&!C.localError){
        try{x.drawImage($('signKey'),r.x,r.y,r.w,r.h);}catch{/* the boundary stays editable */}
      }else{
        x.fillStyle=selected?'#340e13ee':'#291817d8';x.fillRect(r.x,r.y,r.w,r.h);
        x.fillStyle='#fff2dc';x.font='700 '+Math.min(editor?37:51,Math.max(10,Math.round(r.h*.54)))+'px Bahnschrift, sans-serif';
        x.textAlign='center';x.textBaseline='middle';
        x.fillText(key==='sign'?'SIGN':'LIVE OVERLAY',r.x+r.w/2,r.y+r.h/2,Math.max(1,r.w-14));
      }
      x.strokeStyle=col;x.lineWidth=selected?6:3;
      x.strokeRect(r.x,r.y,r.w,r.h);
      if(selected){
        x.fillStyle=col;
        for(const dx of [0,r.w])for(const dy of [0,r.h])x.fillRect(r.x+dx-9,r.y+dy-9,18,18);
      }
      x.globalAlpha=1;
    }
    x.restore();
  }
  // perf2 (Dec 19 "laggy"): the stage drawings cost ~4% of the desk's main thread behind the 3.1 desk, where nobody sees
  // them. Drawn only while the card is on screen and not under the desk (the desk's own drawer is the exception).
  function cardSeen() {
    const card = $('signCard'), desk = doc.getElementById('rdLive');
    if (!card || (desk && !desk.hidden && !desk.contains(card) && !doc.getElementById('dk')?.classList.contains('dk-set'))) return false;
    return card.offsetParent !== null;      // cheap: no forced style pass (checkVisibility cost more than the drawing)
  }
  function frame() {
    C.raf = 0;
    if (!C.ctx) return;
    // perf2: also only while the card itself is on screen (it kept drawing at 60 fps behind the 3.1 desk).
    const s = S().sign, at = fresh() - C.activeAt < AT_CARD_MS && doc.visibilityState === 'visible' && cardSeen();
    const p = C.pv;
    if (!at) { if (p) p.src.pause(); $('signPvNote').textContent = s.file ? 'The preview rests. Move the mouse over this card to wake it.' : ''; return; }
    if (s.file && !p) openPreview();
    if (p && p.ready && C.keyer && !C.localError && !C.keyer.fits(p.src.w, p.src.h)) { C.localError = VS.pixelProblem(p.src.w, p.src.h, C.keyer.maxTex) || 'This sign is too big for the graphics card of this PC.'; render(); }
    if (p && p.ready && C.keyer && !C.find && !C.localError) {
      p.src.play();
      const crop = s.trim ? s.crop : null, cv = $('signKey'), a = aspectNow(), w = 480, h = Math.max(2, Math.round(clamp(w / a, 40, 640)));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; p.drawn = false; p.src.again(); }
      const key = [s.key, s.strength, s.soft, s.spill, crop ? crop.join(',') : ''].join('|');
      if (key !== p.key) { p.key = key; p.drawn = false; }
      const f = p.src.take();
      if (f || !p.drawn) { if (C.keyer.draw(f, p.src.w, p.src.h, { key: s.key, strength: s.strength, soft: s.soft, spill: s.spill, crop })) p.drawn = true; }
      $('signPvNote').textContent = '';
    }
    drawStage($('signStage'), 'sign');
    if (!$('overlayCard').hidden) drawStage($('overlayStage'), 'overlay');
    C.raf = root.requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ "trim the empty green": find the sign in its file
  const findSoon = (ms) => { clearTimeout(C.findTimer); C.findTimer = setTimeout(findSign, ms === undefined ? 500 : ms); };
  /** the box round everything the key leaves, over the whole loop -> settings.sign.crop (null = the whole file) */
  async function findSign() {
    const s = S().sign;
    if (!SL || !s.file || !s.trim || C.find) return;
    openPreview();
    const p = C.pv; if (!p) return;
    for (let i = 0; i < 60 && !p.ready && C.pv === p && !C.localError; i++) await new Promise((r) => setTimeout(r, 100));
    if (C.pv !== p || !p.ready) return;
    C.find++;
    let box = null, k = null;
    try {
      const W = 160, H = Math.max(8, Math.round(clamp(160 * p.src.h / Math.max(1, p.src.w), 8, 400)));
      const cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
      k = SL.createKeyer(cv); const o = { key: s.key, strength: s.strength, soft: s.soft, spill: s.spill, crop: null }, v = p.src.video ? p.src.el : null;
      const scan = (src) => {
        if (!k.draw(src, p.src.w, p.src.h, o)) return;
        const d = k.read();
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[((H - 1 - y) * W + x) * 4 + 3] > 40) { if (!box) box = [x, y, x, y]; else { if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; } }
      };
      if (v && Number.isFinite(v.duration) && v.duration > 0.2) {
        const was = v.currentTime; v.pause();
        for (let i = 0; i < 8 && C.pv === p; i++) {
          await new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); setTimeout(done, 1500); v.currentTime = v.duration * (i + 0.5) / 8; });
          scan(v);
        }
        try { v.currentTime = was; } catch (e) { /* from the start then */ }
      } else { const el = p.src.video ? v : (p.src.again(), p.src.take()); if (el) scan(el); }
      if (C.pv === p && S().sign.file === p.file) {
        let crop = null;
        if (box) { const m = 0.015; crop = VS.cleanCrop([box[0] / W - m, box[1] / H - m, (box[2] + 1) / W + m, (box[3] + 1) / H + m]); if (crop && (crop[2] - crop[0]) * (crop[3] - crop[1]) > 0.9) crop = null; }
        C.empty = !box;
        const before = JSON.stringify(s.crop);
        s.crop = crop;
        if (JSON.stringify(crop) !== before) push(); else render();
      }
    } catch (e) { /* the whole file then */ } finally { if (k) k.lose(); }
    C.find--;
    if (p.src.video) p.src.play();
    p.src.again(); p.drawn = false; touch();
  }

  // ------------------------------------------------------------------ render
  const pct = (v) => Math.round(v * 100) + ' %';
  function signLine() {
    const s = S().sign, lv = live(), k = ack();
    if (C.localError) return ['bad', C.localError];
    if(owner&&!loaded)return ['wait','Checking this host\'s sign...'];
    if(!s.file&&legacy.length)return ['wait','Choose an earlier sign below or add a new one.'];
    if (!s.file) return ['wait', T.none];
    if (C.empty && s.trim) return ['bad', T.empty];
    if (!s.on) return ['wait', 'Switched off. Switch "Show sign" on to put it in the picture.'];
    if (!lv.on) return ['wait', T.off];
    if (!k || !k.sign || k.sign.state === 'off') return ['wait', T.wait];
    const g = k.sign;
    if (g.state === 'error') return ['bad', g.error || 'The sign could not be shown in OBS.'];
    if (g.state === 'loading') return ['wait', 'Loading the sign in OBS ...'];
    if (g.state === 'hidden') return ['wait', 'Hidden by you. It stays hidden until you press SHOW SIGN.'];
    if (g.state === 'aside') return ['busy', 'Stepped aside for ' + (VS.WHY[g.why] || 'the show') + '. It comes back by itself.'];
    if (g.state === 'returning') return ['busy', 'Coming back ...'];
    if(g.faceRisk===true)return ['busy','The sign may cover your eyes or mouth. Move it or make it smaller.'];
    return ['ready', 'On screen.'];
  }
  function overlayLine() {
    const h = S().overlay, lv = live(), k = ack();
    if (!h.url) return ['wait', T.url];
    if (!h.on) return ['wait', 'Switched off. Switch "Live overlay" on to put it in the picture.'];
    if (!lv.on) return ['wait', T.off];
    if (!k || !k.overlay || k.overlay.state === 'off') return ['wait', T.wait];
    const g = k.overlay;
    if (g.state === 'loading') return ['wait', 'Loading your page in OBS ...'];
    if (g.state === 'hidden') return ['wait', 'Hidden by you. It stays hidden until you press SHOW LIVE OVERLAY.'];
    if (g.state === 'aside') return ['busy', 'Hidden during ' + (VS.WHY[g.why] || 'the show') + '. It comes back by itself.'];
    if (g.state === 'returning') return ['busy', 'Coming back ...'];
    if(g.faceRisk===true)return ['busy','The overlay may cover your face. Drag it clear of your eyes and mouth.'];
    return ['ready', 'On screen.'];
  }
  let tilesKey = '';
  function render() {
    if(!C.ctx)return;
    syncOwner();
    if(!$('signCard'))return;
    const st = S(), s = st.sign, h = st.overlay, lv = live(), mask = !!st.mask;
    $('signCard').hidden = false; $('overlayCard').hidden = !mask;
    // ---- the sign
    $('signOn').disabled=!!owner&&!loaded;
    $('signOn').classList.toggle('sel', s.on);
    const canShow = s.on && !!s.file, shown = lv.signShow !== false;
    $('signShow').disabled = !canShow;
    $('signShowText').textContent = shown ? 'HIDE SIGN' : 'SHOW SIGN';
    const taken = C.ctx.puppetKey ? C.ctx.puppetKey(VS.KEYS.sign.code) : '';
    $('signShowKey').textContent = mask ? VS.keyLine(VS.KEYS.sign, taken) : 'S while this window is in front';
    const [sc, stx] = signLine(); $('signLine').dataset.state = sc; $('signLineText').textContent = stx;
    const tk = JSON.stringify([C.list.map((x) => x.name), s.file, C.arm && fresh() < C.armAt ? C.arm : '', C.busy, C.can,legacy,inScope()]);
    if (tk !== tilesKey) {
      tilesKey = tk;
      const box = $('signTiles'); box.textContent = '';
      for (const it of C.list) {
        const row = doc.createElement('div'); row.className = 'signtile' + (it.name === s.file ? ' sel' : '');
        const b = doc.createElement('button'); b.className = 'plain'; b.type = 'button'; b.textContent = it.name; b.title = it.name + '  (' + (it.size / 1048576).toFixed(1) + ' MB)';
        b.addEventListener('click', () => { pick(it.name, false); b.blur(); });
        const d = doc.createElement('button'); d.className = 'plain del'; d.type = 'button'; const armed = C.arm === it.name && fresh() < C.armAt;
        d.textContent = armed ? 'Sure?' : 'Delete'; d.setAttribute('aria-label', 'Delete ' + it.name);
        d.addEventListener('click', () => { remove(it.name); d.blur(); });
        row.appendChild(b); row.appendChild(d); box.appendChild(row);
      }
      if(inScope()&&loaded)for(const name of legacy){
        if(C.list.some(x=>x.name===name))continue;
        const b=doc.createElement('button');b.className='plain';b.type='button';
        b.textContent='Use '+name+' for this host';b.disabled=C.busy||C.list.length>=VS.SIGN_KEEP;
        b.title='Use this earlier sign for this host on this PC. The original stays in place.';
        b.addEventListener('click',e=>useLegacy(name,e));box.appendChild(b);
      }
      $('signCount').textContent = C.list.length + ' of ' + VS.SIGN_KEEP + ' kept on this PC';
      $('signUpload').disabled = C.busy || C.list.length >= VS.SIGN_KEEP || !C.can || !!owner&&(!loaded||!inScope());
    }
    $('signNote').textContent = fresh() - C.noteAt < 9000 ? C.note : '';
    $('signLook').hidden = !s.file;
    if (doc.activeElement !== $('signKeyCol')) $('signKeyCol').value = s.key;
    const set = (id, v, txt) => { const el = $(id); if (doc.activeElement !== el) el.value = String(v); const o = $(id + 'Val'); if (o) o.textContent = txt; };
    set('signStrength', s.strength, pct(s.strength)); set('signSoft', s.soft, pct(s.soft * 2)); set('signSpill', s.spill, pct(s.spill));
    const ss=placeReadout('sign');
    set('signSize',s.size,pct(s.size));
    for(const [key,info] of (mask ? [['sign',ss],['overlay',placeReadout('overlay')]] : [['sign',ss]])){
      set(key+'X',info.move.x,info.r.x+' px');
      set(key+'Y',info.move.y,info.r.y+' px');
    }
    if($('overlayWhole'))$('overlayWhole').checked=!!h.whole;
    $('signTrim').classList.toggle('sel', s.trim);
    $('signTrimHint').textContent = !s.trim ? 'Off: the whole file is shown, empty green and all (taken out by the key).' : s.crop ? 'On: only the part of the file that holds your sign is shown, so it can be big.' : 'On: your sign fills the file already, nothing to trim.';
    // ---- the live overlay
    if (!mask) {
      if (!C.raf && cardSeen()) drawStage($('signStage'), 'sign');
      return;
    }
    $('overlayOn').classList.toggle('sel', h.on);
    // V9 OVERLAY FIX: the box is given the saved address only when that address changes, never at every drawing (a click
    // anywhere draws the window again: it wiped what he had pasted before Use could read it)
    if (h.url !== C.urlShown) { C.urlShown = h.url; if (doc.activeElement !== $('overlayUrl')) $('overlayUrl').value = h.url; }
    const hShown = lv.overlayShow !== false;
    $('overlayShow').disabled = !(h.on && h.url);
    $('overlayShowText').textContent = hShown ? 'HIDE LIVE OVERLAY' : 'SHOW LIVE OVERLAY';
    const taken2 = C.ctx.puppetKey ? C.ctx.puppetKey(VS.KEYS.overlay.code) : '';
    $('overlayShowKey').textContent = VS.keyLine(VS.KEYS.overlay, taken2);
    const [hc, htx] = overlayLine(); $('overlayLine').dataset.state = hc; $('overlayLineText').textContent = htx;
    $('overlayNote').textContent = C.overlayNote;
    set('overlayW', h.w, pct(h.w)); set('overlayH', h.h, h.h + ' px'); set('overlayZoom', h.zoom, pct(h.zoom));
    if (!C.raf && cardSeen()) { drawStage($('signStage'), 'sign'); drawStage($('overlayStage'), 'overlay'); }
  }

  // ------------------------------------------------------------------ wiring
  function mount(ctx) {
    C.ctx = ctx;
    if (!$('signCard') || !$('overlayCard')) return;
    $('signHint').textContent = T.signOn; $('overlayHint').textContent = T.overlayOn; $('overlayPlaceHint').textContent = T.overlayNote;
    const setS = (patch, refind) => { ctx.claim(); Object.assign(S().sign, patch); S().sign = VS.cleanSignSettings(S().sign); push(); touch(); if (refind) findSoon(); };
    const setH = (patch) => { ctx.claim(); Object.assign(S().overlay, patch); S().overlay = VS.cleanOverlaySettings(S().overlay); push(); touch(); };
    $('signOn').addEventListener('click', () => { const on = !S().sign.on; if (on) live().signShow = true; setS({ on }); $('signOn').blur(); });
    $('signShow').addEventListener('click', () => { toggle('sign'); $('signShow').blur(); });
    $('signUpload').addEventListener('click', () => { $('signFile').click(); $('signUpload').blur(); });
    let pickerEpoch=-1;
    $('signFile').addEventListener('click',()=>{pickerEpoch=epoch;});
    $('signFile').addEventListener('change', () => {
      const f=$('signFile').files?.[0],same=pickerEpoch===epoch;
      $('signFile').value='';pickerEpoch=-1;
      if(owner&&(!same||!inScope()||!loaded))return;
      if(C.ctx?.st?.srv?.hostSign&&!owner)return;
      upload(f);
    });
    $('signKeyCol').addEventListener('input', (e) => setS({ key: e.target.value }, true));
    $('signKeyGreen').addEventListener('click', () => { setS({ key: VS.SIGN_DEFAULTS.key }, true); $('signKeyGreen').blur(); });
    $('signStrength').addEventListener('input', (e) => setS({ strength: Number(e.target.value) }, true));
    $('signSoft').addEventListener('input', (e) => setS({ soft: Number(e.target.value) }, true));
    $('signSpill').addEventListener('input', (e) => setS({ spill: Number(e.target.value) }));
    $('signSize').addEventListener('input', (e) => setS({ size: Number(e.target.value) }));
    $('signTrim').addEventListener('click', () => { const trim = !S().sign.trim; setS({ trim, crop: null }); if (trim) findSoon(50); $('signTrim').blur(); });
    $('signReset').addEventListener('click', () => { const D = VS.SIGN_DEFAULTS; setS({ key: D.key, strength: D.strength, soft: D.soft, spill: D.spill, ...VS.fit('sign',D,aspectNow(),placeInfo('sign').near), size: D.size, trim: true }, true); $('signReset').blur(); });
    // Move a single layer without moving its neighbour. Legacy values first
    // resolve to their visible position, so the untouched axis never jumps.
    function moveLayer(key,patch){
      const update=key==='sign'?setS:setH;
      const next=S()[key].frame?patch:{...placeInfo(key).move,...patch};
      update(next);
    }
    for(const key of ['sign','overlay']){
      const read=()=>S(),cv=$(key+'Stage');
      dragOn(cv,read,()=>[key],moveLayer);
      const slider=(axis,p)=>$(key+axis).addEventListener('input',e=>moveLayer(key,{[p]:Number(e.target.value)}));
      slider('X','x');slider('Y','y');
      $(key+'Fit')?.addEventListener('click',()=>moveLayer(key,fitLayer(key)));
      $(key+'Arrange')?.addEventListener('click',()=>root.RVMonitor?.open(key));
    }
    $('overlayWhole')?.addEventListener('change',e=>{
      const whole=e.target.checked,old=placeInfo('overlay').r;
      const r=VS.overlayVisible({...S().overlay,whole});
      setH({whole,...VS.moveTo(r,old.x+(old.w-r.w)/2,old.y+old.h-r.h)});
    });
    for (const id of ['signCard', 'overlayCard']) { $(id).addEventListener('pointermove', touch); $(id).addEventListener('pointerdown', touch); }
    // ---- the live overlay
    const useUrl = () => {
      const raw = $('overlayUrl').value.trim();
      if (!raw) { C.overlayNote = ''; setH({ url: '', on: false }); return; }
      const u = VS.overlayUrl(raw, root.location.host);
      if (!u) { C.overlayNote = T.urlBad; render(); return; }
      C.overlayNote = 'Address saved.'; live().overlayShow = true; setH({ url: u, on: true,...(!S().overlay.url&&!S().overlay.frame?fitLayer('overlay'):{}) }); $('overlayUrl').value = u;
    };
    $('overlayUse').addEventListener('click', () => { useUrl(); $('overlayUse').blur(); });
    $('overlayUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useUrl(); $('overlayUrl').blur(); } });
    $('overlayOn').addEventListener('click', () => { const on = !S().overlay.on; if (on && !S().overlay.url) { C.overlayNote = T.url; render(); $('overlayUrl').focus(); return; } if (on) live().overlayShow = true; setH({ on }); $('overlayOn').blur(); });
    $('overlayShow').addEventListener('click', () => { toggle('overlay'); $('overlayShow').blur(); });
    $('overlayW').addEventListener('input', (e) => setH({ w: Number(e.target.value) }));
    $('overlayH').addEventListener('input', (e) => setH({ h: Number(e.target.value) }));
    $('overlayZoom').addEventListener('input', (e) => setH({ zoom: Number(e.target.value) }));
    $('overlayReset').addEventListener('click', () => { const D = VS.OVERLAY_DEFAULTS; setH({ ...VS.fit('overlay',D,0,placeInfo('overlay').near), w:D.w, h:D.h, zoom:D.zoom, whole:false }); $('overlayReset').blur(); });
    // ---- the keys while this window is in front: S = the sign, H = the live overlay (never while he types, never with Ctrl / Alt,
    // never while a puppet-show key is being changed; a puppet-show key he moved onto S or H wins, and the button says so)
    root.addEventListener('keydown', (e) => {
      const what = e.code === VS.KEYS.sign.code ? 'sign' : e.code === VS.KEYS.overlay.code ? 'overlay' : '';
      if (!what || e.ctrlKey || e.altKey || e.metaKey || e.repeat || (ctx.keyBusy && ctx.keyBusy())) return;
      const tag = e.target && e.target.tagName; if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range')) return;
      if (ctx.puppetKey && ctx.puppetKey(e.code)) return;
      if (toggle(what)) e.preventDefault();
    });
    loadList().then(() => { if (S().sign.file && S().sign.trim && !S().sign.crop) findSoon(1500); });
    setInterval(() => { if (S().mask || S().sign.file || $('signNote').textContent) render(); }, 1000);
    render();
  }
  /** a message from the relay that js/vtuber.js does not know: LIVE Link's two keys */
  function message(m) { if (m && m.t === 'v9-sign-cmd' && (m.what === 'sign' || m.what === 'overlay')) toggle(m.what); }

  const placement={
    available:()=>!!C.ctx&&!!(S().sign.file||(S().mask&&S().overlay.url)),
    current:S,placeInfo,drawStage,configured,enabled,dragOn,fitLayer,touch,
    apply(changes,base){
      if(!C.ctx)return false;
      const entries=Object.entries(changes);
      if(!entries.length)return true;
      // A stale monitor must not replace a sign, URL or unrelated key settings.
      for(const [key] of entries){
        if(!configured(key,S()))return false;
        const a=S()[key],b=base[key];
        if(['x','y','frame','h','w','size','url','file','whole'].some(k=>a[k]!==b[k]))return false;
      }
      C.ctx.claim();
      for(const [key,p] of entries){
        const a={...S()[key],...p};
        S()[key]=key==='sign'?VS.cleanSignSettings(a):VS.cleanOverlaySettings(a);
      }
      push();touch();return true;
    }
  };
  function displayForHost(expected,show){
    if(typeof show!=='boolean'||!loaded||!inScope()||expected!==owner||C.busy||!S().sign?.file)return false;
    C.ctx.claim();S().sign=VS.cleanSignSettings({...S().sign,on:show});
    live().signShow=show;push();touch();
    return true;
  }
  function identity(expected){
    if(!loaded||!inScope()||expected!==owner)return null;
    const s=S().sign,acknowledged=signLine();
    const saved=JSON.stringify(VS.cleanSignSettings(s))===last&&!pending&&!writing;
    return {file:s.file||'',active:!!(s.file&&s.on&&live().signShow!==false),
      saved,enabled:!!s.on,stored:!!s.file||legacy.length>0||C.list.length>0,
      version:epoch,busy:!!C.busy,canAdd:!!C.can&&!C.busy&&C.list.length<VS.SIGN_KEEP,
      warning:C.localError||'',state:acknowledged[0],message:acknowledged[1],
      notice:fresh()-C.noteAt<7500?C.note:''};
  }
  root.VTSignCard = { identity,displayForHost,placement,init, fields, adopt, toggle, mount, message, render, T, debug: C, upload, pick, remove, findSign, loadList, signLine, overlayLine };
})(typeof globalThis !== 'undefined' ? globalThis : self);
