// IS THE PICTURE STILL MOVING? (playtest item 93) Audience page only.
// Five times a second, and at once when the cover changes, this page tells LIVE Link how many pictures it has finished and why
// its gear-and-atom cover is up. src/core/picture-guard.js decides from that when the host's own camera in OBS takes over.
// Five plain values, nothing of the picture itself. Any other page has no RVPictureBeat, and nothing runs there.
(function(root){
  'use strict';
  const EVERY=200,LOADING=15000,hold=root.RVStageHold,port=root.RVPictureBeat;
  if(!hold?.watch||typeof port!=='function')return;
  const now=()=>root.performance.now(),ask=f=>{try{return f();}catch{return undefined;}};
  const standby=root.document.getElementById('rvRelayStandby');
  let drawn=null,at=0,given=false,below='';
  // The age of Face Cam's camera picture. null until the camera has given one for this look.
  function camAge(look){
    const c=look==='cam'?ask(()=>root.__phoneBg()):null;
    if(!c?.on){drawn=null;given=false;return null;}
    if(c.drawn!==drawn){given=drawn!==null;drawn=c.drawn;at=now();}
    return given?Math.round(now()-at):null;
  }
  const loading=()=>ask(()=>{const w=root.RVHostWorld?.status?.();return w?w.state==='loading':root.VTMaskPage?.showPack?.mask?.()?.backgroundBusy?.();})===true;
  function beat(){
    const s=hold.status();
    const why=s.mode==='idle'?(standby&&!standby.hidden?'link':''):s.why||(s.since<LOADING&&loading()?'look':'');
    const answer=ask(()=>port({frames:s.frames,looks:s.looks,mode:s.mode,why,camAge:camAge(s.look)}))||[];
    const on=answer[0]===true,cam=answer[1]===true;
    if(below!==on+' '+cam){if(below||on||cam)hold.backup(on,cam);below=on+' '+cam;}
  }
  hold.watch(beat);
  root.setInterval(beat,EVERY);
})(typeof window!=='undefined'?window:globalThis);
