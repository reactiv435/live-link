// Host-only hardware rehearsal. The practice controls are detached copies
// without the desk's listeners. Only static sample labels and art come in.
// No storage, account, site or broadcast interfaces. What the audience picture shows goes out through two callbacks
// (`cards`, `picture`), which the desk gives it in practice only (js/v9/card-desk.js).
(function(root){
  'use strict';
  const duration=30;
  // The real desk's own steps and names, so what a host learns here is what they do in the show.
  const STEPS=['Pick a song','Bring it live','Play','Grade & decide'];
  const NAMES={take:'Bring it live',radio:'Approve for AI Radio',flix:'Approve for AIflix',pass:'Pass & show verdict',gold:'Golden Buzzer',review:'Save report card',done:'Done · mark played',clear:'Remove song'};
  const PLACES={radio:'AI Radio',flix:'AIflix'};
  // Seconds until a decided song leaves. Its cards stay on the picture after that, until another song goes live, so the
  // host waits for nothing (Ryan, Dec 24: "It's got to be gone"; Dec 25: "it's still there"). The buzzer gets its landing.
  const LEAVE={award:5,pass:5,gold:8},SHORT=5;
  // Music goes to AI Radio, films and music videos to AIflix, as on the website.
  const placeOf=s=>s?.type&&s.type!=='song'?'flix':'radio';
  const blank=()=>({grades:{},tags:[],feedback:'',pub:'',kept:false,decision:'',gold:false});
  const worked=d=>!!(Object.keys(d.grades).length||d.tags.length||d.feedback.trim()||d.pub.trim());
  function session(samples,now){
    const rows=samples.map(({id,title,artist,type,sampleArt})=>({id,title,artist,type,sampleArt}));
    const queue=[],crate=[],finished=[];
    const drafts=new Map(),dropped=new Map();   // dropped: grades that were not saved when their song was finished
    let active=true,tab,pick,current,phase,offset,start;
    const list=()=>tab==='crate'?crate:queue;
    const target=()=>pick||current;
    function draft(){
      const s=target();
      if(!active||!s)return null;
      if(!drafts.has(s.id))drafts.set(s.id,blank());
      return drafts.get(s.id);
    }
    // Songs with a grade, tag or note that was not saved.
    const unsaved=()=>rows.filter(s=>drafts.has(s.id)&&!drafts.get(s.id).kept&&worked(drafts.get(s.id)));
    function position(){
      if(!active||!current)return 0;
      if(phase!=='playing')return offset;
      const t=offset+Math.max(0,now()-start)/1000;
      if(t>=duration){phase='ended';offset=duration;return duration;}
      return t;
    }
    function stop(){phase='idle';offset=start=0;current=null;}
    // Nothing is picked for the host. Choosing the song is the first step.
    function fresh(){
      queue.splice(0,queue.length,...rows.slice(0,6));crate.splice(0,crate.length,...rows.slice(6));
      finished.length=0;drafts.clear();dropped.clear();stop();tab='queue';pick=null;
    }
    fresh();
    // live: the player keys act on the live song even while another one is looked at, as on the real desk.
    function command(key,arg,live=false){
      if(!active)return false;
      const t=position(),away=!!pick&&!live;
      if(key==='queue'||key==='crate'){
        tab=key;pick=tab==='crate'?crate[0]||null:null;
      }else if(key==='select'){
        const item=list().find(s=>s.id===arg);
        if(!item)return false;
        pick=item;
      }else if(key==='next'){
        if(!list().length)return false;
        pick=list()[(list().indexOf(pick)+1)%list().length];
      }else if(key==='now'){
        if(!target())return false;
        tab='queue';pick=null;
      }else if(key==='take'){
        // Nothing picked and nothing live: the first song.
        if(!pick&&!current&&tab==='queue')pick=queue[0]||null;
        const i=list().indexOf(pick);
        if(i<0||current&&tab==='queue')return false;
        if(tab==='crate'){
          queue.push(crate.splice(i,1)[0]);tab='queue';
        }else{
          current=queue.splice(i,1)[0];pick=null;phase='ready';offset=0;
        }
      }else if(key==='play'){
        if(!current||away)return false;
        if(phase==='playing'){offset=t;phase='paused';}
        else{offset=t>=duration?0:t;start=now();phase='playing';}
      }else if(key==='seek'){
        if(!current||away||!Number.isFinite(arg))return false;
        offset=Math.min(duration,Math.max(0,arg));start=now();
        if(offset===duration)phase='ended';
        else if(phase!=='playing')phase='paused';
      }else if(key==='done'||key==='clear'){
        if(!current||pick)return false;
        const song=current;
        if(key==='clear')queue.unshift(song);
        else{
          finished.push(song);const d=drafts.get(song.id);
          if(!d?.kept){if(d&&worked(d))dropped.set(song.id,d);drafts.delete(song.id);}
        }
        stop();tab='queue';pick=key==='clear'?song:null;
      }else if(key==='recall'){
        // A finished song comes back to the top of the queue, picked, with its grades.
        const i=finished.findIndex(s=>s.id===arg);
        if(i<0)return false;
        const song=finished.splice(i,1)[0];
        if(dropped.has(song.id)){drafts.set(song.id,dropped.get(song.id));dropped.delete(song.id);}
        queue.unshift(song);tab='queue';pick=song;
      }else if(key==='restart')fresh();
      else return false;
      return true;
    }
    function end(){
      active=false;drafts.clear();dropped.clear();stop();pick=null;
      queue.length=crate.length=finished.length=rows.length=0;
    }
    return {command,position,draft,draftOf:s=>s&&drafts.get(s.id)||null,unsaved,end,state(){
      const time=position();
      return {active,time,phase,tab,pick,current,shown:target(),queue,crate,finished};
    }};
  }

  function mount({root:desk,host,sh,allowed,cards,picture,film,introduce,fields=[],lightRows=()=>{},samples,score,svg,esc,limit,names=NAMES,waveView,pointTime,moreSongs=(list,n)=>n>0?n+' more':'More songs'}){
    const entry=sh.getElementById('practiceToggle'),original=sh.getElementById('deck');
    let live=null;
    const door=words=>{for(const b of [entry,sh.getElementById('practiceStart')])if(b)b.textContent=words;};
    const available=()=>allowed()&&!desk.hidden&&!document.hidden&&host.dataset.view==='board'&&
      (desk.dataset.page==='review'||desk.dataset.page==='perform'&&host.dataset.mode==='perform');
    // Practice stays open on Review and on Performance. Performance keeps its own page: the practice desk steps aside
    // there, the song goes on, and a small strip says what is playing.
    const away=()=>desk.dataset.page==='perform';
    const staying=()=>allowed()&&!desk.hidden&&!document.hidden&&(away()||desk.dataset.page==='review'&&host.dataset.view==='board');
    const toReview=()=>desk.querySelector('nav button[data-do="review"]')?.click();
    function place(){
      if(!live)return;
      const aside=away()||live.waiting,was=live.aside;
      live.aside=aside;live.shell.style.display=aside?'none':'';original.hidden=!aside;
      door(live.waiting?'Opening practice':away()?'Back to practice':'Start practice');
      const strip=sh.getElementById('practiceNow');if(strip)strip.hidden=!away()||live.waiting;
      if(aside!==was)live.redraw(true);
    }
    function exit(restore=false){
      if(!live)return;
      const old=live;live=null;
      clearInterval(old.timer);old.hush();picture?.(null);old.film();if(old.shown())cards?.([]);old.sound?.close();old.model.end();old.shell.remove();
      delete host.dataset.practice;delete host.dataset.practiceNext;delete host.dataset.practicePlaying;
      original.hidden=old.hidden;door('Start practice');
      const strip=sh.getElementById('practiceNow');if(strip)strip.hidden=true;
      if(restore&&available())entry.focus({preventScroll:true});
    }
    function check(){
      entry.hidden=!allowed();
      if(live&&!staying())exit();
      place();
    }
    function layout(){
      if(!live)return;
      const copy=live.copy;
      for(const key of ['width','height','zoom'])copy.style[key]=original.style[key];
      live.redraw(true);
    }
    function enter(){
      if(live){if(away())toReview();return;}
      if(!available()||original.hidden)return;
      // A closed-over sample model and its own shadow root keep the real
      // player, selectors and event delegates out of this practice session.
      const shell=document.createElement('section');shell.id='practiceDesk';
      // Practice always shows the Review rubric, even when opened from Studio
      // Perform. Use its compact footer and scroll rules on short displays.
      shell.dataset.view='board';shell.setAttribute('aria-label','Silent sample practice');
      // The app keeps this window muted. Practice is silent, and says so, unless the app offers to open its sound.
      const sound=root.RVPracticeSound?.create?.()||null,out=root.RVPracticeOutput;
      let audible=false;
      const surface=shell.attachShadow({mode:'open'}),copy=original.cloneNode(true);
      const model=session(samples,()=>performance.now());
      const $=id=>surface.getElementById(id);
      const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
      const all=(selector,fn)=>copy.querySelectorAll(selector).forEach(fn);
      const link=sh.querySelector('link').cloneNode(false);
      const close=()=>{if(live?.model===model)exit(true);};
      link.addEventListener('error',close,{once:true});
      surface.append(link,copy);
      // The real desk's box, outside the zoomed desk, for the same second press.
      link.insertAdjacentHTML?.('afterend','<dialog id="modal"><div class="dialogHead"><h2 id="dialogTitle"></h2><button id="boxClose" type="button" aria-label="Close">'+svg('close')+'</button></div><div id="dialogContent"></div></dialog>');
      copy.classList.add('practice');copy.tabIndex=-1;
      copy.querySelector('header').innerHTML='<strong id="practiceBadge">PRACTICE MODE</strong><span>Made-up songs · Nothing is sent · No recording or uploads</span><button id="startOver" type="button" title="All six songs come back. Your practice grades are cleared.">Start over</button><button id="exitPractice" type="button">Exit practice</button>';
      copy.querySelector('.library h2').innerHTML='<span id="sampleListTitle"></span>';
      copy.querySelector('[data-library=queue]').innerHTML='Sample queue <b id="qsize"></b>';
      copy.querySelector('[data-library=crate]').innerHTML='Sample Crate <b id="csize"></b>';
      $('perform').remove();$('review').hidden=false;
      $('showRun').setAttribute('aria-label','Practice instructions');
      $('showRun').innerHTML='<ol id="practiceSteps">'+STEPS.map((s,i)=>'<li data-step="'+(i+1)+'">'+(i+1)+' <span>'+esc(s)+'</span></li>').join('')+'</ol><strong id="practiceStep"></strong><span id="practiceHint"></span>';
      $('cueTools').innerHTML='<button id="returnNow" type="button">Back to the live song</button>';
      $('current').querySelector('.cover').disabled=true;
      $('current').querySelector('.cover').title='Made-up cover';
      $('review').querySelector('.fx').innerHTML='<button class="buzzer" id="goldKey" type="button"><span class="dome"></span><span>GOLDEN BUZZER<small id="buzStat">Practice</small></span>'+svg('arrow')+'</button><p id="practicePicture"></p><h2>Practice log</h2><p>Songs you decide, save or finish are listed here until you exit. No artist sees them.</p><ol id="practiceLog"></ol>';
      $('review').querySelector('.grade-bottom').innerHTML='<span>Set all</span>'+['A','B','C','D','F'].map(g=>'<button data-all-grade="'+g+'">'+g+'</button>').join('')+'<button id="clearGrades">Reset</button>';
      $('all').remove();
      $('reviewState').disabled=true;$('reviewState').title='Only for this practice session';
      $('tagHint').textContent='Practice picks only';
      $('saveKey').title='Saves in practice only. It is cleared when you exit.';
      $('privateStatus').textContent='PRIVATE SAMPLE';$('publicStatus').textContent='PRIVATE SAMPLE';
      $('feedback').placeholder='Practice giving feedback';$('pubVerdict').placeholder='Practice your one-line verdict';
      for(const id of ['feedback','pubVerdict'])$(id).autocomplete='off';
      $('stageSite').remove();$('searchBtn').remove();$('find').remove();$('siteGrade')?.remove();
      $('stagePlay').innerHTML=svg('play')+'Play track';$('stagePlay').textContent||='Play track';
      $('finishReview').textContent=names.done;
      // The hardware check has switched the real desk's keys off; these two are practice's own.
      for(const [id,title] of [['keepSong','Keep this song on. It then waits for your Done.'],['leaveNow','Do not wait for the cards. Finish this song now.']])Object.assign($(id),{disabled:false,title});
      $('master').value='70';
      for(const id of ['bar','wave'])$(id).setAttribute('aria-label','Sample position');
      
      copy.querySelector('footer').innerHTML='<span class="private" id="mode">PRACTICE</span><span id="notice" role="status"></span><button class="primary" id="doneKey">Done</button><button id="clearKey">Remove song</button>';
      $('doneKey').title=names.done;$('clearKey').title='Take the live song off without marking it played.';
      all('[data-action]',b=>{
        if(['back','forward','crate'].includes(b.dataset.action))b.dataset.sample=b.dataset.action;
        delete b.dataset.action;
      });
      all('button',b=>{b.type='button';delete b.dataset.site;delete b.dataset.blocked;delete b.dataset.state;b.removeAttribute('aria-busy');});
      all('[data-library]',b=>{b.disabled=false;b.title='Browse sample songs';});
      const keys={'returnNow':'now','liveRow':'now'};
      const times=n=>'00:'+String(Math.floor(n)).padStart(2,'0');
      const cover=s=>'assets/host28/practice/'+s.id+'.webp';
      const log=new Map(),shapes=new Map(),lists={};
      let shown=false;
      let phase='',lastEdit='',heard='',box='',escaped=false,landing=false,raf=0,resized=true,drawn=null,count='',leaving=null,screen=false;
      const can=()=>!!model.state().current&&!landing;
      const open=()=>can()&&!model.state().pick;
      function put(id,html){
        if(lists[id]===html)return false;
        const el=$(id),top=el.scrollTop;lists[id]=el.innerHTML=html;el.scrollTop=top;return true;
      }
      // ---- sound: follows the practice clock. Quiet on pause, end, Done, exit and a real song feed. ----
      const track=s=>Number(String(s?.id).replace(/\D/g,''))||0;
      function hush(){if(!audible)return;heard='';sound.pause();out.quiet();}
      function hear(jump){
        if(!audible)return;
        const {current,time,phase:state}=model.state(),key=state==='playing'?current.id:'';
        if(key===heard&&!(jump&&key))return;
        if(!key){hush();return;}
        heard=key;sound.play(track(current),time);out.hear();
      }
      // Pictures and sound of the next songs are worked out while nothing is happening, so nothing is left to do when
      // one goes live. The app still works them out on the spot for a song that was not reached yet.
      const asked=new Set();
      function shapeOf(s){
        if(asked.has(s.id))return;asked.add(s.id);
        sound?.shape?.(track(s),shape=>{if(live?.model===model){shapes.set(s.id,shape);if(model.state().current?.id===s.id)timeline();}});
      }
      function ahead(){
        if(!root.setTimeout||live?.model!==model)return;
        const next=model.state().queue.slice(0,2);
        for(const s of next)shapeOf(s);
        if(audible)sound.ahead?.(next.map(track));
      }
      function output(on){
        audible=on;resized=true;
        shell.setAttribute('aria-label',on?'Sample practice':'Silent sample practice');
        const m=$('master');m.hidden=!on;m.disabled=!on;
        m.title=on?'How loud the made-up song plays on this computer':'';m.setAttribute('aria-label',on?'Practice song volume':'Silent practice');
        m.setAttribute('aria-valuetext',on?m.value+'%':'Silent');text('volumeText',on?m.value+'%':'Silent practice');
      }
      // ---- the audience picture: the song's hype bar, waveform and background, then the cards of a decision ----
      // Without a callback, or with the picture closed, practice works the same and says what is missing.
      let watched=null;
      function follow(){
        if(live?.model!==model)return;
        const {current,time,phase:state}=model.state(),shape=current&&shapes.get(current.id);
        const on=picture?.(current&&!landing?{id:current.id,playing:state==='playing',position:time,duration,peaks:shape?.peaks||null}:null)===true;
        if(current&&!landing)watched=on;
        // A sample film turns the stage's film view on while it plays, like a real one.
        const rolling=!!current&&!landing&&state==='playing'&&placeOf(current)==='flix';
        if(rolling!==screen){screen=rolling;film?.(rolling);}
        text('practicePicture',watched===null?'':watched?'Hype bar, waveform and background follow this song on your picture.':'Your picture is closed. Open it to see the hype bar, waveform and cards.');
      }
      function launch(list){
        const {current}=model.state(),d=model.draft(),r=score(d.grades);
        const on=cards?.(list.map(([kind,media])=>({kind,song:current.id,...(kind==='award'||kind==='pass'?{grade:r.grade,grades:d.grades,quote:d.pub}:{}),...(media?{media}:{})})))===true;
        if(on)shown=true;
        return on;
      }
      // The scorecard with the host's own grades, the badge, then where it went. The Golden Buzzer already gave the badge.
      const kindsOf=d=>d.decision==='pass'?['pass']:['award',...(d.gold?[]:['badge']),'placed'];
      const show=d=>launch(kindsOf(d).map(k=>k==='placed'?[k,d.decision==='flix'?'film':'song']:[k]));
      // ---- the player ----
      const view=waveView?waveView($('wave')):null;
      // The page is asked for the player's size only after something could have changed it. Asking on every press made
      // the whole desk lay itself out again while the host was grading.
      function head(measure){
        if(away())return;
        const {current,time}=model.state(),shape=view&&current&&shapes.get(current.id);
        $('wave').hidden=!shape;$('bar').hidden=!!shape;
        if(shape){const fit=measure&&(resized||drawn!==shape);if(fit){resized=false;drawn=shape;}view.draw(shape,time/duration,duration,[],fit);}
        else $('bar').firstElementChild.style.width=String(time/duration*100)+'%';
      }
      function glide(){
        raf=0;
        if(live?.model!==model||away()||model.state().phase!=='playing')return;
        head(false);raf=root.requestAnimationFrame(glide)||1;
      }
      function timeline(){
        const {current,pick,phase:state,time}=model.state(),on=can();
        strip();
        text('pos',current?times(time):'--:--');text('left',current?'−'+times(duration-time):'--:--');
        for(const el of [$('bar'),$('wave')]){
          el.setAttribute('aria-valuenow',String(Math.round(time/duration*100)));
          el.setAttribute('aria-valuetext',current?times(time):'No song live');
          el.setAttribute('aria-disabled',String(!on));el.tabIndex=on?0:-1;
          el.title=on?'Drag to move the song. Arrow keys move five seconds.':'Bring a song live first';
        }
        head(true);
        text('srcNote',(audible?'Made-up song on this computer · ':'Silent practice · ')+(current?current.title:'no song live'));
        all('.txBar button',b=>{b.disabled=!on;b.title=on?b.textContent+' seconds':'Bring a song live first';});
        const p=$('play');
        // As on the real desk, Play with a picked song and nothing live means: bring this one live.
        p.disabled=!on&&!(pick&&!current&&model.state().tab==='queue');
        p.title=on?(state==='playing'?'Pause ':'Play ')+current.title:p.disabled?'Bring a song live first':'Bring '+pick.title+' live';
        p.setAttribute('aria-label',p.title);
        if(p.dataset.phase!==state){p.dataset.phase=state;p.innerHTML=svg(state==='playing'?'pause':'play');}
        if(state==='playing'&&!away()&&!raf&&root.requestAnimationFrame)raf=root.requestAnimationFrame(glide)||1;
      }
      function draftPaint(){
        const d=model.draft(),r=d&&score(d.grades),on=open();
        all('[data-grade]',b=>{
          const [field,value]=b.dataset.grade.split(':');b.disabled=!on;
          b.setAttribute('aria-pressed',String(d?.grades[field]===value));
        });
        all('[data-tag]',b=>{b.disabled=!on;b.setAttribute('aria-pressed',String(!!d?.tags.includes(b.dataset.tag)));});
        all('[data-all-grade],#clearGrades,#feedback,#pubVerdict,#saveKey',b=>{b.disabled=!on;});
        text('reviewState',d?.kept?'Saved in practice':'Not saved yet');
        $('reviewState').dataset.saved=String(!!d?.kept);
        text('outgrade',r?(r.complete?r.grade+' '+r.x.toFixed(2)+' / 4':Object.keys(d.grades).length+' / 6'):'');
        text('tagCount',(d?.tags.length||0)+' / '+limit);
        const place=placeOf(model.state().shown);
        text('okText',names[place]);
        // The keys say what is still missing, on themselves.
        const left=on&&!r.complete?6-Object.keys(d.grades).length:0;
        text('okNeed',left?gradeMore(left):'');text('passNeed',left?left+' to grade':'');text('saveNeed',left?left+' to grade':'');text('saveText',left?'Save':'Review & save');
        for(const [id,kind] of [['okKey',place],['passKey','pass'],['goldKey','gold']]){
          const b=$(id),yes=kind==='gold'?!!d?.gold:d?.decision===kind;
          b.disabled=!on;b.setAttribute('aria-pressed',String(yes));
          b.title=!on?'Bring a song live first':kind==='gold'?'The Golden Buzzer, in practice only.':kind==='pass'?'Shows the scorecard and a kind no. Practice only.':'Shows the scorecard, your badge and NOW ON '+PLACES[kind]+'. Practice only.';
        }
        text('buzStat',d?.gold?'Given to this song':'Practice');
        const id=model.state().shown?.id||'';
        lightRows(all,on&&id===lastEdit?d:null,false);
        if(id!==lastEdit){
          $('feedback').value=d?.feedback||'';$('pubVerdict').value=d?.pub||'';lastEdit=id;
        }
      }
      function railRow(song,index,pick){
        return '<button class="song" data-row="'+esc(song.id)+'" title="'+esc(song.title+' · '+song.artist)+'" aria-pressed="'+String(song===pick)+'"><i>'+String(index+1).padStart(2,'0')+'</i><img alt="" src="'+esc(cover(song))+'"><span><strong class="cut">'+esc(song.title)+'</strong><small class="cut">'+(placeOf(song)==='flix'?'<em class="filmChip">FILM</em>':'')+esc(song.artist)+'</small></span></button>';
      }
      // What was saved, and whether it is still what the scorecard says.
      function logRow(e){
        return '<li>'+esc(e.title)+(e.grade?' <b>'+esc(e.grade)+'</b>':'')+'<small>'+(e.gold?'Golden Buzzer · ':'')+(e.decision?(e.decision==='pass'?'Passed':PLACES[e.decision]+' and badge')+' · ':'')+(!e.grade?'Not saved':!e.stale?'Saved':e.done?'Saved. Later changes were not.':'Saved. Changed since then.')+(e.done?' · Done':'')+'</small></li>';
      }
      function paint(message){
        const {tab,queue,crate,current,pick,shown,phase:state}=model.state();
        phase=state;
        const bonus=tab==='crate',items=bonus?crate:queue,on=can();
        const rows=items.map((s,i)=>railRow(s,i,pick));
        const selected=surface.activeElement?.dataset?.row;
        put('pinned',rows.slice(0,3).join('')||'<p class="empty">'+(bonus?'No samples left here.':'No songs left in the queue.')+'</p>');
        const fresh=put('stack',rows.slice(3).join('')||'<p class="empty">'+(rows.length?'That is the whole list.':'')+'</p>');
        if(selected)all('[data-row]',b=>{if(b.dataset.row===selected)b.focus({preventScroll:true});});
        text('qsize',String(queue.length));text('csize',String(crate.length));text('sampleListTitle',bonus?'SAMPLE CRATE':'UP NEXT');
        if(fresh||count==='')count=moreSongs($('stack'),rows.length-3);
        text('libcap',bonus?'Sample Crate':count);
        all('[data-library]',b=>b.setAttribute('aria-pressed',String(b.dataset.library===tab)));
        const own=on&&!pick?model.draft():null,full=own&&score(own.grades).complete;
        // The one thing to do next. It moves the gold ring, the step and the hint together.
        const mine=model.draftOf(current),ready=!!current&&!landing&&(!!leaving||!!mine?.kept);   // the live song may go
        const at=bonus?'crate':pick?current?ready?'swap':'back':'2':!current?queue.length?'1':'end':landing?'wait':leaving?leaving.held?'held':'leave':own.kept?'done':state==='ready'?'3':full?(own.decision?'save':'verdict'):'4';
        const next=bonus?'Add to queue':pick?names.take:current?'Look at next song':names.take;
        const take=$('take');
        take.disabled=bonus?!pick:pick?landing:!queue.length;
        take.hidden=at==='3'||at==='wait'||at==='done'||at==='leave'||at==='held';take.dataset.quiet=current&&!bonus&&!pick?'yes':'no';
        take.title=pick&&current&&!bonus?ready?'Finishes '+current.title+' and brings '+pick.title+' live.':current.title+' is still live. This asks what to do with it.':next;
        take.setAttribute('aria-label',take.title);text('take',next);
        $('stagePlay').hidden=at!=='3'&&at!=='wait';$('stagePlay').disabled=landing;$('stagePlay').title=current?'Play '+current.title:'';
        // The desk this was copied from has its own Done key switched off.
        $('finishReview').hidden=$('finishReview').disabled=at!=='done';$('finishReview').title=current?'Finish '+current.title:'';
        $('leaveBar').hidden=!leaving||bonus;leaveText();
        $('cue').hidden=true;
        $('returnNow').disabled=!current||!pick;$('returnNow').hidden=!current||!pick;$('returnNow').title=current?current.title+' is live. Go back to it.':'No song is live';
        $('doneKey').disabled=$('clearKey').disabled=!on||!!pick;
        $('current').dataset.empty=String(!shown);$('current').dataset.selected=pick?'yes':'no';
        $('art').hidden=!shown;$('artPh').hidden=!!shown;
        if(shown)$('art').src=cover(shown);else $('art').removeAttribute('src');
        text('title',shown?.title||'Pick a song');$('title').title=shown?.title||'';
        text('artist',shown?.artist||'');text('artTitle','');text('mediaType',shown?placeOf(shown)==='flix'?'SAMPLE FILM':'SAMPLE':'');
        $('paid').hidden=$('catalog').hidden=true;
        $('look').hidden=!pick;text('look',!pick?'':current&&!bonus?'Looking at: '+pick.title:'Not live yet');
        livePaint();
        text('simLabel',pick?(bonus?'SAMPLE CRATE':'SELECTED'):landing?'ON ITS WAY':current?state.toUpperCase():'CHOOSE A TRACK');
        $('simLabel').dataset.playing=state==='playing'&&!pick?'yes':'no';
        text('storyLine',pick&&!bonus&&!current?'Press Bring it live. Its card shows and the scorecard opens here.':
          placeOf(shown)==='flix'?'Made-up film with sound only. While it plays, your picture shows the film screen.':'Made-up song · 30 seconds · No real artist');
        const step={1:1,crate:1,back:1,end:1,2:2,swap:2,wait:2,3:3}[at]||4;
        const hint={crate:'Add a sample to the practice queue. No credits are involved.',back:current&&'Still live: '+current.title+'. Go back and grade it, or press Bring it live.',swap:current&&'Press Bring it live. It finishes '+current.title+' by itself.',1:'Press Bring it live for the first song, or pick another one.',
          end:'That was every song. Press Start over to get all six back.',2:'Check the title, then press Bring it live. It waits for your Play.',wait:'It is on its way.',
          3:'Introduce it. Then press Play track.',4:audible?'Grade all six rows while you listen.':'Grade all six rows. You can grade while it plays.',
          verdict:'Approve it, or press Pass.',save:'Press Review & save to keep your changes.',
          held:'You changed the card. Press Save & next, or Keep it.',leave:'Saved. The next song gets ready by itself.',
          done:own?.decision||own?.gold?'Press Done for the next song.':'Saved. Now approve it or press Pass. Or press Done for the next song.'}[at];
        copy.dataset.at=at;
        const here=$('bringHere');here.hidden=here.disabled=!pick||bonus||landing;here.title=here.hidden?'':'Bring '+pick.title+' live';text('bringHere',here.title);
        shell.dataset.song=landing?'soon':pick?current?'other':'picked':current?'live':'none';
        all('[data-step]',el=>{const n=Number(el.dataset.step);el.dataset.at=n===step?'now':n<step?'past':'';if(n===4)el.lastElementChild.textContent=at==='done'||at==='leave'?'Done':STEPS[3];});
        // The viewer banner may name the next made-up song. Only the hardware check can send it.
        const soon=current?queue[0]:pick&&!bonus?pick:queue[0];
        host.dataset.practiceNext=soon?JSON.stringify({title:soon.title,artist:soon.artist}):'null';
        host.dataset.practicePlaying=state==='playing'?'yes':'no';
        hear();
        text('practiceStep',bonus?'Sample Crate':step+' '+STEPS[step-1]);text('practiceHint',hint);
        const over=model.state().finished,last=over[over.length-1];
        text('justDoneName',last?last.title+(over.length>1?' +'+(over.length-1):''):'nothing yet');$('justDone').disabled=!last;$('justDone').title=last?'Songs you finished. Bring one back here.':'Finished songs are kept here, ready to bring back.';
        put('practiceLog',[...log.values()].map(logRow).join('')||'<li class="none">Nothing saved yet</li>');
        if(message)text('notice',message);
        draftPaint();timeline();follow();
      }
      function mutate(change){
        const draft=open()&&model.draft();if(!draft)return;
        change(draft);draft.kept=false;
        const e=log.get(model.state().current.id),first=leaving&&!leaving.held;if(e)e.stale=true;
        // A small change after the decision holds the countdown. One press saves the change and goes on.
        if(leaving)leaving.held=true;
        paint(first?'You changed the card, so this song stays. Press Save & next when it is right.':'');
      }
      function seek(value){
        if(can()&&model.command('seek',value,true)){hear(true);paint();}
      }
      // ---- the same second press as the real desk ----
      function shut(){box='';const m=$('modal');if(m.open)m.close();}
      const verdictText=(kind,d,r)=>'Your grade: '+r.grade+' '+r.x.toFixed(2)+' / 4. '+(kind==='pass'?'Your picture shows the scorecard on a pass card.'
        :'Your picture shows the scorecard, '+(d.gold?'':'then your badge, ')+'then NOW ON '+PLACES[kind].toUpperCase()+'. On the website, songs go to AI Radio and films to AIflix.');
      // ---- a decided song leaves by itself, once its cards have played ----
      function depart(kinds,on){
        leaving={id:model.state().current.id,left:on?LEAVE[kinds[0]]:SHORT,cards:on,at:performance.now()};
      }
      function leaveText(){
        if(!leaving)return;
        text('leaveText',leaving.held?'Card changed':'Next in');
        text('leaveLeft',leaving.held?'':seconds());text('leaveNow',leaving.held?'Save & next':'Next now');
        livePaint();
      }
      const seconds=()=>String(Math.max(1,Math.ceil(leaving.left)));
      const gradeMore=n=>'Grade '+n+' more '+(n===1?'row':'rows');
      // One line at the top and one row in the queue always say which song is live, whatever the host looks at.
      function livePaint(){
        const {current,pick,phase:state}=model.state();
        const how=!current?'':landing?'on its way':leaving&&!leaving.held?'next in '+seconds():state;
        for(const k of ['liveLine','liveRow'])$(k).dataset.on=current?'yes':'no';
        for(const [k,v] of [['liveName',current?.title||'nothing yet'],['liveState',how],['liveRowName',current?.title||'nothing yet'],['liveRowState',how]])text(k,v);
        $('liveRow').disabled=!current||!pick;$('liveRow').title=!current?'No song is live':pick?'Back to the live song':current.title+' is live';
      }
      // An open question holds the clock. True when the song has just left.
      function leaveTick(){
        if(!leaving)return false;
        const t=performance.now(),gone=t-leaving.at;leaving.at=t;
        if(box||leaving.held)return false;
        leaving.left-=gone/1000;
        if(leaving.left<=0){finish();return true;}
        leaveText();return false;
      }
      function keepIt(){
        if(!leaving)return;
        leaving=null;paint('It stays. Press Done when you want the next song.');
      }
      // Marks the live song done and gets the next one ready. A song the host is already looking at comes first.
      function finish(){
        const {current,pick,tab,queue}=model.state();
        if(!current||landing)return;
        const wish=pick&&tab==='queue'?pick:null;
        leaving=null;if(pick)model.command('now');
        const e=log.get(current.id)||{title:current.title};e.done=true;log.delete(current.id);log.set(current.id,e);
        if(!model.command('done'))return;
        const next=wish||queue[0];
        if(next)model.command('select',next.id);
        paint(next?current.title+' is done. '+next.title+' is ready: press Bring it live.':'That was every song. No review was sent.');
        ahead();
      }
      // One press: the song goes live and its card shows. Only Play starts it: the host introduces it first (Dec 25, late).
      function bring(){
        const {pick:mine,tab,current,queue}=model.state(),pick=mine||queue[0];
        if(!pick||tab!=='queue'||current||!model.command('take'))return;
        shapeOf(pick);
        const start=()=>{landing=false;paint(pick.title+' is live. Introduce it, then press Play track.');introduce?.(pick.id);};
        if(!root.setTimeout){start();return;}
        landing=true;paint(pick.title+' is on its way.');
        if(audible)sound.prepare(track(pick));
        root.setTimeout(()=>{if(live?.model===model&&landing&&model.state().current===pick)start();},900);
      }
      // Another song is live: a decided one is finished in the same press, any other one is asked about.
      function swap(){
        const {current}=model.state();
        if(!current||landing)return;
        if(leaving?.held){saveAndGo();if(!model.state().current)bring();}
        else if(leaving||model.draftOf(current)?.kept){finish();bring();}
        else ask('swap');
      }
      // The change is saved with the decision it already had, and the song goes.
      function saveAndGo(){
        const {current,pick,tab}=model.state(),d=model.draftOf(current);
        if(!score(d.grades).complete){if(pick)model.command('now');paint();nudge(d);return;}
        d.kept=true;const e=log.get(current.id);if(e){const r=score(d.grades);e.stale=false;e.grade=r.grade+' '+r.x.toFixed(2);}
        finish();
      }
      function nudge(d){
        const rows=lightRows(all,d,true);
        text('notice','Grade all six rows first. Still empty: '+missing(d)+'. Lyrics and vocals allow N/A.');return rows;
      }
      function recent(){
        text('dialogTitle','Just finished');
        $('dialogContent').innerHTML='<div class="justList">'+model.state().finished.slice(-5).reverse().map(s=>'<div><span><strong>'+esc(s.title)+'</strong><small>'+esc(s.artist)+(log.get(s.id)?.grade?' · '+esc(log.get(s.id).grade):' · Not graded')+'</small></span><button type="button" data-recall="'+esc(s.id)+'">Bring it back</button></div>').join('')+'</div><small>It goes to the top of the queue with its grades. Practice only.</small><div class="dialogFoot"><button id="boxNo" type="button">Close</button></div>';
        box='recent';const m=$('modal');if(!m.open)m.showModal?.();
      }
      function toggle(){
        if(can()&&model.command('play',undefined,true))paint(model.state().phase==='playing'?'Playing. Grade it while it plays.':'Paused.');
      }
      // Performance shows its own page. This strip is all it has of practice: what is on, and the one next key.
      function strip(){
        const name=sh.getElementById('practiceSong'),key=sh.getElementById('practiceKey');
        if(!name||!key||!away()||live?.model!==model)return;
        const {current,pick,phase:state,time}=model.state(),set=(el,v)=>{if(el.textContent!==v)el.textContent=v;};
        set(name,!current?(pick?'Next: '+pick.title:'No song live'):(landing?'On its way':leaving&&!leaving.held?'Next song in '+seconds():state==='playing'?times(time):state==='ended'?'Ended':state==='ready'?'Ready':'Paused')+' · '+current.title);
        set(key,!current?(pick?names.take:'Pick a song'):state==='playing'?'Pause':'Play');key.disabled=landing;
      }
      function stripKey(){
        if(!ready())return;
        const {current,pick,tab}=model.state();
        if(current)toggle();else if(pick&&tab==='queue')bring();else toReview();
      }
      const missing=d=>{const rows=fields.filter(f=>!d.grades[f[0]]).map(f=>f[1]);return rows.length?rows.join(', '):6-Object.keys(d.grades).length+' rows';};
      function ask(kind){
        const {shown:s,current:on}=model.state(),d=model.draft(),r=d&&score(d.grades),n=Object.keys(model.draftOf(on)?.grades||{}).length,lost=model.unsaved()[0];
        const loses=lost?'Your grade or note for <b>'+esc(lost.title)+'</b> is not saved. ':'';
        const [title,about,yes,no]={
          review:[names.review,d&&'Draft: '+r.grade+' '+r.x.toFixed(2)+' / 4 · '+d.tags.length+(d.tags.length===1?' tag':' tags')+(d.pub?' · verdict written':'')],
          done:[names.done,'Pauses the player and marks the song played.'+(d?.kept?'':loses?' Your grade or note is not saved. Done does not save grades or text.':' No report card is saved for it yet.')],
          clear:[names.clear,'Pauses the player and takes the song off without marking it played. In practice it goes back to the top of the queue.'],
          radio:[names.radio,d&&verdictText('radio',d,r)],flix:[names.flix,d&&verdictText('flix',d,r)],pass:[names.pass,d&&verdictText('pass',d,r)],
          gold:[names.gold,'Plays the Golden Buzzer on your picture. In a show it also gives your badge, and the website allows one every 24 hours.'],
          swap:['Which song now?',on&&'<h3>'+esc(on.title)+' is still live</h3><p>'+(n===6?'All six rows are graded, but it is not approved or passed yet.':n?n+' of 6 rows are graded. Nothing is saved yet.':'It has no grades yet.')+'</p><p>If you finish it now, find it again under Just finished.</p>','Finish it and bring this one','Go back and grade it'],
          exit:['Exit practice',loses+'Exit clears everything here, with the practice log.','Exit practice','Keep practicing'],
          restart:['Start over',loses+'All six songs come back. Your practice grades are cleared.','Start over','Keep practicing'],
        }[kind];
        const own=!['exit','restart','swap'].includes(kind)&&s;
        const written=['review','radio','flix','pass'].includes(kind)?'<div class="gradeConfirm"><p>Artist feedback <small>Never shown on stream</small></p><div>'+esc(d.feedback||'None')+'</div><p>Public verdict</p><div>'+esc(d.pub||'None')+'</div></div>':'';
        text('dialogTitle',title);
        $('dialogContent').innerHTML='<div class="detail"><div>'+(own?'<h3>'+esc(s.title)+'</h3><strong>'+esc(s.artist)+'</strong>':'')+about+'</div></div>'+written+
          '<small>Practice only. Nothing is sent.</small><div class="dialogFoot"><button id="boxNo" type="button">'+(no||'Cancel')+'</button><button class="primary" id="boxYes" type="button">'+(yes||title)+'</button></div>';
        box=kind;const m=$('modal');if(!m.open)m.showModal?.();
      }
      function confirmed(){
        const kind=box,{pick,current}=model.state();shut();
        if(kind==='exit'){close();return;}
        if(kind==='restart'){restart();return;}
        if(kind==='swap'){finish();bring();return;}
        if(kind==='review'){
          const draft=model.draft(),r=score(draft.grades),grade=r.grade+' '+r.x.toFixed(2);
          draft.kept=true;log.set(current.id,{title:current.title,grade,decision:draft.decision,gold:draft.gold});
          if(draft.gold||draft.decision)depart([],false);
          paint('Saved in practice: '+grade+'. Nothing was sent.');return;
        }
        if(kind==='gold'){
          const draft=model.draft(),r=score(draft.grades),e=log.get(current.id)||{title:current.title};
          draft.gold=true;e.gold=true;
          // The buzzer gives the badge, so an earlier pass no longer stands.
          if(draft.decision==='pass')draft.decision=e.decision='';
          if(r.complete){draft.kept=true;e.stale=false;e.grade=r.grade+' '+r.x.toFixed(2);}
          log.set(current.id,e);
          const on=launch([['gold']]);leaving=null;if(r.complete)depart(['gold'],on);
          paint((on?'Golden Buzzer. It is on your picture. Nothing was sent.':'Golden Buzzer kept in practice. Open the picture to see it.')+
            (r.complete?'':' Grade '+(6-Object.keys(draft.grades).length)+' more, or this song stays: '+missing(draft)+'.'));return;
        }
        if(kind==='pass'||PLACES[kind]){
          const draft=model.draft(),r=score(draft.grades);
          draft.kept=true;draft.decision=kind;
          log.set(current.id,{title:current.title,grade:r.grade+' '+r.x.toFixed(2),decision:kind,gold:draft.gold});
          const what=kind==='pass'?'Passed':'Approved for '+PLACES[kind];
          const on=show(draft);depart(kindsOf(draft),on);
          paint(on?what+'. The cards are on your picture. Nothing was sent.':what+' in practice. Open the picture, then press the same key to see the cards.');return;
        }
        if(kind==='done'){finish();return;}
        leaving=null;
        if(kind==='clear'&&model.command('clear'))paint('Back at the top of the practice queue.');
      }
      function restart(){
        landing=false;leaving=null;hush();log.clear();model.command('restart');paint('All six songs are back. Pick one to start.');
      }
      // Leaving wipes practice, so unsaved work is asked about once. A stray Escape also spares the log.
      function leave(byKey){
        if(model.unsaved().length||byKey&&log.size)ask('exit');else close();
      }
      // Escape steps back one thing at a time: an open box, then the text box, then practice itself.
      function escape(target){
        if(box){shut();return;}
        if(['feedback','pubVerdict'].includes(target?.id)){
          target.blur?.();copy.focus({preventScroll:true});text('notice','Your words are still here. Press Escape again to leave practice.');return;
        }
        leave(true);
      }
      function ready(){
        if(live?.model!==model)return false;
        if(!staying()){exit();return false}
        return true;
      }
      surface.addEventListener('click',e=>{
        e.stopPropagation();
        if(!ready())return;
        const b=e.target.closest('button');
        if(!b||b.disabled)return;
        const {id,dataset:d}=b;
        if(id==='boxYes'){if(box)confirmed();return;}
        if(id==='boxNo'&&box==='swap'){shut();if(model.command('now'))paint('Back to '+model.state().shown.title+'. Grade it, then approve it or press Pass.');return;}
        if(id==='boxNo'||id==='boxClose'){shut();return;}
        if(id==='justDone'){recent();return;}
        if(d.recall){
          shut();if(!model.command('recall',d.recall))return;
          const e=log.get(d.recall);if(e)e.done=false;
          paint(model.state().pick.title+' is back at the top of your queue, with its grades.');return;
        }
        if(id==='exitPractice'){leave();return;}
        if(id==='keepSong'){keepIt();return;}
        if(id==='leaveNow'){if(leaving?.held)saveAndGo();else if(leaving)finish();return;}
        if(id==='startOver'){if(model.unsaved().length||model.state().current)ask('restart');else restart();return;}
        if(d.grade){
          const [field,value]=d.grade.split(':');
          mutate(v=>{v.grades[field]=value;});return;
        }
        if(d.allGrade||id==='clearGrades'){
          mutate(v=>{v.grades={};if(d.allGrade)all('[data-grade]',el=>{v.grades[el.dataset.grade.split(':')[0]]=d.allGrade;});});return;
        }
        if(d.tag){
          mutate(v=>{
            if(v.tags.includes(d.tag))v.tags=v.tags.filter(k=>k!==d.tag);
            else if(v.tags.length<limit)v.tags.push(d.tag);
            else text('notice','Remove one tag before adding another.');
          });return;
        }
        if(id==='saveKey'){
          const draft=open()&&model.draft();if(!draft)return;
          if(draft.kept){text('notice','Already saved in practice. Press Done for the next song.');return;}
          if(!score(draft.grades).complete){nudge(draft);return;}
          ask('review');return;
        }
        const verdict={okKey:placeOf(model.state().current),passKey:'pass',goldKey:'gold'}[id];
        if(verdict){
          const draft=open()&&model.draft();if(!draft)return;
          if(verdict==='gold'){
            if(!draft.gold)ask('gold');
            else{
              const on=launch([['gold']]);if(leaving&&!leaving.held)depart(['gold'],on);
              text('notice',on?'The Golden Buzzer again, on your picture.':'Open the picture to see the Golden Buzzer.');
            }
            return;
          }
          if(draft.decision===verdict&&draft.kept){
            const on=show(draft);if(leaving&&!leaving.held)depart(kindsOf(draft),on);
            text('notice',on?'The same cards again, on your picture.':'Open the picture to see the cards.');return;
          }
          if(verdict==='pass'&&(draft.gold||PLACES[draft.decision])){text('notice','This song already has your badge. The website refuses a pass after that.');return;}
          if(!score(draft.grades).complete){nudge(draft);return;}
          ask(verdict);return;
        }
        if(d.sample==='back'||d.sample==='forward'){seek(model.position()+(d.sample==='back'?-10:10));return;}
        const {tab,pick,current}=model.state();
        if(id==='doneKey'||id==='finishReview'||id==='clearKey'){
          // A saved card has nothing left to ask about.
          if(open()){if(id!=='clearKey'&&model.draft().kept)finish();else ask(id==='clearKey'?'clear':'done');}return;
        }
        if(id==='play'||id==='stagePlay'){
          if(current)toggle();else bring();return;
        }
        if((id==='take'||id==='bringHere')&&tab==='queue'&&(pick||!current)){if(current)swap();else bring();return;}
        const key=d.row?'select':d.library||(d.sample==='crate'?'crate':id==='take'?(pick?'take':'next'):keys[id]);
        if(model.command(key,d.row)){
          const {shown,pick:now}=model.state();
          paint(key==='take'?'Added to the sample queue only.':now?'Selected '+now.title+'.':shown?'Back to '+shown.title+'.':'Nothing picked. Pick a song on the left.');
        }
      });
      surface.addEventListener('input',e=>{
        e.stopPropagation();if(!ready())return;
        const id=e.target.id;
        if(id==='master'){const v=Number(e.target.value);sound?.level(v/100);text('volumeText',v+'%');$('master').setAttribute('aria-valuetext',v+'%');return;}
        if(id==='feedback'||id==='pubVerdict')mutate(d=>{d[id==='feedback'?'feedback':'pub']=e.target.value;});
      });
      for(const key of ['change','keypress'])surface.addEventListener(key,e=>e.stopPropagation());
      // The outer desk captures Escape on keydown. Accept release here too, but count one press once.
      surface.addEventListener('keyup',e=>{
        e.stopPropagation();
        if(e.key!=='Escape')return;
        if(escaped){escaped=false;return;}
        if(ready())escape(e.target);
      });
      surface.addEventListener('keydown',e=>{
        e.stopPropagation();if(!ready()||e.repeat)return;
        if(e.key==='Escape'){e.preventDefault();escaped=true;escape(e.target);return;}
        if(e.target===$('bar')||e.target===$('wave')){
          const t=model.position(),sec={ArrowLeft:t-5,ArrowRight:t+5,Home:0,End:duration}[e.key];
          if(Number.isFinite(sec)){e.preventDefault();seek(sec);}
        }
      });
      $('modal').addEventListener('cancel',e=>{e.preventDefault();escaped=true;shut();});
      for(const el of [$('bar'),$('wave')])el.addEventListener('click',e=>{
        if(!ready())return;
        const b=el.getBoundingClientRect();
        if(b.width>0)seek(duration*(e.clientX-b.left)/b.width);
      });
      pointTime?.($('seekTime'),[$('bar'),$('wave')],()=>can()?duration:null);
      const timer=setInterval(()=>{
        if(!ready())return;
        if(leaveTick())return;
        const state=model.state().phase;
        if(state!==phase)paint(audible?'The song ended. Grade it, or press Play to hear it again.':'The song ended. Grade it, or press Play to start it again.');
        else{if(state==='playing')timeline();else strip();follow();}
      },250);
      live={model,shell,copy,timer,sound,hush,stripKey,shown:()=>shown,redraw:fresh=>{if(fresh)resized=true;timeline();},film:()=>{if(screen){screen=false;film?.(false);}},hidden:original.hidden,waiting:false,aside:false};
      const options=sh.getElementById('audienceOptions');
      if(options?.matches(':popover-open'))options.hidePopover();
      try{
        // Shown only once its stylesheet has arrived. On a slow disk a bare grey page would flash first; the real desk stays up until then.
        const show=()=>{
          if(live?.model!==model)return;
          live.waiting=false;place();resized=true;paint('Practice only. Exit clears everything here.');
          $('take').focus({preventScroll:true});ahead();
          if(away())toReview();
        };
        const waiting=link.sheet===null;
        live.waiting=waiting;
        if(waiting){place();link.addEventListener('load',show,{once:true});}
        sh.append(shell);host.dataset.practice='yes';
        layout();output(false);paint('Practice only. Exit clears everything here.');
        if(!waiting)show();
        if(sound?.available&&out)Promise.resolve(out.can()).then(yes=>{if(yes===true&&live?.model===model){output(true);paint();ahead();}},()=>{});
      }catch{close();}
    }
    entry.addEventListener('click',enter);
    sh.getElementById('practiceKey')?.addEventListener('click',e=>{e.stopPropagation();live?.stripKey();});
    const changes=new MutationObserver(check);
    changes.observe(desk,{attributes:true,attributeFilter:['hidden']});
    const badge=desk.querySelector('#rdLink');
    if(badge)changes.observe(badge,{attributes:true,attributeFilter:['data-hardware']});
    changes.observe(host,{attributes:true,attributeFilter:['data-view','data-mode']});
    for(const key of ['rdpage','rdlayout'])desk.addEventListener(key,()=>queueMicrotask(check));
    document.addEventListener('visibilitychange',check);
    root.addEventListener('pagehide',()=>exit());
    root.addEventListener('rv-site-monitor',e=>{
      if(live&&(e.detail?.draftScope||e.detail?.state==='ready'))exit();
    });
    check();
    return {active:()=>!!live,layout,check};
  }
  if(typeof module==='object'&&module.exports)module.exports=Object.freeze({mount,session});
  else root.RVReviewPractice=Object.freeze({mount});
})(typeof window!=='undefined'?window:null);
