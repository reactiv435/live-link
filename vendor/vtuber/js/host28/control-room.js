// Private performance mixer. Both arrangements operate the same persistent show session.
// SHOW 3.1 "Test a Mochi": the one rule the desk applies before it asks the stage for a practice Mochi. A test Mochi is
// a local stage prop (no viewer id, no attendance, votes, gifts, XP, Sparks, Hype or site write). It is refused while the
// room is live; with an OBS output running it needs a deliberate second press. The server and the stage check again.
window.RVTestMochiRule=function RVTestMochiRule(s){
  if(!s||s.show31!==true)return {ok:false,why:'Test Mochis are part of Show 3.1.'};
  if(s.roomLive===true)return {ok:false,why:'Your room is LIVE, so no test Mochi: nothing fake goes on a real show.'};
  if(!s.portrait)return {ok:false,why:'Start the portrait first, then press Test a Mochi.'};
  if(!s.ready)return {ok:false,why:'The stage is still loading. Try Test a Mochi again in a second.'};
  if(s.guests>0)return {ok:false,why:'Real linked viewers are on stage, so test Mochis stay off.'};
  if(s.count>=12)return {ok:false,why:'12 test Mochis is the most. Press Clear test Mochis to start over.'};
  if(s.output&&!s.confirmed)return {ok:false,confirm:true,why:'OBS output is ON: a test Mochi would be seen or recorded. Press again within 6 seconds to add one anyway. It wears a TEST tag.'};
  return {ok:true};
};
// SHOW 3.1 (perf2): what the desk says after a Test-a-Mochi press, from the stage's own answer (its ack), never before it.
// r: {before (count at the press), count, visible (sprites drawn on stage), why (stage's testWhy), fresh (an ack arrived
// after the press), waited (ms since the press)}. Out: {done, ok, text}. done:false = keep waiting.
window.RVTestMochiAnswer=function RVTestMochiAnswer(r){
  const n=(r.before|0)+1;
  if(r.fresh&&r.count>r.before){
    if(r.visible>=r.count)return {done:true,ok:true,text:'Test Mochi '+r.count+' is on stage (yellow TEST tag): see the stage monitor and the Picture.'};
    if(r.waited<6000)return {done:false,ok:true,text:'Test Mochi '+n+' added. Drawing it on stage…'};
    return {done:true,ok:true,text:'Test Mochi '+r.count+' added, but the stage has not drawn it yet. Check that a 3D host is on stage.'};
  }
  const why={live:'Your room is LIVE, so no test Mochi: nothing fake goes on a real show.',
    guests:'Real linked viewers are on stage, so test Mochis stay off.',
    stage:'The stage cannot show Mochis right now: put Melanie, the Scientist, Ryo or Melanie Classic on stage (not the Mask or Face Cam), wait for it to load, then press again.',
    full:'12 test Mochis is the most. Press Clear test Mochis to start over.',off:'Test Mochis are not available on this stage.'};
  if(r.fresh&&r.why&&why[r.why]&&r.waited>350)return {done:true,ok:false,text:why[r.why]};
  if(r.waited<4000)return {done:false,ok:false,text:'Adding a test Mochi…'};
  return {done:true,ok:false,text:'The stage did not answer. Make sure the portrait is running, then press Test a Mochi again.'};
};
window.RVControlRoom=function RVControlRoom({root,v,ui,content,select,feedback,advanced,instruments,nativeId,isCam,web,graphic}){
  const get=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)],$=id=>document.getElementById(id);
  const L=window.VTLogic,vo=window.RVMochiBus;
  const left=get('.rd-library'),middle=get('.rd-board');
  const venue=get('.rd-venue'),cast=get('.rd-cast'),dancers=get('.rd-dance'),reactions=get('.rd-accent'),queue=get('.rd-queue'),site=get('.rd-site');
  const make=(tag,c,markup)=>{const el=document.createElement(tag);el.className=c;el.innerHTML=markup;return el;};
  const btn=(group,k,name,title='')=>`<button type="button" data-${group}="${k}"${title?' title="'+title+'"':''}>${name}</button>`;
  const tabs=(key,data,label)=>`<div class="mx-tabs" role="group" aria-label="${label}">${data.map(([k,n])=>btn(key,k,n)).join('')}</div>`;
  const tip=label=>`<p class="mx-tip">${label}</p>`;
  const control=(id,name,ico='')=>btn('target',id,`${ico?graphic(ico):'<i></i>'}<span>${name}</span>`);
  const row=(items,cls='')=>`<div class="mx-wall ${cls}">${items.join('')}</div>`;
  const controls=items=>row(items.map(r=>control(...r)));
  const more=(id,name)=>btn('more',id,`${graphic('gear')}<span>${name}</span>`);
  const galleries=(group,items,prefix)=>items.map(([id,name])=>btn(group,id,`<img draggable="false" src="assets/ui/thumbs/${prefix}-${id}.webp" alt=""><span>${name}</span><i></i>`,name)).join('');
  const named={'aurora':'Aurora','matrix':'Matrix','circuit':'Circuit','storm':'Storm','drive3d':'Night Drive','neon-city':'Neon city','shrine':'Shrine','hall':'Great hall','face-world':'Face world','heaven':'Heaven','hell':'Hell','ocean':'Ocean','hurricane':'Hurricane','twister':'Twister','beach':'Beach','arctic':'Arctic','storm-throne':'Storm throne','abyss-club':'Abyss Club','leviathan-sea':'Leviathan','helix-tunnel':'Helix tunnel','code-hallway':'Code hallway','black':'Black'};
  const view=[['hosts','Hosts'],['masks','Masks'],['worlds','Worlds'],['camera','Face Cam']];
  const banks=[['dance','Dance'],['hands','Hands'],['look','Reactions'],['lights','Lights'],['crowd','Crowd'],['show','Show'],['boss','Boss'],['sounds','Sounds'],['all','All']];
  // DESK BANKS (js/host28/desk-banks.js): every old-board control as a tile that presses the deck's own control, the show
  // cue strip, Favourites, the All controls view with its search box, and the How it works card.
  const bx=window.RVDeskBanks?.mount({root,v,isCam,graphic,content,select,advanced:()=>advanced(),feedback:m=>notify(m),banks,repaint:()=>paint(),sounds:window.VTBoardLogic?.SOUNDS||[]});
  const bxh=id=>bx?bx.html(id):'';
  const castHead=cast.querySelector('h2');
  // STUDIO (js/host28/studio-perform.js): GPT's Perform layout in the Review frame. Simple and Split are the classic twin deck, untouched.
  const layout=make('div','mx-layout',btn('layout','studio','<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M1 2h22v16H1zM7 2v16M17 2v13M7 15h16M7 8.5h10M12 2v13"/></svg><span>Studio</span>','Layout: Studio. Queue at left, four pad groups in the middle, show preview at right')+btn('layout','rack','<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M1 2h22v16H1zM7 2v16M17 2v16M7 10h10"/></svg><span>Simple</span>','Layout: Simple. Pad banks in the middle, portrait at right')+
    btn('layout','twin','<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M1 2h22v16H1zM8 2v16M16 2v16M1 10h7M16 10h7"/></svg><span>Split</span>','Layout: Classic twin-deck (Split). Two decks, portrait in the center'));
  layout.setAttribute('aria-label','Performance layout');
  get('.rd-main .rd-spacer').after(layout);
  const advancedLooks=Object.entries(named).filter(([name])=>L.maskBgKnown(name));
  const styleList=window.VTShowTabLogic.MASKS;
  const films=[['prism','Prism sweep'],['velvet','Velvet fade'],['atom','Atom iris']];
  const cuts=()=>`<div class="mx-cut">${films.map(([key,name])=>btn('fade',key,`<i></i>${name}`)).join('')}</div>`;
  // WORLDS (js/host28/worlds-panel.js): the whole catalogue, the All worlds drawer and Auto worlds. Its keys carry data-world.
  const worldsUI=window.RVWorldsPanel?.({root,v,L,isCam,select,content,notify:m=>notify(m)});
  const lib=make('section','mx-picker rd-tile',
    `<h2>On stage <small id="mxActive"></small><button type="button" class="rd-flat mx-yours" data-make-yours title="Your theme and show sign">Theme &amp; colors</button></h2>${tabs('shelf',view,'Stage library')}
    <div data-tray="hosts"></div>
    <div data-tray="masks" hidden><div class="mx-gallery mx-masks"></div>
      <small class="mx-tip" data-mask-status role="status" hidden></small>
       <div class="mx-extra">${btn('jumpto','look','Mask effects')}${btn('jumpto','boss','Boss controls')}</div></div>
    <div data-tray="worlds" hidden>
      <div class="mx-travel">${cuts()}<div class="mx-extra">${btn('beat','snap','On beat')}</div>
        ${worldsUI?worldsUI.html:'<select id="mxAuto" hidden><option value="0">Manual</option></select>'}
        <div data-context="cam">${tip('Face Cam uses your camera picture. Choose a host or mask to switch worlds.')}</div>
      </div>
    </div>
    <div data-tray="camera" hidden>
      <div id="mxFaceSlot"></div>
      <button type="button" class="rd-flat mx-group" id="mxGroupCam" data-group-cam aria-pressed="false" title="Two or more people in one camera picture, with your full show on top. Nobody is scanned. Press again to go back."><b>Use Group camera</b><small>Two or more people. No face tracking.</small></button>
      <div class="mx-travel">${controls([['rvLens','Cartoon stretch'],['rvReaction','Mood effects'],['rvBoost','Bigger effects'],['rvShelf','Clap for menu'],['rvTears','Tears'],['rvHeat','Steam'],['rvConfused','Confused'],['rvCheek','Stretch cheek'],['shFaceMoves','Wink & nod']])}
      ${controls([['shFcP-default','Normal faces'],['shFcP-chill','Big faces only'],['shFcP-wild','Any small face']])}
      ${more('#shFaceSetup','Tune face triggers')}${tip('Camera effects are available in Face Cam.')}</div>
    </div>`);
  const persons=cast.querySelector('.rd-person'),camBtn=persons.querySelector('[data-do="face"]');
  const hostSwitch=make('div','mx-original',[
    ['ryo','Ryo'],['melanie','Melanie']
  ].map(([id,name])=>btn('legacy',id,`<img src="assets/ui/${id}.jpg" alt=""><span>${name}<small>Classic</small></span>`)).join(''));
  camBtn.remove();lib.querySelector('#mxFaceSlot').append(camBtn);camBtn.querySelector('span').textContent='Use Face Cam';
  castHead.firstChild.textContent='Characters ';persons.after(hostSwitch);
  const castTools=cast.querySelector('.rd-person-row');
  const classicTools=make('div','rd-person-row mx-classic-tools',
    btn('jumpto','look',graphic('smile')+'<span>Reactions</span>','Open the Reactions bank: this character’s face presets')+
    btn('live-face','auto',graphic('camera')+'<span>Use my face</span>','Your character copies your real face'));
  classicTools.hidden=true;castTools.after(classicTools);
  lib.querySelector('[data-tray="hosts"]').append(cast);
  left.insertBefore(lib,queue);
  const pads=make('section','mx-performance rd-tile',(bx?bx.cues:'')+tabs('bank',banks,'Performance controls')+(bx?bx.favRow:'')+
    `<div data-bankbody="all" hidden>${bx?bx.allHead:''}</div>
    <div data-bankbody="dance"></div>
    <div data-bankbody="hands" hidden>
      <h2>Gestures <small id="mxGesture"></small></h2>
      ${row([control('rvPopper','Star blaster'),`<button type="button" data-make-yours title="Your theme and show sign">${graphic('gear')}<span>Theme &amp; colors</span></button>`])}
      ${bxh('hands')}
    </div>
    <div data-bankbody="lights" hidden>${bxh('lights')}${tip('Back lights are the moving lamps, beams and fire behind you. Effect lighting, strobe and hype looks colour the mask and its effects. Stage lights (Melanie and Scientist) is a private-fitting cue only: it does not run on the show build.')}</div>
    <div data-bankbody="look" hidden>
      <div data-context="hero">
        <div id="mxWardrobe"></div>
        <h2 id="mxClassicTitle" hidden>Reactions <small id="mxFaceState"></small></h2>
        <div id="mxExpressions"></div>
        <div data-context="adult">${controls([['rvLayer','Cardigan'],['rvSignature','Signature FX'],['rvExpress','Expression style']])}</div>
      </div>
      <div data-context="mask">
        <h2>Mask effects <small>Press and hold the first two</small></h2>
        ${row([btn('hold','goo','Goo'),btn('hold','fire','Fire head'),control('dkMelt30','Melt'),control('dkGalaxy','Galaxy'),control('dkJourney','Journey'),btn('maskface','face','Return to face')])}
        <h3>Music visualizer</h3>${row(L.MASK_VISUALIZERS.map((id,i)=>btn('viz',id,['Orb','Tunnel','Yin & yang','Ridges','Black hole','Helix'][i]||id)))}
      </div>
      <div data-context="cam"><h2>Camera reactions</h2>${controls([['rvTears','Tears'],['rvHeat','Steam'],['rvConfused','Confused'],['rvCheek','Stretch cheek'],['rvReaction','Mood effects'],['rvLens','Cartoon stretch']])}</div>
      ${bxh('look')}
    </div>
    <div data-bankbody="crowd" hidden>
      ${bxh('crowd')}
      <h2>Mochi voices <small id="mxTalkState"></small><button type="button" id="mxStartVoicesCrowd" data-quiet="mochi" class="rd-flat" aria-pressed="false">Start Mochi voices</button></h2>
      ${row([instruments.voicePad('pick1','Pick up',1.14,'#71dafa'),instruments.voicePad('squeeze','Squeeze',.58,'#f195d1'),instruments.voicePad('chat1','Chatter',1.97,'#c796ff'),instruments.voicePad('cheer','Song cheer',5.5,'#62edcb'),instruments.voicePad('gold','Buzzer cheer',7.08,'#ffd06d')],'mx-voices')}
      <div class="mx-pace"><button type="button" data-toggle-talk>Talk on</button><label for="mxRate">Between songs</label><select id="mxRate"><option value="often">Often · 8–15 s</option><option value="busy">Busy · 4–8 s</option><option value="rare">Occasional · 25–45 s</option></select></div>
      <h3>Test Mochis <small id="mxTestState">None on stage</small></h3>
      ${row([btn('testmochi','add','<i class="rd-mochi"></i><span>Test a Mochi</span>','Put a practice Mochi on stage. It wears a TEST tag, counts for nothing and is refused while your room is live.'),btn('testmochi','clear','<span>Clear test Mochis</span>','Take every test Mochi off the stage')],'mx-testmochi')}
      ${tip('These play out loud on this PC, like the sound pads. If your stream hears this PC, it hears them. Mute stops all Mochi voices. Pressing a pad sends no gifts, XP or grades.')}
    </div>
    <div data-bankbody="show" hidden>
      <h2>Review cues <small>Uses the current website track</small></h2>
      ${row([['rvGo-call','Greet artist'],['rvGo-listen','Listen'],['rvGo-vibe','Vibe'],['rvGo-reveal','Reveal grade']].map(r=>control(...r)).concat(bx?[]:[control('shMo-opener','Opening'),control('shMo-outro','Outro')]),bx?'bk-grid bk-four':'')}
      ${bxh('show')}
      <h3 class="mx-samples-head">Sample cards · private</h3>${row([['arrive','Submission'],['intro','Greeting'],['award','Grade'],['pass','Pass'],['gold','Buzzer']].map(([id,name])=>btn('samplecard',id,name)),'mx-samples')}
    </div>
    <div data-bankbody="boss" hidden>
      <h2>Boss fight <small id="mxBossInfo"></small></h2>
      <div class="mx-bossneed" id="mxBossNeed" hidden><p class="mx-tip"></p>${btn('jumpto','masks','Open masks')}</div>
      ${row([control('rvFight','Start fight'),control('rvMusic','Boss music'),control('dkFightSong','Fight to song')],bx?'bk-grid bk-three':'')}
      ${row([btn('attack','mouth','<i></i><span>Missiles</span>'),btn('hold','hyper','<i></i><span>Hold beam</span>'),btn('attack','swat','<i></i><span>Swat</span>'),btn('attack','blast','<i></i><span>Blast</span>'),btn('attack','laser','<i></i><span>Laser</span>'),control('rvGo-boss','Boss cue')],bx?'bk-grid bk-six':'')}
      ${bxh('boss')}
    </div>
    <div data-bankbody="sounds" hidden>${bx?bx.allSounds:''}</div>`);
  pads.querySelector('[data-bankbody=dance]').append(dancers);
  pads.querySelector('[data-bankbody=sounds]').append(instruments.bus);
  pads.querySelector('#mxWardrobe').append(reactions);
  const consoleEl=make('section','rd-tile mx-console',`<h2>Mix <small>Picture & sound</small><button class="rd-flat" type="button" data-toggle-talk title="Chatter between songs">Talk on</button><button class="rd-flat" type="button" data-jumpto="sounds">${graphic('music')} Sound bank</button></h2>`);
  consoleEl.append(instruments.cc);
  const buttons=make('section','rd-tile mx-fast',instruments.fastRow());
  middle.append(pads,consoleEl,buttons);
  bx?.wire(pads);
  const actions=make('section','mx-review-strip',`<div class="mx-live-cues">${control('rvGo-call','Greet artist')}${control('rvGo-reveal','Reveal grade')}</div><div id="mxShortcut"></div><div class="mx-live-cues"><button type="button" data-toggle-talk>Talk on</button><div class="mx-voice-landing"></div>${btn('cut','x',graphic('square')+' Stop pads')}${btn('jumpto','sounds','All sounds')}</div>`);
  site.append(actions);
  const optIn=instruments.cc.querySelector('#mxStartVoices');
  const owner=optIn.parentElement;
  const cm=make('div','mx-lamps',['Face','Hands','Legs'].map(k=>`<span data-lamp="${k}"><i></i>${k} <b></b></span>`).join(''));
  get('.rd-monitor h2').after(cm);
  const mute=make('button','mx-mute',graphic('stop')+'<span>Mute Mochi</span>');
  mute.type='button';mute.hidden=true;mute.dataset.hush='';get('.rd-main .rd-spacer').after(mute);
  const popup=make('aside','mx-toast','');popup.setAttribute('role','status');popup.hidden=true;root.append(popup);

  let activeTray='hosts',activeBank='dance',activePage='perform',activeLayout='rack',faceKey='',hold=null,litUntil=0;
  const route=k=>root.querySelector('nav [data-do="'+k+'"]').click();
  const limited=(name,allowed,def)=>allowed.some(([k])=>k===name)?name:def;
  const remember=()=>{try{localStorage.setItem('rv-private-desk-layout-v2',choice);if(choice!=='studio')localStorage.setItem('rv-private-desk-layout',choice);}catch{}};
  function chooseLayout(name){
    // Studio is offered only while its module says it is whole; if it is missing or threw, the classic twin deck is used.
    activeLayout=name==='studio'?(window.RVStudioPerform?.ready?.()?'studio':'twin'):name==='twin'?'twin':'rack';root.dataset.layout=activeLayout;
    root.dispatchEvent(new CustomEvent('rdlayout',{detail:activeLayout}));   // studio-perform.js moves its pad groups in or back out
    if(activeLayout==='studio'){/* the venue tile is the Studio WORLDS group */}
    else if(activeLayout==='twin')left.insertBefore(venue,queue);
    else middle.prepend(venue);
    for(const b of all('[data-layout]'))select(b,b.dataset.layout===activeLayout);
  }
  function shelf(key){
    activeTray=limited(key,view,'hosts');
    all('[data-tray]').forEach(a=>a.hidden=a.dataset.tray!==activeTray);
    all('[data-shelf]').forEach(b=>select(b,b.dataset.shelf===activeTray));
    if(activeTray==='worlds')get('#mxAuto').value=document.querySelector('#rvSceneDesk select')?.value||'0';
  }
  function bank(key){
    release();
    activeBank=limited(key,banks,'dance');
    // All controls: every bank on one page, with the search box on top (desk-banks.js greys what the current look cannot do)
    const every=activeBank==='all'&&!!bx;
    bx?.all(every);
    all('[data-bankbody]').forEach(a=>a.hidden=!every&&a.dataset.bankbody!==activeBank);
    all('[data-bank]').forEach(b=>select(b,b.dataset.bank===activeBank));
  }
  function show(page){
    release();activePage=page;
    layout.hidden=page!=='perform';
    if(page==='review'){
      get('.mx-voice-landing').append(optIn);
      get('#mxShortcut').append(buttons);buttons.hidden=false;
    }else{
      owner.append(optIn);
      middle.append(buttons);buttons.hidden=activeBank==='sounds';
    }
    paint();
  }
  const pickSource=q=>q.startsWith('#')?document.querySelector(q):$(q);
  const sourceOf=b=>{
    const d=b.dataset;
    if(d.fade)return document.querySelector(`#rvSceneDesk [data-switch="${d.fade}"]`);
    if(d.beat)return document.querySelector(`#rvSceneDesk [data-${d.beat}]`);
    if(d.samplecard)return document.querySelector(`#rvCards [data-preview="${d.samplecard}"]`);
    if(d.target)return pickSource(d.target);
  };
  const linked=all('[data-target],[data-samplecard],[data-fade],[data-beat]');
  const contexts=all('[data-context]');
  // The account and the matching files can become available after mount.
  // Use the desk's own repaint and delegated clicks in both layouts.
  const maskGrid=lib.querySelector('.mx-masks'),maskStatus=lib.querySelector('[data-mask-status]');
  let maskKey=null,looks=[];
  function refreshMasks(){
    const offered=L.maskStylesOffered(),key=offered.join('|');
    if(key===maskKey)return;
    const items=styleList.filter(o=>offered.includes(o.id));
    const focused=maskGrid.contains(document.activeElement)&&document.activeElement.dataset.mask;
    maskGrid.innerHTML=galleries('mask',items.map(x=>[x.id,x.label]),'style');
    looks=all('[data-mask],[data-legacy],[data-place],[data-viz],[data-maskface]');
    maskKey=key;
    maskStatus.hidden=items.length===styleList.length;
    content(maskStatus,maskStatus.hidden?'':items.length+' of '+styleList.length+' masks ready. The others need account access and matching files on this PC.');
    if(focused)(looks.find(b=>b.dataset.mask===focused)||lib.querySelector('[data-shelf="masks"]'))?.focus({preventScroll:true});
  }
  const labels={rvLayer:'rvLayerName',rvTears:'rvTears'};
  // Tooltip while one of these keys is unavailable and its source gives no reason of its own (conditions: rv27-board.js paint).
  const why={'rvGo-call':'Needs the portrait started and a current track from the website review board.','rvGo-reveal':'Needs the portrait started and a current track from the website review board.'};
  function buttonLabel(b,str){if(str)content(b.querySelector('span'),str);}
  function brief(el){return [...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim())?.textContent.trim();}
  function bossPadReason(v,now){
    if(!v.live.on)return 'Start the portrait first.';
    if(v.KILL?.v8)return 'Boss controls unavailable in this build.';
    if(!v.settings.v8?.on)return 'Start a fight to enable attacks.';
    const st=v.st,s=v.settings,a=s.mask?st?.maskAck:st?.heroAck;
    const age=now-(s.mask?st?.maskAckAt:st?.heroAckAt);
    if(!(age>=0&&age<3500)||!a||!a.on&&!s.mask||
       (s.mask?(!a.drawn||a.ok===false||!!a.cam?.on!==!!s.camMode):
        (a.character!==s.character||!a.ready||(a.hostModel&&a.hostModel!=='ready'))))
      return 'Waiting for the current portrait.';
    if(a.v8?.error)return 'Check the boss picture.';
    return '';
  }
  function paint(){
    refreshMasks();
    const s=v.settings,mask=s.mask&&!isCam(),hero=!s.mask,on=v.live.on,adult=!!nativeId();
    const state={hero,mask,nomask:!mask,cam:isCam(),adult};
    const armed=vo.active();
    paintTest();paintGroup();
    mute.hidden=!armed;
    const dock=get('.mx-voice-landing');
    dock.hidden=armed||activePage!=='review';
    if(activePage==='review'&&!armed)content(optIn,'Start Mochi voices');
    if(activePage==='perform'||activePage==='review'){
      const busy=vo.status(),inReview=activePage==='review';
      if(!inReview)buttons.hidden=activeBank==='sounds';
      const selected=isCam()?s.groupCam?'Group camera':'Face Cam':mask?styleList.find(a=>a.id===s.maskStyle)?.label:({cat07:'Melanie',hatter15:'Scientist'})[s.character]||L.CHARACTERS[s.character]?.label;
      content($('mxActive'),selected||'Choose a host');
      content($('mxGesture'),({flow:'Flow',fire:'Fire',space:'Space',custom:'Custom',off:'Off'})[v.handMode()]||'Off');
      content($('mxTalkState'),!armed?'Off':busy.cue?({cheer:'Cheering',gold:'Buzzer cheer',squeeze:'Squeak',pick1:'Picked up',pick2:'Picked up'})[busy.cue]||'Chattering':!vo.level()?'Volume at zero':busy.playing?'Quiet during music':!busy.guests?'Waiting for guests':busy.waiting?'Waiting for song gap':!vo.talking()?'Cheer & pickup only':'Chatter on');
      const ownBoss=show31&&!mask;
      const bossWhy=ownBoss?bossPadReason(v,performance.now()):(document.querySelector('#dkAtk [data-atk]')?.disabled&&$('dkAtkWhy')?.textContent.trim())||(!$('dkAtk')&&!mask?'The boss fight needs a mask on this build.':'');
      content($('mxBossInfo'),bossWhy?'Not ready':$('rvFightState')?.textContent||'');
      {const need=$('mxBossNeed');need.hidden=!bossWhy;if(bossWhy)content(need.querySelector('p'),bossWhy);need.querySelector('button').hidden=ownBoss||mask;}
      // Crowd header twin of the Start / Mute key under the MOCHI fader: the same handler (data-quiet="mochi"), the same state.
      const twin=$('mxStartVoicesCrowd'),canArm=!!window.RVStageAudio?.armMochi;
      content(twin,armed?'Mute Mochi voices':'Start Mochi voices');select(twin,armed);
      twin.disabled=!canArm;
      twin.title=!canArm?'Mochi voices need the LIVE Link desktop app.':armed?'Mute all Mochi voices':'Turn on Mochi cheers, pickup squeals and chatter';
      get('.mx-voices').dataset.armed=String(armed);
      for(const button of all('[data-toggle-talk]')){
        button.hidden=!armed||(activeBank==='crowd'&&!!button.closest('.mx-console'));select(button,vo.talking());
        content(button,vo.talking()?'Talk on':'Talk off');
        button.title=vo.talking()?'Stop chatter now. Cheers and squeaks stay on.':'Allow chatter between songs';
      }
      if(document.activeElement!==$('mxRate'))$('mxRate').value=vo.pace();
      $('mxRate').disabled=!vo.talking();
      if($('mxRate').disabled)$('mxRate').dataset.why=armed?'Turn Talk on first.':'Start Mochi voices first.';else delete $('mxRate').dataset.why;
      if(faceKey!==s.character){
        faceKey=s.character;
        const names=L.CHARACTERS[s.character]?.faceLabels||{};
        const photos=['hatter15','cat07','ryo','melanie'].includes(s.character);
        const moodPad=([id,label])=>btn('mood',id,photos?
          `<img src="assets/ui/thumbs/mood-${s.character}-${id}.webp" alt="" draggable="false"><span>${label}</span>`:label);
        $('mxExpressions').innerHTML=row([...Object.entries(names).map(moodPad),btn('mood','auto',graphic('camera')+'<span>'+'Use my face'+'</span>','Your character copies your real face')],'mx-moods');
      }
      const face=v.live.faceFor===s.character&&(!v.live.faceHoldMs||performance.now()-v.live.faceAt<v.live.faceHoldMs)?v.live.face:'';
      const classic=hero&&!adult;
      castTools.hidden=!adult;
      classicTools.hidden=!classic;
      $('mxClassicTitle').hidden=!classic;
      if(classic){
        const reset=classicTools.querySelector('[data-live-face]');
        content(reset.querySelector('span'),'Use my face');
        select(reset,!face);
        content($('mxFaceState'),face?(L.CHARACTERS[s.character]?.faceLabels?.[face]||'Preset')+' · manual':selected+' · Auto');
      }
      for(const b of all('[data-mood]'))select(b,(face||'auto')===b.dataset.mood);
      for(const b of contexts)b.hidden=!state[b.dataset.context];
      $('mxWardrobe').hidden=!adult;
      for(const b of linked){
        const t=sourceOf(b);
        // Another look owns this key right now (desk-banks.js greyed it and says so): switching it on and off again on every pass redrew the page.
        const shut='ctxoff' in b.dataset;
        if(!shut)b.disabled=!t||t.disabled||t.hidden;
        b.hidden=!!(b.dataset.target==='rvLayer'&&(!t||t.hidden||s.character==='cat07'))||
          // 19 Dec sweep 2 (E5): Star blaster and the five sample cards press a key that Show 3.1 never makes (offline
          // fitting only). A key with nothing behind it is hidden, not left as a dead button; it comes back with its source.
          !!((b.dataset.target==='rvPopper'||b.dataset.samplecard)&&(!t||t.hidden));
        if(b.dataset.target==='rvPopper'||b.dataset.samplecard){const d=b.hidden?'none':'';if(b.style.display!==d)b.style.display=d}
        if(!t)continue;
        const attr=t.getAttribute('aria-pressed');
        const on=attr==='true'||t.classList.contains('on')||t.classList.contains('sel');
        if(attr!==null||b.dataset.target||b.dataset.beat||b.dataset.fade)select(b,on);
        const id=b.dataset.target;
        if(labels[id])buttonLabel(b,$(labels[id])?.textContent);
        if(['rvFight','rvMusic'].includes(id))buttonLabel(b,brief(t));
        if(shut)continue;
        if(t.title)b.title=t.title;
        else if(why[id])b.title=b.disabled?why[id]:'';
      }
      {const head=get('.mx-samples-head');if(head){const none=all('[data-samplecard]').every(b=>b.hidden);if(head.hidden!==none){head.hidden=none;head.style.display=none?'none':''}}}
      for(const b of looks){
        const d=b.dataset;
        const sel=d.mask?mask&&s.maskStyle===d.mask&&v.live.mode!=='visualizer':
          d.legacy?hero&&s.character===d.legacy:
          d.place?!isCam()&&d.place===(mask?s.maskBg:s.bg):
          d.viz?mask&&v.live.mode==='visualizer'&&s.maskViz===d.viz:
          mask&&v.live.mode==='face';
        select(b,sel);
        if(d.place)b.disabled=isCam()||!(mask?L.maskBgKnown(d.place):L.BACKGROUNDS.includes(d.place));
      }
      // Without a mask the five boss moves answer to bossPadReason alone. Marked, so no other pass writes its own answer in between.
      const ownPad=b=>ownBoss&&(['mouth','swat','blast','laser'].includes(b.dataset.attack)||b.dataset.hold==='hyper');
      for(const b of all('[data-attack],[data-hold]')){
        const own=ownPad(b);
        if(own!==('ownboss' in b.dataset)){if(own)b.dataset.ownboss='1';else{delete b.dataset.ownboss;b.dataset.hadwhy='1';}}
        if(!own)b.disabled=!mask||!on||!s.v8?.on||v.KILL.v8;
      }
      for(const b of all('[data-sample]')){
        const quiet=!on?'Start the portrait first':!armed?'Start Mochi voices first':!vo.level()?'Mochi volume is at zero':busy.playing?'Quiet during music':'';
        b.disabled=!!quiet;if(quiet)b.dataset.why=quiet;else delete b.dataset.why;
        select(b,busy.cue===b.dataset.sample||(b.dataset.sample==='pick1'&&busy.cue==='pick2')||(b.dataset.sample==='chat1'&&/^chat\d+$/.test(busy.cue)));
      }
      if(document.activeElement!==$('mxAuto'))$('mxAuto').value=document.querySelector('#rvSceneDesk select')?.value||'0';
      worldsUI?.paint();
      bx?.paint(state);
      // The old deck still mirrors its Mask-only gate into these keys.
      // Override only the five attacks the host and camera engines accept.
      if(ownBoss){
        for(const b of all('[data-attack],[data-hold]')){
          if(!ownPad(b))continue;
          b.disabled=!!bossWhy;b.title=bossWhy;
          if(bossWhy)b.dataset.why=bossWhy;else delete b.dataset.why;
          if(b.disabled&&hold?.b===b)release();
        }
      }
    }
    for(const el of cm.children){
      const from=$('rd'+el.dataset.lamp);
      el.dataset.ok=from.parentElement.dataset.signal;
      const value=from.textContent;
      // Short labels fit the three fixed monitor columns. The original
      // explanation remains available to screen readers and on hover.
      let shown=value;
      if(el.dataset.lamp==='Legs') {
        if(value==='3D hosts only')shown='3D only';
        else if(value.startsWith('Off ·'))shown='Off';
        else if(value.startsWith('Seated ·'))shown='Seated';
        else if(value.startsWith('Ready ·'))shown='Standby';
        else if(el.dataset.ok==='find' && value.length>8)shown='Adjust';
      }
      if(el.title!==(from.parentElement.title||value))el.title=from.parentElement.title||value;
      const read=el.dataset.lamp+' · '+value;
      if(el.getAttribute('aria-label')!==read)el.setAttribute('aria-label',read);
      content(el.querySelector('b'),shown);
    }
    if(performance.now()>litUntil)popup.hidden=true;
  }
  function release(){
    if(!hold)return;
    const {name,b}=hold;hold=null;
    b.removeAttribute('data-held');
    if(name==='hyper'){
      if(v.v8.held.hyper){v.v8.held.hyper=false;v.v8Cmd({action:'up',name});}
    }else v.v8Up(name);
  }
  function start(e){
    const b=e.target.closest('button[data-hold]');
    if(!b||b.disabled||hold||e.repeat||e.type==='keydown'&&!['Enter',' '].includes(e.key)||e.button>0)return;
    e.preventDefault();
    if(e.type==='pointerdown'){b.focus({preventScroll:true});b.setPointerCapture(e.pointerId);}
    const name=b.dataset.hold;
    if(v.v8.held[name])return;
    b.dataset.held='yes';hold={b,name};
    if(name==='hyper'){v.v8.held[name]=true;v.v8Cmd({action:'down',name});}
    else v.v8Down(name);
  }
  root.addEventListener('pointerdown',start);
  root.addEventListener('keydown',start);
  for(const evt of ['pointercancel','lostpointercapture','pointerup'])root.addEventListener(evt,e=>{if(hold?.b===e.target.closest('[data-hold]'))release();});
  window.addEventListener('keyup',e=>{if(['Enter',' '].includes(e.key))release();});
  window.addEventListener('blur',release);document.addEventListener('visibilitychange',release);
  function applyMask(id){
    if(!L.maskStylesOffered().includes(id)){
      notify('Mask unavailable. Check account access and the mask files on this PC.');
      return;
    }
    if(isCam())ui.setFaceCam(false);
    v.settings.maskStyle=id;
    if(!v.settings.mask||v.live.mode!=='face')v.setCharacter('mask');else v.setMaskStyle(id);
    if(activeBank==='dance')bank('look');
  }
  $('mxRate').value=vo.pace();$('mxRate').onchange=e=>vo.rate(e.target.value);
  $('mxAuto').onchange=e=>{
    const input=document.querySelector('#rvSceneDesk select');
    if(input){input.value=e.target.value;input.dispatchEvent(new Event('change',{bubbles:true}));}
  };
  // ---- SHOW 3.1 TEST MOCHIS: one click adds a practice Mochi (cap 12); the rule is window.RVTestMochiRule above ----
  var show31=location.host==='127.0.0.1:8797';
  var testConfirm=0;
  function testState(){
    const st=v.st||{},mask=!!v.settings.mask,a=mask?st.maskAck:st.heroAck,at=mask?st.maskAckAt:st.heroAckAt;
    const m=a&&Number.isFinite(at)&&performance.now()-at<3000?a.mochi:null,srv=st.srv;
    const linked=$('rvObsGo')?.dataset.linked==='yes';
    return {show31,portrait:!!v.live.on,ready:!!m&&Number.isInteger(m.test),count:m?.test||0,guests:m?.n||0,
      ackAt:m?at:-Infinity,visible:m?.visibleCount|0,why:typeof m?.testWhy==='string'?m.testWhy:'',
      roomLive:srv?.roomLive===true||m?.testLive===true,
      output:srv?.privateOutput===true||(linked&&srv?.privateOutputKnown!==true)};
  }
  function testMochi(op){
    if(op==='clear'){testConfirm=0;v.v8Cmd({action:'test-mochi',op:'clear',at:Date.now()});feedback('Test Mochis cleared.');return;}
    const s=testState(),verdict=window.RVTestMochiRule({...s,confirmed:performance.now()<testConfirm});
    if(!verdict.ok){testConfirm=verdict.confirm?performance.now()+6000:0;feedback(verdict.why);return;}
    testConfirm=0;
    if(testWait){feedback('Still adding the last test Mochi. One moment.');return;}      // one press at a time: the stage answers the first before the next is sent
    v.v8Cmd({action:'test-mochi',op:'add',at:Date.now()});
    // perf2: the voice and "on stage" only once the stage says so (its ack), else its own reason.
    const job=testWait={at:performance.now(),before:s.count};
    feedback('Adding a test Mochi…');
    const look=()=>{
      if(testWait!==job)return;
      const now=performance.now(),k=testState();
      const r=window.RVTestMochiAnswer({before:job.before,count:k.count,visible:k.visible,why:k.why,fresh:k.ackAt>job.at,waited:now-job.at});
      if(!r.done){if(r.ok&&!job.told){job.told=true;feedback(r.text);}setTimeout(look,200);return;}
      testWait=null;
      if(r.ok&&vo.active())vo.sample('pick1');
      feedback(r.ok?r.text+' '+(vo.active()?'Voice pads ready.':'Press Start Mochi voices to hear it.'):r.text);
      paintTest();
    };
    setTimeout(look,200);
  }
  var testWait=null;
  function testCue(kind){
    if(!show31||!testState().count)return;
    v.v8Cmd({action:'test-mochi',op:'cue',kind:kind==='chat1'?'chat':kind,at:Date.now()});
  }
  function paintGroup(){const k=lib.querySelector('[data-group-cam]'),on=String(!!(isCam()&&v.settings.groupCam));if(k&&k.getAttribute('aria-pressed')!==on)k.setAttribute('aria-pressed',on);}
  function paintTest(){
    const s=testState();
    content($('mxTestState'),s.roomLive?'Off while your room is live':s.count?s.count+' on stage \u00b7 TEST':'None on stage');
    for(const b of all('[data-testmochi]')){
      b.hidden=!show31;b.style.display=show31?'':'none';
      if(b.dataset.testmochi==='clear'){b.disabled=!s.count;if(b.disabled)b.dataset.why='No test Mochi on stage';else delete b.dataset.why;}
      else{b.dataset.live=String(s.roomLive);b.setAttribute('aria-disabled',String(s.roomLive));content(b.querySelector('span'),s.count?'Test a Mochi \u00b7 '+s.count+' TEST':'Test a Mochi');}
    }
  }
  // The Show Director (js/host28/show-director.js, when it is loaded) may cue the test Mochis like any crowd.
  window.RVTestMochi=Object.freeze({state:testState,add:()=>testMochi('add'),clear:()=>testMochi('clear'),cue:testCue});
  try{
    const onDirector=e=>{const k=e?.detail?.crowd||e?.detail?.cue||e?.crowd||e?.cue;if(['cheer','gold','squeeze','pick1','chat'].includes(k))testCue(k);};
    window.addEventListener('rv-show-director',onDirector);
    window.RVShowDirector?.subscribe?.(onDirector);
  }catch{/* no director in this build */}
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    const d=b.dataset;
    if(d.layout){choice=d.layout;chooseLayout(choice);remember();}
    else if(d.shelf)shelf(d.shelf);
    else if(d.bank)bank(d.bank);
    else if(d.jumpto){
      if(activePage!=='perform')route('perform');
      if(d.jumpto==='masks')shelf('masks');else bank(d.jumpto);
    }else if(d.target||d.fade||d.beat||d.samplecard)sourceOf(b)?.click();
    else if(d.mask)applyMask(d.mask);
    else if(d.legacy){if(isCam())ui.setFaceCam(false);v.setCharacter(d.legacy);if(activeBank==='dance')bank('look');}
    else if(d.place){
      window.RVSceneDesk?.touched();
      if(v.settings.mask)v.setMaskBg(d.place);else v.setBg(d.place);
    }else if(d.viz){v.setMaskViz(d.viz);v.setMode('visualizer');}
    else if('groupCam' in d)v.setGroupCam?.(!(isCam()&&v.settings.groupCam));
    else if(d.maskface)v.setMode('face');
    else if(d.attack)v.v8Cmd({action:'tap',name:d.attack});
    else if(d.more)advanced(d.more,['#shFaceSetup','#shHandSetup'].includes(d.more));
    else if(d.sample){vo.sample(d.sample);testCue(d.sample);}
    else if(d.testmochi)testMochi(d.testmochi);
    else if(d.mood||d.liveFace)window.VTDeck?.setHeroFace(d.mood||d.liveFace);
    else if('toggleTalk' in d){vo.talk(!vo.talking());}
    else if('hush' in d){if(vo.active())vo.mute();}
    else if(d.do==='face'&&activeBank==='dance')bank('look');
    else return;
    paint();
  });
  const bg=get('.rd-main');
  root.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button:enabled');
    if(!b||bg.contains(b))return;
    b.classList.remove('mx-hit');b.getBoundingClientRect();b.classList.add('mx-hit');
    clearTimeout(b._mx);b._mx=setTimeout(()=>b.classList.remove('mx-hit'),380);
  },true);
  // Studio is the default (proven in the real preview 18 Dec: 1366/1536/1920, inventory diff empty, fallback on throw).
  // A pick made on the LAYOUT switch is kept (v2 key; an old pre-Studio 'twin' does not hide the new desk). If Studio is
  // missing or threw, chooseLayout() uses the twin deck. #perform=twin (or ?perform=twin) forces the twin deck.
  // To hold Studio back behind LAYOUT again: set DEFAULT_LAYOUT='twin' here AND in studio-perform.js.
  const DEFAULT_LAYOUT='studio';
  let choice=DEFAULT_LAYOUT;try{choice=localStorage.getItem('rv-private-desk-layout-v2')||DEFAULT_LAYOUT;}catch{}
  if(/[?&#]perform=twin\b/.test(location.href))choice='twin';
  window.addEventListener('rv-studio-perform',()=>{arrange();paint();});   // ready, or failed: re-pick the layout
  const compact=window.matchMedia('(max-width:760px)');   // was 995: from 761 up the full desk now scrolls instead (stage-ui.css)
  const arrange=()=>chooseLayout(compact.matches?'rack':choice);
  compact.addEventListener('change',arrange);
  arrange();
  shelf(v.settings.mask?isCam()?'camera':'masks':'hosts');
  bank(nativeId()?'dance':'look');
  function notify(message){content(popup,message);popup.hidden=false;litUntil=performance.now()+3300;}
  // "All controls" in the header: the whole desk on one searchable page. The old Show Board is its "Classic board" key.
  function allControls(){
    if(!bx){advanced();return;}
    if(activePage!=='perform')route('perform');
    bank('all');paint();bx.focusSearch();
  }
  return {show,paint,release,notify,allControls,bank,shelf};
};

