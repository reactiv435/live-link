/* Optional F2 fur and iris plates for Mochi-Doll. No I/O, pixel reads or
 * clock. At the start of sheetFor(item,index,look), before legacy defaults:
 * const styled=root.MochiSkin?.sheet(item,index,look,sheetFor);
 * if(styled)return styled;
 * A fifth argument may supply (width,height)=>canvas for a headless painter.
 */
(function (root) {
'use strict';
const tau=Math.PI*2;
const own=(obj,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(obj,key);
const coats=Object.freeze({pulse:'Pulse wave',velvet:'Black velvet',pinto:'Saddle cream',wild:'Gold rush'});
const eyes=Object.freeze({laser:'Laser lights',garnet:'Garnet',sage:'Meadow',ice:'Diamond ice'});
const oldEyes=['cocoa','ocean','grape','amber'],oldCoats=['moon','rose','frost','lilac'];
// Original atlas coordinates. All facial reflections and both closed lids
// remain in the source image. The existing rig mirrors the finished plate.
const parts={
  0:[35,32,600,838], 5:[38,29,478,671], 6:[570,30,481,670], 7:[1117,24,478,676]
};
const irises={
  0:[[249,304,58,54,0],[443,293,55,53,0]],
  6:[[814,248,43,43,.16],[940,225,29,40,-.38]],
  7:[[1243,241,17.8,43,.51]]
};
// Windows in the dyed fibres for lashes, whites, nose, teeth and blush.
const features={
  0:[[233,293,91,82,-.29],[462,286,87,81,.23],[349,397,86,117],
     [356,349,73,47],[179,399,27,28],[522,385,27,27]],
  5:[[186,265,82,28,-.14],[385,258,77,30,.09],[283,341,67,89],
     [282,300,61,42],[150,328,25,26],[416,324,26,26]],
  6:[[800,246,71,62,-.15],[947,220,47,62,-.36],[899,318,62,82,-.39],
     [899,275,57,42,-.22],[778,327,29,28],[1002,289,18,25,-.42]],
  7:[[1258,244,54,63,.55],[1177,314,39,83,.32],[1189,275,41,38],[1252,322,29,29]]
};
const center=[52,50,50,50,50,51,67,18,50];
const cache=new WeakMap();
function canvas(src,make){
  const w=src.width,h=src.height;
  if(make)return make(w,h);
  const doc=src.ownerDocument||root.document;
  if(doc?.createElement){const out=doc.createElement('canvas');out.width=w;out.height=h;return out;}
  if(typeof root.OffscreenCanvas==='function')return new root.OffscreenCanvas(w,h);
  return new src.constructor(w,h);
}
function gradient(g,colors){
  for(let i=0;i<colors.length;++i){
    const k=colors[i];
    if(Array.isArray(k))g.addColorStop(k[0],k[1]);
    else g.addColorStop(i/(colors.length-1),k);
  }
  return g;
}
function line(c,x,y,u,v,...colors){return gradient(c.createLinearGradient(x,y,u,v),colors);}
function fill(c,col){c.fillStyle=col;c.fillRect(0,0,100,100);}
function wash(c,x,y,w,h,angle,...colors){
  c.save();c.translate(x,y);if(angle)c.rotate(angle);c.scale(w,h);
  c.fillStyle=gradient(c.createRadialGradient(0,0,0,0,0,1),colors);
  c.fillRect(-1,-1,2,2);c.restore();
}
function pebble(c,x,y,w,h,tilt,ink){
  c.fillStyle=ink;c.beginPath();c.ellipse(x,y,w,h,tilt,0,tau);c.fill();
}
// Hand placed, irregular edges. Two sizes of scallop keep the same silhouette
// across the 168px show atlas, the creator and the large fitting photographs.
function spot(c,x,y,w,h,tilt,seed,color,rough=.13){
  c.save();c.translate(x,y);c.rotate(tilt);c.scale(w,h);
  c.beginPath();
  for(let i=0;i<40;i++){
    const a=tau*i/40,r=1+rough*(.66*Math.sin(a*3-seed)+.54*Math.cos(a*5+seed)+.41*Math.sin(a*8+seed));
    const u=Math.cos(a)*r,v=Math.sin(a)*r;
    if(i)c.lineTo(u,v);else c.moveTo(u,v);
  }
  c.closePath();c.fillStyle=color;c.fill();c.restore();
}
function bib(c,b,x,white,outer,width=30){
  if(b===8)return;
  wash(c,x,79,width,34,0,[0,white],[.48,white],[.73,outer],[1,outer+'00']);
}
// Dye the sweep of each ear rather than adding a static graphic on the head.
function pulse(c,b,ear,limb,x){
  if(limb){
    fill(c,line(c,12,15,95,92,'#e8ffff','#62ecff','#8b66f5'));return;
  }
  fill(c,line(c,0,0,58,108,'#152055','#3f2dbf','#913bfc','#4613a7','#ff2cba'));
  wash(c,ear?48:45,4,69,62,.12,'#29ffe4','#258bff','#4d11e700');
  const stripe=(y,width,ink)=>{
    c.beginPath();c.moveTo(-20,y-14);
    c.bezierCurveTo(15,y-17,24,y+19,49,y+8);
    c.bezierCurveTo(71,y-3,90,y-25,123,y+4);
    c.lineWidth=width;c.strokeStyle=ink;c.stroke();
  };
  const spectrum=b===2?line(c,0,40,96,55,'#ff299e','#fc59f6','#ff86fb','#9cfffc'):
    line(c,0,40,96,55,'#86fff2','#35f8ff','#d8fdff','#fa72fa','#ff298b');
  c.save();
  if(ear)c.transform(1,0,.18,1,-8,0);
  for(const y of (ear?[46,66,80]:[58,75])){
    stripe(y,10.9,'#271469');stripe(y-2.4,5.15,spectrum);
    stripe(y+2.9,1.7,'#ec7cff');
  }
  c.restore();
  if(!ear){
    wash(c,x,33,50,36,0,[0,'#effcff'],[.51,'#a9eaff'],[.82,'#8cabff98'],[1,'#7d43e600']);
    bib(c,b,x,'#e6ffff','#65e8ff',33);
  }
}
function velvet(c,b,ear,limb,x){
  fill(c,line(c,16,0,73,100,'#302542','#64576a','#34273e','#241e30'));
  if(limb){
    wash(c,43,20,55,76,0,'#a0949d','#583d58','#24122a00');return;
  }
  if(ear){
    fill(c,line(c,0,7,55,101,'#5e556a','#2e233b','#32273b','#b00d44','#57122a'));
    // Three inlaid feather tips, with a narrow rose-silver edge.
    for(let i=0;i<3;i++){
      const y=32+i*13;
      c.beginPath();c.moveTo(-10,y+4);c.bezierCurveTo(21,y+5,39,y+11,58,y+13);
      c.quadraticCurveTo(58,y+4,104,y-21);c.lineTo(106,y-15);
      c.quadraticCurveTo(61,y+10,59,y+20);
      c.bezierCurveTo(38,y+16,14,y+11,-10,y+11);c.closePath();
      c.fillStyle=i===1?'#e72a54':'#8d1238';c.fill();
      c.lineWidth=.86;c.strokeStyle='#f696b571';c.stroke();
    }
    return;
  }
  wash(c,50,2,62,49,0,'#a19bae','#564765','#30233500');
  for(const sign of [-1,1]){
    c.save();c.translate(x,0);c.scale(sign,1);
    c.fillStyle=line(c,42,0,22,89,'#68163c','#a90438','#6d0532');
    c.beginPath();c.moveTo(61,24);c.bezierCurveTo(49,43,49,44,42,67);
    c.quadraticCurveTo(33,57,20,84);
    c.quadraticCurveTo(27,58,15,41);c.quadraticCurveTo(37,44,61,24);c.closePath();c.fill();
    c.restore();
  }
  if(b===8)return;
  wash(c,x,39,44,29,0,[0,'#ffedf0'],[.55,'#e2d6dd'],[.81,'#bda6babc'],[1,'#70597900']);
  wash(c,x,23,14,25,0,'#b2a4b6','#9988a4a6','#55436200');
  bib(c,b,x,'#eddeed','#988697',26);
}
function pinto(c,b,ear,limb,x){
  fill(c,line(c,0,32,70,99,'#fffce3','#fffdf4','#ffeccf'));
  const hide=line(c,8,2,70,89,'#893e24','#d87732','#99471d','#b95e22');
  if(limb){
    spot(c,3,72,28,42,.08,1.7,hide);return;
  }
  if(ear){
    spot(c,53,16,43,45,.19,.9,hide);
    spot(c,22,83,30,23,-.1,.2,hide);
    spot(c,54,66,7,4,.09,1.4,hide);
    if(b===2){spot(c,72,61,24,26,.1,1.4,hide);spot(c,51,71,14,6,-.36,1,'#fff9ef');}
    return;
  }
  spot(c,x-30,15,29,29,-.23,.45,hide,.18);
  spot(c,x+31,19,18,21,.29,1.35,hide,.17);
  spot(c,2,75,23,25,.14,1,hide,.17);
  spot(c,92,68,18,33,.24,2,hide,.17);
  spot(c,88,86,16,19,.4,.91,hide);
  spot(c,22,94,12,6,.4,2.4,hide);
  if(b===7||b===8)spot(c,59,39,20,18,.41,.5,hide,.2);
  if(b!==8)spot(c,x+18,52,21,12,.05,.32,'#fff8e9',.106);
  spot(c,63,87,5,4,.1,1,hide);spot(c,57,91,2,1.5,.24,.2,hide);
  for(const sign of [-1,1]){
    const p=x+sign*29;
    pebble(c,p,51,1.08,.8,.1,'#c6692b');
    pebble(c,p+sign*4,49,.63,.65,.1,'#b95e2a');
    pebble(c,p-sign*3.8,52.3,.72,.65,.1,'#b95e2a');
  }
}
function wild(c,b,ear,limb,x){
  fill(c,line(c,0,0,34,104,'#fa9826','#ffd25e','#fa9a12','#d8670b'));
  if(limb){
    wash(c,51,30,62,70,.1,'#fff0ad','#ffc969','#cf7b0b00');return;
  }
  if(ear){
    fill(c,line(c,7,8,12,100,[0,'#b87119'],[.55,'#ffbb36'],[.78,'#d87e27'],[.9,'#412636'],[1,'#221326']));
  }else {
    bib(c,b,x,'#fff8de','#ffe1a0',31);
    if(b!==8)wash(c,x,40,46,25,.06,'#fffcdf','#ffe8a6','#ffbb3900');
  }
  const rosette=(px,py,r,rot)=>{
    c.save();c.translate(px,py);c.rotate(rot);c.scale(r,r);
    spot(c,0,0,1.07,.89,.05,rot,'#45202b',.23);
    spot(c,.05,-.07,.60,.47,.27,rot+.4,'#df771b',.21);
    c.fillStyle='#fbb648';
    c.beginPath();c.moveTo(.36,-1.3);c.lineTo(.06,-.33);c.lineTo(.9,-1);c.closePath();c.fill();
    c.restore();
  };
  if(ear)c.scale(1,.51);
  const rows=ear?10:7;
  for(let iy=0;iy<rows;iy++)for(let ix=0;ix<8;ix++){
    const s=(b===2?2.6:1)+ix*1.74+iy*5.811;
    const px=3+ix*(ear?19:14)+(iy%2?6:0)+Math.sin(s)*2.3;
    const py=6+iy*(ear?17:14)+Math.cos(s)*2.5;
    if(px>106||(!ear&&b!==8&&Math.abs(px-x)<(py<12?16:py<56?37:26)))continue;
    if((ix+2*iy)%4===2)pebble(c,px,py,ear?3:2.5,ear?2.7:2.1,s,'#411b1e');
    else rosette(px,py,(ear?6.7:4.78)+Math.cos(s*.48),s);
  }
}
const dyes={pulse,velvet,pinto,wild};
function tint(src,b,id,make,fit){
  // One-time art surfaces only. Keep the first crowd's blend passes off
  // the main graphics queue. The live stage and labels stay unchanged.
  const out=canvas(src,make),c=out.getContext('2d',{willReadFrequently:true}),w=src.width,h=src.height;
  const pattern=canvas(src,make),p=pattern.getContext('2d',{willReadFrequently:true});
  p.save();p.scale(w/100,h/100);
  if(b===2){p.translate(100,0);p.scale(-1,1);}
  if(own(dyes,id))dyes[id](p,b,b===1||b===2,b===3||b===4,center[b]);
  else{
    const pair={rose:['#ffd1eb','#ff86a4'],lilac:['#e0d4ff','#b191ec'],frost:['#b8f7ff','#68bcf5']}[id];
    fill(p,line(p,43,8,57,94,...pair));
  }
  p.restore();
  // Feather the dye, never the silhouette or the actual fur underneath it.
  c.drawImage(pattern,0,0);
  const d=Math.min(4,h*.008);
  for(const [dx,dy] of [[.58,-.83],[-.52,.89],[-.45,-.16],[.33,.18]]){
    c.globalAlpha=.213;c.drawImage(pattern,d*dx,d*dy);
  }
  c.globalAlpha=1;
  // Retain the F2 light, nap and contact shadows, even inside the patterns.
  c.globalCompositeOperation='multiply';c.drawImage(src,0,0);
  c.globalAlpha=.32;c.drawImage(src,0,0);
  c.globalAlpha=id==='velvet'?.46:.2;c.globalCompositeOperation='overlay';c.drawImage(src,0,0);
  c.globalAlpha=1;
  if(fit?fit.keep:parts[b]){
    const [ox,oy,sw,sh]=fit?.rect||parts[b],matte=pattern,m=p;
    m.clearRect(0,0,w,h);
    m.save();m.scale(w/sw,h/sh);m.translate(-ox,-oy);
    for(const [x,y,rx,ry,angle] of fit?.keep||features[b]){
      wash(m,x,y,rx,ry,angle,[0,'#fff'],[.80,'#fff'],[1,'#ffffff00']);
    }
    m.restore();m.globalCompositeOperation='source-in';m.drawImage(src,0,0);
    c.globalCompositeOperation='source-over';c.drawImage(matte,0,0);
  }
  c.globalCompositeOperation='destination-in';c.drawImage(src,0,0);
  c.globalCompositeOperation='source-over';
  return out;
}

const jewels={
  ocean:['#144094','#219dfd','#79d3ff','#e9f5ff'],
  grape:['#541ba6','#ae51e9','#f094ff','#fff4ff'],
  amber:['#844c0f','#ffa60e','#ffea54','#fff6ec'],
  laser:['#49109e','#1beaf4','#fa37d3','#defeff'],
  garnet:['#620529','#f41e52','#f6952f','#fff0d4'],
  sage:['#0a553e','#5fc65e','#e7c441','#ffffc9'],
  ice:['#323773','#9fdaff','#e7f5ff','#ffffff']
};
function star(c,x,y,w,h,ink){
  c.save();c.translate(x,y);c.scale(w,h);c.fillStyle=ink;c.beginPath();
  c.moveTo(0,-1);c.quadraticCurveTo(.09,-.08,1,0);c.quadraticCurveTo(.09,.08,0,1);
  c.quadraticCurveTo(-.09,.08,-1,0);c.quadraticCurveTo(-.09,-.08,0,-1);c.fill();c.restore();
}
function iris(c,id){
  const [dark,a,z,glint]=jewels[id];
  // The centre of the real pupil and its studio reflection are left clear.
  c.beginPath();c.ellipse(0,.025,1,1.014,0,0,tau);c.clip();
  // Keep the original lighting, then glaze the colour into the iris fibres.
  // Only the lower ring emits light. Never draw a flat disc over the eye.
  c.globalCompositeOperation='color';
  c.fillStyle=gradient(c.createRadialGradient(0,0,0,0,.025,1.03),
    [[0,dark+'00'],[.44,dark+'15'],[.56,dark+'32'],[.69,dark],[1,dark]]);
  c.fillRect(-1,-1,2,2.06);
  c.globalCompositeOperation='source-over';
  c.fillStyle=gradient(c.createRadialGradient(0,0,.59,0,.025,1.03),
    [[0,dark+'00'],[.24,dark+'42'],[.56,dark+'59'],[.85,dark+'76'],[1,'#1f11263f']]);
  c.fillRect(-1,-1,2,2.06);
  c.globalCompositeOperation='screen';
  const arc=(from,to,r,width,tone,alpha)=>{
    c.globalAlpha=alpha;c.strokeStyle=tone;c.lineWidth=width;
    c.beginPath();c.arc(0,0,r,from,to);c.stroke();
  };
  const lo=line(c,-.71,0,.71,0,a,z);
  c.lineCap='round';
  for(let i=0;i<22;i++){
    const a0=-.75+i*.216,k=.5+.5*Math.sin(a0+.1);
    arc(a0,a0+.216,.823,.024+.225*k,lo,.52*k);
  }
  arc(.57,Math.PI-.49,.798,.063,lo,.36);
  const n=id==='ice'?24:38;
  for(let k=0;k<n;k++){
    const angle=k*tau/n+.33,p=Math.sin(angle),f=.45+.5*p;
    if(f<=.04)continue;
    c.save();c.translate(Math.cos(angle)*.799,p*.799);c.rotate(angle);
    const q=Math.abs(Math.sin(41*k+4));
    c.fillStyle=k%3===0?glint:k%2?a:z;c.globalAlpha=(.11+.46*q)*f;
    c.beginPath();c.moveTo(-.144,.01);c.lineTo(.122,-.036);c.lineTo(.04,.042);c.closePath();c.fill();c.restore();
  }
  arc(.52,2.72,.898,.024,glint,.52);
  c.globalAlpha=.90;
  if(id==='ice'){
    star(c,-.43,.54,.26,.26,glint);star(c,.55,-.15,.095,.12,glint);
  }else if(id==='laser'){
    arc(1.8,2.67,.695,.045,a,.9);arc(.35,1.25,.704,.047,z,.95);
    star(c,-.58,.35,.17,.14,glint);
  }else if(id==='garnet'){
    star(c,.34,.67,.12,.23,glint);pebble(c,-.58,.42,.057,.06,0,glint);
  }else{
    pebble(c,-.54,.4,.084,.074,0,glint);pebble(c,-.38,.48,.035,.04,0,glint);
  }
}
function inlay(src,b,id,make,fit){
  const out=canvas(src,make),c=out.getContext('2d',{willReadFrequently:true}),[ox,oy,w,h]=fit?.rect||parts[b];
  c.drawImage(src,0,0);c.save();c.scale(src.width/w,src.height/h);c.translate(-ox,-oy);
  for(const [x,y,rx,ry,angle] of fit?.eyes||irises[b]){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(rx,ry);
    iris(c,id);c.restore();
  }
  c.restore();return out;
}

function sheet(item,index,look,legacy,make){
  const special=own(coats,look?.coat),hasEye=!!irises[index],eye=hasEye&&own(eyes,look?.eyes);
  if(!special&&!eye)return null;
  const src=item?.layer;if(!src?.width||!src?.height||index<0||index>8)return null;
  const coat=special||oldCoats.includes(look.coat)?look.coat:'moon';
  const color=eye||hasEye&&oldEyes.includes(look.eyes)?look.eyes:'cocoa';
  let entry=cache.get(src);
  if(!entry){
    // At 168px every combination fits. Large thumbnails share a smaller
    // working set. The source canvas owns the lifetime of all its tints.
    const limit=Math.max(4,Math.min(56,Math.floor(6*1024*1024/(4*src.width*src.height))));
    cache.set(src,entry={base:new Map(),mix:new Map(),limit});
  }
  const key=coat+'~'+color;
  const hit=entry.mix.get(key);
  if(hit)return hit;
  let plate=src;
  if(special){
    plate=entry.base.get(coat);
    if(!plate){plate=tint(src,index,coat,make,item.fit);entry.base.set(coat,plate);}
  }else if(coat!=='moon'&&legacy){
    plate=legacy(item,index,{coat,eyes:'cocoa'});
  }
  if(color==='cocoa')return plate;
  // All calls through legacy have only legacy ids, so its own first-line
  // guard returns null. Mixed looks keep the original stock shader intact.
  let result=plate;
  if(eye)result=inlay(plate,index,color,make);
  else if(legacy)result=legacy({layer:plate},index,{coat:'moon',eyes:color});
  if(entry.mix.size>=entry.limit)entry.mix.delete(entry.mix.keys().next().value);
  entry.mix.set(key,result);
  return result;
}
// The raccoon has its own face map. Keep her natural mask, nose and mouth
// across dyes, and recolour only the iris ring of an open eye.
function rocker(item,look){
  const coat=own(coats,look?.coat)||oldCoats.includes(look?.coat)?look.coat:'moon';
  const eye=item.eyes&&own(jewels,look?.eyes)?look.eyes:'cocoa';
  const src=item.layer;
  if(coat==='moon'&&eye==='cocoa')return src;
  let plate=src;
  if(coat!=='moon'){
    plate=item.base.get(coat);
    if(!plate){
      plate=tint(src,item.b,coat,null,item);
      item.base.set(coat,plate);
    }
  }
  if(eye==='cocoa')return plate;
  const key=coat+'-'+eye;
  if(item.mix.has(key))return item.mix.get(key);
  const result=inlay(plate,item.b,eye,null,item);
  if(item.mix.size>=item.limit)item.mix.delete(item.mix.keys().next().value);
  item.mix.set(key,result);
  return result;
}
const api=Object.freeze({coats,eyes,sheet,rocker});
root.MochiSkin=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);

/* F2, in the same 100-unit puppet space as Mochi-Doll.
 * After part(b,cx,cy,...) and before wear.body:
 * root.MochiMask?.wear(c,b,dir,rig,outfit,point,s);
 * Centered thumbnails: mask(c,id) in 80 x 40, badge(c,id) in 20 x 20.
 * All fields are cosmetic. No show state, account state or external art.
 */
(function(root){
'use strict';
const masks=Object.freeze({
  domino:'Midnight domino',angel:'Angel wings',ember:'Ember',
  prism:'Bass prism',raven:'Raven',outlaw:'Outlaw',tag:'Wildstyle'
});
const marks=Object.freeze({bolt:'Live wire',dagger:'Rose dagger',sheriff:'Sheriff',record:'Vinyl'});
const has=(set,id)=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(set,id);
const tau=2*Math.PI;
const gold=['#925020','#ffed9f','#fff9dc','#c27623','#713506','#ffd363','#9a5327'];
const silver=['#484353','#d7f7ff','#fff','#8496aa','#39324a','#fcfaff','#738396'];
const brass=['#bd7722','#fff0b0','#df8d2d','#72310e','#c47225','#ffe49c','#763617'];
const jet=['#140d1d','#544c62','#191826','#0b0910','#211a2b','#393146','#15131b'];
const enamel={
  domino:[jet,gold,'#ff3e6b','#57081b'],
  angel:[['#fff7e7','#fff','#f6d9ae','#fff9dc','#eca665'],gold,'#96ffff','#186086'],
  ember:[['#ffdf6a','#ff841a','#f23925','#9b0b2c','#531431'],brass,'#fffba2','#d03c04'],
  prism:[['#32f3ea','#3e419e','#240b69','#bb249a','#352166'],silver,'#7afafa','#5034cc'],
  raven:[['#121220','#3e334e','#191320','#0a0815','#332540'],silver,'#ff5482','#8a032d'],
  outlaw:[['#6b2d13','#b36428','#7a3619','#401820','#914627'],brass,'#64fadd','#006969'],
  tag:[['#fdc52a','#ac2560','#2d123b','#1b1d37','#17242b'],gold,'#e4ff2c','#37955f']
};
const stamps=new Map();
function tile(c,key,w,h,d,paint){
  let img=stamps.get(key);
  if(!img){
    const doc=c.canvas?.ownerDocument||root.document;
    if(doc?.createElement){
      img=doc.createElement('canvas');img.width=w*d;img.height=h*d;
    }else if(typeof root.OffscreenCanvas==='function')img=new root.OffscreenCanvas(w*d,h*d);
    else img=new c.canvas.constructor(w*d,h*d);
    const p=img.getContext('2d',{willReadFrequently:true});
    p.scale(d,d);p.translate(w/2,h/2);
    p.lineJoin='round';p.lineCap='round';
    paint(p);stamps.set(key,img);
  }
  c.drawImage(img,-w/2,-h/2,w,h);
}
function grad(c,x,y,u,v,stops){
  const g=c.createLinearGradient(x,y,u,v);
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));
  return g;
}
function finish(c,fill,edge,width){
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge&&width){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function dot(c,x,y,r,fill,h=r,a=0){
  c.beginPath();c.ellipse(x,y,r,h,a,0,tau);finish(c,fill);
}
function poly(c,pts,fill,edge,width=.33){
  c.beginPath();c.moveTo(pts[0],pts[1]);
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
  c.closePath();finish(c,fill,edge,width);
}
function path(c,x,y,...commands){
  c.beginPath();c.moveTo(x,y);
  for(const p of commands){
    if(p.length===2)c.lineTo(...p);
    else if(p.length===4)c.quadraticCurveTo(...p);
    else c.bezierCurveTo(...p);
  }
}
function line(c,x,y,u,v,tone,width){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);finish(c,null,tone,width);
}
function pin(c,x,y,r,metal=gold){
  dot(c,x,y+.12,r+.14,'#160d1b');
  dot(c,x,y,r,grad(c,x-r*.45,y-r,x+r*.6,y+r,metal));
  dot(c,x-r*.23,y-r*.47,r*.31,'#ffffe4',r*.18);
}
function gem(c,x,y,rx,ry,lite,deep,metal=gold){
  c.save();c.translate(x,y);c.scale(rx,ry);
  pin(c,0,0,.99,metal);
  dot(c,0,0,.81,'#1c1425');
  dot(c,0,0,.72,grad(c,-.3,-.68,.34,.7,[lite,deep,deep,lite]));
  poly(c,[-.53,-.09,-.21,-.59,.3,-.52,.07,-.15],'#fff8');
  poly(c,[.4,.12,-.16,.52,.39,.47],'#fff7');
  dot(c,-.25,-.38,.13,'#fff',.095);
  c.restore();
}
function shine(c,x,y,r,tone='#fffde1'){
  c.save();c.translate(x,y);c.scale(r,r);
  path(c,0,-1,[.08,-.12,.83,0],[.08,.09,0,1],[-.08,.09,-.83,0],[-.08,-.12,0,-1]);
  finish(c,tone);c.restore();
}
// Each half is drawn with +x toward its own ear. Vary the upper contour
// and outside edges freely. The inner bridge, muzzle relief and bores are fixed.
function outline(c,id){
  path(c,-11.82,-3.55,[-10.1,-10.5,-3.8,-12.7,3.1,-12.15]);
  switch(id){
    case 'angel':
      c.bezierCurveTo(12,-11,16,-18,23.3,-18.9);
      c.quadraticCurveTo(23,-13,19.6,-10.4);
      c.lineTo(23.8,-11.1);c.quadraticCurveTo(22.4,-5,19,-3.6);
      c.lineTo(21.5,-3.3);c.quadraticCurveTo(20,2,15.4,3.4);
      break;
    case 'ember':
      c.bezierCurveTo(6.6,-13.6,11.1,-12.6,13,-17.7);
      c.quadraticCurveTo(15,-15,13.8,-12.1);
      c.bezierCurveTo(15.5,-13.4,21.5,-12.4,22.9,-17.4);
      c.quadraticCurveTo(24.3,-11.8,19.7,-7.7);
      c.bezierCurveTo(18.3,-6,22,-6,23,-9.1);
      c.quadraticCurveTo(23.2,-1.6,15.3,3.3);
      break;
    case 'prism':
      c.lineTo(21,-14);c.lineTo(23.2,-9);c.lineTo(19.1,-3.9);
      c.lineTo(21.4,-2.8);c.lineTo(15.4,3.3);break;
    case 'raven':
      c.lineTo(9.8,-14.8);c.lineTo(10,-12.6);c.lineTo(24.1,-18.2);
      c.lineTo(21.6,-11);c.lineTo(24,-11.8);c.lineTo(19.3,-5.7);
      c.lineTo(22.5,-6);c.lineTo(18.1,1.5);c.lineTo(18.7,5.7);c.lineTo(15,4);break;
    case 'outlaw':
      c.bezierCurveTo(9,-12,11.4,-10.6,14.6,-8.9);
      c.lineTo(20,-8);c.quadraticCurveTo(22,-3.6,19.5,1.85);c.lineTo(15.3,3.3);break;
    case 'tag':
      c.lineTo(10,-12.8);c.lineTo(14.8,-14.4);c.lineTo(13,-11.8);
      c.lineTo(22.2,-13.3);c.lineTo(20.6,-8.2);c.lineTo(23.8,-7.2);c.lineTo(15.3,3.6);break;
    default:
      c.bezierCurveTo(11,-11.7,15.5,-11.5,21.1,-12.9);
      c.quadraticCurveTo(20,-3.5,15.5,3.3);
  }
  c.bezierCurveTo(12.7,7.5,7,9.38,.4,9.46);
  c.quadraticCurveTo(-5.6,9.65,-8.8,5.22);
  c.quadraticCurveTo(-10.2,2.1,-11.68,.13);
  c.closePath();
}
function opening(c){
  path(c,-9.27,1.02,[-9.37,-6.1,-4.52,-9.87,1.91,-9.48],
    [8.36,-9.03,11.59,-4.85,13.54,-1.1],
    [11.47,4.56,7.46,7.52,.23,7.53],[-5.5,7.53,-8.4,6.28,-9.27,1.02]);
  c.closePath();
}
function fringe(c,id,sign){
  const steel=grad(c,7,-14,16,2,silver);
  if(id==='angel'||id==='raven'){
    const white=id==='angel';
    const quills=white?[[22.7,-18.2,3.7,-9.9],[22.7,-10.6,8.9,-6.7],[20.2,-3,11.5,.41]]:
      [[23.6,-17.55,3.95,-10.15],[23.4,-11.15,8.5,-6.6],[21.27,-5.36,12.1,.31]];
    for(const [x,y,x0,y0] of quills){
      const m=grad(c,x0,y0-4,x0+3,y0+1.6,white?
        ['#f3c88f','#fff8df','#fff','#f9cd83']:['#1e1524','#75648a','#372437','#0d0a18']);
      path(c,x0,y0,[x0+3.5,y0-3.1,x-4.3,y+3.1,x,y],[x-1,y+6.1,x0+5.9,y0+1.5,x0,y0]);
      c.closePath();finish(c,m,white?'#a86924':'#030411',.47);
      path(c,x0+1.5,y0,[x0+6,y0-.8,x-2.6,y+2.5]);
      finish(c,null,white?'#fffdeb':'#b796bd',.39);
    }
    if(white){
      pin(c,14,2.4,.92);pin(c,12.6,3.78,.63);
      shine(c,15.5,-9.6,1.1);
    }else {
      for(let j=0;j<4;j++)pin(c,4+1.83*j,-11.08+.74*j,.56,silver);
      gem(c,15.44,.26,1.56,2.23,'#f04e83','#65052c',silver);
      poly(c,[12,4.4,13.1,7.2,14.2,2.55],steel,'#16101a');
    }
  }else if(id==='ember'){
    const fire=grad(c,14,-14,16,2,['#fff4b4','#ffd040','#fc741b','#d4131a','#86152d']);
    path(c,4.6,-10,[6.4,-12.4,10.29,-11.4,12,-14.78],
      [11.8,-12.77,10.3,-10.9],[13.8,-11.27,17.9,-9.6,21.58,-14],
      [21.6,-9.07,14.9,-8.8,17.07,-4.9],[18.2,-4,19.4,-5.6,20.36,-5.68],
      [18.27,-1.2,16.7,.29,13.37,1.77],[12.25,-5.25,6.8,-7.74,4.6,-10]);
    finish(c,fire,'#fff09c',.46);
    path(c,13,-4.13,[14.2,-8,16.3,-6.7,18.3,-10.21],[15.4,-8.07,10.4,-10,13,-4.13]);
    finish(c,'#a7091e');shine(c,16.8,-7.3,1.24);
  }else if(id==='prism'){
    const neon=sign<0?'#35faff':'#ff49ce',foil=sign<0?'#2083ea':'#b534a9';
    poly(c,[1,-11.54,20.2,-13.34,12.7,-7.89],grad(c,4,-14,16,-8,[neon,'#eeffff',foil]),'#161435');
    poly(c,[21.1,-12.27,22.6,-9,15.72,-1.21,11.4,-7.74],grad(c,11,-9,20,-3,['#5645c8',neon,'#1f1751']),'#0f1423');
    poly(c,[18,-9,13.2,-7.91,15.2,-3.7],neon);
    poly(c,[6.3,7.7,15,3.3,19.9,-2.5,18.7,-3.5,13.8,2.7],neon);
    for(let k=0;k<3;k++)line(c,14.9+k*1.35,-7.24-k*.24,14.9+k*1.35,-5.5-k*.71,'#fff',.51);
  }else if(id==='outlaw'){
    c.save();c.setLineDash([.9,.91]);outline(c,id);finish(c,null,'#fde5b9',1.41);c.restore();
    for(let i=0;i<8;i++){
      const a=tau*i/8;
      dot(c,16.6+2.25*Math.cos(a),-3.71+2.25*Math.sin(a),1.04,'#ffe8b3',.49,a);
    }
    gem(c,16.6,-3.71,2.04,2.04,'#63efd7','#015557',silver);
    for(let k=0;k<3;k++)pin(c,10.5-2.1*k,-8.6-.94*k,.52,brass);
    path(c,12,.14,[17.1,1.45,19.6,.75]);finish(c,null,'#45130b',.47);
  }else if(id==='tag'){
    const fluo=sign>0?'#fff72d':'#cfff2e';
    poly(c,[6.7,-10.45,10.7,-7.25,17,-10.03,14.8,-5.88,21.4,-9.12,15.2,-2.53,12.1,-3.27,6.3,-7.49],
      '#f5177d','#ffe3be',.49);
    poly(c,[7,-9.9,18.9,-13.1,16.4,-10.16,20.4,-10.51,13.32,-7,15,-9.08],fluo,'#260f33');
    for(let i=0;i<4;i++)dot(c,6.7+1.3*i,-11.71+.63*i,.24+i*.06,'#fff');
    line(c,13,.41,11.14,3.5,fluo,1.08);
    line(c,15.79,.29,12.97,2.99,'#fa549e',.63);
  }else{
    path(c,3,-10.51,[11,-9,15.3,-9.3,19.47,-11.49],[16.1,-7.1,14.9,-4.55]);
    finish(c,null,grad(c,6,-10,18,-4,gold),.58);
    pin(c,16.15,-7.46,.91);pin(c,15,-5.45,.48);
    pin(c,11.87,4.02,.59);
  }
}
function half(c,id,sign){
  const [cloth,binding]=enamel[id],edge=grad(c,-3,-13,14,10,binding);
  const gemColor=id==='prism'?(sign>0?'#ffa6ff':'#7affff'):edge;
  c.save();c.translate(.05,1.15);outline(c,id);
  finish(c,'#2d0f216e','#270d1d3a',1.25);c.restore();
  outline(c,id);finish(c,grad(c,0,-12,2,10,cloth),'#170e1e',1.72);
  finish(c,null,edge,.65);
  c.save();c.clip();
  path(c,-14,-1,[3,-13,9.9,-6,24,-12],[24,-24],[-14,-24]);
  finish(c,'#fff2ed1c');
  fringe(c,id,sign);c.restore();
  opening(c);finish(c,null,'#11091cee',2.18);finish(c,null,gemColor,.87);
  c.save();opening(c);c.clip();
  c.clearRect(-14,-13,32,25);c.restore();
}
// In each pose, first pair is midpoint x,y in point() space. Each eye is
// relative to that midpoint. Profile art faces screen right before reflection.
const pose={
  0:[1.435,-70.345,[[-12.675,.635,-1,1,1,0],[12.675,-.635,1,1,1,0]]],
  5:[1.08,-68.27,[[-14.7,.81,-1,1.07,.97,0],[14.7,-.81,1,1.06,.97,0]]],
  6:[10.84,-71.285,[[-10.27,1.655,-1,.95,1,.08],[10.27,-1.655,1,.647,.93,-.28]]],
  7:[17.64,-70.06,[[0,0,-1,.55,1,-.45]]],
  8:[0,-70.5,[]]
};
function garment(c,id,b){
  const [cloth,binding,bright,deep]=enamel[id];
  const metal=grad(c,0,-5,0,3,binding);
  if(b===8||b===7){
    const x=b===7?-40:-33,r=b===7?-6:33;
    path(c,x,-1.48,[(x+r)*.5,3.5,r,-1.48]);
    finish(c,null,'#150e1e',5.6);finish(c,null,grad(c,x,-4,r,4,cloth),4.36);
    finish(c,null,metal,.37);
    if(b===8){gem(c,0,1,3.23,2.7,bright,deep,binding);return;}
  }
  if(b!==7){
    c.save();c.translate(b===6?1.23:0,0);c.rotate(b===6?-.15:-.05);
    path(c,-6.1,.21,[-5.3,-6,0,-4.77],[5,-6,6,.29],[1.45,-1.44,0,.3],[-2.65,-1.6,-6.1,.21]);
    finish(c,grad(c,-5,-4,4,1,cloth),'#200d17',1.52);finish(c,null,metal,.57);
    c.restore();
  }
  for(const [x,y,side,w,h,a] of pose[b][2]){
    c.save();c.translate(x,y);c.rotate(a);c.scale(side*w,h);
    half(c,id,side);c.restore();
  }
  if(b!==7){
    c.save();c.translate(b===6?1.34:0,-3.1);if(b===6)c.scale(.8,1);
    if(id==='prism'||id==='tag'){
      poly(c,[0,-2.77,2.89,0,0,2.78,-2.88,0],metal,'#100924',.64);
      poly(c,[0,-1.82,1.67,0,0,1.7,-1.7,0],grad(c,0,-1.5,0,2,[bright,deep]),'#3b263c');
      shine(c,-.42,-.68,.62);
    }else gem(c,0,0,id==='domino'?1.75:2.1,id==='angel'?2.95:2.26,bright,deep,binding);
    c.restore();
  }
}
function mask(c,id,b=0){
  if(!has(masks,id)||!has(pose,String(b)))return false;
  tile(c,'m/'+id+'/'+b,82,42,6,p=>garment(p,id,b));return true;
}
// Small enamel cheek signatures. Use a solid, legible central shape with
// tighter bevels, grooves and facets for a close-up in the wardrobe.
function pinArt(c,id){
  const bright=grad(c,-2,-7,3,6,silver),carat=grad(c,-4,-6,4,6,gold);
  dot(c,.4,.53,7.6,'#4e141e56',7.23);
  if(id==='bolt'){
    c.rotate(.16);
    dot(c,0,0,7.16,'#170e32');dot(c,0,0,6.53,grad(c,0,-6,0,5,['#481c74','#211535','#230642']));
    c.save();c.rotate(-.52);c.beginPath();c.ellipse(-.3,.4,8.6,3.59,.06,0,tau);
    finish(c,null,'#ff409a',1.11);c.restore();
    poly(c,[.43,-8.3,6.1,-8.3,1.08,-1.89,5.55,-1.89,-3.94,8.51,-1.84,1.46,-5.39,1.46],
      grad(c,-3,-8,3,8,['#fff','#04fff9','#3d80ff']),'#0b1738',1.35);
    finish(c,null,'#e4ffff',.53);
    poly(c,[.43,-7.6,4.98,-7.6,.32,-1.6,-1.08,-1.6],'#fffcae');
    shine(c,-4.69,-4.72,1.57);
  }else if(id==='dagger'){
    c.rotate(.54);
    dot(c,-.11,.09,6.7,grad(c,0,-7,0,7,['#250f2a','#6e052e','#350b29']));
    // Diamond-cut steel, wrapped grip and two halves of the wilted rose.
    poly(c,[-2.58,-2.36,2.58,-2.36,2.08,4.06,0,8.9,-2.08,4.06],
      bright,'#1a111f',.93);
    poly(c,[0,-1.73,0,8.07,-1.83,3.94,-1.83,-1.73],'#f7ffff');
    line(c,0,-6.94,0,-2.7,'#160d1e',3.8);line(c,0,-7,0,-2.66,carat,2.54);
    for(let i=0;i<3;i++)line(c,-1.13,-6.42+i*1.22,1.01,-5.66+i*1.22,'#482138',.53);
    pin(c,0,-7.9,1.13);
    path(c,-6.21,-3.21,[-3.83,-1.35,0,-2.18],[3.92,-1.35,6.28,-3.28]);
    finish(c,null,'#1b0c1a',2.67);finish(c,null,carat,1.52);
    for(const s of [-1,1])dot(c,1.77*s,-2.77,2,'#9d043a',1.23,.5*s);
    gem(c,0,-2.09,2.38,2.04,'#ff84ac','#980327');
    shine(c,-1.51,2.58,.97);
  }else if(id==='sheriff'){
    dot(c,0,0,6.97,'#693015');dot(c,0,0,6.42,carat);dot(c,0,0,5.55,'#46302a');
    for(let i=0;i<6;i++){
      c.save();c.rotate(i*tau/6);
      poly(c,[-3.07,-2.4,0,-8.5,3.07,-2.4],carat,'#5c220c',.81);
      poly(c,[-2.65,-2.4,-.06,-7.61,-.06,-2.4],'#fffad3');
      pin(c,0,-7.73,.99);c.restore();
    }
    gem(c,0,0,3.6,3.6,'#67fbe1','#066d7a');
    shine(c,-2.2,-2.47,1.34);
  }else{
    dot(c,0,0,8.23,'#241226');dot(c,0,0,7.9,carat);
    dot(c,0,0,7,grad(c,-4,-6,3,5,['#3c2b4c','#050817','#484054','#0b0817']));
    for(let i=0;i<5;i++){
      c.beginPath();c.arc(0,0,3.54+i*.72,0,tau);finish(c,null,i%2?'#03040c':'#9e91aa',.22);
    }
    for(let i=0;i<2;i++){
      c.rotate(Math.PI);
      c.beginPath();c.moveTo(0,0);c.arc(0,0,6.91,.39,.95);c.closePath();
      finish(c,grad(c,3,1,6,6,['#e9f6ff00','#f2fcffd2','#daa3ff16']));
      line(c,3.19,1.24,6.29,2.57,'#fff',.34);
    }
    dot(c,0,0,3.3,carat);
    dot(c,0,0,2.75,grad(c,0,-3,0,3,['#ff6b94','#fa1a48','#ae123c']));
    dot(c,0,0,.79,'#ffefd8');dot(c,0,0,.46,'#23152f');
    shine(c,4.91,-5.33,1.43);
  }
}
function badge(c,id){
  if(!has(marks,id))return false;
  tile(c,'b/'+id,20,20,11,p=>pinArt(p,id));return true;
}
// The live squeeze projects a white eye shell over the plush. Clip these
// wearables behind each shell without clearing any pixels from the picture.
function eyeRoom(c,k,press){
  if(!(k>.012))return;
  k=Math.min(1.13,k);press=Math.max(0,Math.min(.42,press||0));
  const sx=78.4/600,sy=96.4/838;
  for(const [x,y,side] of pose[0][2]){
    c.beginPath();c.rect(-75,-67,150,130);
    c.ellipse(x+side*(13+13*k)*sx,y-(6+11*k)*sy,
      82*sx*(1+.19*k),74*sy*(1+.37*k)*(1+.56*press)/(1-press),0,0,tau);
    c.clip('evenodd');
  }
}
// New enamel marks are fixed to the cheek under the near eye. The far ear
// passes over the strap on the profile, just like the existing brow straps.
const cheek={
  0:[-20.42,-58.39,.659],5:[-20.8,-57.72,.68],
  6:[-5.42,-57.72,.651],7:[16.35,-58.15,.626]
};
function wear(c,b,dir,rig,look,point,s){
  const id=look?.mask,mark=look?.mark,show=has(masks,id),sign=has(marks,mark)&&b!==8;
  if((!show&&!sign)||!pose[b])return;
  const [px,py]=pose[b];
  const reflect=(b===6||b===7)&&dir<0?-1:1;
  const [x,y]=point(px*reflect,py);
  c.save();c.translate(x,y);c.rotate(rig.lean);c.scale(reflect,1);
  if(b===0)eyeRoom(c,s?.eyes,s?.squash);
  if(show)mask(c,id,b);
  if(sign){
    const [mx,my,size]=cheek[b];
    const push=b===0?Math.min(1,Math.max(0,s?.eyes||0)):0;
    const squash=push*Math.min(1,Math.max(0,s?.squash||0)/.35);
    // The cheek moves out and down with the pressure. Keep a little space
    // above the collar, even at the strongest squeeze.
    c.translate(mx-px-3.65*push-2.85*squash,my-py+3.75*push+1.37*squash+(show?.52:0));
    c.rotate(b===7?-.26:b===6?.11:0);
    c.scale(size*(b===7?.77:1),size);
    badge(c,mark);
  }
  c.restore();
}
const api=Object.freeze({masks,marks,mask,badge,wear});
root.MochiMask=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);

/* Original artwork for the twelve music pieces. Coordinates are in Mochi F2
 * units, with 100 from soles to brow. The host supplies motion and tempo.
 * No sensors, files, audio, timers, ownership decisions or external requests.
 */
(function(root){
'use strict';
const names=Object.freeze({
 wrists:Object.freeze({rotor:'Bass Orbit',spikes:'Pit Crew',concho:'Saddle Stars',watch:'Ice Time'}),
 neck:Object.freeze({whistle:'Last Whistle',bat:'Night Flight',bolo:'Blue Mesa',rope:'Heavy Rotation'}),
 prop:Object.freeze({poi:'Twin Suns',guitar:'Shredder',lasso:'Roundup',box:'Block Party'})
});
const has=(slot,id)=>Object.hasOwn(names,slot)&&Object.hasOwn(names[slot],id);
const tau=Math.PI*2,pi=Math.PI,ink='#221623',gold=['#814018','#ffce57','#fff1ac','#ce7216','#fff192','#b8681a'];
const steel=['#38425a','#e1f0ff','#ffffff','#7685a7','#414565','#e5f7ff','#8086a1'];
const graphite=['#080b19','#485066','#0e1021','#292638','#05050f'];
const acid=['#f7ffb1','#b9ff0b','#70df22','#077737'],hot=['#ffe1f8','#ff67ba','#ff0877','#8f1467'];
const aqua=['#f6fff9','#4cfff4','#00d1e4','#3360cd'],plum=['#fcd0fd','#cf79ff','#6844d8','#4c1496'];
const beatHit=b=>Number.isFinite(b)&&b>=0?(.5+.5*Math.cos(b*tau))**4:0;
const finishes=new Map();
function tile(c,key,box,small,art){
 const name=key+(small?'@2':'@9');
 let layer=finishes.get(name);
 const [x,y,w,h]=box;
 if(!layer){
  const factor=small?2:9;
  if(root.document?.createElement)layer=root.document.createElement('canvas');
  else if(typeof OffscreenCanvas!=='undefined')layer=new OffscreenCanvas(1,1);
  if(!layer){c.save();art(c);c.restore();return;}
  layer.width=Math.ceil(w*factor);layer.height=Math.ceil(h*factor);
  const q=layer.getContext('2d',{willReadFrequently:true});
  q.setTransform(layer.width/w,0,0,layer.height/h,-x*layer.width/w,-y*layer.height/h);
  q.lineJoin=q.lineCap='round';art(q);
  finishes.set(name,layer);
 }
 c.drawImage(layer,x,y,w,h)
}
function begin(c,x=0,y=0,a=0,sx=1,sy=sx){
 c.save();c.translate(x,y);if(a)c.rotate(a);
 if(sx!==1||sy!==1)c.scale(sx,sy);
 c.lineJoin=c.lineCap='round'
}
function finish(c,fill,stroke,width=.42){
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function path(c,points,fill,stroke,width){
 c.beginPath();c.moveTo(...points[0]);
 for(let i=1;i<points.length;i++){
  const v=points[i];
  if(v.length===2)c.lineTo(...v);
  else if(v.length===4)c.quadraticCurveTo(...v);
  else c.bezierCurveTo(...v)
 }
 if(fill)c.closePath();finish(c,fill,stroke,width)
}
function line(c,x,y,u,v,tone,width=.45){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);finish(c,null,tone,width)
}
function oval(c,x,y,r,s,fill,edge,width=.38,a=0){
 c.beginPath();c.ellipse(x,y,r,s,a,0,tau);finish(c,fill,edge,width)
}
const dot=(c,x,y,r,col,edge,width)=>oval(c,x,y,r,r,col,edge,width);
function block(c,x,y,w,h,r,tone,edge,width){
 c.beginPath();c.roundRect(x,y,w,h,r);finish(c,tone,edge,width)
}
function grad(c,x,y,u,v,colors){
 const g=c.createLinearGradient(x,y,u,v);
 colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g
}
function light(c,x,y,r,col,strength=1){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,col);g.addColorStop(1,col+'00');
 c.save();c.globalAlpha*=strength;dot(c,x,y,r,g);c.restore()
}
function star(c,x,y,r,fill,edge,n=5){
 const p=[];
 for(let i=0;i<2*n;i++){
  const a=pi*i/n-pi*.5,k=i%2?r*.47:r;p.push([x+k*Math.cos(a),y+k*Math.sin(a)])
 }
 path(c,p,fill,edge,.23)
}
function glint(c,x,y,t,phase,m=1){
 const f=(.5+.5*Math.cos(t*2.2+phase))**23;
 if(f<.08)return;
 begin(c,x,y,.18*f,m*f);light(c,0,0,3,'#ffe4b9',.59);
 path(c,[[0,-2.2],[.15,-.22,1.55,0],[.15,.19,0,2.2],[-.12,.2,-1.55,0],[-.13,-.22,0,-2.2]],'#ffffed');c.restore()
}
function rivet(c,x,y,r=.65,tone=steel){
 dot(c,x,y,r+.23,'#120c24');dot(c,x,y,r,grad(c,x-r,y-r,x+.45*r,y+r,tone));
 dot(c,x-.32*r,y-.42*r,r*.26,'#ffffef')
}
function stud(c,x,y,r){
 begin(c,x,y,.13,r);
 path(c,[[0,-1.17],[.92,-.35],[.62,.74],[0,1.08],[-.85,.35],[-.82,-.31]],'#84abcd','#3c4671',.14);
 path(c,[[-.82,-.31],[0,-1.17],[.24,.05],[-.05,.3]],'white');
 path(c,[[.24,.05],[0,-1.17],[.92,-.35],[.64,.74]],'#bddbee');
 path(c,[[-.85,.35],[-.06,.27],[.61,.74],[0,1.08]],'#fff');
 c.restore()
}
function arcBand(c,y,width,color,f=10){
 path(c,[[-f,y-1.2],[-f*.6,y+1.6,f*.58,y+1.6,f,y-1.2]],null,color,width)
}
// ANGLED PAW CUFFS
function pony(c,x,y,w,h,fill,a){
 begin(c,x,y,a);
 block(c,-w*.5,-h*.5,w,h,w*.32,grad(c,-w*.23,-h*.5,w*.26,h*.5,fill),'#35163e',.28);
 line(c,-w*.25,-h*.16,-w*.15,-h*.32,'#ffffffd6',.47);
 oval(c,0,-h*.39,w*.19,.14,'#190d3270');c.restore()
}
function xBase(c){
 arcBand(c,.3,8.6,'#2d0c4a',8.1);
 for(const side of [-1,1]){
  arcBand(c,side*3.32,2.7,'#201842',9.7);
  for(let i=-4;i<=4;i++){
   const x=i*2.48,k=(i+4)%4;
   pony(c,x,side*3.45+.87-.022*x*x,2.64,3.24,[aqua,acid,plum,acid][k],-.043*x)
  }
  for(const i of [-8,-4,0,4,8]){
   for(const f of [-1,1])pony(c,i+.93*f,.75+side*1.72-.018*i*i,1.96,2.68,hot,.62*f*side)
  }
 }
}
function roller(c,angle){
 for(let k=0;k<16;k++){
  const a=k*tau/16+angle,d=Math.cos(a);
  if(d<-.01)continue;
  const x=10.1*Math.sin(a),y=1.24-.022*x*x;
  begin(c,x,y,-.043*x,.35+.65*d,1);
  const key=k%4;
  tile(c,'bead'+key,[-3,-3.3,6,6.6],false,q=>{
   pony(q,0,0,4.4,4.45,[acid,plum,aqua,hot][key],0);
   if(key===0){
    dot(q,0,0,2.14,'#ebff16',ink,.34);
    dot(q,-.72,-.41,.27,ink);dot(q,.74,-.41,.27,ink);path(q,[[-1,.34],[.04,1.83,1,.34]],null,ink,.35)
   }else oval(q,-.58,-.87,.58,.32,'#ffffffbf')
  });
  c.restore()
 }
}
function leather(c,tan){
 const colors=tan?['#412014','#8e401e','#da8640','#8b4322','#461b15']:['#100e1b','#44364b','#1b1523','#322432','#0a0811'];
 arcBand(c,.59,9.18,'#29111e',7.3);
 arcBand(c,.05,8.58,grad(c,-11,-1,11,1,colors),7.3);
 for(const s of [-1,1]){
  arcBand(c,3.65*s,.51,tan?'#5a2819':'#0a090e',8.05);
  c.save();c.setLineDash([.82,.56]);
  arcBand(c,3.1*s,.29,tan?'#ffcf86':'#a685a8',8.6);c.restore()
 }
}
function spikes(c){
 leather(c,false);
 for(let i=-2;i<=2;i++){
  const x=i*4.5,y=.46-.018*x*x,r=1-Math.abs(i)*.08;
  begin(c,x,y,-i*.48,r);
  dot(c,0,.3,2.35,'#0c0717');
  dot(c,0,0,2.14,grad(c,-2,-2,.4,2,steel));
  oval(c,0,0,1.85,1.46,'#18132c');
  path(c,[[-1.66,-.33],[-.45,-1.94,1.64,-.4],[.65,5.94]],grad(c,-1.54,.6,1.64,.26,steel),'#161124',.29);
  line(c,-.65,-.43,.57,5.31,'#fff9f5',.25);
  c.restore()
 }
 for(let i=-1;i<=1;i+=2)rivet(c,6.75*i,-2.56,.69)
}
function saddle(c){
 leather(c,true);
 for(const f of [-1,1]){
  begin(c,f*8,.12,-.16*f,.86);
  path(c,[[-2.9,1.5],[-2.6,-2.36,2.34,-3.42,1.84,-.9],[1.53,.55,-.36,.11,.3,-.68]],null,'#512419',.58);
  path(c,[[-2.86,1.84],[-2.54,-1.77,2.52,-3.02,2.1,-.9]],null,'#ffce83',.3);
  rivet(c,.29,.74,1.12,gold);c.restore()
 }
 dot(c,0,1.4,5.78,'#53211f');
 for(let i=0;i<16;i++){
  const a=i*tau/16;rivet(c,5.06*Math.cos(a),.85+4.84*Math.sin(a),.84)
 }
 dot(c,0,.85,4.86,grad(c,-2,-4,1,5,steel),'#514450',.36);
 dot(c,0,.85,4.24,'#453543','#f8eee0',.36);
 star(c,0,.9,4.42,grad(c,0,-3,0,4,gold),'#673617');
 star(c,0,.9,3.77,null,'#fae3a9');
 dot(c,0,.83,1.15,'#00bcbb','#325366',.18);dot(c,-.34,.32,.4,'#fff')
}
function iceBand(c,clock){
 arcBand(c,.12,7.9,'#18213b',7.2);
 for(let k=-3;k<=3;k++){
  const x=k*3.07;
  begin(c,x,.57-.021*x*x,-x*.039);
  block(c,-1.58,-3.74,3.16,7.48,.8,grad(c,-1.3,-2,1.33,2,steel),'#132145',.26);
  block(c,-1.52,-2.03,3.04,4.06,.55,grad(c,-.42,-2,.46,2,gold),'#593726',.25);
  stud(c,0,0,1.11);for(const y of [-2.83,2.78])stud(c,0,y,.64);
  c.restore()
 }
 if(!clock)return;
 block(c,5.92,-.54,1.81,2.29,.42,grad(c,6,-.5,6,1.6,gold),'#341931');
 dot(c,0,.8,6.82,grad(c,-3,-4,2.1,7,steel),'#211838',.45);
 dot(c,0,.6,6.34,'#56627c');
 for(let i=0;i<20;i++){
  const a=i*tau/20;stud(c,5.53*Math.cos(a),.6+5.53*Math.sin(a),.85)
 }
 dot(c,0,.6,4.86,grad(c,-3,-3,2,5,gold),'#493447',.25);
 dot(c,0,.6,4.33,grad(c,-4,-4,3,5,['#1f2161','#0f0f2c','#253970','#0d0d34']));
 for(let i=0;i<12;i++){
  const a=i*tau/12,x=Math.cos(a),y=Math.sin(a);
  line(c,x*3.29,.6+y*3.29,x*3.97,.6+y*3.97,'#f9ffff',i%3?.21:.48)
 }
 line(c,0,.6,-2.3,-.87,'#fffbcf',.54);line(c,0,.6,2.4,-1.58,'#fffdf2',.48);
 oval(c,-1.3,-1.48,2.8,1,'#d8efff38',null,0,-.44)
}
function wrist(c,id,side,t=0,beat=-1,small=false){
 if(!has('wrists',id))return false;
 const clock=side<0,hit=beatHit(beat);
 begin(c,-side*1.05,6.12,side*.10,.925);
 tile(c,id+(id==='watch'&&clock?'face':''),[-15,-8.1,30,19.2],small,q=>{
  oval(q,.36,1.9,11.38,5.5,'#6c3e4242');
  if(id==='rotor'){xBase(q);if(small)roller(q,0)}
  else if(id==='spikes')spikes(q);
  else if(id==='concho')saddle(q);
  else iceBand(q,clock)
 });
 if(!small){
  if(id==='rotor')roller(c,side*(t*.92+.09*Math.sin(t*2))+.045*hit);
  if(id==='watch'&&clock){
   begin(c,0,.6,t*tau/60+.57);
   line(c,0,1,0,-3.52,'#fd456b',.21);dot(c,0,0,.55,'#fff3ba');c.restore()
  }
  if(id!=='rotor')glint(c,id==='watch'&&clock?-4.3:-4.6,id==='concho'?-2:-3.16,t,side+.68,1.1)
 }
 c.restore();return true
}

// The drop and the band have independent pivots so pendants can settle
// after a turn while the ends stay tucked into the ears.
function chainY(id,x){
 const at=x/33;
 if(id==='bat')return 3.54-at*at*7.4;
 if(id==='rope')return 7.65-at*at*11.51;
 return (id==='bolo'?5.57:7.29)-(id==='bolo'?9.43:11.15)*Math.abs(at)**1.25
}
function band(c,id){
 const cord=(y,w,tone)=>{
  const p=[];
  for(let x=-33;x<=33;x+=1.5)p.push([x,chainY(id,x)+y]);
  path(c,p,null,tone,w)
 };
 cord(1.24,id==='rope'?6.66:4.91,'#6e30252a');
 if(id==='bat'){
  cord(.73,5.14,'#441c334e');cord(0,4.15,'#170e1c');
  cord(-.2,3.12,grad(c,-31,0,31,0,['#48122c','#aa1847','#4a0b28','#891137','#410922']));
  cord(-1.39,.36,'#cb5973');cord(1.39,.4,'#060611');
  for(const x of [-30,-24,24,30])rivet(c,x,chainY(id,x),1);
  return;
 }
 if(id==='rope'){
  cord(1.03,5.15,'#5a213857');
  for(let i=0;i<=30;i++){
   const x=i*2.18-32.7,y=chainY(id,x);
   begin(c,x,y,-x*.021);
   oval(c,0,.2,2.39,1.46,null,'#6a3016',1.77,-.41);
   oval(c,0,-.05,2.2,1.38,null,grad(c,-2,-1.88,1.4,1.31,gold),1.35,-.41);
   line(c,-2.09,.24,.78,-1.75,'#fff1ad',.44);
   c.restore()
  }
  return
 }
 const rave=id==='whistle';
 cord(.62,3.06,'#6f2a3055');cord(0,2.65,'#1b1521');cord(-.1,1.88,rave?'#f00f85':'#392835');
 c.save();c.setLineDash([1.14,1.83]);cord(-.13,1.8,rave?'#ff9d28':'#705451');c.restore();
 cord(-.76,.37,rave?'#ffb3f3':'#aa8b78');
 if(rave){
  for(const f of [-1,1]){
   for(let i=0;i<5;i++){
    const x=f*(14.4+i*2.89);
    pony(c,x,chainY(id,x),2.92,4.1,[acid,aqua,plum,hot,acid][i],-f*.37)
   }
  }
 }
}
function whistle(c){
 oval(c,0,.95,1.86,1.98,null,ink,1.4);
 oval(c,0,.95,1.86,1.98,null,grad(c,-1,0,2,2.8,steel),.91);
 begin(c,-1.43,7.22,.53);
 const body=[[-3.84,-3.4],[-2.04,-5.14,.32,-4.88],[11.7,-4.88],[12.06,-1.18],[8.88,.02],[5.11,.03],[3.74,6.18,-3.21,6.05,-4.81,1.8],[-5.72,-1.34,-3.84,-3.4]];
 begin(c,.1,.82);path(c,body,'#0a623b','#163438',.6);c.restore();
 path(c,body,grad(c,2,-5,3,5,acid),'#152526',.58);
 block(c,-1.34,-5.1,3.05,2.18,.64,grad(c,-1,-5,1,-3,acid),ink,.33);
 block(c,3.55,-4.69,3.27,1.52,.21,'#122d31','#f5ff90',.25);
 path(c,[[3.05,-3.03],[7.17,-3.16],[6.39,-1.94],[4.93,-1.29]],'#459128');
 line(c,7.49,-4.12,11.4,-4.06,'#fdffd8',.46);
 path(c,[[10.96,-4.52],[11.99,-4.95],[12.19,-1.13],[11.15,-.58]],'#568e17','#36660d',.31);
 line(c,11.52,-3.88,11.6,-1.56,'#0a3320',.44);
 dot(c,-.4,.46,4.29,grad(c,-2.39,-3.61,2,3.85,['#fbff9f','#8ded0c','#00ab60']),'#d8ff66',.47);
 dot(c,-.4,.46,3.24,grad(c,-.3,-3,-.3,3.9,['#006c4f','#69dc10','#ebff59']),'#339427',.34);
 path(c,[[.12,-2.29],[-2.36,.73],[-.65,.65],[-1.05,3.1],[1.45,-.37],[-.01,-.18]],'#194127');
 oval(c,-2.63,-1.74,.94,.41,'#fffceb',null,0,-.47);
 c.restore()
}
function bat(c){
 // Scalloped membrane, rounded pewter veins and bevelled garnet.
 for(const s of [-1,1]){
  begin(c,0,0,0,s,1);
  const edge=[[1.45,3.47],[3.08,-3.38,10.15,-5.98,19.88,-6.91],[16.41,-4.02,19.91,1.2,20.44,1.59],[15.75,.28,13.34,2.03,13.03,5.52],[9.49,3.7,7.22,6.39,6.07,8.14],[4.2,6.1,2.7,6.07,1.45,6.55]];
  path(c,edge,grad(c,8,-7,13,5,graphite),'#140f1c',1.25);
  path(c,edge,null,grad(c,10,-7,10,6,steel),.63);
  path(c,[[3.99,1.07],[8.93,-3.82,13.5,-4.84,18.94,-6.44]],null,'#d6e8f4',.5);
  path(c,[[18.92,-6.27],[12.47,-3.89,8.67,-.17,6.2,7.74]],null,'#8390a7',.6);
  path(c,[[18.92,-6.27],[14.38,-2.28,13.36,.24,13.08,5.02]],null,'#85829c',.57);
  path(c,[[8.23,4.35],[9.13,.26,14.33,-3.82,16.38,-4.63],[12.7,-.49,12.37,2.75]],'#6e1742');
  path(c,[[15.52,.16],[16.44,-2.7,18.14,-3.98],[17.75,-1.97,18.64,-.15]],'#86214d');
  path(c,[[.54,-.29],[4.47,-4.59],[3.63,.76]],'#645e7a',ink,.49);c.restore()
 }
 const cut=[[0,-1.93],[4.38,.62],[4.26,4.88],[0,9.19],[-4.26,4.88],[-4.38,.62]];
 path(c,cut,'#ad0024','#160b16',1.94);
 path(c,cut,grad(c,0,-2,0,9,['#f93059','#b40a35','#51042a','#e23950']),grad(c,-5,-1,5,7,steel),1.2);
 path(c,[[0,-1.19],[-3.57,1.11],[-1.79,3.37],[1.68,2.35]],'#fd4871');
 path(c,[[-3.73,1.19],[-3.61,4.83],[-.21,8.02],[-1.8,3.35]],'#7c0c34');
 path(c,[[.07,8.02],[1.78,2.9],[3.67,4.33]],'#ff6347');
 path(c,[[-2.65,.86],[-1.27,.3],[-.62,1.36],[-2.01,2]],'#fff8f0');
 rivet(c,0,9.85,.81);
 path(c,[[0,10.48],[2.63,13.3,1.55,15.04,0,15.15],[-1.55,15.04,-2.63,13.3,0,10.48]],grad(c,-1.69,12.8,1.64,13.1,['#79082a','#ff295a','#760022']),'#33132d',.44);
 dot(c,-.63,12.95,.46,'#fff2de')
}
function agate(c){
 for(let i=0;i<23;i++){
  const a=i*tau/23;
  rivet(c,6.67*Math.cos(a),7.26*Math.sin(a),.99)
 }
 oval(c,0,0,6.8,7.42,grad(c,-4,-7,5,7,steel),'#302030',.4);
 oval(c,0,0,5.94,6.53,'#523927');
 oval(c,0,0,5.49,6.11,grad(c,-1.2,-6,2.42,6,['#225567','#22bec4','#4cf7db','#037c89','#054564']),'#e3ede9',.35);
 for(const p of [[[-5.42,-1.43],[-2.64,-1.87],[-2.06,1.63],[.19,3.31],[1.11,5.72]],[[-2.07,1.77],[-3.83,3.84]],[[2.7,-4.99],[2.28,-1.69],[5.16,.77]],[[2.28,-1.69],[3.33,2.01],[4.02,3.96]]])path(c,p,null,'#4d362e9d',.27);
 oval(c,-1.93,-3.34,2.61,1.02,'#edfffcbe',null,0,-.5);
 dot(c,-3.81,-1.04,.56,'#fcfffd')
}
function boloTips(c){
 for(const s of [-1,1]){
  begin(c,1.3*s,0,-.205*s,1,1);
  const pull=s<0?15.92:17;
  line(c,0,3,0,pull,'#211620',2.03);
  c.save();c.setLineDash([.72,.59]);line(c,-.23,3,-.23,pull,'#a38e71',1.02);c.restore();
  begin(c,0,pull);
  path(c,[[-1.62,-1.15],[1.6,-1.15],[.85,4.83],[0,6.79],[-.93,4.92]],grad(c,-1.25,0,1.35,0,steel),'#211323',.37);
  for(const n of [-.44,.49])line(c,-1.44,n,1.44,n,'#6a5f5a',.32);
  c.restore();c.restore()
 }
}
function record(c){
 oval(c,0,.3,1.98,2.65,null,'#672d18',1.73);
 oval(c,0,.3,1.98,2.65,null,grad(c,-1,-1,1.7,1.8,gold),1.21);
 begin(c,0,9.14);
 dot(c,0,.74,8.24,'#431a1f');
 dot(c,0,0,8.23,grad(c,-2.13,-8,4.06,7,gold),ink,.39);
 dot(c,0,0,7.13,grad(c,-5,-5,5,5,['#161426','#232031','#665674','#151628','#0a0b18','#53546d']));
 for(const r of [4.51,5.18,5.91,6.6])dot(c,0,0,r,null,'#1f1a2a',.25);
 for(const s of [-1,1]){
  path(c,[[0,0],[s*2.38,s*6.52],[s*5.23,s*4.42]],'#a8a7c13b')
 }
 dot(c,0,0,3.54,grad(c,0,-3,0,3,['#ff735a','#f32242','#8e142d']),'#121024',.38);
 dot(c,0,0,1.43,grad(c,0,-1,0,1,gold));dot(c,0,0,.5,'#120e25');
 star(c,0,-2.24,.7,'#ffedc4');
 c.restore()
}
function neck(c,id,t=0,beat=-1,small=false){
 if(!has('neck',id))return false;
 begin(c);
 tile(c,'band'+id,[-38,-10,76,41],small,q=>{
  const r=id==='bat'?1.7:1;
  begin(q,.52,id==='bolo'?7:id==='bat'?8:15,0,r,1);
  light(q,0,0,12.5,'#642132',.36);q.restore();
  band(q,id)
 });
 const phase=t*3.1+(id==='whistle'?.68:0),swing=.104*Math.sin(phase)+.035*Math.sin(phase*1.75);
 const hit=beatHit(beat),y=chainY(id,0);
 c.translate(0,y-.43*hit);
 if(id==='bolo'){
  begin(c,0,0,swing);
  tile(c,'tips',[-10,-1,20,26],small,boloTips);c.restore()
 }
 c.rotate(id==='bat'?.27*swing:id==='bolo'?0:swing);
 if(id==='whistle'){
  tile(c,id,[-10,-3,25,20],small,whistle);
  if(!small)glint(c,-3.88,4.6,t,2,.73)
 }else if(id==='bat'){
  tile(c,id,[-23,-9,46,26],small,bat);
  if(!small)glint(c,-1.84,1.17,t,.84)
 }else if(id==='bolo'){
  tile(c,id,[-10,-10,20,20],small,agate);
  if(!small)glint(c,-4.81,-4.54,t,3.5,.78)
 }else{
  tile(c,id,[-10,-4,20,25],small,record);
  if(!small)glint(c,6.57,5.03,t,4.25)
 }
 c.restore();return true
}
// Handheld instruments and props
function orb(c,blue){
 const end=blue?'#06eef2':'#ff2886',deep=blue?'#1859dc':'#9f1272';
 light(c,0,0,11.1,end,.64);
 block(c,-1.99,-8.44,3.98,3.64,.96,grad(c,-2,0,2,0,graphite),ink,.34);
 line(c,-1.8,-7.25,1.81,-7.25,'#fffae1',.36);
 const skin=c.createRadialGradient(-2.31,-2.51,.23,-.6,-.62,8.21);
 skin.addColorStop(0,'#fff');skin.addColorStop(.23,blue?'#e8ffff':'#fff1ff');
 skin.addColorStop(.52,end);skin.addColorStop(.86,deep);skin.addColorStop(1,'#f9e7f7');
 dot(c,0,0,6.68,skin,blue?'#b6fffd':'#ffcce6',.67);
 path(c,[[-5.81,-2.68],[-5,1.84,2.45,4.2,6.02,1.86]],null,'#fff9e583',.47);
 path(c,[[-3.9,4.66],[.6,7.73,5.3,3.68]],null,'#ffa4ffbb',.82);
 oval(c,-2.69,-3.72,1.91,.8,'#fffcf8',null,0,-.42);
 dot(c,-4.68,-1.67,.56,'#fff')
}
function poi(c,side,t,beat,small,lift,transition,showcase=false){
 const hit=beatHit(beat),phase=side<0?0:.91;
 const rest=at=>-side*(1.06+(small?.32:.59)*Math.sin(at*3.58+phase+.2*Math.sin(1.95*at)));
 const turn=at=>side*(at*4.85+phase*2.2+.23*Math.sin(at*1.85));
 const delay=Number.isFinite(transition)?transition:t;
 const full=turn(t)+tau*Math.round((rest(delay)-turn(delay))/tau);
 const a=showcase?-side*(.36+.06*Math.sin(t*3+phase)):(1-lift)*rest(t)+lift*full;
 const front=small?1-lift:0,len=23-9*front+3*lift,white=side>0?'#b8ffff':'#ffd9fa';
 const color=side>0?'#27e5fa':'#ff299d';
 begin(c,0,0,a);
 if(!showcase&&(!small||lift>.035)){
  c.save();c.globalAlpha*=.27+.34*lift;
  for(let j=0;j<6;j++){
   const start=pi*.5+side*j*(.055+.064*lift);
   c.beginPath();c.arc(0,0,len,start,start+side*(.064+.07*lift),side<0);
   finish(c,null,j<2?white:color,(7-j)*(.62+.43*lift));c.globalAlpha*=.73
  }
  c.restore()
 }
 line(c,0,-.58,0,len-4.6,'#201227',1.72);
 line(c,-.08,.08,-.08,len-4.86,'#d4c8e9',.73);
 if(!small){c.save();c.setLineDash([.61,.84]);line(c,-.13,.05,-.13,len-5.11,'#773281',.68);c.restore()}
 block(c,-1.48,-1.9,2.96,5.03,.7,'#20182f',ink,.45);
 oval(c,0,-1.47,2.46,1.88,side>0?'#62eaff':'#ff6687',ink,.38);
 oval(c,-.6,-2.03,.81,.37,'white');
 const k=.91+.083*hit-.23*front;
 begin(c,0,len,0,k);
 tile(c,'orb'+side,[-12,-12,24,24],small,q=>orb(q,side>0));
 if(hit>.04&&!small)light(c,-1.34,-1.24,5.31,white,.72*hit);
 c.restore();c.restore()
}
function guitar(c){
 // The fretboard is the grip. The bridge and twin pickups sit on the
 // curved inner point of the pickguard, above the fork in the body.
 const shell=[[-2.21,2.3],[-4.35,4.17,-15.42,24.45],[-15.62,25.21,-14.69,25.07],[-.8,17.07],[.11,16.74,.83,17.07],[14.36,25.03],[15.88,25.48,15.32,24.27],[4.3,4.12,2.26,2.3]];
 begin(c,.42,.97);path(c,shell,'#6e142b',ink,.81);c.restore();
 path(c,shell,grad(c,-11,16,9,4,['#561127','#d81a42','#ff4342','#b30034','#480d23']),'#2e0b22',.74);
 path(c,[[-13.67,22.41],[-3.87,4.51],[-.1,3.51],[3.32,4.36],[14.01,22.92],[.24,15.16]],grad(c,-11,7,12,20,['#ff7253','#ff2048','#650b34','#ff183a']),'#ff9e7d',.27);
 path(c,[[-3.52,5.3],[2.68,4.96],[10.4,20.45],[.31,15.49],[-9.62,20.26]],grad(c,-2,6,4,20,['#ffeeda','#a4969c','#fff9e4']),'#481224',.47);
 path(c,[[3.69,9.26],[8.31,18.17],[3.68,15.46]],'#41182e');
 path(c,[[-3.3,7.18],[-8.06,17.52],[-2.62,12.4]],'#8c0b24');
 block(c,-1.76,-19.43,3.52,24.5,.21,grad(c,-1.8,0,1.71,0,['#140b19','#472e31','#291721']),'#eda76c',.38);
 for(let i=0;i<16;i++){
  const y=5.08-8.62*(Math.exp(i*.087)-1);
  line(c,-1.69,y,1.66,y,'#c1adb2',.19);
  if([3,6,9,12].includes(i))dot(c,0,y-.73,.39,'#e7dad4')
 }
 const peg=[[0,-28.9],[4.2,-20.35],[4.23,-17.15],[1.65,-18.46],[-1.53,-18.46],[-4.21,-17.02],[-4.09,-20.35]];
 path(c,peg,grad(c,-4,-24,5,-19,['#ea2040','#2d1323','#b90c29']),ink,.58);
 for(let k=0;k<3;k++){
  for(const f of [-1,1]){
   const x=f*(2.17+k*.94),y=-24.64+2.33*k;
   line(c,0,y,x+f*1.03,y,'#2a1226',.64);
   rivet(c,x+.32*f,y,.66)
  }
 }
 for(const y of [5.76,10.3]){
  block(c,-3.02,y-1.07,6.04,2.05,.18,grad(c,0,y-1.12,0,y+1.04,steel),ink,.43);
  for(let k=0;k<6;k++)dot(c,1.99-k*.789,y-.43,.17,'#362631')
 }
 block(c,-3.36,12.2,6.73,1.4,.17,grad(c,-3.3,0,3.36,0,gold),ink,.3);
 for(let k=0;k<6;k++)line(c,(k-2.5)*.37,-19.3,(k-2.5)*.55,13.16,k%2?'#d4cabe':'#ffefd6',.115);
 for(const a of [[5.55,12.96],[7.06,15.34],[8.43,17.78]])rivet(c,...a,.86,gold);
 line(c,-13.67,22.59,-10.59,16.84,'#ffd3c3',.42);
 line(c,3.04,17.81,12.13,22.87,'#ff816f',.29)
}
function ropeLine(c,x,y,r,s,angle,width){
 oval(c,x,y,r,s,null,'#4e2719',width+.85,angle);
 oval(c,x,y,r,s,null,grad(c,x-r,y-s,x+r,y+s,['#a25a21','#fff3ad','#de8b32','#ffc974','#86441b']),width,angle);
 begin(c,x,y,angle);
 const n=Math.ceil((r+s)*pi/1.77);
 for(let j=0;j<n;j++){
  const a=j*tau/n,ca=Math.cos(a),sa=Math.sin(a);
  const px=r*ca,py=s*sa,w=width*.41;
  const dx=w*(ca+.46*sa),dy=w*(sa-.46*ca);
  line(c,px-dx,py-dy,px+dx,py+dy,'#854513aa',.52);
  line(c,px-dx-.36*sa,py-dy+.36*ca,px+dx-.36*sa,py+dy+.36*ca,'#fff4bacc',.32)
 }
 c.restore()
}
function loop(c){
 ropeLine(c,2.65,-14.01,12.76,15.48,.52,2.35);
 for(let i=0;i<4;i++)line(c,-2.45+.31*i,-1.56-.68*i,1.33+.29*i,0-.71*i,i%2?'#b55c20':'#fed481',.93);
 oval(c,.02,-.8,1.58,1.1,'#cf7e36','#512712',.33,.36);
 oval(c,.13,-.98,.76,.48,'#3d1c17')
}
function coil(c){
 for(let i=0;i<3;i++)ropeLine(c,4.32+i*1.39,7.03-i*.61,5.65+i*.21,9.63,-.45,1.54);
 const tail=[[8.42,14.06],[10.34,19.81,15.93,15.9,14.13,20.37],[12.3,22.9,16.92,24.12]];
 path(c,tail,null,'#4e291f',2.19);path(c,tail,null,'#fbc36b',1.45);
 c.save();c.setLineDash([.63,1.19]);path(c,tail,null,'#7e3c1d',.79);c.restore();
 block(c,-1.63,-2.71,5.05,6.5,.51,grad(c,-1.75,0,3.52,0,['#643514','#d4894b','#82411d']),ink,.42);
 rivet(c,1.1,.45,1.3,gold)
}
function lasso(c,t,beat,small){
 // Flatten and rotate the ellipse about its honda. The coil stays in the grip.
 const phase=3.7*t,hit=beatHit(beat);
 const r=.67+.23*Math.sin(phase)+.064*hit;
 const z=small?.93:1;
 begin(c,0,0,r,z*(.95+.16*Math.sin(phase-.47)),z*(.82+.15*Math.cos(phase)));
 tile(c,'loop',[-17,-33,37,38],small,loop);
 c.restore();
 begin(c,0,0,.18*Math.sin(phase-.53));
 tile(c,'coil',[-5,-6,26,33],small,coil);c.restore()
}
function cabinet(c){
 // Carrying handle, stepped brushed-aluminum cabinet, tape well, tuning
 // glass and matching concentric woofers. Origin is the handle's midpoint.
 line(c,15.36,5.34,18.7,-7.91,'#1b1322',1.03);
 line(c,15.33,5.4,18.7,-7.91,'#f2ebdc',.56);
 rivet(c,18.7,-8.1,.76);
 const handle=[[-15.91,6.11],[-15.91,-2.55],[-15.91,-4.16,-14.27,-4.16],[12.8,-4.16],[14.21,-4.16,14.21,-2.98],[14.21,6.11]];
 path(c,handle,null,'#100d17',3.1);path(c,handle,null,'#798495',1.84);
 line(c,-14.16,-4.95,13.31,-4.95,'#eaf6ff',.48);
 block(c,-7.96,-5.86,14.78,3.47,.73,grad(c,0,-5.86,0,-2.39,graphite),ink,.38);
 const silver=grad(c,-9,4,4,28,['#e5e4dc','#8a8e9e','#edeae7','#8396a1','#cfced6']);
 block(c,-21.33,5.32,43.47,22.29,1.77,'#272331','#160d17',.65);
 block(c,-21.69,4.86,43.17,21.72,1.38,silver,ink,.69);
 block(c,-20.58,9.15,41.05,16.46,.49,'#252834','#fff1d5',.44);
 for(let j=0;j<6;j++)block(c,-5.95+2*j,3.19,1.68,1.78,.21,j===4?'#ff3649':'#a6adb8',ink,.3);
 for(const s of [-1,1]){
  block(c,s*16.81-1.53,3.58,3.07,1.38,.36,grad(c,15*s,4,18*s,4,steel),ink,.25);
  rivet(c,s*18.43,7.09,1.24);
  rivet(c,s*14.46,7.19,.96);
  begin(c,s*13.42,17.37);
  block(c,-6.57,-7.34,13.14,14.84,.47,'#11111d','#4e576a',.28);
  dot(c,0,0,6.59,grad(c,-2.42,-6.53,2,6.51,steel),'#040815',.43);
  dot(c,0,0,5.96,'#101226');
  dot(c,0,0,5.31,grad(c,0,-5.32,0,5.32,['#6b7080','#111118','#455166']),'#f6a42e',.46);
  for(const r of [3.42,3.92,4.44])dot(c,0,0,r,null,'#060c1e',.28);
  dot(c,0,0,2.43,grad(c,-1,-2,1,2,['#fc9136','#b41a2d','#500816']),'#0d0311',.45);
  oval(c,-.49,-1.2,1.01,.42,'#fff5c1',null,0,-.31);
  for(const x of [-5.75,5.75])for(const y of [-6.4,6.4])rivet(c,x,y,.27);
  c.restore()
 }
 block(c,-11.37,5.74,22.78,2.59,.43,'#1b1423','#f7ebcb',.32);
 for(let i=0;i<24;i++)line(c,-10.31+.88*i,6.13,-10.31+.88*i,i%3===0?7.64:7.01,'#ffe0aa',.26);
 line(c,4.31,5.84,4.31,8.25,'#ff264f',.67);
 block(c,-5.79,9.96,11.49,4.44,.4,'#101923','#717280',.33);
 block(c,-5.79,15.15,11.58,7.6,.46,'#aba5a3','#171324',.24);
 block(c,-5.09,15.89,10.18,5.92,.24,'#272537','#e9e5d4',.36);
 block(c,-4.63,16.03,9.26,1.38,.05,'#ff9c34');
 block(c,-3.9,17.89,7.8,2.51,.42,'#ece6d1');
 for(const x of [-2.49,2.49]){dot(c,x,19.2,1.07,'#171627');dot(c,x,19.2,.45,'#fff')}
 for(let j=0;j<5;j++)block(c,-5+j*2.02,23.58,1.79,.96,.12,j===0?'#ff4e41':'#ceced2','#110e1c',.18)
}
function box(c,t,beat,small){
 tile(c,'cabinet',[-24,-10,48,40],small,cabinet);
 const kick=beatHit(beat),rolling=beat>=0;
 if(small){
  line(c,-4.63,12,2.53+kick*1.84,12,'#fcd24a',1.72);
 }else{
  for(let j=0;j<2;j++){
   const bars=rolling?Math.min(9,3+Math.floor((j?4:6)*kick+1.78*(1+Math.sin(beat*2.22+j)))):3;
   for(let i=0;i<bars;i++)block(c,-4.88+i*1.1,10.73+j*1.6,.8,1.18,.03,i<5?'#80fbcb':i<7?'#ffe168':'#ff5344')
  }
 }
 if(kick>.01){
  for(const x of [-13.42,13.42]){
   light(c,x,17.37,5.33,'#ff6b40',kick*.42);
   dot(c,x,17.37,4.91+.56*kick,null,'#ffb74d',.29+.34*kick)
  }
 }
 if(!small)glint(c,18.22,6.25,t,1.72,.84)
}
function prop(c,id,side,t=0,beat=-1,small=false,carried=false,armAngle=0,transition=t){
 if(!has('prop',id))return false;
 if(side<0&&id!=='poi')return true;
 const lift=Math.max(0,Math.min(1,+carried||0)),kick=beatHit(beat);
 const sway=Math.sin(3.18*t+.94),scale=small?.84:1;
 begin(c,side*6.6,-1.95,-armAngle);
 if(id==='poi')poi(c,side,t,beat,small,lift,transition);
 else if(id==='guitar'){
  begin(c,1.53,-2.1,-.21+.048*sway-.074*kick,scale);
  tile(c,'guitar',[-18,-31,36,60],small,guitar);
  if(!small)glint(c,-2.34,12.48,t,.84);
  c.restore()
 }else if(id==='lasso'){
  begin(c,-.21,-.44,0,scale);lasso(c,t,beat,small);c.restore()
 }else{
  begin(c,15.6*scale,5.42*scale,.058*sway-.046*kick,scale);box(c,t,beat,small);c.restore()
 }
 c.restore();return true
}
function adjust(rig,look,t=0){
 if(!look||!rig?.arms)return false;
 const held=has('prop',look.prop);
 if(!held&&look.prop&&look.prop!=='none')return false;
 const jewel=has('neck',look.neck),cuff=has('wrists',look.wrists);
 if(!held&&!jewel&&!cuff)return false;
 rig.arms.forEach((arm,k)=>{
  const side=k?1:-1,active=held&&(k===1||look.prop==='poi');
  const reach=arm.x*side;
  if(active){
   const phase=3.58*t+(k?.91:0),swing=look.prop==='poi',radio=look.prop==='box';
   arm.x=side*((swing?31.5:look.prop==='guitar'?31.9:27.6)+.21*reach+(swing?1.72*Math.sin(phase+.36):0));
   arm.y=(arm.y+34)*.64-(swing?38.8:radio?40.3:35.6)-(swing?3.97*Math.sin(phase+.64):0);
   arm.a=arm.a*.54-side*.11
  }else{
   // The gap between cuffs keeps the lanyard, bolo tips and record visible.
   arm.x=side*((jewel?25.88:23.46)+.65*(reach-14.7));
   arm.y+=1.55
  }
 });
 return true
}
function thumbnail(c,slot,id,x,y,w,h,t=0){
 if(!has(slot,id)||!(w>0&&h>0))return false;
 // Bounds include the widest position of each swinging piece.
 const crop=slot==='neck'?[-37,-8,74,id==='bolo'?40:35]:
  slot==='wrists'?[-13.72,-2.6,29.4,17.7]:
  id==='poi'?[-25,-16,50,38]:id==='guitar'?[-11,-35,40,61]:
  id==='lasso'?[-3,-36,48,62]:[-2,-10,49,46];
 const scale=.945*Math.min(w/crop[2],h/crop[3]);
 begin(c,x+w*.5,y+h*.5,0,scale);
 c.translate(-crop[0]-crop[2]*.5,-crop[1]-crop[3]*.5);
 if(slot==='neck')neck(c,id,t);
 else if(slot==='wrists')wrist(c,id,-1,t);
 else if(id==='poi'){
  for(const s of [-1,1]){
   begin(c,s*5.21,-10.5);
   poi(c,s,t,-1,false,0,t,true);c.restore()
  }
 }else prop(c,id,1,t,-1,false);
 c.restore();return true
}
root.MochiMerch=Object.freeze({names,has,thumbnail,neck,wrist,prop,adjust});
})(globalThis);

