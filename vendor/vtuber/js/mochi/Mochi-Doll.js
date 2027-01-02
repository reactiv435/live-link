/* Illustration renderer. All times in seconds. No access to cameras, host services or live accounts. */
(function(root){
'use strict';
const names=[];
const sheets=[{"id":"part0","image":"Mochi-F2-Parts.png","rect":[35,32,635,870]},{"id":"part1","image":"Mochi-F2-Parts.png","rect":[635,105,998,823]},{"id":"part2","image":"Mochi-F2-Parts.png","rect":[1121,105,1479,823]},{"id":"part3","image":"Mochi-F2-Parts.png","rect":[1500,210,1704,414]},{"id":"part4","image":"Mochi-F2-Parts.png","rect":[1501,508,1711,674]},{"id":"view0","image":"Mochi-F2-Views.png","rect":[38,29,516,700]},{"id":"view1","image":"Mochi-F2-Views.png","rect":[570,30,1051,700]},{"id":"view2","image":"Mochi-F2-Views.png","rect":[1117,24,1595,700]},{"id":"view3","image":"Mochi-F2-Views.png","rect":[1652,31,2136,700]}];
const plans={};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},cyc=x=>x-Math.floor(x);
const TAU=Math.PI*2;
function round(c,x,y,w,h,r){
 c.beginPath();c.roundRect(x,y,w,h,r);c.closePath();
}
function light(c,x,y,w,h,rgba){
 c.save();c.translate(x,y);c.scale(w,h);const r=c.createRadialGradient(0,0,0,0,0,1);
 r.addColorStop(0,rgba);r.addColorStop(1,'rgba(225,55,8,0)');c.fillStyle=r;c.fillRect(-1,-1,2,2);c.restore();
}
function heart(c,x,y,r,tone,alpha,spin=0){
 c.save();c.translate(x,y);c.rotate(spin);c.scale(r/10,r/10);c.globalAlpha*=alpha;c.fillStyle=tone;
 c.beginPath();c.moveTo(0,8);c.bezierCurveTo(-2,6,-11,1,-9,-5);c.bezierCurveTo(-8,-10,-3,-11,0,-6);c.bezierCurveTo(3,-11,8,-10,9,-5);c.bezierCurveTo(11,1,2,6,0,8);c.fill();
 c.lineWidth=.75;c.strokeStyle='#ffd389';c.stroke();
 c.fillStyle='#fff6de';c.beginPath();c.ellipse(-5,-5,1.5,1,.2,0,TAU);c.fill();c.restore();
}
async function prepare(path="",size=184){
 const src=new Map();for(const s of sheets)if(!src.has(s.image)){const im=new Image();im.src=path+s.image;src.set(s.image,im)}
 const [rocker]=await Promise.all([root.MochiRocker?.prepare(path,size),...[...src.values()].map(im=>im.decode()),root.MochiLook?.prepareHats?.()]);
 const art=sheets.map(s=>{
  const [x,y,r,ymax]=s.rect,w=r-x,h=ymax-y,k=w/h;
  const layer=document.createElement('canvas');layer.height=size;layer.width=Math.round(size*k);
  // One-time art surfaces only. Keep the first crowd's blend passes off
  // the main graphics queue. The live stage and labels stay unchanged.
  const a=layer.getContext('2d',{willReadFrequently:true});a.imageSmoothingEnabled=true;a.imageSmoothingQuality='high';a.drawImage(src.get(s.image),x,y,w,h,0,0,layer.width,size);
  const shade=document.createElement('canvas');shade.width=layer.width;shade.height=layer.height;
  const b=shade.getContext('2d',{willReadFrequently:true});b.drawImage(layer,0,0);b.globalCompositeOperation='source-in';b.fillStyle='#231010';b.fillRect(0,0,layer.width,layer.height);
  return {layer,k,shade};
 });
 if(rocker)art.rocker=rocker;
 return art;
}
// Each rabbit keeps one drawing of its face. Every joint samples the same continuous clock.
// Feet have an explicit support phase. Both ears follow the shoulder with a damped delay.
function kinetic(s,t,b,wantMusic,energy,hello,group,entrance,calm,mix=1){
 const index=s.i,f=index*.61803398875%1,h=s.h;
 const start=Math.max(0,b),strength=wantMusic&&!calm?ease(start/.62)*clamp(mix):0;
 const yawPhase=(index%7)*.154;
 const gap=.026+.115*f+.35*(s.x/360)*(.5+.5*Math.cos(start*TAU/16));
 const beat=start-gap,theta=Math.PI*beat,accent=cyc(beat),tempo=beat*TAU;
 const wind=(.57+.43*Math.sin(beat*TAU/8+.33+index*.15))*strength;
 const breath=Math.sin(t*3.02+s.i*2.45),breathOffset=.75*Math.sin(t*2.1+f*6);
 const leftRight=Math.sin(theta-.47+yawPhase*.45);
 const dance=leftRight*strength;
 const baseHop=clamp((accent-.08)/.71);
 const travel=4*baseHop*(1-baseHop);
 const legArc=travel*ease(travel/.22);
 const tapPulse=.5-.5*Math.cos(2.61*TAU*t+index*.61);
 const lift=(1.2+1.05*breath)*(1-strength)+strength*(1.3+.8*Math.sin(theta-.9)+(3.8+2.1*wind+1.1*f)*legArc);
 const crouch=strength*Math.pow(Math.max(0,Math.cos(tempo-.35)),5)*1.6;
 const wave=energy*(.34+.66*tapPulse);
 const hopping=(calm?.38:1)*(7.2*wave+group*6.2);
 const rise=lift-crouch+hopping+entrance;
 const torsoSide=3.1*dance+1.6*strength*Math.sin(.5*theta+s.i*.94)+breathOffset;
 const lean=(.010*s.tilt+.018*breath)+strength*(.113+.042*f)*Math.sin(theta-.36+yawPhase*.38)+.034*wind*Math.sin(tempo+.17)+(.07*energy+.06*hello)*Math.sin(t*12.12+index);
 const weight=clamp((1+leftRight)*.5);
 const lkick=Math.pow(weight,2)*legArc*strength,rkick=Math.pow(1-weight,2)*legArc*strength;
 const separation=1-Math.min(1,Math.abs(.5-weight)*2);
 const massJump=legArc*(2.55+3.35*wind)*strength+hopping*.91+entrance;
 const delayAngle=theta-.96+yawPhase*.44;
 const earSway=.025*breath+.084*strength*Math.sin(delayAngle)+.052*energy*Math.sin(t*13.5-1.3+index);
 const delayedBounce=.5-.5*Math.cos(tempo-.9);
 const earSpread=.133+.067*wind+.069*delayedBounce*strength+.025*Math.sin(2.6*t+f*4)+.14*wave+.10*group+.0032*Math.max(0,entrance);
 const ears=[earSpread+earSway,-earSpread+earSway];
 // A foot stays at its landing point until it takes off. In the air the hips carry it.
 const flight=clamp((massJump+1.4)/7.2)*strength;
 const drift=flight*(torsoSide-34*lean)*.55;
 const footL={x:-16.5-5.1*lkick+drift,y:-5.5-massJump-8.75*lkick-1.1*separation*strength,a:-.03-.56*lkick};
 const footR={x:16.5+5.1*rkick+drift,y:-5.5-massJump-8.75*rkick-1.1*separation*strength,a:.03+.56*rkick};
 const cheer=Math.max(group,energy),hit=Math.sin(theta-.72);
 const clap=Math.pow(.5+.5*Math.cos(tempo-.70),2.8)*strength*(index%3===1?.94:.36);
 const arms=[-1,1].map((side,j)=>{
   const waveHand=hello*(side===1?1:.19);
   const push=clamp(.4+side*hit*.63);
   const pump=(.5+.5*Math.sin(t*TAU*2.44+side*.54+index*.61));
   const extra=cheer*(.47+.53*pump);
   const danceStretch=strength*(1-.39*cheer);
   const reach=clamp(waveHand+.84*extra+.4*wind*push);
   const x=side*(14.7+3*push*danceStretch-5*clap+19*reach+3.3*waveHand*Math.sin(16*t)) -7.2*danceStretch*hit;
   const y=-34.2-1.6*breath-10*danceStretch*push-2.8*clap-27*reach-4*extra-3.8*waveHand*Math.cos(16*t);
   return {x,y,a:-side*(.22*push*danceStretch+.69*reach),z:1+.065*push*danceStretch+.05*extra};
 });
 return {i:index,dx:torsoSide*h/100,lift:rise*h/100,lean,torsoSide,rise,ears,feet:[footL,footR],arms,energy,hello,group};
}

const viewType=[0,6,5,6,0,0,5,6,7,0,7,6,0,6,6,7,0,5,0,8,8,6,7,0,5,6,0,8,7,8];
// Limit each palette to four finishes and reuse the canvases across the entire
// room. Iris coordinates live in the source art so blink, profile, mirror and
// three-quarter views keep the original pupils and catchlights.
const furs={rose:['#ff779f','#ffd3df'],frost:['#73cdef','#c2edf8'],lilac:['#ad76ff','#e2d0ff']};
const irises={ocean:'#328ce4',grape:'#b546ec',amber:'#ffbd13'};
const gaze={0:[[249,304,58,54,0],[443,293,55,53,0]],
  6:[[814,248,43,43,.16],[940,225,29,40,-.38]],7:[[1243,241,17.8,43,.51]]};
function sheetFor(item,index,look){
 const styled=root.MochiSkin?.sheet(item,index,look,sheetFor);
 if(styled)return styled;
 const coat=Object.hasOwn(furs,look?.coat)?look.coat:'moon';
 const eyes=gaze[index]&&Object.hasOwn(irises,look?.eyes)?look.eyes:'cocoa';
 if(coat==='moon'&&eyes==='cocoa')return item.layer;
 const key=coat+'-'+eyes;
 const cache=item.colors||(item.colors=new Map());
 if(cache.has(key))return cache.get(key);
 const src=item.layer,img=document.createElement('canvas');img.width=src.width;img.height=src.height;
 const c=img.getContext('2d',{willReadFrequently:true}),w=img.width,h=img.height;
 c.drawImage(src,0,0);
 if(coat!=='moon'){
   const [hue,velvet]=furs[coat];
   c.globalCompositeOperation='color';c.globalAlpha=index===1||index===2?.40:.8;c.fillStyle=hue;c.fillRect(0,0,w,h);
   c.globalCompositeOperation='multiply';c.globalAlpha=.87;c.fillStyle=velvet;c.fillRect(0,0,w,h);
   c.globalAlpha=1;c.globalCompositeOperation='destination-in';c.drawImage(src,0,0);
   // Keep the original expression clear through the coloured coat.
   if(index===0||index===5||index===6||index===7){
     const clear=document.createElement('canvas');clear.width=w;clear.height=h;
     const q=clear.getContext('2d',{willReadFrequently:true});q.drawImage(src,0,0);q.globalCompositeOperation='destination-in';
     q.translate(w*(item.clear||(index===6?.64:index===7?.25:.50)),h*.39);q.scale(w*.426,h*.251);
     const r=q.createRadialGradient(0,0,.48,0,0,1);
     r.addColorStop(0,'#fff');r.addColorStop(1,'rgba(255,255,255,0)');q.fillStyle=r;q.fillRect(-1,-1,2,2);
     c.globalCompositeOperation='source-over';c.drawImage(clear,0,0);
   }
 }
 if(eyes!=='cocoa'){
   const [sx,sy,ex,ey]=sheets[index].rect;
   c.save();c.scale(w/(ex-sx),h/(ey-sy));c.translate(-sx,-sy);
   for(const [x,y,rx,ry,angle] of gaze[index]){
     c.save();c.translate(x,y);c.rotate(angle);c.scale(rx,ry);
     c.beginPath();c.arc(0,0,1,0,TAU);c.clip();
     c.globalAlpha=1;c.globalCompositeOperation='color';c.fillStyle=irises[eyes];c.fillRect(-1,-1,2,2);
     c.globalCompositeOperation='screen';c.globalAlpha=.46;c.strokeStyle=irises[eyes];c.lineWidth=.21;
     c.beginPath();c.arc(0,0,.84,.35,Math.PI-.18);c.stroke();c.restore();
   }
   c.restore();
 }
 if(cache.size>=16)cache.delete(cache.keys().next().value);
 cache.set(key,img);return img;
}

  // Front-facing F2 only. Reuse the actual tinted iris and its painted
  // catchlight. The eye rounds forward as the surrounding plush compresses.
  function popEyes(c,layer,w,h,amount,squash,opacity){
    const [x0,y0,x1,y1]=sheets[0].rect,sw=x1-x0,sh=y1-y0;
    const k=clamp(amount,0,1.13),press=clamp(squash,0,.42);
    const sx=layer.width/sw,sy=layer.height/sh;
    c.save();c.globalAlpha=opacity*ease(k/.26);
    c.scale(w/sw,h/sh);c.translate(-x0-sw*.5,-y0-sh*.5);
    for(let i=0;i<2;i++){
      const [x,y,rx,ry]=gaze[0][i],side=i?1:-1;
      c.save();c.translate(x+side*(13+13*k),y-6-11*k);
      c.scale(1+.19*k,(1+.37*k)*(1+.56*press)/(1-press));
      const shell=c.createRadialGradient(-22,-26,7,0,0,83);
      shell.addColorStop(0,'#fffefa');shell.addColorStop(.66,'#fff7ec');
      shell.addColorStop(.9,'#e8c9b8');shell.addColorStop(1,'#b78274');
      c.beginPath();c.ellipse(0,0,78,69,0,0,TAU);
      c.fillStyle=shell;c.fill();c.strokeStyle='#482324';c.lineWidth=6.5;c.stroke();
      c.save();c.translate(-side*12,2);
      c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU);c.clip();
      c.drawImage(layer,(x-rx-x0)*sx,(y-ry-y0)*sy,rx*2*sx,ry*2*sy,-rx,-ry,rx*2,ry*2);
      c.restore();
      c.beginPath();c.ellipse(0,0,78,69,0,Math.PI+.21,TAU-.12);
      c.strokeStyle='#27191c';c.lineWidth=10;c.stroke();
      c.restore();
    }
    c.restore();
  }
