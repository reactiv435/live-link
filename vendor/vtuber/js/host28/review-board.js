// SHOW 3.1 REVIEW BOARD (review lane, 18 Dec). The Review tab's grading desk, rebuilt to GPT's approved concept
// (Codex outputs\Studio-31\Desk.html + desk.css / surface.css / mixer.css; direction: HANDOFF-CLAUDE-29\reports\
// REVIEW-DESK-DIRECTION.md). The markup below follows Desk.html; the look is that CSS, loaded into this shadow root only
// (js/host28/review-board.css), so no rule here can touch another lane's desk and none of theirs can bend this board.
//
// Rules that bind this file:
//  * It never talks to the website. Every control calls ONE RVReviewActions entry (review-actions.js). An entry that
//    the site link cannot do yet answers {needs:true}: the control keeps its concept position, wears a small lock, and
//    the notice points at the ONE route to the official console (the "Site console" key). Never a pretend success.
//  * Real room: only what the app receives (the 'rv-site-monitor' snapshot, artwork, waveform peaks) is shown. A value
//    the app does not receive is a quiet dash. Sample artists, notes and balances appear ONLY in the preview, labelled.
//  * Grades, tags, feedback and the verdict pick are a DRAFT kept on this PC per host + submission + attempt +
//    revision. Editing a draft announces nothing and sends nothing. It survives a flip to Performance and back.
//  * One playback authority: the site's own player (player.* entries). This file owns no audio element.
window.RVGradingDesk=(function(){
  'use strict';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const marks={headphone:'M3 17v-5A9 9 0 1 1 21 12v5M3 14h5v7H5a2 2 0 0 1-2-2zM21 14h-5v7h3a2 2 0 0 0 2-2z',
    onair:'M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16M8 7a7 7 0 0 0 0 10M16 7a7 7 0 0 1 0 10M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    crate:'M2 9h20l-1 12H3ZM5 9V4h14v5M9 13h6M12 9a3 3 0 0 1 5 0',book:'M12 21c-1-3-7-4-10-3V4c4-1 8 0 10 2 2-2 6-3 10-2v14c-3-1-9 0-10 3V6',
    video:'M3 5h13v14H3ZM16 10l6-4v12l-6-4',list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',award:'M19 9A7 7 0 1 1 5 9a7 7 0 0 1 14 0M8 15 7 22l5-3 5 3-1-7M12 5v7M8.5 8.5h7',
    stop:'M5 5h14v14H5z',play:'M6 3 21 12 6 21Z',pause:'M5 4h4v16H5ZM15 4h4v16h-4Z',volume:'M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8M19 5q7 7 0 14',arrow:'M4 12h15M13 5l7 7-7 7',
    edit:'M12 4H4v16h16v-9M10 14l1-4 8-8 3 3-8 8Z',close:'M5 5l14 14M19 5 5 19',window:'M9 5H3v16h16v-6M13 3h8v8M21 3 10 14',music:'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    bunny:'M8 11Q2-1 7 2q3 1 4 8h2q1-7 4-8 5-3-1 9c8 8 0 11-4 11s-12-3-4-11M9 15v1M15 15v1M11 18h2',earth:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M2 12h20M12 2Q3 12 12 22 21 12 12 2',glow:'M9 3Q9 12 1 13q8 1 8 9 1-8 8-9-7-1-8-10ZM18 2v6M15 5h6',pin:'M6 3h12l-2 3v5l4 4H4l4-4V6ZM12 15v7',
    fire:'M9 4Q11 9 6 11L5 8q-7 12 7 14c10-1 11-13 3-18l1 6Q14 4 9 2ZM12 21q-4-2 0-7 4 5 0 7Z',hidden_gem:'M3 8l4-5h10l4 5-9 13ZM3 8h18M8 8l4 13 4-13-4-5Z',underdog:'M6 19c0-3 4-8 6-8s6 5 6 8c0 4-5 1-6 1s-6 3-6-1ZM3 9l1 2M9 4v2M15 4v2M21 9l-1 2',
    heartbreaking:'M12 21C-5 9 4-1 11 6L9 11l5 2-2 4M15 4c8-4 12 7-3 17',powerful_lyrics:'M6 2h10l3 4v16H6ZM10 8h5M10 12h5M10 16h3',vocal_powerhouse:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v1a7 7 0 1 0 14 0v-1M12 18v4M8 22h8',
    production_polish:'M12 2v20M5 6v12M19 6v12M2 10v4M22 10v4',raw_emotion:'M2 12h5l3-9 4 18 3-9h5',club_ready:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M4 7h16M4 17h16M2 12h20M9 3q-4 9 0 18M15 3q4 9 0 18',
    experimental:'M8 2h8M10 2v7L3 20q-1 2 1 2h16q2 0 1-2L14 9V2M7 15h10',throwback_vibe:'M2 5h20v14H2ZM8 10h.1M16 10h.1M5 19l3-4h8l3 4',comeback:'M3 5v7h7M3 12a9 9 0 1 1 4 8',viral_potential:'M3 18l6-6 4 3 8-10M13 5h8v8',
    hook_machine:'M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 8v8a5 5 0 0 1-10 0v-3l3 3',mood_setter:'M19 18A10 10 0 0 1 7 3a10 10 0 1 0 12 15ZM18 3v8M14 7h8',tearjerker:'M12 2Q-3 21 12 22 27 21 12 2ZM8 15q0 3 3 3'};
  marks.storyteller=marks.book;
  const svg=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(marks[n]||marks.glow)+'"/></svg>';
  // The website's own catalogs (read from the site code 18 Dec, see SITE-ENDPOINTS-ADDENDUM.md). Limit 5 tags per song.
  const TAGS=[['fire','Fire'],['hidden_gem','Hidden Gem'],['underdog','Underdog'],['heartbreaking','Heartbreaking'],['powerful_lyrics','Powerful Lyrics'],['vocal_powerhouse','Vocal Powerhouse'],['production_polish','Production Polish'],['raw_emotion','Raw Emotion'],['club_ready','Club Ready'],['storyteller','Storyteller'],['experimental','Experimental'],['throwback_vibe','Throwback Vibe'],['comeback','Comeback'],['viral_potential','Viral Potential'],['hook_machine','Hook Machine'],['mood_setter','Mood Setter'],['tearjerker','Tearjerker']];
  const TAG_LIMIT=5;
  const tagColors=['#ff825e','#72ddfd','#f7c575','#ff7590','#ba9eff','#ff93d9','#9be4fb','#ff7e6d','#fd94d7','#69debb','#aced85','#f6ce78','#a2beff','#62e0bc','#b6a4ff','#ec83ce','#79dede'];
  const FIELDS=[['beat','Beat & production','Beat & Production'],['lyrics','Lyrics & writing','Lyrics & Songwriting'],['mix','Mix & mastering','Mix & Mastering'],['authenticity','Authenticity','Authenticity & Originality'],['vocals','Vocals & flow','Vocal Delivery & Flow'],['appeal','Radio appeal','Radio & Commercial Appeal']];
  const LETTERS=['A','B','C','D','F','N/A'], NA_ROWS=new Set(['lyrics','vocals']);
  const VERDICTS=['Fire','Hidden Gem','Solid','Promising'];
  const tones=['#ff526a','#ffad56','#ba87ff','#66c8ff','#80e0b5','#ef7eb2'];
  // Every control on the board -> the ONE adapter entry it calls. test/show31-review-board.test.js reads this table.
  const CONTROL_ACTIONS=Object.freeze({cue:'queue.cue',take:'queue.play',crate:'crate.open',pull:'crate.pull',story:'song.info',video:'song.video',intro:'artist.greet',
    top:'review.top40',pass:'review.pass',award:'review.award',review:'review.save',gold:'buzzer.press',play:'player.toggle',back:'player.back10',forward:'player.fwd10',
    seek:'player.seek',master:'player.volume',pad:'sfx.play',silence:'sfx.stop',fxVol:'sfx.volume',bank:'sfx.bank',mark:'draft.mark',grade:'draft.grade',all:'draft.setAll',
    tag:'draft.tag',feedback:'draft.feedback',verdict:'draft.verdict',history:'draft.log',mochi:'stage.mochi',world:'stage.worlds',effects:'stage.effects',console:'console.open',checkSaved:'console.open',loadSaved:'draft.log',restoreDraft:'draft.log',
    reveal:'stage.reveal',voices:'stage.voices',done:'song.done',clear:'song.clear',pubverdict:'draft.verdict',hostgrade:'draft.verdict',
    spot:'queue.spot',stage:'queue.stage',present:'stage.present',presentAuto:'stage.presentAuto',showStart:'show.start'});
  const sampleCover=(title,i)=>{const h=(i*47+12)%360,w=title.split(/[ (]/)[0].toUpperCase().slice(0,8);
    return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl('+h+' 70% 46%)"/><stop offset="1" stop-color="hsl('+((h+70)%360)+' 60% 14%)"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="'+(30+i*9)+'" cy="44" r="30" fill="#ffffff1c"/><path d="M0 92 Q30 '+(70+i*3)+' 60 90 T120 84V120H0Z" fill="#0008"/><text x="60" y="110" text-anchor="middle" font-family="Arial" font-weight="700" font-size="13" fill="#fff">'+w+'</text><text x="6" y="14" font-family="Arial" font-size="8" fill="#fffb">SAMPLE</text></svg>');};
  const SAMPLE_SONGS=[['s0','Silk Wave','Nova June','My Moment','song'],['s1','Glass Radio (The Long Way Round, Midnight Train Extended Director\'s Mix)','Rook Atlas','My Moment','video'],['s2','Static Hearts','June & Fox','Can\'t Wait','song'],['s3','Porchlight','River West','Priority','song'],['s4','Violet Hour','Kira Moon','Priority','video'],['s5','Long Way Home','Luna Miles','','song'],['s6','Call It Magic','Fox Hollow','','video'],['s7','Night Drive','Mars Den','','song'],['s8','Over Again','Ella Kite','','song']]
    .map(([id,title,artist,priority,type],i)=>({id,title,artist,priority,type,sampleArt:sampleCover(title,i)}));
  const seconds=t=>Number.isFinite(t)&&t>=0?String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0'):'--:--';
  const score=grades=>{const g=FIELDS.map(f=>grades[f[0]]).filter(k=>k&&k!=='N/A');const x=g.length?g.reduce((a,v)=>a+4-LETTERS.indexOf(v),0)/g.length:0;
    return {x,grade:g.length?(x>=3.5?'A':x>=2.5?'B':x>=1.5?'C':x>=.5?'D':'F'):null,complete:FIELDS.every(f=>grades[f[0]])};};
  const draftKey=(host,song)=>'rv-review-draft:'+(host||'host')+':'+song.id+':'+(song.attempt??1)+':'+(song.revision??0);

  // One target at a time. Looking at an upcoming artist must not relabel
  // the active player, or allow a verdict against an unplayed submission.
  function reviewPath(focus,current,direct,count){
    const queued=!!focus&&focus.id!==current?.id, observed=current?.playback?.observedOnly;
    const playing=!!current&&!observed&&(current.playback?.playing===true||current.stage==='playing');
    const placed=!!current&&!observed&&!!current.playback;
    const label=queued?'SELECTED':!current?'CHOOSE A TRACK':playing?'PLAYING':
      observed?'CHECK PLAYER':current.stage==='paused'||placed?'PAUSED':'ON STAGE';
    const step=queued?2:!current?1:playing?4:3;
    const next=queued?'Bring it live':count?(current?'Look at next song':'Bring it live'):'Open console';
    const hint=queued?(direct?'Check the title, then press Bring it live.':'Press Bring it live. The website opens here and puts this song on stage.'):
      !current?(count?'Press Bring it live for the first song, or pick another one.':'Open the Site console to check the queue.'):
      playing?'Grade the active track or use the sound pads.':observed?'A clock is moving. Check which track is playing.':'Press Play below to start the song.';
    return {queued,playing,label,step,next,hint};
  }
  // One name for each step: on the key, in its box and in the messages. Practice uses the same ones.
  const STEP_NAMES=Object.freeze({gold:'Golden Buzzer',radio:'Approve for AI Radio',flix:'Approve for AIflix',award:'Award badge & show verdict',pass:'Pass & show verdict',review:'Save report card',take:'Bring it live',done:'Done · mark played',clear:'Remove song'});
  // A stage receipt selects a submission. Playback needs a second deliberate
  // press, and the native player must independently match that same ID.
  function stageStep(target,scope,state,current){
    if(!target || !scope || target.owner!==scope)return 'clear';
    if(state!=='ready' || !current)return 'waiting';
    if(target.bound && (current.id!==target.song.id || current.started!==target.bound.started ||
       current.attempt!==target.bound.attempt || current.projectId!==target.bound.projectId))return 'changed';
    if(current.id!==target.song.id)return 'mismatch';
    if(current.playback?.observedOnly || !Number.isFinite(current.started))return 'waiting';
    if(current.playback?.playing===true || current.stage==='playing')return 'playing';
    return target.missing?'recover':'ready';
  }
  // Queue freshness controls what can be selected next, never what is
  // already on the player. A pause after listening is still a chance to grade.
  function heardTurn(prior,scope,song){
    if(!scope||!song?.id||!Number.isFinite(song.started)||song.playback?.observedOnly)return null;
    if(song.playback?.playing===true||song.stage==='playing')
      return {scope,id:song.id,attempt:song.attempt,started:song.started,...(song.projectId?{projectId:song.projectId}:{})};
    if(song.playback?.playing!==false&&song.stage!=='paused')return null;
    return prior?.scope===scope&&prior.id===song.id&&prior.attempt===song.attempt&&prior.started===song.started&&prior.projectId===song.projectId?prior:null;
  }
  // The rows still to grade light up, and the first one comes into view. A row goes dark again as soon as it is graded.
  function lightRows(each,d,on){
    const rows=[];
    each('.criterion',el=>{
      const empty=!!d&&!d.grades[el.dataset.field];
      if(!empty)delete el.dataset.missing;
      else if(on){rows.push(el);delete el.dataset.missing;void el.offsetWidth;el.dataset.missing='yes';}
    });
    rows[0]?.scrollIntoView?.({block:'nearest',behavior:'smooth'});
    return rows;
  }
  function deskGuide(fallback,mode,active,finish,heard){
    if(finish)return {step:4,hint:'Report saved. Choose Done to mark this song played.'};
    if(mode==='ready')return {step:3,hint:'It is live. Press Play track to start listening.'};
    if(mode==='recover')return {step:3,hint:'Open Site player to check the track or use Retry Play.'};
    if(mode==='waiting'||mode==='mismatch')return {step:3,hint:'Wait for the song to arrive. Check Site player if it takes long.'};
    if(!active)return fallback;
    const progress=reviewPath(null,active,false,0);
    if(heard&&!progress.playing&&!active.playback?.observedOnly)
      return {step:4,hint:'Paused. Grade this song or press Play to resume.'};
    return progress;
  }
  // The coloured waveform, for the site player and for practice. It is drawn to the size of its box, so the time marks
  // stay readable on any screen. The bars are drawn once a song; a step of the playhead is only two copies and a line.
  function waveView(canvas){
    const c=canvas.getContext('2d');
    let key='',from=null,W=0,H=0,k=1,cold=null,hot=null,at=-9,pins='';
    canvas.addEventListener?.('contextrestored',()=>{key='';});   // the graphics card restarted: draw it all again
    function build(p,duration){
      const top=Math.round(17*k),mid=Math.round((top+H-2*k)/2),mag=H-mid-2*k,n=p.peaks.length,step=W/n;
      let peak=.02;for(const v of p.peaks)peak=Math.max(peak,v);
      const tick=duration<=40?5:duration<=120?15:duration<360?30:Math.ceil(duration/6/60)*60;
      [cold,hot]=[false,true].map(played=>{
        const layer=document.createElement('canvas'),g=layer.getContext('2d');layer.width=W;layer.height=H;
        g.fillStyle=played?'#1a1519':'#090a0f';g.fillRect(0,0,W,H);
        for(let i=0;i<n;i++){
          const x=Math.round(i*step),w=Math.max(1,Math.round((i+1)*step)-x-(step>=2.5?1:0)),v=Math.max(k,Math.pow(p.peaks[i]/peak,.73)*mag),
            sum=Math.max(.025,p.low[i]+p.mid[i]+p.hi[i]),h=p.hi[i]/sum,lo=p.low[i]/sum;
          g.fillStyle=played?(h>.34?'#ffab65':lo>.52?'#f64b79':'#ff6067'):(h>.34?'#aa99de':lo>.52?'#3779b1':'#64b2d8');g.fillRect(x,mid-v,w,v*2);
          g.fillStyle=played?'#ffde9685':'#a6e4f671';g.fillRect(x,mid-v*.45,w,v*.9);
        }
        g.font='600 '+Math.round(12*k)+'px Consolas,monospace';
        for(let i=0;i<duration;i+=tick/5){
          const x=Math.round(W*i/duration),big=Math.abs(i/tick-Math.round(i/tick))<.01;
          g.fillStyle=big?'#ffffff3d':'#ffffff14';g.fillRect(x,0,Math.max(1,Math.round(k)),big?top:Math.round(5*k));
          if(big&&x<W-34*k){g.fillStyle=played?'#ffe9d6':'#c6c8d2';g.fillText(Math.floor(i/60)+':'+String(Math.round(i%60)).padStart(2,'0'),x+5*k,13*k);}
        }
        return layer;
      });
    }
    // True when something new was drawn. measure:false skips asking the page for its size on every frame.
    function draw(p,done,duration,marks=[],measure=true){
      if(measure||!W){
        k=Math.min(2,Math.max(1,window.devicePixelRatio||1));
        const b=canvas.getBoundingClientRect(),w=Math.max(1,Math.round((b.width||820)*k)),h=Math.max(1,Math.round((b.height||54)*k)),now=[w,h,duration].join();
        if(now!==key||from!==p){
          key=now;from=p;W=w;H=h;at=-9;
          if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
          build(p,duration);
        }
      }
      const pos=Math.max(0,Math.min(done||0,1))*W,set=marks.join();
      if(Math.abs(pos-at)<.5&&set===pins)return false;
      at=pos;pins=set;
      const cut=Math.round(pos);
      c.drawImage(cold,0,0);if(cut>0)c.drawImage(hot,0,0,cut,H,0,0,cut,H);
      for(const t of marks){const x=Math.round(W*t/duration);c.fillStyle='#ffce74';c.fillRect(x,0,2*k,H);c.fillRect(x,0,11*k,8*k);}
      c.fillStyle='#fff';c.fillRect(pos-k,0,2*k,H);c.beginPath();c.moveTo(pos-7*k,0);c.lineTo(pos+7*k,0);c.lineTo(pos,9*k);c.fill();
      return true;
    }
    return {draw};
  }
  // The heading over the scrolling list. It says to scroll only when there is more than the box can show.
  const moreSongs=(list,n)=>n<1?'More songs':list.scrollHeight>list.clientHeight+8?n+' more · scroll down':n+(n===1?' more song':' more songs');
  // The moment under the pointer, while pointing at the player or dragging along it.
  function pointTime(tip,targets,end){
    const hide=()=>{tip.hidden=true;};
    const show=e=>{
      const el=e.currentTarget,r=el.getBoundingClientRect(),t=end();
      if(!t||!r.width||el.getAttribute('aria-disabled')==='true'){hide();return;}
      const at=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),box=tip.parentElement.getBoundingClientRect();
      tip.textContent=seconds(at*t);tip.style.left=Math.round((r.left-box.left+at*r.width)/box.width*1e4)/100+'%';
      tip.dataset.edge=at<.05?'start':at>.95?'end':'';tip.hidden=false;
    };
    for(const el of targets){
      for(const k of ['pointermove','pointerdown'])el.addEventListener(k,show);
      for(const k of ['pointerleave','pointercancel','lostpointercapture'])el.addEventListener(k,hide);
    }
  }
  let last=null;
  function mount(root,opts={}){
    const site=root.querySelector('.rd-site'), viewport=root.querySelector('#rdViewport');
    if(!site||!viewport||root.querySelector('#rvBoard3'))return null;
    const acts=()=>window.RVReviewActions, api=window.RVReviewLink;
    const preview=()=>!!document.querySelector('.rv31-preview');
    // The desk receives this explicit launch mode from the recorder bridge.
    // A missing song feed, disabled recording or signed-out host cannot imply it.
    const launchBadge=root.querySelector('#rdLink');
    const hardware=()=>!preview()&&launchBadge?.dataset.hardware==='yes';
    const scopedReview=()=>!preview()&&!hardware()&&acts()?.site?.().review_scope==='review_only_v1';
    const trialBlocked=a=>scopedReview()&&['gold','award','crate','pull','console','top','spot','showStart'].includes(a);
    const trialHelp='Review rehearsal. Choose Review & save or Pass. Awards, Crate and live controls are off.';
    const idleForFinish=()=>!!current && !current.playback?.observedOnly && !current.playback?.playing &&
        current.stage!=='playing' && (current.playback?.playing===false || ['paused','ended'].includes(current.stage));
    const waitForIdle=()=>!!info?.playerState && info.playerState!=='ready' && !!current &&
      !focus && scopedReview() && !idleForFinish();
    const finishNeedsIdle='Done and Remove song need a confirmed pause or end. The rehearsal player is off.';
    function trialKey(el,lock,reason=trialHelp){
      if(lock){
        if(!el.dataset.trialLock){
          el.dataset.trialLock=el.disabled?'locked':'free';
          el.dataset.wasTitle=el.dataset.title0??el.title??'';
        }
        delete el.dataset.site;delete el.dataset.title0;
        el.disabled=true;el.title=reason;
      }else if(el.dataset.trialLock){
        el.disabled=el.dataset.trialLock==='locked';el.title=el.dataset.wasTitle||'';
        delete el.dataset.wasTitle;delete el.dataset.trialLock;
      }
    }
    let practice=null;
    // A practice film has no website feed to announce it, so the desk's own Watch mode key is turned on and off for it.
    // A watch the host started, or ended with Escape, is left alone.
    let filmOn=false;
    function practiceFilm(on){
      const C=window.RVWatchParty?.desk?.core;if(!C)return;
      if(on&&!C.on)filmOn=C.manual(performance.now()/1000).on===true;
      else if(!on&&filmOn){filmOn=false;if(C.manualOn)C.manual(performance.now()/1000);}
    }
    const host=document.createElement('div');host.id='rvBoard3';host.dataset.view='board';
    site.insertBefore(host,site.querySelector('#rvnBoard'));
    viewport.slot='console';host.append(viewport);   // the official console keeps its one node; it is shown only in console view
    site.dataset.board='yes';
    const sh=host.attachShadow({mode:'open'});
    sh.innerHTML=`<link rel="stylesheet" href="${opts.css||'js/host28/review-board.css'}">
<div id="consoleBar"><strong>SITE CONSOLE</strong>
<small id="consoleGuide" role="status">Sign in with your host account. Changes save on the website.</small>
<div id="consoleStep" aria-hidden="true"><div><i id="consoleSong"></i><b id="consoleNow">Sign in with your host account.</b></div><span id="consoleThen">Changes save on the website.</span></div>
<button id="consoleQueue" type="button" title="Open the website’s Queue tab. Sign in if asked.">Full queue</button>
<button id="consoleCrate" type="button" title="Open Live Control on the website, then choose Spotlight Crate." aria-label="Spotlight Crate via Live Control on the website">Spotlight Crate</button>
<button type="button" data-action="board" class="primary" aria-label="Back to grading desk">${svg('arrow')}<span>Back<span class="backLabel"> to grading desk</span></span></button></div>
<slot name="console"></slot>
<main id="deck" class="deck" hidden>
<header>
<span class="sample" id="sampleTag" hidden>Sample data · preview</span>
<div id="route" aria-label="Song review steps"><b>1 Pick a song</b><b>2 Bring it live</b><b>3 Play</b><b>4 Grade &amp; decide</b></div>
<span class="feed" id="feed"  data-on="no" role="status">Checking website</span>
<button id="toConsole" data-action="console" title="Open the official host console inside LIVE Link. Complete site-only actions there.">${svg('window')}Site console</button>
<div id="practiceNow" role="group" aria-label="Practice" hidden><b>PRACTICE</b><span id="practiceSong"></span><button id="practiceKey" type="button">Pause</button></div>
<button id="practiceToggle" type="button" title="Try the whole review with made-up songs. Nothing is sent or kept." hidden>Start practice</button>
</header>
<div class="center">
<aside class="library box">
<div class="section-title"><h2>UP NEXT <span id="upcount"></span></h2></div>
<button id="liveRow" type="button" data-live="back" data-on="no" disabled><b>LIVE</b><span id="liveRowName">nothing yet</span><small id="liveRowState"></small></button>
<div id="pinned"></div>
<div class="prepare"><button id="cue" data-action="cue">${svg('headphone')}Cue</button><button class="primary" id="take" data-action="take" title="Pick the first song in the queue.">${svg('onair')}Bring it live</button><button id="stageSite" hidden>${svg('window')}Site player</button><button id="stagePlay" hidden></button><button id="finishReview" hidden>Done · mark played</button></div>
<div class="libtabs"><button data-library="queue" aria-pressed="true">Queue <b id="qsize">—</b></button><button data-library="crate" aria-pressed="false">Spotlight Crate</button></div>
<div id="libraryHead"><span id="libcap">More songs</span><button id="searchBtn" data-action="search" aria-label="Find a song">${svg('search')}</button><input id="find" type="search" placeholder="Search title or artist" aria-label="Search title or artist" hidden></div>
<div id="stack" tabindex="0" aria-label="More songs"></div>
<button id="justDone" type="button" disabled>Just finished <b id="justDoneName">nothing yet</b></button>
</aside>
<div class="workspace">
<section id="current" class="box" data-empty="yes"><div class="heroBG"></div>
<button data-action="story" class="cover" aria-label="Artwork and artist details"><span class="ph" id="artPh">${svg('music')}</span><img id="art" alt="" hidden><span id="artTitle"></span></button>
<div class="curText"><div class="minirow"><span id="liveLine" data-on="no"><b>LIVE</b><span id="liveName">nothing yet</span><small id="liveState"></small></span><span class="liveChip" id="simLabel">WEBSITE PLAYER</span><strong id="mediaType"></strong><i id="catalog" class="order" hidden></i><i class="order" id="paid" hidden></i><i class="order" id="look" hidden style="--tone:#69d5ff">Queue preview</i></div>
<h1 id="title">No track selected</h1><div class="artist"><strong id="artist"></strong><span id="handle"></span><span id="entries"></span></div>
<div id="storyLine"></div></div>
<div id="cueTools"><button data-action="story" title="Track, artist and queue information">${svg('book')}Song info</button><button data-action="video" id="openPlayer" title="Open the player in the Site console">${svg('video')}Watch on site</button><button id="returnNow" type="button" data-live="back" hidden>Back to the live song</button></div>
</section>
<div id="showRun" role="group" aria-label="Run the show"><button data-action="showStart" id="showStartKey" class="showStart" title="Start the countdown card and opening animation. This button does not start a stream or play a song. Press again to cancel.">${svg('onair')}<b id="showStartText">OPENING</b><small id="showStartSub">Start countdown</small></button>
<button type="button" id="openSong" popovertarget="songOptions" title="The song that plays under your opening countdown" hidden>${svg('music')}<span>Song</span></button>
<section id="songOptions" popover="auto" aria-label="Countdown song"><div class="cardHead"><strong>Countdown song</strong><button type="button" popovertarget="songOptions" popovertargetaction="hide">Close</button></div></section>
<button data-action="present" id="presentKey" class="present" title="Show this song in the picture: cover, title and artist. Only a song that is live on the site.">${svg('glow')}Show song card</button>
<button type="button" id="openCards" popovertarget="audienceOptions" aria-label="What viewers see: cards, waveform, video and banner">What viewers see <b id="cardMode">•••</b></button>
<section id="audienceOptions" popover="auto" aria-label="Audience cards">
<div class="cardHead"><strong>What viewers see</strong><button type="button" popovertarget="audienceOptions" popovertargetaction="hide">Close</button></div>
<div class="cardGroup" id="openingTimeRow" hidden><label for="openingTime">Opening countdown</label><select id="openingTime" aria-describedby="openingTimeHint"><option value="0.5">30 sec</option><option value="1" selected>1 min</option><option value="2">2 min</option><option value="3">3 min</option><option value="5">5 min</option><option value="10">10 min</option><option value="15">15 min</option><option value="20">20 min</option><option value="30">30 min</option><option value="45">45 min</option><option value="60">60 min</option><option id="openingCustom" hidden></option></select><small id="openingTimeHint">Pause cancels the opening.</small></div>
<div id="rdOpeningMix" hidden role="group" aria-label="Owner opening music"><button id="rdOpeningAudio" type="button" disabled>Play opening music</button>
<label for="rdOpeningLevel">Music</label><input id="rdOpeningLevel" type="range" min="0" max="1" step=".01" value=".45" aria-label="Opening track level">
<small id="rdOpeningStatus" role="status">Start the visual countdown first.</small></div>
<div id="ownSong" hidden role="group" aria-label="Countdown song"><div class="osHead"><span class="srCap">COUNTDOWN SONG</span><b id="ownSongName"></b><span id="ownSongTime"></span></div>
<div class="osKeys"><button id="ownSongPick" type="button">Choose my song</button><button id="ownSongClear" type="button" disabled>Use built-in song</button><button id="ownSongOff" type="button" disabled>No music</button><button id="ownSongHear" type="button" disabled title="Hear twelve seconds of it on this PC. Only before you go live.">Listen on this PC</button><button id="ownSongPlay" type="button" disabled title="Viewers hear this.">Play on stream</button></div>
<div class="osSet"><label for="ownSongDrop">Drop at</label><input id="ownSongDrop" type="text" inputmode="numeric" maxlength="8" placeholder="0:00" disabled title="Optional. The moment in the song that should land on zero, like 1:04"><label for="ownSongLevel">Volume</label><input id="ownSongLevel" type="range" min="0" max="1" step=".01" value=".45" disabled></div>
<small id="ownSongNote" role="status">mp3, wav or m4a from this PC. It is never uploaded.</small></div>
<div class="cardGroup showKeys"><span class="srCap">ON THE PICTURE</span><button data-action="presentAuto" id="presentAuto" class="presentAuto" aria-pressed="true" title="Show the song card by itself each time a new song goes live">Auto song card: On</button><button data-action="stageWave" id="stageWaveKey" class="presentAuto" aria-pressed="true" title="Show the waveform when the song audio is available. Videos and external links have no waveform.">Waveform on stream: On</button><button data-action="videoStream" id="videoStreamKey" class="presentAuto" aria-pressed="false" title="When a film or music video plays: On shows the video itself on stream. Off shows a Now Watching card. The Mochis watch with popcorn either way.">Video on stream: Off</button><button type="button" id="showBannerKey" class="presentAuto" aria-pressed="true" title="A sign in the picture that tells viewers about roll call, launching a Mochi, what gifts do, who is up next and where to find us. It finds a place clear of the face, shows less often while a song plays, and steps aside for questions, votes and spells.">Viewer banner: On</button></div>
<p id="cardReceipt" role="status">Waiting for the audience picture</p><div class="cardGroup"><span class="srCap">AUTOMATIC CARDS</span><button data-cards="enabled" class="srMaster" aria-pressed="true" title="Show automatic cards for submissions, songs, grades and Golden Buzzers">On</button><span id="cardState" class="srState"></span></div><div id="cardKinds"></div><div class="cardGroup"><label for="pvKind">Private preview</label><select id="pvKind"  title="Which card to try privately"><option value="arrive">New submission</option><option value="intro" selected>Artist greeting</option><option value="award">Award &amp; grade</option><option value="pass">Pass card</option><option value="gold">Golden Buzzer</option><option value="boost">Boost</option><option value="placed">AI Radio</option></select><button id="pvGo" class="srPreview" title="Play the card here on your desk only. Nothing goes to the stream, the queue, the grade or the Buzzer.">Preview here</button></div></section><button data-cards="clear" class="srClear" title="Take the card off the picture now">Clear card</button></div>
<div id="review" class="pane">
<section class="grading box">
<button id="bringHere" type="button" hidden></button>
<div class="section-title"><h2>SCORECARD</h2><button id="all" data-action="all" title="Give every category the same grade (A to F)">Set all</button><button id="reviewState" data-action="history" title="Your grades so far. Press for the list.">Not saved yet</button><span id="outgrade"></span></div>
<div id="matrix"></div>
<div class="grade-bottom"></div>
<div id="siteGrade" role="status" hidden><b id="siteGradeText">Grade in the Site console</b><p id="siteGradeNote"></p><button type="button" id="siteGradeKey">${svg('window')}Open Site console</button></div>
</section>
<section class="fx box"><div class="section-title"><h2>SOUND FX</h2><button data-action="voices" id="voices" title="Start or mute the Mochi voices (the desk's own switch)">Mochi voices</button><button data-action="bank" id="sfxBank">Bank</button><button data-action="silence" id="stopSound">${svg('stop')}Stop</button></div>
<div id="soundpads"></div><div class="vol">${svg('volume')}<input aria-label="Sound effect volume" type="range" id="fxVol" min="0" max="100" value="48"><output id="fxText">48%</output><span id="fxActivity" role="status">Ready</span></div>
<button class="buzzer" data-action="gold"><span class="dome"></span><span>GOLDEN BUZZER<small id="buzStat">You have one a day</small></span>${svg('arrow')}</button>
</section>
<section class="box tags"><div class="section-title"><h2>SONG TAGS</h2><span id="tagCount">0 / ${TAG_LIMIT}</span><span class="explain" id="tagHint">Add tags to the song itself in the Site console</span></div><div id="tags"></div></section>
<section class="send box"><div><label for="feedback">ARTIST FEEDBACK <span id="privateStatus">ONLY THE ARTIST SEES THIS</span></label><textarea id="feedback" placeholder="What should the artist keep or change?" maxlength="1000"></textarea></div>
<div><label for="pubVerdict">PUBLIC VERDICT <span id="publicStatus">VIEWERS SEE THIS</span></label><textarea id="pubVerdict" placeholder="One line the audience sees with the grade" maxlength="240"></textarea></div><div class="finish"><button class="approve" data-action="award" id="okKey" title="Your badge and the verdict. Songs go to AI Radio, films and music videos to AIflix.">${svg('award')}<span id="okText">Approve</span><small id="okNeed" class="need"></small></button><button data-action="pass" id="passKey" title="Shows the scorecard and the verdict without a badge.">Pass<small id="passNeed" class="need"></small></button><button data-action="review" id="saveKey">${svg('edit')}<span id="saveText">Review &amp; save</span><small id="saveNeed" class="need"></small></button><div id="leaveBar" role="group" aria-label="This song is leaving" hidden><p><span id="leaveText"></span> <b id="leaveLeft"></b></p><button id="keepSong" type="button" title="Keep this song on. It then waits for your Done.">Keep it</button><button id="leaveNow" type="button" title="Do not wait for the cards. Finish this song now.">Next now</button></div></div></section>
</div>
<div id="perform" class="pane" hidden><slot name="perform"></slot></div>
</div>
</div>
<section id="transport">
<div class="txBar"><button class="play" data-action="play" aria-label="Play or pause the site player" id="play">${svg('play')}</button><button class="seek" data-action="back" title="Back 10 seconds">−10</button><button class="seek" data-action="forward" title="Forward 10 seconds">+10</button><div class="tc"><strong id="pos">--:--</strong><small id="left">--:--</small></div></div>
<div class="waveBox"><b id="seekTime" hidden></b><canvas id="wave" width="1640" height="150" role="slider" tabindex="-1" aria-disabled="true" aria-label="Site player position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden></canvas><div id="bar" role="slider" tabindex="-1" aria-disabled="true" aria-label="Site player position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div><small id="srcNote">Website player · no track</small></div>
<div class="gains"><div>${svg('volume')}<strong id="volumeText">—</strong></div><input type="range" min="0" max="100" id="master" disabled value="0" aria-label="Site player volume" title="Adjust the current song in the Site console. OBS levels stay as set." data-action="master"></div>
</section>
<footer><span class="private" id="mode">3.1 · REVIEW</span><span id="notice" role="status">Pick a song to start.</span><span id="songState" role="status"></span><button data-action="done" id="doneKey" title="This song is finished. The next one gets ready.">Done</button><button data-action="clear" id="clearKey" title="Take the live song off. It does not count as played.">Remove song</button><button data-action="help">Help</button></footer>
</main>
<dialog id="modal"><div class="dialogHead"><h2 id="dialogTitle"></h2><button data-action="close" aria-label="Close">${svg('close')}</button></div><div id="dialogContent"></div></dialog>`;
    const $=id=>sh.getElementById(id), each=(s,fn)=>sh.querySelectorAll(s).forEach(fn);
    const label=(id,s)=>{const e=$(id);if(e.textContent===s)return;const t=e.firstChild;if(s&&t&&t.nodeType===3&&t===e.lastChild)t.data=s;else e.textContent=s;};
    let autoBanner=true;try{autoBanner=localStorage.getItem('rv-present-auto')!=='0';}catch{}
    const paintAuto=()=>{const b=$('presentAuto');b.setAttribute('aria-pressed',String(autoBanner));b.textContent='Auto song card: '+(autoBanner?'On':'Off');};
    let info=null,songs=[],current=null,focus=null,lib='queue',drafts=new Map(),peaks=null,peakKey='',lastSec=null,lastEnd=null,noteTimer=0;
    let staged=null,heard=null,introduced=null;
    const stageState=()=>stageStep(staged,hostId(),info?.state,current);
    const stageReady=()=>['ready','recover'].includes(stageState());
    const covers=new Map();
    let volumeKey='',playerVolume=null,playerJob=0,adjusting=false,drag=null,gainTarget=null;
    const playerKey=()=>!current?.id||!hostId()||info?.state!=='ready'?'':JSON.stringify([hostId(),current.id,current.attempt,current.started,current.projectId]);
    const canAdjust=()=>!!playerKey()&&!adjusting;
    let volumeFrom=null,quiet=false;
    const gainView=()=>{
      const key=playerKey(),m=$('master');
      if(key!==volumeKey){
        ++playerJob;drag=gainTarget=null;adjusting=false;playerVolume=null;volumeKey=key;
        if(m===sh.activeElement)m.blur();
      }
      // The player's own level, once from each reading, and never under the host's hand.
      if(key&&info!==volumeFrom){
        volumeFrom=info;
        if(!adjusting&&!drag&&!gainTarget&&Number.isFinite(info.playerVolume))playerVolume=Math.round(info.playerVolume*100);
      }
      m.disabled=!canAdjust();
      if(gainTarget)return;
      m.value=playerVolume==null?'0':String(playerVolume);
      const readable=playerVolume==null?'Set volume':playerVolume+'%';
      m.setAttribute('aria-valuetext',readable);
      m.toggleAttribute('data-unset',playerVolume==null);
      label('volumeText',playerVolume==null?'—':readable);
      m.title=info?.state==='hardware'?'Website player off in hardware check.':!key?'Bring a song live first.':playerVolume==null?'Set the site player volume. Its current level is unknown.':'Last confirmed site player level. OBS is unchanged.';
    };
    async function adjustSite(control,value,key){
      if(!canAdjust()||!key||key!==playerKey()||!Number.isFinite(value))return;
      const target=current,id=target.id,fraction=Math.min(1,Math.max(0,value));
      const run=++playerJob,request=spotRun;
      adjusting=true;gainView();
      try{
        if(preview()){
          say('Sample only. This preview does not have a site player.','need');return;
        }
        const receipt=await act(control,{id,value:fraction});
        if(run!==playerJob||key!==playerKey())return;
        if(receipt.handoff){if(request===spotRun)openGuide(target,'listen');return;}
        if(control==='master'&&receipt.ok&&receipt.confirmed&&receipt.result==='volume'&&
          Number.isFinite(receipt.value)&&receipt.value>=0&&receipt.value<=1){
          playerVolume=Math.round(receipt.value*100);
        }
      }finally{if(run===playerJob){adjusting=false;gainView();clock();}}
    }
    // Placement is receipt-only. Keep it off stored drafts, stage cards and
    // the next artist's screen, even if two songs share the same title.
    const catalogResults=new WeakMap();
    let awardNotice=null;
    const say=(s,kind,owner=null)=>{awardNotice=owner;label('notice',s);$('notice').title=s;$('notice').dataset.kind=kind||'';};
    const hostId=()=>preview()?'preview':/^[0-9a-f]{64}$/.test(info?.draftScope)?info.draftScope:'';
    const canPersist=()=>!!hostId()&&!preview();
    // One missed or slow reading says "no host" for a moment. What the host had picked and asked for waits up to half a minute
    // for the very same host, and the website part is asked again. Another host gets nothing of it.
    let away=null,probeOwed=false;
    const awayWait=30000,awayHolds=owner=>!!owner&&!hostId()&&away?.owner===owner&&Date.now()-away.at<awayWait;
    function goAway(owner){away={owner,at:Date.now(),focus:focus?.id||null,staged,held:null};}
    function comeBack(){
      const a=away;if(!a||!hostId())return;
      away=null;probeOwed=true;
      if(a.owner!==hostId()||Date.now()-a.at>=awayWait){a.held?.(false);return;}
      staged=staged||a.staged;
      if(!focus&&a.focus)focus=(Array.isArray(info.queue)?info.queue:[]).find(s=>s.id===a.focus)||null;
      if(a.held)Promise.resolve().then(()=>a.held(true));
    }
    function resetOwner(revoke=true){
      checkedQueueFor='';queueRevision=0;queueMoved=false;
      if(revoke)acts()?.resetQueue?.();
      // A pending click must not keep the previous host's queue visible.
      resetQueueHold();
      painted.delete($('pinned')); painted.delete($('stack'));
      if(activePad)endedPad=Math.max(endedPad,activePad.token);
      activePad=null;drawPad();
      drafts.clear();gradeChip.read?.clear();covers.clear();editorKey=null;peakKey='';peaks=null;focus=null;
      staged=null;heard=null;++reviewCheck;checkedCard=null;guide=null;++spotRun;
      if($('modal').open)$('modal').close();
      $('dialogContent').replaceChildren();
      if(pv){cancelAnimationFrame(pv.raf);pv=null;}
      const old=$('pvBox');if(old)old.remove();
      for(const id of ['feedback','pubVerdict','find'])$(id).value='';
      say('');
    }
    const shown=()=>focus||current;      // the song the centre card and the draft belong to (a selected row PREVIEWS)
    function draft(song){
      if(!song)return null;
      const key=draftKey(hostId(),song);
      if(!drafts.has(key)){
        let d=null;try{if(canPersist())d=JSON.parse(localStorage.getItem(key)||'null');}catch{}
        drafts.set(key,{grades:{},tags:[],feedback:'',pub:'',top:'',marks:[],site:{},...(d&&typeof d==='object'?d:{}),key});
        const n=drafts.get(key);if(!n.site||typeof n.site!=='object')n.site={};if(typeof n.top!=='string')n.top='';if(typeof n.pub!=='string')n.pub='';
      }
      return drafts.get(key);
    }
    function keep(d){
      d.at=Date.now();if(!canPersist()||!d.key.startsWith('rv-review-draft:'+hostId()+':'))return;
      try{localStorage.setItem(d.key,JSON.stringify(d));}catch{say('No room to save this draft. Keep the desk open.','no');}
    }
    // ---- one door to the adapter -------------------------------------------------------------------------------
    async function act(control,arg){
      const id=CONTROL_ACTIONS[control], A=acts();
      if(!id||!A){say('Review keys are still loading.');return {ok:false};}
      const keys=['play','back','forward'].includes(control)?[...sh.querySelectorAll('.txBar button')]:[];
      if(keys.some(k=>k.getAttribute('aria-busy')==='true'))return {ok:false};
      const locked=keys.filter(k=>!k.disabled);
      for(const k of locked){k.disabled=true;k.setAttribute('aria-busy','true');}
      if(locked.length)say('Checking the site player…');
      let v;
      try{v=await Promise.resolve(A.run(id,arg)).catch(()=>null)||{ok:false,note:'That did not go through. Nothing was changed.'};}
      finally{for(const k of locked){k.disabled=false;k.removeAttribute('aria-busy');}}
      if(v.needs){$('toConsole').dataset.nudge='yes';clearTimeout(noteTimer);noteTimer=setTimeout(()=>delete $('toConsole').dataset.nudge,3200);}
      if(id==='queue.play'&&v.ok&&v.confirmed){
        const r=v.result;
        if(r?.action!=='play_now'||r.submission_id!==arg?.id||
           (r.state?.current_submission_id!==arg.id)){
          v={ok:false,unknown:true,note:'The site did not confirm that this song is live. Check the Site console before trying again.'};
        }else v={...v,note:'The song is on its way. Waiting for its player.'};
      }
      // Show a successful award only after the host and active song are rechecked.
      if(v.note&&!(v.ok&&v.confirmed&&(control==='award'||control==='gold')))say(v.note,v.ok?'ok':v.needs?'need':'no');
      return v;
    }
    function lockMarks(){
      if(info)queuePaint();
      if(info?.state==='hardware')return;
      const list=acts()?.list()||[];
      each('[data-action]',b=>{const a=list.find(x=>x.id===CONTROL_ACTIONS[b.dataset.action]);
        if(a?.restricted){trialKey(b,true);return;}
        if(['done','clear'].includes(b.dataset.action)&&waitForIdle()){trialKey(b,true,finishNeedsIdle);return;}
        if(a&&!a.wired&&!['queue.play','song.info','song.video','crate.open'].includes(a.id)){if(b.dataset.site!=='console'){b.dataset.site='console';b.dataset.title0=b.title||'';b.title=(b.title?b.title+' · ':'')+'Complete this step in the Site console.';}}
        else if(b.dataset.site){delete b.dataset.site;b.title=b.dataset.title0||'';}});
    }
    // ---- artwork (the app's own cached route; never a remote URL) ------------------------------------------------
    function art(img,ph,row){
      const key=row?.sampleArt?'sample:'+row.id:row?.cover&&row.id||'';
      if(img.dataset.art===key)return;
      img.dataset.art=key;img.hidden=true;if(ph)ph.hidden=false;
      if(row?.sampleArt){img.src=row.sampleArt;img.hidden=false;if(ph)ph.hidden=true;return;}
      if(!key||!api?.artwork)return;const id=row.id;
      if(!covers.has(key))covers.set(key,Promise.resolve(api.artwork(id)).catch(()=>null));
      covers.get(key).then(data=>{
        if(img.dataset.art!==key||typeof data!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(data))return;
        img.src=data;img.hidden=false;if(ph)ph.hidden=true;
      });
    }
    // ---- left rail -----------------------------------------------------------------------------------------------
    const tier=s=>s.priority??(s.boost&&s.boost!=='Free'?s.boost:'');
    const tone=t=>/moment/i.test(t)?'#ffd079':/priority/i.test(t)?'#78ccff':/wait/i.test(t)?'#c8a1ff':'#81e6cc';
    // 19 Dec playtest: every row carries its grade: the site's official grade when the feed has one, else this PC's draft
    // (letter + score when all six are set, "n/6" while grading). Nothing graded = no chip.
    function gradeChip(s){
      if(s.grade)return '<b class="gchip site" title="Top 40 verdict">'+esc(s.grade)+'</b>';
      const key=draftKey(hostId(),s);let d=drafts.get(key);
      // Read each stored draft once. Reading all of them again on every press held up the desk while grading.
      const read=gradeChip.read||=new Map();
      if(!d&&canPersist()){if(!read.has(key)){try{read.set(key,JSON.parse(localStorage.getItem(key)||'null'));}catch{read.set(key,null);}}d=read.get(key);}
      const n=d&&d.grades&&typeof d.grades==='object'?Object.keys(d.grades).length:0;if(!n)return '';
      const r=score(d.grades);
      return '<b class="gchip" title="Your draft grade on this PC">'+(r.complete&&r.grade?esc(r.grade)+' '+r.x.toFixed(1):n+'/6')+'</b>';
    }
    function row(s,i){
      const locked=siteOnly(s), t=tier(s)||(locked?'SITE':'');
      return '<button class="song" '+(locked?'aria-disabled="true" ':'')+'data-row="'+esc(s.id)+'" title="'+esc([locked?'Missing title. Check Site console':s.title,s.artist,s.type,t,s.status].filter(Boolean).join(' · '))+'" aria-pressed="'+(s===focus)+'"><i>'+String(i+1).padStart(2,'0')+'</i><span class="ph">'+svg('music')+'</span><img alt="" hidden><span><strong class="cut">'+esc(locked?'Site console':s.title)+'</strong><small class="cut">'+esc(s.artist||'')+'</small></span><span>'+(t?'<span class="rank" style="--tone:'+tone(t)+'">'+esc(t)+'</span>':'<span class="rank free" style="--tone:#acaebd">Queue</span>')+'<small class="end">'+gradeChip(s)+(videoType(s.type)?'VIDEO':'')+(s.sparks!=null?(videoType(s.type)?' · ':'')+esc(s.sparks)+' SP':'')+'</small></span></button>';
    }
    function videoType(type){return ['video','music_video','ai_film'].includes(type);}
    // 19 Dec review M1: the snapshot lands every 2 s. The lists are rebuilt ONLY when their markup actually changed, never
    // while a pointer is down on the rail (that click would be lost; the paint runs on release), and the focused row
    // keeps its keyboard focus and the list its scroll position across a rebuild.
    const siteOnly=s=>!!s&&!(typeof s.title==='string'&&s.title.trim());
    let railDown=0, railOwed=false, railPointer=null, railSpace=false, railReleasing=false;
    function resetQueueHold(){
      railPointer=null;railSpace=railReleasing=false;railDown=0;
    }
    const painted=new WeakMap();
    let stackRoom='',stackMore='More songs';
    function put(el,html){
      if(painted.get(el)===html)return false;
      const a=sh.activeElement, row=a?.dataset?.row!=null&&el.contains(a)?a.dataset.row:null, top=el.scrollTop;
      el.innerHTML=html;painted.set(el,html);el.scrollTop=top;
      if(row!=null){const back=[...el.querySelectorAll('.song[data-row]')].find(x=>x.dataset.row===row);if(back)back.focus({preventScroll:true});}
      return true;
    }
    let rawSnapshot=null,refreshing=false,checkedQueueFor='';
    let queueRevision=0,queueMoved=false;
    // A site receipt belongs to the exact report and stage activation checked
    // in this session. Keep the comparison in memory only. A local draft, a tag,
    // a previous attempt or an old receipt cannot recommend finishing a new song.
    const receipts=new WeakMap();
    // Clear and Done address one trip through the stage. Reviews and awards
    // remain with the submission. Only a positively different project can
    // retire a finish flag. A missing id never authorizes a second finish.
    function stageFlags(state,song){
      if(!state)return {};
      return state.finishedProject&&song?.projectId&&state.finishedProject!==song.projectId ?
        {...state,done:false,cleared:false}:state;
    }
    function reportStatus(d,song){
      const prior=d && receipts.get(d), state=stageFlags(d?.site,song);
      const same=!!prior && !!song && prior.id===song.id && prior.started===song.started && prior.attempt===song.attempt &&
        prior.projectId===song.projectId && prior.reviewId===state.reviewId && prior.revision===state.revision && !!state.decision;
      const match=same && prior.stamp===workSignature(d);
      const label=match?'Saved':same?'Unsaved':state.decision?'Check copy':'Draft';
      const finish=match && state.delivery!=='pending' && !state.done && !state.cleared;
      return {label,match,finish};
    }
    function rememberReport(d,song,stamp){
      receipts.set(d,{stamp,id:song.id,started:song.started,projectId:song.projectId,attempt:song.attempt,reviewId:d.site.reviewId,revision:d.site.revision});
    }
    function offerDone(){
      return !!current && !staged && !focus && host.dataset.mode!=='perform' && !preview() &&
        info?.state==='ready' && !!hostId() && !!acts()?.site?.().on && !waitForIdle() &&
        reportStatus(draft(current),current).finish;
    }
    function stagePaint(){
      const mode=stageState(), active=!!staged&&!focus&&mode!=='clear'&&mode!=='playing';
      const finish=offerDone(),going=typeof leavePaint==='function'&&leavePaint();
      $('finishReview').hidden=!finish||going;
      $('finishReview').title=finish?'Finish the review for '+[current.title,current.artist].filter(Boolean).join(' · '):'';
      // Another song picked while the live one leaves: Bring it live stays, and finishes the live one in the same press.
      const calm=going&&(!focus||host.dataset.mode==='perform'),looking=!!current&&!!focus;
      $('take').hidden=active||calm||(finish&&!info?.refresh);
      $('cue').hidden=active||calm||finish||looking||!acts()?.list?.()?.some(a=>a.id==='queue.cue'&&a.wired);
      $('returnNow').hidden=!looking;
      $('stageSite').hidden=$('stagePlay').hidden=!active;
      if(!active)return;
      const ready=stageReady(),title=staged.song.title||'the song';
      const door=ready&&playerDoor();
      const msg=!ready?'Waiting…':door?door.key:mode==='recover'?'Retry Play':'Play track';
      if(info?.playerState)$('stageSite').hidden=!!door||scopedReview();
      $('stagePlay').disabled=!ready||!!staged.busy||!!door?.off;
      $('stagePlay').title=msg+' · '+title;
      $('stagePlay').setAttribute('aria-label',$('stagePlay').title);
      $('stageSite').title='Open this track in the Site console · '+title;
      put($('stagePlay'),svg(door?'window':ready?'play':'onair')+(staged.busy?'Checking…':msg));
    }
    // ---- a decided song leaves by itself (Dec 24 evening, Ryan) ------------------------------------------------------
    // Only after the website confirmed the outcome AND the saved report card. It waits for the cards, shows the seconds,
    // and then takes the same guarded Done as the key, once. Everything is bound to this one appearance of the song.
    // Ryan: "It's got to be gone. I got to get ready for the next song."
    // Its cards stay on the picture after it left (Dec 25: "it's still there"), so the wait is short.
    const CARD_TIME={award:5,pass:5,gold:8};
    let leaving=null,nextUp=null;
    const finished=[];      // songs this desk finished, newest first, for this host only
    const sameTurn=(x,s)=>!!x&&!!s&&x.id===s.id&&x.started===s.started&&x.projectId===s.projectId&&x.attempt===s.attempt;
    function depart(s,seconds){
      leaving={id:s.id,started:s.started,projectId:s.projectId,attempt:s.attempt,owner:hostId(),left:seconds,at:Date.now()};
      stagePaint();
    }
    function leavePaint(){
      const on=!!leaving&&!staged&&sameTurn(leaving,current),bar=$('leaveBar');
      // Beside the verdict keys. Performance has no scorecard, so there it stands under the queue.
      const home=on?sh.querySelector(host.dataset.mode==='perform'?'.prepare':'.finish'):null;
      if(home&&bar.parentNode!==home)home.append(bar);
      bar.hidden=!on;
      if(on){
        const held=leaving.held;
        label('leaveText',held==='card'?'Card changed':held==='pause'?'Not paused yet':info?.quiet?'Website not answering':'Next in');
        label('leaveLeft',held||info?.quiet?'':String(Math.max(1,Math.ceil(leaving.left))));
        label('leaveNow',held==='card'?'Save & next':held==='pause'?'Try again':'Next now');
      }
      livePaint();
      return on;
    }
    // One line at the top and one row in the queue always say which song is live, whatever the host looks at.
    function livePaint(){
      const s=current||(staged?.song??null),on=!!s,going=!!leaving&&!!current&&sameTurn(leaving,current)&&!leaving.held;
      const how=!on?'':!current?'on its way':info?.quiet?'website not answering':going?'next in '+Math.max(1,Math.ceil(leaving.left)):
        current.playbackCheck==='starting'?'starting':reviewPath(null,current,false,0).label.toLowerCase();
      const name=on?s.title||'Untitled':'nothing yet';
      $('liveLine').dataset.on=$('liveRow').dataset.on=on?'yes':'no';
      label('liveName',name);label('liveRowName',name);label('liveState',how);label('liveRowState',how);
      $('liveRow').disabled=!current||!focus;$('liveRow').title=!on?'No song is live':focus?'Back to the live song':name+' is live';
      const mine=finished.filter(x=>x.owner===hostId()),last=mine[0];
      label('justDoneName',last?last.song.title+(mine.length>1?' +'+(mine.length-1):''):'nothing yet');
      $('justDone').disabled=!last;$('justDone').title=last?'Songs you finished from this desk.':'Songs you finish are listed here.';
    }
    function justDone(){
      const mine=finished.filter(x=>x.owner===hostId()).slice(0,5);if(!mine.length)return;
      pop('Just finished','<div class="justList">'+mine.map(x=>'<div><span><strong>'+esc(x.song.title||'Untitled')+'</strong><small>'+esc([x.song.artist,x.how].filter(Boolean).join(' · '))+'</small></span><button type="button" data-just="'+esc(x.song.id)+'">Open Site console</button></div>').join('')+'</div><small>The website has no way for this desk to bring a finished song back. Look for it in the Site console. Nothing is sent from here.</small><div class="dialogFoot"><button data-action="close">Close</button></div>');
    }
    // What a verdict key is waiting for, on the key itself: the website part, or grades.
    // Saturday's show: the website's review functions are not installed. Playing, grading and awards happen in the Site
    // console. This desk then takes no grade at all, names the live song, and notices by itself when it is finished.
    const siteMode=()=>!preview()&&!hardware()&&!!info&&!scopedReview()&&!!acts()&&!acts().site?.().on;
    const siteOff=()=>!!current&&!preview()&&!hardware()&&!!info&&!acts()?.site?.().on;
    const offWhy=()=>'LIVE Link cannot send this yet: '+(acts()?.site?.().issue||'the website part is not connected')+'.';
    function needPaint(d){
      const own=!!current&&!focus&&!!d,off=siteMode(),left=own&&!off&&!siteOff()?FIELDS.filter(f=>!d.grades[f[0]]).length:0;
      label('okNeed',left?'Grade '+left+' more '+(left===1?'row':'rows'):'');
      for(const id of ['passNeed','saveNeed'])label(id,left?left+' to grade':'');
      label('saveText',off||left?'Save':'Review & save');
      return off;
    }
    // What the website's own show feed has said about songs that were live here. Never a guess: a card names its exact song.
    const given=new Map(),heardCards=new Set(),past=[];
    const turnOf=s=>s?JSON.stringify([hostId(),s.id,s.attempt,s.started,s.projectId]):'';
    const sameWords=(a,b)=>!!a&&!!b&&String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
    const givenWords=s=>{const g=given.get(turnOf(s))||{};return [g.gold&&'Golden Buzzer given',g.award&&'Badge given',g.pass&&'Passed'].filter(Boolean).join(' · ');};
    function learn(list){
      if(!Array.isArray(list)||!hostId()||preview()||hardware())return;
      for(const m of list){
        if(typeof m?.id!=='string'||heardCards.has(m.id)||!['gold','award','pass'].includes(m.kind))continue;
        if(m.forSong===true){
          if(!current||!sameWords(m.title,current.title))continue;      // the desk is a moment behind: the feed says it again
          heardCards.add(m.id);const key=turnOf(current);given.set(key,{...given.get(key),[m.kind]:true});
          if(m.kind==='gold')goldGiven(current);
          statePaint();updateGuide();
        }else if(m.kind==='gold'){
          const old=past.find(x=>x.owner===hostId()&&sameWords(m.title,x.song.title)&&sameWords(m.artist,x.song.artist));
          if(!old||sameTurn(old.song,current))continue;
          heardCards.add(m.id);tooLate(old.song);
        }
      }
      while(heardCards.size>200)heardCards.delete(heardCards.values().next().value);
      while(given.size>60)given.delete(given.keys().next().value);
    }
    function tooLate(s){
      const d=draft(s);if(d.site.goldLate)return;
      d.site.buzzer=true;d.site.goldLate=true;delete d.site.goldAsk;keep(d);
      say('"'+(s.title||'The last song')+'" was given the Golden Buzzer. The song was over, so viewers did not see it.','need');
    }
    // ---- the Golden Buzzer key: pending, unknown, looking, confirmed. A song that may already have it is never asked for again. ----
    let goldLook=0;
    const goldAsked=s=>!!s&&!!draft(s).site.goldAsk&&draft(s).site.goldAsk===(s.projectId||s.started);
    const goldSafe=s=>'"'+(s.title||'This song')+'" may already have the Golden Buzzer. Do not give it again. This desk keeps looking.';
    function goldPaint(){
      const key=sh.querySelector('.buzzer');if(!key||key.dataset.state==='pending')return;
      const s=!focus&&current,want=!s?'':draft(s).site.buzzer?'confirmed':goldAsked(s)?(Date.now()<goldLook?'looking':'unknown'):'';
      if((key.dataset.state||'')===want)return;
      if(want)key.dataset.state=want;else delete key.dataset.state;
    }
    function goldGiven(s){
      const d=draft(s),waited=goldAsked(s);if(d.site.buzzer)return;
      d.site.buzzer=true;delete d.site.goldAsk;keep(d);goldPaint();
      if(siteMode())return;
      if(waited){say('The Golden Buzzer was given to "'+(s.title||'this song')+'".','ok');goldFound={s,d};goldRest();}
    }
    // The full card is saved only from the desk itself, so a yes that is learned over in the console waits for the host to come back.
    let goldFound=null;
    function goldRest(){
      const g=goldFound;if(!g||!hostId()||host.dataset.view!=='board'||$('modal').open||answering()||focus)return;
      goldFound=null;if(sameTurn(g.s,current))settle('gold',g.s,g.d);
    }
    // ---- a slow answer: this desk looks at what the website did, by itself, before the host is told anything ----
    let look=null;
    function lookLater(a,s,key,run,again){
      key.dataset.state='looking';say('No answer yet. Looking at what the website did…','need');
      look={a,s,key,run,again,owner:hostId(),n:0,next:Date.now()+1500};
    }
    async function lookTick(){
      goldPaint();goldRest();
      const L=look,now=Date.now();if(!L||L.busy)return;
      if(!hardware()&&awayHolds(L.owner)||probeOwed&&L.owner===hostId())return;      // the website is silent for a moment
      if(L.owner!==hostId()||hardware()){delete L.key.dataset.state;look=null;return;}
      if(now<L.next||refreshing||answering()||$('modal').open)return;
      L.busy=true;const seen=await L.run().catch(()=>'unknown');L.busy=false;
      if(look!==L)return;
      if(seen==='settled'){look=null;if(L.key.dataset.state==='looking')delete L.key.dataset.state;stagePaint();return;}
      if(++L.n<3){L.next=Date.now()+4000;return;}
      look=null;L.key.dataset.state='unknown';
      say((seen==='not yet'?'The website has not done it. ':'Still no answer. ')+'Press the key again. It looks first, and nothing is done twice.','need');
    }
    // ---- finished in the Site console: the song left the stage by itself ----
    let lastLive=null,missed=0,offered='',liveSeen=0;
    function noticeLeft(){
      // 'waiting' is an answer too: the website says that nothing is live, only its list could not be read.
      const unread=info.state==='waiting'&&!!hostId();
      if(info.state!=='ready'&&!unread||info.quiet)return;
      if(info.queueReady){
        const back=finished.findIndex(x=>x.unsure&&x.owner===hostId()&&songs.some(s=>s.id===x.song.id));
        if(back>=0){finished.splice(back,1);if(nextUp?.after)nextUp=null;}      // it was only put back in the queue
      }
      const old=lastLive;if(current)liveSeen=Date.now();
      if(old&&(old.owner!==hostId()||sameTurn(old.song,current))){missed=0;lastLive=current?{song:current,owner:hostId()}:null;return;}
      if(old&&!current&&++missed<2)return;      // one empty reading is not a finish
      missed=0;lastLive=current?{song:current,owner:hostId()}:null;
      if(!old)return;
      old.left=Date.now();past.unshift(old);past.length=Math.min(past.length,6);
      if(!siteMode()||songs.some(x=>x.id===old.song.id)||finished.some(x=>x.song.id===old.song.id&&x.song.projectId===old.song.projectId))return;
      const g=given.get(turnOf(old.song))||{};
      const how=g.gold?'Golden Buzzer':g.award?'Approved':g.pass?'Passed':'',unsure=!how&&!info.queueReady;
      finished.unshift({song:old.song,owner:hostId(),unsure,how:how||(unsure?'No longer live. How it ended is not known':'Finished on the site')});finished.length=Math.min(finished.length,20);
      if(!current&&!focus)nextUp={after:old.song,owner:hostId(),want:nextUp?.want||null,at:Date.now(),wait:900000};
    }
    function nudge(d){
      lightRows(each,d,true);
      say('Grade all six rows first. Still empty: '+FIELDS.filter(f=>!d.grades[f[0]]).map(f=>f[1]).join(', ')+'. Lyrics and vocals allow N/A.','need');
    }
    // What a confirmed outcome leads to. Without a confirmed report card the song always stays.
    function settle(a,s,d){
      if(a==='done'||a==='clear'){
        leaving=null;
        if(!finished.some(x=>x.song.id===s.id&&x.song.projectId===s.projectId))finished.unshift({song:s,owner:hostId(),how:a==='clear'?'Removed':d.site.decision==='passed'?'Passed':d.site.decision==='awarded'?'Approved':'Done'});
        finished.length=Math.min(finished.length,20);
        if(a==='done')nextUp={after:s,owner:hostId(),want:nextUp?.want||null,bring:!!nextUp?.bring,at:Date.now()};
        stagePaint();return;
      }
      const report=reportStatus(d,s);
      if(a==='gold'){
        if(report.finish){depart(s,CARD_TIME.gold);return;}
        const rows=FIELDS.filter(f=>!d.grades[f[0]]).map(f=>f[1]);
        if(rows.length)say('Golden Buzzer confirmed. Grade '+rows.length+' more, or this song stays: '+rows.join(', ')+'.','need');
        else if(!d.site.decision)saveGold(s,d);
        else say('Golden Buzzer confirmed. This song stays: check its report card, then press Done.','need');
        return;
      }
      if(!isGrade(a))return;
      // The changed card is saved: the song goes on leaving.
      if(report.finish&&leaving?.held==='card'&&sameTurn(leaving,s)){leaving.held='';leaveNow();return;}
      if(report.finish&&(a!=='review'||d.site.buzzer))depart(s,CARD_TIME[a]||CARD_TIME.gold);
      else if(a!=='review'&&!report.finish)say('Saved, but the website is still working on it. This song stays. Check it, then press Done.','need');
    }
    // All six rows were graded when the Golden Buzzer was confirmed: its report card is saved the same careful way.
    let goldSaving=false,askedAt=0;
    async function saveGold(s,d){
      let checked;goldSaving=true;askedAt=Date.now();
      try{checked=await checkCard('review',s,d);}finally{goldSaving=false;}
      if(!sameTurn(s,current)||focus||preview())return;
      if(!checked){if(reportStatus(d,s).finish&&!leaving)depart(s,CARD_TIME.gold);return;}
      pressedKey=$('saveKey');checkedCard={...checked,action:'review',stamp:workSignature(d)};
      confirmed('review');
    }
    const answering=()=>sh.querySelector('.buzzer')?.dataset.state==='pending'||['okKey','passKey','saveKey','doneKey','clearKey'].some(id=>$(id)?.dataset.state==='pending');
    // Another song picked while the website answers would lose that answer. Never longer than 40 seconds.
    const pickWaits=()=>(goldSaving||answering()||$('take')?.dataset.state==='pending')&&Date.now()-askedAt<40000;
    function leaveTick(){
      if(!leaving)return;
      const t=Date.now(),gone=Math.min(2000,Math.max(0,t-leaving.at));leaving.at=t;
      if(leaving.owner!==hostId()||hardware()||current&&!sameTurn(leaving,current)){leaving=null;stagePaint();return;}
      // An open box, a press the website has not answered and a silent website all hold the clock.
      if(!current||staged||info?.state!=='ready'||info.quiet||$('modal').open||answering()){leavePaint();return;}
      const report=reportStatus(draft(current),current);
      if(!report.finish){
        // A small change after the decision holds the countdown. One press saves it, or changing it back goes on.
        if(report.label==='Unsaved'){if(leaving.held!=='card'){leaving.held='card';stagePaint();say('The card changed, so this song stays. Press Save & next when it is right.','need');}return;}
        leaving=null;stagePaint();return;
      }
      if(leaving.held==='card'||leaving.held==='pause'&&!leaving.idle&&idleForFinish()){leaving.held='';leaving.left=Math.max(3,leaving.left);stagePaint();}
      if(leaving.held){leavePaint();return;}
      leaving.left-=gone/1000;
      if(leaving.left<=0)leaveNow();else leavePaint();
    }
    function leaveNow(bring=false){
      if(!leaving||!sameTurn(leaving,current)||staged||info?.state!=='ready'||info.quiet||answering()||!acts()?.site?.().on)return;
      const card=draft(current),ready=reportStatus(card,current).finish,want=focus?.id||leaving.want||null;
      if(!ready&&leaving.held==='card'){
        leaving.want=want;if(focus){focus=null;queuePaint();currentPaint();}
        if(!score(card.grades).complete){nudge(card);return;}
        saveGold(current,card);return;
      }
      leaving=null;
      if(!ready||waitForIdle()){stagePaint();say(ready?finishNeedsIdle:'This song stays. Check its report card first.','need');return;}
      // The song the host was already looking at comes first.
      nextUp=want?{want,bring}:null;focus=null;pressedKey=$('doneKey');checkedCard=null;
      stagePaint();currentPaint();confirmed('done',true);
    }
    // The finished song has gone from the site: the next one is picked, ready for one press.
    function offerNext(){
      if(!nextUp?.after)return;
      const {after,owner,want,at,bring,wait=120000}=nextUp;
      if(awayHolds(owner))return;
      if(owner!==hostId()||staged||focus||Date.now()-at>wait||current&&!sameTurn(after,current)){nextUp=null;return;}
      if(current||!songs.length)return;
      const open=songs.filter(s=>s.id!==after.id&&!siteOnly(s)),next=open.find(s=>s.id===want)||open[0];
      nextUp=null;
      // The press that finished the last song asked for this one too. It goes on only onto an empty, confirmed stage.
      if(next&&bring&&next.id===want&&Date.now()-at<30000)Promise.resolve().then(()=>{
        if(owner!==hostId()||focus?.id!==want||current||staged||refreshing||info?.state!=='ready'||info.quiet||preview()||!acts()?.site?.().on||$('modal').open)return;
        pressedKey=$('take');checkedCard=null;confirmed('take');
      });
      if(next){
        focus=next;offered=next.id;
        // Still in the console: its next Play key is shown there, so the host need not come back in between.
        if(siteMode()&&host.dataset.view==='console'&&(!guide||!SIDE_GUIDES.includes(guide.action)))ringPlay(next);
        say((next.title||'The next song')+' is ready. Press Bring it live.','ok');
      }
    }
    // Explicitly open the live player when it has never been mounted.
    // Merely staging a song must not sign in, navigate or start any audio.
    // keys: ask for the player keys, which stay with the live song while the host looks at another.
    function playerDoor(keys=false){
      if(!info?.playerState||!current||focus&&!keys||preview()||hardware()||info.playerState==='ready')return null;
      if(scopedReview())return {key:'Player off',off:true,hint:'This rehearsal has no isolated player. '+
        (waitForIdle()?'Done and Remove song need a confirmed pause or end.':'Playback is off. You can check the queue and song details.')};
      if(info.playerState==='loading')return {key:'Opening…',off:true,hint:'Opening the website player. Wait for it to finish loading.'};
      const signin=info.playerState==='signin';
      return {key:signin?'Sign in':'Open player',off:false,
        hint:signin?'Sign in to the website here. Return to grading and press Play.':
          'Open the website player here once. Check the title, then press Play.'};
    }
    function queuePaint(){
      stagePaint();
      // Keep the native button until its click. Bound a lost input sequence even
      // when the OS sent no cancellation. Other library controls keep the short timeout.
      const expiry=railPointer!==null || railSpace ? 30000 : 4000;
      if(railReleasing||(railDown && Date.now()-railDown<expiry)){railOwed=true;return;}
      resetQueueHold();
      railOwed=false;
      if(info?.state==='hardware'){
        label('upcount','');label('qsize','—');
        label('libcap','Songs off');
        put($('pinned'),'<div class="practiceDoor"><b>Try a full review here</b><span>Pick a song, bring it live, play it, grade it and save. The made-up songs stay on this computer.</span><button id="practiceStart" type="button">Start practice</button><small>The real queue and Spotlight Crate are off in this hardware check.</small></div>');
        put($('stack'),'<p class="empty">Open connected Show 3.1 to check the queue. Find Spotlight Crate in Site console → Live Control.</p>');
        put($('take'),'Queue off');
        $('take').setAttribute('aria-label','Queue off in hardware check');
        $('find').hidden=true;
        $('route').hidden=true;
        host.dataset.song='check';
        each('.library button, #cueTools button, .cover, #toConsole, #transport button',el=>{
          el.disabled=true;el.title='Website songs are off in this hardware check.';
        });
        const door=$('practiceStart');if(door){door.disabled=false;door.title='Try the whole review with made-up songs. Nothing is sent or kept.';}
        return;
      }
      const ready=info?.state==='ready'&&info.queueReady;
      const boosted=songs.filter(s=>tier(s)).length;
      label('upcount',ready&&boosted?boosted+' BOOSTED':'');
      label('qsize',ready&&Number.isSafeInteger(info.total)?String(info.total):ready?String(songs.length):'—');
      const query=$('find').value.toLowerCase().trim();
      const focusedRow=sh.activeElement?.dataset?.row;
      // Never fill unknown slots with empty placeholders. One safe jump to the
      // actual web queue stays usable even while the device service is down.
      const pendingRead=!songs.length&&refreshing;
      const unavailable=!songs.length&&!ready&&!preview()&&(info?.issue||pendingRead||info?.refresh);
      if(unavailable){
        const title=pendingRead?'Checking the queue…':info.issue||'Queue needs a refresh';
        const restricted=acts()?.site?.().review_scope==='review_only_v1';
        const reason=restricted?(pendingRead?'Checking the rehearsal connection.':'Refresh the rehearsal queue before choosing a song.'):
          pendingRead?'You can open the full queue while you wait.':
          info.issue==='Check the host link'?'Sign in to the site as this host and check pairing.':
          info.issue==='Too many queue checks'?'Wait a moment before trying again.':
          info.issue?'Use the Site console to play and grade. Your song count is unknown.':'Refresh before choosing a song.';
        put($('pinned'),'<div class="queueService"><b>'+esc(title)+'</b><span>'+esc(reason)+'</span>'+
          (restricted?'<button type="button" id="trialRefresh" '+(pendingRead?'disabled':'')+'>Refresh queue</button>':
          '<button type="button" id="fullQueue" aria-label="Open the full queue in the Site console">'+svg('window')+'Full queue</button>')+'</div>');
      }else put($('pinned'),songs.slice(0,3).map(row).join('')+Array.from({length:Math.max(0,3-songs.length)},(_,i)=>'<div class="song" style="color:#ababba;grid-template-columns:1fr;padding:12px">'+(i||songs.length?'Open spot':info?.refresh?'Refresh to see the paired queue':info?.state==='conflict'?'Match the player to one live song first':ready?'The queue is clear':'Waiting for the website queue')+'</div>').join(''));
      const rest=lib==='queue'?songs.map((s,i)=>i<3&&!query?'':!query||((s.title||'')+' '+(s.artist||'')).toLowerCase().includes(query)?row(s,i):'').join(''):'';
      const more=ready&&Number.isSafeInteger(info.total)?Math.max(0,info.total-songs.length):0;
      // the WHOLE queue the app receives (private-review-data.js sends up to 60): the top three pinned, the rest scroll here
      const fresh=put($('stack'),(lib==='crate'?'<p class="empty">The Spotlight Crate list is on the Site console tonight. The app does not receive it yet, so nothing is shown here.</p>'
        :rest||'<p class="empty">'+(unavailable?'Waiting for a confirmed list.':query?'No matching submissions':more?more+' more on the Site console. The app receives the first '+songs.length+'.':ready?'No other songs in the queue':'Waiting for the website queue')+'</p>')
        +(rest&&more&&!query?'<p class="empty">'+more+' more on the Site console.</p>':''));
      // A refreshed submission can cross between the pinned and scrolling lists.
      if(focusedRow!=null && !sh.activeElement){
        const target=[...sh.querySelectorAll('.library .song[data-row]')].find(el=>el.dataset.row===focusedRow);
        target?.focus({preventScroll:true});
      }
      const room=$('deck')?.style?.height;   // measured when the list or the window changes, not on every pass
      if(fresh||room!==stackRoom){stackRoom=room;stackMore=moreSongs($('stack'),songs.length-3);}
      label('libcap',unavailable?'Website queue':query?'Search results':lib==='queue'?stackMore:'Bonus plays');
      each('[data-library]',el=>el.setAttribute('aria-pressed',String(lib===el.dataset.library)));
      each('.song[data-row]',el=>{const s=songs.find(x=>String(x.id)===el.dataset.row);art(el.querySelector('img'),el.querySelector('.ph'),s);});
      const n=focus?songs.indexOf(focus)+1:0, tag=n?' #'+String(n).padStart(2,'0'):'';
      const path=info?.refresh ? {step:1,next:refreshing?'Refreshing…':'Refresh queue',hint:'Read the paired queue again before selecting a song.'} :
        info?.state==='conflict' ? {step:1,next:'Check stage',hint:'Open the Site console and leave one matching track on stage.'} :
        !focus && siteOnly(songs[0]) ? {step:1,next:'Open console',hint:'First title missing. Check Site console before choosing another song.'} :
        reviewPath(focus,current,acts()?.site?.().on,songs.length);
      const cue=acts()?.list?.()?.some(a=>a.id==='queue.cue'&&a.wired);
      $('cue').dataset.back=cue?'no':'yes';
      $('cue').title=cue?'Listen privately':current?'Go back to the song that is live':'Go back without picking a song';
      $('take').title=path.hint;
      $('take').setAttribute('aria-label',path.next+' · '+(focus?.title||songs[0]?.title||'Site console'));
      $('take').dataset.step=String(path.step);
      // With a song live, the next step is to play or grade it. The queue key steps back until that song pauses.
      $('take').dataset.quiet=current&&(!path.queued||path.playing)?'yes':'no';
      const first=!path.queued&&!current&&!staged&&/^(Bring it live|Find Play)/.test(path.next)&&!!songs[0];
      const show=path.queued||first?'#'+String(n||1).padStart(2,'0')+' · ':'';
      put($('cue'),cue?svg('headphone')+'Cue'+tag:svg('arrow')+'Back');
      put($('take'),svg(path.queued||first?'play':'list')+show+path.next);
      $('cue').disabled=!focus;
      const song=shown(),video=$('openPlayer');
      sh.querySelector('button[data-action="story"]').disabled=!song;
      video.disabled=!song||['audio','song'].includes(song.type);
      video.title=video.disabled?'Available for video submissions':'Check this title in the Site console before playback';
      $('take').disabled=refreshing && !!(info?.refresh||info?.signedAt||!songs.length);
      if(pendingRead&&!staged){
        put($('take'),'Checking…');$('take').setAttribute('aria-label','Checking the paired queue');$('take').title='Full queue opens the website while we check.';
      }
      paintRoute(path);
    }
    function paintRoute(path){
      const finish=offerDone(), last=$('route').lastElementChild;
      if(last)last.textContent=finish?'4 Done':'4 Grade & decide';
      const active=!focus&&info?.state==='ready';
      path=deskGuide(path,active&&staged?stageState():'clear',active?current:null,finish,heard);
      const door=active&&!finish&&info?.playerState&&playerDoor();
      if(door)path={step:3,hint:door.hint};
      $('route').title=path.hint;
      $('route').setAttribute('aria-label','Step '+path.step+'. '+path.hint);
      [...$('route').children].forEach((el,i)=>el.dataset.phase=i+1===path.step?'now':i+1<path.step?'past':'next');

    }
    // ---- centre card ---------------------------------------------------------------------------------------------
    let editorKey=null;
    function selectTrack(s){
      if(typeof pickWaits==='function'&&pickWaits()){say('Waiting for the site to answer. Pick the next song in a moment.','need');return;}
      if(siteOnly(s)){if(focus)selectTrack(null);say('Title missing. Check this row in the Site console.','need');return;}
      if(staged&&s?.id===staged.song.id){say((s.title||'This song')+' is already on its way. Open Site player to check it.','need');return;}
      if(s&&staged){
        staged=null;
        if(info?.state==='ready')current=info.song||null;
      }
      focus=s?.id!==current?.id?s||null:null;
      queuePaint();currentPaint();clock();
      say(focus?'Selected '+(focus.title||'Untitled')+'. '+reviewPath(focus,current,acts()?.site?.().on,songs.length).hint:current?'Back to '+(current.title||'the live song')+'.':'Nothing picked. Pick a song in the queue.');
    }
    // Dec 24, Ryan: the kind of work picks the place. The website's own rule names it; any other kind only gets the badge.
    const placeOf=s=>({'AI Radio':'radio',AIflix:'flix'})[s&&acts()?.catalogName?.(s.type)]||'';
    function currentPaint(){
      const s=shown(), on=!!s, connected=info?.state==='ready';
      label('okText',STEP_NAMES[placeOf(s)]||'Approve');
      $('current').dataset.empty=String(!on);
      // The scorecard belongs to the song that is live. In every other state it is dim and says what it waits for.
      const onSite=siteMode(),blind=onSite&&!songs.length&&info?.state!=='ready',open=!!current&&!focus&&!onSite;
      host.dataset.song=info?.state==='hardware'?'check':onSite&&!focus&&(current||blind)?'site':open?'live':current?'other':staged?'soon':focus?'picked':'none';
      const here=$('bringHere'),offer=!onSite&&!!focus&&['picked','other'].includes(host.dataset.song);here.hidden=here.disabled=!offer;label('bringHere',offer?'Bring '+(focus.title||'this song')+' live':'');
      host.toggleAttribute?.('data-onsite',onSite);
      $('siteGrade').hidden=host.dataset.song!=='site';$('siteGradeKey').hidden=!current;
      label('siteGradeText',current?'Grade in the Site console':'Play and grade in the Site console');
      art($('art'),$('artPh'),s);
      label('title',on?s.title||'Untitled':info?.state==='conflict'?'Check the active track':info?.issue|| (info?.refresh?'Refresh the queue':connected?'No track selected':info?.state==='offline'?'The website is offline':info?.state==='waiting'?'Waiting for the host link':'No song feed yet'));
      $('title').title=on?s.title||'':'';label('artTitle',on?s.title||'':'');label('artist',on?s.artist||'':'');
      label('handle',on&&s.handle?'@'+s.handle:'');label('entries',on&&s.entries!=null?'· '+s.entries+' submitted':'');
      label('storyLine',on?(s.note||''):info?.state==='conflict'?'Open Check stage and match the player to one active track.':info?.issue?'Open Full queue to work on the site. Check the title there before you press Play.':info?.refresh?'Press Refresh queue to check the latest titles.':connected?'Pick a row on the left to look at it, or play a track on the site.':'Open the Site console and sign in with your host account. The queue appears here by itself.');
      const {playing,queued,label:state}=reviewPath(focus,current,acts()?.site?.().on,songs.length),live=on&&!queued;
      label('simLabel',info?.state==='conflict'?'CHECK STAGE':!on&&info?.refresh?(info.readFailed?'CHECK QUEUE':'QUEUE EXPIRED'):state==='ON STAGE'?'LIVE':state);$('simLabel').dataset.playing=playing&&!queued?'yes':'no';
      $('current').dataset.selected=queued?'yes':'no';
      $('play').title=current?(playing?'Pause ':'Play ')+(current.title||'the live song'):focus?'Bring '+(focus.title||'this song')+' live':'Open the site player';
      $('play').setAttribute('aria-label',$('play').title);
      label('mediaType',on?(videoType(s.type)?'VIDEO':'SONG'):'');
      const t=on?tier(s):'';$('paid').hidden=!t;label('paid',t+(on&&s.sparks!=null?' · '+s.sparks+' Sparks':''));$('paid').style.setProperty('--tone',tone(t));
      $('look').hidden=!on||live;label('look',current?'Looking at: '+(s?.title||'Untitled'):'Not live yet');
      $('play').innerHTML=svg(playing?'pause':'play');
      if(staged&&!focus){
        const mode=stageState(),ready=stageReady();
        if(!ready){
          label('title',staged.song.title||'Untitled');label('artist',staged.song.artist||'');
          label('simLabel',staged.mismatch?'CHECK PLAYER':'ON ITS WAY');
        }else label('simLabel',mode==='recover'?'CHECK PLAYER':'READY TO PLAY');
        label('storyLine',!ready?'It is on its way. Open Site player if it takes long.':
          mode==='recover'?'Player unavailable. Open Site player or retry here.':'It is live. Press Play track.');
        paintRoute({step:3,hint:$('storyLine').textContent});
      }
      if(!focus&&current?.playbackCheck){
        const waiting=current.playbackCheck==='starting';
        label('simLabel',waiting?'STARTING':'CHECK PLAYER');
        label('storyLine',waiting?'Listening for playback to start…':'The player clock has not moved. Retry Play when the track is ready.');
        paintRoute({step:3,hint:$('storyLine').textContent});
      }
      const door=playerDoor(true);
      if(door){
        if(!focus){label('simLabel',door.off?'PLAYER WAIT':'SITE PLAYER');label('storyLine',door.hint);}
        $('play').title=door.key+' · '+current.title;
        $('play').setAttribute('aria-label',$('play').title);
        $('play').innerHTML=svg('window');
        if(!focus)paintRoute({step:3,hint:door.hint});
      }
      if(!$('play').getAttribute('aria-busy'))$('play').disabled=!!door?.off;
      gainView();
      scorePaint();tagsPaint();
      const d=draft(s);
      // A queue refresh can change the song while a host is typing.
      for(const [id,value] of [['feedback',d?.feedback],['pubVerdict',d?.pub]]){
        const field=$(id);
        if(editorKey!==d?.key && sh.activeElement===field)field.blur();
        if(editorKey!==d?.key || sh.activeElement!==field)field.value=value||'';
      }
      editorKey=d?.key;
      each('[data-state]',el=>{if(!['pending','looking'].includes(el.dataset.state)&&el.dataset.action!=='gold')delete el.dataset.state;});goldPaint();
      for(const el of sh.querySelectorAll('#review button,#review textarea'))if(!el.closest('.fx')&&el.id!=='siteGradeKey')el.disabled=!open;
      // An upcoming selection is a private draft. Finish, cards and verdicts
      // always address the current track. The actual player keeps its title.
      each('[data-action]',el=>{
        const waiting=['done','clear'].includes(el.dataset.action)&&waitForIdle();
        trialKey(el,waiting||trialBlocked(el.dataset.action),waiting?finishNeedsIdle:trialHelp);
        if(el.dataset.trialLock)return;
        if(['review','pass','award','reveal','gold','done','clear','present','intro'].includes(el.dataset.action)){
          el.disabled=queued||!current||onSite&&!['present','intro'].includes(el.dataset.action);
          if(queued)el.dataset.blocked='yes';else delete el.dataset.blocked;
        }
      });
    }
    function statePaint(){
      const d=draft(shown()), any=d&&(Object.keys(d.grades).length||d.tags.length||d.feedback||d.pub||d.top);
      // what the SITE has confirmed for this song (from a confirmed answer, or the official grade in the snapshot). Never a guess.
      const item=shown(), receipt=d&&catalogResults.get(d);
      const here=receipt&&!preview()&&!focus&&receipt.started===item.started&&receipt.projectId===item.projectId&&receipt.type===item.type;
      if(awardNotice&&(!here||awardNotice!==receipt))say('');
      const tagText=here?receipt.text:'';
      $('catalog').hidden=!tagText;label('catalog',tagText);
      $('catalog').title=here?receipt.note:'';
      if(here)$('catalog').setAttribute('aria-label',receipt.note);else $('catalog').removeAttribute('aria-label');
      $('catalog').style.setProperty('--tone',here&&receipt.placed?'var(--mint)':'var(--gold)');
      const st=stageFlags(d?.site,item), bits=[];
      if(shown()?.grade)bits.push('Top 40 · '+shown().grade);
      if(st.decision){
        const earlier=receipts.get(d);
        const prior=earlier&&item&&earlier.projectId!==item.projectId;
        bits.push(st.decision==='awarded'?'Badge awarded':prior?'Previous review':st.decision==='passed'?'Passed':'Saved on site');
      }
      if(st.delivery==='pending')bits.push('Alert pending');
      if(st.buzzer)bits.push('Golden Buzzer given');if(st.done)bits.push('Done');if(st.cleared)bits.push('Removed');
      label('songState',bits.join(' · '));
      const off=needPaint(d),told=current&&!focus?givenWords(current):'';
      if(off&&told)label('songState',told);
      label('siteGradeNote',!current?'The queue does not reach this desk right now.':told?told+'. Press Done there when you are finished.':'Play it there. Give six grades, then award or pass, Confirm, and Done.');
      label('buzStat',off?(told.startsWith('Golden')?'Given to this song':'In the Site console'):scopedReview()?'Awards off in rehearsal':st.buzzer?'Given to this song':focus&&current?'Go back to the live song first':goldAsked(current)?'No answer yet':'You have one a day');
      const result=reportStatus(d,shown()), pending=st.delivery==='pending';
      label('reviewState',result.label==='Draft'?'Not saved yet':result.label);
      $('reviewState').dataset.saved=result.match?'yes':'no';
      $('reviewState').title=(result.match?'Report saved on site. '+(pending?'Alert pending. ':''):
        st.decision?'Check local changes against the saved report. ':'Grades and text stay on this PC until you save. ')+'Press for the list.';
      const tag=result.match?'SAVED':result.label==='Unsaved'?'UNSAVED':st.decision?'CHANGED':'';
      label('privateStatus','ONLY THE ARTIST SEES THIS'+(tag?' · '+tag:''));
      label('publicStatus','VIEWERS SEE THIS'+(tag?' · '+tag:''));
      stagePaint();
      if(!staged&&!focus&&current&&info?.state==='ready')paintRoute();
      {const r=d&&score(d.grades);label('outgrade',!d?'':r.complete?r.grade+'  '+r.x.toFixed(2)+' / 4':Object.keys(d.grades).length+' / 6');}
    }
    let litFor=null;
    function scorePaint(){
      if(!$('matrix').children.length)$('matrix').innerHTML=FIELDS.map(([id,name,full])=>'<div class="criterion" data-field="'+id+'" role="group" aria-label="'+esc(full)+'"><label title="'+esc(full)+'">'+esc(name)+'</label>'+LETTERS.map(k=>k==='N/A'&&!NA_ROWS.has(id)?'':'<button class="'+(k==='N/A'?'na':'')+'" data-grade="'+id+':'+k+'" aria-label="'+esc(full)+', '+k+'">'+k+'</button>').join('')+'</div>').join('');
      const d=draft(shown());
      each('[data-grade]',el=>{const [k,g]=el.dataset.grade.split(':');el.setAttribute('aria-pressed',String(!!d&&d.grades[k]===g));});
      lightRows(each,litFor===d?d:null,false);litFor=d;
      statePaint();
    }
    function tagsPaint(){
      if(!$('tags').children.length)$('tags').innerHTML=TAGS.map(([id,n],j)=>'<button class="tag" style="--tone:'+tagColors[j]+'" data-tag="'+id+'">'+svg(id)+esc(n)+'</button>').join('');
      const d=draft(shown()), set=new Set(d?.tags||[]);
      each('[data-tag]',el=>el.setAttribute('aria-pressed',String(set.has(el.dataset.tag))));
      label('tagCount',set.size+' / '+TAG_LIMIT);
      label('tagHint',set.size<TAG_LIMIT?'Add tags to the song itself in the Site console':'Remove one to change your picks');statePaint();
    }
    // ---- sound pads: a mirror of the desk's own sampler (desk-instruments.js). The adapter presses the real pad. ----
    let activePad=null,endedPad=0;
    function drawPad(){
      each('[data-pad]',el=>{
        const live=activePad?.id===el.dataset.pad;
        el.classList.toggle('active',live);
        el.dataset.playing=String(live);
      });
      label('fxActivity',activePad?.name||'Ready');
    }
    window.addEventListener('rv-pad-ended',ev=>{
      const {id,token}=ev.detail||{};
      if(typeof id!=='string'||!Number.isSafeInteger(token)||token<=0)return;
      endedPad=Math.max(endedPad,token);
      if(!activePad||token<activePad.token||id&&id!==activePad.id)return;
      activePad=null;drawPad();
    });
    function padsPaint(){
      const real=[...document.querySelectorAll('.mx-audio .mx-cart [data-play]')].slice(0,6);
      const bank=document.querySelector('.mx-audio [data-fx][aria-pressed=true]');
      label('sfxBank',bank?'Set: '+bank.textContent.trim():'Bank');
      const sig=real.map(b=>b.dataset.play).join();
      if($('soundpads').dataset.sig===sig&&sig)return;
      $('soundpads').dataset.sig=sig;
      $('soundpads').innerHTML=real.length?real.map((b,j)=>{const shape=window.RVSoundShapes?.[b.dataset.play]||[];
        const path=shape.map((a,i)=>'M'+(1+3*i)+','+(15-a*.132)+'v'+Math.max(1,a*.264)).join('');
        return '<button class="pad" style="--tone:'+tones[j%6]+'" data-pad="'+esc(b.dataset.play)+'"><i>'+String(j+1).padStart(2,'0')+'</i><span>'+esc(b.querySelector('span')?.textContent.trim()||b.dataset.play)+'</span><div class="sampleWave"><svg viewBox="0 0 120 30" preserveAspectRatio="none" stroke="currentColor" stroke-width="2"><path d="'+path+'"/></svg></div></button>';}).join('')
        :'<p class="empty" style="grid-column:1/-1">The sound pads load with the Performance desk.</p>';
      drawPad();
    }
    // ---- transport: the site player's clock; the REAL peaks when the app has them, a plain bar when it does not ----
    let waveOn=null,glideRaf=0;
    function wavePaint(done,duration,measure){
      (waveOn??=waveView($('wave'))).draw(peaks,done,duration,draft(current)?.marks||[],measure);
    }
    // The site reports a position every two seconds. Between reports the playhead glides, and repaints only when it
    // has moved half a pixel. It rests when the song, the page or the board does.
    function songAt(p){
      const dt=p?.playing&&Number.isFinite(p.at)?Math.max(0,Math.min(4,(Date.now()-p.at)*.001)):0;
      const end=p&&Number.isFinite(p.duration)&&p.duration>0?p.duration:null;
      return {end,sec:p&&Number.isFinite(p.position)?Math.min(end??Infinity,Math.max(0,p.position+dt)):null};
    }
    function headPaint(sec,end,measure){
      if(peaks&&end)wavePaint(sec!=null?sec/end:0,end,measure);
      else $('bar').firstElementChild.style.width=(end&&sec!=null?100*sec/end:0)+'%';
    }
    function glide(){
      glideRaf=0;
      const p=current?.playback;
      if(!p?.playing||root.hidden||document.hidden||host.dataset.view!=='board'||practice?.active())return;
      const {end,sec}=songAt(p);headPaint(sec,end,false);
      glideRaf=requestAnimationFrame(glide);
    }
    const validPeaks=r=>r&&r.duration>0&&['peaks','low','mid','hi'].every(k=>(Array.isArray(r[k])||ArrayBuffer.isView(r[k]))&&r[k].length>8&&r[k].length===r.peaks.length);
    function clock(){
      const {end,sec}=songAt(current?.playback);
      lastSec=sec;lastEnd=end;
      const enabled=canAdjust()&&!!end&&sec!=null;
      for(const cursor of [$('wave'),$('bar')]){
        cursor.tabIndex=enabled?0:-1;
        cursor.setAttribute('aria-disabled',String(!enabled));
        cursor.setAttribute('aria-valuenow',String(end&&sec!=null?Math.round(100*sec/end):0));
        cursor.setAttribute('aria-valuetext',end&&sec!=null?seconds(sec)+' of '+seconds(end):'Position unavailable');
        cursor.title=info?.state==='hardware'?'Website player off in hardware check.':enabled?'Drag to move the live song. Arrow keys move five seconds.':'Bring a song live and wait for its position.';
      }
      label('pos',seconds(sec));label('left',end!=null&&sec!=null?'−'+seconds(Math.max(0,end-sec)):'--:--');
      const id=current?.id||'';
      if(id!==peakKey){peakKey=id;peaks=null;
        if(id&&api?.waveform)Promise.resolve(api.waveform(id)).then(r=>{if(peakKey===id&&r&&r.id===id&&validPeaks(r))peaks=r;}).catch(()=>{});}
      const real=!!(peaks&&end);
      $('wave').hidden=!real;$('bar').hidden=real;
      headPaint(sec,end,true);
      if(current?.playback?.playing&&!glideRaf)glideRaf=requestAnimationFrame(glide);
      const title=[current?.title||'Untitled',current?.artist].filter(Boolean).join(' · ');
      label('srcNote',info?.state==='hardware'?'Hardware check · Player, recording and clips off':!current?(staged?'Website player · the song is on its way':'Website player · pick a song first'):
        (current.playback?.observedOnly?'Check player':current.playback?.playing?'Playing':'Player')+' · '+title+(real?'':' · Progress only'));
      $('srcNote').title=$('srcNote').textContent;
    }
    // ---- the snapshot --------------------------------------------------------------------------------------------
    function checkPerformQueue(){
      // Studio can open before the first Review visit. A current device
      // scope and an empty public list allow the same read-only fallback
      // as Review. Never repeat this on each snapshot or for a demo.
      if(root.hidden||document.hidden||root.dataset.page!=='perform'||host.dataset.mode!=='perform'||
        preview()||hardware()||refreshing||!['ready','waiting'].includes(rawSnapshot?.state)||
        rawSnapshot.queue?.length||info?.signedAt||info?.refresh)return;
      const owner=hostId();
      if(owner&&owner!==checkedQueueFor)refreshQueue(false);
    }
    async function refreshQueue(force,notify=force){
      if(preview()||hardware()||refreshing)return;
      checkedQueueFor=hostId();
      refreshing=true;queuePaint();
      // Only an open desk with no public rows for this same host needs
      // a second read if a successful reply arrived too late to use.
      const origin=checkedQueueFor;
      const needsList=scope=>!!origin && origin===scope && hostId()===origin &&
        !preview() && !hardware() && !root.hidden && !document.hidden &&
        ['review','perform'].includes(root.dataset.page) &&
        ['waiting','ready'].includes(rawSnapshot?.state) && !rawSnapshot.queue?.length;
      try{await acts()?.probe?.(force,needsList);}catch{}
      finally{refreshing=false;}
      if(rawSnapshot)take(rawSnapshot);
      lockMarks();
      if(hardware())return;
      if(notify)say(info?.state==='conflict'?'Match the active track in the Site console.':
        info?.signedAt ? (current&&!focus?'Queue refreshed. Your song is still live.':
          songs.length?'Paired queue refreshed. Pick a track.':'No waiting songs on the paired queue.') :
        info?.readFailed?(info.issue||'The paired queue did not answer')+'. Try Refresh queue again or use Full queue.':
          'Check the queue in the Site console.',info?.signedAt?'ok':'need');
    }
    function take(detail){
      if(hardware()){
        if(info?.state==='hardware')return;
        // A pointer held on the rail must not defer the launch restriction.
        resetQueueHold();
        detail={state:'hardware',song:null,queueReady:false,queue:[]};
      }
      rawSnapshot=detail;
      const demo=preview()?host.dataset.demo||'':'';   // preview --shot only: show the no-feed / signed-out states
      if(demo)detail={state:demo==='signin'?'waiting':'unavailable',song:null,queue:[]};
      const sample=preview()&&!demo&&!(detail?.state==='ready'&&(detail.song||detail.queue?.length));
      const oldOwner=hostId(),hadData=!!info;
      info=sample?{state:'ready',queueReady:true,total:12,pairedHost:{name:'Preview host'},queue:SAMPLE_SONGS.slice(1),
        song:{...SAMPLE_SONGS[0],stage:'paused',handle:'novajune',entries:4,sparks:120,note:'Electronic pop / I built the last chorus around the sound of a train slowing down. Is the vocal clear over the drums?',playback:{playing:false,position:12,duration:30,at:Date.now()}}}:detail||{state:'unavailable',song:null,queue:[]};
      const lost=hadData&&oldOwner&&!hostId();
      if(lost)goAway(oldOwner);
      if(hadData&&oldOwner!==hostId())resetOwner(!!oldOwner);
      comeBack();
      if(!preview()&&!hardware()){
        if(hostId()&&Number.isSafeInteger(info.queueRevision)&&info.queueRevision>queueRevision){
          queueRevision=info.queueRevision;queueMoved=true;
        }
        const fallback=acts()?.pairedQueue?.(info,true);
        if(fallback?.conflict)info={...info,state:'conflict',song:null,queueReady:false,queue:[]};
        else if(fallback?.refresh)info={...info,queueReady:false,total:null,refresh:true,readFailed:!!fallback.failed,issue:fallback.issue||''};
        else if(fallback)info={...info,...fallback};
      }
      // The website is silent. Its last song stays on the desk, for Pause and volume, unless a new one is on its way.
      if(info.kept&&!staged)info={...info,state:'ready',quiet:true,song:info.kept};
      const connected=info.state==='ready';
      window.RVShowHost=sample?'':String(info.pairedHost?.name||'');      // the countdown may say the host's own name over Face Cam
      current=connected?info.song||null:null;
      if(staged){
        const mode=stageState();
        const entry=mode==='ready'&&playerDoor();
        const prompt=entry?mode+'/'+info.playerState+'/'+entry.key:mode;
        if(staged.last!==prompt){
          staged.last=prompt;
          if(entry)say(entry.hint,entry.off?'need':'');
          else if(mode==='ready')say('It is live. Introduce it, then press Play track.','ok');
          if(mode==='playing')say('Playing on the site. Ready to grade.','ok');
          if(mode==='waiting'||mode==='mismatch')say((staged.song.title||'The song')+' is on its way. Check Site player if it takes long.','need');
        }
        if(mode==='clear'||mode==='playing')staged=null;
        else if(mode==='changed'){
          staged=null;
          say('Site track changed. Check the current title before pressing Play.','need');
        }else if(mode==='mismatch'||mode==='waiting'){
          staged.mismatch=mode==='mismatch';
          // Block transport, grade and seek on a stale, differently staged track.
          current=null;
        }else if(!staged.bound)staged.bound={started:current.started,attempt:current.attempt,projectId:current.projectId};
      }
      heard=heardTurn(heard,hostId(),current);
      // A song that has just gone live gets its card on the picture while the host introduces it. Only Play starts it
      // (Dec 25, late). One that was already on when this desk opened, or is playing, is left alone.
      if(connected&&!info.quiet&&!sample&&!hardware()){
        const owner=hostId(),turn=current?JSON.stringify([current.projectId,current.id]):'';
        if(owner&&introduced?.owner===owner&&turn&&turn!==introduced.turn&&current.playback?.playing===false&&!current.playback.observedOnly)window.RVCardDesk?.introduce?.(current.id);
        introduced=owner?{owner,turn}:null;
      }
      songs=connected&&info.queueReady&&Array.isArray(info.queue)?info.queue:[];
      noticeLeft();offerNext();
      if(current&&focus&&focus.id===offered&&siteMode()){focus=null;}      // offered, not picked: the desk stands on the live song
      if(current)offered='';
      if(ringing&&current?.id===ringing){ringing='';say((current.title||'The song')+' is live. Grade it in the Site console.','ok');}
      if(focus)focus=focus.id===current?.id?null:songs.find(s=>s.id===focus.id&&!siteOnly(s))||null;
      updateGuide();
      if(!!info.quiet!==quiet){
        quiet=!quiet;
        if(quiet)dialogTarget=null;       // nothing can be confirmed now: an open question closes
        else if(!peaks)peakKey='';        // answering again: ask once more for a waveform that failed
      }
      if($('modal').open && $('dialogContent').querySelector('[data-confirm],[data-setall],[data-top],[data-song-sheet]'))validDialog();
      $('sampleTag').hidden=!preview();
      label('mode',preview()?'3.1 PREVIEW · SAMPLE':host.dataset.mode==='perform'?'3.1 · PERFORM':'3.1 · REVIEW');
      const f=$('feed');f.dataset.on=connected&&!info.issue?'yes':'no';
      label('feed',sample?'Sample queue':scopedReview()?(acts()?.site?.().on?'Review rehearsal':'Rehearsal paused'):info.issue?'Check queue':info.refresh?'Refresh paired queue':info.signedAt?'Paired queue'+(info.truncated?' · More on site':''):connected?'Song feed linked'+(info.pairedHost?.handle||info.pairedHost?.name?' · '+(info.pairedHost.handle||info.pairedHost.name):''):info.state==='conflict'?'Stage conflict · Check stage':info.state==='offline'?'Site offline':info.state==='waiting'?'Link pending · sign in':'No song feed');
      queuePaint();currentPaint();clock();
      $('finishReview').disabled=!!info.quiet;
      if(info.quiet){
        f.dataset.on='no';label('feed','Site offline');
        label('simLabel','NOT ANSWERING');
        label('storyLine',playerDoor()?'Wait for the website.':current?.press==='play'?'Wait for the website. Then press Play.':
          (current?.playback?.playing?'The song goes on. ':'')+'Pause still works.');
        // What needs the website waits, as it did before the song stayed.
        each('[data-action]',el=>{if(['review','pass','award','reveal','gold','done','clear','present','intro'].includes(el.dataset.action))el.disabled=true;});
      }
      // A restricted paired queue is never a shortcut to the unrestricted
      // browser console. Close any outstanding guide, including a late reply.
      const trial=scopedReview();
      if(trial&&host.dataset.view==='console'){
        ++spotRun;guide=null;host.dataset.view='board';opts.onView?.('board');layout();
      }
      each('[data-library="crate"], #consoleCrate, #stageSite, #consoleQueue',el=>trialKey(el,trial));
      if(hardware()){
        if(host.dataset.view==='console'){host.dataset.view='board';opts.onView?.('board');layout();}
        label('feed','Hardware check');label('simLabel','PHONE + OBS');
        label('title','Website songs are off');
        label('storyLine','Open connected Show 3.1 for the queue and Spotlight Crate.');
        $('play').title='Website player off in hardware check';
        $('play').setAttribute('aria-label',$('play').title);
        practice??=window.RVReviewPractice?.mount({root,host,sh,allowed:hardware,
          cards:list=>window.RVCardDesk?.evaluate?.(list.map(c=>c.grades?{...c,grades:FIELDS.map(f=>c.grades[f[0]])}:c)),picture:s=>window.RVCardDesk?.practiceSong?.(s),introduce:id=>window.RVCardDesk?.introduce?.('practice-'+id),film:practiceFilm,fields:FIELDS.map(f=>[f[0],f[1]]),lightRows,samples:SAMPLE_SONGS,score,svg,esc,limit:TAG_LIMIT,names:STEP_NAMES,waveView,pointTime,moreSongs});
        say('Hardware check only. TikTok LIVE, recording, clips and grading are off.','need');
      }else if(queueMoved&&!refreshing&&!root.hidden&&!document.hidden&&
        ['review','perform'].includes(root.dataset.page)&&['ready','waiting'].includes(rawSnapshot?.state)){
        // A public queue is already fresh. Only refresh the paired fallback
        // if needed, silently, once for this revision of this host's desk.
        queueMoved=false;
        if(!rawSnapshot.queue?.length)refreshQueue(true,false);
      }else if(probeOwed&&hostId()&&!refreshing&&!preview()&&!root.hidden&&!document.hidden&&['review','perform'].includes(root.dataset.page)){
        probeOwed=false;refreshQueue(false);
      }else checkPerformQueue();
    }
    // ---- dialogs -------------------------------------------------------------------------------------------------
    // The website can rotate the live track or drop a queue row underneath
    // an open dialog. Do not let that turn approval for A into approval for B.
    const songIdentity=s=>s?[s.id,s.attempt,s.revision,s.title,s.artist,s.started,s.projectId]:null;
    const dialogIdentity=()=>JSON.stringify([hostId(),info?.state,focus&&info?.signedAt,
      focus&&[info?.queue?.indexOf(focus),focus.priority,focus.boost,focus.type,focus.status],songIdentity(focus),songIdentity(current)]);
    let dialogTarget=null,reviewCheck=0,checkedCard=null;
    let pressedKey=null;      // the key whose box is open: two keys approve
    const isGrade=a=>['review','award','pass'].includes(a);
    const workSignature=d=>JSON.stringify([d?.grades,d?.feedback,d?.pub]);
    // GET first to preserve existing feedback and acquire the revision. If
    // another host edits the report, a stored copy cannot overwrite it silently.
    function loadReport(s,d,result,preserve){
      const saved=result.card;
      if(preserve)d.undo={grades:{...d.grades},feedback:d.feedback,pub:d.pub};
      d.grades={...saved.grades};d.feedback=saved.notes;d.pub=saved.public_verdict;
      d.site={...d.site,decision:saved.decision,revision:result.revision,delivery:saved.deliveryPending?'pending':'',reviewId:saved.id};
      rememberReport(d,s,workSignature(d));
      d.title=s.title;keep(d);editorKey=null;currentPaint();
    }
    async function reloadReport(){
      if(!validDialog())return;
      const s=shown(),d=draft(s),ticket=++reviewCheck,identity=dialogIdentity(),stamp=workSignature(d);
      if(!s||!d||focus||preview()||!hostId())return;
      const result=await acts()?.inspectReview?.(s.id);
      if(ticket!==reviewCheck||identity!==dialogIdentity()||stamp!==workSignature(d)||!validDialog())return;
      if(!result?.ok||!result.card){
        $('modal').close();say('Could not reload this report. Your draft is unchanged.','need');return;
      }
      $('modal').close();loadReport(s,d,result,true);
      say('Saved report loaded. Press the key beside SCORECARD to get your own back.','ok');
    }
    function undoLoad(){
      if(!validDialog())return;
      const d=draft(shown());
      if(!d?.undo)return;
      const prev=d.undo;
      d.undo={grades:{...d.grades},feedback:d.feedback,pub:d.pub};
      d.grades={...prev.grades};d.feedback=prev.feedback;d.pub=prev.pub;
      keep(d);editorKey=null;$('modal').close();currentPaint();
      say('Local grades and text restored. Check before saving.','ok');
    }
    async function checkCard(a,s,d){
      if(preview())return {revision:0,preview:true};
      if(!hostId()){say('Check the paired host before grading.','no');return null;}
      const actions=acts(),ticket=++reviewCheck;
      if(!actions?.site?.().on||!actions.inspectReview){openGuide(s,a);return null;}
      const identity=dialogIdentity(),original=workSignature(d);
      say('Checking the current report…');
      const result=await actions.inspectReview(s.id);
      if(ticket!==reviewCheck||identity!==dialogIdentity()||workSignature(d)!==original||
         host.dataset.view!=='board'||host.dataset.mode==='perform'||$('modal').open){
        say('Selection or draft changed. Review it again.','need');return null;
      }
      if(!result?.ok){
        say(result?.note||'No grade sent. Check the Site console.','no');
        if(result?.needs)openGuide(s,a);
        return null;
      }
      const saved=result.card;
      if(saved){
        const identical=FIELDS.every(([k])=>d.grades[k]===saved.grades[k])&&
          d.feedback.trim()===saved.notes&&d.pub.trim()===saved.public_verdict;
        if(!Object.keys(d.grades).length&&!d.feedback&&!d.pub){
          loadReport(s,d,result,false);
          say('Loaded saved report. Check the grades and text before saving.','need');return null;
        }
        if(identical&&(a==='review'||saved.decision===({award:'awarded',pass:'passed'})[a])){
          loadReport(s,d,result,false);
          // It was saved after all, for example after an answer that came too late: the song leaves as it should.
          if(a!=='review'&&!focus&&!leaving&&reportStatus(d,s).finish)depart(s,CARD_TIME[a]);
          say(saved.deliveryPending?'Already saved. Check pending alert in Site console.':'This report is already saved. No repeat sent.','ok');return null;
        }
        if(d.site.revision!==result.revision||(d.site.reviewId&&d.site.reviewId!==saved.id)){
          // A draft made before the latest website save needs a deliberate choice.
          pop('Report changed on site','<p>Your unsent draft is still here. Compare it with the current report for <b>'+esc(s.title)+'</b> in Site console. No grade was sent.</p><div class="dialogFoot"><button data-action="close">Keep draft</button><button data-action="checkSaved">Compare on site</button><button class="primary" data-action="loadSaved">Load saved copy</button></div>');return null;
        }
        if(saved.decision==='awarded'&&a==='award'){
          say('Badge already saved. Use Review & save for edits.','need');return null;
        }
        if(saved.decision==='awarded'&&a==='pass'){say('This artist already has your badge. Edit the report instead.','no');return null;}
      }
      if(!saved&&d.site.revision>0){say('The previous report could not be matched. Check the Site console.','no');return null;}
      if(!score(d.grades).complete){nudge(d);return null;}
      return {revision:result.revision,prior:saved?.id};
    }
    function validDialog(){
      if(!$('modal').open)return false;
      if(dialogTarget===dialogIdentity()&&!(focus&&refreshing&&info?.signedAt))return true;
      $('modal').close();
      say('The song changed. Nothing was sent. Check the title and try again.','no');
      return false;
    }
    function pop(title,content){++reviewCheck;checkedCard=null;dialogTarget=dialogIdentity();label('dialogTitle',title);$('dialogContent').innerHTML=content;if(!$('modal').open)$('modal').showModal();}
    function openCrate(){
      if(preview()){
        pop('Spotlight Crate','<div class="keymap"><b>1</b><span>Open Site console and sign in with the host account.</span><b>2</b><span>Go to Live Control and choose Spotlight Crate.</span><b>3</b><span>Check the artist and the bonus on the site before choosing a song. Return to Review to see the queue.</span></div><p>This preview cannot move songs or change Sparks.</p>');
        return;
      }
      openGuide(null,'crate');
    }
    function songInfo(){
      const song=shown();
      if(!song){say('Select a song in the queue to see its details.');return;}
      const n=songs.findIndex(x=>x.id===song.id);
      const q=focus&&focus.id!==current?.id;
      const status=q?'Queue · #'+String(n+1).padStart(2,'0'):song.playback?.observedOnly?'Check player':song.playback?.playing?'Playing':'Live';
      const field=(name,val)=>val!==undefined&&val!==null&&val!==''?'<dt>'+name+'</dt><dd>'+esc(String(val))+'</dd>':'';
      const duration=Number(song.playback?.duration);
      const fields=field('Format',videoType(song.type)?'Video':song.type==='song'||song.type==='audio'?'Audio':song.type)+
        field('Queue tier',song.priority||song.boost)+field('Submitted',Number.isFinite(song.sparks)?song.sparks+' Sparks':'')+
        field('Duration',duration>0&&Number.isFinite(duration)?seconds(duration):'')+field('Entries',song.entries);
      pop('Song info','<section class="songSheet" data-song-sheet><header><div class="sheetArt"><span>'+svg('book')+'</span><img alt="" hidden></div><div><small>'+
          esc(status)+'</small><h3>'+esc(song.title||'Untitled')+'</h3><strong>'+esc(song.artist||'Artist unavailable')+'</strong></div></header>'+
          (fields?'<dl>'+fields+'</dl>':'')+(song.note?'<div class="sheetNote"><small>Artist note</small><p>'+esc(song.note)+'</p></div>':'')+
          '<p class="sheetFoot">'+(preview()?'Sample metadata for this offline preview.':q?'Bring it live to open its scorecard.':'Open the Site console for the full artist submission.')+'</p></section>');
      const cell=$('dialogContent').querySelector('.sheetArt');
      if(cell)art(cell.querySelector('img'),cell.querySelector('span'),song);
    }
    function logBook(){
      const rows=[...drafts.values()].filter(d=>d.at&&hostId()&&d.key.startsWith('rv-review-draft:'+hostId()+':')).sort((a,b)=>b.at-a.at);
      const undo=draft(shown())?.undo?'<button data-action="restoreDraft">Restore previous grades and text</button>':'';
      pop('Your grades',undo+'<small>Drafts kept on this PC for this show. Official reviews are on the website: open the Site console to see them.</small>'+(rows.map(d=>{const r=score(d.grades);
        return '<div><strong>'+esc(d.title||d.key.split(':')[2])+'</strong> · '+(r.complete?r.grade+' '+r.x.toFixed(2)+' / 4':Object.keys(d.grades).length+' / 6 graded')+(d.tags.length?' · '+d.tags.length+' tags':'')+(d.top?' · Top 40 '+esc(d.top):'')+(d.site?.decision?' <small>SITE: '+esc(d.site.decision)+'</small>':' <small>DRAFT</small>')+'</div>';}).join('')||'<p>No drafts yet.</p>'));
    }
    // ---- input ---------------------------------------------------------------------------------------------------
    function edit(fn){const s=shown(),d=draft(s);if(!d)return;fn(d);d.title=s.title;keep(d);}
    sh.addEventListener('click',async e=>{
      if(e.target.getRootNode()!==sh)return;   // a slotted Performance pad is the desk's own key, not a board key
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(['done','clear'].includes(b.dataset.action)&&waitForIdle()){say(finishNeedsIdle,'need');return;}
      if((b.dataset.action&&trialBlocked(b.dataset.action))||
         ((b.dataset.library==='crate'||['consoleCrate','consoleQueue','fullQueue','stageSite'].includes(b.id))&&scopedReview())){
        say(trialHelp,'need');return;
      }
      if(b.id==='practiceStart'){$('practiceToggle').click();return;}
      if(b.id==='showBannerKey'){const B=window.RVShowBanner?.desk;if(!B)say('The viewer banner is still loading.');else{const on=B.toggle();paintBanner();say(on?'Viewer banner: on. It takes turns telling viewers about roll call, Mochis, gifts and who is up next.':'Viewer banner: off.');}return;}
      if(b.id==='trialRefresh'&&scopedReview()){
        if(b===$('trialRefresh')&&!refreshing&&!$('modal').open)refreshQueue(true);return;
      }
      if(b.id==='fullQueue'){
        if(!preview()&&!hardware()&&!$('modal').open&&b===$('fullQueue'))openGuide(null,'queue');
        return;
      }
      if(b.id==='consoleQueue'||b.id==='consoleCrate'){
        if(host.dataset.view==='console'&&host.dataset.mode!=='perform'&&root.dataset.page==='review'&&!$('modal').open)
          openGuide(null,b.id==='consoleQueue'?'queue':'crate');
        return;
      }
      if(b.id==='bringHere'){if(!b.hidden&&!$('take').disabled)$('take').click();return;}
      if(staged&&!focus&&['take','cue'].includes(b.id))return;
      if(b.id==='finishReview'){
        if(!b.hidden&&offerDone()&&!$('doneKey').disabled)$('doneKey').click();
        return;
      }
      if(b.id==='siteGradeKey'){if(current)openGuide(current,'review');return;}
      if((b.dataset.grade||b.dataset.tag||b.dataset.setall)&&siteMode()){say('Grade this song in the Site console.','need');return;}
      if(b.dataset.live==='back'){if($('modal').open)$('modal').close();selectTrack(null);return;}
      if(b.id==='justDone'){justDone();return;}
      if(b.dataset.just){const x=finished.find(y=>y.song.id===b.dataset.just&&y.owner===hostId());if(!validDialog())return;$('modal').close();if(x)openGuide(x.song,'finished');return;}
      if(b.dataset.console){if(!validDialog())return;$('modal').close();if(current)openGuide(current,b.dataset.console);return;}
      if(b.id==='keepSong'){if(leaving){leaving=null;stagePaint();say('It stays. Press Done when you want the next song.');}return;}
      if(b.id==='leaveNow'){leaveNow();return;}
      if(b.id==='stageSite'){if(staged&&!focus)openGuide(staged.song,'listen');return;}
      if(b.id==='stagePlay'){
        if(staged&&!focus&&stageReady()&&!staged.busy)$('play').click();
        return;
      }
      if(staged&&!focus&&['play','back','forward'].includes(b.dataset.action)&&!stageReady()){
        say('The song is still on its way. Open Site player to check it.','need');return;
      }
      if(b.dataset.row){
        const s=songs.find(x=>String(x.id)===b.dataset.row);
        if(!s){say('This submission left the queue. Check the updated list.','need');return;}
        selectTrack(focus===s?null:s);return;
      }
      if(b.id==='cue'&&b.dataset.back==='yes'){selectTrack(null);return;}
      if(b.id==='take'&&info?.refresh){refreshQueue(true);return;}
      if(b.id==='take'&&info?.state==='conflict'){openGuide(null,'conflict');return;}
      if(b.id==='take'&&b.dataset.state==='looking'){say('Looking at what the website did…');return;}
      if(b.id==='take'&&!focus){
        if(!songs.length||siteOnly(songs[0])){openGuide(null,'listen');return;}
        if(current||preview()){selectTrack(songs[0]);return;}
        focus=songs[0];queuePaint();currentPaint();clock();      // nothing is live: the first song, in this one press
      }
      if(b.id==='take'&&focus&&!acts()?.site?.().on&&!preview()){bringViaConsole(focus);return;}
      if(b.dataset.library){
        if(b.dataset.library==='crate'){openCrate();return;}
        lib='queue';queuePaint();return;
      }
      if(b.dataset.grade){const [k,g]=b.dataset.grade.split(':');edit(d=>{d.grades[k]=g;});act('grade');scorePaint();return;}
      if(b.dataset.tag){let full=false;edit(d=>{const i=d.tags.indexOf(b.dataset.tag);if(i>=0)d.tags.splice(i,1);else if(d.tags.length<TAG_LIMIT)d.tags.push(b.dataset.tag);else full=true;});
        if(full)say('Five tags is the limit on the site. Remove one to change your picks.');else act('tag');tagsPaint();return;}
      if(b.dataset.top){if(!validDialog())return;edit(d=>{d.top=d.top===b.dataset.top?'':b.dataset.top;});$('modal').close();act('hostgrade');statePaint();act('top');return;}
      if(b.dataset.pad){
        const id=b.dataset.pad,name=b.querySelector('span').textContent;
        act('pad',id).then(receipt=>{
          if(!receipt.ok||receipt.id!==id||!Number.isSafeInteger(receipt.token)||
             receipt.token<=endedPad||receipt.token<=(activePad?.token||0))return;
          activePad={id,name,token:receipt.token};drawPad();
        });return;
      }
      if(b.dataset.setall){if(!validDialog())return;edit(d=>{for(const f of FIELDS)d.grades[f[0]]=b.dataset.setall;});$('modal').close();act('all');scorePaint();return;}
      const a=b.dataset.action;if(!a)return;
      if(a==='close')$('modal').close();
      else if(['play','back','forward'].includes(a)&&focus&&!current){
        // Nothing is live yet, so Play means the picked song. It asks first, like the queue key.
        if(a==='play')$('take').click();else say('Bring it live first. Then you can move through the song.','need');
      }
      else if(['play','back','forward'].includes(a)&&!preview()){
        const selected=current,owner=hostId();
        // These keys always work on the live song, in one press, while the host looks at another one.
        const looking=focus;
        if(!selected?.id){openGuide(null,'listen');return;}
        const entry=playerDoor(true);
        if(entry){
          if(a==='play'&&!entry.off)openGuide(selected,'listen');
          else say(entry.hint,'need');
          return;
        }
        const target=staged,request=spotRun;
        if(target){target.busy=true;stagePaint();}
        // Staged Play and Retry Play can beat the website's next snapshot.
        // Neither is a request to pause an already playing song. When the player itself said
        // what it does, the key asks for exactly what it shows: Pause never starts a song.
        act(a,{id:selected.id,...(a!=='play'?{}:target||selected.press==='play'?{playOnly:true}:selected.press==='pause'?{pauseOnly:true}:{})}).then(v=>{
          if(target){
            if(staged!==target)return;
            target.busy=false;
            if(owner===hostId()&&current?.id===selected.id){
              if(v.handoff)target.missing=true;
              if(v.confirmed&&v.result==='playing'){
                staged=null;
                say('Playing.','ok');
              }
            }
            queuePaint();currentPaint();return;
          }
          if(v.handoff&&request===spotRun&&owner===hostId()&&current?.id===selected.id&&
            current.attempt===selected.attempt&&current.started===selected.started&&current.projectId===selected.projectId&&focus===looking&&!staged)openGuide(selected,'listen');
        });
      }
      else if(a==='story')songInfo();
      else if(a==='crate')openCrate();
      else if(a==='video'){
        const song=shown();
        if(preview())pop('Video player','<p>Open the Site console to play a video. Check the title, press Play and use the player’s full-screen control. This preview has no live video.</p>');
        else if(song)openGuide(song,'video');
        else say('Select a song before opening its player.');
      }
      else if(a==='board'){guide=null;++spotRun;host.dataset.view='board';opts.onView?.('board');layout();}
      else if(a==='console'){
        if(preview()||hardware())return;
        const page=root.dataset.page,request=++spotRun;
        act('console').then(v=>{
          if(v?.ok&&request===spotRun&&page===root.dataset.page&&!root.hidden)openGuide(null,'console');
        });
      }
      else if(a==='search'){$('find').hidden=!$('find').hidden;if(!$('find').hidden)$('find').focus();else{$('find').value='';queuePaint();}}
      else if(a==='all'){if(shown())pop('Set all','<p>Give all six categories the same grade. It stays a draft on this PC.</p><div class="choice">'+LETTERS.slice(0,5).map(k=>'<button data-setall="'+k+'">'+k+'</button>').join('')+'</div>');}
      else if(a==='history'){act('history');logBook();}
      else if(a==='present'||a==='intro')act('present');
      else if(a==='loadSaved')await reloadReport();
      else if(a==='restoreDraft')undoLoad();
      else if(a==='checkSaved'&&validDialog()){$('modal').close();openGuide(shown(),'review');}
      else if(a==='bank')act('bank').then(padsPaint);
      else if(a==='showStart')act('showStart').then(showPaint);
      else if(a==='stageWave'){const W=window.RVStageWave?.desk;if(!W)say('The waveform strip is still loading.');else{const on=W.toggle();paintWave();say(on?'Waveform on stream: on. It shows along the top of the picture, under the TikTok header, while a song plays.':'Waveform on stream: off.');}}
      else if(a==='videoStream'){const W=window.RVWatchParty?.desk;if(!W)say('The film screen is still loading.');else{const on=W.stream();paintVideo();say(on?'Video on stream: on. Viewers see the film itself while it plays here.':'Video on stream: off. Viewers see the Now Watching card.');}}
      else if(a==='presentAuto'){autoBanner=!autoBanner;try{localStorage.setItem('rv-present-auto',autoBanner?'1':'0');}catch{}paintAuto();act('presentAuto',autoBanner);}
      else if(a==='help'&&hardware())pop('Hardware check','<p>Test the phone and portrait here. Website songs, grading, TikTok LIVE, recording and clips are off.</p><p>Open connected Show 3.1 for Review. To find Spotlight Crate, open Site console and choose Live Control.</p>');
      else if(a==='help')pop('Run a review','<div class="keymap"><b>1 Pick a song</b><span>Choose a queue row. The red LIVE line always names the song that is live; Back to the live song returns to it.</span><b>2 Bring it live</b><span>Press Bring it live, or open the Site console and check the artist. The player and scorecard then follow that song.</span><b>3 Play</b><span>Its card is on your picture while you introduce it. Press Play track when you are ready. The player keys always work on the live song, also while you look at the next one.</span><b>4 Grade &amp; decide</b><span>Complete six rows. Then approve the song for AI Radio or AIflix with your badge, or pass. The song then leaves by itself after a short countdown and the next one is ready; Keep it holds it. Review &amp; save keeps the report card without a decision. Apply tags separately on the site.</span></div>');
      else if(a==='gold'||a==='award'||a==='pass'||a==='review'||a==='take'||a==='done'||a==='clear'){
        // consequential: verify the song and the draft first, then hand to the adapter (which decides; never this file)
        const s=a==='take'?focus:shown(), d=draft(s), r=d?score(d.grades):null;
        if(!s){say('Pick a song first.');return;}
        // Done vs Clear vs Save: one confirmed outcome each per song, so nothing is announced, badged or advanced twice
        const st=stageFlags(d.site,s), grade=a==='award'||a==='pass'||a==='review';
        if(a==='gold'&&!st.buzzer&&goldAsked(s)&&!focus){goldLook=Date.now()+4000;goldPaint();openGuide(s,'gold');say(goldSafe(s),'need');return;}
        const stop=grade&&st.cleared?'This song was removed on the site. The site refuses a report card after that.'
          :a==='award'&&st.decision==='awarded'?'The badge is already confirmed for this song.':a==='pass'&&st.decision==='passed'?'Pass is already confirmed for this song.'
          :a==='gold'&&st.buzzer?'The Golden Buzzer is already confirmed for this song.':(a==='done'||a==='clear')&&(st.done||st.cleared)?'This song is already '+(st.done?'done':'removed')+' on the site.':'';
        if(stop){say(stop,'no');return;}
        if(a!=='take'&&(focus||current?.id!==s.id)){say('Go back to the live song first.','need');return;}
        if(['pending','looking'].includes(b.dataset.state)){say('Waiting for the website.');return;}
        const lane=a==='award'?placeOf(s):'',wanted={radio:'AI Radio',flix:'AIflix'}[lane];
        // Something is graded, but not all of it: say so on this desk before the website is asked anything.
        if(grade&&!siteOff()&&Object.keys(d.grades).length&&!score(d.grades).complete){nudge(d);return;}
        // A decided song is finished by the same press that brings the next one.
        if(a==='take'&&current&&!preview()&&acts()?.site?.().on&&reportStatus(draft(current),current).finish){
          if(waitForIdle()||info.quiet||answering()){say(waitForIdle()?finishNeedsIdle:'Waiting for the website. Press it again in a moment.','need');return;}
          const old=current.title||'the live song';
          leaving={id:current.id,started:current.started,projectId:current.projectId,attempt:current.attempt,owner:hostId(),left:0,at:Date.now()};
          say('Finishing '+old+'. Then '+(s.title||'the next song')+' goes live.');leaveNow(true);return;
        }
        const checked=grade?await checkCard(a,s,d):null;
        if(grade&&!checked)return;
        if(grade&&(!current||s.id!==current.id||focus))return;
        if(!grade&&!preview()&&(!hostId()||!acts()?.site?.().on)){openGuide(s,a);return;}
        const names=lane?{...STEP_NAMES,award:STEP_NAMES[lane]}:STEP_NAMES;
        // Dec 24 evening, Ryan: one press brings a song live and starts it. The box stays where the press replaces a song.
        if(a==='take'&&!current&&!staged&&!preview()){
          if(refreshing&&info?.signedAt){say('Checking the queue. Press it again in a moment.','need');return;}
          pressedKey=b;checkedCard=null;confirmed(a);return;
        }
        const detail=grade?'<div class="gradeConfirm"><p>Artist feedback <small>Never shown on stream</small></p><div>'+esc(d.feedback||'None')+'</div><p>Public verdict</p><div>'+esc(d.pub||'None')+'</div><small>Add the song tags in the Site console.</small></div>':'';
        const catalog=(a==='award'||a==='gold')&&acts()?.catalogName?.(s.type);
        pop(names[a],'<div class="detail"><div><h3>'+esc(s.title||'Untitled')+'</h3><strong>'+esc(s.artist||'')+'</strong>'+(a==='take'?(preview()?'Sample only. This shows the selection step without sending a song to the site.':(current?'Replaces <b>'+esc(current.title||'the current track')+'</b> by '+esc(current.artist||'this artist')+'. It is still live and not approved or passed yet. Your draft stays here. ':'')+'Its card shows on your picture. It waits for your Play.'):a==='done'?'Pauses the player and marks the song played. Check both on the site.'+(!st.decision?' No report card is confirmed for it yet.':!reportStatus(d,s).match?' Your last changes are not saved. Done does not save them.':st.delivery==='pending'?' Your alert is pending. Check Site console.':''):a==='clear'?'Pauses the player and removes the song without marking it played. A clip may still be sent. You cannot save a report card afterward.':'Draft: '+(r?.complete?r.grade+' '+r.x.toFixed(2)+' / 4':Object.keys(d.grades).length+' of 6 graded')+' · '+d.tags.length+(d.tags.length===1?' tag':' tags')+(d.pub?' · verdict written':''))+'</div></div>'+detail+'<small>'+(preview()?'Offline preview. Nothing will be sent.':lane?'Gives your badge and shows the verdict. If the website does not list it in '+wanted+' by itself, use its Add key. The picture says NOW ON '+wanted.toUpperCase()+' only after the website does.':catalog?'Check the artist and title. Watch for the '+catalog+' result after confirming.':'Check the artist and title before confirming.')+'</small><div class="dialogFoot">'+(a==='take'&&current&&!preview()?'<button data-live="back">Go back and grade it</button>':'<button data-action="close">Cancel</button>')+'<button class="primary" data-confirm="'+a+'">'+(a==='take'&&current&&!preview()?'Replace it with this one':names[a])+'</button></div>');
        pressedKey=b;
        if(grade)checkedCard={...checked,action:a,stamp:workSignature(d)};
      }
      else act(a);
    });
    sh.addEventListener('click',e=>{if(e.target.getRootNode()!==sh)return;const b=e.target.closest('[data-confirm]');if(!b||!validDialog())return;$('modal').close();confirmed(b.dataset.confirm);});
    // The one path to the site for every outcome: after its box, or from a press that needs no box.
    function confirmed(a,auto=false){
      const s=a==='take'?focus:shown(), d=draft(s);if(!s)return;
      if((a==='award'||a==='gold')&&trialBlocked(a)){$('modal').close();say(trialHelp,'need');return;}
      const approved=checkedCard;checkedCard=null;
      if((a==='done'||a==='clear')&&waitForIdle()){say(finishNeedsIdle,'need');return;}
      if(isGrade(a)&&(!approved||approved.action!==a||approved.stamp!==workSignature(d))){
        say('Check the latest report before sending.','need');return;
      }
      // A preview must never dispatch a write, even when its route is locked.
      if(approved?.preview||preview()){say('Offline preview. Nothing was sent.');return;}
      const key=pressedKey?.dataset.action===a?pressedKey:sh.querySelector('[data-action="'+a+'"]');
      const requestHost=hostId(), priorTrack=JSON.stringify(songIdentity(current));
      delete key.dataset.answer;key.dataset.state='pending';if(typeof askedAt==='number')askedAt=Date.now();
      // A paused status may change while the console is answering. Only a
      // positively idle song may finish when no local player was opened.
      const finish=(a==='done'||a==='clear')?{
        playing:!idleForFinish(),
        finishCheck:requireIdle=>!preview() && !!requestHost && requestHost===hostId() && info?.state==='ready' &&
          !focus && !!current && priorTrack===JSON.stringify(songIdentity(current)) && (!requireIdle || idleForFinish())
      }:{};
      // Bind a replacement to this appearance, including repeat plays
      // of the same song. No current track means we expect an empty stage.
      const turn=current && (current.projectId||a==='take')
        ? {projectId:current.projectId,songId:current.id} : null;
      const request={id:s.id,...finish,turn,mediaType:s.type,signedAt:a==='take'?info.signedAt:undefined,grades:d.grades,notes:d.feedback,public_verdict:d.pub,scope:requestHost,prior:approved?.prior,revision:approved?.revision??s.revision};
      const answered=v=>{
        // Bring live while the site link is off: the Site console, with THIS song's Play key outlined when found. The host presses it there.
        if(awayHolds(requestHost)){away.held=same=>{if(same)answered(v);else delete key.dataset.state;};return;}
        if(requestHost!==hostId()){delete key.dataset.state;return;}
        if(a==='gold'&&v.ok&&v.confirmed&&!sameTurn(s,current)){delete key.dataset.state;tooLate(s);return;}
        if(a!=='take'&&!(!current&&(a==='done'||a==='clear'))&&(!current||current.id!==s.id||current.started!==s.started||current.projectId!==s.projectId||current.attempt!==s.attempt||focus||
          ((a==='award'||a==='gold')&&(current.type!==s.type||preview())))){
          delete key.dataset.state;say('Track changed. Check the previous result on the site.','need');return;
        }
        if(a==='take'&&(info?.state!=='ready'||(focus&&focus.id!==s.id)||
            (current?.id!==s.id && ((current && priorTrack!==JSON.stringify(songIdentity(current))) ||
             (!focus && songs.some(song=>song.id===s.id)))))){
          delete key.dataset.state;say('The song changed. Check which song is live before continuing.','need');return;
        }
        if(v.pause){delete key.dataset.state;notPaused(s,a,auto);return;}
        if(a==='take'&&v.needs){delete key.dataset.state;bringViaConsole(s);return;}
        if(v.needs&&!v.unknown){delete key.dataset.state;openGuide(s,a);return;}
        if(a==='take'&&v.ok&&v.confirmed){
          staged={owner:requestHost,song:s};
          focus=null;
          take(rawSnapshot);

        }
        // CONFIRMED only when the site itself answered ok. A lock, a refusal or silence never marks anything done.
        if(v.ok&&v.confirmed){key.dataset.state='confirmed';
          if((a==='award'||a==='gold')&&v.note){
            const placed=['published','already_published'].includes(v.result?.publication?.status);
            const target=acts()?.catalogName?.(s.type)||'site';
            const issue=v.result?.publication?.issue;
            const text=issue?target+' · '+issue:(placed?'In ':'Check ')+target;
            const detail=issue?text+'. '+v.result.publication.next+'.':v.note;
            const receipt={started:s.started,projectId:s.projectId,type:s.type,placed,text,note:detail};
            catalogResults.set(d,receipt);
            say(v.note,placed&&v.result?.delivery!=='pending'?'ok':'need',receipt);
          }
          if(isGrade(a)){
            d.site.decision=v.result.decision;d.site.revision=v.result.revision;d.site.reviewId=v.result.reviewId;d.site.delivery=v.result.delivery;
            rememberReport(d,s,approved.stamp);
          }
          if(a==='gold')d.site.buzzer=true;
          if(a==='done'||a==='clear'){
            staged=null;
            d.site.finishedProject=s.projectId||null;
            d.site.done=a==='done';d.site.cleared=a==='clear';
            stagePaint();
          }
          d.title=s.title;keep(d);statePaint();
          if(typeof settle==='function')settle(a,s,d);
        }else if(v.unknown){
          if(a==='gold'){
            delete key.dataset.state;
            if(d.site.buzzer){goldPaint();settle(a,s,d);return;}      // the show feed was faster than the answer
            d.site.goldAsk=s.projectId||s.started;keep(d);goldPaint();currentPaint();say('No answer yet. '+goldSafe(s),'need');return;
          }
          if(isGrade(a))lookLater(a,s,key,async()=>{
            if(!sameTurn(s,current)||focus)return 'settled';
            const again=await checkCard(a,s,d);
            return again?'not yet':reportStatus(d,s).match?'settled':'unknown';
          });
          else{
            if(a==='done')nextUp={after:s,owner:requestHost,want:nextUp?.want||null,at:Date.now()};
            lookLater(a,s,key,async()=>{
              const seen=await acts().run(CONTROL_ACTIONS[a],{...request,lookOnly:true});
              if(seen?.ok&&seen.confirmed){answered(seen);return 'settled';}
              return seen?.looked==='not yet'?'not yet':'unknown';
            });
          }
        }else{
          if(a==='gold'&&v.ok===false&&v.code&&!v.needs)key.dataset.answer='no';      // the website itself refused. Silence is never a no
          delete key.dataset.state;
        }
      };
      act(a,request).then(answered);}
    // Done needs a paused player. Nothing was sent: the host can try again here, or pause it on the site.
    function notPaused(s,a,auto){
      const text='The website player did not confirm a pause, so nothing was sent. '+(s.title||'This song')+' is still live.';
      say(text,'need');
      if(auto&&reportStatus(draft(s),s).finish){
        leaving={id:s.id,started:s.started,projectId:s.projectId,attempt:s.attempt,owner:hostId(),left:3,at:Date.now(),held:'pause',idle:idleForFinish(),want:nextUp?.want||null};
        stagePaint();return;
      }
      if($('modal').open)return;
      pop('Pause the song first','<div class="detail"><div><h3>'+esc(s.title||'Untitled')+'</h3>'+esc(text)+' Pause it with the player key here or in the Site console, then try again.</div></div><div class="dialogFoot"><button data-action="close">Not now</button><button data-console="'+a+'">Open Site console</button><button class="primary" data-confirm="'+a+'">Try again</button></div>');
      pressedKey=$(a==='done'?'doneKey':'clearKey');
    }
    // 19 Dec review M3: the pane's answer (lit) means only "the console page received the title", never "a key is ringed".
    // So: four sends ~1 s apart whatever happens (the console may still be drawing its queue; the page side also looks
    // again for ~6 s and rings only an exact, single match), and the note never says "lit". Wording follows the answers.
    const SPOT_TRIES=4, SPOT_GAP=1000;
    let spotRun=0,guide=null,ringing='';
    const SIDE_GUIDES=['queue','crate','conflict','video','finished'];
    // Saturday's mode: the bar over the console always names the same live song as the desk, and the next thing to press.
    // The site's own key names, in the order in which it wants them. What it already told us is never asked for again.
    let heardPlay='';
    // One empty or missing reading is not the end of a song: the bar stays on it until noticeLeft() is sure (Dec 25, third visit).
    const onStage=()=>current||(lastLive&&lastLive.owner===hostId()&&info?.state!=='conflict'&&(missed===1||Date.now()-liveSeen<15000)?lastLive.song:null);
    // [the song, the present step, what comes after it]
    function siteGuide(){
      const current=onStage();
      const cut=t=>[...t].length>30?[...t].slice(0,28).join('').trim()+'…':t;      // a long title must not push a step off the bar
      const q=x=>'“'+cut(x.title||'Untitled')+'”',just=past[0],gone=just&&just.owner===hostId()&&Date.now()-just.left<30000?just.song.id:'';
      const next=focus&&focus.id!==current?.id&&focus||songs.find(x=>!siteOnly(x)&&x.id!==current?.id&&x.id!==gone);
      if(!current){
        if(next)return ['Next:','Press Play beside '+q(next),'in Up Next.'];
        if(info?.state==='conflict')return ['More than one song is live.','Finish the old one with Done.',''];
        return info?.state!=='ready'||!info.queueReady?['Up Next cannot be read here right now.','Press Play beside the next song','in the site’s Up Next.']:['','Up Next is empty.','New songs appear there.'];
      }
      const p=current.playback,name='LIVE: '+q(current)+'.',g=given.get(turnOf(current))||{};
      if(p?.playing||p?.position>0)heardPlay=turnOf(current);
      if(g.award||g.pass)return [name+(g.award?' Badge given.':' Passed.'),'Press Done.',next?'Then press Play beside '+q(next)+'.':''];
      if(heardPlay!==turnOf(current)&&!g.gold)return [name,'Press Play on its player.','Then six grades, badge or pass, Confirm, Done.'];
      return [name,'1 Six grades.','2 Award badge & show verdict, or Pass & show verdict. 3 Confirm. 4 Done. '+
        (g.gold?'Golden Buzzer given. Never press Replay.':'Golden Buzzer: press it before Done, then “Yes, press buzzer”. Never press Replay.')];
    }
    // What is read out loud is the whole line. On the screen the present step is large and the rest stands beside it.
    function step(song,now,then,words=[song,now,then].filter(Boolean).join(' ')){
      label('consoleGuide',words);label('consoleSong',song);label('consoleNow',now);label('consoleThen',then);
      $('consoleStep').dataset.wide=[...now].length>20?'yes':'no';$('consoleGuide').title=$('consoleStep').title=words;
    }
    function hintStep(hint,name=''){
      const cut=hint.search(/[.?] /)+1;      // the first sentence is the thing to do now
      step(name,cut?hint.slice(0,cut):hint,cut?hint.slice(cut+1):'',name?hint+'  '+name:hint);
    }
    function updateGuide(){
      if(guide&&guide.host!==hostId()){guide=null;++spotRun;}
      if(siteMode()&&hostId()&&!(guide&&SIDE_GUIDES.includes(guide.action))){step(...siteGuide());return;}
      if(!guide){hintStep('Check the host account before playing or grading a song.');return;}
      const {song:s,action}=guide;
      if(action==='conflict'){hintStep('Match the player to one active track. Return to grading when the stage is clear of other tracks.');return;}
      if(action==='queue'){hintStep('Choose Queue in the site menu to see all submissions.');return;}
      if(action==='crate'){hintStep('Live Control → Spotlight Crate. If needed, select Open Spotlight Crate on the site.');return;}
      if(!s){hintStep('Choose a track in Up Next, then press Play on its player.');return;}
      const name=[s.title||'Untitled',s.artist].filter(Boolean).join(' · ');
      const selected=current?.id===s.id;
      let hint;
      if(action==='finished')hint='This song was finished. Look for it on the site; this desk cannot bring it back.';
      else if(action==='video')hint=selected?'Check the title, then Play. Use the video controls for full screen.':'Select this video in Up Next before playing it.';
      else if(action==='take'||action==='listen'){
        if(!selected)hint=action==='take'?'Up Next → Play. If locked, finish the current song first.':'Check the active track before playing.';
        else if(current.playback?.playing&&!current.playback.observedOnly)hint='Playing on the site. Return to grading.';
        else hint='Check the title, then press Play on the song player.';
      }else if(!selected)hint='Check the active track before grading.';
      else hint=({gold:'Look first: is its Golden Buzzer already given? If it is, leave it.',done:'Check the title and pause the song. After grading, choose Done and verify it is marked played.',clear:'Check the title and pause the song. Clear removes it without marking it played. A clip may still be sent.'})[action]||'Grade it on the song report card here. Grades from the desk are not copied.';
      if(isGrade(action)||action==='gold'){if(siteOff())hint=offWhy()+' '+hint;}
      hintStep(hint,name);
    }
    function openGuide(song,action){
      if(scopedReview()){say(trialHelp,'need');return false;}
      if(hardware()||preview()||root.hidden||document.hidden||!['review','perform'].includes(root.dataset.page))return false;
      if(host.dataset.mode==='perform'){
        root.querySelector('nav button[data-do="review"]')?.click();
      }
      if(root.dataset.page!=='review')return false;
      // Finished over there: when this song leaves the stage, the next one is made ready here as usual.
      if(song&&current&&song.id===current.id&&(isGrade(action)||['gold','done'].includes(action)))nextUp={after:song,owner:hostId(),want:nextUp?.want||null,at:Date.now(),wait:900000};
      ++spotRun;guide=action==='console'?null:{host:hostId(),song,action};updateGuide();
      // Request only existing console tabs. The site owns playback, the
      // queue, and all Crate selections. The pane can decline a tab switch.
      const tab=action==='queue'?'queue':action==='crate'?'spotlight-crate':['listen','take','video'].includes(action)?'live':undefined;
      host.dataset.view='console';opts.onView?.('console',tab);
      return true;
    }
    function bringViaConsole(s){
      if(openGuide(s,'take')){if(current||!s.id)ringPlay(s);else pressPlay(s);}
    }
    // One press here is one press of the website's own Play for this song. If that cannot be done safely, the old way: its key is outlined.
    function pressPlay(s){
      const run=++spotRun,q='“'+(s.title||'Untitled')+'”',owner=hostId(),begin=Date.now(),mine=()=>run===spotRun&&owner===hostId()&&!root.hidden&&host.dataset.view==='console';
      say('Bringing '+q+' live…','need');
      const live=()=>{
        if(!mine())return;
        if(current?.id===s.id){focus=null;queuePaint();currentPaint();say(q+' is live. Introduce it. Press Play when you are ready.','ok');return;}
        if(Date.now()-begin<25000){setTimeout(live,400);return;}
        say('The website has not said that '+q+' is live. Look in the Site console before you press again.','need');
      };
      const go=()=>{
        if(!mine())return;
        Promise.resolve(acts()?.run(CONTROL_ACTIONS.stage,{id:s.id})).catch(()=>null).then(v=>{
          if(!mine())return;
          const r=v?.result;
          if(r==='pressed'||r==='silent'){live();return;}
          if(r==='signin'){say('Sign in to the website here. Then press Bring it live again.','need');return;}
          if(r==='window'){say('The website is asking you something. Answer it, then press Bring it live again.','need');return;}
          if(r==='busy'){say('A song is still on stage there. Finish it with Done first.','need');return;}
          if(['opening','waiting','elsewhere'].includes(r)&&Date.now()-begin<9000){setTimeout(go,600);return;}
          ringPlay(s);
        });
      };
      setTimeout(go,300);
    }
    function ringPlay(s){
      ringing=s.id;
      // The legacy console bridge accepts only a title. A duplicate may
      // have just one visible row, so never send an ambiguous hint.
      const comparable=t=>String(t||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
      const unique=()=>s.title&&s.title.length<140&&songs.some(x=>x.id===s.id)&&
        ![...songs,current].some(x=>x&&x.id!==s.id&&comparable(x.title)===comparable(s.title));
      if(!unique())return;
      const title=s.title||'', q='"'+(title||'Untitled')+'"', run=++spotRun, A=acts();
      let tries=0, got=0, last=null;
      say('Opening the Site console for '+q+'.','need');
      const done=()=>{if(run!==spotRun)return;
        if(got)say('Site console: press Play on '+q+'. Its Play key is outlined when the console shows that song once; if nothing is outlined, find it in the console.','need');
        else say((last?.note&&!/lit Play/i.test(last.note)?last.note+' ':'')+'Nothing was outlined: find '+q+' in the Site console and press Play there.','no');};
      const go=()=>{if(run!==spotRun||root.hidden||document.hidden||host.dataset.view!=='console'||!unique())return;
        Promise.resolve(A?A.run(CONTROL_ACTIONS.spot,{title,id:s.id}):null).catch(()=>null).then(v=>{
          if(run!==spotRun)return;
          if(v)last=v;
          if(v&&v.lit===true)got++;
          if(++tries<SPOT_TRIES)setTimeout(go,SPOT_GAP);else done();
        });};
      setTimeout(go,700);
    }
    $('pubVerdict').addEventListener('input',()=>{edit(d=>{d.pub=$('pubVerdict').value;});statePaint();});
    $('pubVerdict').addEventListener('change',()=>act('pubverdict'));
    $('feedback').addEventListener('input',()=>{edit(d=>{d.feedback=$('feedback').value;});statePaint();});
    $('feedback').addEventListener('change',()=>act('feedback'));
    $('find').addEventListener('input',queuePaint);
    // AUDIENCE CARDS (GPT's own js/v9/card-desk.js switches, mirrored): what may play, what is on screen now, Clear. The
    // cards themselves fire only from the paired site feed (GPT's fairness rule: no desk key issues an award or a verdict).
    sh.getElementById('showRun').addEventListener('click',e=>{
      const b=e.target.closest('[data-cards]');if(!b)return;
      const k=b.dataset.cards,D=window.RVCardDesk;
      if(!D?.view){say('Audience cards are still loading.');return;}
      if(k==='clear'){say(D.clearStage()?'Card cleared.':'Start the portrait first.');return;}
      const v=D.view();D.set(k,!(k==='enabled'?v.state.enabled:v.state[k]));cardsPaint();
    });
    function cardsPaint(){
      const D=window.RVCardDesk,v=D?.view?.();if(!v)return;
      const m=$('showRun').querySelector('[data-cards=enabled]');m.setAttribute('aria-pressed',String(v.state.enabled));m.textContent=v.state.enabled?'On':'Off';
      const box=$('cardKinds'),sig=JSON.stringify(v.sets)+v.state.enabled;
      if(box.dataset.sig!==sig){box.dataset.sig=sig;box.innerHTML=v.sets.map(c=>'<button data-cards="'+c.id+'" aria-pressed="'+c.on+'"'+(v.state.enabled?'':' disabled')+(c.id==='gold'?' class="gold"':'')+'>'+esc(c.name)+'</button>').join('');}
      const last=v.receipt,ms=Date.now()-last?.at;
      const name=({intro:'Artist',arrive:'Submission',award:'Grade',badge:'Badge',pass:'Pass',gold:'Buzzer',boost:'Boost',placed:'Placement'})[last?.kind];
      const seen=!!(name&&ms>=0&&ms<15000);
      label('cardReceipt',seen?'Last on portrait · '+name+' · '+Math.floor(ms/1000)+'s ago':'No recent portrait response');
      label('cardMode',v.badge==='On screen'?'Live':window.RVLinkLine?.short?.()||(v.state.enabled?'On':'Off'));
      $('openCards').dataset.enabled=v.state.enabled?'on':'off';
      label('cardState',v.badge==='On screen'?'● ON SCREEN':v.badge==='Waiting for space'?'waiting for space':window.RVLinkLine?.words?.()||(v.state.enabled?'from the site':'off'));
    }
    setInterval(cardsPaint,1000);
    // SHOW 3.1 WAVEFORM ON STREAM (js/v9/stage-wave.js desk half, default ON, kept in localStorage 'rv-stage-wave')
    function paintWave(){const W=window.RVStageWave?.desk,b=$('stageWaveKey');if(!b)return;const on=W?W.on():true;if(b.getAttribute('aria-pressed')!==String(on)){b.setAttribute('aria-pressed',String(on));b.textContent='Waveform on stream: '+(on?'On':'Off');}}
    setInterval(paintWave,1000);
    function paintVideo(){const W=window.RVWatchParty?.desk,b=$('videoStreamKey');if(!W||!b)return;const on=W.pref().show===true;if(b.getAttribute('aria-pressed')!==String(on)){b.setAttribute('aria-pressed',String(on));b.textContent='Video on stream: '+(on?'On':'Off');}}
    setInterval(paintVideo,1000);
    // VIEWER BANNER (js/v9/show-banner.js desk half, on until the host turns it off)
    function paintBanner(){const B=window.RVShowBanner?.desk,b=$('showBannerKey');if(!B||!b)return;const on=B.on();if(b.getAttribute('aria-pressed')!==String(on)){b.setAttribute('aria-pressed',String(on));b.textContent='Viewer banner: '+(on?'On':'Off');}}
    setInterval(paintBanner,1000);
    // PRIVATE PREVIEW (GPT Studio-31 Audience monitor: "Try a banner here without changing the queue, grade or Buzzer").
    // GPT's own renderer (js/v9/review-art.js, loaded in this desk page) draws the card on a canvas INSIDE the desk.
    // Nothing is sent anywhere: no v8Cmd, no site call. Words come from the song on the centre card and this PC's draft.
    let pv=null;
    function previewCard(kind){
      if($('audienceOptions')?.matches(':popover-open'))$('audienceOptions').hidePopover();
      const A=window.RVReviewArt;if(!A){say('The card renderer is still loading.');return;}
      const s=shown()||{},d=shown()?draft(s):null,g6=FIELDS.map(([k])=>d?.grades?.[k]||'');
      const r=score(d?.grades||{}),full=r.complete&&g6.every((x,i)=>LETTERS.includes(x)&&(x!=='N/A'||NA_ROWS.has(FIELDS[i][0]))),grade=full?r.grade:'';
      const sample=!full&&(kind==='award'||kind==='pass');
      const data={kind,title:String(s.title||'Silk Wave'),artist:kind==='boost'?'Max Rivers':String(s.artist||'Nova June'),host:'Host',tier:'moment',media:'song',
        grade:sample?(kind==='award'?'B':'C'):grade,grades:sample?(kind==='award'?['A','B','B','A','B','B']:['B','C','C','C','B','D']):g6,
        word:kind==='award'?'gem':'promising',badge:kind==='award'?'Badge earned':undefined,chat:null};
      let box=$('pvBox');
      if(!box){box=document.createElement('div');box.id='pvBox';box.innerHTML='<div class="pvHead"><b>PRIVATE PREVIEW</b><span>only on this desk · not on stream</span><button id="pvClose" title="Close">×</button></div><canvas id="pvCanvas" width="720" height="1280"></canvas><small id="pvNote"></small>';$('showRun').after(box);$('pvClose').onclick=()=>{pv&&cancelAnimationFrame(pv.raf);pv=null;box.hidden=true;};}
      box.hidden=false;label('pvNote',(shown()?'':'Sample song (no song on the centre card). ')+(sample?'Sample grades (grade all six to see this song\'s own card).':''));
      const cv=$('pvCanvas'),g=cv.getContext('2d'),R=A.create({display:'RVNumber,Bahnschrift,sans-serif',cond:'RVLabel,Bahnschrift,sans-serif',face:'"Segoe UI",Arial,sans-serif'});
      if(s.id&&s.cover&&api?.artwork){const key=s.id;if(!covers.has(key))covers.set(key,Promise.resolve(api.artwork(key)).catch(()=>null));   // L2: the app's cached cover, never a remote fetch
        covers.get(key).then(d=>{if(typeof d==='string'&&/^data:image\/(png|jpeg|webp);base64,/i.test(d)){const im=new Image();im.onload=()=>{data.coverImage=im;};im.src=d;}});}
      if(pv)cancelAnimationFrame(pv.raf);
      const t0=performance.now(),dur=A.duration(kind);pv={};
      const step=()=>{const t=(performance.now()-t0)/1000;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,720,1280);
        g.fillStyle='#141016';g.fillRect(0,0,720,1280);
        if(t<dur){
          const theme=window.RVColorDesk?.onAir?.()?.panelTheme,c=theme&&window.RVColours?.palettes?.[theme];
          R.draw(g,t,data,{width:720,height:1280,x:338,y:720,scale:.977,...(c?{accent:c[1],edge:c[2]}:{})});
          pv.raf=requestAnimationFrame(step);
        }
        else label('pvNote','Done. Press Preview here to play it again.');};
      step();
    }
    $('pvGo').onclick=()=>previewCard($('pvKind').value);
    const openingTime=$('openingTime'), duration=document.getElementById('showMin');
    if(typeof location!=='undefined' && location.host==='127.0.0.1:8797' && duration && openingTime){
      $('openingTimeRow').hidden=false;
      openingTime.addEventListener('change',()=>{
        if(scopedReview()){showPaint();return;}
        const chosen=Number(openingTime.value);
        if(!/stop/i.test(document.getElementById('showStart')?.textContent||'') && Number.isInteger(chosen*2) && chosen>=.5 && chosen<=60){
          duration.value=String(chosen);
          duration.dispatchEvent(new Event('input',{bubbles:true}));
          duration.dispatchEvent(new Event('change',{bubbles:true}));
        }
        showPaint();
      });
    }
    // One song setting, made once: its controls stand in whichever of the two windows opens.
    function songHome(){
      const box=$('ownSong'),mine=$('songOptions'),cards=$('audienceOptions');
      mine.addEventListener('beforetoggle',e=>{if(e.newState==='open')mine.append(box);});
      cards.addEventListener('beforetoggle',e=>{if(e.newState==='open')$('cardReceipt').before(box);});
    }
    songHome();
    function showPaint(){
      const k=document.getElementById('showStart'),up=!!k&&/stop/i.test(k.textContent||''),min=Number(document.getElementById('showMin')?.value)||10;
      const isShow=typeof location!=='undefined'&&location.host==='127.0.0.1:8797';
      const choice=$('openingTime');
      if(isShow && choice?.options){
        const custom=$('openingCustom'), value=String(min);
        const listed=Array.from(choice.options).some(o=>o!==custom && o.value===value);
        if(!listed){custom.value=value;custom.textContent=value+' min';}
        custom.hidden=listed;
        if(choice.value!==value)choice.value=value;
        choice.disabled=up||scopedReview();
      }
      const opening=$('showStartKey');
      if(scopedReview()){
        trialKey(opening,true);
        label('showStartText','OPENING');label('showStartSub','Off in rehearsal');
        if(choice)choice.disabled=true;
        opening.dataset.on='';return;
      }
      trialKey(opening,false);
      if(isShow)opening.disabled=!k || !!k.disabled;
      if(isShow && opening.disabled){
        label('showStartText','OPENING');
        label('showStartSub','Start portrait first');
        $('showStartKey').title='Use Start portrait on the right first. Pausing the portrait cancels the opening.';
        $('showStartKey').dataset.on='';
        return;
      }
      label('showStartText',up?'CANCEL':'OPENING');
      const mine=$('showStartKey').dataset.own,music=mine||$('showStartKey').dataset.music;
      label('showStartSub',up?(music==='playing'?'Stop · music on':'Stop countdown'):(min===.5?'30 sec':min+' min')+' · '+(mine?'your song':music?'with music':isShow?'press to start':'visual only'));
      $('showStartKey').title=(up?'Stop the opening countdown.':'Start the visual countdown and opening animation.')+
        (mine?' Your own song plays with it.':music?' Opening music is in Audience cards.':'')+' Song playback and streaming are separate.';
      $('showStartKey').dataset.on=up?'yes':'';
    }
    showPaint();
    setInterval(showPaint,500);
    // queue keys: Up/Down walk every row (top three + the scroll list), Enter/Space pick it (the row is a button)
    sh.querySelector('.library').addEventListener('keydown',e=>{
      if(e.key===' ' && e.target?.closest?.('.song[data-row]') && !railSpace){railSpace=true;railDown=Date.now();}
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
      const rows=[...sh.querySelectorAll('.library .song[data-row]')];if(!rows.length)return;
      const at=rows.indexOf(sh.activeElement), to=rows[Math.max(0,Math.min(rows.length-1,at<0?0:at+(e.key==='ArrowDown'?1:-1)))];
      e.preventDefault();e.stopPropagation();to.focus();to.scrollIntoView({block:'nearest'});
    });
    // M1: hold the rail still from press to release; a paint owed meanwhile runs after the click has been delivered
    sh.querySelector('.library').addEventListener('pointerdown',e=>{
      if(e?.isPrimary===false || (railPointer!==null && railPointer!==e?.pointerId))return;
      railDown=Date.now();
      if(e?.button===0&&Number.isInteger(e.pointerId)&&e.target?.closest?.('.song[data-row]'))railPointer=e.pointerId;
    });
    const repaintAfterRelease=()=>{
      if(!railDown && !railReleasing && railOwed)queuePaint();
    };
    const releaseRail=e=>{
      if(!railDown)return;
      if(e?.type==='keyup'){
        if(e.key!==' '||!railSpace)return;
        railSpace=false;
      }else{
        if(railPointer!==null && e?.pointerId!==railPointer)return;
        railPointer=null;
      }
      if(railPointer!==null||railSpace)return;
      railDown=0;
      // Activation follows pointerup / keyup. A refresh in between must not
      // detach the button. Cancel and window loss do not generate activation.
      railReleasing=true;
      setTimeout(()=>{railReleasing=false;repaintAfterRelease();},0);
    };
    const cancelRail=()=>{
      resetQueueHold();
      repaintAfterRelease();
    };
    window.addEventListener('pointerup',releaseRail,true);
    window.addEventListener('pointercancel',releaseRail,true);
    window.addEventListener('keyup',releaseRail,true);
    window.addEventListener('blur',cancelRail);
    window.addEventListener('pagehide',cancelRail);
    window.addEventListener('pointermove',e=>{if(railPointer===e.pointerId && e.buttons===0)releaseRail(e);},true);
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',cancelRail);
    $('fxVol').addEventListener('input',()=>{label('fxText',$('fxVol').value+'%');act('fxVol',+$('fxVol').value);});
    const m=$('master');
    function beginGain(){if(canAdjust())gainTarget=playerKey();}
    m.addEventListener('pointerdown',beginGain);
    m.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){e.stopPropagation();beginGain();}});
    m.addEventListener('input',()=>{
      if(!gainTarget||gainTarget!==playerKey())return;
      label('volumeText',m.value+'%');
      m.setAttribute('aria-valuetext',m.value+'%');
    });
    function cancelGain(){gainTarget=null;gainView();}
    m.addEventListener('pointercancel',cancelGain);
    m.addEventListener('blur',cancelGain);
    m.addEventListener('change',()=>{
      const key=gainTarget,value=m.valueAsNumber/100;gainTarget=null;
      if(!key||key!==playerKey()){gainView();return;}
      adjustSite('master',value,key);
    });
    pointTime($('seekTime'),[$('bar'),$('wave')],()=>canAdjust()?lastEnd:null);
    for(const el of [$('bar'),$('wave')]){
      el.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary||el.getAttribute('aria-disabled')==='true'||!canAdjust())return;
        drag={key:playerKey(),pointer:e.pointerId,el};
        if(el.hasPointerCapture&&e.isTrusted)el.setPointerCapture(e.pointerId);
      });
      const stop=e=>{if(drag?.el===el&&drag?.pointer===e.pointerId)drag=null;};
      el.addEventListener('lostpointercapture',stop);
      el.addEventListener('pointercancel',stop);
      el.addEventListener('pointerup',e=>{
        if(!drag||el!==drag.el||drag.pointer!==e.pointerId)return;
        const {key}=drag;drag=null;
        const r=el.getBoundingClientRect();
        if(el.hidden||!r.width||!lastEnd||key!==playerKey()||e.clientY<r.top-12||e.clientY>r.bottom+12||e.clientX<r.left||e.clientX>r.right)return;
        adjustSite('seek',(e.clientX-r.left)/r.width,key);
      });
      el.addEventListener('keydown',e=>{
        const step={ArrowRight:5,ArrowUp:5,ArrowDown:-5,ArrowLeft:-5,Home:-Infinity,End:Infinity}[e.key];
        if(typeof step!=='number')return;
        e.stopPropagation();e.preventDefault();
        if(e.repeat||!canAdjust()||lastSec==null||!lastEnd)return;
        adjustSite('seek',Math.min(1,Math.max(0,(lastSec+step)/lastEnd)),playerKey());
      });
    }
    // keep typing in the board from reaching the desk's hot keys
    for(const t of ['keydown','keyup','keypress'])sh.addEventListener(t,e=>{if(e.target.getRootNode()===sh&&e.target.matches?.('textarea,input[type=search]'))e.stopPropagation();});
    // ---- fit: GPT's desk is drawn at a fixed size and zoomed to the room it gets (desk.js layout()) -----------------
    // A late player answer must not reopen a console the host left.
    root.addEventListener('rdpage',()=>{++reviewCheck;++spotRun;if($('audienceOptions').matches(':popover-open'))$('audienceOptions').hidePopover();});
    function layout(){
      const w=host.clientWidth,h=host.clientHeight,deck=$('deck');if(!w||!h)return;
      const shortReview=host.dataset.mode!=='perform'&&innerWidth>=1000&&innerHeight<700;
      const height=shortReview?808:864;
      const k=Math.max(shortReview ? .60 : .62,Math.min(w/1260,h/(height+8),1.7));
      deck.style.zoom=k;deck.style.setProperty?.('--glass',k);deck.style.width=Math.max(1240,Math.floor(w/k))+'px';deck.style.height=Math.max(height,Math.floor(h/k))+'px';
      host.toggleAttribute('data-scroll',w/k<1240||h/k<height);
      host.toggleAttribute('data-narrow',w/k<1450);   // the row of show keys needs 1031 to 1089 beside the 330 of Up next
      practice?.layout();
    }
    new ResizeObserver(layout).observe(host);
    sh.querySelector('link').addEventListener('load',()=>{$('deck').hidden=false;layout();});
    window.addEventListener('rv-site-monitor',e=>take(e.detail));
    root.addEventListener('rdpage',e=>{if(e.detail==='review'){padsPaint();lockMarks();layout();if(!preview())refreshQueue(false);}});
    setInterval(()=>{leaveTick();lookTick();if(!root.hidden&&root.dataset.page==='review'&&host.dataset.view==='board'){clock();padsPaint();}
      else if(!root.hidden&&root.dataset.page==='perform'&&host.dataset.mode==='perform')clock();},500);
    // PERFORM mode (js/host28/studio-perform.js): the SAME rail, song header, clock and transport; only the centre pane swaps
    // to the slotted pad grid. Nothing is re-created, so the song, the clock, the queue and the draft carry across the flip.
    function mode(m){
      const perform=m==='perform';
      if(perform)host.dataset.mode='perform';else delete host.dataset.mode;
      $('review').hidden=perform;$('perform').hidden=!perform;
      label('mode',preview()?'3.1 PREVIEW · SAMPLE':perform?'3.1 · PERFORM':'3.1 · REVIEW');
      for(const id of ['doneKey','clearKey'])$(id).hidden=perform;
      if(perform){lockMarks();clock();checkPerformQueue();}
      statePaint();
      layout();
    }
    // SHOW PREVIEW is the desk's real stage monitor (.rd-monitor, untouched). The concept's three quick keys sit under it.
    const monitor=root.querySelector('.rd-monitor');
    if(monitor&&!monitor.querySelector('.rvb-quick')){
      const quick=document.createElement('div');quick.className='rvb-quick';quick.setAttribute('role','group');quick.setAttribute('aria-label','Stage quick keys');
      quick.innerHTML=[['mochi','bunny','Mochi'],['world','earth','Worlds'],['effects','glow','Effects']].map(([a,i,t])=>'<button type="button" data-rvb="'+a+'">'+svg(i)+'<span>'+t+'</span></button>').join('');
      quick.addEventListener('click',e=>{const b=e.target.closest('[data-rvb]');if(b)act(b.dataset.rvb);});
      (monitor.querySelector('.rd-stage')||monitor.lastElementChild).after(quick);
      const meter=document.createElement('div');meter.className='rvb-meter';meter.title='HYPE: the site\'s hype taps for the song on air when the site sends them, else the TikTok taps this app counted this session. CHAT SCORE: no source in the app yet.';
      meter.innerHTML='<span id="hypeCap">HYPE</span><b id="hypeVal">—</b><span>CHAT SCORE</span><b title="No chat score reaches the app yet">—</b>';quick.before(meter);hypeMeter=meter;
    }
    lockMarks();padsPaint();take(null);paintAuto();cardsPaint();
    if(preview()){
      $('toConsole').disabled=true;
      $('toConsole').title='Site console is off in sample preview.';
    }
    // The first status can arrive after the board mounts or while a console
    // handoff is pending. Reuse it without a second poll or a site request.
    if(launchBadge&&!preview()&&!hardware()){
      const observer=new MutationObserver(()=>{
        if(!hardware())return;
        observer.disconnect();take(null);
      });
      observer.observe(launchBadge,{attributes:true,attributeFilter:['data-hardware']});
    }
    setInterval(()=>{if(!preview()&&!practice?.active()&&window.__vt?.panel?.active===true&&window.__vt.live?.on)act('presentAuto',autoBanner);},10000);   // the portrait may reload: re-assert the switch
    return last={host,take,layout,mode,heard:learn,view:()=>host.dataset.view,state:()=>({focus:focus?.id||null,current:current?.id||null,draft:draft(shown())})};
  }
  // 19 Dec: live HYPE for the desk meter. Site total (v8-show s.hype.taps, fresh) first; else TikTok likes counted here.
  const hype={site:null,siteAt:0,tiktok:0};let hypeMeter=null;
  function observe(m){
    if(m?.t==='v8-show')window.RVFirstReady?.show(m.s);      // no tracker is prepared under a song
    if(m?.t==='v8-show')try{last?.heard?.(m.s?.moments);}catch{}
    try{
      if(m?.t==='v8-show'&&m.s?.hype&&Number.isSafeInteger(m.s.hype.taps)&&m.s.hype.taps>=0){hype.site=m.s.hype.taps;hype.siteAt=Date.now();}
      else if(m?.t==='mask-event'&&m.e?.type==='like'){const n=Number(m.e.count)||1;if(n>0&&n<1e6)hype.tiktok+=n;}
      const v=hypeMeter?.querySelector('#hypeVal'),c=hypeMeter?.querySelector('#hypeCap');if(!v||!c)return;
      const site=hype.site!=null&&Date.now()-hype.siteAt<15000,txt=site?hype.site.toLocaleString():hype.tiktok?hype.tiktok.toLocaleString():'—',cap=site?'HYPE':hype.tiktok?'TIKTOK TAPS':'HYPE';
      if(v.textContent!==txt)v.textContent=txt;if(c.textContent!==cap)c.textContent=cap;
    }catch{}
  }
  return Object.freeze({mount,observe,board:()=>last,CONTROL_ACTIONS,TAGS,TAG_LIMIT,FIELDS,LETTERS,VERDICTS,STEP_NAMES,score,draftKey,reviewPath,waveView,pointTime,lightRows});
})();
