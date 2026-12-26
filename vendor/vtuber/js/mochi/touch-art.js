// The ring under the hand (playtest 22, items 12 and 13). A gold and ruby ring rises round the nearest Mochi as soon as
// a hand comes close. Its stones light from the back to the clasp in front while an open hand waits: that is the timer.
// The same ring shows a free seat on a shoulder or the head. One rendered sheet (assets/mochi/Mochi-Ring.png): asleep,
// burning, and only its light. The back half lies behind the Mochi and the front half before it. No blur, no particles.
(function(root){
'use strict';
const LINE=.4247,ASPECT=.5804,TILT=.42;      // where the ring's middle is on a picture, height by width, floor angle
let img=null,ok=false;
try{
  img=new root.Image();img.onload=()=>{ok=img.naturalWidth>0;};img.onerror=()=>{ok=false;};img.src='assets/mochi/Mochi-Ring.png';
}catch(_){img=null;}
const ready=()=>ok;
const ease=v=>v<=0?0:v>=1?1:1-(1-v)**3;
// One half of one picture. k 0 asleep, 1 burning, 2 light.
function half(c,k,w,front){
  const W=img.naturalWidth,H=img.naturalHeight/3,cut=LINE*H,h=w*ASPECT;
  if(front)c.drawImage(img,0,k*H+cut,W,H-cut,-w/2,0,w,h*(1-LINE));
  else c.drawImage(img,0,k*H,W,cut,-w/2,-h*LINE,w,h*LINE);
}
// The part that is lit: from the back, round both sides, to the clasp.
function lit(c,fill,w,front){
  if(fill<.985){
    c.beginPath();c.moveTo(0,0);
    const a=Math.PI*fill*(1-.10*(1-fill)),n=18;
    for(let i=0;i<=n;i++){const v=-Math.PI/2-a+2*a*i/n;c.lineTo(w*Math.cos(v),w*TILT*Math.sin(v)*1.6);}
    c.closePath();c.clip();
  }
  half(c,2,w,front);half(c,1,w,front);
}
function ring(c,x,y,w,alpha,fill,front,angle=0){
  if(!(alpha>.01&&w>4))return;
  c.save();c.globalAlpha*=Math.min(1,alpha);c.translate(x,y);if(angle)c.rotate(angle);
  half(c,0,w,front);
  if(fill>.01)lit(c,fill,w,front);
  c.restore();
}
// Where the ring lies: on the floor under the paws, a little smaller while it rises and while the fingers close.
function part(c,r,s,front){
  if(!ok||!s||s.p!==r.p||!(s.amount>.01)||r.vis<.5||r.weight>.3&&!r.own)return;
  const up=ease(s.amount);
  ring(c,r.x,Math.min(622,r.y-.10*r.h),r.h*2.05*(.80+.20*up)*(s.pinch?.94:1),up*r.vis,s.hold,front);
}
// The moment a Mochi is taken: the burning ring opens and is gone in a third of a second.
function done(c,s,t){
  const d=s?.done;if(!ok||!d)return;
  const u=(t-d.at)/.32;if(!(u>=0&&u<1))return;
  const w=d.h*2.05*(1+.55*ease(u)),a=(1-u)**1.5;
  ring(c,d.x,Math.min(622,d.y-.10*d.h),w,a,1,false);ring(c,d.x,Math.min(622,d.y-.10*d.h),w,a,1,true);
}
// A free seat. It fills while the Mochi is held still over it.
function seat(c,m){
  if(!ok||!m||!(m.amount>.01))return false;
  const w=m.h*1.72,a=m.amount*(.72+.28*m.ready);
  ring(c,m.x,m.y,w,a,m.fill||0,false,m.angle);ring(c,m.x,m.y,w,a,m.fill||0,true,m.angle);
  return true;
}
root.RVMochiTouchArt={ready,back:(c,r,s)=>part(c,r,s,false),front:(c,r,s)=>part(c,r,s,true),done,seat};
})(globalThis);