// A miniature envelope fold hides the lower body. Draw the original F2 paws
// after this fold so the guest can hang on and wave over the satin piping.
function lip(c,y){
 c.moveTo(-46,y-3.2);c.bezierCurveTo(-16,y+3.4,16,y+3.4,46,y-3.2);
}
function pocketRim(c,y,k){
 c.save();c.globalAlpha*=k;
 const velvet=c.createLinearGradient(0,y-4,0,y+11);
 velvet.addColorStop(0,'#330820');velvet.addColorStop(.32,'#a31740');
 velvet.addColorStop(.61,'#760927');velvet.addColorStop(1,'rgba(65,3,24,0)');
 c.beginPath();lip(c,y);c.quadraticCurveTo(42,y+11,0,y+12);
 c.quadraticCurveTo(-42,y+11,-46,y-3.2);c.fillStyle=velvet;c.fill();
 c.beginPath();lip(c,y);c.strokeStyle='#39091d';c.lineWidth=4;c.stroke();
 c.beginPath();lip(c,y+.75);c.strokeStyle='#f99791';c.lineWidth=1.55;c.stroke();
 c.beginPath();lip(c,y+3.1);c.strokeStyle='#d46a6e';c.lineWidth=.93;
 c.setLineDash([2.55,3.4]);c.stroke();
 c.restore();
}
  // The soft shadow under a paw: made once (Jan 1), it used to be made for every paw in every picture.
  let shade=null;
  function pawShade(){
    if(shade)return shade;
    shade=document.createElement('canvas');shade.width=shade.height=64;
    const g=shade.getContext('2d');g.translate(32,32);g.scale(32,32);
    const k=g.createRadialGradient(0,0,0,0,0,1);
    k.addColorStop(0,'rgba(97,35,16,.46)');k.addColorStop(.64,'rgba(107,43,15,.22)');k.addColorStop(1,'rgba(63,19,9,0)');
    g.fillStyle=k;g.fillRect(-1,-1,2,2);return shade;
  }
  function poseMochi(c,art,s,rig,highlight,opacity,calm){
 const {x,y,h,i}=s,b=s.faceView??viewType[i]??0,dir=s.facing||(x>194?-1:1);
 if(s.look?.species==='rocker')return art.rocker&&root.MochiRocker?.pose(c,art.rocker,s,rig,highlight,opacity,calm,b,lip,pocketRim);
 const shadow=clamp((1-s.lit)*.84+(calm?.21:0)-(highlight?.10:0)-rig.energy*.22,0,.45);
 const outfit=s.look,wear=outfit&&root.MochiLook;
 const near=b===0||b===5||b===6;
 // Teeth in the host's neck: the head is turned that way and wears its things there.
 const jaw=b===0&&s.mug==='chomp'&&root.MochiFaces?.jaws?.()?(s.jaw<0?-1:1):0;
 c.save();c.translate(x,y);c.scale(h/100,h/100);c.globalAlpha=opacity;
 function part(index,x,y,w,height,r=0,fx=.5,fy=.5,mirror=false,sh=0){
  const item=art[index];c.save();c.translate(x,y);c.rotate(r);if(mirror)c.scale(-1,1);
      const layer=sheetFor(item,index,outfit);
      c.drawImage(layer,-w*fx,-height*fy,w,height);
      const mug=index===0&&s.mug&&root.MochiFaces?.rabbit(s.mug,item.layer,o=>sheetFor(o,0,{coat:outfit?.coat,eyes:'cocoa'}));
      if(mug)c.drawImage(mug,-w*fx,-height*fy,w,height);
  const dark=clamp(shadow+sh,0,.68);
  if(dark>.006){c.globalAlpha=opacity*dark;c.drawImage(item.shade,-w*fx,-height*fy,w,height)}
      if(index===0&&jaw)root.MochiFaces.bite(c,'rabbit',-w*fx,-height*fy,w,height,s.fold||0);
      else if(index===0&&s.eyes>.012)popEyes(c,layer,w,height,s.eyes,s.squash,opacity);
      c.restore();
 }
 function bothFeet(){
  // Keep the hip tucked into the lower body. The ankle pivots from there
  // to its own landing point, so even a high kick remains connected.
  rig.feet.forEach((v,index)=>{
   const side=index?1:-1,[hipX,hipY]=point(side*13.2,-18.4);
   const spanX=v.x-hipX,spanY=v.y-hipY;
   const length=Math.hypot(spanX,spanY),rotation=-Math.atan2(spanX,spanY);
   if(length>4){
    part(3,(hipX+v.x)*.5,(hipY+v.y)*.5,12.3,length+6.2,rotation,.5,.5,false,.23);
   }
   part(4,v.x,v.y,19.6,15.75,v.a,.5,.595,index===1,.028);
  });
 }
 const sn=Math.sin(rig.lean),cs=Math.cos(rig.lean);
 function point(dx,dy){return [rig.torsoSide+dx*cs-(dy+48)*sn,-48-rig.rise+dx*sn+(dy+48)*cs]}
 function ear(j,behind){
  const side=j?1:-1;
  const [u,v]=point(side*(b===8?13.6:b===7?8.5:b===6?17.7:19.5)+(b===7?dir*1.4:b===6?dir*.7:0),b===8?-88:-85.5);
  const h=b===8?94.6:92.8;
  const bank=rig.ears[j]+rig.lean*.24;
  part(j?2:1,u,v,b===7?51.5:48.6,h,bank,j?.132:.868,.079,false,behind?.078:.012);
 }
 // Give lifted strings room to turn around the far side of the bunny.
 // Keep the eyes and front paws above the inner arc, even in a squeeze.
 const deep=b===0&&(s.carried||s.cord>0)&&!!wear?.pairs&&(Object.hasOwn(wear.pairs,outfit.prop)||outfit.prop==='poi');
 const hand=(j,back=false,cord=false)=>{
   const arm=rig.arms[j],f=j?1:-1;
   let xx=arm.x,yy=arm.y;
   if(b===6)xx+=dir*7.2;if(b===7)xx=dir*(27+f*dir*9+(Math.abs(xx)-14)*.56);
   if(b===8)xx=f*(27+(Math.abs(xx)-10)*.85);
   const [u,v]=point(xx,yy);
   const z=arm.z*(back?.88:1)*(b===6&&f===dir?.91:1);
   if(cord){
    wear.paw(c,j,u,v,arm.a,z,outfit,s.clock||0,s.beat||0,h<85,false,s.cord??!!s.carried,s.cordAt,"cord",calm);
    return;
   }
   if(!back){
    c.save();c.translate(u+.85,v+3.25);c.scale(13*z,10*z);
    c.drawImage(pawShade(),-1,-1,2,2);c.restore();
   }
   part(3,u,v,20.1*z,20.4*z,arm.a,.5,.5,false,back?.17:0);
   if(wear)wear.paw(c,j,u,v,arm.a,z,outfit,s.clock||0,s.beat||0,h<85,back,s.cord??!!s.carried,s.cordAt,deep?"beads":"all",calm);
 }
 const tuck=b===0&&s.pocket,edge=tuck?5-47*tuck:0;
 if(tuck){
  c.save();c.beginPath();lip(c,edge);
  c.lineTo(96,edge-2);c.lineTo(96,-168);
  c.lineTo(-96,-168);c.lineTo(-96,edge-2);c.closePath();c.clip();
 }
 if(b===8){hand(0,true);hand(1,true)}
 if(near){ear(0,true);ear(1,true)}
 else if(b===7){ear(dir===1?1:0,true);hand(dir===1?0:1,true)}
 bothFeet();
 if(deep){hand(0,false,true);hand(1,false,true);}
 const [cx,cy]=point(0,-52.8);
 part(b,cx,cy,b===7?74.6:78.4,96.4,rig.lean,.5,.5,b===6?dir<0:b===7?dir>0:jaw<0);
 const on=jaw?(dx,dy)=>point(dx-(dy<-50&&dy>-86?7*jaw:0),dy):point,wb=jaw?6:b,wd=jaw?-jaw:dir;
 root.MochiMask?.wear(c,wb,wd,rig,outfit,on,s);
 if(wear)wear.body(c,wb,wd,rig,outfit,on,s.clock||0,calm,h,s.beat??-1,s);
 if(tuck){c.restore();pocketRim(c,edge,tuck);}
 if(b===8){
   ear(0,false);ear(1,false);
   const tail=point(0,-17);
   part(3,tail[0],tail[1],24,23,.03);
 }else if(b===7){
   ear(dir===1?0:1,false);hand(dir===1?1:0);
 }else{
   hand(0);hand(1);
 }
 c.restore();
}


function draw(c,art,look,x,y,h,t=0,beat=-1,faceView=0,params={}){
 const s={i:params.id||0,x,y,h,tilt:0,lit:1,carried:!!params.carried,look,clock:t,beat,faceView};
 const rig=kinetic(s,t,Math.max(0,beat),beat>=0,params.cheer||0,params.hello||0,0,0,false,.85);
 root.MochiLook?.adjust(rig,look,t);
 poseMochi(c,art,s,rig,true,1,false);
}
// One dyed piece per step, for the coats and eyes of the starter bodies (audience.js).
function *warm(art){
 for(const coat of ['moon','rose','frost'])for(const eyes of ['cocoa','ocean','grape'])for(let i=0;i<9;i++)if(art[i]?.layer){sheetFor(art[i],i,{species:'rabbit',coat,eyes});yield;}
}
root.MochiDoll={prepare,warm,draw,pose:poseMochi,kinetic,viewType};
})(globalThis);
