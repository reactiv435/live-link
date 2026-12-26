// CAMERA OPEN: one camera of this PC, found by its NAME and kept open. Used by the Picture (camera-source.js) and by the
// desk (js/host28/camera-desk.js), so both ask for the same picture. Unplugged, frozen or busy: it is tried again by itself.
// It never picks another camera on its own, never asks for sound, and does nothing until want() names a camera.
(function(root,factory){
  const make=factory();
  if(typeof module==='object'&&module.exports)module.exports=make;
  else root.RVCameraOpen=make;
})(typeof self!=='undefined'?self:globalThis,()=>function create(root,on){
  'use strict';
  let name='',track=null,run=0,opening=false,next=0,tries=0,problem='',listening=false;
  const known=new Map();                                  // device id -> the name he sees
  const now=()=>root.performance.now(),media=()=>root.navigator?.mediaDevices;
  // Ask for the best it has, uncropped. First at a smooth rate, then at whatever it can do.
  const ask=(id,easy)=>({audio:false,video:{deviceId:{exact:id},width:{ideal:1920},height:{ideal:1080},resizeMode:{ideal:'none'},
    frameRate:easy?{ideal:60}:{ideal:60,min:24}}});
  async function list(){
    const all=(await media().enumerateDevices()).filter(d=>d.kind==='videoinput'),named=all.filter(d=>d.label),used=new Set();
    return {named:named.map(d=>({key:keyOf(d,named,used),label:d.label,deviceId:d.deviceId})),hidden:all.length>0&&!named.length};
  }
  // Two cameras with one name: the second is called "Cam Link 4K (2)", in the order of this PC. A name stays with its camera
  // while this page is open, so pulling one out never puts the other one on the stream. Put back in another USB port it gets
  // a new id: then it takes the name that is free.
  function keyOf(d,here,used){
    const old=known.get(d.deviceId);if(!used.has(old)&&(old===d.label||old?.startsWith(d.label+' (')))return used.add(old)&&old;
    for(let n=1;;n++){
      const key=n===1?d.label:d.label+' ('+n+')',owner=[...known].find(([,k])=>k===key)?.[0];
      if(used.has(key)||owner!==undefined&&here.some(q=>q.deviceId===owner))continue;
      known.delete(owner);known.set(d.deviceId,key);used.add(key);return key;
    }
  }
  function drop(){run++;opening=false;if(track){const t=track;track=null;try{t.stop();}catch{}on.close?.();}}
  function later(why,ms){problem=why;tries++;next=now()+(ms??Math.min(2500,400+tries*300));}
  async function open(){
    const me=++run;opening=true;
    try{
      const {named,hidden}=await list();if(me!==run)return;
      const found=named.find(d=>d.key===name);
      if(!found)return later(hidden?'permission':'missing');
      let s;
      try{s=await media().getUserMedia(ask(found.deviceId));}
      catch(e){if(e?.name!=='OverconstrainedError'||me!==run)throw e;s=await media().getUserMedia(ask(found.deviceId,true));}
      if(me!==run){s.getTracks().forEach(t=>t.stop());return;}
      track=s.getVideoTracks()[0];
      track.addEventListener('ended',()=>{if(me===run){drop();later('missing',250);}});
      await on.open?.(s,track);
    }catch(e){
      if(me!==run)return;
      later(e?.name==='NotAllowedError'||e?.name==='SecurityError'?'permission':e?.name==='NotFoundError'||e?.name==='OverconstrainedError'?'missing':'busy');
    }finally{if(me===run)opening=false;}
  }
  function tick(){if(name&&!track&&!opening&&now()>=next)open();}
  return {
    list,tick,
    want(n){
      n=n||'';if(n===name)return false;
      name=n;drop();problem=n?'opening':'';tries=0;next=0;
      if(n&&!listening){listening=true;media().addEventListener?.('devicechange',()=>{if(name&&!track){next=0;tick();}else if(name)list().catch(()=>{});});}
      tick();return true;
    },
    /** no new pictures although it is open: close it and open it again */
    again(why='frozen'){if(!track)return;drop();later(why,0);},
    good(){problem='';tries=0;},
    name:()=>name,track:()=>track,problem:()=>problem,
  };
});
