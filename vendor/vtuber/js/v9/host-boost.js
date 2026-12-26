'use strict';
// THE HOST'S OWN BOOST VIDEO ON THE PICTURE (Dec 26). The video each host uploaded on the website plays when somebody sends
// money, whole, one after another, as it always did there. LIVE Link keeps a ready copy on this computer (host-boost-video.js).
// It is loaded when a boost is waiting and let go when the boosts are over. A tall video fills the whole TikTok picture; a wide or
// square one takes the full width, under or over the face. Sound comes from LIVE Link's speaker. No own video = known() 'none': the rocket flies.
(function(root){
const ON=true,INFO='/api/vt/boost-video',FILE='/api/vt/boost-video-file',LET_GO=20000,ASK=30000,GAP=350;
let info=null,film=null,url='',ready=false,busy=false,asked=-1e9,turn=null,done=null,spot=null,last=0,idle=0,watch=0,heard=false;
const now=()=>root.performance.now();
function sound(on,from=0){if(on===heard&&!on)return;heard=on;root.RVPictureSound?.boost?.(on,from)}
function rest(){clearTimeout(watch);watch=0;if(film&&!film.paused)try{film.pause()}catch{}sound(false)}
function drop(){
 clearTimeout(idle);idle=0;rest();
 if(film){const v=film;film=null;try{v.removeAttribute('src');v.load()}catch{}}
 if(url){try{root.URL.revokeObjectURL(url)}catch{}url=''}
 ready=false;turn=null;spot=null
}
function none(){drop();info=null;asked=now();busy=false}
async function prepare(){
 if(!ON||film||busy||asked>-1e9&&!info&&now()-asked<ASK)return;
 busy=true;
 try{
   const r=await root.fetch(INFO,{cache:'no-store'}),i=r.ok?await r.json():null;
   if(!i||!(i.secs>0)||!(i.w>0)||!(i.h>0))return none();
   const f=await root.fetch(FILE,{cache:'no-store'});if(!f.ok)return none();
   url=root.URL.createObjectURL(await f.blob());info=i;
   const v=film=root.document.createElement('video');
   v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';
   v.addEventListener('loadeddata',()=>{if(film===v)ready=true},{once:true});
   v.addEventListener('error',()=>{if(film===v)none()},{once:true});
   v.src=url;asked=now();busy=false
 }catch{none()}
}
const known=()=>!ON||!busy&&!film&&asked>-1e9&&!info?'none':ready?'ready':'wait';
// Where it stands for its whole length: never moved by a moving head.
function place(head){
 // Shot for the phone: the whole 9:16 picture. What does not fit is cut evenly at the edges, never stretched.
 if(info.w/info.h<=.7){const k=Math.max(720/info.w,1280/info.h),w=info.w*k,h=info.h*k;return {x:(720-w)/2,y:(1280-h)/2,w,h,full:true}}
 const k=Math.min(720/info.w,896/info.h),w=info.w*k,h=info.h*k,x=(720-w)/2;
 let y=(1280-h)/2;
 if(head?.eye&&head.faceH>0&&h<620){
   const top=head.eye-.46*head.faceH-8,bottom=head.eye+.68*head.faceH+12;
   if(bottom+h<=1240)y=bottom;else if(top-h>=60)y=top-h;
 }
 return {x,y,w,h}
}
const over=key=>done===key;
const playing=key=>turn===key&&!!film&&done!==key;
function finish(key){if(turn!==key)return;done=key;rest();clearTimeout(idle);idle=setTimeout(drop,LET_GO)}
/** one frame of the video that belongs to this boost. true = it was drawn */
function draw(g,key,head){
 if(!ON||!ready||!film||done===key)return false;
 const v=film,t=now();
 if(turn!==key){
   clearTimeout(idle);idle=0;turn=key;spot=place(head);last=0;
   try{v.currentTime=0}catch{}
 }
 if(v.ended||v.currentTime>=info.secs-.03){finish(key);return false}
 if(!heard||t-last>GAP||v.paused){try{v.play()?.catch?.(()=>{})}catch{none();return false}sound(true,v.currentTime)}
 last=t;clearTimeout(watch);watch=setTimeout(rest,GAP);      // the card was held back: so are its picture and its sound
 if(v.readyState<2)return false;
 const a=Math.min(1,v.currentTime/.18,(info.secs-v.currentTime)/.25),{x,y,w,h,full}=spot;
 g.save();
 try{
   g.globalAlpha=Math.max(0,a);g.imageSmoothingEnabled=true;
   if(!full&&typeof g.roundRect==='function'){g.beginPath();g.roundRect(x,y,w,h,18);g.clip()}
   g.drawImage(v,x,y,w,h)
 }finally{g.restore()}
 return true
}
root.RVHostBoost=Object.freeze({prepare,known,draw,playing,over,finish,drop,state:()=>({known:known(),turn:!!turn,spot,heard,secs:info?.secs||0})});
})(typeof window==='undefined'?globalThis:window);
