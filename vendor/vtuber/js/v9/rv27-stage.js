// Always on the viewer's side of the mirror. Render static cards once, animate only live actions.
(function(root){
  'use strict';
  const R=root.RV27Review;
  if(!R||!root.document)return;
  const c=document.createElement('canvas'),g=c.getContext('2d');
  if(!g)return;
  c.id='rvBroadcast';c.setAttribute('aria-hidden','true');
  c.style.cssText='position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(100vw,56.25vh);height:min(100vh,177.7778vw);z-index:5;pointer-events:none;display:none';
  document.body.appendChild(c);
  const warm='#fff6ef',gold='#ffcc7c',silver='#e7ddd6',red='#ff3249';
  const clamp=t=>Math.min(1,Math.max(0,t)),ease=t=>1-Math.pow(1-clamp(t),3);
  let on=false,opening=false,fight='',card=null,n=0,items=[],roster=[],timer=0,frame=0,turn=0,started=-10000;
  let faceCam=false,groupCam=false,hostOn=false,hostTimer=0;      // FIX-F: a 3D / classic host's boss fight (js/host28/host-boss.js) feeds status() too
  const visible=()=>on;
  let hudBusy=false,hudRankOnly=false,sign=null,overlay=null,requestedSign=null,guideY=R.LIVE.top,cannon='';
  // WATCH PARTY (Dec 25): the host stands small in the corner and a playing film owns the top of the picture. Every card, bar and
  // name here finds its place as before, with the film's room taken. The change of places happens unseen, in a short fade.
  let film=null,filmFade=0,tight=false;      // tight: a grade fills the room under the film, so the gifter's name stands beside the small host
  const party=()=>root.RVWatchParty?.stage;
  const slots=(a,b)=>film?root.RVWatchParty.filmSlots(film,a,b):[a,b];
  // A mask reads its head from its own canvas, which already stands small in the corner: [x, eye, w, h, crown] back to full size.
  const shrunk=()=>{const m=faceCam?null:root.document?.getElementById?.('maskc');if(m?.style?.display!=='block')return 1;
    const k=m.getBoundingClientRect().width/m.clientWidth;return k>.1&&k<.99?k:1;};
  const aside=()=>{const l=root.document?.documentElement?.classList;return !!(l?.contains('rc-aside')||l?.contains('rc-back2'));};      // the roll call board's own small window
  // Face Cam: the camera picture on this page goes small with the film (js/v9/camera-view.js). A camera that OBS shows under this page cannot.
  const camFilm=()=>{try{return root.RVCameraView?.film?.()||null}catch{return null}};
  const grown=a=>{
    if(faceCam){
      const f=camFilm();if(!f)return a;
      const W=root.innerWidth,H=root.innerHeight,u=Math.min(W/720,H/1280)||1,ox=(W/u-720)/2,oy=(H/u-1280)/2,X=n=>(ox+n-f.x*W/u)/f.s-ox,Y=n=>(oy+n-f.y*H/u)/f.s-oy;
      return [X(a[0]),Y(a[1]),a[2]/f.s,a[3]/f.s,Y(a[4])];
    }
    const k=shrunk();if(k===1)return a;
    const W=root.innerWidth,H=root.innerHeight,u=Math.min(W/720,H/1280)||1,ox=(W/u-720)/2,oy=(H/u-1280)/2;
    return [(ox+a[0])/k-ox,(oy+a[1])/k-oy,a[2]/k,a[3]/k,(oy+a[4])/k-oy];
  };
  const small=h=>{if(faceCam&&!camFilm())return h;try{return party()?.host?.(h)||h}catch{return h}};
  const watched=()=>{if(faceCam&&!camFilm())return false;try{return party()?.status?.()?.on===true}catch{return false}};
  function filmTurn(){
    let next=null;try{next=party()?.film?.()||null}catch{/* no film */}
    if(!!next===!!film){if(filmFade){clearTimeout(filmFade);filmFade=0;c.style.opacity='1'}return;}
    if(filmFade)return;
    c.style.transition='opacity .22s';c.style.opacity='0';
    // The host glides to the corner for about a second and back in .6 s: nothing stands on a face meanwhile.
    let wait=reducedMotion?.matches?0:230;
    try{const s=party().status();wait=Math.max(wait,(s.on?1080:640)-(Date.now()-s.since))}catch{/* no film screen */}
    filmFade=setTimeout(()=>{
      filmFade=0;let v=null;try{v=party()?.film?.()||null}catch{/* it ended */}
      film=v;artistSlot=null;c.style.opacity='1';queue();
    },wait);
  }
  // The Link QR card (js/v9/rollcall-board.js) finds its own place: what stands on the picture now, in 720 x 1280.
  let linkCard=null;
  // The bars of a fight on Face Cam are drawn on the camera's own layer (js/v9/boss-cam.js).
  const camBars=()=>{try{return faceCam&&fight?root.VTBossCam?.plate?.()||null:null}catch{return null}};
  function linkRoom(){
    const taken=[];
    if(!visible())return {face:null,taken};
    for(const r of slots(requestedSign,overlay))if(r?.w>0&&r.h>0)taken.push({x:r.x/1.5,y:r.y/1.5,w:r.w/1.5,h:r.h/1.5});
    if(film&&!(faceCam&&!camFilm()))taken.push({x:0,y:482,w:304,h:510});      // the small host's own window
    const boss=root.RVHostBoss,bars=boss?.plate?.(),own=camBars();
    if(own)taken.push(own);
    else if(bars)taken.push(film?{x:.4*bars.x+11,y:.4*bars.y+474,w:.4*bars.w,h:.4*bars.h}:bars);else if(hudBusy||fight)taken.push(film&&!faceCam?{x:304,y:488,w:316,h:106}:{x:20,y:155,w:624,h:fight&&!faceCam?198:118});
    if(hint&&hintAt)taken.push(hintAt);
    if(copyHeight&&textTop!==null)taken.push({x:44,y:textTop,w:573,h:artistSlot?.sz||copyHeight});
    const gold=root.RVGolden?.active?.()&&root.RVGolden.rect?.();if(gold)taken.push(gold);
    return {face:faceCam?{...currentFocus(),real:true}:currentFocus(),taken};
  }
  const textBusy=()=>!!(opening||fight||hudBusy||['call','grade','reveal'].includes(card?.step));
  const reserve=()=>!!(visible()&&(textBusy()||items.length||activeShow||root.RVReviewMoments?.active()));
  // Gifts still own their effects and the names row. They already place their
  // credits around branding and must never keep a sign hidden in a busy room.
  // Sign positions use 1080 x 1920. The stage paints in 720 x 1280.
  function overlapsSign(r,b){
    return !!(r&&b&&r.w>0&&r.h>0&&b.w>0&&b.h>0&&
      r.x<1.5*(b.x+b.w)&&r.x+r.w>1.5*b.x&&r.y<1.5*(b.y+b.h)&&r.y+r.h>1.5*b.y);
  }
  function signReason(rect){
    if(!visible())return '';
    if(opening)return 'countdown';
    if(fight)return 'boss';
    if(!rect)return '';
    const review=root.RVReviewMoments;
    const plate=review?.rect?.();
    if(overlapsSign(rect,plate)){
      const kind=review.status?.()?.kind;
      return ['award','gold','badge'].includes(kind)?'celebration':'review';
    }
    // The artist card has priority if it cannot fit beside the face and sign.
    // Test its actual row, including the scaled version used at high zoom.
    if(!plate&&!hudBusy&&copyHeight&&['call','grade','reveal'].includes(card?.step)){
      if(textTop===null){
        // Do not remove branding if the face and the other overlay alone
        // block the panel. Giving up the sign space must actually help.
        if(sign&&latestFace&&artistRow(latestFace,copyHeight,null,null))return card.step;
      }else{
        const z=artistSlot?.z||1,credit=card.step==='grade'&&copyHeight>124?66:0;
        if(overlapsSign(rect,{x:330-286*z,y:textTop+credit,w:572*z,h:(artistSlot?.sz||copyHeight)-credit}))return card.step;
      }
    }
    const song=root.RVSongHype;
    if(overlapsSign(rect,song?.occupiedBox?.())){
      return song.isVoting?.()?'vote':song.flaring?.()?'rank':'hype';
    }
    return '';
  }
  // Only the highest-priority copy claims this strip. Changes redraw even
  // when an otherwise static guide has no animation frame pending.
  function positionGuide(head){
    const y=R.guideRow(...slots(sign,overlay),head);
    if(y===guideY)return;
    guideY=y;queue();
  }
  function occupy(kind,next,strip,requested=next){
    if(kind==='hud'){
      const rank=!!(next&&strip);
      if(!!next===hudBusy&&rank===hudRankOnly)return;
      hudBusy=!!next;hudRankOnly=rank;
    }
    else {
      if(sign===next && overlay===strip && requestedSign===requested)return;
      sign=next;overlay=strip;requestedSign=requested;positionGuide(currentFocus());
      if(root.RVSongHype?.layoutChanged?.(null,...slots(requestedSign,overlay))||root.RVTimerStage?.active()||root.RVReviewMoments?.pending())queue();
      if(copyHeight&&(latestFace||copyRow(currentFocus(),copyHeight)!==textTop))queue();
      return;
    }
    queue();
  }
  function cannonLabel(s){
    if(cannon===s)return;
    cannon=s;queue();
  }
  const policy=()=>R.policy(card?.step,fight==='intro'||fight==='fight');
  const pos=(x,y)=>g.translate(x,y);
  function paintShape(fill,points,stroke='',size=1){
    g.fillStyle=fill;g.beginPath();g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();g.fill();
    if(stroke){g.lineWidth=size;g.strokeStyle=stroke;g.stroke();}
  }
  function box(x,y,w,h,cut=14,light=false){
    const theme=root.RVColours?.panels?.(),c=theme&&theme!=='crimson'&&root.RVColours?.palettes?.[theme];
    const bg=g.createLinearGradient(x,y,x+w,y+h),edge=g.createLinearGradient(x,y,x+w,y+h);
    if(c){
      bg.addColorStop(0,(light?c[7]:c[5])+'f7');bg.addColorStop(.52,c[4]+'fa');bg.addColorStop(1,c[5]+'f2');
      edge.addColorStop(0,c[1]);edge.addColorStop(.36,c[6]);edge.addColorStop(.69,c[6]);edge.addColorStop(1,c[2]);
    }else{
      bg.addColorStop(0,light?'#930e26f7':'#250f11f5');bg.addColorStop(.52,'#120b0afa');bg.addColorStop(1,'#170f0ef1');
      edge.addColorStop(0,light?'#ffb03f':'#e84947');edge.addColorStop(.28,'#734444');edge.addColorStop(.65,'#574a44');edge.addColorStop(1,'#a48673');
    }
    paintShape(bg,[x+cut,y,x+w,y,x+w,y+h-cut,x+w-cut,y+h,x,y+h,x,y+cut],edge,1.4);
    paintShape(c?c[light?2:1]:light?gold:red,[x-1,y+cut,x+cut,y-1,x+cut+9,y-1,x+5,y+cut+4,x+5,y+h*.68,x-1,y+h*.68]);
  }
  function text(str,x,y,size,width,color=warm,align='left',digit=false,min=16){
    let s=String(str);
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
    function set(){g.font='700 '+size+'px '+(digit?'RVNumber,':'')+'RVLabel,Bahnschrift,Arial,sans-serif';}
    set();
    while(g.measureText(s).width>width && size>min){size--;set();}
    if(g.measureText(s).width>width){
      const letters=Array.from(s);
      while(letters.length&&g.measureText(letters.join('')+'…').width>width)letters.pop();
      s=letters.join('')+'…';
    }
    g.fillText(s,x,y,width);
  }
  function radial(x,y,w,h,colours) {
    g.save();pos(x,y);g.scale(w,h);
    const grad=g.createRadialGradient(0,0,0,0,0,1);
    for(let i=0;i<colours.length;i++)grad.addColorStop(i/(colours.length-1),colours[i]);
    g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
  }
  function gem(x,y,k){
    g.save();pos(x,y);g.scale(k,k);
    paintShape('#b01624',[-15,-4,0,-16,15,-4,0,16],'#ff9658',1);
    paintShape(gold,[-15,-4,0,-16,-5,-3,0,16]);
    paintShape('#ff4a2a',[-5,-3,0,-16,7,-3,0,16]);
    paintShape(warm,[-5,-3,0,-16,2,-3,0,9]);
    paintShape('#f08431',[7,-3,15,-4,0,16]);
    g.restore();
  }
  const fx=root.RVGiftFX?.create({g,radial,gem,queue});
  const sky=R.arrivals();
  let latestFace=null,artistSlot=null;
  let aim=null,activeShow=null,focus=null,heart=null,enabledSound=true;
  // Read only the effects actually playing. Nothing here dispatches a gift,
  // decides who got credit, or starts a second missile or comet.
  let performer='',since=0,cannonAt=-Infinity,cannonPower=0;
  function cannonContact(id,tier){
    if(!performer||performer!==id)return;
    const t=performance.now();
    // A volley still shows every projectile. Give the eyes time to reopen.
    if(t-cannonAt<430)return;
    cannonAt=t;cannonPower=.58+.24*clamp(((Number(tier)||1)-1)/4);
  }
  function hostReaction(id,t,prior){
    if(!performer||performer!==id||!on||opening)return prior;
    if(!activeShow&&!heart&&t-cannonAt>=230)return prior;
    const shot=(t-cannonAt)*.001;
    const hit=cannonPower*ease(shot/.04)*ease((.23-shot)/.19);
    const shower=heart&&heart.t>=since?(t-heart.t)*.001:-1;
    const joy=ease((shower-.12)/.48)*ease((2.36-shower)/1.16);
    // The queue starts a fresh five-second descent for each sender. Follow
    // its displayed clock through pauses, including when sounds are muted.
    const age=activeShow?.age??-1,impact=age-5;
    const brace=ease((age-3.54)/1.4)*ease((5.07-age)/.11);
    const wince=ease(impact/.044)*ease((.214-impact)/.17);
    const shock=ease((impact-.134)/.19)*ease((1.42-impact)/.79);
    if(!(hit||joy||brace||wince||shock))return prior;
    const surprise=Math.max(brace,wince,shock,hit);
    return {...prior,stage:true,joy:joy*(1-surprise),
      brace:Math.max(prior?.brace||0,brace),shock:Math.max(prior?.shock||0,shock),
      flinch:Math.max(prior?.flinch||0,hit,wince),
      knock:Math.max(prior?.knock||0,2.9*hit,4.3*wince)};
  }
  // Track the native face exactly while keeping copy in a stable row. The
  // 185px UI limit belongs to text, never to the eyes or the comet itself.
  let textTop=R.LIVE.top,copyHeight=0;
  // Classic review prompts use a separate canvas from website moments.
  // Use the same safe vertical bands, including the 10 px entrance motion.
  function artistRow(head,h,last,branding=sign){
    const top=198,bottom=789;
    const avoid=[[head.eye-.46*head.faceH-10,head.eye+.68*head.faceH+13]];
    for(const r of slots(branding,overlay)){
      if(r&&r.w>0&&r.h>0&&r.x<936&&r.x+r.w>54)avoid.push([r.y/1.5-9,(r.y+r.h)/1.5+9]);
    }
    const credit=card.step==='grade'&&h>124?66:0;
    const fits=(y,sz)=>y>=top && y+sz<=bottom &&
      avoid.every(([a,b])=>y>=b || y+sz+10<=a);
    if(last && last.h===h && fits(last.y,last.sz))return last;
    // In a high seated crop, keep verdict, artist and feedback on one
    // legible panel, instead of dropping the verdict or putting it over a mouth.
    for(const compact of h>200?[false,true]:[false]){
      for(const z of [1,.91,.82,.74,.66,.58]){
        const sz=Math.ceil(credit+((compact?145:h)-credit)*z);
        for(const y of [bottom-sz,top,...avoid.flatMap(([a,b])=>[Math.ceil(b),Math.floor(a-sz-10)])]){
          if(fits(y,sz))return {y,z,h,compact,sz};
        }
      }
    }
    return null;
  }
  function copyRow(head,h){
    const first=R.LIVE.top,last=(film?789:R.LIVE.bottom)-h;
    if(!head||!h)return first;
    const radius=Math.max(19,head.faceH);
    const hi=head.eye-.71*radius-9,lo=head.eye+1.02*radius+9;
    const reserved=slots(sign,overlay).filter(r=>r&&r.x<936&&r.x+r.w>54)
      .map(r=>[r.y/1.5-8,(r.y+r.h)/1.5+8]);
    const clear=y=>y>=first&&y<=last&&reserved.every(([a,b])=>y>=b||y+h<=a);
    // Use discrete positions so nodding through a verse cannot move a
    // title a pixel at a time. Keep a previously clear row while it fits.
    const rows=[first,340,425,last,...reserved.map(([,b])=>Math.ceil(b))];
    const free=y=>y>=first&&y<=last&&(y+h<=hi||y>=lo);
    if(free(first)&&clear(first)&&hi>first+h+23)return first;
    if(free(textTop)&&clear(textTop))return textTop;
    if(lo<=last)rows.push(Math.ceil(lo));
    if(film)rows.sort((a,b)=>a-b);      // the row right under the film first
    for(const y of rows)if(free(y)&&clear(y))return y;
    // No safe slot on the portrait. Keep the host's placement and the
    // actual gift animation. Only a mandatory artist card takes precedence.
    if(!['call','grade','reveal'].includes(card?.step))return null;
    for(const y of rows)if(free(y))return y;
    // At extreme zoom leave the largest possible opening over the eyes.
    return head.eye-first>=R.LIVE.bottom-head.eye?first:last;
  }
  // Private placement advice, using the current projected eyes. Missing
  // tracking has no warning. Do not treat the estimated fallback as a face.
  function coversFace(rect){
    if(!on||!rect||!aim||performance.now()-aim.at>450||opening)return false;
    const half=.62*aim.faceW,top=aim.eye-.21*aim.faceH,bottom=aim.eye+.57*aim.faceH;
    return rect.x<1.5*(aim.x+half)&&rect.x+rect.w>1.5*(aim.x-half)&&
      rect.y<1.5*bottom&&rect.y+rect.h>1.5*top;
  }
  // Low-priority audience copy has no claim on the host's sign. Work in
  // stage pixels, leaving the header, controls, chat and the face clear.
  // head, when given, is the asker's own measured [top,bottom] of the host's head.
  function audienceRow(height,receipt=false,ceiling=788,previous=null,head=null){
    if(!visible()||reserve()||card?.step==='review'||root.RVTimerStage?.active?.()||
       root.RVReviewMoments?.pending?.()||root.document?.hidden)return null;
    const fresh=h=>h&&performance.now()-h.at<450;
    if(!head&&faceCam&&!groupCam&&(!fresh(latestFace)||!root.RVRealCamera?.tracking?.()))return null;
    const bottom=Math.min(788,ceiling)-height,avoid=head?[head]:[];
    // GROUP CAMERA: no face is known, so the words keep off the framed picture, or off the upper half of a full one.
    if(!head&&groupCam){const p=root.RVCameraView?.status?.()?.panel;avoid.push(p?[p.y*1280/p.H-8,(p.y+p.h)*1280/p.H+8]:[190,620]);}
    if(!head)for(const h of [fresh(latestFace)&&latestFace,fresh(aim)?aim:currentFocus()]){
      if(h&&h.x+h.faceW>32&&h.x-h.faceW<624)avoid.push([
        performer==='hatter15'?0:h.eye-.52*h.faceH-10,h.eye+.84*h.faceH+10]);
    }
    const block=(r,k=1)=>{
      if(r?.w>0&&r.h>0&&r.x<624*k&&r.x+r.w>32*k)avoid.push([r.y/k-9,(r.y+r.h)/k+9]);
    };
    for(const r of [requestedSign,...(root.RVWatchParty?.stage?.slots?.(sign,overlay)||[sign,overlay])])block(r,1.5);
    if(receipt)block(root.RVSongHype?.occupiedBox?.());
    const fits=y=>Number.isFinite(y)&&y>=198&&y<=bottom&&
      avoid.every(([a,b])=>y+height+8<=a||y>=b);
    if(fits(previous))return previous;
    const choices=[198,bottom,...avoid.flatMap(([a,b])=>[Math.floor(a-8-height),Math.ceil(b)])];
    return choices.filter(fits).sort((a,b)=>receipt?b-a:a-b)[0]??null;
  }
  // Both effects are drawn here for all live performers. The separate
  // missile renderer can fail independently and is never advertised.
  function giftAvailable(key){
    return !!(visible()&&fx?.draw&&R.CUES?.[key]&&['heart','galaxy'].includes(key)&&!opening&&!fight);
  }
  function target(x,y,w,h,crown,rig){
    if(![x,y,w,h,crown].every(Number.isFinite))return;
    const little=watched();
    if(little||aside())[x,y,w,h,crown]=grown([x,y,w,h,crown]);
    let next=rig ? {
      rig:true,x,eye:y,y:crown,faceW:w,faceH:h,
      topX:rig.topX,tilt:rig.tilt,
      zoom:Math.max(.70,Math.min(1.26,.52+.48*w/162))
    } : {x:Math.max(110,Math.min(610,x)),eye:y,
      y:Math.max(185,Math.min(Math.min(765,y-84),crown)),faceW:Math.min(275,Math.max(85,w)),faceH:Math.min(312,Math.max(115,h)),
      zoom:Math.max(.81,Math.min(1.23,w/162))};
    if(little)next={...small(next),zoom:.7};
    const now=performance.now();
    // Animated props may lag the head. Card clearance uses only this frame's
    // measurement so a fast nod cannot outrun the space left for the mouth.
    latestFace=rig?null:{...next,at:now,measured:true};
    if(!rig&&aim&&!aim.rig&&now-aim.at<330){
      const k=1-Math.exp(-Math.max(1,now-aim.at)/97);
      for(const a in next)next[a]=aim[a]+k*(next[a]-aim[a]);
    }
    next.at=now;aim=next;
    if(visible()){
      positionGuide(aim);
      if(copyHeight&&latestFace&&['call','grade','reveal'].includes(card?.step)){
        const slot=artistRow(latestFace,copyHeight,artistSlot);
        if(slot!==artistSlot || (slot?.y??null)!==textTop)queue();
      }else if(copyHeight&&copyRow(aim,copyHeight)!==textTop)queue();
      if(root.RVSongHype?.layoutChanged?.(aim)||root.RVTimerStage?.layoutChanged(aim)||root.RVReviewMoments?.pending())queue();
    }
  }
  function pin(y,named,current){
    const x=44,ww=573;
    box(x,y,ww,48,9);
    const active=current?.key;
    const defs=[['rose',0,60,163,'Missile'],['heart',1,223,164,'Shower'],['galaxy',2,387,143,'Comet']];
    for(const [key,i,left,w,word] of defs){
      if(active===key){
        g.fillStyle='#93232383';g.fillRect(left-4,y+3,w-6,42);
        g.fillStyle='#ffc36d';g.fillRect(left,y+43,w-14,2.2);
      }
      if(fx)fx.sprite(i,left+17,y+24,42);else gem(left+17,y+24,.8);
      text(word,left+42,y+25,22,w-53,active===key?gold:warm);
    }
    if(named){
      g.fillStyle='#7e5544';g.fillRect(528,y+9,1,30);
      text(n>9999?'9999+':String(n).padStart(2,'0'),570,y+25,23,65,gold,'center',true,14);
    }else gem(570,y+24,.73);
  }
  function mean(r,x,y){
    text(r.mean===null?'—':r.mean.toFixed(1),x,y,47,106,warm,'left',true);
    if(r.mean!==null)text('/ 10',x+98,y+6,22,57,'#d1bbb1','left',true);
  }
  // What the hands can do in a fight, said once, for seven seconds, in the free band under the chin or over the hair.
  let hint=0,hintAt=null,handMoves=true;
  // In a fight the launcher answers every gift; under it stands who fired it and with what, large, for four seconds.
  let shots=[];
  const comets=new Map();      // gift combos whose Galaxy already flies or waits: one comet a combo
  const SHOT=4200;
  function drawShots(now){
    if(fight!=='fight'||opening)shots=[];
    shots=shots.filter(s=>now-s.t<SHOT);
    shots.forEach((s,i)=>{
      const t=now-s.t,a=clamp((now-s.born)/140)*clamp((SHOT-t)/350),still=reducedMotion?.matches,k=still?1:ease((now-s.born)/260);
      const x=214,w=396,h=62,y=706-(shots.length-1-i)*68;      // right of the launcher, under his chin
      if(slots(sign,overlay).some(r=>r&&r.w>0&&r.h>0&&r.y/1.5<y+h&&(r.y+r.h)/1.5>y))return;
      g.save();g.globalAlpha=a;g.translate(-60*(1-k),0);
      box(x,y,w,h,14,true);
      const cx=x+37,cy=y+h/2;
      if(s.key==='missile'||!fx)gem(cx,cy,1);else fx.sprite(R.CUES[s.key].sprite,cx,cy,60);
      text(s.name+(s.count>1?'   \u00d7'+s.count:''),x+74,y+22,29,w-88,warm,'left',false,19);
      text('fires with '+s.gift,x+74,y+47,20,w-88,gold,'left',false,16);
      g.restore();
    });
    return shots.length>0;
  }
  const HINT=7000;
  function drawHint(now){
    if(!hint)return;
    const t=now-hint;
    if(t>HINT||fight!=='fight'||opening||!handMoves){hint=0;return;}
    if(root.VTRollcall?.boardUp?.()){hintAt=null;return;}      // the board is glass over a camera: names first
    const f=focus||currentFocus(),chin=f.eye+.68*f.faceH+16,h=74;
    const strips=slots(sign,overlay).filter(r=>r&&r.w>0&&r.h>0).map(r=>[r.y/1.5-8,(r.y+r.h)/1.5+8]);
    // the lowest free row first: the bars own the picture over the head
    const free=y=>y>=198&&y+h<=800&&(y>=chin||y+h<=f.eye-.78*f.faceH-150)&&strips.every(([a,b])=>y>=b||y+h<=a);
    const y=[722,680,640,600,560,520,chin].find(free);
    hintAt=null;if(y===undefined)return;
    const a=clamp(t/260)*clamp((HINT-t)/420),x=62,w=536;hintAt={x,y,w,h};
    g.save();g.globalAlpha=a;
    if(!reducedMotion?.matches)g.translate(0,14*(1-ease(t/420)));
    box(x,y,w,h,14);
    text('FAST HAND',x+20,y+23,23,170,gold);text('swats a missile away',x+196,y+23,22,322);
    text('OPEN PALM',x+20,y+53,23,170,gold);text('blasts them all back',x+196,y+53,22,322);
    g.restore();
  }
  const reducedMotion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function soloVerdict(r,y,age){
    // The private show has no chat ballots. Give its verified word a single
    // plate, without implying a badge, a Golden Buzzer or a public score.
    const colours=root.RVColours?.paint?.(root.RVColours?.panels?.());
    const accent=colours?.[1]||red,edge=colours?.[2]||gold;
    const f=reducedMotion?.matches?1:ease(age/920);
    text('TOP 40 · HOST PICK',69,y+24,19,370,edge);
    text(R.GRADES[r.verdict],67,y+72,57,389,warm,'left',false,41);
    text([r.artist,r.title].filter(Boolean).join('   /   '),69,y+121,24,390,silver,'left',false,20);
    g.save();pos(537,y+72);g.rotate((f-1)*1.85);
    radial(0,0,75,71,[accent+'52',accent+'1c','#0c020000']);
    const disc=(radius,fill,stroke,width=1)=>{
      g.beginPath();g.arc(0,0,radius,0,2*Math.PI);
      if(fill){g.fillStyle=fill;g.fill();}
      if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
    };
    const vinyl=g.createConicGradient(-.38,0,0);
    ['#09070d','#38323a','#0a090e','#141319','#09070d','#514858','#0a090e','#141319','#09070d']
      .forEach((tone,i)=>vinyl.addColorStop(i/8,tone));
    disc(57,vinyl,edge,1.3);
    for(let r=32;r<56;r+=3)disc(r,'','#fffbf328',.65);
    disc(29,'#190e15',accent,2.2);
    for (let i=0;i<3;i++) {
      g.beginPath();g.ellipse(0,0,23,8,Math.PI*i/3,0,Math.PI*2);
      g.strokeStyle=warm;g.lineWidth=1.45;g.stroke();
    }
    disc(5,accent);
    g.beginPath();g.arc(11,-17,3,0,2*Math.PI);g.fillStyle=edge;g.fill();
    g.restore();
  }
  function showCard(r,age){
    if(!r||textTop===null||fight||hudBusy||!['call','grade','reveal'].includes(r.step))return false;
    const call=r.step==='call',vote=r.step==='grade',keep=r.step==='reveal'&&r.line&&age<5650;
    const y=textTop+(!tight&&vote&&((activeShow&&activeShow.item.named)||items.some(it=>it.named))?66:0);
    const settle=artistSlot?.settle;
    const reveal=settle==null?1:clamp((age-settle)/110);
    g.save();g.globalAlpha=clamp(age/330)*(.24+.76*ease(reveal));pos(0,10*(1-ease(age/450)));
    if(artistSlot&&artistSlot.z<1){
      g.translate(330,y);g.scale(artistSlot.z,artistSlot.z);g.translate(-330,-y);
    }
    if(call){
      box(44,y,572,157,17,true);
      text(r.first?'FIRST TIME ON THE SHOW':'NOW REVIEWING',69,y+29,21,488,gold);
      text(r.artist||r.title,69,y+77,49,515,warm,'left',false,29);
      text(r.artist?r.title:'',69,y+125,29,515,silver,'left',false,20);
    }else if(vote){
      box(44,y,572,124);
      text('CHAT GRADE',68,y+29,21,310,gold);
      text('Type 1–10',68,y+72,41,306);
      text('One vote each',69,y+103,19,300,silver);
      g.fillStyle='#644f43';g.fillRect(383,y+22,1,80);
      mean(r,410,y+59);text(r.votes===0?'Voting open':r.votes+(r.votes===1?' vote':' votes'),411,y+99,20,184,gold);
    }else if(keep&&artistSlot?.compact){
      box(44,y,572,145,16,true);
      text([r.artist,r.title].filter(Boolean).join('   /   ')||'TOP 40',68,y+24,24,514,silver,'left',false,19);
      text(R.GRADES[r.verdict]||'—',68,y+59,36,298,warm,'left',false,24);
      if(Number.isFinite(r.mean))text('CHAT  '+r.mean.toFixed(1)+' / 10',584,y+60,25,198,gold,'right',true);
      const line=r.line.trim(),split=line.length<=39?line.length:line.lastIndexOf(' ',39);
      const n=split<=0?Math.min(39,line.length):split;
      text(line.slice(0,n),68,y+96,23,517,warm,'left',false,19);
      if(line.length>n)text(line.slice(n).trimStart(),68,y+122,23,517,warm,'left',false,19);
    }else{
      box(44,y,572,145,16,true);
      if(typeof root.RVPrivateSongArt==='function'&&r.verdict&&!r.votes&&r.mean===null){
        soloVerdict(r,y,age);
      }else{
        text([r.artist,r.title].filter(Boolean).join('   /   ')||'TOP 40',68,y+27,24,510,silver,'left',false,19);
        text('TOP 40 · HOST PICK',68,y+63,20,260,gold);text('CHAT VOTE',397,y+63,20,195,gold);
        g.fillStyle='#684842';g.fillRect(365,y+56,1,67);
        text(R.GRADES[r.verdict]||'—',68,y+105,43,281,warm,'left',false,26);
        mean(r,397,y+105);
      }
      if(keep){
        g.save();g.globalAlpha*=clamp((age-300)/350)*clamp((5650-age)/350);
        const words=r.line.split(' ');let line='',other='';
        for (const word of words){
          if(other || (line&&line.length+word.length>40))other+=(other?' ':'')+word;
          else line+=(line?' ':'')+word;
        }
        box(44,y+154,572,other?78:54,9);text(line,65,y+27+154,24,524,warm,'left',false,19);
        if(other)text(other,65,y+56+154,23,524,warm,'left',false,18);
        g.restore();
      }
      // One local sweep of gold across the bevel. No screen flash.
      if(age<1100){
        const t=clamp((age-100)/940);
        g.save();g.globalAlpha*=Math.sin(t*Math.PI);
        radial(53+t*548,y+144,98,5,['#fff6cc','#ffbc45af','#ff7b1000']);g.restore();
      }
    }
    g.restore();
    return reveal<1||age<500||r.step==='reveal'&&(age<1100||keep&&age>=5300);
  }
  // Keep one legible band above LIVE comments. The name temporarily takes the
  // place of the gift key. Other sends keep their native moving tags too.
  function credit(now,item,y,index,track,wide=false){
    if(!item?.named)return;
    const label=item.name+(item.count>1?'   ×'+item.count:'');
    const a=track?track.age:(now-item.t)/1000,ttl=track?8.2:R.shownFor(item);
    const x=index===0?44:336,ww=track||wide?573:281;
    g.save();g.globalAlpha=smoothAlpha(a,ttl);
    const won=!!(item.combo&&item.done&&item.count>1&&!track);
    if(item.combo&&!track&&!reducedMotion?.matches){      // the count lands with a small bump, the finish with a bigger one
      const from=won?item.done:item.grew,k=1+(won?.07:.025)*Math.sin(Math.PI*clamp((now-from)/(won?460:220)));
      g.translate(x+ww/2,y+22);g.scale(k,k);g.translate(-x-ww/2,-y-22);
    }
    box(x,y,ww,track?56:44,10,!!track||won);
    const cx=x+(track?30:24),cy=y+(track?28:22);
    if(item.key==='missile'||!fx)gem(cx,cy,.79);
    else fx.sprite(R.CUES[item.key].sprite,cx,cy,track?46:39);
    if(track){
      text(label,x+61,cy,28,303,warm,'left',false,17);
      const remain=5-a;
      const action=remain>0?'GALAXY   '+Math.ceil(remain)+'s':a<5.87?'IMPACT!':'THANK YOU';
      text(action,x+ww-16,cy,22,168,gold,'right',true);
      if(track.waiting&&a>=5.87)text('+'+track.waiting, x+378,cy,19,50,silver,'center',true);
      g.fillStyle=gold;g.fillRect(x+10,y+52,(ww-20)*clamp(a/5),2.7);
     }else if(wide){
      text(label,x+51,cy,25,316,warm,'left',false,18);
      const what=won?'COMBO  ·  THANK YOU':item.key==='heart'?'FINGER HEART  ·  SHOWER':item.key==='rose'?'ROSE  ·  CANNON':(cannon||'MISSILE');
      text(what,x+ww-14,cy,20,188,gold,'right',true,15);
    }else text(label,x+48,cy,23,ww-59,gold,'left',false,17);
    g.restore();
  }
  function smoothAlpha(a,ttl){return clamp(a*6)*clamp((ttl-a)*3);}
  let boom=null;
  function hit(track){
    const u=track.item;
    if(!track.impact||u.hit)return;
    u.hit={...focus};
    root.rv27Trace?.add('gift-fx','galaxy','impact',0,0,u.count);
    if(!enabledSound||policy().quiet||fight||track.age>5.4||typeof Audio==='undefined')return;
    try{
      boom=boom||new Audio('/assets/v9/missiles/sfx/boom-4.mp3');
      boom.volume=.21;boom.currentTime=0;boom.play()?.catch(()=>{});
      root.RVPictureSound?.play('boom-4',{gain:.21});
    }catch{/* The visuals work with no speakers. */}
  }
  function scores(){
    if(!roster.length)return;
    box(44,213,484,245,13);
    text('TONIGHT   /   TOP DAMAGE',65,242,23,432,gold);
    roster.forEach((r,i)=>{
      const y=284+i*37;
      text('0'+(i+1),65,y,22,36,red,'left',true);
      text(r.name,110,y,24,250,warm);
      text((100*r.damage).toFixed(1)+'%',504,y,24,122,silver,'right',true);
    });
  }
  function queue(){
    if(!frame&&visible())frame=requestAnimationFrame(draw);
  }
  function draw(){
    frame=0;clearTimeout(timer);
    if(!visible())return;
    filmTurn();
    const now=performance.now(),p=policy(),age=now-started;
    g.clearRect(0,0,720,1280);
    focus=currentFocus();
    const [signs,strips]=slots(sign,overlay);
    guideY=R.guideRow(signs,strips,focus);
    let spellFrame=false;
    try{
      spellFrame=root.RVSpellStage?.draw?.(g,{t:now/1000,blocked:!!(opening||fight),
        reduced:!!reducedMotion?.matches});
    }catch{/* A missed spell frame must never blank a grade, timer or gift. */}
    activeShow=sky.take(now);
    items=items.filter(it=>now-it.t<R.shownFor(it)*1000);
    if(heart&&now-heart.t>3950)heart=null;
    if(heart)fx?.draw(heart,(now-heart.t)/1000,focus);
    if(activeShow){
      hit(activeShow);
      fx?.draw(activeShow.item,activeShow.age,focus);
    }
    if(activeShow||heart||items.length)fx?.clearFace(focus);
    // The bars of a fight are read at all times: the fireball and the roses pass behind their plate.
    const bars=fight?root.RVHostBoss?.plate?.()||camBars():null;
    if(bars){g.save();g.globalCompositeOperation='destination-out';g.globalAlpha=1;g.fillStyle='#000';g.beginPath();g.roundRect?.(bars.x-2,bars.y-2,bars.w+4,bars.h+4,8);g.fill();g.restore();}
    const regular=items.filter(i=>i.named).slice(-2);
    const named=p.named&&fight!=='credits';
    const cardUp=!fight&&['call','grade','reveal'].includes(card?.step);
    if(fight==='credits')scores();
    const hasCredit=named&&(activeShow?.item.named||regular.length);
    copyHeight=cardUp ? (card.step==='call'?157:card.step==='grade'?(hasCredit?190:124):
      (card.line&&age<5650?232:145)) : hasCredit ?
      (activeShow?.item.named?(regular.length?106:56):44):0;
    const liveHead=aim&&latestFace&&now-latestFace.at<800?latestFace:null;
    if(cardUp && (liveHead||film)){      // under a film every host's card may shrink into the free band
      const prior=artistSlot;
      artistSlot=artistRow(liveHead||focus,copyHeight,prior,signs);
      tight=film&&!artistSlot&&card.step==='grade'&&copyHeight>124;
      if(tight){copyHeight=124;artistSlot=artistRow(liveHead||focus,copyHeight,prior,signs);}
      if(prior&&artistSlot&&Math.abs(prior.y-artistSlot.y)>100&&!reducedMotion?.matches)artistSlot.settle=age;
      textTop=artistSlot?.y??null;
    }else{
      tight=false;artistSlot=null;textTop=copyRow(focus,copyHeight);
    }
    // The Golden Buzzer: light and confetti behind the words, the nearest pieces over them (js/v9/golden-moment.js).
    const golden=root.RVGolden;
    if(golden?.active()&&(fight||opening||!root.RVReviewMoments?.pending()))golden.stop();
    const shower={reduced:!!reducedMotion?.matches,lite:Number(typeof root.RVEase?.step==='function'?root.RVEase.step():root.RVEase?.step)>0};
    golden?.place(faceCam?{...(liveHead||focus),real:true}:liveHead||focus,signs,strips);
    golden?.back(g,liveHead||focus,shower);
    let headline=false;
    if(root.RVReviewMoments?.pending()){
      g.save();
      try{
        headline=root.RVReviewMoments.project(g,{head:film?{...(liveHead||focus),measured:true}:liveHead||focus,sign:signs,overlay:strips,review:card?.step,
          blocked:opening||!!fight||hudBusy||!!root.RVTimerStage?.celebrating?.(),
          occupied:!!(items.length||activeShow||heart)});
      }catch{root.RVReviewMoments.disconnect()}
      finally{g.restore()}
    }
    // The flames of the hype level lie under every card and every name.
    const hypeOff=headline||textBusy()||card?.step==='review';
    let flaming=false;
    if(root.RVSongHype){g.save();try{flaming=root.RVSongHype.flames(g,{blocked:hypeOff})}catch{/* the names go on without them */}finally{g.restore()}}
    const run=!headline&&!opening&&showCard(card,age);
    const y=textTop;
    // Boss and opening graphics own their own copy. Never relocate the host
    // grade or the next artist into the feed to make room for a reaction.
    if(!opening&&!fight&&!hudBusy&&y!==null){
      if(tight){
        g.save();g.translate(262-44*.62,648-y*.62);g.scale(.62,.62);
        if(activeShow?.item.named)credit(now,activeShow.item,y,0,activeShow);
        else if(regular.length)credit(now,regular.at(-1),y,0,null,true);
        g.restore();
      }else if(activeShow && named && activeShow.item.named){
        credit(now,activeShow.item,y,0,activeShow);
        if(!cardUp)regular.forEach((it,i)=>credit(now,it,y+62,i));
      }else if(named&&regular.length){
        regular.forEach((it,i)=>credit(now,it,y,i,null,regular.length===1));
      }else if(!headline&&!root.RVSongHype&&!cardUp&&guideY!==null)pin(guideY,p.named,items.at(-1));
    }
    // A temporary song panel never claims the host's sign slot or the boss
    // HUD. Suppress the old permanent key when the timed guide is available.
    let livePanel=false;
    if(root.RVSongHype){
      g.save();
      try{
        // Reserve the requested spot through temporary fades so the always-on
        // bar and a finishing timer can move aside before the sign comes back.
        livePanel=root.RVSongHype.project(g,{head:focus,film,sign:slots(requestedSign,overlay)[0],overlay:slots(requestedSign,overlay)[1],blocked:hypeOff,
          onlyHype:!headline&&hudRankOnly&&!opening&&!fight&&!cardUp&&card?.step!=='review',
          occupied:!!(items.length||activeShow||heart),
          copy:copyHeight&&y!==null?{x:44,y:textTop,w:573,h:artistSlot?.sz||copyHeight}:linkCard});
      }catch{ /* keep the gift and grade surfaces available */ }
      finally{g.restore()}
    }
    let celebration=false;
    if(root.RVTimerStage){
      g.save();
      try{
        celebration=root.RVTimerStage.project(g,{head:focus,sign:slots(requestedSign,overlay)[0],overlay:slots(requestedSign,overlay)[1],opening:opening||fight==='credits',
          panel:headline&&golden?.rect()||root.RVReviewMoments?.rect?.()||root.RVSongHype?.occupiedBox?.(),
          copy:copyHeight&&y!==null?{x:44,y:textTop,w:573,h:artistSlot?.sz||copyHeight}:null,
          extra:hudBusy||fight?[{x:20,y:155,w:624,h:118},...(linkCard?[linkCard]:[])]:linkCard?[linkCard]:null});
      }finally{g.restore()}
    }
    const raining=golden?.front(g,liveHead||focus,shower);
    drawHint(now);
    if(drawShots(now)||hint)queue();
    if(raining||spellFrame||headline||celebration||livePanel||flaming||run||activeShow||items.length||heart)queue();
    else if(card?.step==='reveal'&&card.line&&age<5300)timer=setTimeout(queue,Math.max(1,5301-age));
  }
  function size(){
    const f=Math.min(1.5,Math.max(1,Math.min(innerWidth/720,innerHeight/1280)*(devicePixelRatio||1)));
    c.width=Math.round(720*f);c.height=Math.round(1280*f);
    g.setTransform(c.width/720,0,0,c.height/1280,0,0);queue();
  }
  function visibility(){
    c.style.display=visible()?'block':'none';
    if(!visible()){
      items=[];heart=null;activeShow=null;copyHeight=0;textTop=R.LIVE.top;clearTimeout(timer);
      if(boom)boom.pause();
      sky.clear();aim=latestFace=artistSlot=null;hudBusy=hudRankOnly=false;sign=overlay=requestedSign=null;guideY=R.LIVE.top;cannon='';fight='';opening=false;
      return;
    }
    if(opening){
      if(boom)boom.pause();
      sky.pause(performance.now());activeShow=null;
    }else sky.resume(performance.now());
    queue();
  }
  let mode='',gainStart=1,gainTarget=1,fadeAt=0;
  const gain=()=>gainStart+(gainTarget-gainStart)*ease((performance.now()-fadeAt)/1100);
  let joinPlates=true;
  // LIGHTER EFFECTS for every host: the button, or a computer that stays behind by itself (js/mochi/crowd-saver.js). The song cards
  // (review-moments.js) and the shower read RVEase.step(); resting Mochis are drawn less often.
  let lightFx=false;
  root.RVEase={step:()=>lightFx||root.RVCrowdSaver?.status?.().wait>=2?1:0};
  function lighter(m){lightFx=m?.lightFx===true;if(root.RVCrowdSaver)root.RVCrowdSaver.light=lightFx;}
  // LIGHTER EFFECTS end
  function avatar(m){
    lighter(m);
    if(joinPlates!==(m?.mochisOn!==false)){joinPlates=!joinPlates;root.RVMochiJoined?.setOn?.(joinPlates);}      // Mochis off: no "joined" plates either
    const oldTheme=root.RVColours?.panels();
    root.RVColours?.stage(m);
    root.RVSpellStage?.configure?.(m);
    root.RVSongHype?.configure(m);
    root.RVReviewMoments?.configure(m);
    root.RVGolden?.configure(m);
    handMoves=(m?.mask?m?.v8:m?.hostV8)?.handMoves!==false;
    const r=R.screen(m?.rvReview),next=m?.on===true;
    if(r?.at!==card?.at||r?.step!==card?.step){
      artistSlot=null;
      started=performance.now()-Math.max(0,Date.now()-(r?.at||Date.now()));
      root.rv27Trace?.add('segment',r?.step||'free','board');
    }
    const nextMode=[!!m?.mask,!!m?.camMode,m?.character,m?.maskStyle].join('|');
    const id=next&&!m.mask&&['cat07','hatter15'].includes(m.character)?m.character:'';
    if(performer!==id){performer=id;since=performance.now();cannonAt=-Infinity;}
    const changed=next!==on||mode!==nextMode||JSON.stringify(r)!==JSON.stringify(card);
    if(mode!==nextMode){aim=latestFace=artistSlot=null;hudBusy=hudRankOnly=false;}
    mode=nextMode;
    on=next;card=r;faceCam=!!(next&&m.mask&&m.camMode);groupCam=faceCam&&m.groupCam===true;
    enabledSound=(m?.mask?m.maskSounds:m?.sounds)!==false;
    // Timer sound has its own switch, independent of gift sounds.
    root.RVTimerStage?.set(m);
    if(oldTheme!==root.RVColours?.panels())queue();
    if(boom&&(!enabledSound||policy().quiet))boom.pause();
    const level=on?({call:.66,listen:.94,grade:.79,review:.54,reveal:.69}[r?.step]||1):1;
    if(level!==gainTarget){gainStart=gain();gainTarget=level;fadeAt=performance.now();}
    // FIX-F (19 Dec): with a host on stage the fight comes from RVHostBoss (polled), so the hype bar, polls, the relay and
    // the gift cards step aside for it exactly as for a Mask fight. Cleared only when the stage or the host/Mask mode changes.
    const nextHost=on&&!m?.mask;
    if(!on||nextHost!==hostOn){fight='';opening=false;}
    hostOn=nextHost;
    if(hostOn&&!hostTimer)hostTimer=setInterval(hostFight,250);
    else if(!hostOn&&hostTimer){clearInterval(hostTimer);hostTimer=0;}
    if(hostOn)hostFight();
    if(changed)visibility();
  }
  function hostFight(){
    // REVIEW-R2 R2-1: a host that stopped stepping (model loading, scene gone) has no live fight; never leave the show silenced.
    const S=root.RVHostBoss?._state,sh=S?.want&&Number.isFinite(S.stepAt)&&performance.now()-S.stepAt<2000?S.show:null;
    apply(sh?sh.state?.bs:null,false,sh?sh.boss:null);
  }
  // The Mask page calls this; with a host up the host's own fight is the truth (a stale Mask state never clears it).
  function status(bs,owns,boss){
    if(hostOn){hostFight();return;}
    apply(bs,owns,boss);
  }
  function apply(bs,owns,boss){
    const phase=bs?.ending?.stage==='credits'?'credits':bs?.phase==='idle'?'':bs?.phase||'';
    if(phase===fight&&!!owns===opening)return;
    const old=fight;fight=phase;opening=!!owns;
    // Once a fight, and never while the host has the hand moves switched off.
    if(phase==='fight'&&old!=='fight'&&!opening&&handMoves)hint=performance.now();
    else if(phase!=='fight')hint=0;
    if(phase==='credits'&&old!==phase)roster=boss?.nightly?.()||[];
    visibility();
  }
  function gift(e){
    if(!on)return false;
    const p=policy(),now=performance.now(),count=R.count(e?.count),key=R.cue(e?.gift),combo=e?.combo||null;
    n+=count;
    const v=root.VTShow?.viewerOf?.(e);
    const name=R.clean(v?.name||e?.name||e?.handle,24)||'viewer';
    const id=v?.id||name;
    const item={key,name,id,count,side:turn++%2,t:now,named:p.named&&(!opening||key==='galaxy')};
    if(fight==='fight'&&!opening&&p.named){
      const last=shots.at(-1);
      if(combo)R.grow(shots,{key,name,id,count,t:now,born:now,gift:R.clean(e?.gift,18)||'a gift'},combo,now,2);
      else if(last&&!last.combo&&last.id===id&&last.key===key&&now-last.t<2500){last.count+=count;last.t=now}
      else{shots.push({key,name,id,count,t:now,born:now,gift:R.clean(e?.gift,18)||'a gift'});if(shots.length>2)shots.shift()}
      hint=0;
    }
    if(key==='galaxy'){
      const flying=combo&&comets.get(combo.id);
      if(flying)flying.count=Math.max(flying.count,combo.total);
      else{
        if(combo){item.count=combo.total;comets.set(combo.id,item);if(comets.size>60)comets.delete(comets.keys().next().value);}
        sky.add(item);
      }
      root.rv27Trace?.add('gift-fx','galaxy','queued',0,0,count);
    }else if(!opening||key==='heart'){
      const same=combo?R.grow(items,item,combo,now,5):items.find(it=>!it.combo&&it.id===id&&it.key===key&&now-it.t<400);
      if(combo){if(heart?.combo===combo.id)heart.count=combo.total;}
      else if(same)same.count+=count;
      else{items.push(item);if(items.length>5)items.shift();}
      if(key==='heart'&&(!heart||now-heart.t>2300))heart=combo?{...same,t:now}:same||item;
    }
    queue();
    // Rose and every unmapped gift always use the original 3D scene. In a fight every gift does, so the launcher
    // comes out for a Finger Heart and a Galaxy too (Dec 24 evening, Ryan's item 101).
    return !opening&&fight!=='intro'&&fight!=='fight'&&(key==='heart'||key==='galaxy');
  }
  const currentFocus=()=>aim&&performance.now()-aim.at<800?aim:
    small({x:360,eye:620,y:369,faceW:158,faceH:169,zoom:1});
  // Non-gift joins can use the row below the action key. Don't cover the
  // face if a wide host sign and a second overlay already fill that space.
  function nameRow(){
    if(!visible()||reserve())return null;
    const head=currentFocus(),[a,b]=slots(sign,overlay),first=R.guideRow(a,b,head);
    if(first===null)return null;
    let row=R.guideRow(a,b,head,first+60);
    if(row!==null){
      let free=root.RVSongHype?.clearNameTop?.(row)??row;
      free=root.RVTimerStage?.nameTop(free)??free;
      free=root.RVSongHype?.clearNameTop?.(free)??free;
      if(free!==row)row=R.guideRow(a,b,head,free);
    }
    return row===null?null:row/1280;
  }
  root.RVStage={redraw:queue,linkRoom,link:r=>{linkCard=r||null;queue();},avatar,gift,giftAvailable,audienceRow,nameRow,status,gain,target,coversFace,occupy,reserve,signReason,textBusy,cannonLabel,cannonContact,hostReaction,hideGiftLabels:()=>!policy().named,
    // Shared by both music detectors. Exclude our own victory chime.
    impactPlaying:()=>!!root.RVReviewMoments?.playing()||!!root.RVGolden?.playing()||!!root.RVTimerStage?.playing()||!!(boom&&!boom.paused&&!boom.ended&&!boom.muted&&boom.volume>0&&boom.currentTime>0),
    scoresUp:()=>visible()&&fight==='credits'&&roster.length>0,focus:currentFocus,quiet:()=>visible()&&policy().quiet,
    stats:()=>({count:n,waiting:sky.length()-(activeShow?1:0),age:activeShow?.age??null,focus:focus?{...focus}:null}),
    step:()=>on?card?.step||'':'',fight:()=>on?fight:'',canvas:c};
  root.addEventListener('resize',size);size();
  if(root.FontFace)for(const [name,file] of [['RVLabel','ChakraPetch-Bold'],['RVNumber','Oxanium-Bold']]){
    const font=new FontFace(name,'url(/vendor/fonts/'+file+'.woff2)',{weight:'700'});
    font.load().then(f=>{document.fonts.add(f);queue();}).catch(()=>{});
  }
})(globalThis);