/* Six original character accessories in F2's local 100-unit pose.
 * Pure drawing and display metadata. No accounts, commerce, network,
 * event handlers, autonomous clocks or references to a host's appearance.
 * The corresponding slot owns an item regardless of its animated parts.
 */
(function(root){
'use strict';
const items=Object.freeze([
  ['prop','alarm','Rise & Fly','Alarm Clock Hero','Twin bells, flight goggles and a little scarlet cape.'],
  ['head','den','Moonwave','Wulf’s Den Radio','Moonlit wolf headphones with violet ear lights.'],
  ['neck','frostfire','Frostfire','Dark Spark FM','Twin Nordic beasts guard a hammer of flame and ice.'],
  ['mask','heartline','Heartstrings','Melanie Heart','Ruby heart frames with a matching velvet choker. Another necklace replaces the choker.'],
  ['mask','limecat','Ghost Stitch','8 L1VES','A black cat mask sewn in spectral lime.'],
  ['prop','alto','Golden Hour','Kerwin Yoder · Aces Of Flight','A gold alto sax with pearl keys and a wing engraving.']
].map(([slot,id,name,inspiration,description])=>Object.freeze({slot,id,name,sku:slot+':'+id,inspiration,description})));
const bySku=Object.freeze(Object.fromEntries(items.map(item=>[item.sku,item])));
const has=(slot,id)=>typeof slot==='string'&&typeof id==='string'&&Object.hasOwn(bySku,slot+':'+id);
const pi=Math.PI,tau=2*pi,ink='#24132a';
const gold=['#73330d','#ed9c24','#fff9ca','#ffa634','#9c4513','#ffdf75','#743011'];
const brass=['#fffdcc','#ffc842','#b25009','#ffc033','#ffe897','#ad631b'];
const silver=['#302541','#a1c6ed','#fcf8ff','#8592b1','#35304a','#d5e9ff','#555578'];
const red=['#550924','#d3103e','#ff4e48','#b5052e','#510923','#ef2744','#740823'];
const charcoal=['#0c0d21','#554762','#171228','#08091a','#322742','#131227'];
const purple=['#31085e','#f3bbff','#b53bff','#5110b9','#dc72ff','#441071'];
const lime=['#dcffcc','#beff25','#49fa2c','#09bd55','#49ff64'];
const hit=b=>Number.isFinite(b)&&b>=0?(.5+.5*Math.cos(tau*b))**4:0;
const unit=v=>Math.min(1,Math.max(0,v||0));
function start(c,x=0,y=0,a=0,s=1,h=s){
  c.save();c.translate(x,y);if(a)c.rotate(a);
  if(s!==1||h!==1)c.scale(s,h);
  c.lineCap=c.lineJoin='round'
}
function paint(c,fill,stroke,w=.46){
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
}
function p(c,points,fill,edge,w){
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++){
    const a=points[i];
    if(a.length===2)c.lineTo(...a);else if(a.length===4)c.quadraticCurveTo(...a);else c.bezierCurveTo(...a)
  }
  if(fill)c.closePath();
  paint(c,fill,edge,w)
}
const stroke=(c,pts,color,w)=>p(c,pts,null,color,w);
const line=(c,x,y,X,Y,color,w)=>stroke(c,[[x,y],[X,Y]],color,w);
function oval(c,x,y,rx,ry,color,edge,w,a=0){
  c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);paint(c,color,edge,w)
}
const dot=(c,x,y,r,t,e,w)=>oval(c,x,y,r,r,t,e,w);
function rect(c,x,y,w,h,r,f,e,d){
  c.beginPath();c.roundRect(x,y,w,h,r);paint(c,f,e,d)
}
function g(c,x,y,u,v,palette){
  const gradient=c.createLinearGradient(x,y,u,v);
  palette.forEach((tone,i)=>gradient.addColorStop(i/(palette.length-1),tone));
  return gradient
}
const h=(c,x,u,a)=>g(c,x,0,u,0,a);
const v=(c,y,b,a)=>g(c,0,y,0,b,a);
function halo(c,x,y,rx,ry,color,opacity){
  start(c,x,y,0,rx,ry);
  const q=c.createRadialGradient(0,0,0,0,0,1);
  q.addColorStop(0,color);q.addColorStop(1,color+'00');
  c.globalAlpha*=unit(opacity);dot(c,0,0,1,q);c.restore()
}
function star(c,x,y,r,color,a=0){
  start(c,x,y,a,r,r);
  p(c,[[0,-1],[.045,-.16,.67,0],[.04,.08,0,1],[-.08,.08,-.67,0],[-.055,-.18,0,-1]],color);
  c.restore()
}
function shimmer(c,x,y,t,size,tone='#fff4aa',phase=.4){
  const strength=(.5+.5*Math.cos(t*2.16+phase))**9;
  if(strength<.045)return;
  halo(c,x,y,size*1.3,size*1.3,tone,strength*.75);
  star(c,x,y,size*(.38+.62*strength),'#ffffef',-.23+.34*Math.sin(t*2.16+phase))
}
// Cache only fixed-size original drawings. No key contains a time, user
// identifier, colors read from the host, camera size or frame number.
const cache=new Map();
function art(c,key,crop,small,draw){
  const k=key+(small?'.s':'.l'),[x,y,w,h]=crop;
  let layer=cache.get(k);
  if(!layer){
    const doc=c.canvas?.ownerDocument||root.document;
    const q=small?2:7;
    if(doc?.createElement)layer=doc.createElement('canvas');
    else if(typeof root.OffscreenCanvas==='function')layer=new root.OffscreenCanvas(1,1);
    if(!layer){c.save();draw(c,small);c.restore();return}
    layer.width=Math.ceil(w*q);layer.height=Math.ceil(h*q);
    const a=layer.getContext('2d',{willReadFrequently:true});
    a.setTransform(q,0,0,q,-q*x,-q*y);a.lineJoin=a.lineCap='round';
    draw(a,small);cache.set(k,layer)
  }
  c.drawImage(layer,x,y,w,h)
}

