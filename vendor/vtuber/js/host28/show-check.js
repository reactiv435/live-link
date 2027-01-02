// "CHECK MY SHOW" (Dec 24 playtest: "a simple check in, like an error readout if something's not set up successful").
// One key on the desk, the same for every host. A short list: green is right, red says in plain words what is wrong and has one
// key that leads to it. It only reads what the desk already knows. It never asks the website, never starts a camera,
// a recording or a connection, and changes no setting.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  if(root.top!==root||root.location?.origin!=='http://127.0.0.1:8797')return;
  // The desk builds itself a moment after the page (live-desk.js boot), so look again until it is there.
  const begin=()=>{const d=root.document.getElementById('rdLive');if(d?.querySelector('.rd-main [data-do=mirror]'))api.start(root);else root.setTimeout(begin,250);};
  begin();
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  const good=text=>({tone:'good',text}),bad=(text,key,go)=>({tone:'bad',text,key,go}),skip=text=>({tone:'skip',text}),wait=text=>({tone:'wait',text});
  const PRACTICE='Off in practice.';
  const OPEN=['Open LIVE Link','app'];

  function camera(s){
    if(s.fresh)return good(s.phoneLive?'Your phone is sending.':'Your camera is sending.');
    if(s.phone?.on&&!s.phone.connected)return bad('The phone does not answer. Check the USB cable and open RV Tracker on the phone.','Go to camera','camera');
    if(s.phone?.connected)return bad('The phone is connected, but no picture arrives. Keep RV Tracker open and the screen on.','Go to camera','camera');
    return bad('No camera or phone is sending.','Go to camera','camera');
  }
  function tracking(s){
    if(s.group&&s.fresh)return skip('Group camera scans nobody.');
    if(!s.fresh)return bad('Waits for the camera.','Go to camera','camera');
    if(!s.portrait)return bad('Your picture is not started, so your face cannot move it.','Go to Performance','start');
    // Just my camera shows the real picture: two people, or nobody tracked, is fine there.
    if(s.faceCam)return s.face?good('Face found. Just my camera needs no face scan.'):skip('No face found. Just my camera works without one.');
    if(!s.face)return bad('Your face is not found. Look into the camera, with light on your face.','Camera check','mirror');
    // Without a scan the picture starts with an average face: other eyes, other shape. During a LIVE it is only a word for next time.
    if(s.scan===false)return ['writing','empty','waiting','stalled'].includes(s.rec?.state)?good('Face found, without a face scan. Do the scan before your next show.'):
      bad('No face scan for this camera yet, so your eyes and face may not match you.','Go to Calibrate','scan');
    return good(s.hands>1?'Face and both hands found.':s.hands===1?'Face and one hand found.':'Face found. Hold up your hands to test them.');
  }
  const LIVE=['writing','empty','waiting','stalled'];
  // Two hosts on one computer: the scan has to belong to the person in the chair (js/host28/host-people.js).
  function who(s){
    if(s.group)return skip('Group camera scans nobody. Everybody in the picture is on the show.');
    const p=s.who,change=text=>({...good(text),key:'Change person',go:'people'});
    if(p.kind==='shared'&&!s.faceCam&&!LIVE.includes(s.rec?.state))return bad('This face scan may be somebody else’s. Scan '+p.name+' again.','Show me','people');
    return change(p.old?p.name+' is hosting, with the scan from before the update. Two hosts here? Then scan once more.':p.kind==='own'?p.name+' is hosting, with their own face scan.':p.name+' is hosting.');
  }
  function songs(s){
    const open=['Open Review','review'],n=s.songs;
    if(s.practice)return skip(PRACTICE);
    if(!s.feed?.on)return skip('Waits for the website song list.');
    if(n===null)return {...skip('Not counted yet. Open Review once.'),key:open[0],go:open[1]};
    return n>0?good(n+(n===1?' song waits':' songs wait')+' in the queue.'):{...skip('No songs yet. They show up in Review when viewers send them.'),key:open[0],go:open[1]};
  }
  function disk(s){
    const gb=s.pc?.freeGb;
    if(s.pcBusy)return wait('Measuring…');
    if(['spaceLow','spaceFolder','spaceUnknown'].includes(s.rec?.state)||!Number.isFinite(gb))return skip('See Recording and clips.');
    return gb<10?bad('Only '+gb+' GB is free for recordings. A long show can fill that. Delete old recordings.',...OPEN):good(gb+' GB free for recordings.');
  }
  function microphone(s){
    if(s.voice==='on')return good('On. It moves your mouth.');
    if(!s.host3d)return skip('Lip sync by microphone is only for Melanie and the Scientist.');
    if(s.voice==='opening')return wait('Starting…');
    if(s.voice==='off'||!s.voice)return good('Off. The camera moves your mouth.');
    return bad('The microphone sends no sound. Check its plug and its mute switch.','Go to microphone','mic');
  }
  const sound=s=>s.sound?good('Show sounds are on.'):bad('Show sounds are off. Viewers hear no effects.','Go to Sound on','sound');
  function obs(s){
    if(s.obs!=='ok')return bad(s.why||'OBS is closed or does not answer. Open OBS.','Show me','obs');
    if(s.aside)return bad('Viewers see your backup, not the show.','Show me','rescue');
    if(s.air?.fault||!['live','linked'].includes(s.air?.state))return bad(s.air?.text||'The show is not linked to OBS yet.','Show me','obs');
    return good(s.air.state==='live'?'OBS shows your picture and is running.':'OBS shows your picture.');
  }
  const REC={blocked:'Recording is switched off in this copy.',off:'Recording is switched off in LIVE Link.',stopped:'You stopped the recording.',failed:'The recording failed.',
    empty:'The recording started, but nothing is saved yet.',waiting:'You are LIVE, but the recording has not started.',stalled:'The recording was interrupted.',spaceLow:'The recording drive is almost full.',
    spaceFolder:'The recording folder cannot be used.',spaceUnknown:'The free space on the recording drive is unknown.'};
  const TIK={test:'Test mode is on. Turn it off before you go LIVE.',paused:'The TikTok connection is paused.',disabled:'LIVE Link is switched off for this account.',account:'This PC is not paired with your TikTok account.',
    disconnected:'TikTok is not connected.',reconnecting:'TikTok is reconnecting.',connecting:'TikTok is connecting.'};
  const CLIPS={off:'Artist clips are switched off.',access:'Artist clips are not allowed yet.',failed:'A clip did not send.',disk:'No room to make clips.',missed:'A song was not recorded.',pending:'A clip is not finished.'};
  function tiktok(s){
    const r=s.rec?.state;
    if(s.practice)return skip(PRACTICE);
    if(!r)return bad('LIVE Link does not answer.',...OPEN);
    if(TIK[r])return bad(TIK[r],...OPEN);
    if(['blocked','off','stopped','failed'].includes(r))return bad('Not known while the recording is not working. Fix that first.',...OPEN);
    return good(['writing','empty','waiting','stalled'].includes(r)?'Connected. You are LIVE.':'Connected. Waiting for you to go LIVE.');
  }
  function site(s){
    if(s.practice)return skip(PRACTICE);
    return s.feed?.on?good('Linked. Songs arrive here.'):bad(s.feed?.issue?'The website song list needs a look.':'The website song list is not linked.','Open Review','review');
  }
  function recording(s){
    const r=s.rec;
    if(s.practice)return skip(PRACTICE);
    if(!r?.state)return bad('LIVE Link does not answer.',...OPEN);
    if(REC[r.state])return bad(r.reason==='disk'?'The recording drive is full.':REC[r.state],...OPEN);
    if(TIK[r.state])return bad('Waits for TikTok.',...OPEN);
    if(CLIPS[r.clips])return bad(CLIPS[r.clips],...OPEN);
    if(r.waitingEnd>0)return bad('A review is still open on the website, so its clip waits.','Open Review','review');
    return good(r.state==='writing'?'Recording now. Clips go to the artist by themselves.':'Ready. It starts by itself when you go LIVE.');
  }
  function pc(s){
    if(s.pcBusy)return wait('Measuring…');
    const p=s.pc?.pc,f=s.pc?.freezes,again=['Check again','pc'],secs=ms=>(Math.max(100,ms)/1000).toFixed(1)+' s';
    if(!p)return bad('Windows did not answer.',...again);
    const h=p.hog;
    if(h)return bad(h.name.replace(/^./,c=>c.toUpperCase())+(h.why==='drive'?' is using your drives ('+h.mb+' MB a second)':' is using '+h.cpu+'% of your processor')+'. Pause or close it.',...again);
    if(p.memFree<700)return bad('Only '+p.memFree+' MB of memory is free. Close programs you do not need.',...again);
    if(p.cpu>=90)return bad('Your processor is '+p.cpu+'% busy. Close programs you do not need.',...again);
    if(f?.count>=3||f?.longest>=1500)return bad('The show stood still '+f.count+(f.count===1?' time':' times')+' in ten minutes, up to '+secs(f.longest)+'.',...again);
    return good('Fast enough. Processor '+p.cpu+'% busy.');
  }
  const LIST=[['who','Who is hosting',who,'who'],['camera','Phone or camera',camera],['tracking','Face and hands',tracking],['mic','Microphone',microphone],['sound','Sound',sound],['obs','OBS picture',obs],
    ['tiktok','TikTok',tiktok],['site','Website song list',site],['songs','Songs in the queue',songs,'songs'],['rec','Recording and clips',recording],['disk','Disk space',disk,'disk'],['pc','PC speed',pc]];
  // A line that needs a fact the desk does not have at all (an older app, practice) is left out, never shown as fine.
  const has=(s,fact)=>!fact||(fact==='disk'?!s.practice&&(!!s.pcBusy||s.pc?.freeGb!==undefined):s[fact]!==undefined);
  const rows=s=>LIST.filter(([,,,fact])=>has(s,fact)).map(([id,label,f])=>({id,label,...f(s)}));
  function headline(list){
    const n=list.filter(r=>r.tone==='bad').length;
    return n?n+(n===1?' thing needs you':' things need you'):list.some(r=>r.tone==='wait')?'Checking…':'Your show is ready';
  }

  const CSS=`#rdLive #rdCheckPanel{position:absolute;z-index:80;top:calc(clamp(52px,6.7vh,76px) + 8px);right:12px;width:min(500px,calc(100% - 24px));max-height:calc(100% - 100px);overflow:auto;box-sizing:border-box;padding:16px;
border:1px solid #a9843f;border-radius:8px;color:#e9e6ea;font:500 14px/1.35 "Segoe UI",sans-serif;background:radial-gradient(130% 70% at 50% -10%,#4d1020,#1b0c13 58%,#101015);box-shadow:0 0 0 1px #000,inset 0 1px #ffd9a544,0 18px 60px #000d}
#rdLive #rdCheckPanel[hidden]{display:none}
#rdLive #rdCheckPanel header{display:flex;align-items:center;gap:12px;margin:0 0 10px;padding:0;background:none;border:0}
#rdLive #rdCheckPanel h2{flex:1;margin:0;font:700 20px/1.2 RDHead,"Segoe UI",sans-serif;color:#fff3dc}
#rdLive #rdCheckPanel ul{list-style:none;margin:0;padding:0}
#rdLive #rdCheckPanel li{display:grid;grid-template-columns:16px minmax(0,1fr) 132px;gap:12px;align-items:center;min-height:46px;padding:3px 0;border-top:1px solid #6d4b3055}
#rdLive #rdCheckPanel li[hidden]{display:none}
#rdLive #rdCheckPanel li i{width:13px;height:13px;border-radius:50%;background:#555865;box-shadow:inset 0 1px 2px #fff6,0 0 0 1px #000}
#rdLive #rdCheckPanel li[data-tone=good] i{background:#35d3a4}
#rdLive #rdCheckPanel li[data-tone=bad] i{border-radius:2px;transform:rotate(45deg);background:#ff3f5d;box-shadow:inset 0 1px 2px #fff8,0 0 10px #ff3f5d88}
#rdLive #rdCheckPanel li[data-tone=wait] i{background:#ffd58a}
#rdLive #rdCheckPanel li b{display:block;font-weight:700;color:#fff}
#rdLive #rdCheckPanel li span{display:block;color:#c9c6d0}
#rdLive #rdCheckPanel li[data-tone=bad] span{color:#ffd9d9}
#rdLive #rdCheckPanel button{min-height:36px;padding:4px 10px;font-size:13px;color:#fff3dc;border:1px solid #7d6a45;border-radius:5px;background:linear-gradient(#2c2e39,#17181f)}
#rdLive #rdCheckPanel li button{width:100%;border-color:#d9a94f;background:linear-gradient(#8f1c31,#5c0f1f 55%,#470a17)}
#rdLive #rdCheckPanel li button[hidden]{display:block;visibility:hidden}
#rdLive .rd-found{outline:3px solid #ffd58a!important;outline-offset:3px}`;

  function start(w){
    const d=w.document,root=d.getElementById('rdLive'),before=root?.querySelector('.rd-main [data-do=mirror]');
    if(!root||!before)return false;
    d.head.append(Object.assign(d.createElement('style'),{textContent:CSS}));
    const key=Object.assign(d.createElement('button'),{type:'button',id:'rdCheck',title:'Shows what is ready and what needs you'});
    key.innerHTML='<span>Check my show</span>';key.setAttribute('aria-expanded','false');before.before(key);
    const box=Object.assign(d.createElement('section'),{id:'rdCheckPanel',hidden:true});box.setAttribute('role','dialog');box.setAttribute('aria-label','Check my show');
    box.innerHTML='<header><h2 role="status"></h2><button type="button" data-check="close">Close</button></header><ul>'+
      LIST.map(([id,label])=>'<li data-row="'+id+'"><i aria-hidden="true"></i><div><b>'+label+'</b><span></span></div><button type="button" hidden></button></li>').join('')+'</ul>';
    root.append(box);
    const q=s=>root.querySelector(s),id=n=>d.getElementById(n),text=(e,t)=>{if(e.textContent!==t)e.textContent=t;};
    let timer=0,phone=null,rec=null,pcRead=null,pcBusy=false,asking=false;
    function read(){
      const v=w.__vt,st=v?.st||{},set=v?.settings||{},stats=v?.tracker?.()?.stats,seen=v?.deskTracking?.(set.mask?st.maskAck:st.heroAck,stats)||{},air=id('rdAir'),link=id('rdLink');
      const n=id('rvBoard3')?.shadowRoot?.getElementById('qsize')?.textContent;
      return {who:w.RVHostPeople?.now?.(),faceCam:!!(set.mask&&set.camMode),group:!!(set.mask&&set.camMode&&set.groupCam),songs:/^\d+$/.test(n||'')?Number(n):null,phone,rec,pc:pcRead,pcBusy,fresh:!!seen.fresh,phoneLive:!!stats?.phone?.live,portrait:!!v?.live?.on,face:!!seen.face,scan:{0:false,1:true}[/&fitted=([01])/.exec(w.RVHostCheck?.pulse?.()||'')?.[1]]??null,hands:seen.hands||0,
        host3d:!set.mask&&['cat07','hatter15'].includes(set.character),voice:id('rdVoiceSlot')?.dataset.voice||'',sound:id('rdSoundOn')?.dataset.on==='true',
        obs:st.srvFails>=3?'':st.srv?.obs,why:st.srvFails>=3?'':w.RVObsWords?.say(st.srv?.obs),aside:w.RVPictureCondition?.()==='aside',
        air:{state:air?.dataset.air,fault:air?.dataset.fault==='yes',text:(air?.title||'').replace(/ ?Click for picture repairs\.$/,'')},
        practice:rec?.state==='hardware'||link?.dataset.hardware==='yes',feed:{on:link?.dataset.on==='yes',issue:link?.textContent==='Check queue'}};
    }
    let now=[];
    function paint(){
      now=rows(read());text(box.querySelector('h2'),headline(now));
      for(const li of box.querySelectorAll('li'))li.hidden=!now.some(r=>r.id===li.dataset.row);
      for(const r of now){
        const li=box.querySelector('[data-row="'+r.id+'"]'),b=li.querySelector('button');
        if(li.dataset.tone!==r.tone)li.dataset.tone=r.tone;
        text(li.querySelector('span'),r.text);b.hidden=!r.key;if(r.key)text(b,r.key);
      }
    }
    // What the app already knows on this PC. One question at a time; an answer that takes too long is no answer.
    const soon=p=>Promise.race([Promise.resolve(p).catch(()=>null),new Promise(r=>w.setTimeout(r,2500,null))]);
    async function ask(){
      if(asking)return;asking=true;
      const got=await Promise.all([soon(w.RVPhoneLink?.status?.()),soon(w.RVRecorderStatus?.())]);
      [phone,rec]=got;asking=false;if(!box.hidden)paint();
    }
    async function measure(){
      if(pcBusy)return;pcBusy=true;paint();
      try{pcRead=await w.RVPcCheck?.();}catch{pcRead=null;}
      pcBusy=false;if(!box.hidden)paint();
    }
    function close(){box.hidden=true;key.setAttribute('aria-expanded','false');w.clearInterval(timer);timer=0;}
    async function open(){
      box.hidden=false;key.setAttribute('aria-expanded','true');paint();
      timer=w.setInterval(()=>{if(!d.hidden){paint();ask();}},1000);
      await ask();if(!box.hidden)measure();
    }
    function lead(tab,sel){
      if(tab)q('nav [data-do="'+tab+'"]')?.click();
      w.setTimeout(()=>{
        const e=sel&&q(sel);if(!e)return;
        e.scrollIntoView({block:'center'});(e.matches('button')?e:e.querySelector('button:not([hidden]):not(:disabled)'))?.focus({preventScroll:true});
        e.classList.add('rd-found');w.setTimeout(()=>e.classList.remove('rd-found'),4000);
      },120);
    }
    const GO={people:()=>lead('setup','#rdPeople'),camera:()=>lead('setup','#rdCameraSlot'),scan:()=>lead('setup','[data-care=calibrate]'),mic:()=>lead('setup','#rdVoiceSlot'),sound:()=>lead('perform','#rdSoundOn'),start:()=>lead('perform','#rdWait [data-do=resume]'),
      obs:()=>{lead('repair');id('rdAir')?.click();},rescue:()=>lead('perform','#rdRescue'),review:()=>lead('review'),mirror:()=>q('.rd-main [data-do=mirror]')?.click(),app:()=>w.RVOpenLiveLink?.()};
    key.addEventListener('click',()=>box.hidden?open():close());
    box.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.check==='close'){close();key.focus();return;}
      const go=now.find(r=>r.id===b.closest('li')?.dataset.row)?.go;
      if(go==='pc'){measure();return;}
      close();GO[go]?.();
    });
    for(const k of ['keydown','keyup'])box.addEventListener(k,e=>{e.stopPropagation();if(k==='keydown'&&e.key==='Escape'){close();key.focus();}});
    return true;
  }
  return {rows,headline,start};
});
