// Host controls for the private portrait. Loaded only in a paired private fitting.
// Show 3.1 setup reminder: ONE slim chip in the desk header while the existing Setup checks are unfinished.
// Read-only. It reads the Setup tab's own verdict (desk-care pending()), opens the existing Setup tab on a click,
// and can be hidden for this session. It never starts an output and never marks a check or calibration as passed.
window.RVSetupNudge=(function(){
  'use strict';
  const KEY='rvSetupNudgeHidden';
  // state: {done, next, camera, calibrated, portrait, look} as reported by the Setup tab's own logic
  // look = this host never picked or kept a theme. It is the last step, and "Keep current look" or × skips it.
  const LOOK='Theme & sign';
  function left(state){
    const last=state?.look===true?[LOOK]:[];
    if(!state||state.done===true)return last;
    const names=[];
    if(!state.camera)names.push('Camera');
    if(!state.calibrated)names.push('Calibration');
    if(!state.portrait)names.push('Portrait');
    if(!names.length)names.push(typeof state.next==='string'&&state.next?state.next:'Final check');
    return names.concat(last);
  }
  const label=names=>names.length?'Setup not finished: '+names.length+(names.length===1?' check left':' checks left'):'';
  function mount(doc,anchor,{state,openSetup,session}){
    const box=doc.createElement('span'),open=doc.createElement('button'),hide=doc.createElement('button');
    box.className='rd-nudge';box.id='rdSetupNudge';box.hidden=true;
    open.type='button';open.dataset.nudge='open';
    hide.type='button';hide.dataset.nudge='hide';hide.textContent='\u00d7';
    hide.setAttribute('aria-label','Hide the setup reminder for this session');hide.title='Hide for this session';
    box.append(open,hide);anchor.after(box);
    // UI JUMP 12-19: the chip keeps its place while hidden (CSS visibility, control-room.css UI JUMP block), so a camera
    // connect/disconnect no longer pushes the tabs and layout buttons. Pre-sized to the 1-check wording; × collapses it for good.
    open.textContent=label(['Camera']);open.dataset.n='1';
    let dismissed=false,shown='';
    try{dismissed=session?.getItem(KEY)==='1';}catch{/* storage can be unavailable */}
    function paint(){
      let names=[];
      box.toggleAttribute('data-gone',dismissed);
      if(!dismissed)try{names=left(state());}catch{names=[];}
      const text=label(names);
      if(box.hidden!==!text)box.hidden=!text;
      if(text&&shown!==text+names.join()){
        shown=text+names.join();
        open.textContent=text;open.dataset.n=String(names.length);   // the count alone, for the narrow-window chip
        const detail=text+' ('+names.join(', ')+'). Open the Setup tab.';
        open.setAttribute('aria-label',detail);open.title=detail;
      }
    }
    open.addEventListener('click',e=>{e.stopPropagation();openSetup();});
    hide.addEventListener('click',e=>{
      e.stopPropagation();dismissed=true;
      try{session?.setItem(KEY,'1');}catch{/* hidden for this page only */}
      paint();
    });
    paint();
    return {paint,box,open,hide};
  }
  return Object.freeze({left,label,mount});
})();
(function(){
  'use strict';
  if(!['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host)||!/^\?private29=[a-f0-9]{64}$/.test(location.search))return;
  const $=id=>document.getElementById(id);
  // A new word goes into the text that is there: taking the old text out and putting a new one in makes the page check many more styles.
  const content=(el,value)=>{value=String(value);if(!el||el.textContent===value)return;const t=el.firstChild;if(value&&t&&t.nodeType===3&&t===el.lastChild)t.data=value;else el.textContent=value;};
  const select=(el,on)=>{if(el.getAttribute('aria-pressed')!==String(!!on))el.setAttribute('aria-pressed',String(!!on));};
function graphic(name){
  const paths={
    camera:'M3 7h4l2-3h6l2 3h4v13H3z M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    gear:'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10M9 4v4m5 2v4m-4 2v4',
    screen:'M2 4h20v13H2z M12 17v3 M8 20h8',
    arrow:'M5 12h14m-6-6 6 6-6 6',
    swap:'M3 8h17m-4-4 4 4-4 4 M21 16H4m4-4-4 4 4 4',
    space:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 14c-9 12 27-7 17-8l-3 1',
    flow:'M2 16c8 0 9-11 14-11 4 0 4 6 0 7S9 5 5 6s-3 10 2 11 12-4 15-1 M5 20c6 2 12-4 16-1',
    fire:'M11 2c5 3 5 7 4 9 2-1 3-2 3-4 5 9 0 14-6 14S2 16 6 9c0 2 1 3 2 3-1-4 3-6 3-10z M12 13c0 2-3 3-3 5a3 3 0 0 0 6 0c0-2-2-4-3-5',
    stop:'M12 3v8M7 6a8 8 0 1 0 10 0',
    speaker:'M3 10h4l5-5v14l-5-5H3z M16 9q3 3 0 6 M19 6q6 6 0 12',
    gift:'M2 8h20v4H2z M4 12v9h16v-9 M12 8v13 M12 8C2 8 5 1 8 3c2 1 4 5 4 5s2-4 4-5c3-2 6 5-4 5',
    heart:'M12 21 3.5 12C-1 5 7 1 12 7 17 1 25 5 20.5 12z M5 9l2-2',
    burst:'m12 1 2 7 6-4-4 6 7 2-7 2 4 6-6-4-2 7-2-7-6 4 4-6-7-2 7-2-4-6 6 4z',
    smile:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9v2m6-2v2M8 14q4 5 8 0',
    check:'m5 12 5 5L20 6',
    open:'M13 4h7v7 M20 4 10 14 M17 13v7H4V7h7',
    music:'M10 18V5l10-2v13 M10 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0 M20 16a3 2 0 1 1-6 0 3 2 0 1 1 6 0',
    close:'M6 6l12 12 M6 18 18 6',
    square:'M6 6h12v12H6z',
    dance:'M9 4a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0 M3 5l4 4 9-1 4-5 M11 9l2 6-6 6 M13 15l5-3 3 4',
    torch:'M3 7h18v5H3z M6 12l-2 8 M18 12l2 8 M12 12v8 M6 4h12',
    undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
    cue:'M7 4 20 12 7 20z',
    pause:'M8 5v14M16 5v14'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.cue}"/></svg>`;
}

function buildDesk(){
  const g=graphic;
  const atom=`<svg viewBox="0 0 42 42" aria-hidden="true" class="rd-atom"><g stroke="#f4ded2" stroke-width="1.6" fill="none">${[0,60,-60].map(a=>`<ellipse cx="21" cy="21" rx="19" ry="7.4" transform="rotate(${a} 21 21)"/>`).join('')}</g><g fill="#ff3f5d"><circle cx="21" cy="21" r="5"/><circle cx="31" cy="5" r="2.7"/><circle cx="3" cy="23" r="2.7"/><circle cx="32" cy="36" r="2.7"/></g></svg>`;
  const cue=(action,icon,label,cls='')=>`<button type="button" class="${cls}" data-do="${action}">${icon?g(icon):''}<span>${label}</span></button>`;
  const worlds=[['foundry3d','The Foundry','Rave'],['willow3d','Willow Farm','Country']];
  const dancer=[['mamushi','Mamushi'],['sugar','Sugar dance'],['pop','Street hit'],['groove','Patch'],['wave','Silk turn'],['shuffle','Two turns']];
  const pads=dancer.map(([k,l],i)=>`<button type="button" class="rd-pad" data-do="dance-${k}"><i>0${i+1}</i>${window.RVPadArt?.[k]||g('dance')}<span>${l}</span><b class="mx-take" aria-hidden="true"></b></button>`).join('');
  const place=worlds.map(([k,l,a])=>`<button type="button" class="rd-place" data-do="world-${k}"><img alt="" src="assets/ui/thumbs/bg-${k}.webp"><span><small>${a}</small>${l}</span>${g('check')}</button>`).join('');
  const queue=[1,2,3].map(k=>`<li><i>0${k}</i><div class="rd-cover">${g('music')}</div><div class="rd-title"><b></b><small></small></div><em></em></li>`).join('');
  const tab=(k,name)=>`<button type="button" data-do="${k}" aria-pressed="false">${name}</button>`;
  return `<header class="rd-main">
    <div class="rd-brand-slot">
      <div id="rdRecAlert" role="alert" hidden></div>
      <div class="rd-word">${atom}<div>REACTIV <b>LIVE LINK</b></div></div>
    </div>
    <nav aria-label="Show workspace">${tab('setup','Setup')}${tab('review','Review')}${tab('perform','Performance')}${tab('repair','Troubleshoot')}${tab('settings','Settings')}</nav>
    <div class="rd-spacer"></div><button type="button" class="rd-chip" id="rdLink" data-do="review" title="Song feed from the website. Press to open the Review tab.">Checking website</button>
    <button type="button" data-do="micstop" hidden>Mic · Stop</button>
    <button type="button" data-do="mirror" aria-label="Camera check" title="Camera check">${g('camera')}<span>Camera check</span></button><button type="button" data-do="advanced" aria-label="All controls" title="All controls">${g('gear')}<span>All controls</span></button>
  </header>
  <div class="rd-book">
    <section class="rd-deck" aria-label="Performance controls">
      <aside class="rd-library">
        <div class="rd-tile rd-queue">
          <h2>First 3 in queue <small id="rdTotal"></small></h2>
          <ol>${queue}</ol>
          <div id="rdEmpty">${g('music')}<strong>Waiting for the queue</strong><p>Tracks appear here when the website sends them.</p></div>
          ${cue('review','arrow','Review board','rd-wide')}
        </div>
        <div class="rd-tile rd-cast">
          <h2>On camera <small id="rdSource"></small></h2>
          <div class="rd-person">
            ${[['15','hatter15','Scientist'],['07','cat07','Melanie']].map(([k,id,name])=>`<button type="button" data-do="cast-${k}"><img src="assets/ui/${id}.jpg" alt=""><span><small>3D host</small>${name}</span>${g('check')}</button>`).join('')}
            ${cue('face','camera','Face Cam')}
          </div>
          <div class="rd-person-row">${cue('express','smile','Face check')}${cue('glasses','','Glasses')}</div>
        </div>
      </aside>
      <section class="rd-board">
        <div class="rd-tile rd-venue">
          <h2>Venue ${cue('lights','torch','Stage lights','rd-flat')}</h2>
          <div class="rd-trio">${place}</div>
        </div>
        <div class="rd-tile rd-dance">
          <h2>Dance pads <small id="rdDanceStatus">Follow tracking</small>${cue('dance-stop','square','Stop dance','rd-flat')}</h2>
          <div class="rd-trio rd-pads">${pads}</div>
        </div>
        <div class="rd-tile rd-rig">
          <h2>Body tracking <small id="rdPoseState"></small>${cue('swap','swap','Swap sides','rd-flat')}</h2>
          <div id="rdPostures"></div>
          <div class="rd-stats">${['Face','Hands','Legs'].map(k=>`<div><span>${k}</span><strong id="rd${k}">Waiting</strong></div>`).join('')}</div>
        </div>
        <div class="rd-tile rd-accent">
          <h2>Reactions <small id="rdHostLabel"></small></h2>
          <div class="rd-trio rd-reactions">${cue('tongue','smile','Tongue out')}${cue('burst','gift','Gift burst')}${cue('testburst','burst','Test burst')}<button id="mxStartPop" type="button" aria-pressed="false">${g('speaker')}<span>Burst sound</span></button></div>
        </div>
      </section>
    </section>
    <section class="rd-site rd-tile" hidden>
      <h2 class="mx-review-head"><span id="rdSiteName">Website review board</span><small id="rdSiteNote">Real show controls</small>
        <small id="mxDeskAccount"></small>
        <button type="button" class="rd-flat" data-do="reviewPicture" aria-pressed="false" title="Keep your portrait beside the review board">${g('screen')}<span>Portrait</span></button>
        ${cue('closeSite','close','Close site','rd-flat')}
      </h2>
      <aside id="rvnBoard" aria-label="Review board">
        <section class="rvn-now">
          <h3>Now playing <small id="rvnStage">Website player</small></h3>
          <div class="rvn-track"><div class="rd-cover" id="rvnArt">${g('music')}</div><div><b id="rvnSong">No track selected</b><span id="rvnArtist"></span><em id="rvnGrade"></em></div></div>
          <div class="rvn-clock"><time id="rvnTime">–:––</time><div id="rvnBar"><i></i></div><time id="rvnDur">–:––</time></div>
          <div class="rvn-keys" role="group" aria-label="Site player">${cue('rvn-player.back10','','−10 s')}${cue('rvn-player.toggle','cue','Play / Pause','rd-primary')}${cue('rvn-player.fwd10','','+10 s')}</div>
          <div class="rvn-keys rvn-need">${cue('rvn-song.done','check','Done')}${cue('rvn-song.clear','close','Clear')}</div>
        </section>
        <section class="rvn-queue rd-queue" id="rvnQueue">
          <h3>Up next <small id="rvnTotal"></small></h3>
          <ol>${[1,2,3].map(k=>`<li><i>0${k}</i><div class="rd-cover">${g('music')}</div><div class="rd-title"><b></b><small></small></div><em></em><span class="rvn-row rvn-need">${cue('rvn-queue.play','','Play')}${cue('rvn-queue.skip','','Skip')}</span></li>`).join('')}</ol>
          <p id="rvnWait">Waiting for the website queue.</p>
        </section>
        <section class="rvn-grade">
          <h3>Report card</h3>
          <div class="rvn-keys rvn-need rvn-stack">${cue('rvn-review.award','','Award badge & show verdict')}${cue('rvn-review.pass','','Pass & show verdict')}${cue('rvn-review.save','','Save report card')}</div>
        </section>
        <section class="rvn-show">
          <h3>Show</h3>
          <div class="rvn-keys">${cue('rvn-rollcall.start','','Roll call')}<span class="rvn-need">${cue('rvn-buzzer.press','','Golden Buzzer')}${cue('rvn-hype.target','','Route hype here')}</span></div>
        </section>
        <p id="rvnNote" role="status">Keys marked with a lock need the site link. Use the console on the right for those tonight.</p>
      </aside>
      <div id="rdViewport">
        <div id="rdStart">
          <section class="mx-now">
            <div class="rd-cover" id="mxTrackArt">${atom}</div>
            <div class="mx-track"><small id="mxTrackKind">Current track</small><h3 id="mxTrackName">Waiting for the website</h3><strong id="mxPerformer"></strong></div>
          </section>
          <section class="mx-prepare">
            <div class="mx-review-title"><h3>Review desk</h3><b id="mxFeedState">Checking</b></div>
            <div id="mxCheckQueue" class="rd-queue">
              <h2>First 3 in queue <small id="mxCheckCount"></small></h2>
              <ol>${queue}</ol><p id="mxWaitQueue">Waiting for the website</p>
            </div>
            <p id="rdMessage">Your host console opens here, inside LIVE Link. Sign in once. Continue with Google opens your browser for that step.</p>
            <div class="mx-enter">${cue('mount','arrow','Open review board','rd-primary')}${cue('queueSite','music','Full queue')}</div>
            <strong id="mxPairCheck"></strong>
            <small>Opening the website can sync TikTok and update the show timer. Reviews save to the site. Use one player.</small>
          </section>
        </div>
      </div>
    </section>
    <aside class="rd-tile rd-monitor">
      <h2><span class="rd-chip" id="rdMonitor">Preview</span><small id="rdFps"></small>${cue('obs','screen','OBS','rd-flat')}</h2>
      <button type="button" class="rd-air" id="rdAir" data-air="" aria-label="Check OBS picture"><i></i><span>Checking OBS</span></button>
      <div class="rd-standin" id="rdStandIn" role="status" hidden title="The website has not confirmed your chosen look, so the classic host is on stage until it does. Every control still works."><i></i><span>Stand-in on stage · your look returns by itself when the website answers</span></div>
      <div id="rdRecorder" role="status" hidden></div>
      <div class="rd-stage">
        <button type="button" id="rdEndSpell" hidden><i aria-hidden="true"></i><span></span><b>End</b></button>
        <canvas id="rdPhoto" width="360" height="640" hidden aria-label="Current portrait from the local renderer"></canvas>
        <div id="rdWait">${atom}<b>Getting your picture ready</b><small></small>${cue('resume','cue','Start portrait','rd-primary')}</div>
      </div>
      <!-- SHOW 3.1 ONE-CLICK SOUND (12-19): arms Burst sound + unmutes the Pads in one real click (desk-instruments.js) -->
      <button type="button" id="rdSoundOn" class="rd-soundon" data-on="false" aria-pressed="false">${g('speaker')}<span><b>Sound on</b><small>Press once: Burst + Pads</small></span></button>
      <div class="rd-short">
        <div class="rd-beat">
          <button type="button" data-do="mochi"><i class="rd-mochi"></i><span>Test Mochi</span></button>
          <!-- SHOW 3.1: one-click practice Mochi (wired and painted by control-room.js; refused while the room is live) -->
          <button type="button" data-testmochi="add" id="rdTestMochi" hidden style="display:none" title="Put a practice Mochi on stage. It wears a TEST tag, counts for nothing and is refused while your room is live."><i class="rd-mochi"></i><span>Test a Mochi</span></button>
          ${cue('kiss','heart','Kiss')}
        </div>
        <!-- SHOW 3.1 MAGIC AUTO (magic lane): the master switch and its sensitivity. Wired and painted by js/v9/magic-auto.js (window.RVMagicAuto, event 'rv-magic-auto'); nothing else here belongs to it -->
        <div class="rd-magic" role="group" aria-label="Magic Auto" style="display:grid;grid-template-columns:1.6fr 1fr;gap:8px;margin:0 0 8px"><button type="button" data-magic="auto" aria-pressed="true" title="Every expression and gesture trigger armed in every stage mode. Manual buttons still work."><span>Magic: Auto</span></button><button type="button" data-magic="level" title="How easily your hand gestures set off magic: Low, Normal or High. The Mochi mood is in the Mochi header."><span>Gestures: High</span></button></div>
        <div class="rd-modes" role="group" aria-label="Hand effects">${cue('off','stop','Off')}${cue('flow','flow','Flow')}${cue('fire','fire','Fire')}${cue('space','space','Space')}</div>
        <p id="rdHelp" role="status"></p>
      </div>
    </aside>
  </div>
  <footer class="rd-bottom">
    <div class="rd-cover">${g('music')}</div>
    <div class="rd-title"><small id="rdSongStatus">Website player</small><b id="rdSong">No track selected</b><span id="rdArtist"></span></div>
    <div class="rvn-strip" role="group" aria-label="Site player">${cue('rvn-player.back10','','−10')}${cue('rvn-player.toggle','cue','Play / Pause')}${cue('rvn-player.fwd10','','+10')}</div>
    <div class="rd-timeline"><time id="rdTime">–:––</time><div id="rdProgress"><i></i></div><time id="rdDuration">–:––</time></div>
    <!-- SHOW 3.1 SHOW DIRECTOR (director lane): the "Run my show" strip. Filled, wired and painted by js/host28/show-director.js (window.RVShowDirector); nothing else here belongs to it -->
    <div class="rd-director" id="rvDirector"></div>
    <div class="rd-badge">PRIVATE <b>2.9</b></div>
  </footer>`;
}

function website(root,visible,showOpen){
  // The embedded page owns authentication, playback, queue mutations and grades.
  // Only the fixed-size read-only projection can enter the desk.
  const api=window.RVReviewLink, box=$('rdViewport'), start=$('rdStart');
  let wanted=false,session=false,seq=0,placed='',pending=false,pollAt=0,lastSong,lastSeen=0;
  const covers=new Map(), current=new Set();
  const wave=window.RVWaveDeck(api,root);
  function art(el,row){
    const key=row?.cover&&row.id;
    if(el.dataset.art===(key||''))return;
    el.querySelector('img')?.remove();
    el.dataset.art=key||'';
    if(!key||!api?.artwork)return;
    if(!covers.has(key))covers.set(key,Promise.resolve(api.artwork(key)).catch(()=>null));
    covers.get(key).then(data=>{
      if(!data||el.dataset.art!==key||typeof data!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(data))return;
      const im=new Image(); im.alt=''; im.src=data;
      im.onerror=()=>im.remove(); el.append(im);
    });
  }
  function paintQueue(target,songs){
    const list=target.querySelector('ol');
    list.hidden=!songs.length;
    [...list.children].forEach((li,i)=>{
      const row=songs[i];li.hidden=!row;
      art(li.querySelector('.rd-cover'),row);
      content(li.querySelector('b'),row?.title||'Untitled');
      content(li.querySelector('small'),row?.artist||'');
      const e=li.querySelector('em');
      const priority=row?.priority??(row?.boost&&row.boost!=='Free'?row.boost:'');
      content(e,priority);e.dataset.paid=String(!!priority);
      li.title=row?[row.title,row.artist,row.type,priority,row.status].filter(Boolean).join(' · '):'';
    });
  }
  function display(info){
    const connected=info?.state==='ready', song=connected?info.song:null;
    lastSong=song||info?.kept||null; lastSeen=Date.now();   // the last song stays pausable while the website is silent
    window.dispatchEvent(new CustomEvent('rv-site-monitor',{detail:info||{state:'unavailable',song:null,queueReady:false,queue:[]}}));
    // Only the waiting list follows Review's same-host fallback. Keep the
    // player, monitor event and transport bound to the original observation.
    const projected=!document.querySelector('.rv31-preview')&&$('rdLink').dataset.hardware!=='yes'
      ?window.RVReviewActions?.pairedQueue?.(info,true):null;
    const queue=projected||info,known=queue?.state==='ready'&&queue.queueReady;
    const rows=known?queue.queue.slice(0,3):[];
    const conflict=queue?.conflict||info?.state==='conflict';
    const service=queue?.issue||'';
    const message=conflict?'Check the active track in the Site console.':
      service?service+'. '+(queue?.refresh?'Refresh in Review or use the Site console.':'Check the Site console.'):
      queue?.refresh?'Refresh the paired queue in Review.':known?'The queue is clear.':
      connected?'Check the Site console for waiting songs.':'Waiting for the website queue.';
    current.clear();
    for(const r of [song,...rows])if(r?.id)current.add(r.id);
    for(const id of covers.keys())if(!current.has(id))covers.delete(id);
    const paired=connected&&(info.pairedHost?.handle||info.pairedHost?.name);
    content($('mxPairCheck'),paired?'Paired to '+paired+' · Check that the website shows the same host.':'Check the host account before you play or grade.');
    $('mxPairCheck').dataset.todo=String(!paired);
    const link=$('rdLink');
    if(document.querySelector('.rv31-preview')){
      link.dataset.on='no';
      content(link,'Offline preview');link.title='Sample queue. No changes go to the website.';
    }else if(link.dataset.hardware!=='yes'){
    link.dataset.on=connected&&!service?'yes':'no';
    content(link,service?'Check queue':connected?'Song feed linked':info?.state==='offline'?'Site offline':info?.state==='waiting'?'Link pending':'Site not linked');
    link.title=service?message:connected?'The website song feed is linked. Press to open the Review tab.':'The website song feed is not linked yet. Press to open the Review tab.';
    }
    const n=known&&Number.isSafeInteger(queue.total)?queue.total:null;
    content($('rdTotal'),n===null?'':n+' in queue');
    paintQueue(root.querySelector('.rd-library .rd-queue'),rows);
    paintQueue($('mxCheckQueue'),rows);
    content($('mxCheckCount'),n==null?'':n+' in queue');
    $('mxWaitQueue').hidden=!!rows.length;
    content($('mxWaitQueue'),message);
    const ready=service?'Check queue':connected?'Song feed linked':'Song feed offline';
    content($('mxFeedState'),ready);$('mxFeedState').dataset.on=connected&&!service?'yes':'no';
    content($('mxDeskAccount'),paired?'Paired · '+paired:'Verify host');
    $('mxDeskAccount').title=$('mxPairCheck').textContent;
    art($('mxTrackArt'),song);
    content($('mxTrackKind'),!song?'Website player':(song.playback?.playing||song.stage==='playing'?'Playing':song.stage==='paused'?'Paused':'Selected')+' · '+(song.type==='video'?'Video':'Audio'));
    content($('mxTrackName'),song?.title||(connected?'No track selected':'No track yet'));
    content($('mxPerformer'),song?.artist||'');
    const empty=$('rdEmpty');empty.hidden=!!rows.length;
    content(empty.querySelector('strong'),conflict?'Check stage':queue?.refresh?'Refresh queue':known?'Queue is clear':connected?'Check queue':'Waiting for website');
    content(empty.querySelector('p'),known?'New submissions appear here.':message);
    content($('rdSongStatus'),song?(song.playback?.playing||song.stage==='playing'?'Playing':song.stage==='paused'||song.playback&&!song.stage?'Paused':'In review'):'Website player');
    content($('rdSong'),song?.title||(connected?'No track selected':'No track yet'));
    content($('rdArtist'),song?.artist||'');
    art(root.querySelector('.rd-bottom .rd-cover'),song);
    // native Review board (read-only projection of the same snapshot)
    art($('rvnArt'),song);
    content($('rvnSong'),song?.title||(connected?'No track selected':'No track yet'));
    content($('rvnArtist'),song?.artist||'');
    content($('rvnStage'),$('rdSongStatus').textContent);
    content($('rvnGrade'),song?.grade?'Verdict on site: '+song.grade:'');
    paintQueue($('rvnQueue'),rows);
    content($('rvnTotal'),n==null?'':n+' in queue');
    $('rvnWait').hidden=!!rows.length;
    content($('rvnWait'),message);
    timeline();
  }
  const stamp=n=>Number.isFinite(n)&&n>=0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'–:––';
  function timeline(){
    const p=lastSong?.playback;
    transport(!!(p?.playing||lastSong?.stage==='playing'));
    const dt=p?.playing&&Number.isFinite(p.at)?Math.max(0,Math.min(4,(Date.now()-p.at)*.001)):0;
    const end=p&&Number.isFinite(p.duration)&&p.duration>0?p.duration:null;
    const sec=p&&Number.isFinite(p.position)?Math.min(end??Infinity,Math.max(0,p.position+dt)):null;
    content($('rdTime'),stamp(sec));content($('rdDuration'),stamp(end));
    const bar=$('rdProgress');
    bar.firstElementChild.style.width=(end&&sec!=null?100*sec/end:0)+'%';
    bar.dataset.available=String(!!end);
    content($('rvnTime'),stamp(sec));content($('rvnDur'),stamp(end));
    $('rvnBar').firstElementChild.style.width=(end&&sec!=null?100*sec/end:0)+'%';
    wave.paint(lastSong,sec,end);
    root.querySelector('.rd-timeline').classList.toggle('rd-none',!p);
  }
  // The footer key shows what a press does, like the big one on the board: two bars while the song plays, a triangle otherwise.
  function transport(playing){
    for(const b of root.querySelectorAll('[data-do="rvn-player.toggle"]')){
      if(b.dataset.playing===String(playing))continue;
      b.dataset.playing=String(playing);
      const icon=b.querySelector('svg'),said=playing?'Pause the live song':'Play the live song';
      if(icon)icon.outerHTML=graphic(playing?'pause':'cue');
      b.setAttribute('aria-label',said);if(b.dataset.wired!=='false')b.title=said;
    }
  }
  function poll(){
    if(!showOpen())return;
    timeline();
    if(lastSeen&&Date.now()-lastSeen>12000)display(null);
    if(pending||Date.now()<pollAt)return;
    pollAt=Date.now()+2000;
    if(!api?.snapshot){display(null);return;}
    pending=true;
    Promise.resolve(api.snapshot()).then(display).catch(()=>display(null)).finally(()=>{pending=false;});
  }
  const rect=()=>{
    const b=box.getBoundingClientRect();
    const x=Math.ceil(b.left), y=Math.ceil(b.top);
    const width=Math.floor(Math.min(innerWidth,b.right))-x, height=Math.floor(Math.min(innerHeight,b.bottom))-y;
    return x>=0&&y>=44&&width>=240&&height>=140?{x,y,width,height}:null;
  };
  let grading=null,openIntent=0,showing=false,closing=false;
  const consoleSelected=()=>!document.querySelector('.rv31-preview')&&$('rdLink')?.dataset.hardware!=='yes'&&
    (!grading||grading.view()==='console');
  const allowed=()=>visible()&&root.dataset.page==='review'&&consoleSelected()&&!document.querySelector('dialog[open]')&&!!rect();
  let lastCheck=0,closeArmed=0,closeTimer=0;
  const CLOSE_MS=3000;
  function note(msg){content($('rdMessage'),msg);}
  function disarmClose(){
    clearTimeout(closeTimer);closeArmed=0;
    const button=root.querySelector('[data-do=closeSite]');
    delete button.dataset.armed;content(button.querySelector('span'),'Close site');
  }
  // Keep one picture, one queue node and one authenticated web view across transitions.
  const portraitButton=root.querySelector('[data-do=reviewPicture]');
  const portraitColumn=root.querySelector('.rd-monitor');
  const firstThree=$('mxCheckQueue'),summary=$('rdMessage');
  const wide=matchMedia('(min-width:1280px) and (min-height:660px)');
  const enough=matchMedia('(min-width:1000px) and (min-height:565px)');
  let dock=null,dockedSite=false;
  try{dock=localStorage.getItem('rv-private-review-picture');}catch{}
  if(dock==null&&window.RVGradingDesk)dock='on';   // Review board v2: the SHOW PREVIEW is visible by default
  function pictureColumn(){
    const shown=enough.matches&&dock==='on';
    portraitButton.hidden=!enough.matches;
    select(portraitButton,shown);
    portraitButton.title=shown?'Use the full width for grading':'Keep your portrait beside the review board';
    root.dataset.reviewPicture=shown?'yes':'no';
    if(shown&&dockedSite){
      if(firstThree.parentElement!==portraitColumn)portraitColumn.append(firstThree);
    }else if(firstThree.parentElement===portraitColumn)summary.before(firstThree);
  }
  for(const mq of [wide,enough])mq.addEventListener('change',pictureColumn);
  function state(v){
    const active=!!v?.visible;
    if(v?.state==='closed'&&v.ok!==false&&!active){session=false;disarmClose();}
    dockedSite=active;pictureColumn();
    start.hidden=active;
    root.querySelector('[data-do=queueSite]').hidden=session;
    $('mxDeskAccount').hidden=!active;
    root.querySelector('[data-do=closeSite]').hidden=!session;
    // The word stays "Review": "Review • open" was wider and slid Performance, Troubleshoot and Settings under the mouse. A dot says it.
    {const tab=root.querySelector('nav [data-do=review]');tab.dataset.open=session?'yes':'no';tab.title=session?'The Site console is open':'';}
    $('rdSiteName').textContent=active?'ReactivVibeAI  /  Live review':'Website review board';
    content($('rdSiteNote'),active?(v.state==='signin'?'Sign in to review':v.state==='loading'?'Opening website':'Real reviews • changes save to the site'):'Real show controls');
    if(v?.note)content($('rdSiteNote'),v.note);
    $('rdSiteNote').title=$('rdSiteNote').textContent;
    if(!active&&v&&v.state!=='closed')note(v.note||'The board could not open here. Press Open review board to try again.');
    for(const b of root.querySelectorAll('[data-do="mount"] span'))content(b,session?'Return to review board':'Open review board');
  }
  function hide(){
    ++openIntent;
    disarmClose();
    if(!wanted&&!placed)return Promise.resolve();
    wanted=false;placed='';showing=false;seq++;
    state(null);
    if(!api?.hide)return Promise.resolve();
    return Promise.resolve(api.hide()).catch(()=>{note('Could not hide the website. Close the review window before switching.');});
  }
  function scheduleConsole(tab){
    if(!consoleSelected())return;
    const intent=++openIntent;
    requestAnimationFrame(()=>{
      if(intent!==openIntent||root.dataset.page!=='review'||!consoleSelected()||closing)return;
      if(!wanted||tab)mount(tab);
    });
  }
  async function mount(tab){
    if(!consoleSelected())return;
    if(closing){note('The website is still closing. Wait a moment, then press it again.');return;}
    if(!api?.show){note('The review board needs the updated LIVE Link desktop app.');return;}
    if(!allowed()){note(document.querySelector('dialog[open]')?'Close the open window on the desk first, then press Open review board.':'Make this window larger to show the review board.');return;}
    const pos=rect(), ticket=++seq;
    placed=JSON.stringify(pos);wanted=true;showing=true;
    note('Opening your review board…');
    const answer=await api.show(pos,tab).catch(()=>null);
    if(ticket!==seq)return;
    showing=false;
    if(!allowed())return hide();
    session=session||!!answer?.visible;
    wanted=!!answer?.visible;
    state(answer);
    if(!answer)note('Could not reach the website. Check the internet, then press Open review board.');
  }
  function fit(){
    if(!wanted||showing||closing)return;
    if(!allowed()){hide();return;}
    const pos=rect(), key=JSON.stringify(pos), ticket=seq;
    const change=key!==placed;
    if(!change&&Date.now()<lastCheck+1500)return;
    lastCheck=Date.now();placed=key;
    const res=change?api.place(pos):api.status();
    Promise.resolve(res).then(v=>{
      if(ticket!==seq)return;
      if(!v?.visible){wanted=false;placed='';}
      state(v);
    }).catch(()=>{if(ticket===seq)hide();});
  }
  function switchTo(name){
    if(name!=='review')hide();
    root.dataset.page=name;
    root.querySelector('.rd-deck').hidden=name!=='perform';
    root.querySelector('.rd-site').hidden=name!=='review';
    for(const b of root.querySelectorAll('nav button'))select(b,b.dataset.do===name);
    root.dispatchEvent(new CustomEvent('rdpage',{detail:name}));
    if(name==='review'&&!wanted)scheduleConsole();
  }
  function action(name){
    if(['perform','review','setup','repair','settings'].includes(name))switchTo(name);
    else if(name==='reviewPicture'){
      dock=root.dataset.reviewPicture==='yes'?'off':'on';
      try{localStorage.setItem('rv-private-review-picture',dock);}catch{}
      pictureColumn();fit();
    }
    else if(name==='mount')mount();
    else if(name==='queueSite'&&!session)mount('queue');
    else if(name==='closeSite'&&api?.close&&session&&!closing&&consoleSelected()){
      // Two presses within 3 seconds: the first only arms the key, so a slip next to Browser cannot close the board.
      const key=root.querySelector('[data-do=closeSite]'),label=key.querySelector('span');
      if(!(closeArmed>performance.now())){
        closeArmed=performance.now()+CLOSE_MS;content(label,'Press again to close');key.dataset.armed='yes';
        clearTimeout(closeTimer);closeTimer=setTimeout(()=>{closeArmed=0;content(label,'Close site');delete key.dataset.armed;},CLOSE_MS);
        return;
      }
      disarmClose();++openIntent;
      const ticket=++seq;
      showing=false;closing=true;key.disabled=true;
      api.close().then(v=>{
        if(ticket!==seq)return;
        if(v?.state==='closed'&&!v.visible&&v.ok!==false){
          session=false;wanted=false;placed='';state(null);note('The website is closed. Sign in again if asked when you return.');
        }else{
          wanted=!!v?.visible;state(v);
          content($('rdSiteNote'),v?.note||'Close unconfirmed. Check the site before switching accounts.');
        }
      }).catch(()=>{if(ticket===seq)content($('rdSiteNote'),'Close unconfirmed. Check the site before switching accounts.');})
        .finally(()=>{key.disabled=false;closing=false;});
    }
    else if(name==='openweb')mount();   // retired key: the board only ever opens here, never in a browser
    else if(name.startsWith('rvn-')){
      const acts=window.RVReviewActions, said=$('rvnNote');
      if(!acts){content(said,'Review keys are still loading.');return;}
      const player=name.startsWith('rvn-player.');
      const target=player&&Date.now()-lastSeen>=0&&Date.now()-lastSeen<10000?lastSong?.id:null;
      if(player&&!target){
        content(said,'Open Review and select the active track.');
        switchTo('review');return;
      }
      Promise.resolve(acts.run(name.slice(4),player?{id:target}:undefined)).then(v=>{
        if(player&&target!==lastSong?.id)return;
        if(player&&v?.handoff){switchTo('review');root.__rvNotify?.('Open Site console and check the active player.');}
        content(said,v?.note||(v?.ok?'Done.':'Nothing was changed.'));said.dataset.kind=v?.ok?'ok':v?.needs?'need':'no';
        if(v?.ok)pollAt=0;
      }).catch(()=>content(said,'That did not go through. Nothing was changed.'));
    }
  }
  new ResizeObserver(fit).observe(box);
  new MutationObserver(fit).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  window.addEventListener('pagehide',hide);
  window.addEventListener('resize',fit);
  root.querySelector('.rd-book').addEventListener('scroll',fit,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else poll();});
  // Lock mark + tooltip on every key the adapter says is not linked yet. Nothing here decides it: review-actions.js does.
  for(const a of window.RVReviewActions?.list()||[])for(const b of root.querySelectorAll('[data-do="rvn-'+a.id+'"]')){
    b.dataset.wired=String(a.wired);
    b.title=a.wired?a.label:window.RVReviewActions.NEED+': use the console beside this board tonight.';
  }
  // Review board v2 (js/host28/review-board.js): GPT's grading desk is the default Review view. The official console
  // keeps this file's one #rdViewport node and is shown only while the board is in its "Site console" view.
  grading=window.RVGradingDesk?.mount(root,{onView:(v,tab)=>{if(v==='console')scheduleConsole(tab);else hide();}});
  state(null);
  switchTo('perform');
  return {action,hide,fit,poll};
}

function boot(){
  const v=window.__vt, ui=window.VTShowTab, tab=$('shTab');
  if(!v||!ui||!tab||!$('rvFittingMochi'))return setTimeout(boot,180);
  const root=document.createElement('section');
  root.id='rdLive';root.hidden=true;root.setAttribute('aria-label','Private performance desk');
  root.innerHTML=buildDesk();document.body.append(root);
  const back=document.createElement('button');
  back.type='button';back.id='rdBack';back.hidden=true;
  back.innerHTML=graphic('undo')+'Back to desk';
  document.body.append(back);
  let advanced=false, lastFrame=null, wakeAt=0, lastVisible=false, note='', noteUntil=0;
  const inGuide=()=>window.RVHostCheck?.active?.()||ui.calibrating?.();
  const visible=()=>!root.hidden&&!tab.hidden&&!document.hidden&&!inGuide();
  const web=website(root,visible,()=>!tab.hidden&&!document.hidden&&!inGuide());
  const action=k=>root.querySelector(`button[data-do="${k}"]`);
  const poke=id=>{const b=$(id); if(b&&!b.disabled&&!b.hidden)b.click();};
  const nativeId=()=>v.settings.mask?null:({cat07:'07',hatter15:'15'})[v.settings.character];
  const isCam=()=>v.settings.mask&&v.settings.camMode;
  const isGroup=()=>!!(isCam()&&v.settings.groupCam);      // GROUP CAMERA: two or more people, nobody is scanned
  const posturePaint=ui.mountPosture($('rdPostures'),false,()=>paint());
  const feedback=s=>{note=s;noteUntil=performance.now()+3800;if(root.dataset.page==='review'||(s&&root.dataset.studio==='on'&&!root.dataset.more))room?.notify(s);};
  const original=k=>{
    if(k.startsWith('dance-'))return document.querySelector(`#rvDancePads button[data-cue="${k.substring(6)}"]`);
    if(k.startsWith('world-'))return $('shW-'+k.substring(6));
    if(k.startsWith('cast-'))return $('rvSelect'+k.substring(5));
    return $(({testburst:'rvCostumeCue',mochi:'rvFittingMochi',lights:'rvHouseCue',glasses:'rvGlasses',
      burst:'rvBurst'+nativeId(),express:'rvExpress',kiss:'rvKiss',tongue:'rvTongue',obs:'rvObsLink'})[k]||'rd-absent');
  };
  // Show 3.1: the two practice-only pads (test guest, test burst) are removed while the real room is connected.
  const show31=location.host==='127.0.0.1:8797';
  if(show31){
    $('rdAir').addEventListener('click',()=>{
      root.querySelector('nav [data-do="repair"]')?.click();
      care.openOutput?.();
    });
    const meter=$('rdRecorder'),warning=$('rdRecAlert');
    let fault=false, recoveries=0, resumedUntil=0;
    const preflight={
      spaceLow:['Disk almost full','Less than 2 GB free. Pick another folder in LIVE Link Settings.'],
      spaceFolder:['Check folder','Check your recording folder in LIVE Link Settings.'],
      spaceUnknown:['Check space','Cannot verify free space. Check your recording drive.'],
      test:['Test mode','Turn off Test mode in LIVE Link before going live.'],
      paused:['Link paused','Resume the TikTok connection in LIVE Link.'],
      disabled:['Link disabled','Check LIVE Link access with the site owner.'],
      account:['Check host','Check pairing and the verified TikTok account in LIVE Link.'],
      disconnected:['Check TikTok','Open LIVE Link and check your TikTok connection.'],
      reconnecting:['Reconnecting','Waiting for TikTok to reconnect. Check LIVE Link if this continues.'],
      connecting:['Connecting','Waiting for TikTok detection.'],
      closing:['Finishing','Closing the previous recording.']
    };
    const report=(s,checking=false)=>{
      if(s?.state==='hardware'){
        const badge=$('rdLink');
        if(badge){
          badge.dataset.hardware='yes';badge.disabled=true;
          content(badge,'Practice');
          badge.title='Practice: phone and OBS only. TikTok, recording, clips and the website are off.';
        }
      }
      const check=preflight[s?.state];
      const full=s?.state==='failed'&&s.reason==='disk';
      const rec=full?'Not recording: disk full':check?'Not recording yet: '+check[0]:{hardware:'Practice',preview:'Preview',blocked:'Recording is off in this copy',off:'Recording is off',
        stopped:'Recording stopped',failed:'Not recording',empty:'Recording is starting',waiting:'LIVE found, recording not started',stalled:'Recording interrupted',
        writing:'Recording',armed:'Ready to record'}[s?.state]||'Recorder not answering';
      const clips=['hardware','preview'].includes(s?.state)?'Clips are off':
        {off:'Clips are off',armed:'Clips on',busy:'Finishing the recording',checking:'Sent to the artist, last check',processing:'Making the clips',
        saved:'Clip saved on this PC, sending',waitingSend:'Clip saved on this PC · Waiting to send',disk:'No clips: disk almost full',
        access:'Clips not allowed yet',pending:'Clips not finished',failed:'A clip did not send',sent:'Sent to the artist',missed:'A song was not recorded'}[s?.clips]||'Clips: no answer';
      const privateRun=['hardware','preview'].includes(s?.state);
      if(meter?.dataset)meter.dataset.session=privateRun?'private':s?.state?'connected':'checking';
      const gaps=!privateRun&&Number.isSafeInteger(s?.withGaps)&&s.withGaps>0?s.withGaps:0;
      const gapNote=gaps?gaps+' sent with missing footage. Check Recordings.':'';
      const endCount=!privateRun&&Number.isSafeInteger(s?.waitingEnd)&&s.waitingEnd>0?s.waitingEnd:0;
      const finish=endCount?'Finish '+endCount+' open review'+(endCount===1?'':'s')+' on the website. If needed, retry in Recordings > Make & send clips.':'';
      const clipIssue=!privateRun&&['armed','waiting','writing','empty','stalled','failed','closing','spaceLow','spaceFolder','spaceUnknown'].includes(s?.state)&&
        ({off:['Clips off','Website clip delivery is off. Check host access in LIVE Link.'],
          access:['Clip access','Check pairing and artist clip permission. Retry in Recordings.'],
          failed:['Clip failed','Check failed artist clip uploads in Recordings.'],
          missed:['Clip missed','Check missed clips in Recordings.'],
          waitingSend:['Waiting to send','The clip is saved on this PC. LIVE Link sends it by itself when the website answers. Keep LIVE Link open.'],
          disk:['Disk almost full','Not enough free space to make the clips. Free some space on the recordings drive.'],
          pending:['Clip pending','Check pending artist clips in Recordings.']})[s?.clips];
      const recIssue=['failed','stalled'].includes(s?.state);
      // A short interruption can start and end while the desk is hidden.
      // A local sequence survives visibility changes and contains no room or artist data.
      const recovered=s?.state==='writing'&&Number.isSafeInteger(s.recoveries)&&s.recoveries>0;
      if(recovered&&s.recoveries!==recoveries){
        recoveries=s.recoveries;
        resumedUntil=Date.now()+12000;
      }else if(s&&!recovered&&!recIssue){
        recoveries=0;
        resumedUntil=0;
      }
      const action=check?.[1]||(full?'Less than 2 GB free on the recordings drive. Free some space or pick another folder in LIVE Link Settings.':'')||({
        blocked:'Recording is switched off in this copy of the app, so no clips are made.',off:'Recording is switched off in LIVE Link Settings.',stopped:'Stopped by host.',
        failed:'Check recording and disk space in LIVE Link.',empty:'Nothing is saved yet.',waiting:'LIVE detected. Recorder has not started.',
        stalled:'Video interrupted or no recent file growth.',writing:recovered?'Recording resumed. Check the affected review in Recordings for a possible gap.':'Video active and file grew within 15 seconds.',
        hardware:'Practice. Clips are off in practice.',armed:'Watching TikTok. Recording starts by itself when you go LIVE.',preview:'Recording is off in the preview.'
      }[s?.state]||'Status unavailable. Check your LIVE Link pairing.');
      const remedy=[finish||clipIssue?.[1],gapNote].filter(Boolean).join(' ');
      meter.title=action+' '+(remedy||'Last refers to the previous clip job.');
      meter.dataset.rec=remedy?'warn':s?.state==='writing'?'on':
        privateRun||s?.state==='armed'||s?.state==='closing'?'idle':'warn';
      content(meter,rec+' · '+(gaps&&s.clips==='sent'?gaps+' with gaps':clips)+(endCount?' · '+endCount+' open':''));
      const explain=$('rdAutoRecordNote');
      if(explain&&explain!==meter){
        content(explain,s?.state==='hardware'?'Clips are off in practice. In a connected show they are recorded and sent to the artist by themselves.':privateRun?'Preview. Nothing is recorded or sent.':
          action+' '+(remedy||clips+'.')+' No OBS backup.');
      }
      // Review can hide the whole monitor. Use the existing host-only alert
      // slot without focus changes, sounds or audience-visible notifications.
      if(recIssue)fault=true;
      else if(['writing','armed','hardware','preview','stopped','off','blocked','spaceLow','spaceFolder','spaceUnknown'].includes(s?.state))fault=false;
      const warn=full?'Disk full, not recording':recIssue?'Recording interrupted':fault?'Check recording':
        check&&!['connecting','closing'].includes(s?.state)?check[0]:
        !s&&!checking?'Check recording':['blocked','off'].includes(s?.state)?rec:endCount?'Finish '+endCount+' review'+(endCount===1?'':'s'):clipIssue?.[0]||(gaps?'Sent with gaps':'');
      const resumed=!warn&&recovered&&Date.now()<resumedUntil;
      if(warning.dataset)warning.dataset.resumed=resumed?'yes':'no';
      warning.hidden=!warn&&!resumed;
      warning.title=warn||resumed?(recIssue?'TikTok recording interrupted. ':'')+meter.title:'';
      content(warning,warn||(resumed?'Recording again':''));
    };
    let ticket=0, pending=false;
    async function refreshRecorder(){
      if(!visible()||pending)return;
      pending=true;
      const request=++ticket;
      const expire=setTimeout(()=>{
        if(request!==ticket)return;
        ++ticket;pending=false;report(null);
      },3000);
      let result;
      try{result=await window.RVRecorderStatus?.();}catch{result=null;}
      clearTimeout(expire);
      if(request!==ticket)return;
      pending=false;
      report(visible()?result:null);
    }
    meter.hidden=false;report(null,true);
    setInterval(refreshRecorder,1000);
    document.addEventListener('visibilitychange',()=>{
      ++ticket;pending=false;report(null,true);refreshRecorder();
    });
  }
  // ---- SHOW 3.1 DESK LOOK: the one line to change is LOOK_31 ----
  //   'refined' = GPT's colour-coded desk plus the glass / padding craft pass (control-room.css, last block "SHOW 3.1 REFINED")
  //   'gpt'     = GPT's original desk colours, exactly as Private 2.9 draws them (no craft pass, no warm pass)
  //   'warm'    = the 18 Dec warm brand pass with section colours (the desk as it was before the craft pass)
  const LOOK_31='refined';
  if(show31){
    root.classList.add('rd-31');
    if(LOOK_31==='warm')root.classList.add('rd-sections');else if(LOOK_31==='refined')root.classList.add('rd-refined');
    const badge=root.querySelector('.rd-badge');if(badge)badge.innerHTML='SHOW <b>3.1</b>';
    // refined only: the selected workspace tab is drawn as one pill that slides (two CSS variables on the nav; nothing else changes)
    if(LOOK_31==='refined')try{
      const nav=root.querySelector('.rd-main nav');
      const pill=()=>{
        const b=nav.querySelector('button[aria-pressed=true]');
        if(!b||!b.offsetWidth){nav.removeAttribute('data-pill');return;}
        nav.style.setProperty('--pill-x',b.offsetLeft+'px');nav.style.setProperty('--pill-w',b.offsetWidth+'px');nav.setAttribute('data-pill','');
      };
      const ro=new ResizeObserver(pill);ro.observe(nav);for(const b of nav.children)ro.observe(b);
      new MutationObserver(pill).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
    }catch{/* the tab keeps its own pill */}
  }
  // Private cast portraits are served only with a site grant. Without one the request is refused, and the tile
  // used to show the browser's broken-picture mark. It now shows a neutral padlock and asks again when a grant
  // arrives. The server still decides: nothing here permits a look, and the tile stays disabled until it is allowed.
  const LOCK_NOTE='Unlocks by itself once this PC is paired and the website allows it.';
  const lockedArt='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#1b1716"/><g fill="none" stroke="#857b75" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><rect x="33" y="40" width="34" height="27" rx="5"/><path d="M40 40v-8a10 10 0 0 1 20 0v8"/></g><circle cx="50" cy="53" r="3.4" fill="#857b75"/></svg>');
  for(const im of root.querySelectorAll('.rd-person button[data-do^="cast-"] img')){
    const art=im.getAttribute('src');
    const tile=im.closest('button'),tag=tile.querySelector('small');
    const lock=()=>{if(im.dataset.locked)return;im.dataset.locked='yes';im.src=lockedArt;tile.dataset.locked='yes';tag.textContent='Locked until this PC is paired';};
    im.addEventListener('error',lock);
    if(im.complete&&!im.naturalWidth)lock();
    window.RVCast?.subscribe?.(()=>{if(im.dataset.locked){delete im.dataset.locked;delete tile.dataset.locked;tag.textContent='3D host';im.src=art;}});
  }
  if(show31)for(const b of root.querySelectorAll('[data-do="mochi"],[data-do="testburst"]')){b.hidden=true;b.disabled=true;b.style.display='none';b.dataset.do='off31';}
  const bindings=[...root.querySelectorAll('[data-do]')].filter(b=>/^(dance-|world-|cast-|mochi$|testburst$|burst$|lights$|glasses$|express$|kiss$|tongue$|obs$)/.test(b.dataset.do));
  const expression=window.RVExpressionDesk(root,{v,nativeId,visible,web,select,content,graphic});
  const modules={root,v,ui,graphic,content,select,advanced:showAdvanced,feedback,expression};
  const care=window.RVDeskCare.mount(modules);
  root.addEventListener('rv-gesture-guide',()=>{
    root.querySelector('nav [data-do="repair"]')?.click();
    care.openGestures?.();
  });
  const voices=window.RVMochiBus=window.RVCreateMochiVoices({v,feedback});
  const instruments=window.RVInstruments(modules);
  const room=window.RVControlRoom({...modules,instruments,nativeId,isCam,web});
  root.__rvNotify=m=>{if(m&&root.dataset.studio==='on'&&!root.dataset.more)room?.notify(m);};   // panel 12-19: Studio hides #rdHelp, so a refusal or note also shows as the desk toast
  const changePage=page=>{care.show(page);room?.show(page);};
  // Show 3.1: the setup reminder chip (definition at the top of this file). Read-only; a click presses the existing Setup tab.
  let nudgeAt=0;
  // The header holds still (Dec 31): what comes and goes (sound, feed, mic, mute, layout) stands left of what stays (reminder, Practice, Check my show).
  const gap=root.querySelector('.rd-main .rd-spacer'),mic=root.querySelector('.rd-main [data-do=micstop]');
  if(gap&&mic)gap.after($('rdLink'),mic);
  const nudge=show31&&care.pending?window.RVSetupNudge.mount(document,root.querySelector('.rd-main .mx-layout')||gap,{
    state:()=>care.pending(),session:window.sessionStorage,
    openSetup:()=>root.querySelector('nav button[data-do="setup"]')?.click()}):null;
  // With only the theme left to pick, the chip also opens that tile.
  nudge?.open.addEventListener('click',()=>{const p=care.pending();if(p.done&&p.look)care.openTheme();});
  root.addEventListener('rdpage',e=>changePage(e.detail));
  changePage(root.dataset.page);
  let fastExposure=0,fastTime=-Infinity,fastId='',fastFire=null;
  const viewKey=()=>isCam()?'camera':show31&&v.settings.mask?'mask:'+(v.settings.maskStyle||'classic'):v.who();
  root.__rvFastFire=()=>fastId===viewKey()&&performance.now()-fastTime<410?fastFire:null;
  const padsByName=new Map(Array.from(root.querySelectorAll('.rd-pad'),b=>[b.dataset.do.slice(6),b]));
  let portraitTake=null;
  const held=window.RVDeskHold?.mount({stage:root.querySelector('.rd-stage'),photo:$('rdPhoto'),wait:$('rdWait'),content});
  const sameTake=(a,b)=>a&&b&&a.cue===b.cue&&a.nonce===b.nonce;
  function portrait(frame,meters,fire,take,at){
    if(!visible()||!v.live.on)return;
    const photo=$('rdPhoto');
    if(frame.width!==photo.width||frame.height!==photo.height){photo.width=frame.width;photo.height=frame.height;}
    photo.getContext('2d').drawImage(frame,0,0);
    fastExposure=at||0;fastTime=performance.now()-(show31&&Number.isFinite(at)?Date.now()-at:0);fastId=viewKey();fastFire=fire;lastFrame=null;
    portraitTake=null;
    const pad=padsByName.get(take?.cue);
    if(pad&&nativeId()&&Number.isFinite(take.progress)&&sameTake(take,v.st.heroAck?.dance)){
      portraitTake={cue:take.cue,nonce:take.nonce,progress:Math.max(0,Math.min(1,take.progress))};
      if(pad.dataset.running==='true')pad.style.setProperty('--take',String(portraitTake.progress));
    }
    expression.meters(meters);photo.hidden=false;$('rdWait').hidden=true;held?.live();
    $('rdMonitor').dataset.on='yes';
  }
  function draw(){
    if(!visible())return;
    const st=v.st, img=st.pvImg;
    if(v.live.on&&(!show31||fastExposure>=(st.deskSince||0))&&fastId===viewKey()&&performance.now()-fastTime<420){
      content($('rdFps'),performance.now()-st.ackAt<2900&&st.ackFps>0?Math.round(st.ackFps)+' FPS':'');
      return;
    }
    const t=performance.now(), fresh=!!(v.live.on&&st.pvWho===v.who()&&(!show31?t-st.pvAt<2900:st.pvDesk===viewKey()&&t-st.pvAt<2600)&&img?.naturalWidth);
    const photo=$('rdPhoto');
    if(fresh&&lastFrame!==img){
      const w=img.naturalWidth,h=img.naturalHeight;
      if(photo.width!==w||photo.height!==h){photo.width=w;photo.height=h;}
      photo.getContext('2d').drawImage(img,0,0);lastFrame=img;
    }
    photo.hidden=!fresh; $('rdWait').hidden=fresh;
    if(!fresh){
      const on=v.live.on,noCam=!!window.RVDeskHold?.noCamera?.(v);
      held?.waiting({on,noCamera:noCam,cam:isCam(),key:viewKey(),obs:$('rvObsGo')?.dataset.linked==='yes',name:$('rdMonitor').textContent});
      action('resume').hidden=!!on||noCam;
    }else held?.live();
    $('rdMonitor').dataset.on=fresh?'yes':'no';
    content($('rdFps'),fresh&&t-st.ackAt<2900&&st.ackFps>0?Math.round(st.ackFps)+' FPS':'');
  }
  // Show switch melanie3d off: her tile is not on the desk at all.
  function restTile(b,k,srv){
    if(k!=='cast-07')return;
    const off=srv?.melanie3d===false;
    if(b.hidden!==off){b.hidden=off;b.style.display=off?'none':'';}
  }
  function paint(){
    if(!visible())return;
    const s=v.settings,id=nativeId(),on=v.live.on,cam=isCam(), mode=v.handMode(),st=v.st;
    const ack=performance.now()-(s.mask?st.maskAckAt:st.heroAckAt)<3000?(s.mask?st.maskAck:st.heroAck):null;
    const ready=on&&!!(id&&ack?.character===s.character&&ack.hostModel==='ready');
    const classic=!s.mask&&['ryo','melanie'].includes(s.character);
    const viewReady=ready||!!(on&&(
      classic&&ack?.on&&ack.ready&&ack.character===s.character||
      s.mask&&ack?.ok&&ack.drawn&&(cam?ack.cameraFx?.on||ack.cameraFx?.group:!ack.cam?.on&&!ack.cameraFx?.on)));
    const dance=!!(ready&&ack?.dance?.state==='playing');
    const pendingPad=document.querySelector('#rvDancePads button.sent')?.dataset.cue;
    for(const b of bindings){
      const k=b.dataset.do,orig=original(k);
      let value=orig?.getAttribute('aria-pressed');
      let disabled=!orig||orig.disabled||orig.hidden;
      restTile(b,k,st.srv);
      if(k.startsWith('cast-')){value=k.slice(5)===id;b.title=b.dataset.locked?LOCK_NOTE:'';}
      if(k.startsWith('dance-')){
        disabled=disabled||!ready;
        const take=ack?.dance;
        const synced=fastId===viewKey()&&performance.now()-fastTime<420&&sameTake(take,portraitTake);
        if(k!=='dance-stop'){
          const active=ready&&(!pendingPad||pendingPad===k.slice(6))&&take?.cue===k.slice(6)&&['playing','ending'].includes(take.state);
          const progress=active?Math.max(0,Math.min(1,synced?portraitTake.progress:Number.isFinite(take.progress)?take.progress:take.beat/Math.max(1,take.total||16)||0)):0;
          b.style.setProperty('--take',String(progress));
          b.setAttribute('data-running',String(!!active));
          b.toggleAttribute('data-synced',!!(active&&synced));
          if(active)value=true;
          b.title=active?'Stop '+b.querySelector('span').textContent+' · '+Math.round(progress*100)+'%':orig?.title||'';
        }
      }
      if(k.startsWith('world-')){
        disabled=disabled||cam;
        value=k.slice(6)===(s.mask?s.maskBg:s.bg);
      }
      if(k==='express'){value=null;disabled=!id;b.title=id?'Open a private camera and avatar comparison':'Choose Melanie or Scientist first';}
      if(k==='burst'){
        value=!!s['burst'+id];disabled=disabled||!id;
        content(b.querySelector('span'),value?'Gift burst: on':'Gift burst: off');
      }
      if(k==='testburst')content(b.querySelector('span'),value==='true'?'End test':'Test burst');
      if(k==='mochi'){
        disabled=disabled||!on||!ack;
        content(b.querySelector('span'),value==='true'?'Remove Mochi':'Test Mochi');
      }
      if(k==='obs'){
        content(b.querySelector('span'),st.srv?.privateOutput||st.srv?.privatePicture?.outputs==='active'?'OBS in use':st.srv?.privatePicture?.outputs==='unknown'?'Check OBS':$('rvObsGo')?.dataset.linked==='yes'?'OBS linked':'Connect OBS');
        b.title=$('rvObsNote')?.textContent||'';
      }
      if(['testburst','lights','glasses','express','tongue','kiss'].includes(k))disabled=disabled||!id;
      // A faint key says why: these four work with the two 3D hosts only.
      if(['glasses','tongue','kiss'].includes(k))b.title=!id?'Works with Melanie or Scientist. Choose one first.':orig?.title||'';
      // Stage lights says why it is grey ON the key: it needs a 3D host (Melanie or Scientist), the portrait started,
      // and one of the two venues (The Foundry, Willow Farm) loaded. Not Face Cam, masks or classic hosts.
      if(k==='lights'){
        const venueOk=!!window.VTLogic?.VENUES?.includes(s.bg);
        const why=!id?(cam?'not in Face Cam':s.mask?'not with masks':'3D hosts only'):!on?'start the portrait':
          !venueOk?'pick a venue below':disabled?'getting ready':'';
        content(b.querySelector('span'),value==='true'?'Stop lights':why?'Stage lights · '+why:'Stage lights');
        b.dataset.why=why?'yes':'no';
        if(why)b.title='Stage lights work with Melanie or Scientist (3D hosts) in The Foundry or Willow Farm, with the portrait started. Now: '+why+'.';
        else if(b.title!==(orig?.title||''))b.title=orig?.title||'';
      }
      if(value!=null)select(b,value===true||value==='true');
      if(b.disabled!==!!disabled)b.disabled=!!disabled;
    }
    select(action('face'),cam&&!s.groupCam);
    for(const k of ['off','flow','fire','space']){
      const b=action(k);select(b,k===mode);
      b.disabled=k!=='off'&&((cam&&s.groupCam)||!on||!(id||classic||s.mask));
      b.title=!b.disabled?'':(cam&&s.groupCam)?'Off in Group camera':!on?'Start the portrait first.':'Choose a host or mask first.';
    }
    const stats=v.tracker()?.stats;
    content($('rdMonitor'),(cam&&s.groupCam)?'Group camera':cam?'Face Cam':id==='07'?'Melanie':id==='15'?'Scientist':classic?s.character==='ryo'?'Ryo':'Melanie':'Mask');
    content($('rdHostLabel'),id==='07'?'Melanie':id==='15'?'Scientist':(cam&&s.groupCam)?'Group camera':cam?'Face Cam':'');
    // OBS output can be active even when the app cannot edit the scene.
    const air=$('rdAir'),srvNow=st.srv,health=portraitStatus(srvNow,window.RVPictureCondition?.());
    air.dataset.air=health.state;
    content(air.querySelector('span'),health.label);
    air.title=health.detail+' Click for picture repairs.';
    air.dataset.fault=health.fault?'yes':'no';
    {const said=health.label+'. Open picture troubleshooting';if(air.getAttribute('aria-label')!==said)air.setAttribute('aria-label',said);}
    // A classic has no foot solve. Show the hand count that actually reached its rig.
    const hands=viewReady&&Number.isInteger(ack?.trackedHands)?ack.trackedHands:null;
    const reading=v.deskTracking?.(ack,stats);
    content($('rdSource'),reading&&!reading.fresh?'':stats?.phone?.live?'Phone':stats?.faceFound?'Camera':'');
    const rawHands=reading?reading.hands:hands;
    const seenHands=v.handsShown?.(on&&(!reading||reading.current)?rawHands:null)??rawHands;
    const faceSeen=reading?reading.face:!!(viewReady&&(cam?ack.cameraFx?.tracking:stats?.faceFound));
    const signals=id&&on?ui.nativeSignals(v,reading&&!reading.current?null:ack,id,{stats}):null;
    if(signals&&!signals.dance&&!signals.hands&&seenHands>0&&signals.fresh)signals.Hands=['ok',seenHands>1?'Both':'One'];
    let legs=null;
    for(const k of ['Face','Hands','Legs']){
      const dest=$('rd'+k);
      const sensed=k==='Face'?faceSeen:k==='Hands'&&seenHands>0;
      const label=k==='Face'?(faceSeen?'Tracked':'Waiting'):k==='Hands'?
        (seenHands===2?'Both':seenHands===1?'One':classic||seenHands===0?'Waiting':'—'):classic?'Upper only':'—';
      const said=!on||(cam&&s.groupCam)?'Off':signals?signals[k][1]:label,signal=!on||(cam&&s.groupCam)?'idle':signals?signals[k][0]:
        sensed?'ok':label==='Waiting'?'find':'idle';
      if(k==='Legs'){legs={signal,text:said};continue;}
      content(dest,said);
      if(dest.parentElement.dataset.signal!==signal)dest.parentElement.dataset.signal=signal;
    }
    posturePaint(v);expression.refresh();
    const tracking=stats?.lowerBody;
    const body=id&&s['fullBody'+id];
    const pose=(!id?'Select a 3D host':!body?'Upper body':ui.posture(id)==='seated'?'Seated':signals?.fresh&&tracking?.host===s.character&&tracking.phonePose&&tracking.poseFps>0?'Phone · '+Math.round(tracking.poseFps)+' Hz':signals?.legs[2]||'Checking framing');
    if(id&&(!body||ui.posture(id)==='seated'))legs={signal:'idle',text:body?'Seated':'Upper only'};
    // LEGS: one answer per pass. desk-care.js knows the plain words (calib-scan.js); it used to write them over these four times a second.
    {const cell=$('rdLegs').parentElement,lamp=cell.__lamp?.(legs)||legs;cell.__base=legs;
     content($('rdLegs'),lamp.text);if(cell.dataset.signal!==lamp.signal)cell.dataset.signal=lamp.signal;
     content($('rdPoseState'),lamp.head||pose);}
    const clipped=root.querySelector('.rd-pads [aria-pressed="true"] span');
    content($('rdDanceStatus'),!id?'Select a 3D host':clipped?clipped.textContent+(ack?.dance?.bpm?' · '+ack.dance.bpm+' BPM':''):ready?'Following you':'Waiting for avatar');
    const mochi=ack?.mochi?.prop||show31&&ack?.mochi?.n;
    const fx=root.__rvFastFire()||ack?.fireState;
    const spellWhy=window.RVSpellDesk?.reason?.($('rdEndSpell'),on&&viewReady?ack:null,v);
    const activeSpell=window.RVSpellDesk?.paint?.($('rdEndSpell'),v,on&&viewReady?ack:null)||spellWhy;
    const help=!on?'Portrait paused':reading&&!reading.ready||!viewReady&&!cam?'Waiting for the picture':
      reading?.group?(reading.current?'Group camera is on. Nobody is scanned':'Waiting for your camera · Setup'):
      reading&&!reading.current?'Waiting for tracking · Camera check':
      dance?'Dance active':mochi&&ack?.mochi?.held?'Holding Mochi':
      reading&&!seenHands&&['flow','space','fire'].includes(mode)?'Waiting for hands · Gestures & powers':
      mode==='space'&&ack?.spell?.kind==='space'?'Space · on':mode==='flow'||mode==='space'||mode==='fire'&&(ack?'spell' in ack||show31&&(!fx?.phase||fx.phase==='disabled'):show31)?'Hand magic is on':mode==='fire'?(fx?.phase==='charging'?'Charging · '+Math.round(Math.max(0,Math.min(1,fx?.charge||0))*100)+'%':
        fx?.phase==='blocked'?'Fire · busy':fx?.phase==='unavailable'?'Fire · waiting for tracking':'Fire · on'):mode==='custom'?'Custom effects':'Hand effects off';
    content($('rdHelp'),performance.now()<noteUntil?note:activeSpell||help);
    action('micstop').hidden=!window.RVVoiceDesk?.active();
    care.paint();room?.paint();instruments?.paint();
    if(nudge&&performance.now()-nudgeAt>700){nudgeAt=performance.now();nudge.paint();}
    draw();web.fit();web.poll();
  }
  let drawer=null;
  function showAdvanced(selector,activate){
    web.hide();advanced=true;sync();
    back.focus({preventScroll:true});
    if(!selector)return;
    if(selector.startsWith('deck:')){
      const deck=window.VTDeck;
      if(!deck)return;
      drawer={view:deck.view()};
      if(drawer.view!=='deck')deck.setView('deck');
      tab.classList.add('rd-covered');tab.inert=true;
      deck.openSet(selector.slice(5));
      return;
    }
    const target=document.querySelector(selector);
    if(!target)return;
    for(let p=target;p&&p!==tab;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
    if(activate&&!target.disabled)target.click();
    requestAnimationFrame(()=>{
      if(!advanced)return;
      const dest=({'#rvEditSign':'rvSignSetup','#shHandSetup':'shSetup','#shFaceSetup':'shSetup'})[selector];
      const spot=dest&&!$(dest)?.hidden?$(dest):target;
      spot?.scrollIntoView({block:'center',behavior:'instant'});
      if(spot?.tabIndex>=0)spot.focus({preventScroll:true});
    });
  }
  function endDrawer(){
    if(!drawer)return;
    const before=drawer.view;drawer=null;
    window.VTDeck?.closeSet();
    if(before==='classic')window.VTDeck?.setView(before);
  }
  function sync(){
    if(drawer&&(tab.hidden||!$('dk')?.classList.contains('dk-set'))){endDrawer();advanced=false;}
    if(tab.hidden){advanced=false;if(voices.active())voices.disarm();}
    const available=!tab.hidden&&!inGuide();
    const show=available&&!advanced;
    if(!show){room?.release();web.hide();if($('rdExpressionFit').open)$('rdExpressionFit').close();}
    const change=root.hidden===show;
    if(change)root.hidden=!show;
    document.documentElement.classList.toggle('rd-over',show);   // live-desk.css: what the desk covers is not kept drawn
    tab.inert=show||!!drawer;
    tab.classList.toggle('rd-covered',show||!!drawer);
    // Show 3.1: when the SHOW tab itself was closed (F9, Esc or its Close key) he is on the old Show Board with the
    // desk gone. The same key stays on screen there and reopens the desk.
    const stranded=show31&&tab.hidden&&!inGuide();
    back.hidden=!((advanced&&available)||stranded);
    if(back.dataset.stranded!==String(stranded)){back.dataset.stranded=String(stranded);back.title=stranded?'You are on the old Show Board. Press to return to the Show 3.1 desk.':'Return to the Show 3.1 desk';}
    if(show!==lastVisible)window.RVPortraitMonitor?.request();
    if(show&&!lastVisible){wakeAt=performance.now(); v.sendAvatar();paint();}
    if(show&&change&&tab.contains(document.activeElement))action('perform').focus();
    lastVisible=show;
  }
  back.onclick=()=>{
    if(tab.hidden){ui.open?.();advanced=false;sync();return;}   // stranded on the old board: reopen the SHOW tab, which is the desk
    endDrawer();advanced=false;sync();action('advanced').focus();
  };
  // Show 3.1: F9 and Esc used to close the SHOW tab (show-tab.js key handler) and drop him on the old Show Board.
  // On the desk they now do nothing; in All controls they are Back to desk. Dialogs and the setup guide keep their own keys.
  if(show31)window.addEventListener('keydown',e=>{
    if(e.code!=='F9'&&e.code!=='Escape')return;
    if(tab.hidden||inGuide()||document.querySelector('dialog[open]'))return;
    if(e.code==='Escape'&&(drawer||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||'')))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(advanced&&!e.repeat)back.click();
  },true);
  const disableNotes=()=>{note='';noteUntil=0;};
  function handle(e){
    const b=e.target.closest('button[data-do]');
    if(!b||!root.contains(b)||b.disabled||!visible())return;
    const k=b.dataset.do;
    if(!k||k==='off31'||b.hidden||b.style.display==='none'||b.getAttribute('aria-disabled')==='true')return;
    const source=original(k);
    if(!source&&!['advanced','micstop','express','mirror','swap','resume','face','off','flow','fire','space'].includes(k)){
      // Local pads with missing bindings are never website commands. Recheck live capabilities.
      if(b.closest('[hidden], [inert], [aria-hidden="true"]'))return;
      if(k.startsWith('rvn-')){
        // These legacy buttons carry no queue ID or grade draft. Only the matched player and roll call can run here.
        if(!['rvn-player.toggle','rvn-player.back10','rvn-player.fwd10','rvn-rollcall.start'].includes(k))return;
        if(b.checkVisibility?.({visibilityProperty:true})===false||b.dataset.wired==='false'||
            !window.RVReviewActions?.list?.().some(a=>a.id===k.slice(4)&&a.wired===true))return;
      }else if(!['perform','review','setup','repair','settings','reviewPicture','mount','queueSite','closeSite'].includes(k))return;
    }
    disableNotes();
    if(k==='advanced'){if(room?.allControls)room.allControls();else showAdvanced();}   // every control on one searchable page; its "Classic board" key opens the old board
    else if(k==='micstop')window.RVVoiceDesk?.stop();
    else if(k==='express'){if(e.isTrusted)expression.start();}
    else if(k==='mirror'){
      web.hide();
      if(window.RVHostCheck?.openMirror)window.RVHostCheck.openMirror();
      else poke('shCheck');
      sync();
    }else if(k==='swap'){
      v.setMirror(!v.settings.mirror);
      feedback(v.settings.mirror?'Mirror on. Check both wrists in Camera check.':'Mirror off. Check both wrists in Camera check.');
    }else if(k==='resume'){if(window.RVDeskHold?.noCamera?.(v))action('setup').click();else{wakeAt=performance.now();v.setOn(true);}}
    else if(k==='face'){
      const many=isGroup();if(many)v.setCamMode(true);      // from Group camera to one face: the same camera, and the scan starts again
      if(!isCam()||many){
        // SHOW 3.1 (Dec 19 4 PM owner test): Face Cam no longer switches his hands Off and saves it (that left the Mochis
        // ignoring every pinch / open palm on the Mask: mochi/live.js enabled() needs Flow or Fire). Older builds unchanged.
        if(location.host!=='127.0.0.1:8797')v.chooseHandMode('off');
        if(!ui.setFaceCam(true))feedback('Open All controls to check the Face Cam connection.');
      }
    }else if(['off','flow','fire','space'].includes(k)){
      v.pickHands(k);      // Off is kept for the next start
      if(v.handMode()!==k)feedback('Effect unavailable. Check Troubleshoot.');
    }else if(k==='testburst'||k==='obs'){
      // Delegate the host's real click, retaining the original safety checks.
      if(e.isTrusted&&source&&!source.disabled&&!source.hidden)source.onclick?.(e);
      else if(e.isTrusted)feedback('That changed just now, so nothing was pressed. Look at the key again.');
    }else if(source){
      if(!source.disabled&&!source.hidden)source.click();
      else feedback('That changed just now, so nothing was pressed. Look at the key again.');
    }else {
      web.action(k);
    }
    paint();
  }
  root.addEventListener('click',handle);
  new MutationObserver(sync).observe(tab,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync);
  let takeQueued=false;
  function danceChanged(){
    if(takeQueued||!visible())return;
    takeQueued=true;
    queueMicrotask(()=>{takeQueued=false;if(visible())paint();});
  }
  // 3.1 CAST PAUSED: vtuber.js runs in this same window and says when the classic host is standing in.
  // The same strip carries the short note when the show switch keeps the 3D Melanie out (RVMelanieNote).
  const standIn=()=>{
    const el=$('rdStandIn');if(!el)return;
    const rest=window.RVMelanieNote||'',line=el.querySelector?.('span');
    el.hidden=window.RVCastPause?.paused!==true&&!rest;
    if(line){standIn.text=standIn.text||line.textContent;if(line.textContent!==(rest||standIn.text))line.textContent=rest||standIn.text;}
  };
  window.addEventListener('rv-cast-pause',standIn);window.addEventListener('rv-melanie-note',standIn);standIn();
  window.RVLiveDesk=Object.freeze({offerIdentity:(first,guide)=>care.offerIdentity?.(first,guide),wantsPicture:visible,checkingFace:expression.open,picture:draw,portrait,danceChanged,burst:instruments.burst,burstSound:instruments.burstSound,review(){
    if(tab.hidden||document.hidden||inGuide())return false;
    endDrawer();advanced=false;sync();web.action('review');
    return true;
  }});
  sync();
  setInterval(()=>{sync();if(visible())paint();else if(advanced)web.poll();},290);
  setInterval(()=>{if(voices.active())voices.refresh();},90);
}
  boot();
})();