// A clock seen as a tiny stunt pilot. The cape floats outside the
// character, while the thumb rests in the brass handle underneath it.
function cape(c){
  p(c,[[10,-5],[20,-9,24,0,31,-7],[32.5,-4,30,1,28,4],[30,8,34,7,35,11],
       [29,10,24,16,18,13],[23,16,23,19,27,20],[17,21,14,16,6,12]],
      g(c,11,-5,27,17,['#830521','#ff3947','#be082d','#fc2540','#60091c']),'#550723',.8);
  p(c,[[12,-3],[20,-2,25,3,31,-6],[29,3,24,7,15,5]],'#ff816777');
  stroke(c,[[29,4],[27,9,21,10,14,6]],'#6b042c',1.4);
  stroke(c,[[35,11],[27,9,25,17,14,11]],'#fdbb5a',.59);
  stroke(c,[[13,12],[17,17,21,19,25,19.8]],'#ff9a4c',.68)
}
function bell(c){
  line(c,0,0,0,-3.4,ink,2.6);line(c,0,0,0,-3.4,'#ffb12a',1.4);
  oval(c,0,-9.2,1.4,1.15,brassColor(c,-1.4,1.4),ink,.48);
  p(c,[[-6.4,-3.4],[-6.35,-11.5,6.3,-11.5,6.4,-3.4]],h(c,-6.5,6.4,red),'#440b1e',.65);
  stroke(c,[[-4.5,-5.7],[-3.4,-7.8,-.2,-8]],'#ffc6a2',.82);
  rect(c,-6.9,-4,13.8,1.9,.9,v(c,-4,-2,brass),'#742018',.42);
  oval(c,0,-2.42,6.4,.57,'#430a22')
}
const brassColor=(c,l,r)=>h(c,l,r,brass);
function clock(c,small){
  for(const side of [-1,1]){
    start(c,0,0,0,side,1);
    line(c,6.8,9.8,9.5,16.1,'#46192b',3.95);
    line(c,6.8,10.2,9.5,15.6,'#ffc047',2.28);
    oval(c,9.3,16.03,3.2,1.59,v(c,14,18,charcoal),ink,.54,-.1);
    c.restore()
  }
  stroke(c,[[-16,-4.4],[-24,-4.4,-24,5,-16,5]],'#30122b',4);
  stroke(c,[[-16,-4.4],[-24,-4.4,-24,5,-16,5]],v(c,-5,6,gold),2.58);
  stroke(c,[[-10,-11],[-10,-20,-5,-21,0,-21],[6,-21,10,-19,10,-11]],ink,2.55);
  stroke(c,[[-10,-11],[-10,-20,-5,-21,0,-21],[6,-21,10,-19,10,-11]],h(c,-10,10,gold),1.34);
  line(c,0,-12,0,-18,'#78410c',1.85);
  rect(c,-2.25,-18.6,4.5,2.8,1.15,v(c,-18.8,-15.8,gold),ink,.57);
  dot(c,1,.5,15.1,g(c,-10,-14,9,16,red),'#47081c',1);
  dot(c,-.55,-.39,14.64,g(c,-6,-13,7,14,['#ff8a64','#e32328','#af031f','#810828']),'#5c081b',.5);
  dot(c,-.73,-.35,12.75,v(c,-13,12,gold),'#6d141e',.49);
  start(c,-.73,-.35);
  dot(c,0,0,11.62,v(c,-12,12,['#efb562','#fff5d6','#ffeaae','#ffc561']),'#44142c',.6);
  for(let j=0;j<(small?12:60);j++){
    const thick=small||j%5===0;
    line(c,0,-10.8,0,thick?-9:-10.15,thick?'#44152a':'#a94f37',thick?.89:.24);
    c.rotate(tau/(small?12:60))
  }
  line(c,0,.91,0,-8.36,ink,1.1);line(c,0,.91,5.5,-4.52,ink,1.34);
  line(c,0,.4,-5.7,6.53,'#df1128',.74);
  p(c,[[-3,4.55],[-1.84,9.9,2.9,9.5,3.29,4.6],[.43,6,-1.15,4.96,-3,4.55]],ink,'#6e2915',.46);
  oval(c,.3,7.1,1.84,.8,'#ff675e');
  for(const side of [-1,1]){
    start(c,side*5,.28,.13*side,side,1);
    const lens=[[-4.13,-1.8],[-.93,-3.1,4.39,-3.27,5,-2.1],[6.27,.85,4.41,4.35,.35,3.55],[-2.48,3.1,-3.36,1.8,-4.13,-1.8]];
    p(c,lens,v(c,-3,4,['#132439','#0b304b','#246e8f','#060e28']),'#402224',1.3);
    stroke(c,lens,'#f6ad39',.64);
    stroke(c,[[-2.88,-1.43],[.35,-2.4,3.52,-2.17]],'#b9ffff',.55);
    p(c,[[-.5,-2.1],[1.87,-2.22],[3.66,2.04],[2.16,2.86]],'#48eff589');
    c.restore()
  }
  dot(c,0,-.7,1.22,v(c,-2,1,brass),'#7e3329',.52);
  c.restore()
}
function alarm(c,t,b,small){
  const pulse=hit(b),swing=Math.sin(2.97*t);
  start(c,11,0,-.034*swing-.057*pulse);
  c.translate(-11,0);art(c,'cape',[4,-10,33,33],small,cape);c.restore();
  art(c,'alarm',[-24,-23,42,42],small,clock);
  for(const side of [-1,1]){
    start(c,side*8.52,-10.5,.51*side+(.055+.12*pulse)*Math.sin(t*6.43)*side);
    art(c,'bell',[-8,-11,16,13],small,bell);c.restore()
  }
  if(!small)shimmer(c,-9.9,-10.16,t,3.05)
}

