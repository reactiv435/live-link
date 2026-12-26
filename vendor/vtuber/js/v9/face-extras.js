// Face Cam stage accents. These are deliberate poses, never claims about a host's feelings.
// One measured stream, one short accent at a time. No camera, messages or sound of its own.
(function(root){
'use strict';
const life={wink:1.3,glee:1.9,sour:1.8,peek:3.6,laugh:2.1,shock:1.7,puff:1.5},hold={wink:.18,glee:.32,sour:.32,peek:.51,laugh:.34,shock:.2,puff:.28};
const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>(x=sat(x),x*x*(3-2*x));
let run,art,loading=false,missed=0;
function reset(){run={id:null,last:-1,candidate:'',start:0,count:0,active:'',was:'',at:-1,side:1,until:0,ready:true,rest:null};}
reset();
function pose(b){
 const v=k=>Number.isFinite(b[k])?sat(b[k]):0;
 const pair=k=>Math.min(v(k+'Left'),v(k+'Right'));
 const max=k=>Math.max(v(k+'Left'),v(k+'Right'));
 const smile=pair('mouthSmile'),jaw=v('jawOpen'),blink=max('eyeBlink');
 // Two big faces that need an open mouth. Each asks for the eyes and the
 // cheeks or brows as well, so talking, singing and yawning stay clean.
 if(jaw>.32&&smile>.46&&pair('eyeSquint')>.26&&v('browInnerUp')<.5&&pair('mouthFrown')<.16&&v('mouthPucker')<.3&&v('mouthFunnel')<.37&&(blink<.72||pair('eyeSquint')>.4))return 'laugh';
 if(jaw>.34&&pair('eyeWide')>.32&&Math.max(v('browInnerUp'),pair('browOuterUp'))>.42&&blink<.2&&smile<.3&&v('mouthPucker')<.34&&v('mouthFunnel')<.62&&max('eyeLookDown')<.3)return 'shock';
 if(v('mouthPucker')>.34||v('mouthFunnel')>.37||pair('mouthFrown')>.19||jaw>.61)return '';
 if(blink>.66&&pair('eyeBlink')<.19&&smile>.28&&jaw<.25)return 'wink';
 if(blink>.41)return '';
 if(smile>.64&&pair('eyeSquint')>.23&&v('browInnerUp')<.45)return 'glee';
 if(jaw>.16||max('mouthSmile')>.28)return '';
 if(pair('noseSneer')>.24&&pair('mouthUpperUp')>.29&&pair('browDown')<.32)return 'sour';
 const outer=pair('browOuterUp'),inner=v('browInnerUp');
 if(pair('eyeLookUp')>.31&&max('eyeLookDown')<.20&&
     (outer>.26&&inner>.19||inner>.44&&outer>.15||outer>.46)&&
     Math.abs(v('browOuterUpLeft')-v('browOuterUpRight'))<.22)return 'peek';
 return '';
}
// How a laugh and a gasp move, over the last second. A real laugh hardly drops
// the jaw: it is a hard smile with the lips held apart. Speech closes them on
// every syllable. A real gasp opens the eyes only a little, so it is measured
// against this person's own resting face, which is learned while nothing happens.
let felt=[],own=null,ownId=null;
function moment(b,d,t){
 const v=k=>Number.isFinite(b[k])?sat(b[k]):0,pair=k=>Math.min(v(k+'Left'),v(k+'Right')),num=x=>Number.isFinite(x)?x:0;
 if(ownId!==d.generation){own=null;ownId=d.generation;felt.length=0;}
 if(felt.length&&(t<=felt.at(-1).t||t-felt.at(-1).t>.225))felt.length=0;
 const q={t,jaw:v('jawOpen'),gap:num(d.gap),smile:pair('mouthSmile'),brow:Math.max(v('browInnerUp'),pair('browOuterUp')),wide:pair('eyeWide'),eye:(num(d.eyeL)+num(d.eyeR))/2};
 const blink=Math.max(v('eyeBlinkLeft'),v('eyeBlinkRight')),up=pair('mouthUpperUp');q.squint=pair('eyeSquint');
 // How far something rose above its lowest point of the last .9 s. A host who
 // talks with a smile keeps it. A laugh breaks out.
 const rose=k=>felt.reduce((m,e)=>e.t>=t-.9?Math.max(m,q[k]-e[k]):m,0);
 q.laugh=q.smile>.55&&(up>.66||up>.34&&q.squint>.45&&rose('smile')>.25&&rose('squint')>.2)&&q.squint>.33&&(q.gap>.085||q.jaw>.10)&&
  v('browInnerUp')<.5&&pair('mouthFrown')<.2&&v('mouthPucker')<.36&&v('mouthFunnel')<.5&&(blink<.72||q.smile>.6&&q.squint>.4);
 // A gasp: eyes, brows and mouth leave the resting face together. One of the
 // three may be small on some people when the other two are plain.
 const face=own?.n>5&&q.smile<.3&&up<.5&&v('mouthPucker')<.36&&v('mouthFunnel')<.64&&blink<.25;
 const eyes=face&&(q.wide>own.wide+.09&&q.wide>.13||q.eye>own.eye*1.13&&q.wide>.10),brow=face?q.brow-own.brow:0;
 q.near=eyes&&brow>.24&&q.brow>.38;
 q.shock=q.near&&q.jaw>.34||face&&q.jaw>.40&&brow>.17&&q.brow>.26&&q.wide>own.wide+.2;
 q.hood=face&&q.jaw>.40&&brow>.38&&q.brow>.5;q.small=q.near&&q.jaw>.20;
 felt.push(q);while(felt[0].t<t-1.1)felt.shift();
 if(!q.near&&!q.shock&&!q.hood&&!q.laugh&&blink<.3){const k=own?Math.min(.12,(t-own.t)/4):1;own??={wide:0,brow:0,eye:0,n:0};for(const e of ['wide','brow','eye'])own[e]+=(q[e]-own[e])*k;own.n++;}
 if(own)own.t=t;
 // Open and shut again within the second is a syllable, not a laugh or a gasp.
 let open=false,words=0;for(const e of felt){if(e.jaw>.15||e.gap>.075)open=true;else if(open&&e.jaw<.09&&e.gap<.055){open=false;words++;}}
 const last=(k,span,miss,least=3)=>{let n=0,bad=0,i=felt.length-1;for(;i>=0&&felt[i].t>=t-span-1e-6;i--)felt[i][k]?n++:bad++;return i>=0&&n>=least&&bad<=miss;};
 const peak=(k,span)=>felt.reduce((m,e)=>e.t>=t-span&&e[k]>m?e[k]:m,0);
 q.words=words;
 if(!words&&q.laugh&&(up>.66?last('laugh',.40,1):last('laugh',.50,0))&&(peak('jaw',.5)>.19||peak('gap',.5)>.125))q.fire='laugh';
 // A gasp is sudden: the mouth was shut a moment ago, then it stays open. Rap and
 // quick talk move the jaw all the time.
 else if(!words){
  const still=(span,k)=>{let lo=1,hi=0;for(const e of felt)if(e.t>=t-span-1e-6){lo=Math.min(lo,e.jaw);hi=Math.max(hi,e.jaw);}return lo>hi*k;};
  const shut=(jaw,ago)=>felt.some(e=>e.jaw<jaw&&e.t<t-ago);
  // When something passed the middle of its rise. A small gasp, or one with
  // heavy lids, only counts when mouth and brows went up in the same moment.
  const when=k=>{const lo=felt.reduce((m,e)=>e.t>=t-.9?Math.min(m,e[k]):m,1),mid=(lo+q[k])/2;for(let i=felt.length-2;i>=0;i--){const e=felt[i],n=felt[i+1];if(e[k]<mid)return n.t-(n.t-e.t)*sat((n[k]-mid)/(n[k]-e[k]||1));}return -9;};
  if(q.shock&&last('shock',.20,0,2)&&shut(.18,.20)&&still(.20,.6)||Math.abs(when('jaw')-when('brow'))<.10&&
   (q.hood&&last('hood',.20,0,2)&&shut(.18,.20)&&still(.20,.6)||q.small&&last('small',.30,0)&&shut(.12,.30)&&still(.30,.7)))q.fire='shock';
 }
 return q;
}
// Asked for when Face Cam goes on. At the first peek it would be too late: the
// doors would open on an empty room.
function warm(){
 if(!art&&!loading&&missed<4&&root.MochiDoll?.prepare){
   loading=true;
   Promise.resolve().then(()=>root.MochiDoll.prepare('assets/mochi/',220)).then(a=>{art=a;}).catch(()=>{missed++;}).finally(()=>{loading=false});
 }
}
function launch(k,t,manual=false){
 const r=run;
 r.active=r.was=k;r.at=t;r.ready=false;r.rest=null;r.candidate='';r.manual=manual;
 r.until=t+life[k]+(k==='peek'?6:1.2);
 if(k==='peek')warm();
 return k;
}
function trigger(kind,t,seen,generation){
 // The camera owns tracking and interaction priority. Never hold a manual
 // request for a future subject or a future connection.
 if(!['peek','glee','laugh','shock'].includes(kind)||!Number.isFinite(t+seen)||t-seen>.21||seen>t+.03)return false;
 reset();run.id=generation;run.last=seen;
 launch(kind,t,true);
 return true;
}
function active(t){
 return run.active&&t>=run.at&&t-run.at<life[run.active]&&t-run.last<=.62?run.active:'';
}
function read(d){
 // stand: how much of the last pose the camera layer still shows when numbers get lost.
 const held=!!d&&Number.isFinite(d.stand);
 if(!d||!d.bs||!Number.isFinite(d.now+d.seen)||(held?!(d.stand>0):d.now-d.seen>.21)||d.seen>d.now+.03){reset();return '';}
 const hole=run.last>=0&&d.seen-run.last>.225;
 if(run.id!==d.generation||d.seen<run.last||hole&&!(held&&run.active)){reset();run.id=d.generation;}
 else if(hole){run.candidate='';run.rest=null;}
 const r=run,t=d.seen,b=d.bs;
 if(d.now-r.at>=life[r.active]){r.active='';r.manual=false;}
 if(!d.auto&&!r.manual){reset();return '';}
 const now=t===r.last?felt.at(-1)||{}:moment(b,d,t);
 const mild=d.natural?.ready&&['wink','puff'].includes(d.natural.kind)?d.natural.kind:'';
 let choice=now.fire||mild||pose(b);if(!now.fire&&now.words&&(choice==='laugh'||choice==='shock'))choice='';const side=b.eyeBlinkLeft>b.eyeBlinkRight?1:-1;
 // Looking up with both brows raised normally also opens the eyes. A
 // Surprise highlight can accompany the door, but cannot cancel its hold.
 const door=r.active==='peek'||choice==='peek'||(r.candidate==='peek'&&t-r.good<.145);
 const gasp=now.near||[r.active,choice,r.candidate].includes('shock');
 if(d.busy||d.blocked||['tears','heat','huh','sly'].includes(d.reaction)||
   (d.reaction==='sad'&&!r.manual)||(d.reaction==='wow'&&!door&&!gasp&&!r.manual)){
   r.active=r.candidate='';r.manual=false;r.ready=false;r.rest=null;r.last=t;return '';
 }
 if(t===r.last)return r.active;
 r.last=t;
 if(!r.ready&&!r.active&&choice==='peek'&&!r.until)r.ready=true;
 // The mouth closes between each "ha". A smile that still shows the teeth keeps
 // the count, and so does a face squeezed by laughing whose mouth only half
 // closes. A host who talks with a smile does neither.
 const both=k=>Math.min(b[k+'Left']||0,b[k+'Right']||0);
 if(r.candidate==='laugh'&&choice!=='laugh'&&t-r.good<.22&&both('mouthSmile')>.42&&(both('mouthUpperUp')>.64||
    b.jawOpen>.12&&both('mouthSmile')>.6&&both('eyeSquint')>.38&&both('eyeBlink')>.34))return r.active;
 // A smile often comes first. Its sparkle may grow into the laugh, once.
 if(!r.ready&&!(choice==='laugh'&&r.was==='glee'&&!r.manual)){
   r.candidate=''; // a laugh that stopped half way must not count on into a later word
   if(!choice){r.rest??=t;if(t-r.rest>.36&&t>=r.until)r.ready=true;}else r.rest=null;
   return r.active;
 }
 if(!choice){
   // Bridge one weak packet during a quiet upward look, never count a
   // redraw or speech as a second measurement.
   if(r.candidate!=='peek'||t-r.good>=.145||b.jawOpen>.20||b.mouthFunnel>.28||b.mouthPucker>.28||
      Math.min(b.eyeLookUpLeft||0,b.eyeLookUpRight||0)<.2)r.candidate='';
   return '';
 }
 r.good=t;
 if(now.fire)return launch(now.fire,t);
 if(mild){r.side=side;return launch(mild,t);} // the face reader has already waited
 if(r.candidate!==choice||choice==='wink'&&r.side!==side){
   r.candidate=choice;r.start=t;r.count=1;r.side=side;
   if(choice==='peek')warm();
   return '';
 }
 // Without the teeth to go by, a laugh has to stay open longer than quick talk does.
 const teeth=Math.min(b.mouthUpperUpLeft||0,b.mouthUpperUpRight||0)>.64;
 if(++r.count<(choice==='peek'?5:3)||t-r.start<(choice==='laugh'&&!teeth?.47:hold[choice]))return '';
 return launch(choice,t);
}
function shine(c,x,y,r,angle,ink){
 c.save();c.translate(x,y);c.rotate(angle);
 const g=c.createRadialGradient(0,0,0,0,0,r*1.65);
 g.addColorStop(0,ink);g.addColorStop(1,'transparent');c.fillStyle=g;c.globalAlpha*=.52;
 c.fillRect(-2*r,-2*r,4*r,4*r);c.globalAlpha/=.52;
 c.beginPath();c.moveTo(0,-r);
 for(let i=0;i<4;i++){c.quadraticCurveTo(.105*r,-.105*r,r,0);c.rotate(Math.PI/2);}
 c.fillStyle='#fffcdf';c.strokeStyle=ink;c.lineWidth=1.2;c.stroke();c.fill();c.restore();
}
const LOOK={species:'rabbit',coat:'moon',eyes:'ocean',mark:'star',head:'none',wrists:'kandi',neck:'none',mask:'none',prop:'none'};
// He dances to the song that is playing. When it is quiet he waves.
function guest(c,y,h,t){
 if(!art||!root.MochiDoll?.draw)return false;
 let beat=-1;try{beat=root.RVMochiLive?.beat?.()??-1;}catch(_){/* no song to dance to */}
 const song=Number.isFinite(beat)&&beat>=0;
 root.MochiDoll.draw(c,art,LOOK,0,y,h,t,song?beat:-1,0,song?{cheer:.34,id:2}:{hello:1,id:2});return true;
}
function hole(c,t,u){
 const k=smooth(t/.45)*smooth((3.55-t)/.43),w=.64*u,h=.49*u;
 c.save();c.translate(0,-.465*u);c.scale(k,k);
 const shell=c.createLinearGradient(-w/2,0,w/2,0);
 ['#582511','#f6b757','#ffefbc','#b44623','#491324','#ffbc62'].forEach((col,i)=>shell.addColorStop(i/5,col));
 const frame=(pad,color)=>{c.beginPath();c.roundRect(-w/2-pad,-h/2-pad,w+2*pad,h+2*pad,u*.09);c.fillStyle=color;c.fill();};
 c.shadowBlur=.055*u;c.shadowColor='#270611';frame(.034*u,shell);c.shadowBlur=0;
 const glow=c.createRadialGradient(0,h*.46,0,0,h*.46,h);
 glow.addColorStop(0,'#ff712b');glow.addColorStop(.52,'#70162b');glow.addColorStop(1,'#120e1a');frame(0,glow);
 c.save();c.clip();
 const y=h*(.53+1.22*(1-smooth((t-.48)/.42)*smooth((3.1-t)/.36)));
 if(!guest(c,y,h*.98,t)){c.fillStyle='#fff2dd';for(const [x,z,a,b] of [[-.15,-.84,.073,.23],[.15,-.84,.073,.23],[0,-.36,.34,.39]]){c.beginPath();c.ellipse(x*h,y+z*h,a*h,b*h,0,0,7);c.fill();}
 for(const x of [-.13,.13]){c.beginPath();c.arc(x*h,y-.43*h,h*.054,0,7);c.fillStyle='#220c20';c.fill();}}
 c.restore();
 const open=smooth((t-.15)/.43)*smooth((3.38-t)/.47);
 for(const side of [-1,1]){
   c.save();c.translate(side*w/2,0);c.scale(-side,1);
   const x=w*.5*Math.cos(open*2.52),dy=.095*u*Math.sin(open*2.52);
   c.beginPath();c.moveTo(0,-h*.5);c.lineTo(x,-h*.5-dy);c.lineTo(x,h*.5+dy);c.lineTo(0,h*.5);c.closePath();
   c.fillStyle='#591127';c.fill();c.strokeStyle=shell;c.lineWidth=.018*u;c.stroke();
   c.beginPath();c.arc(x*.8,0,u*.025,0,7);c.fillStyle='#ffe798';c.fill();c.restore();
 }
 if(t>1&&t<2.85){
   const p=smooth((t-1)/.14)*smooth((2.85-t)/.2);
   c.translate(w*.51,-h*.56);c.rotate(-.14);c.scale(p,p);
   c.fillStyle='#fff2dd';c.beginPath();c.roundRect(-u*.16,-u*.097,u*.32,u*.19,u*.08);c.fill();
   c.fillStyle='#50132b';c.font='900 '+Math.max(9,.128*u)+'px Bahnschrift, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('HI!',0,1);
 }c.restore();
}
// The forehead opens on the measured head. Without the graphics card the older
// hatch takes over, laid on the same spot and turned the same way.
function peek(c,f,t,box,u){
 const v=f.live,pose=v?.pose?.pin?.(151);
 if(pose){
   const g=root.RVFaceGlass;
   if(g?.hatch?.(c,{W:v.W,H:v.H,pose},t,(q,y,h)=>guest(q,y,h,t))===true){
     const a=t-1.0,p=pose.at([.66,1.05,0]);
     if(a>0&&a<1.75){c.save();c.setTransform(1,0,0,1,0,0);root.RVFaceProps?.part?.(c,'hi',4+3.4*Math.sin(a*5.5),Math.max(u*.32,Math.min(v.W-u*.32,p[0])),Math.max(u*.24,p[1]),u*.0052*smooth(a/.15)*(1+.34*Math.sin(a*21)*Math.exp(-a*6.5))*smooth((1.75-a)/.18),.12+.06*Math.sin(a*9),1,.4);c.restore();}
     return;
   }
 }
 c.save();
 try{
   if(pose&&c.setTransform){ // the drawn door, on the same spot and turned with the head
     const m=pose.at([0,.595,.21]),x=pose.at([.5,.595,.21]),y=pose.at([0,.095,.21]),n=pose.dir([0,.3,.95])[2],k=2/u;
     if(n<.2)return;
     c.setTransform((x[0]-m[0])*k,(x[1]-m[1])*k,(y[0]-m[0])*k,(y[1]-m[1])*k,m[0],m[1]);c.translate(0,(root.RVFaceProps?.hatch&&root.RVFaceProps.art?.()!==false?.76:.465)*u);
   }
   if(!root.RVFaceProps?.hatch?.(c,t,pose?{...box,up:9}:box,(y,h)=>guest(c,y,h,t)))hole(c,t,u);
 }finally{c.restore();}
}
function paint(c,f,d){
 const kind=read(d);if(!f?.lm||!f.to)return;
 const pt=i=>f.to(f.lm[i*3],f.lm[i*3+1]),a=pt(33),b=pt(263);
 const u=Math.hypot(b[0]-a[0],b[1]-a[1]),t=d.now-run.at;
 if(!(u>38&&u<f.W*.8))return;
 const flip=a[0]>b[0]?-1:1,cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,ear=pt(234),far=pt(454);
 const box={u,sc:Math.max(Math.hypot(far[0]-ear[0],far[1]-ear[1]),1.45*u)/200,left:cx/u,right:(f.W-cx)/u,up:cy/u,side:run.side*flip};
 if(!kind){
   // Nothing special is playing: a warm smile may still send up a few hearts.
   if(d.auto&&!d.busy&&!d.blocked&&root.RVFaceProps?.aside){c.save();try{c.translate(cx,cy);root.RVFaceProps.aside(c,d.now,d.energy,box);}finally{c.restore();}}
   return;
 }
 if(!(t>=0&&t<life[kind]))return;
 c.save();
 try{
   c.translate((a[0]+b[0])/2,(a[1]+b[1])/2);
   c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0])+(a[0]>b[0]?Math.PI:0));
   c.globalAlpha*=smooth(t/.12)*smooth((life[kind]-t)/.31);
   if(kind==='peek')peek(c,f,t,box,u);
   else if(root.RVFaceProps?.cue?.(c,kind,t,box));
   else if(kind==='sour'){
     for(const s of [-1,1])for(let i=0;i<3;i++){
       const p=(t*.86+i/3)%1;
       c.save();c.globalAlpha*=Math.sin(p*Math.PI)*.83;c.translate(s*u*(.62+.085*i),u*(.31-.8*p));
       const r=u*(.021+.041*p);c.beginPath();c.arc(0,0,r,0,7);c.fillStyle='#7a9b2499';c.fill();
       c.strokeStyle='#d3ff66';c.lineWidth=1.5;c.stroke();c.beginPath();c.arc(0,0,.73*r,3.7,5);c.strokeStyle='#fff';c.stroke();c.restore();
     }
   }else for(const s of [-1,1]){
     if(kind==='wink'&&s!==run.side*(a[0]>b[0]?-1:1))continue;
     for(let j=0;j<4;j++){
       const p=(t-.09*j)/(kind==='glee'?1.5:.77);if(p<=0||p>=1)continue;
       const r=u*(j===0?.119:.054)*Math.sin(Math.PI*Math.pow(p,.62));
       shine(c,u*s*(.51+.26*p+.047*j),u*(.12-.44*p+.082*j),r,p*.98,j%2?'#ff6187':'#ffaa45');
     }
   }
 }finally{c.restore();}
}
root.RVFaceExtras={paint,reset,trigger,active,warm};
if(typeof module==='object'&&module.exports)module.exports={pose,read,reset};
})(typeof window==='object'?window:globalThis);
