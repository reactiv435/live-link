'use strict';

// Isolated world only. No page globals, selectors, track data, credentials,
// page messages, or audio graph. The web page receives no API.
// The one media address that comes in here is the file of the song on stage. Today's website does not mark its player
// with the song's id, so comparing that file is the only proof that a player holds this song and not another one.
// It is compared and dropped: never kept, sent back, logged or given to the page.
if (process.isMainFrame && window === window.top) {
  const {ipcRenderer,webFrame}=require('electron');
  const permitted=()=>location.origin==='https://reactivvibeai.com' && location.pathname==='/admin';
  let ticket=0, player=null, previous=-Infinity;
  const clear=()=>{ticket=0; player=null; previous=-Infinity;};
  ipcRenderer.on('rv-review-watch',(_event,n)=>{
    clear();
    if (Number.isSafeInteger(n) && n>0 && permitted()) ticket=n;
  });
  window.addEventListener('pagehide',clear,true);
  // One native review player, one request in flight. Never guess between
  // candidates or start a previously unused hidden element. Keep source local.
  let pending=null, lastRequest=0;
  const previouslyPlayed=new WeakMap();
  window.addEventListener('playing',e=>{
    if(permitted() && e.isTrusted && (e.target instanceof HTMLAudioElement || e.target instanceof HTMLVideoElement))
      previouslyPlayed.set(e.target,e.target.currentSrc);
  },true);
  // A short, explicitly identified clip can be stopped. It still cannot be started as a review song.
  const candidates=(stopOnly=false)=>[...document.querySelectorAll('audio,video')].filter(el=>
    !el.loop && Number.isFinite(el.duration) && (stopOnly?el.duration>0:el.duration>=20) && !el.error && el.currentSrc);
  window.addEventListener('pagehide',()=>pending?.finish('changed'),true);
  // The same stored file, whether the website serves it openly or with a signed address. Any other address must be equal.
  const fileKey=s=>{
    const m=/^(https:\/\/[^\/?#]+)\/storage\/v1\/object\/(?:public|sign)\/([^?#]+)/.exec(s||'');
    return m?m[1]+' '+m[2]:/^https:\/\//.test(s||'')?s.split('#')[0]:null;
  };
  // Which player is this song's own. The website's mark decides. On a page without a single mark it is the plain
  // sound player that holds the song's own file: no preview with the browser's controls, no film.
  const ownerOf=(id,file)=>{
    const wanted=file===undefined?null:fileKey(file);
    return x=>id===undefined||x.getAttribute?.('data-rv-submission-id')===id||
      wanted!==null&&!document.querySelector?.('[data-rv-submission-id]')&&x instanceof HTMLAudioElement&&!x.controls&&fileKey(x.currentSrc)===wanted;
  };
  // A Golden Buzzer over a song: the players that can be heard go down for a moment and come back. The host's own level is
  // kept here, the desk still reads it, and the website never hears of the change, so it cannot save the lowered one. Every
  // step looks at the clock, so nothing further has to arrive for the song to come back. A level that somebody else sets
  // in the meantime is the host's: the song comes back to that one.
  const low=new Map();
  let duck=null, ducking=0;
  const volumeOf=el=>{const d=low.get(el);return d&&el.volume===d.set?d.own:el.volume;};
  function step(){
    const now=performance.now(), down=duck!==null&&now<duck.until;
    if(!down)duck=null;
    let busy=down;
    for(const [el,d] of low){
      if(el.volume!==d.set)d.own=el.volume;
      const to=down?duck.level:1, k=Math.min(.1,Math.max(0,now-d.at)/1000)/(to<d.share?.3:1.3);
      d.at=now;d.share=to<d.share?Math.max(to,d.share-k):Math.min(to,d.share+k);
      try{el.volume=d.share===1?d.own:d.own*d.share*d.share;}catch{}
      d.set=el.volume;
      if(d.share!==1||down){busy=true;d.done=0;}
      else if(!(d.done??=0))d.done=now;
      else if(now-d.done>400)low.delete(el);
      if(low.has(el))busy=true;
    }
    if(!busy){clearInterval(ducking);ducking=0;}
  }
  function lift(){
    duck=null;clearInterval(ducking);ducking=0;
    for(const [el,d] of low)try{if(el.volume===d.set)el.volume=d.own;}catch{}
    low.clear();
  }
  function setVolume(el,value){
    const d=low.get(el);
    el.volume=value;
    if(d){d.own=value;el.volume=d.set=value*d.share*d.share;}
  }
  window.addEventListener('volumechange',e=>{
    const d=low.get(e.target);
    if(d&&e.isTrusted&&e.target.volume===d.set)e.stopImmediatePropagation();
  },true);
  window.addEventListener('pagehide',lift,true);
  ipcRenderer.on('rv-review-duck',(_event,level,ms,...extra)=>{
    if(!permitted()||extra.length||!Number.isFinite(level)||level<.1||level>1||!Number.isFinite(ms)||ms<0||ms>15000)return;
    const now=performance.now();
    if(level===1)duck=null;
    else{
      // Together they never add up, and a gentle one does not lift a strong one.
      if(duck&&now<duck.until&&duck.level<Math.sqrt(level))return;
      duck={level:Math.sqrt(level),until:now+ms};
      for(const el of candidates())if(!el.paused&&!el.ended&&!el.muted&&el.volume>0&&!low.has(el))low.set(el,{own:el.volume,set:el.volume,share:1,at:now});
    }
    if(low.size&&!ducking)ducking=setInterval(step,20);
  });
  // What this song's own player is doing: three yes or no facts and three numbers. Null when there is no such player.
  const factsOf=owns=>{
    const own=[...document.querySelectorAll('audio,video')].filter(owns), x=own.length===1?own[0]:null;
    return x && x.currentSrc && !x.error && Number.isFinite(x.duration) && x.duration>0 && Number.isFinite(x.currentTime)?
      {paused:x.paused,ended:x.ended,moving:x.readyState>2&&!x.seeking,at:x.currentTime,of:x.duration,volume:x.muted?0:volumeOf(x)}:null;
  };
  // The desk asks with each reading. That starts, changes and keeps nothing. An app that asks also gets the facts with each receipt.
  let asked=false;
  ipcRenderer.on('rv-review-look',(_event,n,id,file,...extra)=>{
    if(!permitted() || !Number.isSafeInteger(n) || extra.length || typeof id!=='string' || file!==undefined&&typeof file!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return;
    asked=true;
    ipcRenderer.send('rv-review-seen',n,factsOf(ownerOf(id,file)));
  });
  ipcRenderer.on('rv-review-transport',(_event,command,id,expectedId,value,file,...extra)=>{
    if(!permitted() || !Number.isSafeInteger(id) || id<=lastRequest || !['toggle','play','pause','back10','fwd10','seek','volume'].includes(command))return;
    const adjust=command==='volume', seek=command==='seek', scalar=adjust||seek;
    if(extra.length || file!==undefined&&(typeof file!=='string'||typeof expectedId!=='string') || (scalar ? typeof expectedId!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedId) ||
        !Number.isFinite(value) || value<0 || value>1 : value!==undefined))return;
    const stopOnly=command==='pause', playOnly=command==='play';
    if((stopOnly||playOnly) && (typeof expectedId!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedId)))return;
    lastRequest=id;
    // The patched admin player identifies the exact selected submission.
    // Unmarked sound pads and previews cannot be started by ID.
    const matches=ownerOf(expectedId,file);
    const reply=result=>ipcRenderer.send('rv-review-result',id,result,...(asked&&expectedId!==undefined?[factsOf(matches)]:[]));
    if(pending)return reply('busy');
    const eligible=()=>candidates(stopOnly).filter(matches);
    const marked=()=>[...document.querySelectorAll('audio,video')].filter(matches);
    // A replay of the same submission may mount a second player before its
    // metadata arrives. Do not start or seek the old element in that gap.
    const named=expectedId!==undefined;
    if(named && marked().length>1)return reply('ambiguous');
    const all=eligible();
    // An unmarked active player, a pending reload or a replacement card is
    // not proof of silence. No fallback to a title or the first media tag.
    if(stopOnly && !all.length){
      if(marked().length)return reply('busy');
      if([...document.querySelectorAll('audio,video')].some(x=>!x.paused&&!x.ended))return reply('ambiguous');
    }
    if(all.length!==1)return reply(all.length?'ambiguous':'missing');
    const el=all[0], src=el.currentSrc, start=el.currentTime;
    if((scalar||stopOnly||playOnly) && (!el.isConnected || el.readyState<1 || !(el instanceof HTMLAudioElement || el instanceof HTMLVideoElement)))return reply(stopOnly?'busy':'missing');
    if(el.seeking || !Number.isFinite(start))return reply('busy');
    if((el.ended && !stopOnly) || expectedId===undefined && el.paused && previouslyPlayed.get(el)!==src &&
        !(el.controls && el.getClientRects().length))return reply('select');
    const otherSound=()=>[...document.querySelectorAll('audio,video')].some(x=>
      x!==el && !x.paused && !x.ended && !x.muted && x.volume>0);
    const play=playOnly || (command==='toggle' && el.paused), pause=stopOnly || (command==='toggle' && !el.paused);
    // Another sound on the page never keeps this song running: a song that can be heard can always be stopped.
    const stopping=pause && named && !el.paused && !el.muted && el.volume>0;
    if(otherSound() && !stopping)return reply('ambiguous');
    // An already active website player may precede the desk clock. Observe
    // real progress on that element without starting it or owning a rollback.
    const starting=play && el.paused;
    // Don't generate a synthetic ended event at the rightmost edge. A seek never starts a paused track.
    const target=seek?Math.min(el.duration-.25,el.duration*value):Math.max(0,Math.min(el.duration,start+(command==='back10'?-10:10)));
    if(seek){
      const ranges=el.seekable;
      let available=false;
      for(let i=0;i<ranges?.length;i++)if(target>=ranges.start(i)&&target<=ranges.end(i)){available=true;break;}
      if(!available)return reply('blocked');
    }
    if(!scalar&&!play&&!pause&&Math.abs(target-start)<.05)return reply('limit');
    let poll,expiry,accepted=play&&!starting;
    const same=()=>permitted()&&el.isConnected&&matches(el)&&el.currentSrc===src;
    function finish(result){
      if(pending?.id!==id)return;
      clearInterval(poll);clearTimeout(expiry);pending=null;
      reply(result);
    }
    function check(){
      if(pending?.id!==id)return;
      if(!same()||el.error||(el.ended&&!stopOnly))return finish('changed');
      if(eligible().length!==1||otherSound()&&!stopping||(named&&marked().length!==1)){
        // Only roll back our own new Play. A replaced source belongs to the next song.
        if(starting && !el.paused)try{el.pause();}catch{}
        return finish('changed');
      }
      // Read back on a later tick so the site's player can reject or override the write.
      if(adjust)return finish(volumeOf(el)===value?'volume':'blocked');
      if(el.seeking)return;
      if(stopOnly && el.readyState<1)return finish('changed');
      if(pause && el.paused)return finish(otherSound()?'others':'paused');
      if(play && accepted && !el.paused && el.readyState>=2 && el.currentTime>start+.025)return finish('playing');
      if(seek)return finish(Math.abs(el.currentTime-target)<.25?'seeked':'blocked');
      if(!play&&!pause&&Math.abs(el.currentTime-target)<.75)return finish('seeked');
    }
    // Chromium refuses play() until someone clicks inside this page. A console that
    // LIVE Link reloaded itself has no click yet. The host's Play on the desk counts
    // as one, only here, only for a named song, after that song and player were checked. The autoplay
    // rule stays on and no page code runs: the script is a bare 0 in its own world.
    const allowStart=()=>{
      if(!named || window.navigator?.userActivation?.hasBeenActive!==false)return;
      try{webFrame?.executeJavaScriptInIsolatedWorld(1731,[{code:'0'}],true)?.catch?.(()=>{});}catch{}
    };
    pending={id,finish};
    poll=setInterval(check,80);
    expiry=setTimeout(()=>{
      if(pending?.id!==id)return;
      // Acceptance alone can leave a stalled player armed to start later.
      // Cancel only our own start on the original item and source.
      if(starting&&same()&&!el.paused)try{el.pause();}catch{}
      finish('timeout');
    },4000);
    try{
      if(play){
        if(starting){allowStart();Promise.resolve(el.play()).then(()=>{accepted=true;check();},()=>finish('blocked'));}
      }
      else if(pause){if(!el.paused)el.pause();}
      else if(adjust)setVolume(el,value);
      else {
        el.currentTime=target;
        if(seek && !el.seeking && Math.abs(el.currentTime-target)>.05)finish('blocked');
      }
    }catch{finish('blocked');}
  });
  // 19 Dec playtest: Bring live -> the host's own Play key for that title on the console is outlined and scrolled into
  // view. Read-only on the page: it finds visible text equal to the title, then the nearest button whose label starts
  // with "Play" in the same row, and paints a ring on it for 9 s. It never clicks, types or reads anything back.
  // 19 Dec review M2: never ring ANOTHER song's key. A title element counts only inside the FIRST ancestor that holds
  // exactly one visible Play button (its row); an ancestor with several Play buttons is a list or header, not a row, and
  // that title element is dropped. Exactly one distinct key across the page = ring it. None, or more than one (duplicate
  // titles, a title in a strip plus a row) = ring NOTHING: the desk's note tells the host to find it in the console.
  // An optional artist string (when the app sends one) must also appear, exactly, in that row.
  // L6: same normalising as the pane (NFKC, zero-width and control characters to spaces).
  const norm=s=>String(s||'').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g,' ')
    .replace(/\s+/g,' ').trim().toLowerCase();
  const isPlay=b=>/^play\b/i.test((b.getAttribute('aria-label')||b.textContent||'').trim()) || /^play this next$/i.test(b.title||'');
  const shown=el=>!!el.getClientRects().length;
  // The owner dashboard consumes its tab query and may drop the fragment
  // before permission resolves. Scroll only the site's own visible section.
  const cratePage=()=>location.origin==='https://reactivvibeai.com' && /^\/admin\/?$/.test(location.pathname);
  let crateTimer=0;
  const stopCrate=()=>{clearTimeout(crateTimer);crateTimer=0;};
  ipcRenderer.on('rv-review-crate',(_event,on,...extra)=>{
    stopCrate();
    if(on!==true || extra.length || !cratePage())return;
    let left=40,waited=false;
    const reveal=()=>{
      crateTimer=0;
      if(!cratePage() || document.hidden || document.fullscreenElement || document.querySelector('dialog[open],[role="dialog"]'))return;
      const params=new URLSearchParams(location.search);
      if(params.has('order') || [...params.getAll('tab'),...params.getAll('subtab')].some(x=>x!=='live'))return;
      if([...document.querySelectorAll('audio,video')].some(x=>!x.paused && !x.ended && !x.loop))return;
      const section=document.getElementById('spotlight-crate');
      if(section?.localName==='section' && section.getAttribute('aria-label')==='Spotlight Crate' && shown(section)){
        // Give the site's own delayed fragment effect first chance.
        if(!waited && location.hash==='#spotlight-crate'){
          waited=true;crateTimer=setTimeout(reveal,650);return;
        }
        const top=section.getBoundingClientRect().top;
        if(top<72 || top>160)section.scrollIntoView({behavior:'instant',block:'start'});
      } else if(--left>0)crateTimer=setTimeout(reveal,250);
      else {
        // A local tab change can leave the old URL behind. Surface the
        // site's own navigation key without activating it or guessing a row.
        const keys=[...document.querySelectorAll('button[type="button"][aria-label="Open Spotlight Crate"]')].filter(shown);
        if(keys.length===1)keys[0].scrollIntoView({behavior:'instant',block:'center'});
      }
    };
    crateTimer=setTimeout(reveal,100);
  });
  window.addEventListener('pagehide',stopCrate,true);
  window.addEventListener('wheel',stopCrate,true);
  window.addEventListener('playing',stopCrate,true);
  window.addEventListener('pointerdown',stopCrate,true);
  function spotFind(title, artist, expectedId) {
    if(expectedId){
      const marked=[...document.querySelectorAll('button[data-rv-queue-id]')];
      if(marked.length){
        const matches=marked.filter(b=>shown(b)&&b.getAttribute('data-rv-queue-id')===expectedId);
        if(matches.length!==1)return {why:matches.length?'many':'none'};
        const b=matches[0];
        return isPlay(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'?{el:b}:{why:'none'};
      }
    }
    const want=norm(title), who=artist ? norm(artist) : '', keys=new Set();
    if (!want) return {why:'none'};
    for (const el of document.querySelectorAll('p,span,strong,b,h2,h3,h4,h5,a,td,div')) {
      if (el.childElementCount>1 || norm(el.textContent)!==want || !shown(el)) continue;
      for (let row=el, up=0; row && up<8; up++, row=row.parentElement) {
        // A single queued track still must not lend its Play key to a
        // now-playing header, neighbouring row or page-level title.
        if(['BODY','HTML','MAIN','UL','OL','TABLE','TBODY','HEADER','NAV'].includes(row.tagName))break;
        const plays=[...row.querySelectorAll('button')].filter(b=>isPlay(b) && shown(b));
        if (!plays.length) {
          if(['LI','TR','ARTICLE'].includes(row.tagName))break;
          continue;
        }
        if (plays.length===1 && !plays[0].disabled && plays[0].getAttribute('aria-disabled')!=='true' && (!who || [...row.querySelectorAll('p,span,strong,b,a,td,div,small')]
          .some(a=>a.childElementCount<=1 && norm(a.textContent)===who))) keys.add(plays[0]);
        break;   // the first ancestor with any Play key decides: one = this row, several = not a row
      }
    }
    return keys.size===1 ? {el:[...keys][0]} : {why:keys.size ? 'many' : 'none'};
  }
  let ring=null, spotTimer=0;
  const unring=()=>{ if (ring) { ring.watch?.disconnect(); ring.el.style.outline=ring.outline; ring.el.style.boxShadow=ring.shadow; clearTimeout(ring.t); ring=null; } };
  ipcRenderer.on('rv-review-spot',(_event,title,artist,expectedId)=>{
    clearTimeout(spotTimer); spotTimer=0;
    if (!permitted() || typeof title!=='string' || !title || title.length>140) return;
    if (artist!==undefined && (typeof artist!=='string' || artist.length>140)) return;
    let tries=0;
    const look=()=>{
      spotTimer=0;
      if (!permitted()) return;
      const hit=spotFind(title, artist, expectedId);
      if (!hit.el) {
        if (ring) unring();
        // the console may not have drawn its queue yet: look again for ~6 s. Two or more matches = stop, never guess.
        if (hit.why==='none' && ++tries<12) spotTimer=setTimeout(look,500);
        return;
      }
      const found=hit.el;
      if (ring?.el===found) { clearTimeout(ring.t); }   // a repeat send: keep the ring, do not scroll the page again
      else {
        unring();
        ring={el:found,outline:found.style.outline,shadow:found.style.boxShadow};
        found.style.outline='3px solid #ff3a5c'; found.style.boxShadow='0 0 0 6px #ff3a5c55,0 0 22px #ff3a5c';
        // Frameworks often reuse the same button when a queue row changes.
        // Remove its old highlight immediately if it no longer matches.
        if(typeof MutationObserver==='function' && document.body){
          ring.watch=new MutationObserver(()=>{
            if(ring?.el===found && (!permitted()||!found.isConnected||spotFind(title,artist,expectedId).el!==found))unring();
          });
          ring.watch.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
            attributeFilter:['data-rv-queue-id','aria-label','aria-disabled','disabled','title','hidden']});
        }
        found.scrollIntoView({block:'center',behavior:'smooth'});
      }
      ring.t=setTimeout(()=>{ if (ring?.el===found) unring(); },9000);
    };
    look();
  });
  window.addEventListener('pagehide',()=>{clearTimeout(spotTimer); spotTimer=0; unring();},true);
  // Bring it live (Dec 26): the host pressed that key on the desk for THIS song. Press the site's own Play key of the one
  // queue row that carries its exact number, once. The site does its own checks and its own write. Never a title match,
  // never while a song is on stage, plays, or a site window waits for the host. One answer word goes back.
  let stageTimer=0;
  ipcRenderer.on('rv-review-stage',(_event,n,id,...extra)=>{
    clearTimeout(stageTimer); stageTimer=0;
    if (!Number.isSafeInteger(n) || n<1 || extra.length || typeof id!=='string' || !/^[0-9a-f-]{36}$/i.test(id)) return;
    let left=12;
    const answer=word=>ipcRenderer.send('rv-review-staged',n,word);
    const go=()=>{
      stageTimer=0;
      if (!permitted()) return answer('changed');
      if (document.querySelector('dialog[open],[role="dialog"],[role="alertdialog"]')) return answer('window');
      if (document.querySelector('audio[data-rv-submission-id],video[data-rv-submission-id]') ||
          [...document.querySelectorAll('audio,video')].some(x=>!x.paused && !x.ended && !x.loop)) return answer('busy');
      const hits=[...document.querySelectorAll('button[data-rv-queue-id]')].filter(b=>b.getAttribute('data-rv-queue-id')===id && shown(b));
      if (hits.length>1) return answer('many');
      const b=hits[0];
      if (!b || !isPlay(b) || b.disabled || b.getAttribute('aria-disabled')==='true') {
        if (--left>0) { stageTimer=setTimeout(go,500); return; }      // the queue may still be drawing: about six seconds
        return answer('absent');
      }
      unring();
      b.click();
      answer('pressed');
    };
    go();
  });
  window.addEventListener('pagehide',()=>{clearTimeout(stageTimer); stageTimer=0;},true);
  function cancel() {
    if (ticket) ipcRenderer.send('rv-review-edge',ticket,'cancel',0,0);
    clear();
  }
  function mediaEvent(e) {
    if (!ticket || !e.isTrusted) return;
    if (!permitted()) {clear(); return;}
    const el=e.target;
    if (!(el instanceof HTMLAudioElement || el instanceof HTMLVideoElement)) return;
    if (player && player!==el) {
      if (e.type==='play' || e.type==='playing' || e.type==='timeupdate' && !el.paused) cancel();
      return;
    }
    if (e.type==='pause' && el.ended) return; // browsers send pause just before ended
    if (e.type==='play' || e.type==='playing') return;
    if (e.type!=='timeupdate' && e.type!=='ended') {
      if (player || e.type==='seeking' || e.type==='seeked') cancel();
      return;
    }
    const at=performance.now(), end=e.type==='ended';
    if (!end && (el.paused || at-previous<620)) return;
    if (!Number.isFinite(el.duration) || !Number.isFinite(el.currentTime) || el.playbackRate!==1 ||
        el.loop || el.seeking || el.error || el.duration<20 || el.duration>600 ||
        end && (!player || !el.ended)) {cancel(); return;}
    player=el;
    previous=at;
    ipcRenderer.send('rv-review-edge',ticket,end?'ended':'clock',
      Math.round(el.currentTime*1000),Math.round(el.duration*1000));
    if (end) clear();
  }
  for (const name of ['play','playing','timeupdate','pause','ended','seeking','seeked','emptied',
      'ratechange','waiting','stalled','abort','error','durationchange']) {
    window.addEventListener(name,mediaEvent,true);
  }
  // 19 Dec WATCH PARTY: one boolean to the app, on change only: a real picture is playing on this site page now.
  // "Real" = a <video> that is playing, has a decoded picture (videoWidth > 0), is audible (not muted, volume > 0), is
  // not a loop and is on screen at a usable size. Site decoration loops and audio-only players never count.
  // No URL, element, time, title or track data leaves this world, and nothing is sent to the page.
  let pictureWas=null;
  // the one qualifying <video> (paused allowed only for the frame feed below: a paused film still shows its picture)
  const pictureEl=(allowPaused)=>{
    if (location.origin!=='https://reactivvibeai.com') return null;
    for (const el of document.querySelectorAll('video')) {
      if ((el.paused && !allowPaused) || el.ended || el.readyState<2 || !(el.videoWidth>0 && el.videoHeight>0) || el.muted ||
          !(el.volume>0) || el.loop || !(el.duration>=5)) continue;
      const r=el.getBoundingClientRect();
      if (document.fullscreenElement===el || document.fullscreenElement?.contains?.(el) || r.width>=160 && r.height>=90) return el;
    }
    return null;
  };
  const pictureNow=()=>!!pictureEl(false);
  const picture=()=>{
    const now=pictureNow();
    if (now===pictureWas) return;
    pictureWas=now;
    ipcRenderer.send('rv-review-video',now);
  };
  for (const name of ['play','playing','pause','ended','emptied','resize','volumechange','loadeddata']) {
    window.addEventListener(name,e=>{if (e.isTrusted && e.target instanceof HTMLVideoElement) picture();},true);
  }
  document.addEventListener('fullscreenchange',picture,true);
  window.addEventListener('pagehide',()=>{pictureWas=false;ipcRenderer.send('rv-review-video',false);},true);
  setInterval(picture,1000);   // a player removed from the page sends no pause

  // 19 Dec WATCH PARTY VIDEO: the PICTURE of that one <video> element (its decoded pixels only: never the page, its
  // controls, text, chat or any other part of the window) as small JPEG frames, only while the app has armed the feed
  // (rv-review-frames: fps 1..30, 0 = stop; the app arms it while a watch video plays and a stage picture exists).
  // One message shape: ('rv-review-frame', seq, w, h, jpeg|null, timeMs, paused). No URL, title or element leaves.
  // Source: the element itself (the site's Mux/hls.js player feeds it through MediaSource, which is same-origin, so its
  // pixels are readable). A plain cross-origin file (<video src=https://...> without CORS) cannot be read; then a muted,
  // unattached twin of that file is opened with CORS and kept on the site player's clock (seek when it drifts > 0.3 s,
  // pause/play/rate follow). The twin's address stays in this world's memory only. Neither readable = w=h=0, jpeg=null:
  // the stage shows its NOW WATCHING card instead.
  const MAXW=960, MAXH=540, DRIFT=0.3;
  let feedFps=0, feedTimer=0, feedSeq=0, feedBusy=false, feedEl=null, sentNone=false;
  const tainted=new WeakSet(), twins=new WeakMap();
  function twinFor(el) {
    let tw=twins.get(el);
    const src=el.currentSrc;
    if (tw && tw.src===src) return tw.failed ? null : tw;
    if (tw) dropTwin(el);
    if (typeof src!=='string' || !src.startsWith('https://')) { twins.set(el,{src,failed:true}); return null; }
    const v=document.createElement('video');   // never attached to the page
    tw={src,v,failed:false};
    v.crossOrigin='anonymous'; v.muted=true; v.defaultMuted=true; v.playsInline=true; v.preload='auto';
    v.addEventListener('error',()=>{tw.failed=true;},{once:true});
    v.src=src;
    twins.set(el,tw);
    return tw;
  }
  function dropTwin(el) {
    const tw=el && twins.get(el);
    if (tw?.v) { try { tw.v.pause(); tw.v.removeAttribute('src'); tw.v.load(); } catch {} }
    if (el) twins.delete(el);
  }
  function follow(tw, el) {   // the twin keeps the site player's clock
    const v=tw.v;
    try {
      if (v.playbackRate!==el.playbackRate) v.playbackRate=el.playbackRate;
      if (v.readyState>=1 && Math.abs(v.currentTime-el.currentTime)>DRIFT) v.currentTime=el.currentTime;
      if (el.paused && !v.paused) v.pause();
      else if (!el.paused && v.paused) v.play().catch(()=>{});
    } catch {}
  }
  function fit(w,h) { const k=Math.min(1,MAXW/w,MAXH/h); return [Math.max(2,Math.round(w*k/2)*2), Math.max(2,Math.round(h*k/2)*2)]; }
  async function grab(src, w, h) {
    const [cw,ch]=fit(w,h), c=new OffscreenCanvas(cw,ch), g=c.getContext('2d',{alpha:false});
    g.drawImage(src,0,0,cw,ch);
    const blob=await c.convertToBlob({type:'image/jpeg',quality:0.72});   // throws SecurityError on an unreadable picture
    return {cw,ch,bytes:new Uint8Array(await blob.arrayBuffer())};
  }
  function sendNone() { if (sentNone) return; sentNone=true; ipcRenderer.send('rv-review-frame',++feedSeq,0,0,null,0,false); }
  async function feedTick() {
    feedTimer=0;
    if (!feedFps) return;
    const el=pictureEl(true);
    const paused=!!el?.paused;
    if (feedBusy) { feedTimer=setTimeout(feedTick,8); return; }   // the last frame is still encoding: try again shortly
    feedTimer=setTimeout(feedTick, paused ? 500 : Math.round(1000/feedFps));   // a paused picture is resent twice a second
    if (feedEl && feedEl!==el) { dropTwin(feedEl); feedEl=null; }
    if (!el) return;
    feedEl=el;
    feedBusy=true;
    try {
      let shot=null;
      if (!tainted.has(el)) {
        try { shot=await grab(el, el.videoWidth, el.videoHeight); }
        catch (e) { if (e?.name==='SecurityError') tainted.add(el); }
      }
      if (!shot && tainted.has(el)) {
        const tw=twinFor(el);
        if (tw) {
          follow(tw, el);
          if (tw.v.readyState>=2 && tw.v.videoWidth>0) {
            try { shot=await grab(tw.v, tw.v.videoWidth, tw.v.videoHeight); }
            catch (e) { if (e?.name==='SecurityError') tw.failed=true; }
          }
        }
        if (!shot && (!tw || tw.failed)) sendNone();
      }
      if (shot && feedFps && pictureEl(true)===el) {
        sentNone=false;
        ipcRenderer.send('rv-review-frame',++feedSeq,shot.cw,shot.ch,shot.bytes,
          Math.max(0,Math.round(el.currentTime*1000)), el.paused);
      }
    } catch { /* one lost frame */ }
    finally { feedBusy=false; }
  }
  ipcRenderer.on('rv-review-frames',(_event,fps)=>{
    const next=Number.isInteger(fps) && fps>=1 && fps<=30 && location.origin==='https://reactivvibeai.com' ? fps : 0;
    feedFps=next;
    if (!next) { if (feedTimer) clearTimeout(feedTimer); feedTimer=0; dropTwin(feedEl); feedEl=null; sentNone=false; return; }
    if (!feedTimer) feedTimer=setTimeout(feedTick,0);
  });
  window.addEventListener('pagehide',()=>{feedFps=0; if (feedTimer) clearTimeout(feedTimer); feedTimer=0; dropTwin(feedEl); feedEl=null;},true);
}