// Two reverse-facing wolf emblems cast in violet resin. The moon is
// physically inset into each cup and the arch sits clear of the tuft.
function moon(c,small){
  dot(c,0,0,10.7,v(c,-11,11,['#160533','#400f8f','#8928f4','#33074d']),'#c882ff',.68);
  dot(c,-1,-1,8.55,g(c,0,-8,-3,9,['#fffcf8','#edd1ff','#b381ff']));
  // Howling profile cut against the moon, with a pointed ear and a
  // separate lower jaw. The negative space reads even on the small tile.
  p(c,[[-8.1,4.6],[-5.9,1.6],[-5.5,-4.5],[-3,-2.4],[-.85,-3.7],[3,-8.3],[4.75,-7.53],
       [3.29,-4.62],[.1,-1.87],[3.98,-3.74],[3.77,-2.8],[1.45,-.36],
       [2.71,1.11],[1.05,.84],[4.2,4.08],[2.42,3.72],[4.56,7.9],
       [1.2,9,-6.25,8,-8.1,4.6]],'#1c0939','#411163',.31);
  p(c,[[-2.42,-1.75],[-.22,-2.54],[-1.13,-1.2]],'#e1f9ff');
  p(c,[[-4.4,4.29],[-1.47,.35],[-2.03,2.56],[.67,5.25],[-3.32,3.91],
       [-6.43,5.9]],'#9e5bff');
  if(!small){
    star(c,6.25,1.1,1.8,'#fff');star(c,6.58,-2.44,.78,'#eeccff');
    star(c,-5.6,-5.95,.98,'#fff')
  }
}
function cup(c,small){
  rect(c,-15.8,-13.7,15.3,27.1,6.56,h(c,-16,1,charcoal),'#0b0515',.88);
  for(let j=0;j<3;j++)stroke(c,[[-13.7+1.6*j,-8.7],[-14.55+1.6*j,-4.1,-14.5+1.6*j,5.2,-13.18+1.6*j,9.24]],'#69537e',.6);
  rect(c,-10.04,-14.5,19,28.4,7.1,h(c,-10,9,purple),'#100922',.95);
  oval(c,.66,0,12,14.48,g(c,-7,-13,7,13,charcoal),'#170625',1);
  start(c,1,0,0,.84,1);
  dot(c,0,0,13.1,g(c,-6,-13,6,13,purple),'#0d061c',.49);
  dot(c,0,0,12.07,'#1b082c','#ffd4ff',.73);
  moon(c,small);
  stroke(c,[[-7.4,-7.5],[-4.9,-10.16,-1.27,-10.03,1.5,-10.1]],'#fff9ff89',.73);
  c.restore()
}
function arch(c,small){
  const band=[[-41,2],[-42,-23,-25.2,-39,0,-39],[25.2,-39,42,-23,41,2]];
  stroke(c,band,'#0d0418',9.6);
  stroke(c,band,v(c,-43,3,charcoal),7.78);
  stroke(c,[[-41,-2],[-41,-24,-24,-40,0,-40],[24,-40,41,-24,41,-2]],v(c,-40,-9,purple),3.7);
  stroke(c,[[-40,-4],[-37,-26,-24,-37,0,-37],[24,-37,37,-26,40,-4]],'#cb77ff',1.12);
  for(const s of [-1,1]){
    start(c,0,0,0,s,1);
    // Satin headband, small lilac inlays and exposed metal slider.
    rect(c,36.53,-16.8,11.12,14.8,3.04,h(c,36,48,charcoal),'#160b23',1);
    rect(c,38.14,-15.56,5.92,9.83,1.8,h(c,38,44,silver),'#090717',.52);
    rect(c,37,-13,9.8,3,1.24,v(c,-13,-10,purple),ink,.53);
    p(c,[[18.3,-35.61],[30.44,-45.19,37.2,-45.75,38.27,-44.4],
       [40,-38,41.15,-30.49,36.1,-17.84],[30.51,-29.4,24.71,-31.91,18.3,-35.61]],
       g(c,28,-45,39,-22,charcoal),'#0b0518',1.35);
    p(c,[[24.28,-35.97],[30.82,-40.05,35.97,-41.93],[37.3,-35.85,35.07,-25.85]],
      g(c,34,-41,32,-26,['#f093ff','#ae46ff','#50085d']),'#de85ff',1.1);
    stroke(c,[[29.7,-34.67],[34,-37.87],[33.84,-31.21]],'#feeeff',1.02);
    stroke(c,[[24.33,-30.42],[32.16,-26.28,36.2,-15.62]],'#b14fff',1.5);
    if(!small)for(let i=0;i<3;i++)line(c,24.67+2.67*i,-32.55+2*i,26.4+2.7*i,-34.3+2*i,'#eac2ff',.58);
    c.restore()
  }
  rect(c,-15,-41.7,30,7.2,3.6,v(c,-42,-34,charcoal),'#140822',.89);
  rect(c,-12.99,-40.64,25.98,4.9,2.35,v(c,-41,-35,purple),'#10011a',.38);
  for(let i=-5;i<=5;i++){
    const bar=1.56+.52*Math.cos(i*2.09);
    line(c,i*1.93,-38.16-bar,i*1.93,-38.16+bar,i%2?'#f0cbff':'#fff',.79)
  }
}
function headphones(c,t,b,small,view=0){
  const beat=hit(b),sideline=view===7;
  const dx=sideline?-5:0;
  start(c,dx,0,0,sideline?.84:1,1);
  if(sideline){c.beginPath();c.rect(-56,-49,112,31);c.clip()}
  art(c,'arch',[-51,-48,102,55],small,arch);
  c.restore();
  for(const s of [-1,1]){
    if(sideline&&s===1)continue;
    const side=sideline?-17.7:s*(view===6&&s>0?40:42.5),squeeze=view===6&&s>0?.69:1;
    start(c,side,0,-s*.16,s*squeeze,1);
    art(c,'cup',[-18,-17,35,34],small,cup);
    if(!small){
      halo(c,1,-2.1,10.2,11,'#d694ff',.088+.22*beat);
      shimmer(c,6.75,1,t,2.03,'#f7caff',s*.8)
    }
    // One travelling light on the cup. Its radius responds only to a
    // supplied music beat, never to a guessed beat or wall clock.
    const phase=t*1.34+s*.83;
    const px=1+9.8*Math.sin(phase),py=11.66*Math.cos(phase);
    dot(c,px,py,.58+.49*beat,'#fffaff');
    c.restore()
  }
}