// Host-only status. A visible capture texture does not establish pixel freshness.
function portraitStatus(srv,condition){
  const p=srv?.privatePicture, on=srv?.privateOutput===true||p?.outputs==='active', known=srv?.privateOutputKnown===true&&p?.outputs!=='unknown';
  const state=on?'live':!known?'unknown':p?.linked?'linked':'off';
  const prefix=on?'OBS ON':known?'OBS checked':'OBS ?';
  const source={phone:'No phone video',camera:'No camera video',picture:'Picture stalled',launch:'Open Show',tracking:'Tracking lost',connection:'Check link'};
  const path={missing:'No show scene',hidden:'Source hidden',elsewhere:'Other scene',layers:'Check layers',custom:'Custom source',
    wrong:'Wrong window',inactive:'No signal',preview:'Preview only',manual:'Manual capture',signal:'Portrait source',checking:'Checking',unknown:'Check source'};
  const danger=p?.capture==='wrong';
  if(condition==='aside'&&!danger)return {state,label:prefix+' · Backup on screen',fault:false,detail:'Press Bring LIVE Link back when it is ready.'};
  const problem=({hidden:'Picture hidden',closed:'Picture closed',minimized:'Picture minimized',hung:'Picture frozen'})[condition];
  if(problem&&!danger)return {state,label:prefix+' · '+problem,fault:true,
    detail:condition==='hung'?'The audience window stopped responding. Open Troubleshoot to restart only that window.':
      'Restore the audience window. Confirm its motion in OBS.'};
  const note=danger?path.wrong:source[p?.issue]||path[p?.capture]||'Check picture';
  const detail=danger?'Check OBS now. A different window may be visible. Never capture the control desk.':
    p?.capture==='layers'?'Check each visible source in the LIVE Link scene. Make sure the controls are hidden.':
    p?.capture==='missing'?'The LIVE Link scene is missing. Open Setup with outputs off to link the picture.':
    p?.capture==='manual'?'Check the source, crop and position in OBS. Make sure the whole portrait moves.':
    p?.issue==='launch'?'Open Show from Setup. Your camera stays private until you start it.':
    p?.issue==='phone'?'Check RV Tracker video and USB. Face tracking alone cannot supply camera video.':
    p?.issue==='camera'?'Look at Your camera in Setup. It says what the camera needs.':
    !known||on?'Check Replay Buffer and all outputs in OBS before linking.':
    'Check the moving portrait in OBS. Source activity alone cannot confirm the picture.';
  return {state,fault:danger||(!on&&!known)||['layers','hidden','inactive','elsewhere','missing','manual'].includes(p?.capture)||['phone','camera','picture'].includes(p?.issue),label:prefix+' · '+note,detail:(on?'An OBS output is running. ':!known?'Output status unknown. ':'No active output on last check. ')+detail};
}
