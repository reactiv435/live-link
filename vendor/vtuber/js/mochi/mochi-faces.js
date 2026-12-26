/* Painted expressions for both species: evil, mad, bored, silly, wow, cool,
 * and the bite, which turns the face to the host's neck. The sheet holds only the pixels that change on the original front
 * plate, so coats, eye colors, hats and masks keep working. If the sheet is
 * missing the guests simply keep their original faces. */
(function(root){
'use strict';
const NAMES=Object.freeze(['evil','mad','bored','silly','wow','cool']),SCALE=2/3;
// Where the cell sits on each front plate, in the plate's own pixels.
const RABBIT={plate:[600,838],y:80,h:500,row:0},ROCKER={plate:[404,549],y:130,h:300,row:500};
// The bite, in the plate's own pixels: the turned face, the shape of the skin
// between the jaws, what the bite does to that skin, then eyes, gums and teeth.
const JAWS={
  rabbit:{y:80,h:500,pad:150,wide:560,at:[[0,0,400,333],[402,0,373,333],[777,0,373,333],[1152,0,373,333]],clear:.29,fit:{rect:[35,32,600,838],keep:[[182,344,64,46,0]]}},
  rocker:{y:100,h:340,pad:110,wide:400,at:[[0,336,269,227],[271,336,267,227],[540,336,267,227],[809,336,267,227]],keep:[[213,267,190,64,0],[157,320,71,62,0]]}
};
let sheet=null,jaws=null;
function turned(kind,plate,width,height){
  const layer=document.createElement('canvas');layer.width=width;layer.height=height;const c=layer.getContext('2d',{willReadFrequently:true}),J=JAWS[kind],k=height/plate[1];
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(jaws,...J.at[0],0,J.y*k,width,J.h*k);return layer;
}
function cell(kind,i,width,height){
  const layer=document.createElement('canvas');layer.width=width;layer.height=height;
  const c=layer.getContext('2d',{willReadFrequently:true}),[w,h]=kind.plate,k=height/h;
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(sheet,i*600*SCALE,kind.row*SCALE,w*SCALE,kind.h*SCALE,0,kind.y*k,width,kind.h*k);
  return layer;
}
async function prepare(path){
  if(sheet)return true;
  bitePicture(path).catch(()=>{});
  const im=new Image();im.decoding='async';im.src=path+'Mochi-Faces.png';await im.decode();
  if(im.naturalWidth!==2400||im.naturalHeight!==533)return false;
  sheet=im;return true;
}
async function bitePicture(path){
  const im=new Image();im.decoding='async';im.src=path+'Mochi-Chomp.png';await im.decode();
  if(im.naturalWidth===1530&&im.naturalHeight===566)jaws=im;
}
// Over the finished plate, in the plate's own place. `fold` lets the host's
// real skin show between the teeth; it stays off while the guest is flying.
function bite(c,kind,x,y,w,h,fold=0){
  if(!jaws)return false;const J=JAWS[kind],[pw,ph]=(kind==='rocker'?ROCKER:RABBIT).plate,box=[x-J.pad/pw*w,y+J.y/ph*h,J.wide/pw*w,J.h/ph*h],a=c.globalAlpha;
  if(fold>.01){
    c.globalAlpha=a*fold;c.globalCompositeOperation='destination-out';c.drawImage(jaws,...J.at[1],...box);
    c.globalCompositeOperation='source-over';c.drawImage(jaws,...J.at[2],...box);c.globalAlpha=a;
  }
  c.drawImage(jaws,...J.at[3],...box);return true;
}
const rabbits=new Map(),rockers=new Map();
// Returns a canvas exactly the size of the plate it covers, or null.
function rabbit(name,layer,tint){
  const jaw=name==='chomp'&&!!jaws;if(name==='chomp'&&!jaw)name='evil';
  const i=NAMES.indexOf(name);if(!sheet||i<0&&!jaw||!layer)return null;
  let item=rabbits.get(name);
  if(!item||item.layer.height!==layer.height){
    item=jaw?{layer:turned('rabbit',RABBIT.plate,layer.width,layer.height),clear:JAWS.rabbit.clear,fit:JAWS.rabbit.fit}:{layer:cell(RABBIT,i,layer.width,layer.height)};rabbits.set(name,item);
  }
  return tint(item);
}
function rocker(name,front,look){
  const jaw=name==='chomp'&&!!jaws;if(name==='chomp'&&!jaw)name='evil';
  const i=NAMES.indexOf(name);if(!sheet||i<0&&!jaw||!front?.layer)return null;
  let item=rockers.get(name);
  if(!item||item.layer.height!==front.layer.height){
    // The muzzle and mask belong to the plate's own natural colors.
    item={...front,layer:jaw?turned('rocker',ROCKER.plate,front.layer.width,front.layer.height):cell(ROCKER,i,front.layer.width,front.layer.height),eyes:null,base:new Map(),mix:new Map(),...(jaw?{keep:JAWS.rocker.keep}:{})};rockers.set(name,item);
  }
  return root.MochiSkin.rocker(item,look);
}
root.MochiFaces=Object.freeze({NAMES,prepare,rabbit,rocker,bite,jaws:()=>!!jaws});
})(globalThis);