// The short torc and its two dragon terminals sit above a freely
// swinging hammer. Mirrored silhouettes, independently colored inlays.
function wyrm(c,cold,small){
  const palette=cold?['#2955a9','#adffff','#ebfbff','#349ed3','#233a7d','#7dfaff']:
    ['#902623','#ffd953','#fff9bf','#ff7919','#6b1624','#ffb031'];
  const body=g(c,26,-5,22,12,palette),lineTone=cold?'#98feff':'#fff088',rim=cold?'#112145':'#52122a';
  const torc=[[28,-3],[24,2,22,5,13,6]];
  stroke(c,torc,ink,6.92);stroke(c,torc,body,5.47);
  if(!small)for(let j=0;j<6;j++){
    const x=15+j*2.09,y=5.5-j*.41-.176*j*j;
    start(c,x,y,-.14-.112*j);
    stroke(c,[[-1.63,-2.18],[.32,1.46,1.96,2.23]],rim,.91);
    stroke(c,[[-1.06,-2.15],[.43,.19,2.5,2.03]],lineTone,.4);
    c.restore()
  }
  // Two swept horns and an open bite around the hammer's handle.
  const outline=[[3.33,6.46],[6.39,3.85],[8.39,3.32],[9.61,1.05],
     [10.89,2.16],[16.52,-3.76],[15.1,.72],[19.62,-.23],[17.71,2],
     [20.08,2.8],[16.07,6.6],[15.89,8.99],[11.07,12.41],[11.41,10],
     [7.34,11.15],[4.5,9.12],[4.96,8.42],[9.26,8.91],[7.52,7.28],[4.5,8.12]];
  p(c,outline,body,rim,.78);
  p(c,[[6.53,5.51],[13.05,3.13],[9.3,7.45]],ink);
  p(c,[[8,5.74],[10.45,4.32],[9.36,6.19]],lineTone);
  dot(c,4.82,6.9,.59,rim);
  p(c,[[11.03,8.85],[15.64,4.03],[14.17,7.42]],rim);
  stroke(c,[[5.62,5.33],[7.7,4.3],[8.85,4.01],[9.45,2.62]],lineTone,.61)
}
function torc(c,small){
  halo(c,0,7.9,36,10.93,'#3b091e',.56);
  stroke(c,[[-26,-3],[-21,12,21,12,26,-3]],ink,3.74);
  stroke(c,[[-26,-3],[-21,12,21,12,26,-3]],v(c,-2,9,silver),2.53);
  for(const s of [-1,1]){
    start(c,0,0,0,s,1);wyrm(c,s>0,small);c.restore()
  }
  dot(c,0,7.38,4.03,v(c,3,12,silver),ink,.68);
  dot(c,0,7.38,2.64,v(c,4.65,10.19,charcoal),ink,.43);
  line(c,0,5.37,0,11.42,v(c,5,11,silver),2.04)
}
function hammer(c,small){
  rect(c,-1.76,-.8,3.52,7.51,1,h(c,-2,2,silver),ink,.58);
  for(const y of [.41,2.03,3.65])line(c,-1.62,y+1,1.62,y,ink,.55);
  const shape=[[0,3.21],[4.73,5.07],[9.47,4.13],[12.87,7.1],[11.43,14.6],[5.2,13.8],[0,16.49],
    [-5.2,13.8],[-11.43,14.6],[-12.87,7.1],[-9.47,4.13],[-4.73,5.07]];
  p(c,shape,g(c,-5,3,5,17,silver),'#241130',.72);
  for(const s of [-1,1]){
    const cold=s>0,rim=cold?'#112f70':'#660e13',glow=cold?'#8cffff':'#ffdf53';
    start(c,0,0,0,s,1);
    p(c,[[0,4.12],[4.61,6.12],[9.59,5.38],[8.32,12.58],[4.61,12.8],[0,15.41]],
      g(c,6,6,2,14,cold?['#31f9ff','#0c9bff','#0931ac','#9df7ff']:['#fff177','#ff5e03','#d61815','#ffb21c']),rim,.45);
    p(c,[[9.59,5.38],[11.92,7.61],[10.67,13.63],[8.32,12.58]],v(c,6,14,silver),ink,.53);
    stroke(c,[[7.65,6.92],[4.53,9.04],[6.27,11.4],[3.04,10.87],[5.25,7.36],[7.31,9.24],[6.27,11.4]],glow,.71);
    c.restore()
  }
  p(c,[[1.88,1.4],[-3.12,9.65],[-.52,9.82],[-2.08,15.66],[3.3,7.35],[.7,7.14]],'#fffde0','#291237',.5);
  if(!small)stroke(c,[[-9.47,4.26],[-4.21,5.26],[0,3.51],[4.56,5.28],[9.61,4.26]],'#fff',.48)
}
function frostfire(c,t,b,small){
  art(c,'torc',[-36,-6.8,72,24],small,torc);
  const kick=hit(b);
  start(c,0,9.68,.114*Math.sin(t*2.63)+.064*kick);
  art(c,'hammer',[-14,-2,28,20],small,hammer);
  if(!small){
    for(const s of [-1,1]){
      halo(c,s*6,9.43,5.47,5.47,s===1?'#60edff':'#ff6327',.1+.58*kick);
      shimmer(c,s*10,6,t,2.52,s===1?'#7cecff':'#ffc659',s*1.68)
    }
  }
  c.restore()
}

