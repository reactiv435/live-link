/* Mochi impacts and mess: fur, dust and small enamel and gold chips when
 * bodies meet; tomatoes, wet splats and drips; the bite mark; dizzy stones.
 * Everything is a lit picture from assets/mochi/Mochi-Impact.png, modelled in
 * the brand's own 3D kit. If the picture is missing nothing is drawn and the
 * acts carry on. Units are the crowd's own 360 x 640 picture, times are
 * seconds since the moment of contact.
 */
(function(root){
'use strict';
const tau=Math.PI*2,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,k)=>a+(b-a)*k,ease=v=>{v=clamp(v);return v*v*(3-2*v);};
// Where each picture sits on the sheet: x, y, width, height.
const F={splat0:[0,0,456,456],splat1:[458,0,456,456],drip0:[916,0,64,277],drip1:[0,458,64,277],puff0:[66,458,176,176],puff1:[244,458,176,176],puff2:[422,458,176,176],
  tomato0:[600,458,128,128],tomato1:[730,458,128,128],tomato2:[860,458,128,128],tomato3:[0,737,128,128],tomato4:[130,737,128,128],tomato5:[260,737,128,128],tomato6:[390,737,128,128],tomato7:[520,737,128,128],
  bite:[650,737,112,112],tuft0:[764,737,104,104],tuft1:[870,737,104,104],tuft2:[0,867,104,104],
  ruby0:[106,867,56,56],ruby1:[164,867,56,56],ruby2:[222,867,56,56],ruby3:[280,867,56,56],gold0:[338,867,56,56],gold1:[396,867,56,56],gold2:[454,867,56,56],gold3:[512,867,56,56],
  stone0:[570,867,56,56],stone1:[628,867,56,56],stone2:[686,867,56,56],stone3:[744,867,56,56]};
const WIDTH=1024,HEIGHT=971;
let sheet=null;
async function prepare(path){
  if(sheet)return true;
  const im=new Image();im.decoding='async';im.src=path+'Mochi-Impact.png';await im.decode();
  if(im.naturalWidth!==WIDTH||im.naturalHeight!==HEIGHT)return false;
  sheet=im;return true;
}
// Always the same numbers for the same impact, so a slow frame never jumps.
const lot=(seed,i)=>{const v=Math.sin(seed*127.1+i*311.7+4.7)*43758.5453;return v-Math.floor(v);};
function pic(c,name,x,y,w,angle=0,alpha=1,h=0,src=sheet,box=F[name]){
  if(!src||!(alpha>.004)||!(w>0))return;
  const [a,b,q,p]=box;h=h||w*p/q;c.save();c.globalAlpha*=Math.min(1,alpha);c.translate(x,y);if(angle)c.rotate(angle);c.drawImage(src,a,b,q,p,-w/2,-h/2,w,h);c.restore();
}
// ---- fur in the guest's own coat
const COAT={rose:['#ff779f','#ffd3df'],frost:['#73cdef','#c2edf8'],lilac:['#ad76ff','#e2d0ff'],pulse:['#7b3df0','#c9a8ff'],velvet:['#2b1b2b','#5d4a5c'],pinto:['#b9825a','#e9c7a6'],wild:['#e0a23c','#ffe0a0']},GREY=['#7f7a84','#cfc9d2'];
const dyed=new Map();
function fur(look){
  const id=Object.hasOwn(COAT,look?.coat)?look.coat:look?.species==='rocker'?'grey':'moon';
  if(id==='moon'||!sheet)return null;
  let art=dyed.get(id);
  if(!art){
    // Three tufts side by side, dyed once for every coat that turns up.
    const [hue,soft]=COAT[id]||GREY;art=document.createElement('canvas');art.width=312;art.height=104;const g=art.getContext('2d');
    const lay=()=>{for(let i=0;i<3;i++){const [x,y,w,h]=F['tuft'+i];g.drawImage(sheet,x,y,w,h,i*104,0,104,104);}};
    lay();g.globalCompositeOperation='color';g.globalAlpha=.82;g.fillStyle=hue;g.fillRect(0,0,312,104);g.globalCompositeOperation='multiply';g.globalAlpha=.9;g.fillStyle=soft;g.fillRect(0,0,312,104);
    g.globalAlpha=1;g.globalCompositeOperation='destination-in';const m=document.createElement('canvas');m.width=312;m.height=104;const q=m.getContext('2d');for(let i=0;i<3;i++){const [x,y,w,h]=F['tuft'+i];q.drawImage(sheet,x,y,w,h,i*104,0,104,104);}
    g.drawImage(m,0,0);g.globalCompositeOperation='source-over';dyed.set(id,art);
  }
  return art;
}
function tuft(c,look,i,x,y,w,angle,alpha){
  const art=fur(look);pic(c,'tuft'+i,x,y,w,angle,alpha,0,art||sheet,art?[i*104,0,104,104]:F['tuft'+i]);
}
// A chip keeps turning, so its enamel and its gold edge catch the light in turn.
function chip(c,kind,x,y,w,u,seed,alpha){pic(c,kind+Math.floor(((u*13+seed*4)%4+4)%4),x,y,w,seed*tau+u*7*(seed>.5?1:-1),alpha);}
// ---- bodies meet
// x.kind: 'hit' two bodies, 'land' something heavy comes down, 'jump' a take-off.
function draw(c,x,px,py,size,u,look){
  if(!sheet||u<0)return;
  const k=u/x.for,s=x.rot||0,floor=x.kind!=='hit',dir=x.dir||0;if(k>=1)return;
  const fade=ease((1-k)/.55),puff=n=>'puff'+Math.floor(lot(s,n)*2.99);
  if(floor){
    // Dust rolls out along the ground to both sides.
    const flat=x.kind==='jump'?.50:.62,go=1-Math.pow(1-k,2.6);
    for(const side of [-1,1]){const w=size*mix(.72,1.28,go);pic(c,puff(side+3),px+side*size*mix(.16,.62,go),py-size*.05*go,w,side*.25*k,.94*fade,w*flat);}
  }else{
    const go=1-Math.pow(1-k,3.2);
    pic(c,puff(1),px-.10*size+dir*size*.10*go,py+.05*size,size*mix(.96,1.42,go),lot(s,2)*tau,.95*fade);
    pic(c,puff(5),px+.17*size+dir*size*.22*go,py-.09*size-.08*size*go,size*mix(.66,1.08,go),lot(s,3)*tau,.90*fade);
  }
  // Loose fur in the guest's own coat, thrown out and pulled down again.
  const n=floor?4:7,air=1-.42*k,end=ease((1-k)/.38),out=.30*size;   // they start at the rim, so the first frame already reads
  for(let i=0;i<n;i++){
    const a=floor?-Math.PI*(.14+.72*(i+.5+(lot(s,i+20)-.5)*.6)/n):tau*(i+(lot(s,i+20)-.5)*.7)/n+s*3,v=size*mix(1.5,2.5,lot(s,i+30))*air;
    const x1=px+Math.cos(a)*(out+v*u)+dir*size*.5*u,y1=py+Math.sin(a)*(out+v*u)*(floor?.85:1)+1.75*size*u*u;
    tuft(c,look,i%3,x1,y1,size*mix(.36,.50,lot(s,i+40)),a+Math.PI/2+(lot(s,i+50)-.5)*9*u,.98*end);
  }
  // A little ruby enamel and gold leaves fastest.
  const m=floor?3:5;
  for(let i=0;i<m;i++){
    const a=floor?-Math.PI*(.20+.60*(i+lot(s,i+60))/m):tau*(i+.5+(lot(s,i+60)-.5)*.6)/m+s*3,v=size*mix(2.2,3.3,lot(s,i+70))*air;
    chip(c,i%2?'gold':'ruby',px+Math.cos(a)*(out+v*u),py+Math.sin(a)*(out+v*u)+2.3*size*u*u,size*mix(.19,.26,lot(s,i+80)),u,lot(s,i+90),end);
  }
}
// ---- tomatoes
// The light stays where it is while the tomato rolls through its eight sides.
function tomato(c,x,y,size,spin=0,alpha=1){
  const i=((Math.floor(spin/tau*8)%8)+8)%8;pic(c,'tomato'+i,x,y,size*1.29,.10*Math.sin(spin),alpha);
}
// A run of juice. The bead at its foot keeps its shape however long it gets.
function drip(c,i,x,y,w,length,alpha){
  if(!sheet||length<w*.6)return;const [a,b,q]=F['drip'+i],foot=62,bead=w*foot/q,stem=Math.max(.5,length-bead);
  c.save();c.globalAlpha*=alpha;c.drawImage(sheet,a,b,q,277-foot,x-w/2,y,w,stem+.4);c.drawImage(sheet,a,b+277-foot,q,foot,x-w/2,y+stem,w,bead);c.restore();
}
// `size` is how wide the wet part looks. It lands in a tenth of a second,
// creeps down and drips. On a guest it is smaller and hardly drips.
function splat(c,seed,px,py,size,u,rot=0,alpha=1,onGuest=false){
  if(!sheet||u<0||!(alpha>.004))return;
  const pop=u<.07?mix(.34,1.09,ease(u/.07)):mix(1.09,1,ease((u-.07)/.12)),i=seed>.5?1:0,flip=lot(seed,1)>.5?-1:1,creep=ease((u-.25)/2.4)*size*(onGuest?.02:.045),w=size*pop,side=w*1.504;
  c.save();c.globalAlpha*=alpha;c.translate(px,py+creep);
  const runs=onGuest?[[.12,.16]]:[[-.20,.30],[.09,.44],[.27,.22]];
  runs.forEach(([dx,len],n)=>{const l=size*len*mix(.75,1.2,lot(seed,n+4))*ease((u-.22-.16*n)/1.9);drip(c,(n+i)%2,dx*flip*w,.17*w,size*.085,.13*w+l,1);});
  c.rotate(rot);c.scale(flip,1+.07*ease((u-.2)/1.6));pic(c,'splat'+i,0,0,side);c.restore();
}
// ---- the bite
// On the skin just inside the edge of the neck, where the fangs were.
function place(x,y,w,side){const size=clamp(.92*w,13,22);return {x:x-side*.02*w,y,size};}
function mark(c,x,y,w,side,alpha=1,u=9){
  if(!sheet)return;const m=place(x,y,w,side),k=1+.22*Math.exp(-u*7);
  pic(c,'bite',m.x,m.y,m.size*1.38*k,side*.12,alpha);
}
// ---- dizzy
// Four set stones and two chips circle the head. The far half goes behind it.
function dizzy(c,x,y,h,u,alpha=1,front=true){
  if(!sheet)return;
  for(let i=0;i<6;i++){
    const q=u*5.4+i*tau/6,z=Math.sin(q);if(front!==(z>=0))continue;
    const px=x+Math.cos(q)*h*.45,py=y+z*h*.105,near=.80+.20*z,w=h*(i%3===2?.14:.20)*near;
    if(i%3===2)chip(c,'gold',px,py,w,u,i/6,alpha*near);else pic(c,'stone'+Math.floor(((q/tau*4)%4+4)%4),px,py,w,.18*Math.sin(q),alpha*near);
  }
}
root.RVMochiImpact=Object.freeze({prepare,draw,tuft,tomato,splat,mark,place,dizzy,ready:()=>!!sheet});
if(typeof module==='object'&&module.exports)module.exports=root.RVMochiImpact;
})(globalThis);
