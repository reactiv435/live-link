'use strict';
// THE BOOST FILM (Dec 26): while the thank-you card for a boost lands, a black chrome rocket with a ruby nose climbs the side
// of the picture, always the side away from the face. It is one short clip with a see-through background, made for this show
// (assets/v9/boost/boost.webm), muted, drawn under the card. It is fetched when a boost is waiting and let go when it is over,
// so a show without boosts carries nothing. A computer that is short of time, "less motion" and a clip that will not play all
// leave the card alone, exactly as before. false = no film.
(function(root){
const ON=true,SRC='/assets/v9/boost/boost.webm',LONG=2.8,LET_GO=20000;
let film=null,ready=false,bad=false,turn=null,side=0,idle=0,last=0;
function drop(){
 clearTimeout(idle);idle=0;
 if(film){const v=film;film=null;try{v.pause();v.removeAttribute('src');v.load()}catch{}}
 ready=false;turn=null
}
function prepare(){
 if(!ON||bad||film||!root.document?.createElement)return;
 const v=film=root.document.createElement('video');
 v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';
 v.addEventListener('loadeddata',()=>{if(film===v)ready=true},{once:true});
 v.addEventListener('error',()=>{if(film===v){bad=true;drop()}},{once:true});
 v.src=SRC;
}
// key names one boost; age is the card's own clock, so the film waits and goes on together with its card.
function draw(g,key,age,face){
 if(!ON||!ready||!film||!(age>=0)||age>LONG)return false;
 const v=film,now=root.performance.now();
 if(turn!==key){
   if(age>.5)return false;                       // it came too late for this card: never start halfway
   turn=key;side=Number.isFinite(face)&&face>400?-1:1;
   try{v.currentTime=0;v.play()?.catch?.(()=>{})}catch{return false}
   clearTimeout(idle);idle=setTimeout(drop,LET_GO)
 }else if(now-last>250){                          // the card was held back for a moment: so was its film
   try{v.currentTime=Math.min(age,LONG);v.play()?.catch?.(()=>{})}catch{return false}
 }
 last=now;
 if(v.readyState<2||v.ended)return false;
 g.save();
 try{
   g.globalAlpha=1;g.imageSmoothingEnabled=true;
   if(side<0){g.translate(720,0);g.scale(-1,1)}
   g.drawImage(v,0,0,720,1280)
 }finally{g.restore()}
 return true
}
function rest(){if(film&&!film.paused)try{film.pause()}catch{}}
root.RVBoostFilm=Object.freeze({prepare,draw,rest,drop,LONG,state:()=>({on:ON,ready,bad,held:!!film,side})});
})(typeof window==='undefined'?globalThis:window);
