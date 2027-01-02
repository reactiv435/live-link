// VIEWER BANNER. A plaque in the picture that takes turns telling viewers how the show works.
//   desk half  (vtuber.html): says every half second that the banner is on, plus the real next song
//   stage half (avatar.html): picks the card, finds a free place clear of the host's head, and draws it
// It has no timer of its own on the desk's behalf: four seconds without the desk and it is gone.
// Practice songs can only be named by the private hardware check, where every card carries a PRACTICE mark.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.RVShowBanner=api;api.boot(root);}
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const KEY='rv-show-banner',SEND=500,EXPIRE=3500,FEED=15000;
  const W=576,X=40,PAD=20,HOLD=9,GAP=1.2,REST=45,READ=3,INTRO=20,SETTLE=.6;
  // It looks for a place four times a second and gives way within a tenth. A face that drops out keeps the
  // place for two seconds. After the loading screen, or a new host, it waits for one second of stillness.
  // It remembers for three seconds where the head has been, and takes only a place that was clear all that time.
  const LOOK=.25,CHECK=.1,KEEP=2,STILL=1,PATIENCE=8,QUIET=15000,PAST=3;
  // Pixels in a 720 wide picture. No label under 18 and no sentence under 22: about 10 and 12 points on a phone.
  // A wide shot has room for the full plaque. A close-up leaves a narrow strip, where each line takes a turn.
  const LABEL=18,LINE=22;
  const SIZES=Object.freeze([
    {name:'full',h:148,u:1,medal:120,mx:76,x:146,right:40,tag:[21,42],title:[50,87,32],line:[25,118],two:[[22,41],[34,78],[34,115]]},
    {name:'mid',h:118,u:.82,medal:100,mx:64,x:123,right:34,tag:[18,34],title:[43,70,28],line:[23,96],two:[[18,34],[29,64],[29,94]]},
    {name:'slim',h:80,u:.66,medal:88,mx:49,x:101,right:30,tag:[36],title:[40,0,26],line:[31],two:[null,[26,35.5],[26,62.5]]},
    {name:'slim',h:60,u:.56,medal:74,mx:42,x:87,right:26,tag:[28],title:[32,0,22],line:[26]},
  ]);
  const {hand,mochi,heart,next,star,atom,notes}={hand:0,mochi:1,heart:2,next:3,star:4,atom:5,notes:6};
  const clamp=(x,a,b)=>x<a?a:x>b?b:x;
  const plain=(v,n=60)=>typeof v!=='string'?'':Array.from(v.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g,' ').replace(/\s+/g,' ').trim()).slice(0,n).join('');
  const song=s=>{const title=plain(s?.title),artist=plain(s?.artist);return title&&artist?{title,artist}:null;};

  // The words. Only things this app does today. No prices, no promises. sub is one or two short sentences.
  // brief is what a strip says instead, where the headline has already gone by.
  const GIFT={
    heart:{id:'heart',icon:heart,tag:'WHAT GIFTS DO',title:'FINGER HEART',sub:'Send one and hearts rain down',brief:'Send a Finger Heart. Hearts fall'},
    galaxy:{id:'galaxy',icon:heart,tag:'WHAT GIFTS DO',title:'GALAXY',sub:'Send one and a comet lands',brief:'Send a Galaxy. A comet lands'},
  };
  // room: TikTok is linked, so roll call, gifts and Mochis really work: joining or saying anything seats a Mochi.
  // mochi: the Mochi lookup answers too, so a viewer's own look from the website shows.
  function cards({next:up,gifts=[],room=false,stage=true,mochi:wardrobe=false}={}){
    const s=song(up),by=s&&'by '+s.artist,both=s&&s.title+' '+by,list=[];
    if(s)list.push({id:'next',icon:next,tag:'UP NEXT',title:s.title,sub:by,brief:both.length<=32?both:by});
    if(room&&stage)list.push({id:'mochi',icon:mochi,tag:'JOIN THE STAGE',title:'LAUNCH YOUR MOCHI',sub:['Say anything and it appears',...(wardrobe?['Dress it up on ReactivVibe AI']:[])]});
    if(room)list.push({id:'here',icon:hand,tag:'ROLL CALL',title:"SAY YOU'RE HERE",sub:['When it opens, say anything','Link TikTok on ReactivVibe AI']});
    if(room&&gifts.includes('heart'))list.push(GIFT.heart);
    list.push(
      {id:'support',icon:star,tag:'BACK THE ARTISTS',title:'MAKE SOME NOISE',sub:'Tap, share and talk in the chat'},
      {id:'go',icon:atom,tag:'GOT A SONG?',title:'ReactivVibe AI',sub:'Send your song in there',brief:'Send your song on ReactivVibe AI'},
      {id:'show',icon:notes,tag:'NEW HERE?',title:'HOW IT WORKS',sub:'We play songs and grade them live'});
    if(room&&gifts.includes('galaxy'))list.push(GIFT.galaxy);
    return list;
  }
  // Which words are up when. A plaque keeps its label and headline and only the line below takes turns.
  // A strip gives the label, the headline and each line the whole width in turn.
  function script(card,slim){
    const subs=slim&&card.brief?[card.brief]:[].concat(card.sub),out=slim?[{kind:'label',text:card.tag,from:0,to:1.5},{kind:'title',text:card.title,from:1.5,to:3.7}]:[];
    const at=out.at(-1)?.to||0,each=(HOLD-at)/subs.length;
    subs.forEach((text,i)=>out.push({kind:'line',text,from:at+i*each,to:i===subs.length-1?HOLD:at+(i+1)*each}));
    return out;
  }

  // The part of the picture the banner must leave to the host, from [top] to [bottom].
  // Cameras and Masks give u, the gap between the eyes: an average head has its hair 1.8 gaps above the eyes.
  // 3D hosts give the top of their own head. No size may touch the head (Ryan, Dec 24): not the hair and not the crown.
  // TOP is how many gaps above the eyes each Mask ends, with a little air. Other Masks use a person's.
  const TOP=Object.freeze({classic:1.1,core:1.6,quantum:1.5,matrix:1.5,ethereal:1.5,scarecrow:1.1,hatter:Infinity});
  function band(head){
    if(!head||!Number.isFinite(head.eye))return null;
    if(head.kind==='rig')return [head.hat?-Infinity:head.y-10,head.eye+.57*head.faceH+10];
    const up=head.kind==='mask'&&TOP[head.style]||2.1;
    return [head.eye-up*head.u,head.eye+1.9*head.u];
  }
  // What the head may borrow from those limits as it moves, so a sway never sends a card away. It ends short of the hair.
  const give=head=>head.kind==='rig'?10:head.kind==='mask'?.1*head.u:.15*head.u;
  // The limits for one size: clear of the middle of where the head has been, and of its furthest places with the little
  // they may borrow. The biggest plaque lends nothing, so the size does not change with a nod.
  function room(head,z,past){
    if(!head||!past.length)return band(head);
    const all=[...past,head],eyes=all.map(h=>h.eye),b=band({...head,eye:(Math.min(...eyes)+Math.max(...eyes))/2});
    for(const h of all){const v=band(h),g=z===SIZES[0]?0:give(h);b[0]=Math.min(b[0],v[0]+g);b[1]=Math.max(b[1],v[1]-g);}
    return b;
  }
  // The largest size that fits between TikTok's top bar and the head. Below the head is never a place: the mouth, the
  // hands and the Mochis are there. With no room it returns nothing, and the page looks again four times a second.
  // row is the stage's own free-row finder.
  const BAR=198;
  function spot(b,z,row,last=null){
    if(!b||!(b[0]-z.h>=BAR))return null;
    const y=row(z.h,true,b[0],last,[b[0]+8,b[1]]);
    return Number.isFinite(y)&&y>=BAR&&y+z.h<=b[0]?y:null;
  }
  function place(head,row,past=[]){
    for(const z of SIZES){
      const y=spot(room(head,z,past),z,row,head?.kind==='mask'?BAR:null);
      if(y!==null)return {z,y,h:z.h};
    }
    return null;
  }
  // A card already up, as the head moves now.
  function keep(head,z,row,last){
    const b=band(head),g=give(head);
    return spot(b&&[b[0]+g,b[1]-g],z,row,last);
  }
  // The eyes and mouth, which a card may never cover: so far above and below the eyes, in eye gaps (3D hosts: face
  // heights). The third number is how far ahead of a moving head to look. A nodding host has more room than that.
  const FACE=Object.freeze({camera:[.8,1.35,.35],mask:[.3,1.35,.25],rig:[.25,.42,0]}),unit=h=>h.u||h.faceH;
  // past: the readings of the last three seconds with their times, the newest last. True when a card from y to y+h is on
  // the eyes or mouth, or will be by the time it can be gone. A camera's face is a tenth of a second old when it gets here.
  function crossing(past,y,h,t){
    let i=past.length-1;const a=past[i];
    if(!a)return false;
    while(i>0&&a.t-past[i].t<.12)i--;
    const b=past[i],span=a.t-b.t,u=unit(a),[up,down,most]=FACE[a.kind],ahead=span<.12?0:Math.min(.3,t-a.t+.1)/span;
    const lead=k=>clamp((a.eye+k*u-b.eye-k*unit(b))*ahead,-most*u,most*u);
    return y+h>a.eye-up*u+Math.min(0,lead(-up))&&y<a.eye+down*u+Math.max(0,lead(down));
  }
  // The head was last seen beyond every place, or size, it had before: it was on its way somewhere when it was lost.
  function strayed(past){
    const a=past.at(-1),old=past.filter(h=>a.t-h.t>.25),u=unit(a);
    const beyond=(f,by)=>{const v=old.map(f);return f(a)>Math.max(...v)+by||f(a)<Math.min(...v)-by;};
    return old.length>0&&(beyond(h=>h.eye,.12*u)||beyond(unit,.06*u));
  }

  function deskMessage({on,hardware=false,practice=false,practiceNext=null,practicePlaying=false,monitor=null,paired=null,monitorAt=0,nowWall}){
    const m={t:'rv-banner',on:on===true,at:nowWall};
    if(!m.on)return m;
    if(hardware){
      m.practice=true;
      if(practice){m.playing=practicePlaying===true;const s=song(practiceNext);if(s)m.next=s;}
      return m;
    }
    if(!(nowWall-monitorAt<FEED))return m;
    if(monitor?.state==='ready')m.playing=monitor.song?.playback?.playing===true;
    // The same list the desk shows: the paired one when there is one, otherwise the public queue.
    const queue=paired||monitor;
    if(queue?.state==='ready'&&queue.queueReady===true&&Array.isArray(queue.queue)){
      // Viewers see the artist name only. The paired list has no such field: the public list may know it by number.
      const q=queue.queue.find(x=>x&&x.id!==monitor?.song?.id),known=q&&(q.stageArtist||(Array.isArray(monitor?.queue)?monitor.queue:[]).find(x=>x?.id===q.id)?.stageArtist);
      const s=song(q&&{title:q.title,artist:known||'An artist'});if(s)m.next=s;
    }
    return m;
  }
  function readMessage(m,nowWall){
    if(m?.t!=='rv-banner'||!Number.isSafeInteger(m.at)||Math.abs(nowWall-m.at)>2500)return null;
    return m.on===true?{on:true,practice:m.practice===true,playing:m.playing===true,next:song(m.next)}:
      {on:false,practice:false,playing:false,next:null};
  }

  // Whose turn it is. The longest unseen card goes next, and a break opens with the next song.
  function rota(){
    let card=null,alpha=0,age=0,shown=0,wait=0,last=null,clear=0,playing=null,run=0,turn=0,from=null,list=[];
    const seen=new Map();
    const same=(a,b)=>a&&b&&a.id===b.id&&a.title===b.title&&String(a.sub)===String(b.sub);
    function step({t,ok,ctx}){
      const dt=last===null?0:clamp(t-last,0,.25);last=t;
      if(ctx!==from){from=ctx;list=cards(ctx);}
      if(playing!==!!ctx.playing){
        const first=playing===null;playing=!!ctx.playing;run=0;
        if(playing)wait=first?0:INTRO;else{wait=Math.min(wait,GAP);seen.delete('next');}
      }
      clear=ok?clear+dt:0;
      const valid=card&&list.some(c=>same(c,card)),over=age>=HOLD;
      const goal=card&&ok&&valid&&!over?1:0;
      alpha=clamp(alpha+(goal?dt/.42:-dt/(ok?.22:.12)),0,1);   // its turn is over, or it has to make way
      if(card){
        if(alpha>.9)shown+=dt;
        if(goal)age+=dt;
        if(!goal&&alpha===0){
          if(shown>=(ctx.slim?2*READ:READ)){   // a strip has only named itself after three seconds
            seen.set(card.id,++turn);run++;
            wait=playing&&run%2===0?REST:GAP;
          }else wait=GAP;
          card=null;
        }
      }else{
        wait=Math.max(0,wait-dt);
        if(ok&&clear>=SETTLE&&wait===0&&list.length){
          card=list.reduce((a,b)=>(seen.get(b.id)||0)<(seen.get(a.id)||0)?b:a);age=shown=0;
        }
      }
      return {card,alpha,age};
    }
    return {step};
  }

  function bootDesk(win){
    const doc=win.document;
    let on=true,sock=null,retry=0,monitor=null,monitorAt=0;
    try{on=win.localStorage.getItem(KEY)!=='0';}catch{/* on */}
    function connect(){
      retry=0;
      try{sock=new win.WebSocket('ws://'+win.location.host+'/ws');}catch{retry=win.setTimeout(connect,2500);return;}
      sock.onclose=()=>{sock=null;if(!retry)retry=win.setTimeout(connect,2500);};
      sock.onerror=()=>{try{sock?.close();}catch{/* closing */}};
    }
    win.addEventListener('rv-site-monitor',e=>{monitor=e.detail||null;monitorAt=Date.now();});
    function step(){
      if(sock?.readyState!==1||sock.bufferedAmount>65536)return;
      const hardware=doc.querySelector('#rdLink')?.dataset.hardware==='yes',d=doc.querySelector('#rvBoard3')?.dataset||{};
      let sample=null,paired=null;try{sample=JSON.parse(d.practiceNext||'null');}catch{/* none */}
      if(!hardware&&!doc.querySelector('.rv31-preview'))try{paired=win.RVReviewActions?.pairedQueue?.(monitor,true)||null;}catch{/* the public queue */}
      try{sock.send(JSON.stringify(deskMessage({on,hardware,practice:d.practice==='yes',practiceNext:sample,
        practicePlaying:d.practicePlaying==='yes',monitor,paired,monitorAt,nowWall:Date.now()})));}catch{/* the next one */}
    }
    connect();win.setInterval(step,SEND);
    api.desk={on:()=>on,toggle(){on=!on;try{win.localStorage.setItem(KEY,on?'1':'0');}catch{/* this page */}step();return on;}};
  }

  function bootStage(win){
    const doc=win.document,Boot=win.VTBoot;
    if(!Boot)return;
    const c=doc.createElement('canvas'),PW='min(100vw,56.25vh)',PH='min(100vh,177.7778vw)';
    c.id='rvShowBanner';c.setAttribute('aria-hidden','true');
    c.style.cssText='position:fixed;top:calc((100vh - '+PH+')/2);left:calc(50% - '+PW+'/2 + '+PW+'*'+((X-PAD)/720)+');width:calc('+PW+'*'+((W+2*PAD)/720)+
      ');z-index:5;pointer-events:none;display:none';
    (doc.body||doc.documentElement).appendChild(c);
    const g=c.getContext('2d'),layer=doc.createElement('canvas'),l=layer.getContext('2d');
    const calm=win.matchMedia?.('(prefers-reduced-motion: reduce)');
    let state=null,heard=0,raf=0,shown=!!Boot.shown?.on,turns=rota(),beat=0,kickAt=-9,low=0,giftAt=-Infinity,lastT=null;
    // Where: head is the host's head when last seen, plan the size in use, aim the place wanted, y the place drawn.
    // trail is where the head has been lately. away: the face came to the card, so this card is finished.
    let who='',head=null,headAt=-9,still=null,since=0,uncovered=null,settled=false,plan=null,aim=null,y=null,lost=0;
    let trail=[],away=false,drawing=false;
    let free=false,nextCheck=0,nextLook=0,ctx={next:null},ctxKey='',built='',drawn='',painted=0,moved='';
    let view={card:null,alpha:0,age:0};
    const ask=f=>{try{return f();}catch{return null;}};
    // Anything that needs the viewer's eye, or an answer, comes first. So does another tip, and a video's own frame.
    const taken=()=>!!(doc.hidden||!win.RVSignArt?.type||ask(()=>win.RVSongHype?.questionBusy?.())||ask(()=>win.RVSongHype?.guiding?.())||
      ask(()=>win.VTMaskPage?.roomQuestionBusy?.())||ask(()=>win.VTRollcall?.linkVisible?.())||ask(()=>win.VTRollcall?.layer?.()?.status?.())||
      ask(()=>win.RVHandSpells?.owns?.())||ask(()=>win.RVMochiJoined?.busy?.())||ask(()=>win.RVMochiLive?.relayActive?.())||
      ask(()=>win.RVWatchParty?.stage?.status?.()?.on)||ask(()=>win.RVStage?.reserve?.())||ask(()=>win.RVStage?.step?.())||
      ask(()=>{const s=win.VTShowAny?.status?.();return s&&(s.state!=='off'||s.running);}));
    // The host's head as the picture shows it now, in a 720 x 1280 frame. A Mask is drawn with or without a tracked
    // face, so ask the Mask itself. Never use the stage's made-up head.
    function seen(){
      const w=win.innerWidth,h=win.innerHeight,k=Math.min(w/720,h/1280),pack=ask(()=>win.VTMaskPage?.showPack);
      if(ask(()=>pack.cam())){
        if(ask(()=>win.RVRealCamera.status().group))return groupHead(ask(()=>win.RVCameraView.status().panel));
        const a=ask(()=>win.RVSpellAnchor.camera(win.RVRealCamera.anchor(),{clientWidth:w,clientHeight:h}));
        return a?{kind:'camera',eye:2*a.eye,u:a.faceW/1.2}:null;
      }
      const mask=ask(()=>pack.mask());
      if(mask){
        if(!drawing&&ask(()=>mask.stats().drawMs)===0)return null;   // no face seen yet: nothing is drawn, and the head it reports is made up
        drawing=true;
        const q=ask(()=>mask.headState());
        return q?.scale>0&&Number.isFinite(q.y)?{kind:'mask',style:style(),eye:640+(q.y-h/2)/k,u:q.scale/k}:null;
      }
      const f=ask(()=>win.RVStage?.focus?.());
      return Number.isFinite(f?.at)&&win.performance.now()-f.at<800?{kind:'rig',eye:f.eye,faceH:f.faceH,y:f.y,hat:/hatter/.test(who)}:null;
    }
    const style=()=>/mask:(\w+)/.exec(who)?.[1]||'classic';
    // What is true right now. A gift gets fifteen quiet seconds before the next word about gifts.
    function facts(now){
      const practice=!!state?.practice,room=practice||ask(()=>win.RVSongHype?.linkedRoom?.())===true,crowd=practice||ask(()=>win.RVMochiLive?.status?.());
      const wardrobe=practice||room&&ask(()=>win.RVSongHype?.arrivalReady?.())===true&&crowd?.lookup===true&&crowd.looks!==false&&!crowd.error&&!crowd.stale,stage=practice||crowd?.lookup===true&&!crowd.error;
      const gifts=practice||room&&now-giftAt>=QUIET?['heart','galaxy'].filter(k=>ask(()=>win.RVStage?.giftAvailable?.(k))):[];
      const f={next:state?.next||null,gifts,room,stage,mochi:wardrobe,playing:!!state?.playing,slim:plan?.name==='slim'},key=JSON.stringify(f);
      if(key!==ctxKey){ctxKey=key;ctx=f;}
    }
    // Every frame: where the head is, where it has been, and whether it is coming to the card.
    function watch(t){
      while(trail.length&&t-trail[0].t>PAST)trail.shift();
      const h=seen(),p=trail.at(-1),up=view.card&&plan&&!away;
      if(!h){if(up&&p&&strayed(trail))away=true;return;}   // lost on its way somewhere: the card does not wait to see where
      h.t=headAt=t;head=h;
      if(!p||t-p.t>.5||t-p.t>=.03&&(p.eye!==h.eye||unit(p)!==unit(h)))trail.push(h);   // a new reading, or none for a while
      if(up&&crossing(trail,y,plan.h,t))away=true;
    }
    function look(t,now){
      const h=headAt===t?head:null,row=(...a)=>ask(()=>win.RVStage?.audienceRow?.(...a));
      if(t-headAt>KEEP)head=null;
      // Off the loading screen, and standing still.
      if(Boot.covered===true){uncovered=null;settled=false;}
      else{
        uncovered??=t;
        if(!settled&&h){
          if(!still||Math.abs(h.eye-still.eye)>.12*(h.u?3.5*h.u:h.faceH)){still=h;since=t;}
          else if(t-since>=STILL){settled=true;trail=trail.filter(p=>p.t>=since);}   // coming into place is not moving about
          if(t-uncovered>=PATIENCE)settled=true;   // a host who never stops dancing still gets a sign
        }
      }
      if(!settled||!head){if(!view.card)plan=null;}
      else if(view.card&&plan){
        // Drift with the face. A blink or a quick nod is no reason to leave; losing the place is.
        const v=keep(head,plan,row,aim);
        if(v!==null&&Math.abs(v-aim)<=60){aim=v;lost=0;}else lost+=LOOK;
      }else{
        const p=h&&place(h,row,trail);lost=0;away=false;   // a new card needs a face in sight
        plan=p?.z||null;if(p)aim=y=p.y;
      }
      facts(now);
    }
    function size(){
      const k=clamp(Math.min(win.innerWidth/720,win.innerHeight/1280)*(win.devicePixelRatio||1),1,2);
      const w=Math.round((W+2*PAD)*k),h=Math.round((plan.h+2*PAD)*k);
      if(c.width!==w||c.height!==h){c.width=layer.width=w;c.height=layer.height=h;c.style.height='calc('+PH+'*'+((plan.h+2*PAD)/1280)+')';built=drawn='';}
      return w/(W+2*PAD);
    }
    // Two even rows read faster than a long one with a single word under it.
    function halves(text,px,max,A){
      l.font='700 '+px+'px '+A.FONT;
      const words=text.split(' ');let best=null,least=Infinity;
      for(let i=1;i<words.length;i++){
        const a=words.slice(0,i).join(' '),b=words.slice(i).join(' '),w=Math.max(l.measureText(a).width,l.measureText(b).width);
        if(w<least){least=w;best=[a,b];}
      }
      return best||[text];
    }
    // A long song title gets two rows. The artist moves up beside the label.
    function rowsOf(card,A){
      const z=plan,max=W-z.x-z.right;
      if(card.id!=='next'||!z.two)return null;
      l.font='700 '+z.title[2]+'px '+A.FONT;
      return l.measureText(card.title).width>max?halves(card.title,z.two[1][0],max,A):null;
    }
    const cream='#fbeee7',fit=(px,min)=>Math.max(px,min);
    // The metal, the brass PRACTICE tag, and the words that stay up for the whole turn.
    function build(card,k){
      const A=win.RVSignArt,art=!!A.ready?.(),z=plan,{h,u,x,right,name}=z,practice=!!state?.practice,key=[card.id,card.title,String(card.sub),practice,art,layer.width,h,!!doc.fonts?.check?.('20px RVLabel')].join('|');
      if(built===key)return;
      built=key;drawn='';
      l.setTransform(1,0,0,1,0,0);l.clearRect(0,0,layer.width,layer.height);l.setTransform(k,0,0,k,PAD*k,PAD*k);
      if(!art){                                   // the words still go out while the picture loads
        l.fillStyle='rgba(15,5,7,.94)';l.fillRect(0,0,W,h);l.strokeStyle='#c98a35';l.lineWidth=3;l.strokeRect(1.5,1.5,W-3,h-3);
      }else A.frame(l,0,0,W,h,u);
      if(name!=='slim'){
        const max=W-x-right,rows=rowsOf(card,A);
        if(rows){
          const w=A.type(l,card.tag,x,z.two[0][1],{px:fit(z.two[0][0],LABEL),min:LABEL,metal:'gold',track:1.6,max});
          A.type(l,String(card.sub),x+w+12,z.two[0][1],{px:LINE,min:LINE,metal:cream,max:max-w-12-(practice?132:0)});
          rows.forEach((v,i)=>A.type(l,v,x,z.two[i+1][1],{px:z.two[1][0],min:LINE,max}));
        }else{
          A.type(l,card.tag,x,z.tag[1],{px:z.tag[0],min:LABEL,metal:'gold',track:2.6,max:max-(practice?132:0)});
          A.type(l,card.title,x,z.title[1],{px:z.title[0],min:z.title[2],max,track:.4});
        }
      }
      if(practice)A.badge(l,'PRACTICE',W-(name==='full'?172:158),name==='slim'?-15:-14,name==='full'?140:128,name==='full'?34:31,name==='full'?20:LABEL);
    }
    // The words that take turns. One turns over into the next like a split-flap board; the metal keeps still.
    function talk(card,age,A,rest){
      const z=plan,slim=z.name==='slim',list=script(card,slim),now=list.find(w=>age<w.to)||list.at(-1),max=W-z.x-z.right;
      if(!slim&&rowsOf(card,A))return;
      const edge=Math.min(now.from>0?age-now.from:9,now.to<HOLD?now.to-age:9),q=rest||edge>=.16?1:Math.sin(clamp(edge/.16,0,1)*Math.PI/2);
      const mid=slim?z.h/2:z.line[1]-z.line[0]*.34;
      g.save();g.translate(0,mid);g.scale(1,Math.max(.04,q));
      const put=(text,px,min,metal,dy=.35,track=0)=>A.type(g,text,z.x,px*dy,{px,min,max,metal,track});
      if(!slim)put(now.text,z.line[0],LINE,cream,.34);
      else if(now.kind==='label')put(now.text,z.tag[0],LABEL,'gold',.35,3);
      else if(now.kind==='title'){
        const rows=rowsOf(card,A);
        if(rows)rows.forEach((v,i)=>A.type(g,v,z.x,z.two[i+1][1]-mid,{px:z.two[1][0],min:LINE,max}));else put(now.text,z.title[0],Math.max(LINE,z.title[2]),'chrome');
      }else put(now.text,z.line[0],LINE,cream);
      g.restore();
    }
    function draw(k){
      const {card,alpha,age}=view,A=win.RVSignArt,rest=!!calm?.matches,{h,u,mx,medal,name}=plan,list=script(card,name==='slim');
      build(card,k);
      // The medallion lands first and the plaque slides out from behind it. Then nothing is painted again until
      // the words turn over or the kick lands.
      const p=rest?1:1-Math.pow(1-alpha,3),turning=list.some(w=>w.to<HOLD&&Math.abs(age-w.to)<.2),fresh=age<1.75&&!rest;
      const glow=rest||beat<.03?0:Math.round(beat*30)/30,key=[built,alpha.toFixed(3),turning||fresh?age.toFixed(3):list.findIndex(w=>age<w.to),glow].join('|');
      if(key===drawn)return;
      drawn=key;painted++;
      g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.setTransform(k,0,0,k,PAD*k,PAD*k);
      g.globalAlpha=rest?alpha:Math.min(1,alpha*2.4);
      const w=mx*2+(W-mx*2)*p,whole=w>W-1,ready=!!A.ready?.();
      if(whole)g.drawImage(layer,-PAD,-PAD,W+2*PAD,h+2*PAD);
      else{
        if(ready)A.frame(g,0,0,w,h,u);
        g.save();g.beginPath();g.rect(-PAD,-PAD,PAD+w-14*u,h+2*PAD);g.clip();g.drawImage(layer,-PAD,-PAD,W+2*PAD,h+2*PAD);g.restore();
      }
      if(p>.3){g.save();if(!whole){g.beginPath();g.rect(0,0,w-14*u,h);g.clip();}talk(card,age,A,rest);g.restore();}
      const pop=rest?1:1+.05*glow+.14*Math.max(0,1-age/.5)*Math.sin(Math.min(1,age/.5)*Math.PI);
      A.medal?.(g,card.icon,mx,h/2,medal*pop*(rest?1:.6+.4*Math.min(1,alpha*2.4)));
      if(fresh)A.sweep?.(g,0,0,W,h,(age-.55)/1.15,alpha);
      if(glow){                                   // the ruby rail warms with the kick, never a flash
        const o=9*u;g.globalCompositeOperation='lighter';g.globalAlpha=alpha*glow*.22;g.strokeStyle='#ff4a35';g.lineWidth=7*u;g.strokeRect(o,o,W-2*o,h-2*o);
        g.globalCompositeOperation='source-over';
      }
      g.globalAlpha=1;
    }
    function loop(){
      raf=0;
      const now=win.performance.now(),t=now/1000,dt=lastT===null?0:Math.min(.25,t-lastT);lastT=t;
      beat*=Math.exp(-dt/.16);
      const wanted=!!(state?.on&&Date.now()-heard<EXPIRE&&shown);
      if(!wanted)free=false;
      else{
        watch(t);
        if(t>=nextCheck||!free&&!view.card){nextCheck=t+CHECK;free=!taken();}
        if(t>=nextLook){nextLook=t+LOOK;look(t,now);}
      }
      const ok=wanted&&free&&settled&&!!plan&&!!head&&lost<.6&&!away;
      if(y!==null&&aim!==null)y=Math.abs(aim-y)<.3?aim:y+(aim-y)*Math.min(1,dt/.18);
      view=turns.step({t,ok,ctx});
      if(view.alpha>0&&plan){
        const k=size(),at=((y-PAD)/1280).toFixed(5);
        if(moved!==at){moved=at;c.style.transform='translate3d(0,calc('+PH+'*'+at+'),0)';}
        draw(k);
        if(c.style.display!=='block')c.style.display='block';
      }else if(c.style.display!=='none'){c.style.display='none';drawn='';}
      if(wanted||view.alpha>0)raf=win.requestAnimationFrame(loop);else lastT=null;
    }
    const wake=()=>{if(!raf)raf=win.requestAnimationFrame(loop);};
    function hear(m){
      const f=m.own||!Array.isArray(m.f)?null:m.f,b=Number.isFinite(f?.[0])?clamp(f[0],0,1):0,t=win.performance.now()/1000;
      if(b>low+.12&&b>.25&&t-kickAt>.36){beat=Math.min(1,.5+b*.5);kickAt=t;}
      low+=(b-low)*.25;
    }
    // A new host, or the same one as a Mask or on camera, is a new picture: leave, then look again.
    function meet(m){
      const now=m.on===true?m.mask?m.camMode?'camera':'mask:'+(m.maskStyle||'classic'):'host:'+m.character:'';
      shown=m.on===true;
      if(now!==who){who=now;settled=drawing=false;still=null;uncovered=null;head=null;headAt=-9;trail=[];}
      wake();
    }
    const prev=Boot.onAny;
    Boot.onAny=m=>{
      if(m?.t==='rv-banner'){
        const r=readMessage(m,Date.now());
        if(r){state=r;heard=Date.now();if(r.on)wake();}
        return;
      }
      if(prev)prev(m);
      if(m?.t==='avatar')meet(m);
      else if(m?.t==='mask-event'&&m.e?.type==='gift')giftAt=win.performance.now();
      else if(m?.t==='mask-audio'&&view.alpha>0)hear(m);
    };
    api.stage={status:()=>({alpha:view.alpha,card:view.card?.id||'',practice:!!(view.alpha>0&&state?.practice),size:plan?.name||'',h:plan?.h||0,y,on:!!(state?.on&&Date.now()-heard<EXPIRE),painted}),
      // Shorter tips elsewhere stay quiet while a card is really on screen, and only then.
      teaching:()=>view.alpha>0};
  }

  function boot(win){
    if(!win?.document||!win.location)return;
    if(/\/avatar\.html$/.test(win.location.pathname)){bootStage(win);return;}
    if(!['127.0.0.1:18791','127.0.0.1:8797'].includes(win.location.host)||!/^\?private29=[a-f0-9]{64}$/.test(win.location.search))return;
    if(win.document.readyState==='loading')win.document.addEventListener('DOMContentLoaded',()=>bootDesk(win));else bootDesk(win);
  }
  // GROUP CAMERA: two or more people and nobody is scanned. The framed picture of them counts as one big head. When the
  // camera fills the page nobody can say where the faces are, and the banner stays away.
  function groupHead(panel){
    if(!(panel?.H>0))return null;
    const top=panel.y*1280/panel.H-26,low=(panel.y+panel.h)*1280/panel.H+26;
    return {kind:'rig',y:top,eye:(top+low)/2,faceH:(low-top)/1.14};
  }
  const api={groupHead,W,X,SIZES,LABEL,LINE,HOLD,REST,EXPIRE,KEY,cards,script,band,place,deskMessage,readMessage,rota,boot,desk:null,stage:null};
  return api;
});
