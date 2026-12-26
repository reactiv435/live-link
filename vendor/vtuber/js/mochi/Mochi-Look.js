/* Mochi F2 · Art in local character units. Cache the insets once and attach
 * them to the same wrist, brow and body transforms as the rest of the rig.
 * No photos, websites, remote downloads, timers or device state here. */
(function(g){
'use strict';
const circle=Math.PI*2,rad=(c,x,y,r,inside,outside)=>{const k=c.createRadialGradient(x,y,0,x,y,r);k.addColorStop(0,inside);k.addColorStop(1,outside);return k};
const dot=(c,x,y,r,fill,ry=r)=>{c.fillStyle=fill;c.beginPath();c.ellipse(x,y,r,ry,0,0,circle);c.fill()};
const line=(c,x,y,u,v,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()};
const block=(c,x,y,w,h,r,fill,edge,l=.3)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=l;c.stroke()}};
function grad(c,x,y,u,v,stops){
 const color=c.createLinearGradient(x,y,u,v);
 stops.forEach((s,i)=>{let pair=Array.isArray(s)?s:[i/(stops.length-1),s];color.addColorStop(...pair)});return color
}
const steel=['#323041','#bac0cf','#ffffff','#8992a1','#323443','#f8fbff','#54566b'];
const tint=(h,l=52)=>'hsl('+h+',97%,'+l+'%)';
const atlas=new Map();
function stamp(c,key,bounds,art){
 let buf=atlas.get(key);
 const [x,y,w,h]=bounds;
 if(!buf){
  buf=document.createElement('canvas');const d=6;buf.width=Math.ceil(w*d);buf.height=Math.ceil(h*d);
  // Cache the individual accessory strokes without stalling the first crowd.
  // The original filter for headwear, the stage and labels stay unchanged.
  const q=buf.getContext('2d',{willReadFrequently:true});q.scale(d,d);q.translate(-x,-y);q.lineCap='round';q.lineJoin='round';art(q);
  if(atlas.size>=40)atlas.delete(atlas.keys().next().value);
  atlas.set(key,buf);
 }
 c.drawImage(buf,x,y,w,h);
}
function chromed(c,x,y,r){
 dot(c,x,y+.24,r+.21,'#100e1d');
 dot(c,x,y,r,grad(c,x-.4*r,y-r,x+.43*r,y+r,steel));
 dot(c,x-.25*r,y-.45*r,r*.25,'white',r*.12);
}
function lens(c,h){
 const rim=grad(c,-3,-12,5,12,['#101725','#5d5b71','#101116','#000104','#445266']);
 dot(c,0,1.75,12.1,'#0f0811',11.9);
 dot(c,0,.6,12.2,rim,11.9);
 dot(c,0,.1,11.5,grad(c,-6,-10,3,12,steel));
 dot(c,0,-.35,11.2,'#141621');
 for(let i=0;i<32;i++){
  const a=i*circle/32,dx=Math.cos(a),dy=Math.sin(a);
  line(c,9.84*dx,9.84*dy-.37,11.25*dx,11.25*dy-.37,dy<-.6?'#858096':dy<.44?'#49435b':'#302c3b',.72);
 }
 dot(c,0,-.4,10.1,'#090917');
 dot(c,0,-.45,9.55,grad(c,2,-10,-1,8.8,[tint(h+20,40),'#150d22','#333344',tint(h-5,68)]));
 dot(c,0,-.53,9.03,grad(c,-3,-10,1,8.5,[tint(h+27,76),tint(h-5,40),'#171125',tint(h+35,29),tint(h+4,50),tint(h-8,81)]));
 c.save();c.beginPath();c.arc(0,-.53,8.9,0,circle);c.clip();
 const edge=rad(c,-1,-3,11,'#00000000','#07041adc');
 c.fillStyle=edge;c.fillRect(-11,-11,22,22);
 c.fillStyle=grad(c,-3,-9,6,.4,['#f1ffffea','#faffff8f','#adcaff08']);
 c.beginPath();c.moveTo(-10,-2);c.bezierCurveTo(-1,-1,0,-4,9,-5);c.lineTo(8,-10);c.lineTo(-10,-11);c.fill();
 c.beginPath();c.ellipse(-3.25,-6.2,3.8,.77,-.42,0,circle);c.fillStyle='#fffdf5ed';c.fill();
 line(c,4.4,-10,-2,2.4,'#ffffff2e',1.7);
 line(c,6.3,-8,1.3,.45,'#ffffff51',.44);
 line(c,-7,5,9,2.4,tint(h-13,68),.56);
 dot(c,3.7,4.25,1.45,'#fffaff90',.46);dot(c,-6.5,-3.6,.73,'#fff');
 c.restore();
}
function goggles(c,h=182,back=false){
 stamp(c,'g'+h+(back?'b':''),[-42,-18,84,40],q=>{
  q.save();q.translate(0,6);q.scale(1,.35);dot(q,0,2,32,rad(q,0,2,32,'#200e22ae','#22041500'));q.restore();
  const strap=grad(q,0,-4,0,9,['#33293b','#111017','#302b38','#090812']);
  q.beginPath();q.moveTo(-32.4,7.2);q.bezierCurveTo(-31,-9,30,-9,32.4,7.2);q.lineTo(33,10.5);q.bezierCurveTo(26,7,-26,7,-33,10.5);q.closePath();q.fillStyle=strap;q.fill();q.strokeStyle='#0a0916';q.lineWidth=.68;q.stroke();
  if(back){block(q,-6,-4,12,10,.8,'#39333f','#b1a7b5',.85);block(q,-4,-2,8,6,.4,'#141319');return}
  block(q,-6,-2.6,12,6.4,1.75,'#1a1523','#686378',.48);
  block(q,-2.4,-2.5,4.8,5.8,.8,grad(q,0,-3,0,3,steel));
  for(const f of [-1,1]){
   q.save();q.scale(f,1);q.translate(14.3,0);q.rotate(.10);block(q,10,-3.4,5.6,9.5,1,'#282431','#0b0814',.6);
   block(q,12.6,-2.6,1.48,7.65,.56,grad(q,12,-3,13,7,steel));q.restore();
   q.save();q.translate(14.3*f,0);q.rotate(.07*f);q.scale(.97,1);lens(q,h);q.restore();
   chromed(q,30*f,5.2,1.08);
  }
 });
}
function collar(c,h=0){
 stamp(c,'collar'+h,[-40,-11,80,26],q=>{
  const edge=(y,w,tone)=>{
    q.beginPath();q.moveTo(-34,-5+y);q.bezierCurveTo(-21,4.4+y,20,5.3+y,34,-5+y);q.lineWidth=w;q.strokeStyle=tone;q.stroke()
  };
  edge(1.62,9.75,'#45151d48');edge(.62,8.35,'#1a1017');
  edge(-.4,6.9,grad(q,-30,-3,35,-2,enamel[h]||['#121017','#38323e','#0f0912','#2c2635','#0b0814']));
  edge(-3.1,.47,'#817882');edge(2.84,.47,'#674757');edge(3.83,.68,'#0a050e');
  for(let i=-4;i<=4;i++){
    q.save();q.translate(7.45*i,1.86-.299*i*i);q.rotate(-i*.079);q.scale(1-i*i*.02,1);
    if(i%2)chromed(q,0,0,1.76);
    else{
      block(q,-2.68,-2.53,5.36,5.36,.49,'#070816');
      const pts=[[-2.4,-2.4],[2.4,-2.4],[2.4,2.4],[-2.4,2.4]];
      const colors=h===3?['#fff6d8','#ffa94b','#804733','#ffd995']:['#f3fbff','#6e7586','#393644','#bdc3c9'];
      for(let j=0;j<4;j++){
       q.fillStyle=colors[j];q.beginPath();q.moveTo(-.19,-.24);q.lineTo(...pts[j]);q.lineTo(...pts[(j+1)%4]);q.closePath();q.fill()
      }
      line(q,-2,-2.27,1,-2.27,'white',.44);dot(q,-.19,-.24,.51,'#f7fcff');
    }
    q.restore()
  }
 })
}
const palette={volt:[77,257,65,268,25,67,286,80,209],kandi:[326,47,172,271,13,207,92,344,56],lagoon:[178,220,178,160,57,240,195,205,270],sherbet:[337,21,50,318,18,346,318,34,52]};
function beads(c,style='kandi',j=0){
 const row=palette[style]||palette.kandi;
 stamp(c,'beads'+style+j,[-14,-9,28,19],q=>{
  dot(q,0,1,11.25,'#80282564',5.88);
  for(let n=-1;n<=1;n++){
   const y=n*3.34;
   line(q,-9,y,9,y,'#431634',3.18);
   for(let k=0;k<7;k++){
    const i=[0,6,1,5,2,4,3][k],offset=i-3;
    const x=offset*3.34,dy=y+.57-.20*offset*offset;
    const h=row[(i+(n+1)*5+j*2)%row.length];
    const letter=n===0&&offset>=-2&&offset<=1;
    q.save();q.translate(x,dy);q.rotate(-offset*.136);q.scale(1-offset*offset*.023,1);
    const fill=letter?['#c4aab1','#fff','#fffdf2','#ead3d3','#95848d']:[tint(h,23),tint(h,75),tint(h,52),tint(h,46),tint(h,20)];
    block(q,-1.78,-1.84,3.56,3.75,letter?.64:1.21,grad(q,0,-1.9,0,2,fill),'#30101d9e',.23);
    if(letter){
      q.font='900 2.63px Arial';q.textBaseline='middle';q.textAlign='center';q.fillStyle='#21142b';q.fillText((j?'PLUR':'RVAI')[i-1],0,.16);
    }else{
      dot(q,-1.23,.06,.37,tint(h,26),.86);
      block(q,-.88,-1.29,1.77,.51,.21,'#ffffffb5');
      dot(q,.79,.87,.4,tint(h,78),.22);
    }
    q.restore()
   }
  }
 })
}
function tube(c,h=111){
 stamp(c,'tube'+h,[-12,-6,24,43],q=>{
  q.save();q.translate(0,15);q.scale(1,1.97);
  dot(q,0,0,10.6,rad(q,0,0,10.6,'hsla('+h+',100%,62%,.65)','hsla('+h+',99%,56%,0)'));
  q.restore();
  q.strokeStyle='#061923';q.lineWidth=1.62;q.beginPath();q.arc(0,1.3,1.57,0,circle);q.stroke();
  q.strokeStyle=tint(h,73);q.lineWidth=.74;q.stroke();
  block(q,-1.69,2.48,3.38,2.8,.71,grad(q,-1.7,2.5,1.8,2.5,[tint(h,21),tint(h,67),tint(h,31)]),'#122823',.24);
  block(q,-1.96,4.46,3.92,22.15,1.19,grad(q,-1.92,0,1.92,0,[tint(h,39),tint(h,76),tint(h,90),tint(h,70),tint(h,41)]),tint(h,47),.4);
  block(q,-1,5,1.34,20.29,.55,'#ffffff93');
  line(q,-1.83,5.71,1.79,5.71,tint(h,59),.4);
  block(q,-1.86,25.55,3.72,1.86,.66,tint(h,53),tint(h,32),.27);
  line(q,-1.05,26.4,.86,26.4,tint(h,87),.55)
 });
}
function string(c,x,y,len,a,h,spin,crowded=false){
 c.save();c.translate(x,y);c.rotate(a);
 const bow=1.37*Math.sin(spin+.7);
 const strand=()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(bow,len*.46,0,len+.39);c.stroke()};
 c.lineWidth=1.02+.74*crowded;c.strokeStyle='#160f26c4';strand();
 c.lineWidth=.51+.42*crowded;c.strokeStyle='#e1e0fb';strand();
 c.translate(0,len-.29);c.rotate(.081*Math.sin(spin+.43));tube(c,h);c.restore()
}
const cords={strings:[99,177],'ice-strings':[192,293],'sunset-strings':[336,34],'volt-strings':[354,52]};
const belts={studs:0,berry:1,sky:2,gold:3};
const enamel=[null,['#2b0713','#9c304f','#500921','#b3325a','#310416'],['#050d33','#2988b7','#0f2b55','#3496de','#0d1636'],['#431706','#dbac52','#6e3923','#e4a354','#350f02']];
function chestMark(c,k){
 if(!['star','heart','crescent','atom'].includes(k))return;
 stamp(c,'badge-'+k,[-10,-10,20,20],q=>{
   q.lineJoin='round';q.lineWidth=1.04;
   if(k==='atom'){
     dot(q,0,0,7.1,'#371323');dot(q,0,0,2.5,'#e53142');dot(q,-.77,-.78,.9,'#fff3e7');
     for(let i=0;i<3;i++){
       q.rotate(circle/6);q.beginPath();q.ellipse(0,0,7,2.73,0,0,circle);q.strokeStyle='#cfc8de';q.lineWidth=.74;q.stroke();
       dot(q,6.65,.3,.86,'#ff5d74');
     }return;
   }
   q.beginPath();
   if(k==='heart'){
     q.moveTo(0,-2.8);q.bezierCurveTo(-6,-10,-12,-1,0,7);q.bezierCurveTo(12,-1,6,-10,0,-2.8);
   }else if(k==='star'){
     for(let i=0;i<10;i++){const a=i*circle/10-Math.PI/2,r=i%2?3.5:7.25;
       q.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
   }else{
     q.moveTo(3,-6.5);q.bezierCurveTo(-10,-6.1,-9,9,2,6);q.quadraticCurveTo(6,5,6.5,2.5);
     q.bezierCurveTo(-1,5.3,-3,-4.1,3,-6.5);
   }
   q.closePath();q.strokeStyle=k==='heart'?'#781339':k==='crescent'?'#854b70':'#834322';q.stroke();
   q.fillStyle=grad(q,0,-7,0,6,k==='heart'?['#ffb1a9','#ff356d','#b81c53']:k==='star'?['#fff5bf','#ffbe33','#ea7813']:['white','#fff6d9','#f4b985']);q.fill();
   dot(q,-2.2,-2.5,.82,'#fff5d9');
 });
}

const hueOf={cyber:184,orchid:287,solar:24,ruby:349};
// Each set of four cutouts uses its own untouched, transparent sheet. Source
// coordinates double as the rig for moving highlights, independent of size.
const hats={
 //       crop left,top,width,height        brim pivot       width & brow in F2 units
 trooper:{cut:[53,127,547,419],pivot:[328,507],width:61,brow:-89},
 crown:  {cut:[626, 69,595,484],pivot:[924,515],width:62,brow:-88.2},
 orbit:  {cut:[ 29,614,600,538],pivot:[332,1141],width:55,brow:-89.8},
 ramen:  {cut:[633,644,581,518],pivot:[921,1142],width:53,brow:-90},
 decks:  {cut:[32,70,568,526],pivot:[500,166],width:110,brow:-96.2,band:true,worn:[0,0,1000,526]},
 horns:  {cut:[644,128,580,407],pivot:[926,425],width:66,brow:-94,band:true},
 stetson:{cut:[8,715,612,402],pivot:[314,1107],width:82,brow:-88.4,band:true},
 snap:   {cut:[665,707,580,421],pivot:[926,1110],width:72,brow:-89.4,band:true}
};
const isHat=id=>Object.hasOwn(hats,id)||id==='den';
// Extra headroom above a one-body-height seat, including a little bounce.
function hatRise(id,species){
 if(species==='rocker')return Math.max(.16,hatRise(id)-.014);
 if(id==='den')return g.MochiCreatorDrop?.hatRise(id)||.145;
 if(!isHat(id))return 0;
 const cap=hats[id],cut=cap.worn||cap.cut;
 return (cap.width*(cap.pivot[1]-cut[1])/cut[2]-cap.brow-100)/100+.035
}
const hatScript=g.document?.currentScript?.src;
const sheets={hats:null,band:null},loading={};
let openDecks=null;
const hatTiles=new Map();
const sourceFor=id=>hats[id].band?sheets.band:sheets.hats;
function setSheet(name,image){
 if(!image||(image.naturalWidth||image.width)!==1254||(image.naturalHeight||image.height)!==1254)return false;
 sheets[name]=image;hatTiles.clear();if(name==='band')openDecks=null;
 return true
}
const setHatImage=image=>setSheet('hats',image);
const setBandImage=image=>setSheet('band',image);
function loadSheet(name,source,filename){
 if(sheets[name])return Promise.resolve(true);
 if(!source&&!hatScript)return Promise.resolve(false);
 if(!loading[name])loading[name]=(async()=>{
  try{
   const image=new Image();image.decoding='async';
   image.src=source||new URL(filename,hatScript).href;
   await image.decode();
   return !!sheets[name]||setSheet(name,image)
  }catch{return false}
 })().finally(()=>{delete loading[name]});
 return loading[name]
}
// Headwear lives beside this script even when body art lives in assets/mochi.
// A legacy creator only loads the sheets represented by its own catalogue.
async function prepareHats(source,bandSource){
 const stage=true,catalog=g.MochiCatalog;
 const classic=stage||source||!catalog||catalog.bySku?.['head:crown'];
 const band=stage||bandSource||catalog?.bySku?.['head:decks'];
 const pending=[];
 if(classic)pending.push(loadSheet('hats',source,'Mochi-Hats.png'));
 if(band)pending.push(loadSheet('band',bandSource,'Mochi-Band.png'));
 return !!pending.length&&(await Promise.all(pending)).every(Boolean)
}
// A folded pair of headphones has only a thumb-width gap. Extend the
// telescoping sides once, retaining the ear pads, hinges and signal panel.
// The card shows the complete original product at its resting width.
function wornSheet(id){
 if(id!=='decks')return sourceFor(id);
 if(openDecks)return openDecks;
 const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=526;
 const q=canvas.getContext('2d');q.imageSmoothingQuality='high';
 const stretch=(x0,x1,left,right)=>q.drawImage(sheets.band,x0,70,x1-x0,242,left,0,right-left,242);
 function bridge(x0,x1,left,right){
  let last=left;
  for(let x=x0;x<x1;x++){
   const f=(x+1-x0)/(x1-x0);
   const end=left+x+1-x0+Math.round((right-left-(x1-x0))*f*f*(3-2*f));
   stretch(x,x+1,last,end);last=end
  }
 }
 stretch(32,138,0,106);
 bridge(138,220,106,359);
 stretch(220,425,359,641);
 bridge(425,485,641,885);
 stretch(485,600,885,1000);
 q.drawImage(sheets.band,32,312,256,284,0,242,256,284);
 q.drawImage(sheets.band,342,312,258,284,742,242,258,284);
 openDecks=canvas;return canvas
}
// Cache downsampled art for distant guests. Sampling the full resolution
// sheet directly on tiny, moving faces makes the fur and gems shimmer.
function hatTile(id,px){
 const key=id+px;
 if(!hatTiles.has(key)){
  const [x,y,w,h]=hats[id].worn||hats[id].cut,buf=document.createElement('canvas');
  buf.width=px;buf.height=Math.round(px*h/w);
  const q=buf.getContext('2d');q.imageSmoothingEnabled=true;q.imageSmoothingQuality='high';
  q.drawImage(wornSheet(id),x,y,w,h,0,0,buf.width,buf.height);hatTiles.set(key,buf);
 }
 return hatTiles.get(key)
}
const pearlArc=[[655,255],[731,176],[913,94],[1093,180],[1173,254],[1089,366],[955,322],[879,324],[748,368]];
const portholes=[[97,1014],[199,1033],[337,1034],[482,1030],[570,1010]];
function glint(c,x,y,size,strength){
 if(strength<.014)return;
 c.save();c.translate(x,y);c.globalAlpha*=strength;
 c.scale(size,size);dot(c,0,0,1.8,rad(c,0,0,1.8,'#ffd965c9','#ffdf8300'));
 c.rotate(.20-.29*strength);c.fillStyle='#fffef4';
 c.beginPath();c.moveTo(0,-1.18);c.quadraticCurveTo(.07,-.12,.82,0);c.quadraticCurveTo(.07,.12,0,1.18);
 c.quadraticCurveTo(-.07,.12,-.82,0);c.quadraticCurveTo(-.07,-.12,0,-1.18);c.fill();c.restore()
}
function hatDetails(c,id,t,small,thumb,beat){
 if(id==='decks'){
  if(!(beat>=0))return;
  // Accent the existing light pipes on the actual song beat. Silence keeps
  // the original LED artwork, with no simulated tempo or blinking.
  const pulse=(.5+.5*Math.cos(beat*circle))**2;
  for(const side of [-1,1]){
   const x=thumb?(side>0?548:78):(side>0?948:46),y=thumb?469:399;
   const color=side>0?'#ff4cdf':'#59fcff';
   c.save();c.translate(x,y);c.rotate(.2*side);c.scale(.56,1);
   c.globalAlpha*=pulse*.59;
   dot(c,0,0,87,rad(c,0,0,87,color,color+'00'));c.restore();
  }
  if(!small){
   for(let i=0;i<3;i++){
    const x=thumb?292+31.5*i:458+43.33*i,y=(thumb?143:73)-5*i;
    c.save();c.globalAlpha*=.44*(.5+.5*Math.cos(beat*circle-.65*i))**2;
    dot(c,x,y,21,rad(c,x,y,21,'#fffde7','#fffde700'));c.restore()
   }
  }
 }else if(id==='horns'){
  glint(c,1184,294,small?34:25,(.5+.5*Math.cos(t*2.18-.81))**10)
 }else if(id==='stetson'){
  glint(c,297,922,small?29:19,(.5+.5*Math.cos(t*1.86-.46))**11)
 }else if(id==='snap'){
  glint(c,946,903,small?35:24,(.5+.5*Math.cos(t*1.78-.55))**9);
  if(!small)glint(c,1064,1037,17,(.5+.5*Math.cos(t*1.78-2.22))**12)
 }else if(id==='crown'){
  // One catchlight follows the pearls, then refracts through the red heart.
  const progress=t%4.6/.365,j=Math.floor(progress);
  for(let k=Math.max(0,j-1);k<=Math.min(j,pearlArc.length-1);k++){
   const a=.5-.5*Math.cos((progress-k)*Math.PI);
   const [x,y]=pearlArc[k];glint(c,x,y,(small?40:31)*(k===7?1.27:1),a);
  }
 }else if(id==='trooper'){
  const p=t%5.4;
  if(p<.74)glint(c,290+51*p,328-37*p,small?43:34,Math.sin(Math.PI*p/.74)**2);
 }else if(id==='orbit'){
  // Warm pink and cyan bulbs sweep across the rim in a single soft chase.
  for(let k=0;k<portholes.length;k++){
   const a=(.5+.5*Math.cos(t*2.35-k*.87))**5;
   if(a<.035)continue;
   const [x,y]=portholes[k],cyan=k%2,sz=k===0||k===4?56:74;
   c.save();c.globalAlpha*=a*.85;
   dot(c,x,y,sz,rad(c,x,y,sz,cyan?'#b3feff':'#ffd5f9',cyan?'#28e7ff00':'#ff66b700'));
   dot(c,x-4,y-2,small?18:12,'#fffdff');c.restore();
  }
 }else if(id==='ramen'){
  // Offset continuous wisps, rooted behind the front edge of the noodles.
  const count=small?1:2;
  for(let k=0;k<count;k++){
   const phase=t*2.5+k*3.44,wave=Math.sin(phase),x=k?924:819,y=k?792:826;
   const h=(thumb?112:163)+wave*14;
   const steam=grad(c,x,y,x,y-h,['#fff8df00','#fff8df81','#fff7edb3','#fffaf300']);
   c.save();c.lineCap='round';c.lineWidth=small?20:11;
   c.strokeStyle=steam;c.beginPath();c.moveTo(x,y);
   c.bezierCurveTo(x-20+wave*14,y-h*.43,x+40*Math.cos(phase-.7),y-h*.6,x+wave*37,y-h);
   c.stroke();c.restore();
  }
 }
}
function drawHat(c,id,seconds,still,bodyHeight=0,thumb=false,beat=-1){
 const [x,y,w,h]=thumb?hats[id].cut:hats[id].worn||hats[id].cut;
 const small=bodyHeight>0&&bodyHeight<85;
 if(bodyHeight>0&&bodyHeight<=178)c.drawImage(hatTile(id,small?96:198),x,y,w,h);
 else c.drawImage(thumb?sourceFor(id):wornSheet(id),x,y,w,h,x,y,w,h);
 if(!still)hatDetails(c,id,seconds,small,thumb,beat)
}
// Display a single full hat, fitted inside the requested top-left rectangle.
// Time is optional. Supplying a fixed time also freezes the accents.
function hatThumbnail(c,id,x,y,w,h,seconds=0){
 if(id==='den')return g.MochiCreatorDrop?.thumbnail(c,'head',id,x,y,w,h,seconds)||false;
 if(!isHat(id)||!sourceFor(id)||!(w>0&&h>0))return false;
 const [sx,sy,sw,sh]=hats[id].cut,k=Math.min(w/sw,h/sh)*.99;
 c.save();c.translate(x+w*.5,y+h*.5);c.scale(k,k);c.translate(-sx-sw*.5,-sy-sh*.5);
 drawHat(c,id,seconds,false,0,true);c.restore();return true
}
function fitHat(c,id,b,dir,rig,point,seconds,calm,size,beat){
 if(!sourceFor(id))return;
 const cap=hats[id],scale=cap.width/(cap.worn||cap.cut)[2],angle=b===7?1:b===6?.48:0;
 const t=Math.max(0,seconds)+(rig.i||0)*.731;
 const nod=id==='trooper'&&!calm&&t%5.4<.74?Math.sin(Math.PI*(t%5.4)/.74)**2:0;
 const pads=id==='decks',sidePads=pads&&b===7;
 const [x,y]=point(sidePads?-dir*7.2:angle*dir*(pads?6:3),cap.brow+.35*nod+(sidePads?8.2:0));
 c.save();c.translate(x,y);c.rotate(rig.lean+dir*(.033*angle-.047*nod-(id==='snap'?.058:0)));
 c.scale(sidePads?.48:pads?1:1-.14*angle,1);
 if(sidePads){
  // In profile the far cushion is behind the snout. Keep only the arch
  // above the brow and let the near ear cover the lower hinge.
  c.scale(dir,1);
  c.beginPath();c.moveTo(-63,-32);c.lineTo(63,-32);c.lineTo(63,4);
  c.quadraticCurveTo(25,-6,-7,-3);c.lineTo(-21,55);c.lineTo(-63,55);c.closePath();
  c.clip();c.scale(dir,1);
  c.transform(1,.16*dir,0,1,0,0)
 }
 // A feathered cast shadow under the brim keeps hats attached to the fur.
 const half=cap.width*(id==='trooper'?.48:id==='crown'?.425:id==='decks'?.18:.38);
 c.save();c.translate(.3,.25);c.scale(half,5.9);
 dot(c,0,0,1,rad(c,0,0,1,'#49132087','#5b253000'));c.restore();
 c.scale(scale,scale);c.translate(-cap.pivot[0],-cap.pivot[1]);
 drawHat(c,id,t,calm,size,false,beat);c.restore()
}
function body(c,b,dir,rig,look,point,seconds=0,calm=false,size=0,beat=-1,pose=null){
 const back=b===8,profile=b===7;
 const spin=rig.lean;
 const [x,y]=point(0,-43);
 if(Object.hasOwn(belts,look.neck)){
  c.save();c.translate(x,y);c.rotate(spin);if(profile)c.scale(.95,.96);collar(c,belts[look.neck]);c.restore()
 }else if(!back&&g.MochiMerch?.has('neck',look.neck)){
  c.save();c.translate(x,y);c.rotate(spin);if(profile)c.scale(.86,.96);
  g.MochiMerch.neck(c,look.neck,calm?0:seconds,calm?-1:beat,size>0&&size<85);
  c.restore()
 }
 if(Object.hasOwn(hueOf,look.head)){
  const [xx,yy]=point((profile?13.7:b===6?6.3:0)*dir,-95.3);
  c.save();c.translate(xx,yy);c.rotate(spin+.02*dir);c.scale(profile?.66:.89,.89);
  goggles(c,hueOf[look.head],back);c.restore();
 }else if(Object.hasOwn(hats,look.head)){
  fitHat(c,look.head,b,dir,rig,point,seconds,calm,size,beat);
 }
 if(!back&&look.mark&&look.mark!=='none'){
  const cheek=look.mark==='atom',hat=Object.hasOwn(hueOf,look.head)||isHat(look.head);
  const x=cheek?(profile?-17:b===6?-5.6:-20.45):(profile?21:b===6?9.7:1);
  const [u,v]=point(x*(b===7||b===6?dir:1),cheek?-58.35:hat?-78.5:-82.7);
  const z=cheek?.68:hat?.55:.77;
  c.save();c.translate(u,v);c.rotate(spin);c.scale((profile?.73:1)*z,z);chestMark(c,look.mark);c.restore();
 }
 g.MochiCreatorDrop?.body(c,b,dir,rig,look,point,seconds,calm,size,beat,pose);
}
function paw(c,j,u,v,a,z,look,t,beat,small,back,carried=false,transition=t,layer="all",calm=false){
 const side=j?1:-1;
 c.save();c.translate(u,v);c.scale(z,z);c.rotate(a);
 const merch=g.MochiMerch;
 if(merch&&!back){
  const time=calm?0:t,pulse=calm?-1:beat;
  if(layer!=='cord')merch.wrist(c,look.wrists,side,time,pulse,small);
  if(layer!=='beads')merch.prop(c,look.prop,side,time,pulse,small,calm?false:carried,a,transition)
 }
 if(layer!=="cord"&&!back&&Object.hasOwn(palette,look.wrists)){
  c.save();c.translate(-side*1.05,5.79);c.rotate(side*.11);c.scale(.85,.85);beads(c,look.wrists,j);c.restore()
 }
 if(layer!=="beads"&&!back&&Object.hasOwn(cords,look.prop)){
  const h=cords[look.prop][j],timing=t*3.45+Math.sin(t*.92)*.32+(j?.71:0);
  const swing=Math.sin(timing),orbit=t*5.32+.16*Math.sin(t*2)+(j?Math.PI*.7:0);
  // Let the same cord grow from a short crowd swing into the full turn.
  // Select the nearest turn once at the transition. Re-evaluating the
  // branch every frame would make a stick flip across Mochi's face.
  const lift=+carried,short=small?1-lift:0;
  const rest=-side*(small?.88+.36*swing:1.09+.63*swing);
  let angle=lift===1?side*orbit:rest;
  if(lift>0&&lift<1){
    const at=Number.isFinite(transition)?transition:t;
    const start=Math.sin(at*3.45+.32*Math.sin(at*.92)+(j?.71:0));
    const from=-side*(small?.88+.36*start:1.09+.63*start);
    const to=side*(at*5.32+.16*Math.sin(at*2)+(j?Math.PI*.7:0));
    const turns=Math.round((from-to)/circle);
    angle+=lift*(side*orbit+turns*circle-rest);
  }
  const ang=angle-a,scale=1-.33*short;
  const len=26-(1-lift)*(small?14:1);
  c.translate(side*(6-.5*short),2);c.scale(scale,scale);
  if(lift>.008){
    c.save();c.globalAlpha*=lift*lift;c.rotate(ang);c.lineCap='round';
    for(let i=1;i<9;i++){
      c.rotate(-side*.057); c.globalAlpha*=.77;
      line(c,0,len+6,0,len+26,tint(h,68),2.65);
    }
    c.restore();
  }
  string(c,0,0,len,ang,h,timing,short);
 }
 c.restore()
 g.MochiCreatorDrop?.paw(c,j,u,v,a,z,look,t,beat,small,back,carried,transition,layer,calm);
}
function adjust(rig,look,t){
 if(!look)return;
 if(g.MochiCreatorDrop?.adjust(rig,look,t))return;
 if(g.MochiMerch?.adjust(rig,look,t))return;
 if(Object.hasOwn(cords,look.prop)){
   rig.arms.forEach((p,k)=>{
    const side=k?1:-1,phase=t*3.45+(k?.71:0);
    p.x=side*(30.5+Math.abs(p.x)*.16+1.95*Math.sin(phase+.65));
    p.y=p.y*.53-21-5.6*Math.sin(phase+.87);p.a-=side*.22;
   })
 }else if(look.wrists&&look.wrists!=='none'){
   rig.arms.forEach((p,k)=>{p.x+=(k?1:-1)*7.8;p.y+=1.8})
 }
}
g.MochiLook={pairs:cords,badge:chestMark,goggles,collar,tube,string,beads,body,paw,adjust,isHat,hatRise,hatThumbnail,setHatImage,setBandImage,prepareHats};
})(globalThis);
