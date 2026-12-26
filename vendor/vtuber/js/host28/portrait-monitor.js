(function(){
  'use strict';
  // Only the two paired loopback windows can carry this local, one-frame
  // preview. No camera inputs, relay traffic, recording or audio.
  if(window.top!==window||!['http://127.0.0.1:18791','http://127.0.0.1:8797'].includes(location.origin))return;
  const board=location.pathname==='/vtuber.html'&&/^\?private29=[a-f0-9]{64}$/.test(location.search);
  const picture=location.pathname==='/avatar.html'&&/^\?oneclick=1&run=[a-f0-9]{64}$/.test(location.search);
  if(!board&&!picture)return;
  const strict=location.origin==='http://127.0.0.1:8797';
  let port, seq=0, released=0, last=-10000, until=-1, wanted='',quality=0,canvas,ctx,interval;
  function end(){
    clearInterval(interval);
    if(picture)window.RVLiveSpeech?.clear();
    canvas=ctx=null;until=-1;wanted='';quality=0;
    try{port?.close()}catch{}
    port=null;released=seq;
  }
  const key=()=>{const v=window.__vt;
    if(!v?.st.srv?.delivery?.privatePreview||!v.live.on||document.hidden||!window.RVLiveDesk?.wantsPicture())return '';
    return v.settings.mask?v.settings.camMode?'camera':'mask':v.who();
  };
  function request(){
    if(!port||!board)return;
    const id=key(), fast=id&&window.RVLiveDesk.checkingFace?.();
    try{port.postMessage({id,quality:id?(fast?2:1):0})}catch{end()}
  }
  if(board){
    window.RVPortraitMonitor=Object.freeze({request,speech(packet){
      if(!port)return false;
      let shape=null;
      const v=window.__vt;
      if(packet&&v?.live.on&&!v.settings.mask&&['cat07','hatter15'].includes(v.who())&&v.st.srv?.delivery?.privatePreview){
        const byte=x=>Number.isInteger(x)&&x>=0&&x<=255;
        if(!byte(packet.power)||!byte(packet.weight)||!byte(packet.shape)||packet.shape>14)return false;
        shape={shape:packet.shape,power:packet.power,weight:packet.weight};
      }
      try{port.postMessage({event:'speech',at:Date.now(),value:shape});return true;}
      catch{end();return false;}
    }});
    document.addEventListener('visibilitychange',request);
  }else{
    let burstCount=0;
    // Pull once, acknowledge every frame. A backgrounded host can never build up a backlog.
    window.RVPortraitMonitor=Object.freeze({
      burst(id){
        if(!port||!(id==='cat07'||id==='hatter15'))return;
        const at=Date.now(),cue=id+'-'+at.toString(36)+'-'+(++burstCount).toString(36);
        try{port.postMessage({event:'costume',at,id,cue});}catch{end()}
      },
      paint(id,_time,compose,meters,fire){
        const now=performance.now();
        if(!port||!quality||wanted!==id||now>until||now-last<(quality===2?31:60)||released!==seq)return;
        last=now;
        let frame,packet;
        try{
          const w=quality===2?450:360,h=w*16/9;
          if(!canvas||canvas.width!==w){
            canvas=new OffscreenCanvas(w,h);ctx=canvas.getContext('2d',{alpha:false});
          }
          compose(ctx,{w,h});
          frame=canvas.transferToImageBitmap();
          // The lit line follows the same exposure as the dancer. No extra image or clock.
          const dancer=(id==='cat07'||id==='hatter15')&&window.RVHostDance;
          const d=dancer?.active?.()?dancer.status():null;
          const take=d?{cue:d.cue,nonce:d.nonce,progress:d.progress}:null;
          packet={id,seq:seq+1,frame,meters:quality===2?meters:null,fire,take};
          if(strict){
            packet.at=Date.now();
            if(id==='mask'){
              const look=window.VTMaskPage?.showPack?.mask?.()?.styleStats?.();
              // The four custom hosts can still show the previous skin in a
              // dissolve. The original face styles only report their style.
              const host=['conjure','hatter','neoncat','toxiccat'].includes(look?.style);
              // A look that would not come up shows its plain stand-in: the desk sees what viewers see, with a note (desk-hold.js).
              const plain=window.RVStageHold?.status?.()?.late?.kind==='plain';
              packet.style=host && !plain && (look.ready!==true||look.look!==look.style)?'':look?.style||'';
            }
          }
        }catch{
          // A decoder/source can disappear for a frame during a switch.
          // Recreate only the scratch surface. The same port carries speech.
          frame?.close();canvas=ctx=null;return;
        }
        try{port.postMessage(packet,[frame]);seq=packet.seq;}
        catch(err){
          frame?.close();
          if(err?.name!=='DataCloneError')end();
        }
      }
    });
  }
  addEventListener('message',e=>{
    if(e.source!==window||e.origin!==location.origin||e.data?.type!=='rv-private-monitor'||
       e.data.role!==(board?'board':'picture')||e.ports.length!==1)return;
    end();
    const p=port=e.ports[0];
    p.onmessageerror=()=>{if(port===p)end()};
    p.onmessage=({data})=>{
      if(!data||p!==port){data?.frame?.close?.();return;}
      if(!board){
        if(data.event==='speech'){
          const delay=Date.now()-data.at;
          if(!data.value||!Number.isFinite(delay)||delay< -8||delay>130)window.RVLiveSpeech?.clear();
          else window.RVLiveSpeech?.receive(data.value,performance.now()-Math.max(0,delay));
          return;
        }
        if(data.release===seq){released=seq;return;}
        if(typeof data.id!=='string'||data.id.length>36||![0,1,2].includes(data.quality))return;
        wanted=data.id;quality=data.quality;until=performance.now()+1450;
        if(!quality){canvas=ctx=null}
        return;
      }
      if(data.event==='costume'){
        const age=Date.now()-data.at;
        if(Number.isSafeInteger(data.at)&&age>=-8&&age<=300&&
           typeof data.cue==='string'&&/^(?:cat07|hatter15)-[0-9a-z]{1,16}-[0-9a-z]{1,9}$/.test(data.cue)&&
           data.cue.startsWith(data.id+'-'))window.RVLiveDesk?.burst?.(data.id,data.cue);
        return;
      }
      const {id,frame,seq:n}=data;
      if(!(frame instanceof ImageBitmap))return;
      try{
        if(strict){
          const v=window.__vt, age=Date.now()-data.at;
          if(!v || !Number.isSafeInteger(data.at)||age<0||age>=420||data.at<(v.st.deskSince||0))return;
          if(id==='mask'&&data.style!==(v.settings.maskStyle||'classic'))return;
        }
        if(id&&key()===id&&frame.width<=450&&frame.height<=800)
          window.RVLiveDesk?.portrait?.(frame,data.meters,data.fire,data.take,strict?data.at:undefined);
      }finally{
        frame.close();
        if(p===port)try{p.postMessage({release:n})}catch{end()}
      }
    };
    if(board){request();interval=setInterval(request,550)}
  });
  addEventListener('pagehide',end);
})();