// Ruby cabochons use a stepped crown of facets, with the brightest
// edge low on the right and a pale window on the upper left.
function garnet(c,small){
  const heart=[[0,7.52],[-1.73,5.78,-7.8,2.12,-7.76,-2.93],[-7.7,-7.21,-2.6,-8.15,0,-4.74],[2.27,-8.49,7.8,-7.25,7.76,-2.93],[7.67,2.07,2.26,5.47,0,7.52]];
  p(c,heart,v(c,-7,7,red),'#380e21',2.29);
  stroke(c,heart,g(c,-5,-7,4,7,gold),1.47);
  p(c,[[-6.68,-3.12],[-4.44,-5.69],[0,-3.63],[-3.55,-1.36]],'#ffaba5');
  p(c,[[-6.68,-3.12],[-3.55,-1.36],[-2.59,1.8],[-4.32,1.93]],'#ff395d');
  p(c,[[6.58,-3.06],[4.59,-5.52],[0,-3.63],[3.3,-1.47]],'#fd2a66');
  p(c,[[6.58,-3.06],[3.3,-1.47],[2.7,1.8],[4.32,1.93]],'#77002a');
  p(c,[[-4.32,1.91],[-2.59,1.8],[0,6.23]],'#9c012a');
  p(c,[[4.32,1.91],[2.7,1.8],[0,6.23]],'#ff9a75');
  p(c,[[-2.59,1.8],[2.7,1.8],[0,6.23]],'#ff2751');
  p(c,[[0,-3.63],[-3.55,-1.36],[-2.59,1.8],[2.7,1.8],[3.3,-1.47]],v(c,-3.5,2,['#ff1533','#9f002d','#fe3040']));
  if(!small)oval(c,-4.26,-4.32,1.42,.82,'#fff3e4',null,0,-.35)
}
function velvet(c,small){
  halo(c,0,6,33,9,'#4c0727',.57);
  const sash=[[-28,-4.3],[-15,1,17,1,28,-4.3],[27.6,3.36],[14,10.18,-14,10.18,-27.6,3.36]];
  p(c,sash,v(c,-4,8.58,['#440420','#a2052b','#e21138','#5f001d','#de1b47']),'#360e1c',.86);
  for(const s of [-1,1]){
    start(c,0,0,0,s,1);
    p(c,[[2,4.17],[13,2.9],[19,7.09],[14.6,8.43],[15.08,11.7],[6,9.04]],
      g(c,4,5,15,11,red),'#460520',.59);
    p(c,[[0,3.8],[11,-2.8,15.7,-1.46,15.32,4.17],[15.1,9.68,6.89,7.41,1.4,6.59]],
      g(c,7,.2,10,8,red),'#470a21',.74);
    stroke(c,[[4.26,3.73],[10.33,.95,13.13,1.77]],'#ff9883',.57);
    stroke(c,[[15.08,-.19],[20.46,-.53,26.61,-3.07]],'#ffca7f',.61);
    for(let j=0;j<3;j++){
      const x=17.62+3.47*j,y=2.55-.63*j;
      dot(c,x,y,1.07,v(c,y-1.1,y+1.17,brass),'#701635',.3)
    }
    c.restore()
  }
  dot(c,0,4.49,3.87,v(c,.3,8,gold),ink,.6);
  dot(c,0,4.49,2.23,v(c,2.34,6.9,charcoal));
  rect(c,-1.26,4.19,2.52,5.42,1,h(c,-1.27,1.27,gold),ink,.44)
}
function heartNeck(c,t,b,small){
  art(c,'velvet',[-34,-7,68,23],small,velvet);
  start(c,0,7.12,.133*Math.sin(2.75*t),1.16+.037*hit(b));
  c.translate(0,5.5);
  art(c,'cabochon',[-9.6,-9.1,19.2,18.7],small,garnet);
  if(!small)shimmer(c,-4.56,-4.9,t,2.23,'#ffb5a0',-.76);
  c.restore()
}
function heartGlass(c,small){
  const rim=[[-.18,-7.91],[3.2,-12.35,12.67,-12.8,12.87,-4.65],
      [13.22,2.15,5.07,7.85,.96,10.44],[-3.88,7.86,-11.37,3.6,-11.2,-3.59],
      [-11.16,-10.7,-4.45,-11.92,-.18,-7.91]];
  const lens=g(c,-.46,-9,1.28,10.63,['#fb16495c','#ffabca29','#ff918000','#fb134134']);
  p(c,rim,lens,'#470c26',2.73);
  stroke(c,rim,g(c,-1,-12,1,11.6,['#870429','#ff6070','#ce0026','#76052f','#fd554e']),2.11);
  stroke(c,[[-9.86,1.4],[-7.63,6.19,-1.42,8.64,.95,10.44],[5.68,7.48,8.85,4.73,11.24,.84]],'#ffdc90',.63);
  stroke(c,[[.27,-7.95],[4.03,-11.99,10.63,-11.13,12.18,-6.92]],'#ffddbb',.67);
  stroke(c,[[-10.45,-6.32],[-8.89,-10.85,-3.29,-10.11,-1.16,-8.32]],'#ffd2b7',.48);
  p(c,[[2.21,-7.47],[7.3,-11.58,11.16,-6.68,10.86,-4.16],[8.83,-6.15,6.6,-7.33,2.21,-7.47]],'#fff3e79a');
  if(!small){
    stroke(c,[[8.6,2.1],[7.04,4.57,3.9,6.38]],'#ffece298',.54);
    dot(c,8.72,1.33,.51,'#ffeac9')
  }
  rect(c,11.22,-5.47,3.92,4.44,1.17,h(c,11.2,15.14,gold),ink,.52);
  star(c,13.21,-3.23,1.58,'#fffbe3')
}
function catGlass(c,small){
  // Broad outer silhouette, open eye, sharp ear with translucent
  // membrane, lime blanket stitches through black leather.
  const outline=[[-10.64,-4.5],[-6.15,-13.26,1.92,-11.68],
    [5.46,-13.8,11.41,-19.19,15.64,-20.87],[17.55,-11.26,16.33,-8.59,15.35,-5.08],
    [18.1,-6.43,21.15,-12.15,20.8,-14.43],[24.53,-9.42,21.76,-4.87,19.6,-2.75],
    [22.11,-2.98,24.36,-6.16],[22.96,.37,17.4,1.21],[20.81,4.04,22.77,3.29],
    [19.43,6.64,14.17,4.42],[9.22,8.59,3.41,9.11],[-1.75,11.99,-7.51,6.49],[-11.48,3.24,-11.73,-.33]];
  const hole=[[-8.68,.12],[-7.81,-6.04,-3.39,-7.28,1.48,-6.95],
    [5.79,-6.46,8.03,-5.66,12.03,-6.3],[9.65,-1.61,8.7,4.37,4.49,5.97],
    [-2.78,8.51,-7.85,5.14,-8.68,.12]];
  c.beginPath();
  for(const ring of [outline,hole]){
    c.moveTo(...ring[0]);
    for(let i=1;i<ring.length;i++)ring[i].length===6?c.bezierCurveTo(...ring[i]):c.quadraticCurveTo(...ring[i]);
    c.closePath()
  }
  c.fillStyle=v(c,-18,12,['#162320','#2b3441','#131222','#111322','#354034']);
  c.fill('evenodd');c.strokeStyle='#060e19';c.lineWidth=1.52;c.stroke();
  c.strokeStyle=g(c,10,-21,4,10,lime);c.lineWidth=1.01;c.stroke();
  p(c,[[5.4,-11.28],[12.57,-17.42,14.11,-17.65],[15.47,-10.13,11.55,-8.31]],
    v(c,-18,-8,['#e2ffbe','#b4ff37','#2fd72d','#0e5937']),'#101323',.64);
  stroke(c,[[9.42,-11.7],[13.03,-15.11],[12.86,-10.52]],'#0b4f36',.95);
  p(c,[[13.11,-4.92],[17.48,-6.84,20.43,-10.79],[20.26,-4.29,13.18,-1.16]],
    g(c,16,-11,15,-1,lime));
  stroke(c,[[9.15,4.4],[12.8,-1.18,18.28,-1.24]],'#9aff54',1.06);
  stroke(c,[[10.33,5.21],[13.89,1.26,17.91,2.09]],'#ceff63',.64);
  for(let j=0;j<4;j++){
    const x=-6.48+j*2.45,y=-8.8+.1*(j-2)**2;
    line(c,x-.54,y-.97,x+.53,y+.86,'#8bed3e',.85)
  }
  for(let j=0;j<2;j++){
    const x=4.94+j*2.78,y=7.21-j*.69;
    line(c,x-1,y-1,x+1,y+1,'#1c1724',1.58);
    line(c,x+.77,y-1,x-.77,y+1,'#1c1724',1.58);
    line(c,x-1,y-1,x+1,y+1,'#d4ff4b',.75);
    line(c,x+.77,y-1,x-.77,y+1,'#99fc3e',.75)
  }
  if(!small){
    star(c,13.12,-10.6,1.5,'#efffce');
    line(c,13,1.7,17.8,1.02,'#57887c',.37)
  }
}
const views={
  0:[1.435,-70.345,[[-12.675,.635,-1,1,1,0],[12.675,-.635,1,1,1,0]]],
  5:[1.08,-68.27,[[-14.7,.81,-1,1.07,.97,0],[14.7,-.81,1,1.06,.97,0]]],
  6:[10.84,-71.285,[[-10.27,1.655,-1,.95,1,.08],[10.27,-1.655,1,.647,.93,-.28]]],
  7:[17.64,-70.06,[[0,0,-1,.55,1,-.45]]],
  8:[0,-70.5,[]]
};
function frames(c,id,t,b,small,eyes,side){
  const cat=id==='limecat',tint=cat?'#c6ff4c':'#ff8180';
  for(const [x,y,s,sx,sy,angle] of eyes){
    start(c,x,y,angle,s*sx,sy);
    if(!cat){
      stroke(c,[[13,-3.57],[18,-3.37,24,4]],'#49142d',2.47);
      stroke(c,[[13,-3.57],[18,-3.37,24,4]],'#de1644',1.34)
    }
    art(c,id,cat?[-14,-23,41,36]:[-14,-13,31,26],small,cat?catGlass:heartGlass);
    if(!small)shimmer(c,cat?12.88:8.64,cat?-12.34:-10.71,t,cat?2.69:2.21,tint,s*1.6);
    if(cat&&b>=0){
      if(!small)halo(c,10,-12,5,7,'#bcee26',.36*hit(b));
      dot(c,13.61,-3.6,.63+hit(b)*.31,'#eeffef')
    }
    c.restore()
  }
  if(!side&&eyes.length===2){
    const [lx,ly,,lw]=eyes[0],[rx,ry,,rw]=eyes[1];
    const a=lx+lw*10.94,u=rx-rw*10.94,mid=(a+u)/2;
    const bridge=[[a,ly-1.38],[mid,-4.01,u,ry-1.46]];
    stroke(c,bridge,cat?'#101220':'#601329',cat?3.35:2.7);
    stroke(c,bridge,cat?'#acff40':'#ffcd81',cat?.79:1.49);
    if(cat){
      p(c,[[mid-2.6,-2.8],[mid,-6.45],[mid+2.6,-2.8],[mid,.18]],'#b9fe40','#10241e',.53);
      line(c,mid,-4.52,mid,-1.33,'#25272b',.79)
    }
  }
}

