// Private host surface. No gesture landmarks, feedback trails or camera
// positions pass through the desk. End applies to the displayed clock only.
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports={create:factory};
  else root.RVSpellDesk=factory(root);
})(globalThis,function(root){
  'use strict';
  let pending=null,press=null,room=null,waiting=null;
  const wall=()=>root.Date.now();
  const kinds={fire:'Fire',lightning:'Lightning',void:'Orbs',star:'Transform',mech:'Robot'};
  const named=k=>typeof k==='string'&&Object.hasOwn(kinds,k);
  // These last as long as the host plays with them, so they have no countdown.
  const open={space:'Space',vanish:'Vanish'};
  const lasting=k=>typeof k==='string'&&Object.hasOwn(open,k);
  const ends=q=>Number.isSafeInteger(q?.token)&&q.token>0;
  const valid=q=>ends(q)&&(lasting(q.kind)?q.open===true:named(q.kind)&&
    Number.isInteger(q.seconds)&&q.seconds>0&&q.seconds<=60);
  const title=q=>lasting(q.kind)?open[q.kind]:kinds[q.kind];
  // What to do next, one sentence at a time. Only the host ever sees these.
  // A third value is the step to light on the open book page, if not the same.
  const coach={
    space:{of:5,pinch:[1,'Pinch your thumb and finger. A small universe opens.'],move:[2,'Keep the pinch and move it around.'],
      throw:[3,'Throw your other hand at it for a big bang.'],stars:[4,'Push the falling stars with an open hand.'],
      up:[5,'Throw it upward and let go. It explodes.'],burst:[5,'There it goes. Pinch again for a new one.'],
      catch:[2,'It floats by itself. Pinch to pick it up again.']},
    vanish:{of:2,gone:[1,'You are invisible. Bring your hands together to return.',3],home:[2,'The crows are bringing you back.',3]},
    room:{save:'Face Cam needs one picture of your empty room first.',moved:'That picture never matched your camera. Save the empty room once more.',
      wait:'Getting ready. Try Vanish again in a moment.',camera:'There is no camera picture yet. Check your phone, or Your camera in Setup.',
      gpu:'This computer cannot do a clean Face Cam vanish.'}};
  function guide(q){
    const row=q&&typeof q.kind==='string'&&Object.hasOwn(coach,q.kind)?coach[q.kind]:null;
    if(!row)return null;
    if(q.kind==='room')return Object.hasOwn(row,q.why??'')?{name:'Vanish',text:row[q.why],save:q.why==='save'||q.why==='moved'}:null;
    const step=q.open===true&&q.step!=='of'&&Object.hasOwn(row,q.step??'')?row[q.step]:null;
    return step?{name:open[q.kind],at:step[0],of:row.of,text:step[1],page:step[2]??step[0]}:null;
  }
  function fields(m){
    if(!m?.drawSpells||!m.on)return;
    // One press is offered for two seconds. The stage takes it once.
    for(const [q,write] of [[press,q=>{m.cast=q.kind;m.castAt=q.at;}],[room,q=>{if(m.camMode)m.roomAt=q.at;}]]){
      const late=q?wall()-q.at:-1;if(late>=0&&late<2200)write(q);
    }
    if(!pending)return;
    const n=wall()-pending.at;
    if(n<0||n>=2200){pending=null;return;}
    if(pending.token!==null)m.endSpell=pending.token;
    m.endSpellAt=pending.at;
  }
  const tell=v=>{v.claim?.();v.sendAvatar?.();return true;};
  function cast(v,kind){
    if(!v?.live?.on||!(named(kind)||lasting(kind)))return false;
    press={kind,at:Math.max(wall(),(press?.at??0)+1)};pending=null;return tell(v);
  }
  // Why the last drawing did not work, in words a host can act on.
  const WHY={
    small:'Too small. Draw it bigger.',
    open:'Close the shape. For Lightning, zigzag wider.',
    shape:'Not a spell shape. Check the Spellbook drawing.',
    early:'Wait for the glow, then draw.',
    still:'Nothing drawn for 8 seconds. Point again to start.',
    timeout:'Took over 30 seconds. Draw it in one go.',
    long:'Too much scribble. Draw one clean shape.',
    lost:'Lost sight of your finger. Keep your hand in view.',
    jump:'The tracking jumped. Draw it again a little slower.',
    pinch:'That looked like a pinch. Draw with one finger.',
    edge:'Your hand is at the edge. Draw nearer the middle.',
    view:'The camera view changed. Draw it again.',
    covered:'Another control had your hand. Try again.',
    late:'Your hand came in late. Draw it again.',
    face:'Lost sight of your face. Look at the camera.',
    busy:'The show took over for a moment. Draw it again.',
    slow:'Hand tracking is running late. Close other programs.',
    curl:'Point with one finger. Curl your other fingers in.',
    steady:'Hold your finger still until it glows.',
    lower:'Lower your finger, then point again.',
    running:'A spell is still on. Press End to draw again.'
  };
  WHY.invalid=WHY.edge;WHY.hand=WHY.lost;
  // Only a host whose hands come from the phone has RV Tracker to reopen.
  const PHONE={slow:'Hand tracking is running late. Reopen RV Tracker.'};
  function words(why,v){
    const s=v?.tracker?.()?.stats;
    return s?.phone?.live===true&&!s.lowerBody?.paired&&PHONE[why]||WHY[why]||'';
  }
  let told={from:0,id:0,at:-Infinity,text:''};
  const said=()=>{const age=wall()-told.at;return age>=0&&age<6500?told.text:'';};
  function reason(button,ack,v){
    // A row that ends in 0 is for the log only. The last real one counts.
    const news=ack?.spellNews,rows=Array.isArray(news?.items)?news.items.filter(r=>Array.isArray(r)&&r[4]!==0):[],last=rows[rows.length-1];
    if(last&&Number.isSafeInteger(last[0])&&(news.from!==told.from||last[0]>told.id)){
      const why=last[1]==='miss'&&typeof last[2]==='string'&&Object.hasOwn(WHY,last[2])?last[2]:'';
      const name=typeof last[3]==='string'&&last[3]?last[3][0].toUpperCase()+last[3].slice(1):'';
      told={from:news.from,id:last[0],at:wall(),running:why==='running',line:why==='edge'&&ack.spell?.kind==='drawing',
        text:why==='running'&&Object.values({...kinds,...open}).includes(name)?WHY.running.replace('A spell is',name+' is'):words(why,v)};
    }
    // While a spell runs, only one thing is worth saying: it is still on.
    // While he draws, only one as well: his fingertip just left the picture.
    if(ack?.spell?.kind!=='drawing')told.line=false;
    const busy=ack?.spell&&ack.spell.kind!=='pointing'&&!told.line,on=valid(ack?.spell);
    // A spell that is played has a next move. It stands on the picture from the
    // first moment after Cast now, not only on the desk below.
    const next=on&&lasting(ack.spell.kind)?guide(ack.spell)?.text||'':
      ack?.spell?.kind==='drawing'?'Keep drawing. Open your palm to finish.':ack?.spell?.kind==='pointing'&&ack.spell.ready===true?'Draw now':'';
    offer(button,ack,v);
    const text=ack&&(on?told.running:!busy&&!told.running)&&said()||next;
    // The chip sits where the End button goes, so the answer is where he looks.
    const place=button?.parentElement;
    if(place?.append&&button.ownerDocument){
      let chip=button.__why;
      if(!chip&&text){
        chip=button.__why=button.ownerDocument.createElement('p');
        chip.id='rdSpellWhy';chip.setAttribute('role','status');place.append(chip);
      }
      if(chip){if(text&&chip.textContent!==text)chip.textContent=text;if(chip.hidden!==!text)chip.hidden=!text;}
    }
    return text;
  }
  // Two tries that did not work in a minute: the desk offers the spell itself.
  // One clear shape between two spells: it names both, and one press picks.
  let tries={from:0,id:0,at:[],until:-Infinity,pick:['fire']};
  function offer(button,ack,v){
    const news=ack?.spellNews,now=wall();
    if(Array.isArray(news?.items)){
      if(news.from!==tries.from)tries={from:news.from,id:0,at:[],until:-Infinity,pick:['fire']};
      for(const r of news.items)if(Array.isArray(r)&&Number.isSafeInteger(r[0])&&r[0]>tries.id){
        tries.id=r[0];
        if(r[1]==='cast')tries.at=[],tries.until=-Infinity;
        else if(r[1]==='miss'&&r[4]!==0&&!['running','off','button','busy','view'].includes(r[2])){
          tries.at=[...tries.at.filter(t=>now-t<60000),now];
          const pick=typeof r[3]==='string'?r[3].split('+').filter(named).slice(0,2):[];
          tries.pick=pick.length?pick:['fire'];
          if(pick.length||tries.at.length>1)tries.until=now+20000;
        }
      }
    }
    const show=!!ack&&!!v?.live?.on&&!valid(ack.spell)&&now<tries.until,place=button?.parentElement;
    if(!place?.append||!button.ownerDocument)return show;
    for(const [i,id] of ['rdSpellOffer','rdSpellOffer2'].entries()){
      const slot='__offer'+i,kind=show?tries.pick[i]:null;let key=button[slot];
      if(!key&&kind){
        key=button[slot]=button.ownerDocument.createElement('button');
        key.id=id;key.type='button';key.className='sd-offer';
        key.addEventListener('click',e=>{
          if(!e.isTrusted||key.hidden||!key.__v?.live?.on)return;
          tries.at=[];tries.until=-Infinity;for(const k of [button.__offer0,button.__offer1])if(k)k.hidden=true;
          play(key.__v,key.__kind,()=>key.__v.chooseHandMode?.('flow'));
        });
        place.append(key);
      }
      if(!key)continue;
      key.__v=v;if(kind){key.__kind=kind;const text='Cast '+kinds[kind]+' for me';if(key.textContent!==text)key.textContent=text;}
      if(key.hidden!==!kind)key.hidden=!kind;
    }
    return show;
  }
  function keepRoom(v){
    if(!v?.live?.on)return false;
    room={at:wall()};return tell(v);
  }
  // One press starts a spell even with hand effects off. They are turned on
  // first, and the spell follows once the hands are being read.
  function play(v,kind,enable){
    if(!v?.live?.on||!(named(kind)||lasting(kind)))return false;
    waiting={kind,at:wall()};
    if(v.handMode?.()==='off')enable?.();
    flush(v);return true;
  }
  // Put whatever is running away. It names a moment, not a spell, so a spell
  // cast after this press is never touched. Without v the caller sends.
  function end(v,token=null){
    pending={token:Number.isSafeInteger(token)&&token>0?token:null,at:wall()};press=waiting=null;
    if(v?.live?.on)tell(v);
  }
  function flush(v){
    if(!waiting)return;
    const age=wall()-waiting.at;
    if(!v?.live?.on||age<0||age>15000){waiting=null;return;}
    if(v.handsPending?.()||!['flow','fire','space'].includes(v.handMode?.()))return;
    const {kind}=waiting;waiting=null;cast(v,kind);
  }
  const quiet=q=>q?.kind==='drawing'?'Drawing':q?.kind==='pointing'?(q.ready===true?'Draw now':'Hold still'):
    q?.kind==='vanish'?'Vanished'+(Number.isInteger(q.seconds)?' · '+q.seconds+'s':''):q?.kind==='wings'?'Hold the wings':'';
  const endpoints=new WeakMap();
  function paint(button,v,ack){
    if(!button)return '';
    const q=ack?.spell;
    if(!valid(q)){
      button.hidden=true;endpoints.delete(button);
      return quiet(q);
    }
    if(!button.__spellBound){
      button.__spellBound=true;
      button.addEventListener('click',event=>{
        const state=endpoints.get(button);
        if(!event.isTrusted||!state||button.hidden||button.disabled||!state.v?.live?.on)return;
        pending={token:state.token,at:wall()};press=null;
        state.v.claim?.();state.v.sendAvatar?.();
        button.disabled=true;
      });
    }
    const ending=pending?.token===q.token&&wall()-pending.at>=0&&wall()-pending.at<2200;
    const name=title(q),timed=!lasting(q.kind),words=timed?name+' · '+q.seconds+'s':name;
    const label=button.querySelector('span');
    if(label.textContent!==words){
      label.textContent=words;
      button.setAttribute('aria-label','End '+name+(timed?', '+q.seconds+' seconds remaining':''));
    }
    if(button.dataset.kind!==q.kind)button.dataset.kind=q.kind;
    endpoints.set(button,{token:q.token,v});
    button.disabled=!!ending;button.hidden=false;
    return ending?'Ending '+name:timed?words:guide(q)?.text||name;
  }
  // The camera and the finger rehearsal use a single shape classifier.
  // A pointer stroke stays on the host's desk. It has no path to casting.
  const patterns=Object.freeze([
    {name:'Fire',label:'Triangle',tint:'#ffaf56',color:'#ff541d',points:[[105,22],[29,165],[181,165],[105,22]],tip:'Start at the top. Go down left, across the base, then back to the top.'},
    {name:'Lightning',label:'Bolt',tint:'#81f3ff',color:'#3576ff',points:[[143,16],[65,104],[139,96],[67,176]],tip:'Start high on the right. Go down left, across, then down left again.'},
    {name:'Fire',label:'Flame',tint:'#ff877c',color:'#ff324a',points:[[110,14],[92,50],[95,83],[70,66],[55,94],[51,123],[63,152],[92,169],[125,167],[150,149],[159,114],[146,81],[110,14]],tip:'From the top, dip in, hook left, round the base and return to the tip.'},
    {name:'Orbs',label:'Hourglass',tint:'#c58bff',color:'#7a2cff',points:[[52,26],[158,26],[52,166],[158,166],[52,26]],tip:'Start at the top left. Go across, down to the far corner, across, then back up to the start.'},
    {name:'Transform',label:'Star',tint:'#ff9fd0',color:'#ff2f92',points:[[105,16],[154,166],[26,73],[184,73],[56,166],[105,16]],tip:'Start at the top. Down right, up left, straight across, down left, then back to the top.'},
    {name:'Robot',label:'Shield',tint:'#ff9a5c',color:'#ff2a1d',points:[[28,26],[182,26],[105,168],[28,26]],tip:'Fire upside down. Go across the top, down to the point, then back up.'},
    {name:'Fire',label:'Circle',tint:'#ffb27c',color:'#ff541d',points:Array.from({length:25},(_,i)=>[Math.round(105+72*Math.sin(i*Math.PI/12)),Math.round(94-72*Math.cos(i*Math.PI/12))]),tip:'Start at the top and go once round, either way. It may stay a little open or overlap.'}
  ]);
  const fist='Hold up a hand until it glows. Push it at the camera to blast. Shoot it up and it explodes and rains down.';
  const extra=[
    {cast:'fire',gives:'Burning eyes, molten horns and dragon scale armor.',power:fist+' A long charge and a big throw send a dragon.'},
    {cast:'lightning',gives:'Electric eyes, a crown of bolts and charged coils.',power:'Hold up a hand until it crackles, then push it at the camera to send a bolt. Shoot it up for a storm.'},
    {cast:'fire',gives:'Burning eyes, molten horns and dragon scale armor.',power:fist+' A long charge and a big throw send a dragon.'},
    {cast:'void',gives:'One red eye, one blue, and a crown of dark crystal.',power:'Hold up both hands for a red and a blue orb. Bring them together for a black hole. Both hands move, tilt and stretch it, a palm pushes it. Pull both hands wide to tear it open.'},
    {cast:'star',gives:'Streams of light, then a bow, wings, earrings and tiara.',power:fist+' A shooting star flies out.'},
    {cast:'mech',gives:'Winged helmet, heavy armor and two shoulder blasters.',power:'Punch or push at the camera. Every hit fires all the blasters, so keep the beat. Shoot up for sparks from above.'},
    {cast:'fire',gives:'Burning eyes, molten horns and dragon scale armor.',power:fist+' A long charge and a big throw send a dragon.'}
  ];
  const hold=d=>Object.freeze({...d,hold:true,steps:Object.freeze(d.steps)});
  const pages=Object.freeze([...patterns.map((d,i)=>Object.freeze({...d,...extra[i],time:'60 SECONDS',look:'assets/v9/spells/look-'+extra[i].cast+'.webp'})),
  hold({name:'Space',label:'Pinch',tint:'#ffc56e',color:'#d8261f',time:'UNTIL YOU END IT',cast:'space',how:'Follows your hands',ends:'Start again',
    points:[[14,122],[30,140],[72,138],[122,112],[170,78],[196,52],[180,44],[142,58],[136,62],[122,50],[100,47],[79,55],[65,73],[62,96],[70,118],[86,133],[107,138],[128,132],[143,116],[149,95],[145,75],[136,62],[88,84],[40,108],[14,122]],
    steps:['Nothing to draw. Press Cast now, then pinch.','Hold and move it.','Throw your other hand at it.','Push the stars.','Throw it up.'],
    gives:'Nothing to draw. A small universe opens in your hand, and you make the big bang.',
    tip:'Press Cast now, then pinch your thumb and finger. The picture shows you each next move.',
    power:'After it explodes, pinch again for a new one. Your desk shows the next move while you play.'}),
  hold({name:'Vanish',label:'Wings',tint:'#e8ecf5',color:'#b3182c',time:'UNTIL YOUR NEXT SIGN',cast:'vanish',how:'A shape for two hands',ends:'How you come back',
    points:[[105,150],[92,112],[60,66],[14,38],[30,78],[22,82],[44,108],[40,114],[70,136],[105,150],[140,136],[170,114],[166,108],[188,82],[180,78],[196,38],[150,66],[118,112],[105,150]],
    steps:['Nothing to draw. Both palms up, thumbs together.','Hold still. You are gone.','Hands together. You return.'],
    gives:'You break into crows, they fly off, and only the empty room is left.',
    tip:'Nothing to draw. Hold both palms up to the camera, side by side, thumbs facing each other. Hold still for a moment. Or press Cast now.',
    power:'Bring your hands together again and the crows rebuild you. End does the same. If your hands stay out of view for 30 seconds, you return by yourself.'})]);
  // Taking the picture of the empty room, said as it happens.
  const saving=face=>face?.state==='waiting'?(face.step==='still'?'Good. Hold on, saving the empty room'+([1,2,3].includes(face.seconds)?' in '+face.seconds:'')+'.':'Step fully out of your camera’s view now. It saves by itself.'):
    face?.state==='saved'?(face.fits===false?'You can vanish now. If you moved your phone, a new picture looks better.':'Empty room saved. You can vanish now.'):
    face?.why==='person'?'Somebody was still in the picture. Press save, then step fully out of your camera’s view.':
    face?.why==='camera'?'The camera picture stopped. Check it, then save again.':
    face?.why==='busy'?'This computer was too busy to look. Save the empty room again.':
    face?.why==='moving'?'Something in the picture kept moving. Hold it still, then save again.':
    'Save one picture of your empty room first. Then only the room is left when you vanish.';
  const line=d=>d.points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join('');
  function judge(index,points){
    if(!Number.isInteger(index)||!patterns[index]||!Array.isArray(points)||points.length<2||points.length>420)return false;
    const pts=[];
    for(let i=0;i<points.length;i++){
      const v=points[i];
      if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<0||v.x>210||v.y<0||v.y>192)return false;
      const src=pts.at(-1);
      if(!src){pts.push(v);continue;}
      const x=v.x-src.x,y=v.y-src.y,d=Math.hypot(x,y);
      if(d<2)continue;
      if(d>180||pts.length>470)return false;
      const n=Math.ceil(d/7);
      for(let j=1;j<=n;j++)pts.push({x:src.x+x*j/n,y:src.y+y*j/n});
    }
    const T=root.RVSpellTrace,kind=T?.matchPractice?.(pts)||null;
    // A circle is only the nearest shape, never a strict one.
    if(patterns[index].label==='Circle')return !kind&&T?.nearest?.(pts)?.kind==='ring';
    return kind===['triangle','bolt','flame','glass','star','shield'][index];
  }
  const STEPS=['Point one finger. Wait for the glow.','Draw the shape. Take your time.','Open your palm to finish.'];
  function bindBook({desk,fx}){
    const doc=desk.ownerDocument,trigger=fx.querySelector('[data-book]');
    if(!doc||!trigger)return null;
    const dlg=doc.createElement('dialog');
    dlg.id='rvSpellbook';dlg.setAttribute('aria-labelledby','rbTitle');
    const pathIcon=d=>'<svg viewBox="0 0 210 192" aria-hidden="true"><path d="'+line(d)+'"/></svg>';
    dlg.innerHTML='<section class="rb-case">'+
      '<div class="rb-header"><div><small>PERFORMANCE &nbsp; / &nbsp; HAND MAGIC</small><h2 id="rbTitle">Spellbook</h2></div>'+
      '<button type="button" class="rb-close" aria-label="Close Spellbook" autofocus>Close <span aria-hidden="true">×</span></button></div>'+
      '<div class="rb-steps"></div>'+
      '<div class="rb-pages"><div class="rb-picks" role="group" aria-label="Choose a drawing to learn">'+
      pages.map((d,i)=>'<button type="button" data-pattern="'+i+'" style="--glyph:'+d.tint+'">'+pathIcon(d)+'<span>'+d.name+'<small>'+d.label+'</small></span></button>').join('')+'</div>'+
      '<div class="rb-art"><svg class="rb-guide" role="img" aria-label="Practice the symbol here" viewBox="-24 -34 278 268">'+
      '<defs><pattern id="rbField" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".76" fill="#98a7ce" opacity=".34"/></pattern></defs>'+
      '<rect x="0" y="0" width="210" height="192" fill="url(#rbField)" stroke="none"/>'+
      '<path class="rb-dash"/><path class="rb-light"/><path class="rb-line"/><circle class="rb-mark" r="6"/><circle class="rb-dot" r="3.8"/>'+
      '</svg><canvas class="rb-lesson" aria-hidden="true"></canvas><button type="button" class="rb-replay">Replay</button><span class="rb-practice" role="status">Trace here to practice</span></div>'+
      '<figure class="rb-look"><img alt="" decoding="async"><figcaption>What they see</figcaption></figure>'+
      '<section class="rb-copy"><div class="rb-time">60 SECONDS</div><h3></h3><p class="rb-gives"></p><p class="rb-three"></p>'+
      '<strong>Charge &amp; release</strong><p class="rb-power"></p>'+
      '<div class="rb-now"><button type="button" class="rb-cast">Cast now</button><button type="button" class="rb-room" hidden>Save empty room</button></div>'+
      '<span class="rb-note"></span></section></div>'+
      '<div class="rb-actions"><span></span><button type="button" class="rb-gesture">Check hands</button><button type="button" class="rb-enable">Enable drawing</button></div></section>';
    desk.append(dlg);
    trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dlg.id);
    trigger.setAttribute('aria-expanded','false');
    const q=s=>dlg.querySelector(s),svg=q('.rb-guide'),start=q('.rb-mark'),dot=q('.rb-dot'),dash=q('.rb-dash');
    const steps=q('.rb-steps');
    const demo=[q('.rb-light'),q('.rb-line')],tips=q('.rb-practice'),keys=[...dlg.querySelectorAll('[data-pattern]')];
    const status=q('.rb-actions span'),enable=q('.rb-enable');
    const castNow=q('.rb-cast'),keep=q('.rb-room'),note=q('.rb-note');
    let chosen=0,user=null,current=null;
    const paused=root.matchMedia?.('(prefers-reduced-motion: reduce)');
    const word=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
    // The spell that is on now, if the book has a page for it.
    let stopping=-Infinity;
    const running=q=>valid(q)||q&&!Object.hasOwn(kinds,q.kind)&&pages.some(d=>d.cast===q.kind)?q.kind:'';
    const pageOf=kind=>pages[chosen].cast===kind?chosen:pages.findIndex(d=>d.cast===kind);
    const pin=(el,p)=>{el.setAttribute('cx',String(p.x));el.setAttribute('cy',String(p.y));};
    // A gloved hand does the whole movement on this sheet, over and over.
    const lesson=root.RVSpellDemo?.create?.(q('.rb-lesson'),{reduced:()=>paused?.matches===true})||null;
    let guided=false;   // a running spell owns the lights, otherwise the lesson does
    const lit=n=>{if(!guided&&steps.dataset.step!==String(n))steps.dataset.step=String(n);};
    function stop(){lesson?.stop();delete dlg.dataset.lesson;}
    function replay(i){
      stop();user=null;chosen=i;
      const d=pages[i],route=line(d);
      keys.forEach((key,id)=>key.setAttribute('aria-pressed',String(id===i)));
      dlg.style.setProperty('--glyph',d.tint);dlg.style.setProperty('--shine',d.color);
      word(q('.rb-copy h3'),d.name);
      word(q('.rb-three'),d.tip);
      word(q('.rb-gives'),d.gives);word(q('.rb-time'),d.time);
      const look=q('.rb-look'),shown=look.querySelector('img');look.hidden=!d.look;
      if(d.look&&shown.getAttribute('src')!==d.look){shown.alt=d.name+' costume. '+d.gives;shown.src=d.look;}
      word(q('.rb-power'),d.power);
      word(q('.rb-copy strong'),d.hold?d.ends:d.cast==='void'?'Hold & join':'Charge & release');
      word(tips,d.hold?d.how:'Trace here to practice');delete tips.dataset.state;
      dlg.dataset.hold=d.hold?'yes':'no';steps.dataset.step='-1';
      steps.innerHTML=(d.steps||STEPS).map((s,n)=>'<div><b>'+(n+1)+'</b> '+s+'</div>').join('');
      if(current)sync(current);
      dlg.style.setProperty('--trace',String(d.points.reduce((sum,[x,y],n,all)=>n?sum+Math.hypot(x-all[n-1][0],y-all[n-1][1]):0,0)));
      svg.setAttribute('aria-label',d.name+' · '+d.label+'. '+d.tip+' Practice only.');
      dash.setAttribute('d',route);pin(start,{x:d.points[0][0],y:d.points[0][1]});
      const length=dash.getTotalLength();
      for(const p of demo){p.setAttribute('d',route);p.style.strokeDasharray=String(length);}
      // The finished line, in case the moving lesson cannot run.
      for(const p of demo)p.style.strokeDashoffset='0';
      pin(dot,dash.getPointAtLength(length));lit(-1);
      if(lesson){dlg.dataset.lesson='yes';lesson.show(d,lit);}
    }
    function add(e){
      if(!user||user.id!==e.pointerId)return;
      const trans=svg.getScreenCTM();
      if(!trans||user.pts.length>=420){user.out=true;return;}
      const {x,y}=new root.DOMPoint(e.clientX,e.clientY).matrixTransform(trans.inverse());
      if(x<0||y<0||x>210||y>192){user.out=true;return;}
      const last=user.pts.at(-1);
      if(last&&Math.hypot(x-last.x,y-last.y)<1.25)return;
      user.pts.push({x,y});
      user.path+=(last?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
      pin(dot,{x,y});
      for(const p of demo){p.style.strokeDasharray='none';p.style.strokeDashoffset='0';p.setAttribute('d',user.path);}
    }
    function finish(e){
      if(!user||user.id!==e.pointerId)return;
      const ok=e.type==='pointerup';
      if(ok)add(e);
      const recognized=ok&&!user.out&&judge(chosen,user.pts);
      tips.dataset.state=recognized?'good':'try';
      word(tips,recognized?'Matched · practice only':'Try again from the dot');
      user=null;
    }
    svg.addEventListener('pointerdown',e=>{
      if(!dlg.open||user||pages[chosen].hold||!e.isPrimary||e.button!==0)return;
      e.preventDefault();svg.setPointerCapture(e.pointerId);stop();
      delete steps.dataset.step;
      user={id:e.pointerId,pts:[],out:false,path:''};
      word(tips,'Practice only');delete tips.dataset.state;add(e);
    });
    // Chromium can merge many samples between paints while rendering a portrait.
    // Keep corners, especially the middle reversal of a quick bolt.
    const move=e=>{
      if(!user||e.pointerId!==user.id)return;
      const samples=e.getCoalescedEvents?.()||[];
      for(const p of samples)add(p);
      add(e);
    };
    svg.addEventListener('pointermove',move);
    dlg.addEventListener('keydown',e=>{
      // The old Show tab uses Escape and F9. Keep dialog keys in the dialog.
      e.stopPropagation();
      if(e.key==='Escape'||e.code==='Escape'){e.preventDefault();dlg.close();}
    });
    dlg.addEventListener('keyup',e=>e.stopPropagation());
    for(const type of ['pointercancel','pointerup','lostpointercapture'])svg.addEventListener(type,finish);
    keys.forEach((key,i)=>key.addEventListener('click',()=>replay(i)));
    q('.rb-replay').addEventListener('click',()=>replay(chosen));
    q('.rb-close').addEventListener('click',()=>dlg.close());
    dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});
    dlg.addEventListener('close',()=>{stop();user=null;trigger.setAttribute('aria-expanded','false');});
    q('.rb-gesture').addEventListener('click',()=>{dlg.close();fx.querySelector('.pp-signal')?.click();});
    castNow.addEventListener('click',e=>{
      if(!e.isTrusted||castNow.disabled||!current?.v)return;
      const kind=pages[chosen].cast,now=current.active;
      // Pressing the spell that is already running stops it, by its own number, so a late press never starts it
      // again. The book stays open so the change is seen.
      if(running(now)===kind){end(current.v,now.token);castNow.disabled=true;stopping=wall();return;}
      if(play(current.v,kind,turnOn)){castNow.disabled=true;dlg.close();}
    });
    keep.addEventListener('click',e=>{
      if(e.isTrusted&&!keep.disabled&&current?.v&&keepRoom(current.v)){keep.disabled=true;word(note,saving({state:'waiting'}));}
    });
    function turnOn(){
      const flow=desk.querySelector('.rd-short [data-do="flow"]');
      if(!flow||flow.disabled)return false;flow.click();return true;
    }
    enable.addEventListener('click',()=>{
      if(!current||enable.disabled||enable.hidden)return;
      if(turnOn()){enable.disabled=true;word(status,'Checking hands…');}
    });
    function sync(state){
      current=state;
      const {mode,active,readout,on,pending,available}=state;
      const has=valid(active);
      const pen=active?.kind==='drawing';
      const pointing=active?.kind==='pointing';
      const live=on&&!pending&&['flow','fire','space'].includes(mode)&&available;
      const flag=trigger.querySelector('.rb-brief');
      const s=has?title(active)+(lasting(active.kind)?' on':' · '+active.seconds+'s'):quiet(active)?quiet(active):live&&['1 hand','2 hands'].includes(readout)?'Ready':'Learn';
      if(flag)word(flag,s);
      const key=has?active.kind:pen||pointing||quiet(active)?'draw':'';
      if(trigger.dataset.now!==key)trigger.dataset.now=key;
      if(!dlg.open)return;
      if(desk.hidden||desk.dataset.page!=='perform'){dlg.close();return;}
      const off=mode==='off';
      const d=pages[chosen],face=state.room;
      // A clean Face Cam vanish needs the saved room, so that comes first.
      const roomed=d.cast!=='vanish'||!face||face.state==='saved';
      const ready=on&&!pending&&available&&(live||off),now=running(active),same=now===d.cast,told=d.hold&&same?guide(active):null;
      if(!now)stopping=-Infinity;
      const halting=same&&wall()-stopping<2200;
      castNow.disabled=!state.v||active?.kind==='vanish'&&active.step==='home'||(same?halting:!ready||!roomed);
      castNow.dataset.act=same?'stop':'cast';
      word(castNow,same?(d.cast==='vanish'?'Come back':halting?'Stopping':'Stop'):'Cast now');
      castNow.title=same?'':!ready?'Start your portrait first.':roomed?'':'Save your empty room first.';
      // One card says On. Both Fire drawings are the same spell.
      const marked=now?pageOf(now):-1;
      keys.forEach((key,i)=>{const is=i===marked;if(key.dataset.running!==(is?'yes':'no'))key.dataset.running=is?'yes':'no';});
      keep.hidden=d.cast!=='vanish'||!face;
      if(face){keep.disabled=!live||same||face.state==='waiting';keep.dataset.first=String(!roomed);word(keep,face.state==='saved'?'New picture':face.state==='waiting'?'Saving…':'Save empty room');}
      word(note,same&&!d.hold?d.name+' is on for '+active.seconds+' more seconds. Press Stop to end it now.':now&&!same?pages[pageOf(now)].name+' is on. Casting '+d.name+' ends it.':!d.hold?'Lasts a minute. Press it again to stop early.':told?told.text:d.cast!=='vanish'?'Press Stop or End when you are done.':!face?'Heroes and masks vanish cleanly. Face Cam needs one saved picture of your empty room.':saving(face));
      if(told){guided=true;const at=String(told.page);if(steps.dataset.step!==at)steps.dataset.step=at;}
      else if(guided){guided=false;steps.dataset.step='-1';}
      enable.hidden=!off||!on||pending||has;
      enable.disabled=!off||!available||pending||!on;
      word(status,has?title(active)+(lasting(active.kind)?' is on':' active · '+active.seconds+'s remaining'):!on?'Start your portrait to draw on camera.':pending?'Waiting for the portrait.':off?'Hand effects are off. Cast now turns them on.':!available?'Hand effects paused. Check hands.':said()&&!pen&&!pointing&&!now?'Last try. '+said():readout==='No hand'?'Show your index finger to the camera.':pointing?(active.ready===true?'Ready. Draw now, take your time.':'Keep pointing. Almost ready.'):['Hold wings','Vanished'].includes(readout)?readout:readout==='Drawing'?'Drawing on camera':readout==='Holding'?'Release your Mochi to draw.':readout==='Dancing'?'Finish the dance to draw.':'Camera · '+readout);
    }
    trigger.addEventListener('click',()=>{
      if(dlg.open||desk.hidden||desk.dataset.page!=='perform')return;
      dlg.showModal();trigger.setAttribute('aria-expanded','true');
      // Open on the spell that is running, so Stop is one press away.
      const now=running(current?.active);if(now)chosen=pageOf(now);
      dlg.scrollTop=0;replay(chosen);if(current)sync(current);
    });
    return {sync,dialog:dlg,colors:[]};
  }
  return Object.freeze({fields,paint,bindBook,judge,patterns,pages,cast,play,end,flush,guide,saving,keepRoom,reason});
});