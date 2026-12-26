// Shared format only. Host storage and sound playback live on opposite sides of the picture.
(function(root){
  'use strict';
  const DAY=86400000,MAX=359999000;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const valid=n=>typeof n==='number'&&Number.isFinite(n);
  const runId=id=>typeof id==='string'&&/^[0-9a-f]{16}$/.test(id);
  const positions=['auto','left','right','below','custom'];
  function options(s){
    const custom=s?.position==='custom'&&valid(s.x)&&valid(s.y);
    return {show:s?.show!==false,sound:s?.sound!==false,cue:s?.cue==='brass'?'brass':'bell',
      position:custom?'custom':positions.slice(0,4).includes(s?.position)?s.position:'auto',
      ...(custom?{x:clamp(s.x,0,1),y:clamp(s.y,0,1)}:{})};
  }
  function clean(s){
    const duration=Number.isInteger(s?.duration)&&s.duration>=1000&&s.duration<=MAX?s.duration:DAY;
    const ok=runId(s?.id),go=ok&&s.state==='running'&&Number.isSafeInteger(s.end)&&s.end>0;
    const pause=ok&&s.state==='paused'&&valid(s.left)&&s.left>0&&s.left<=duration;
    return {...options(s),duration,id:go||pause?s.id:'',state:go?'running':pause?'paused':'idle',
      end:go?s.end:0,left:pause?Math.round(Math.max(1,s.left)):0};
  }
  function remaining(s,wall){
    if(s.state==='running')return clamp(s.end-wall,0,s.duration);
    return s.state==='paused'?s.left:s.state==='finish'?0:s.duration;
  }
  function freeze(s,wall){
    if(s.state!=='running')return clean(s);
    const left=remaining(s,wall);
    return clean({...s,state:left>0?'paused':'idle',end:0,left});
  }
  function label(ms){
    const n=clamp(Math.ceil((valid(ms)?ms:0)/1000),0,MAX/1000);
    return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');
  }
  function screen(s,wall=Date.now()){
    if(!s||s.show!==true||!runId(s.id)||!Number.isInteger(s.duration)||s.duration<1000||s.duration>MAX)return null;
    if(s.state==='finish'){
      if(!Number.isSafeInteger(s.at)||wall-s.at>1900||s.at-wall>500)return null;
      return {...options(s),state:'finish',duration:s.duration,id:s.id,end:0,left:0,at:s.at};
    }
    const v=clean(s);
    if(v.state==='idle'||(v.state==='running'&&(v.end-wall>v.duration+1000||wall-v.end>2500)))return null;
    return v;
  }
  root.RVStreamTime=Object.freeze({DAY,MAX,clean,remaining,freeze,screen,label,positions});
})(globalThis);