// The instrument has a real gooseneck, pearl touches, flared bell,
// guard cage and engraved wing. The moving glint follows the bell lip.
function sax(c,small){
  const neck=[[-10,-21],[-4.78,-26,2,-28.2,3.82,-15.36]];
  stroke(c,neck,'#411c0d',5.12);
  stroke(c,neck,g(c,-6,-25,-3,-18,gold),4.1);
  stroke(c,[[-8.47,-23],[-1.8,-27.54,1.82,-24,2.81,-21.51]],'#fffbd4',.7);
  p(c,[[-15,-19.34],[-10.45,-24.05],[-6.94,-24.61],[-5.57,-21.39],[-10,-19.49],[-14.49,-17.87]],
      v(c,-24.25,-17.9,charcoal),'#1d0c0c',.64);
  stroke(c,[[-14.39,-18.2],[-6.8,-21.37]],'#bc854e',.44);
  for(const x of [-9.89,-8.68]){
    line(c,x,-23.75,x+1.58,-20.3,'#aa4712',1.14);
    line(c,x,-23.75,x+1.58,-20.3,'#ffdd6a',.6)
  }
  line(c,-5.16,-21.3,.74,-21.3,'#a4540c',.54);
  // The bow widens gradually before returning to the bell.
  p(c,[[1.13,-16.67],[6.67,-16.67],[9.19,16.21],[9.58,24.04,17.66,23.02,16.48,15.41],
       [13.77,4.44],[25.87,3.41],[28.53,14.48],[32.48,33.97,-.44,37.58,.52,16.08]],
    h(c,.88,29.08,['#884015','#ffe883','#ffac23','#7b2a06','#ef9620','#b6530d','#ffe87a','#fff9dc','#fca610','#672009']),'#512907',.96);
  stroke(c,[[4.09,18.47],[3.81,30.14,20.43,33.56,25.37,24.22]],'#ffecad',1.32);
  stroke(c,[[4.43,18.61],[5.17,26.98,15.14,30.13,20.28,25.23]],'#a44608',.44);
  rect(c,-.04,-17.24,7.7,2.21,.8,h(c,0,8,gold),'#8e4111',.51);
  line(c,2.33,-13.19,2.26,15.42,'#fff8b4',.7);
  line(c,7.44,-12.34,10.13,16.74,'#632404',1.55);
  line(c,7.41,-12.58,10.11,16.74,'#ffce47',.78);
  for(let j=0;j<7;j++){
    const y=j*4.02-10.92,x=3.91+Math.sin(j*1.57)*.65;
    line(c,-.36,y,x+4.88,y-.49,'#782f03',1.51);
    line(c,-.14,y,x+4.8,y-.68,'#ffe370',.67);
    dot(c,x+.52,y+.53,2.12,'#732800');
    dot(c,x,y,1.86,v(c,y-2,y+2,brass),'#824219',.39);
    dot(c,x,y-.04,1.19,v(c,y-1.2,y+1.1,['#fffef6','#f4d6ba','#f4f3ff']),'#c3843a',.25);
    if(!small){
      dot(c,x+3.86,y-.18,.65,'#ffcf54','#8f3704',.41);
      line(c,x+3.62,y+.01,x+4.03,y-.37,'#8c3709',.24)
    }
  }
  // Offset upper and lower key cups at the grip.
  for(const y of [2.62,10.54,17.8]){
    dot(c,.27,y,2.34,h(c,-2,2.26,gold),'#712904',.59);
    dot(c,.27,y,1.41,v(c,y-1.4,y+1.41,brass),'#52200c',.36)
  }
  start(c,19.23,-1.54,-.32);
  p(c,[[-10.74,0],[ -7.33,3.67,-6.63,12.72,-6.34,19.15],[5.19,18.98],
    [5.64,11.16,7.58,4.64,12.18,0]],
    h(c,-10.66,11.91,['#8b3b08','#fff5ae','#ffea80','#e57b0b','#9d3b08','#ffcc3f','#ffef98','#8b3504']),
    '#5d2108',.68);
  line(c,-6.09,18.51,5.13,18.51,'#6a2807',1.67);
  line(c,-6.15,18.2,5.04,18.2,'#ffdf5a',.68);
  stroke(c,[[-6.3,4.14],[-4.17,11.29,-4.62,16.29]],'#fffcca',.85);
  // A stylised engraved wing across the bell.
  if(!small){
    for(let j=0;j<4;j++){
      const y=9.84+1.19*j;
      stroke(c,[[-2.45+j*.39,y+.9],[1.6-j*.4,y+.3,4.98-j*.42,y-3.29+.39*j]],'#913c08',.71);
      stroke(c,[[-2.46+j*.39,y+.59],[1.6-j*.4,y,4.99-j*.42,y-3.61+.39*j]],'#ffe889',.35)
    }
    star(c,-1.43,9.09,1.83,'#ffffd4')
  }
  oval(c,.51,.5,12.94,5.91,v(c,-5,6,gold),'#56220a',.95);
  oval(c,.44,.5,11.41,4.79,v(c,-4.28,5.9,['#4b1709','#381508','#a83c05','#ffac08']),'#ffc340',.51);
  oval(c,.51,1.26,6.14,2.57,'#411300');
  stroke(c,[[-9.56,3.56],[-2.41,7.5,8.31,4.21]],'#ffface',1.03);
  stroke(c,[[-9.15,-1.99],[-3.68,-4.85,3.62,-4.18]],'#fff2b8',.75);
  c.restore();
  const guard=[[2.08,14.11],[2.46,23.64,5.47,28.27,16.47,27.71]];
  stroke(c,guard,'#763008',2.4);stroke(c,guard,v(c,9,29,gold),1.52);
  dot(c,9.02,23.8,3.77,h(c,5.31,12.74,gold),'#6b3106',.44);
  dot(c,9.02,23.8,2.45,v(c,21,26,brass),'#8c3309',.52);
  line(c,-3.36,-.86,2.59,-.86,ink,2.2);
  line(c,-3.18,-1,2.7,-1,'#ffce70',1.35)
}
function alto(c,t,b,small){
  art(c,'sax',[-17,-29,52,64],small,sax);
  if(!small){
    shimmer(c,27.51,-.9,t,3.26,'#ffcf3c');
    shimmer(c,1.09,-16.4,t,2.02,'#fff170',2.96);
    if(b>=0)halo(c,21,-1.15,10.5,6.4,'#fff8b8',.34*hit(b))
  }
}

