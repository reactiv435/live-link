// How hard the magic may work on this computer. It is told when a picture of
// a spell was painted and steps down after about a second of slow ones: first
// lighter smoke, then a lighter glow. Good pictures bring both back later.
// Numbers only: no canvas, camera, storage, network or settings.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellPace=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const {min,max,floor}=Math,ok=Number.isFinite;
  // 0 is everything. 1 has lighter smoke. 2 has a lighter glow as well.
  const LIGHTEST=2,LATE=1.4,PATIENCE=1,REST=20;
  function create(){
    let beat=1/60,last=NaN,debt=0,good=0,now=0,rest=REST,back=false;
    // How often this page gets a picture while nobody casts. A page that is run
    // at 24 or 30 pictures a second on purpose is not a slow one.
    function page(gaps){
      const g=(gaps||[]).filter(x=>x>.002&&x<.1).sort((a,b)=>a-b);
      if(g.length>7)beat=max(1/60,min(1/24,g[floor(g.length*.1)]));
      return beat;
    }
    function frame(t){
      const gap=t-last;
      // Two layers of one picture, or a clock that stands still.
      if(!ok(t)||gap>=0&&gap<.002)return now;
      last=t;
      // A pause between spells says nothing about this computer.
      if(!(gap>0&&gap<=.25))return now;
      if(gap>beat*LATE){debt+=min(gap,.1);good=0;}
      else{debt=max(0,debt-gap);good+=gap;}
      // A computer that was slow again after coming back has to wait longer.
      if(debt>=PATIENCE&&now<LIGHTEST){now++;debt=good=0;if(back){back=false;rest=min(640,rest*2);}}
      else if(good>=rest&&now>0){now--;good=0;back=true;}
      return now;
    }
    return Object.freeze({page,frame,level:()=>now,beat:()=>beat});
  }
  return Object.freeze({create,LIGHTEST});
});
