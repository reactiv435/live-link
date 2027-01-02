// Stage for a real face. Camera ownership and menu, hand and guest priority live in rv28-camera.
// The scene clock is in seconds. Never integrate dwell from repeated drawings.
(function(root) {
  'use strict';
  const sat=x=>Math.max(0,Math.min(1,x));
  const ease=x=>(x=sat(x),x*x*(3-2*x));
  const tau=Math.PI*2;
  const lengths={heat:2.92,huh:2.62,sly:4.12};
  // Compatibility helper for offline art previews. Stage uses no sprite atlas.
  function prepare(im,make){
    // Taper the bases as the flames rise off the shoulders. Do this only once,
    // leaving each frame a direct, composited texture draw.
    const atlas=make(1152,2560);atlas.width=1152;atlas.height=2560;
    const c=atlas.getContext('2d');
    if(!c)return im;
    c.drawImage(im,0,0);
    c.globalCompositeOperation='destination-in';
    const g=c.createLinearGradient(0,0,0,2560);
    for(let i=0;i<8;i++){
      for(const [p,v] of [[0,0],[.045,1],[.53,1],[.651,.96],[.717,.79],[.796,.42],[.864,.123],[.93,0],[1,0]]){
        g.addColorStop((p+i)/8,'rgba(0,0,0,'+v+')');
      }
    }
    c.fillStyle=g;c.fillRect(0,0,1152,2560);
    c.globalCompositeOperation='source-over';return atlas;
  }

  let cue='',start=0,armed=true,after=-1,seen=-100,intent='',time=0,rest=0,allowed=false;
  let manualCue=false,secondAt=-1;
  function reset(){
    cue=intent='';armed=true;time=rest=0;seen=-100;after=-1;allowed=false;
  }
  function launch(k,t,isManual=false){
    manualCue=isManual;secondAt=isManual?.21:-1;
    cue=k;start=t;after=t+lengths[k]+.44;armed=false;time=rest=0;intent='';
  }
  function manual(k,t){
    if(!(k==='heat'||k==='huh'||k==='sly')||!allowed||t-seen>.23||t<seen-.01)return false;
    if(cue===k&&t-start<.4)return false;
    launch(k,t,true);return true;
  }
  function read(f,t,dt,a){
    if(!a.enabled||!a.boost){reset();return;}
    // A short hole in the numbers: what plays goes on, a pose being held starts
    // its dwell again. The camera layer calls reset() when the face is gone.
    const hole=t-seen>.23;
    if(t-seen>.62||t<seen)reset();else if(hole){intent='';time=rest=0;}
    // Dwell is elapsed time between distinct face packets, never across a hole.
    const step=seen<0||hole?0:Math.max(0,t-seen);
    seen=t;allowed=!a.blocked;
    if(!allowed){
      if(cue||intent){after=Math.max(after,t+.3);armed=false;}
      cue=intent='';time=rest=0;return;
    }
    // Dec 31: heavy low brows, narrow eyes or tight lips are how some faces are built. What counts is what goes past
    // this host's own resting face (rv28-camera hands it over, face-read.js learns it), as for joy, wow and sorrow.
    const own=a.rest||null,learning=!!a.natural&&!a.natural.ready;
    const v=own?k=>own[k]>.12?Math.max(0,a.v(k)-own[k]+.12):a.v(k):a.v,both=own?k=>(v(k+'Left')+v(k+'Right'))*.5:a.both;
    const downL=v('browDownLeft'),downR=v('browDownRight');
    const low=Math.min(downL,downR), upL=v('browOuterUpLeft'), upR=v('browOuterUpRight');
    const slant=upL-upR;
    const otherDown=slant>0?downR:downL;
    const tilt=Math.abs(f.lm[100]-f.lm[790])*f.h/(Math.abs(f.lm[99]-f.lm[789])*f.w+.001);
    const brace=Math.max(both('noseSneer')*1.3,both('mouthPress'),both('mouthStretch')*.93,both('mouthUpperUp')*.85);
    const pinch=both('eyeSquint');
    // The same host setting controls the existing tears and these two
    // reactions. Never soften the independent reading/sip/speech guards.
    const scale=root.RVMagicAuto?.faceScale?.()||{level:1,dwell:1};
    // In its first moment nobody knows this face yet, so nothing starts from a bare score.
    const free=!learning&&a.blink<.49&&a.happy<.32&&a.jaw<.30&&a.wow<.27&&a.grief<.31&&a.puff<.49&&
      Math.max(v('mouthPucker'),v('mouthFunnel'))<.4&&a.both('eyeLookDown')<.48;
    // Brows alone are common when reading chat. Require another cue from a different region.
    const hot=free&&Math.abs(slant)<.23&&(a.shape?.hot||
      low>.36*scale.level&&brace>.15&&pinch+.8*brace>.37*scale.level||
      // A real two-sided scowl may compress the eyes without pressing
      // the lips. Require a second measured zone and a resting mouth.
      low>.32*scale.level&&both('browDown')>.39*scale.level&&
      Math.min(v('eyeSquintLeft'),v('eyeSquintRight'))>.28*scale.level&&
      a.jaw<.13&&a.happy<.16&&a.both('eyeLookDown')<.24);

    const smileL=v('mouthSmileLeft'),smileR=v('mouthSmileRight');
    const grin=Math.max(smileL,smileR),crooked=Math.abs(smileL-smileR);
    const squint=Math.max(v('eyeSquintLeft'),v('eyeSquintRight'));
    // Calm is intentionally conservative for hosts reading the queue.
    const calm=scale.level>=1;
    const puzzleBrow=Math.abs(slant)>(calm?.245:.225)*scale.level&&Math.max(upL,upR)>(calm?.4:.36)*scale.level;
    const sly=free&&a.jaw<.16&&puzzleBrow&&(a.shape?.sly||grin>.44*scale.level&&crooked>Math.max(.185,.23*scale.level))&&
      Math.max(v('mouthPucker'),v('mouthFunnel'))<.24&&tilt<.55;
    const puzz=free&&!a.shape?.crooked&&grin<.4&&puzzleBrow&&(squint>.27*scale.level||
      otherDown>.185&&(tilt>.115||Math.abs(downL-downR)>.31||Math.abs(v('eyeSquintRight')-v('eyeSquintLeft'))>.24));
    // The face reader compares with this host's own resting face and has already
    // waited for the look to hold. What it is sure of needs no second wait here.
    const mild=!a.natural?.ready?'':{sly:'sly',angry:'heat',confused:'huh'}[a.natural.kind]||'';
    const next=mild||(sly?'sly':hot?'heat':puzz?'huh':'');
    if(cue==='huh'&&!manualCue&&secondAt<0&&puzz&&t-start<lengths.huh-.37&&
      (tilt>.13||t-start>.43))secondAt=Math.max(.17,t-start);
    // A face that rests with low brows is quiet too, else one cue would be the last.
    const quiet=!next&&(a.natural?.ready&&a.natural.calm||a.shape?.rest||low<.29&&Math.abs(slant)<.17&&brace<.25&&pinch<.37&&a.jaw<.33&&a.blink<.44);
    if(!armed){
      rest=quiet&&t>=after?rest+step:0;
      if(rest>.36){armed=true;cue='';}return;
    }
    if(mild){launch(mild,t);return;}
    if(next&&next===intent)time+=step;
    else if(!next&&time>0&&free)time=Math.max(0,time-2.4*step);
    else {intent=next;time=0;}
    if(next&&time+1e-9>=(next==='sly'?Math.max(.44,.6*scale.dwell):(next==='heat'?.44:.56)*scale.dwell))launch(next,t);
  }
  function light(c,x,y,rx,ry,col,k){
    c.save();c.translate(x,y);c.scale(rx,ry);c.globalAlpha*=sat(k);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba('+col+',1)');g.addColorStop(.43,'rgba('+col+',.52)');g.addColorStop(1,'rgba('+col+',0)');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  // Heat under the skin. Its bright spot stays on the cheekbone, its outer side
  // fades to nothing at the edge of the face, so no glow lands on the wall.
  // edge(y): how far out the face reaches at that height.
  function flush(c,x,y,rx,ry,col,k,edge){
    const out=Math.min(rx,(edge(y)-x)*.97,(edge(y-.5*ry)-x)*1.12,(edge(y+.5*ry)-x)*1.12,(edge(y+.8*ry)-x)*1.6);
    if(!(out>.03))return;
    const w=(rx+out)/2,mid=x+(out-rx)/2,f=(x-mid)/w;
    c.save();c.translate(mid,y);c.scale(w,ry);c.globalAlpha*=sat(k);
    const g=c.createRadialGradient(f,0,0,0,0,1);
    g.addColorStop(0,'rgba('+col+',1)');g.addColorStop(.43,'rgba('+col+',.52)');g.addColorStop(.78,'rgba('+col+',.13)');g.addColorStop(1,'rgba('+col+',0)');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  function star(c,x,y,r,a){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
    c.fillStyle='#fff9d7';c.beginPath();c.moveTo(0,-1.46);
    for(let j=0;j<4;j++){c.quadraticCurveTo(.09,-.08,1.46,0);c.rotate(Math.PI/2);}
    c.fill();c.restore();
  }
  function mark(c){
    c.beginPath();c.moveTo(-.4,-.25);
    c.bezierCurveTo(-.44,-.69,.35,-.77,.43,-.36);
    c.bezierCurveTo(.499,.012,.08,-.047,.091,.179);
    c.lineTo(-.149,.179);
    c.bezierCurveTo(-.19,-.15,.224,-.19,.128,-.335);
    c.bezierCurveTo(.06,-.42,-.087,-.379,-.094,-.247);
    c.lineTo(-.4,-.25);c.closePath();
    c.moveTo(.104,.443);c.arc(-.033,.443,.137,0,tau);c.closePath();
  }
  function charm(c,gem){
    c.lineCap='round';c.lineJoin='round';
    for(let i=4;i>=0;i--){
      c.save();c.translate(i*.009,i*.021);mark(c);
      if(i===4){c.strokeStyle='#3c1421';c.lineWidth=.103;c.stroke();}
      c.fillStyle=i>0?(i===1?'#ffe8ac':'#ba511c'):'#fff9dd';c.fill();
      if(!i){
        const g=c.createLinearGradient(0,-.62,.16,.55);
        const colors=gem?['#fff8c4','#ffb658','#ff6855','#e3224c','#ff9464']:['#fffef3','#fff1a0','#ffc240','#fa7117','#ffd05d'];
        colors.forEach((color,n)=>g.addColorStop([.015,.32,.443,.81,1][n],color));
        c.fillStyle=g;c.fill();c.strokeStyle='#fff0bd';c.lineWidth=.033;c.stroke();
        c.strokeStyle='#fffde7';c.lineWidth=.047;
        c.beginPath();c.moveTo(-.31,-.355);c.quadraticCurveTo(-.24,-.525,-.015,-.534);c.stroke();
        c.fillStyle='#fffad3';c.beginPath();c.ellipse(-.074,.395,.052,.028,-.56,0,tau);c.fill();
      }
      c.restore();
    }
  }

  function puzzled(c,u,t,cx,cy,box,second){
    const dir=cx>box.w*.53?-1:1;
    const horiz=Math.max(0,dir>0?box.w*.94-cx:cx-box.w*.06)/u;
    const headroom=(cy-box.h*.045)/u;
    const high=ease((headroom-1.52)/.74);
    const band=Math.max(.75,Math.min(1.47,horiz-.43))-.35*high;
    const top=Math.min(-.48,Math.max(-1.74,-headroom+.49));
    for(const [i,dx,dy,r,angle] of [[1,-.64,-.12,.48,-.28],[0,0,0,.83,.17]]){
      if(i&&second<0)continue;
      const a=t-(i?second:0), enter=ease(a/.185), end=ease((lengths.huh-.06*i-t)/.34);
      if(enter*end<.001)continue;
      const px=dir*(band+dx),py=top+dy+.28*(1-enter)-.14*(1-end)+.06*Math.sin(a*5.42+2*i);
      const k=r*enter*end*(1+.19*Math.sin(a*20.5)*Math.exp(-a*3.7));
      c.save();c.translate(px,py);c.rotate(dir*(angle+.064*Math.sin(5*a+1.7*i)));
      c.scale(k*(.962+.072*Math.sin(6*a)),k);
      light(c,.012,.03,.89,1.09,'255,94,35',.2);
      if(!root.RVFaceProps?.part?.(c,'ask',4+3.6*Math.sin(a*3.4+i),0,0,.0142,0,1,.45))charm(c,i===1);
      const glint=sat(1-Math.abs((a-.51-i*.12)*4.9));
      if(glint>0)star(c,.235,-.508,.19*glint,.18*a);
      c.restore();
    }
  }

  // Pressure leaves the ears, expands into irregular lobes and curls upward.
  // The same motion is sampled on each frame, never integrated at render FPS.
  function vapor(c,t,side,space){
    const age=t-(side<0?.12:.19);if(age<=0)return;
    const amp=ease(age/.21)*ease((lengths.heat-t)/.56);
    const phase=side<0?0:2.41;
    c.save();c.globalAlpha*=amp;
    c.scale(Math.max(.34,Math.min(1.18,space)),1);
    for(let j=0;j<11;j++){
      const a=age-.046*j;if(a<0)break;
      const f=j/10,s=.043+.092*f;
      light(c,.38*f,-.084*f+.019*Math.sin(14*a+phase+f*5),s*1.6,s,'245,250,255',(.16+.12*Math.sin(11*a+phase))*ease(a/.09));
    }
    for(let j=0;j<15;j++){
      const p=(age*.88+j/15)%1;
      if(p>age*.88)continue;
      const spread=ease(p/.34),wave=p*4.7+phase+j*1.47;
      const bend=p*6.65+phase*.58-age*1.7;
      const x=.07+.66*ease(p/.56)+spread*(.13*Math.sin(wave)+.138*Math.cos(bend));
      const y=-.16*p-1.15*p*p+spread*(.108*Math.cos(wave)+.08*Math.sin(bend));
      const r=.063+.231*p+.044*spread*Math.cos(wave*1.27);
      const k=ease(p/.18)*ease((1-p)/.48)*(.81+.18*Math.sin(wave));
      light(c,x,y,r*1.64,r*1.66,'176,205,230',k*.32);
      light(c,x-.023,y-.024,r*1.15,r,'245,250,255',k*.56);
      // A broken sunlit crest rather than a white outline.
      light(c,x+r*.31*Math.cos(wave),y-r*.52,r*.74,r*.51,'250,252,255',k*.44);
    }
    c.restore();
  }
  function coal(c,t,side,x,y,amp,edge){
    const phase=side<0?0:1.95;
    flush(c,Math.min(x-.12,edge(y+.28)-.11),y+.28,.20,.47,'255,88,36',amp*.28,edge);
    flush(c,Math.min(x-.16,edge(y+.49)-.11),y+.49,.16,.35,'255,177,83',amp*.23,edge);
    for(let i=0;i<8;i++){
      const p=(t*(.54+.036*(i%5))+i*.618+phase)%1;
      const k=ease(p/.13)*ease((1-p)/.61)*amp;
      const dx=x+.08+.21*(i%3)+.12*Math.sin(p*5+phase+i*1.87);
      const dy=y+1.48-p*(1.44+.15*(i%4));
      const r=.011+.005*(i%3);
      light(c,dx,dy,r*3.5,r*4.7,'255,77,24',k*.44);
      light(c,dx,dy,r*.85,r*2,'255,202,96',k*.94);
    }
  }
  // Curved keratin sections, warm grazing light and dark root contact.
  function horn(c,age,side,fac){
    const grow=ease(age/.31)*ease((lengths.sly-age)/.42);
    if(grow<.005||fac<=.02)return;
    c.save();c.globalAlpha*=ease(fac/.47)*ease(grow/.43);
    light(c,.027,.044,.325,.163,'16,4,15',.98);
    light(c,-.074,.016,.32,.138,'203,28,48',.52);
    c.beginPath();c.ellipse(0,.02,.221,.077,-.05,0,tau);
    c.fillStyle='rgba(34,8,16,.79)';c.fill();
    // The modelled horn, once its picture is ready. The drawn one is the spare.
    const lift=grow*(1+.10*Math.sin(18*age)*Math.exp(-age*3));
    if(root.RVFaceProps?.part?.(c,'horn',0,.01,.05,.0104*(.35+.65*lift),.20*(1-grow),1,.45+.35*Math.sin(age*3.6))){c.restore();return;}
    c.scale(.74+.26*grow,grow*(1+.06*Math.sin(18*age)*Math.exp(-age*3)));
    c.beginPath();c.moveTo(-.205,0);
    c.bezierCurveTo(-.208,-.32,.385,-.44,.316,-.976);
    c.bezierCurveTo(.623,-.54,.24,-.23,.196,.006);
    c.bezierCurveTo(.126,.078,-.13,.079,-.205,0);c.closePath();
    const shell=c.createLinearGradient(-.15,-.16,.23,.02);
    ['#ff4335','#970e23','#351129','#170e1c','#080814','#591128','#ee273a'].forEach((v,i)=>shell.addColorStop([0,.065,.21,.38,.69,.89,1][i],v));
    c.fillStyle=shell;c.fill();c.strokeStyle='#210a1d';c.lineWidth=.017;c.stroke();
    c.clip();
    const tip=c.createLinearGradient(.25,-.96,.38,-.38);
    tip.addColorStop(0,'#ff9780');tip.addColorStop(.21,'#c21334');tip.addColorStop(.7,'rgba(41,6,29,.4)');tip.addColorStop(1,'rgba(13,6,28,0)');
    c.fillStyle=tip;c.fillRect(-.25,-1,1,1);
    for(let j=0;j<6;j++){
      const h=j*.093-.024;
      c.beginPath();c.moveTo(-.27,-.23-h);c.bezierCurveTo(-.014,-.09-h,.27,.14-h,.55,.05-h*.91);
      c.strokeStyle='rgba(10,5,15,.54)';c.lineWidth=.021;c.stroke();
      c.save();c.translate(0,-.014);c.strokeStyle='rgba(255,122,100,.16)';c.lineWidth=.008;c.stroke();c.restore();
    }
    c.beginPath();c.moveTo(-.169,.01);c.bezierCurveTo(-.105,-.23,.382,-.398,.331,-.91);
    c.bezierCurveTo(.393,-.471,.021,-.245,-.169,.01);
    const sheen=c.createLinearGradient(-.12,-.08,.32,-.77);
    sheen.addColorStop(0,'#6d1224');sheen.addColorStop(.24,'#ea4248');
    sheen.addColorStop(.6,side<0?'#ffb3a3':'#ed5b65');sheen.addColorStop(1,'#77142f');
    c.fillStyle=sheen;c.fill();
    c.beginPath();c.moveTo(.179,-.017);c.bezierCurveTo(.224,-.281,.59,-.598,.316,-.976);
    c.lineWidth=.013;c.strokeStyle='#ff5344';c.stroke();
    const q=.5+.5*Math.sin(age*3+side*.32);
    light(c,.046+q*.23,-.22-q*.29,.11,.15,'255,190,161',.61);
    light(c,0,.075,.25,.12,'14,4,19',.9);
    c.restore();
  }
  // The steam starts in the ear itself, a place no tracker reports: it is found on
  // the turned head, behind the edge of the face. Turned away, it comes out from
  // behind the head. Turned to us, it comes toward the camera and looks shorter.
  // The face as the camera sees it, however it is turned: the outer hull of every
  // measured point. The usual ring of outline points folds over itself in a turn.
  function hull(xy){
    const edge=[];let was=-1;
    for(let k=0;k<48;k++){const x=Math.cos(k*Math.PI/24),y=Math.sin(k*Math.PI/24);let far=-1e9,n=0;for(let i=0;i<xy.length;i+=2){const d=xy[i]*x+xy[i+1]*y;if(d>far){far=d;n=i;}}if(n!==was)edge.push([xy[n],xy[n+1]]);was=n;}
    return edge;
  }
  function ears(c,a,t){
    const v=a.live,p=v?.pose;if(!p?.dir||!(v.W>1))return false;
    const k=p.s/1.48,ring=new Float32Array(936);for(let i=0;i<468;i++)ring.set(v.to(v.lm[3*i],v.lm[3*i+1]),2*i);
    if(!ring.every(Number.isFinite))return false;
    const edge=hull(ring);if(edge.length<3)return false;
    const mx=edge.reduce((n,q)=>n+q[0],0)/edge.length,my=edge.reduce((n,q)=>n+q[1],0)/edge.length;edge.forEach(q=>{q[0]+=(q[0]-mx)*.02;q[1]+=(q[1]-my)*.02;});
    c.save();c.setTransform(1,0,0,1,0,0);
    // Nothing is ever drawn over the face.
    c.beginPath();c.rect(0,0,v.W,v.H);edge.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.closePath();c.clip('evenodd');
    blaze(c,edge,mx,my,k,t);
    for(const side of [-1,1]){
      const o=p.at([side*.86,-.20,-.70]),d=p.dir([side*.94,.16,-.16]),x=d[0]*p.flip,way=x<0?-1:1;
      // Well turned, the far ear is hidden and only the near one is seen to steam.
      const seen=1-ease((-(p.dir([side,0,0])[2]||0)-.40)/.24);if(seen<.02)continue;
      c.save();c.globalAlpha*=seen;c.translate(o[0],o[1]);c.rotate(-d[1]*way*.55);c.scale(way*k*Math.max(.46,Math.min(1,Math.abs(x)*1.12)),k);
      vapor(c,t,side,(way<0?o[0]:v.W-o[0])/k/.97);c.restore();
    }
    c.restore();return true;
  }
  // Rage: the head catches fire. Flames climb from the edge of the head and one
  // blast leaves it at the start. Clipped to the outside of the face by ears().
  const TONGUES=Array.from({length:34},(_,i)=>({f:(i+.5)/34,p:(i*.618)%1,w:.75+.5*((i*7)%5)/4,h:.72+.62*((i*11)%7)/6}));
  function tongue(c,x,y,w,h,lean,k){
    const g=c.createLinearGradient(0,y+.1*h,0,y-h);
    g.addColorStop(0,'rgba(255,214,120,'+.86*k+')');g.addColorStop(.22,'rgba(255,126,34,'+.84*k+')');
    g.addColorStop(.58,'rgba(214,20,34,'+.62*k+')');g.addColorStop(1,'rgba(120,4,30,0)');
    c.fillStyle=g;c.beginPath();c.moveTo(x-w,y+.12*h);
    c.bezierCurveTo(x-w*1.15,y-.34*h,x-.25*w+lean*.4,y-.52*h,x+lean,y-h);
    c.bezierCurveTo(x+.42*w+lean*.5,y-.58*h,x+w*1.2,y-.30*h,x+w,y+.12*h);c.closePath();c.fill();
  }
  // The flame shapes are painted once, softly, before the show. A frame only places them.
  let fire=null;
  function flames(){
    if(fire||!root.document?.createElement)return fire;
    const made=[];
    try{
      for(let n=0;n<4;n++){
        const im=root.document.createElement('canvas');im.width=128;im.height=256;const g=im.getContext('2d');if(!g)return null;
        const s=n%2?-1:1,b=(n>1?.75:1)*s;
        for(const [w,h,blur,ink] of [[46,226,9,'rgba(150,6,26,.80)'],[37,196,7,'rgba(226,30,20,.86)'],[27,156,6,'rgba(255,104,22,.92)'],[17,112,5,'rgba(255,190,66,.95)'],[9,70,4,'rgba(255,246,206,.95)']]){
          g.filter='blur('+blur+'px)';g.fillStyle=ink;const y=232,x=64;g.beginPath();g.moveTo(x,y);
          g.bezierCurveTo(x-w*1.25,y-4,x-w*1.15-8*b,y-h*.36,x-w*.30+13*b,y-h*.60);
          g.bezierCurveTo(x+6*b,y-h*.76,x-10*b,y-h*.86,x+9*b,y-h);
          g.bezierCurveTo(x+20*b,y-h*.80,x+w*.52+6*b,y-h*.62,x+w*.62,y-h*.42);
          g.bezierCurveTo(x+w*1.25,y-h*.26,x+w*1.15,y-4,x,y);g.fill();
        }
        // The foot melts away, so no line shows where the fire meets the head.
        g.filter='none';g.globalCompositeOperation='destination-in';const m=g.createLinearGradient(0,150,0,240);m.addColorStop(0,'#000');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,128,256);
        made.push(im);
      }
      fire=made;
    }catch(_){return null;}
    return fire;
  }
  // Every flame is born at the hairline, climbs, stretches and lets go. Tall and short ones mixed.
  const LICKS=Array.from({length:30},(_,i)=>({f:(i*.618+.09)%1,p:(i*.381)%1,h:.62+.95*((i*7)%11)/10,w:.8+.45*((i*5)%7)/6,v:.95+.5*((i*3)%5)/4,back:i%3===0}));
  function wildfire(c,set,reach,mx,my,k,t,amp){
    c.save();
    for(const pass of [0,1])for(let i=0;i<LICKS.length;i++){
      const s=LICKS[i];if(s.back===!!pass)continue;
      const run=t*s.v+s.p,p=run%1,n=Math.floor(run),f=(s.f+n*.137)%1,a=-Math.PI*(.03+.94*f),up=Math.max(0,-Math.sin(a)),r=reach(a);if(!(r>0))continue;
      const grow=ease(p/.30),gone=ease((1-p)/.42),h=k*(s.back?2.05:1.45)*s.h*(.30+.70*up*up)*(.45+.55*grow)*(1+.25*p)*amp,w=k*.74*s.w*(.55+.45*up)*(1-.30*p);
      const x=mx+Math.cos(a)*r+k*.05*Math.sin(t*7+i),y=my+Math.sin(a)*r-k*.62*p*p*up+h*.10;
      c.save();c.translate(x,y);c.transform(1,0,-(Math.cos(a)*.16+.13*Math.sin(t*5.2+i*1.9)),1,0,0);
      const base=c.globalAlpha;c.globalAlpha=base*amp*grow*gone*(s.back?.80:.92);c.drawImage(set[(i+n)%set.length],-w,-h,2*w,h*1.12);
      c.globalCompositeOperation='lighter';c.globalAlpha=base*amp*grow*gone*.42;c.drawImage(set[(i+n+1)%set.length],-w*.8,-h*.86,1.6*w,h*.98);
      c.restore();
    }
    // Embers let go above the hair.
    for(let i=0;i<9;i++){
      const p=(t*(.55+.05*(i%4))+i*.618)%1,x=mx+k*(-1.1+2.2*((i*.382)%1)+.16*Math.sin(p*7+i)),y=my-k*(1.5+1.9*p),q=ease(p/.15)*ease((1-p)/.5)*amp,z=k*(.016+.008*(i%3));
      light(c,x,y,z*4,z*5,'255,84,24',q*.5);light(c,x,y,z,z*1.8,'255,222,140',q);
    }
    c.restore();
  }
  function blaze(c,edge,mx,my,k,t){
    const amp=ease(t/.16)*ease((lengths.heat-t)/.5)*(1+.45*Math.exp(-t*4));if(amp<.01)return;
    // The outline by angle, so the flames stay on their places when the head turns.
    const reach=a=>{const x=Math.cos(a),y=Math.sin(a);let r=0;for(let i=0;i<edge.length;i++){const p=edge[i],q=edge[(i+1)%edge.length],ex=q[0]-p[0],ey=q[1]-p[1],d=x*ey-y*ex;if(Math.abs(d)<1e-6)continue;const px=p[0]-mx,py=p[1]-my,s=(px*ey-py*ex)/d,m=(px*y-py*x)/d;if(m>=-.001&&m<=1.001)r=Math.max(r,s);}return r;};
    c.save();
    const p=t/.42;
    if(p<1){ // the blast: one ring of hot air, once
      const r=(1.35+1.5*ease(p))*k;c.save();c.globalAlpha*=.62*(1-p)*(1-p);c.globalCompositeOperation='lighter';
      const g=c.createRadialGradient(mx,my,r*.66,mx,my,r);g.addColorStop(0,'rgba(255,60,24,0)');g.addColorStop(.72,'rgba(255,74,30,.55)');g.addColorStop(.92,'rgba(255,214,140,.8)');g.addColorStop(1,'rgba(255,120,40,0)');
      c.fillStyle=g;c.fillRect(mx-r,my-r,2*r,2*r);c.restore();
    }
    light(c,mx,my-.95*k,2.3*k,2.0*k,'255,58,22',.40*amp);
    const set=flames();if(set){wildfire(c,set,reach,mx,my,k,t,Math.min(1,amp));c.restore();return;}
    for(const s of TONGUES){
      const a=-Math.PI*(-.10+1.20*s.f),r=reach(a);if(!(r>0))continue;
      const x=mx+Math.cos(a)*r*.985,y=my+Math.sin(a)*r*.985,top=.45+.55*Math.max(0,-Math.sin(a));
      const beat=.66+.34*Math.sin(t*(11+5*s.p)+s.p*40)*Math.cos(t*7.3+s.p*17);
      const h=k*.92*s.h*top*beat*amp,w=k*.135*s.w*(.7+.3*amp),lean=k*.10*Math.sin(t*6+s.p*30)+Math.cos(a)*k*.05;
      tongue(c,x,y,w,h,lean,Math.min(1,amp));
      tongue(c,x,y+.02*k,w*.46,h*.52,lean*.5,.8*Math.min(1,amp));
    }
    c.restore();
  }
  function contour(c,pt,cx,cy,u,radian,type,t,width,steam){
    const co=Math.cos(radian),si=Math.sin(radian);
    const local=i=>{
      const q=pt(i),x=(q[0]-cx)/u,y=(q[1]-cy)/u;
      return [x*co+y*si,y*co-x*si];
    };
    const mid=local(10);let shape=null;
    if(type==='heat'){
      const xy=new Float32Array(936);for(let i=0;i<468;i++)xy.set(local(i),2*i);
      shape=xy.every(Number.isFinite)?hull(xy):[];
    }
    // The outermost skin on one side at a height, both in the turned head's own axes.
    const reach=(side,y)=>{let far=-9;for(let i=0;i<shape.length;i++){const [ax,ay]=shape[i],[bx,by]=shape[(i+1)%shape.length];if((ay-y)*(by-y)<=0&&ay!==by)far=Math.max(far,side*(ax+(bx-ax)*(y-ay)/(by-ay)));}return far;};
    c.save();c.rotate(radian);
    for(const [ear,fore,inner,outer] of [[234,103,205,123],[454,332,425,352]]){
      const [ex,ey]=local(ear),[fx,fy]=local(fore);
      const side=Math.sign(ex);
      if(!(Math.abs(ex)>.72&&Math.abs(ex)<2.6&&Math.abs(ey)<1.1))continue;
      c.save();c.scale(side,1);
      if(type==='sly'&&fy<-.3&&fy>-2.2&&Math.abs(fx)<2){
        const fac=ease((Math.abs(ex)-.72)/.39);
        c.translate(side*(fx*.88+mid[0]*.12),fy*.88+mid[1]*.12+.042);
        c.scale(.78+.22*fac,1);
        horn(c,t-(side<0?0:.055),side,fac);
      }else if(type==='heat'){
        const [ax,ay]=local(inner),[bx,by]=local(outer);
        const amp=ease(t/.32)*ease((lengths.heat-t)/.61);
        const x=side*(ax+bx)*.5,y=(ay+by)*.5;
        if(x>.18&&x<1.39&&y>.08&&y<1.23){
          const edge=h=>reach(side,h);
          flush(c,x+.04,y+.062,.62,.42,'176,23,34',amp*.44,edge);
          flush(c,x+.08,y,.50,.27,'227,12,19',amp*.38,edge);
          flush(c,x+.13,y-.041,.285,.237,'255,96,41',amp*.26,edge);
        }
        coal(c,t,side,Math.abs(ex),ey,amp,h=>reach(side,h));
        const earEdge=Math.abs(ex)+.107;
        c.translate(earEdge,ey+.069);
        if(!steam)vapor(c,t,side,((side<0?cx:width-cx)/u-earEdge)/.97);
      }
      c.restore();
    }
    c.restore();
  }
  function art(c,a,type,t,weight=1,atlas=null,second=.24){
    if(!a?.lm||!a.to||!lengths[type]||!Number.isFinite(t)||t<0||t>=lengths[type])return;
    const pt=i=>a.to(a.lm[3*i],a.lm[3*i+1]);
    let l=pt(33),r=pt(263);
    if(l[0]>r[0])[l,r]=[r,l];
    const cx=.5*(l[0]+r[0]),cy=.5*(l[1]+r[1]);
    const u=Math.hypot(l[0]-r[0],l[1]-r[1])/1.48;
    if(!(u>4&&Number.isFinite(cx+cy+u)))return;
    const width=a.W||c.canvas.width,height=a.H||c.canvas.height;
    c.save();
    try{
      c.globalAlpha*=sat(weight);c.translate(cx,cy);c.scale(u,u);
      if(type==='huh')puzzled(c,u,t,cx,cy,{w:width,h:height},second);
      else {
        const steam=type==='heat'&&ears(c,a,t);
        contour(c,pt,cx,cy,u,Math.atan2(r[1]-l[1],r[0]-l[0]),type,t,width,steam);
      }
    }finally{c.restore();}
  }
  function paint(c,a,t,s){
    // stand: how much of the last pose the camera layer still shows (it has already faded the canvas).
    const held=Number.isFinite(s.stand);
    if(s.blocked||!s.boost||!s.enabled||(held?!(s.stand>0):t-seen>.23)){cue='';return;}
    if(cue&&t-start<lengths[cue])art(c,a,cue,t-start,held?1:ease((.23-(t-seen))/.073),null,secondAt);
  }
  const busy=(t=performance.now()/1000)=>!!cue&&t-seen<=.62&&t>=start&&t-start<lengths[cue];
  const active=t=>busy(t)?{kind:cue,manual:manualCue,second:secondAt>=0}:null;
  root.RVCameraReacts=Object.freeze({read,manual,paint,reset,art,busy,active,prepare,warm:flames});
})(typeof window==='undefined'?globalThis:window);