// F2 pose numbers are shared across the stage and wardrobe. An alternate
// character can provide offsets via rig.creatorFit without altering a look.
// face = [pivotX,pivotY,[[dx,dy,side,width,height,angle],...]].
// head / neck = [pivotX,pivotY,widthScale,heightScale].
function clearPress(c,push,press){
  const k=Math.min(1.13,Math.max(0,push||0));
  if(k<=.012)return;
  press=Math.min(.42,Math.max(0,press||0));
  for(const [x,y,s] of views[0][2]){
    c.beginPath();c.rect(-75,-66,150,130);
    c.ellipse(x+s*(13+13*k)*78.4/600,y-(6+11*k)*96.4/838,
      82*78.4/600*(1+.19*k),74*96.4/838*(1+.37*k)*(1+.56*press)/(1-press),0,0,tau);
    c.clip('evenodd')
  }
}
const bundled=l=>l?.mask==='heartline'&&(!l.neck||l.neck==='none');
const hatRise=id=>id==='den'?.145:0;
function body(c,b,dir,rig,look,point,seconds=0,calm=false,size=0,beat=-1,s=null){
  if(!look)return false;
  const jewel=look.neck==='frostfire'||bundled(look),mask=has('mask',look.mask),head=look.head==='den';
  if(!jewel&&!mask&&!head)return false;
  const fit=rig.creatorFit||{},small=size>0&&size<85,back=b===8,side=b===7,angled=b===6;
  const reflect=(side||angled)&&dir<0?-1:1,spin=rig.lean||0;
  const t=calm?0:seconds+(rig.i||0)*.497,music=calm?-1:beat;
  if(jewel&&!back){
    const [dx,dy,sx=1,sy=1]=fit.neck||[side?7.4:angled?4:0,-43,side?.79:angled?.9:1,side?.95:1];
    start(c,...point(dx*reflect,dy),spin,sx*reflect,sy);
    if(look.neck==='frostfire')frostfire(c,t,music,small);
    else heartNeck(c,t,music,small);
    c.restore()
  }
  if(head){
    const [dx,dy,sx=1,sy=1]=fit.head||[angled?1.16:0,-63.62,angled?.93:1,1];
    start(c,...point(dx*reflect,dy),spin,sx*reflect,sy);
    headphones(c,t,music,small,b);c.restore()
  }
  if(mask&&!back){
    const [dx,dy,eyes]=fit.face||views[b]||views[0];
    start(c,...point(dx*reflect,dy),spin,reflect,1);
    // Keep the eye pop gag visible, even if the viewer owns a mask.
    if(!fit.face&&b===0)clearPress(c,s?.eyes,s?.squash);
    frames(c,look.mask,t,music,small,eyes,side);c.restore()
  }
  return true
}
// Only a special prop or collar takes over placement. The existing skips
// for two-handed poi and wristwear still work when mixed with these items.
function adjust(rig,look,t=0){
  if(!look||!rig?.arms)return false;
  const prop=has('prop',look.prop),jewel=bundled(look)||look.neck==='frostfire';
  if(!prop&&!jewel||!prop&&look.prop&&look.prop!=='none')return false;
  for(let j=0;j<rig.arms.length;j++){
    const a=rig.arms[j],side=j?1:-1,reach=side*a.x-14.7;
    if(j&&prop){
      // The sprite's forearm remains tucked into the fur, even on a high wave.
      a.x=30.6+.32*reach;
      a.y=(a.y+34)*.66-(look.prop==='alarm'?36.2:36.62);
      a.a=a.a*.45-.12
    }else if(jewel||look.wrists&&look.wrists!=='none'||look.neck&&look.neck!=='none'){
      a.x=side*(24.7+.64*reach);a.y+=1.69
    }
  }
  return true
}
// Same signature as MochiLook.paw. Use the forward layer only. A hand
// moving at an angle does not artificially turn the clock upside-down.
function paw(c,j,u,v,a,z,look,t=0,beat=-1,small=false,back=false,carried=false,transition=t,layer='all',calm=false){
  if(j!==1||back||layer==='beads'||!has('prop',look?.prop))return false;
  const b=calm?-1:beat,sec=calm?0:t,kick=hit(b),sway=calm?0:Math.sin(3.48*sec+.65);
  const watch=look.prop==='alarm',lift=unit(+carried);
  const amount=(small?.8:1)*z*(watch?.92:.98);
  start(c,u,v,0,amount);
  if(watch){
    start(c,22,-2.6,-.098+.035*sway-.047*kick+.1*a);
    alarm(c,sec,b,small)
  }else{
    start(c,8.06,-1.44,.121+.067*sway-.076*kick-.093*lift+.15*a);
    alto(c,sec,b,small)
  }
  c.restore();c.restore();return true
}
function thumbnail(c,slot,id,x,y,w,height,t=0){
  if(!has(slot,id)||!(w>0&&height>0))return false;
  const crop={
    alarm:[-24,-24,61,46],den:[-58,-48,116,66],frostfire:[-32,-6.8,64,35.6],
    heartline:[-40,-13,80,50],limecat:[-39,-24,78,36],alto:[-17,-29,52,64]
  }[id];
  const k=.933*Math.min(w/crop[2],height/crop[3]);
  start(c,x+w/2,y+height/2,0,k);
  c.translate(-crop[0]-crop[2]/2,-crop[1]-crop[3]/2);
  const small=Math.min(w,height)<65;
  if(id==='alarm')alarm(c,t,-1,small);
  else if(id==='den')headphones(c,t,-1,small);
  else if(id==='frostfire')frostfire(c,t,-1,small);
  else if(id==='alto')alto(c,t,-1,small);
  else{
    frames(c,id,t,-1,small,views[0][2],false);
    if(id==='heartline'){start(c,0,15.88,0,.9);heartNeck(c,t,-1,small);c.restore()}
  }
  c.restore();return true
}
root.MochiCreatorDrop=Object.freeze({items,bySku,has,hatRise,thumbnail,body,paw,adjust});
})(globalThis);

/* Rocker 04. Original cutouts stay on their own sheet. Share the same
 * timing, beats, inventory, hand gestures and pocket seam as the F2 crowd. */
(function(root){
'use strict';
const tau=2*Math.PI,clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const sheets=[
  [0,[63,6,404,549]], [5,[552,6,404,549]], [8,[1069,6,404,549]],
  [1,[78,580,387,434]], [3,[637,678,258,259]], [4,[1120,620,280,356]]
];
const eyes=[[213,264,25,24,0],[329,264,25,24,0]];
function cut(im,size,[b,rect]){
  const [x,y,w,h]=rect;
  const layer=document.createElement('canvas'),shade=document.createElement('canvas');
  layer.height=shade.height=Math.max(32,Math.ceil(Math.min(1,size/500)*h));
  layer.width=shade.width=Math.round(layer.height*w/h);
  const a=layer.getContext('2d',{willReadFrequently:true});a.imageSmoothingEnabled=true;a.imageSmoothingQuality='high';
  a.drawImage(im,x,y,w,h,0,0,layer.width,layer.height);
  const ink=shade.getContext('2d',{willReadFrequently:true});ink.drawImage(layer,0,0);ink.globalCompositeOperation='source-in';
  ink.fillStyle='#24131f';ink.fillRect(0,0,shade.width,shade.height);
  const keep=b===0||b===5?[
    [x+208,267,165,64,0],[x+208,327,71,70,0],[x+208,287,93,35,0]
  ]:null;
  return {layer,shade,rect,b,keep,eyes:b===0?eyes:null,base:new Map(),mix:new Map(),limit:size<260?58:8};
}
async function prepare(path,size){
  try{
    const im=new Image();im.decoding='async';im.src=path+'Mochi-Rocker.png';await im.decode();
    if((im.naturalWidth||im.width)!==1536||(im.naturalHeight||im.height)!==1024)return null;
    return sheets.map(desc=>cut(im,size,desc));
  }catch{return null}
}
function surprised(c,layer,s){
  const k=clamp(s.eyes,0,1.13),press=clamp(s.squash||0,0,.42);
  if(!(k>.012))return;
  const px=layer.width/404,py=layer.height/549;
  c.save();c.globalAlpha*=clamp(k/.19);
  for(const [x,y,rx,ry] of eyes){
    const side=x<256?-1:1;
    c.save();c.translate(1.23+side*(11.65+2.28*k),-63.9-1.6*k);
    c.scale(1+.24*k,(1+.32*k)*(1+.44*press)/(1-press));
    const pearl=c.createRadialGradient(-3,-4,1.2,0,0,9);
    pearl.addColorStop(0,'#fff');pearl.addColorStop(.64,'#fff4de');pearl.addColorStop(1,'#cb8f75');
    c.beginPath();c.ellipse(0,0,9,8.55,0,0,tau);c.fillStyle=pearl;c.fill();
    c.lineWidth=1.34;c.strokeStyle='#241524';c.stroke();
    c.translate(-side*1.36,.16);c.beginPath();c.arc(0,0,6.05,0,tau);c.clip();
    c.drawImage(layer,(x-rx-63)*px,(y-ry-6)*py,2*rx*px,2*ry*py,-6.1,-6.1,12.2,12.2);c.restore();
  }
  c.restore();
}
function pose(c,art,s,rig,highlight,opacity,calm,view,lip,rim){
  const {x,y,h,i}=s,look=s.look,t=s.clock||0,beat=s.beat??-1,wear=root.MochiLook;
  const back=view===8,small=h<85,side=s.facing||(x>194?-1:1),dir=back?-side:side;
  const still=calm||beat<0,clock=still?0:t,phase=clock*3.1+(i||0)*.791;
  const flash=still||s.eyes>0?false:((t+(i||0)*.617)%4.51>4.376);
  const face=back?2:(view===5||flash&&!s.mug)&&!(s.eyes>.012)?1:0;
  const jaw=!back&&s.mug==='chomp'&&root.MochiFaces?.jaws?.()?(s.jaw<0?-1:1):0;
  const shade=clamp((1-(s.lit??1))*.84+(calm?.21:0)-(highlight?.1:0)-(rig.energy||0)*.22,0,.45);
  const sn=Math.sin(rig.lean),cs=Math.cos(rig.lean);
  const point=(u,v)=>[rig.torsoSide+u*cs-(v+48)*sn,-48-rig.rise+u*sn+(v+48)*cs];
  // Each mark uses the new brow, eyes and lower collar rather than applying
  // one large vertical offset to every object on the character.
  const gear=(u,v)=>point(u,v+(v<=-90?1.4:v<=-76?3.3:v<=-55?6.55:8.1));
  const deep=!back&&(s.carried||s.cord>0)&&(Object.hasOwn(wear?.pairs||{},look.prop)||look.prop==='poi');
  c.save();c.translate(x,y);c.scale(h/100,h/100);c.globalAlpha=opacity;
  function part(n,u,v,w,h,angle=0,fx=.5,fy=.5,reflect=false,shadow=0){
    const item=art[n],raw=root.MochiSkin.rocker(item,look);
    c.save();c.translate(u,v);c.rotate(angle);if(reflect)c.scale(-1,1);
    c.drawImage(raw,-w*fx,-h*fy,w,h);
    const mug=n===0&&s.mug&&root.MochiFaces?.rocker(s.mug,item,look);
    if(mug)c.drawImage(mug,-w*fx,-h*fy,w,h);
    const k=clamp(shade+shadow,0,.66);
    if(k>.006){c.save();c.globalAlpha*=k;c.drawImage(item.shade,-w*fx,-h*fy,w,h);c.restore()}
    if(n===0&&jaw)root.MochiFaces.bite(c,'rocker',-w*fx,-h*fy,w,h,s.fold||0);
    c.restore();return raw;
  }
  function tail(){
    const side=dir*(back?-1:1),[u,v]=point(side*(back?4:17),-21);
    const wave=(rig.ears?.[0]||0)-(rig.ears?.[1]||0);
    const sway=.115*Math.sin(phase-.54)+.15*Math.sin(clock*1.75)+.23*clamp(wave-.25,-.28,.89);
    const a=rig.lean*.55+side*(.02+sway+(back?.26:0));
    part(3,u,v,back?48:45,back?54:50,a,.196,.814,side<0,back?.005:.081);
  }
  function paw(j,cord){
    const arm=rig.arms[j],f=j?1:-1;
    const [u,v]=point(back?f*(29+(Math.abs(arm.x)-14)*.73):arm.x,arm.y+(back?0:2.15));
    const z=arm.z*(back?.88:1),lift=s.cord??!!s.carried;
    if(!cord){
      if(!back&&!small){
        c.save();c.translate(u+.53,v+2.73);c.scale(14*z,10*z);
        const dark=c.createRadialGradient(0,0,0,0,0,1);
        dark.addColorStop(0,'#3914237a');dark.addColorStop(1,'#39142300');
        c.fillStyle=dark;c.fillRect(-1,-1,2,2);c.restore();
      }
      part(4,u,v,22.1*z,22.2*z,arm.a,.5,.5,!!j,back?.16:0);
    }
    wear?.paw(c,j,u,v,arm.a,z,look,t,beat,small,back,lift,s.cordAt??t,cord?'cord':deep?'beads':'all',calm);
  }
  const pocket=!back&&s.pocket&&lip&&rim?s.pocket:0,edge=5-47*pocket;
  if(pocket){
    c.save();c.beginPath();lip(c,edge);c.lineTo(96,edge-2);c.lineTo(96,-175);
    c.lineTo(-96,-175);c.lineTo(-96,edge-2);c.closePath();c.clip();
  }
  if(back){paw(0,false);paw(1,false)}else tail();
  if(deep){paw(0,true);paw(1,true)}
  for(let j=0;j<2;j++){
    const f=rig.feet[j],[hx,hy]=point(j?14:-14,-20);
    const length=Math.hypot(f.x-hx,f.y-hy);
    if(length>7)part(4,(hx+f.x)/2,(hy+f.y)/2,12.4,length+6,-Math.atan2(f.x-hx,f.y-hy),.5,.5,!!j,.24);
    if(back)part(5,f.x,f.y-1.95,15.6,20,f.a+(j?.23:-.23),.5,.62,!!j,.052);
  }
  const [u,v]=point(0,-60.5),layer=part(face,u,v,80.9,110.4,rig.lean,.5,.5,jaw<0);
  if(!back&&!jaw&&s.eyes>.012){c.save();c.translate(...point(0,0));c.rotate(rig.lean);surprised(c,layer,s);c.restore()}
  if(!back){
    for(let j=0;j<2;j++){
      const f=rig.feet[j];part(5,f.x,f.y-1.95,15.4,19.7,f.a+(j?.32:-.32),.5,.61,!!j,.02);
    }
  }
  const on=jaw?(a,q)=>gear(a-(q<-50&&q>-86?7*jaw:0),q):gear,wb=back?8:jaw?6:0,wd=jaw?-jaw:side;
  root.MochiMask?.wear(c,wb,wd,rig,look,on,s);
  wear?.body(c,wb,wd,rig,look,on,t,calm,h,beat,s);
  if(pocket){c.restore();rim(c,edge,pocket)}
  if(back)tail();else{paw(0,false);paw(1,false)}
  c.restore();
}
root.MochiRocker=Object.freeze({prepare,pose});
})(globalThis);
