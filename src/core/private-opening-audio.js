'use strict';
// Only the owner may play the fixed opening theme (assets/NOTICE.txt).
// Owner host UUID from the site's src/lib/constants.ts. Never send it to the board.
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const OWNER='a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const OUT=pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const DENY=Object.freeze({eligible:false});
async function track(directory){
  const file=path.join(directory,'assets','music','countdown-music.mp3');
  if(path.relative(file,await fs.realpath(file))!==''||(await fs.stat(file)).size!==3601302)return null;
  const bytes=await fs.readFile(file);
  if(require('node:crypto').createHash('sha256').update(bytes).digest('hex')!=='d2d376ff84a7b5bad7e05a57f67421b9d066357fe183a5d9f129febdcf7aa43a')return null;
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
function createOpening({ctl,trusted,output,directory,MessageChannelMain,now=Date.now}){
  let grant=null,snapshot=null,current=null,problem='';
  function reset(){
    const old=current;current=null;
    if(!old)return;
    clearInterval(old.timer);
    try{old.port?.postMessage({stop:true});old.port?.close();}catch{}
  }
  function retire(){reset();grant=null;snapshot=null;problem='';}
  // Controller emits this only on a fresh config receipt or a config failure.
  // Use pairing state only, never a granted cast, username or local setting.
  ctl.on('avatar-config',(_cast,age,err)=>{
    if(err||!Number.isFinite(age)||age<0||age>=12000||ctl.cfg?.host_id!==OWNER)return retire();
    if(grant&&(grant.epoch!==ctl.epoch||grant.device!==ctl.s.deviceId))retire();
    grant={time:now()-age,epoch:ctl.epoch,device:ctl.s.deviceId,cfg:ctl.cfg};
  });
  function owner(event){
    try{
      const b=trusted(event),s=ctl.s;
      if(grant&&b?.hostId===OWNER&&grant.cfg===ctl.cfg&&grant.cfg.host_id===OWNER&&grant.cfg.live_link_enabled===true&&
         grant.cfg.tiktok_verified===true&&grant.epoch===ctl.epoch&&grant.device&&grant.device===s.deviceId&&
         now()>=grant.time&&now()-grant.time<75000&&s.phase==='ready'&&s.verified&&s.enabled&&!s.dryRun&&!s.paused&&
         !s.siteError&&ctl.cfgSeen&&!ctl.stopped)return b;
    }catch{}
    return null;
  }
  function destination(){
    const w=output(),wc=w&&!w.isDestroyed()&&w.webContents;
    return wc&&!wc.isDestroyed()&&wc.getURL().split('#')[0]===OUT&&wc.mainFrame?.url.split('#')[0]===OUT?wc:null;
  }
  function quiet(b){
    return !!snapshot&&snapshot.owner===b.owner&&snapshot.window===b.window&&
      now()>=snapshot.at&&now()-snapshot.at<5500;
  }
  function site(event,info){
    const b=owner(event);if(!b)return;
    snapshot=info?.state==='ready'&&info.streamLive===true&&info.playerPlaying===false&&info.song===null&&
      Number.isSafeInteger(info.at)?{at:info.at,owner:b.owner,window:b.window}:null;
    if(!quiet(b))reset();
  }
  function check(c){
    if(!c||current!==c)return false;
    const b=owner(c.event);
    if(!b||b.owner!==c.owner||b.window!==c.window||!quiet(b)||destination()!==c.output||
        c.output.mainFrame!==c.frame||now()-c.tick>1600||now()<c.tick||now()>=c.end){
      reset();return false;
    }
    return true;
  }
  async function open(c){
    try{
      const buffer=await track(directory);
      if(!check(c))return;
      if(!buffer)throw Error();
      const {port1,port2}=new MessageChannelMain();
      c.port=port1;
      port1.on('message',e=>{
        if(!check(c))return;
        if(e.data==='started')c.running=true;
        else{if(e.data==='error')problem='Opening audio unavailable.';reset();}
      });
      port1.on('close',()=>{if(c===current)reset()});port1.start();
      c.output.postMessage('private-opening-output',{buffer,gain:c.gain,end:c.end},[port2]);
    }catch{if(c===current){problem='Opening audio unavailable.';reset();}}
  }
  function request(event,op,left,gain){
    check(current);
    const b=owner(event);if(!b)return DENY;
    const valid=Number.isFinite(left)&&left>0&&left<=3600&&Number.isFinite(gain)&&gain>=0&&gain<=1;
    const ready=valid&&quiet(b)&&!!destination();
    if(op==='stop'||!ready||!gain)reset();
    else if(op==='start'&&!current&&b.window.isFocused()&&b.window.isVisible()&&!b.window.isMinimized()){
      problem='';
      const out=destination(),c=current={owner:b.owner,window:b.window,output:out,frame:out.mainFrame,
        event,tick:now(),gain,end:now()+left*1000,running:false};
      c.timer=setInterval(()=>check(c),200);c.timer.unref?.();
      open(c);
    }else if(op==='status'&&current){
      current.tick=now();current.gain=gain;
      try{current.port?.postMessage({gain});}catch{reset();}
    }
    return {eligible:true,ready,active:!!current,playing:!!current?.running,
      note:!valid?'Start the visual countdown first.':!quiet(b)?'Waiting for the live site player to be clear.':
        !gain?'Raise opening volume.':problem||(!ready?'Desktop audio unavailable.':'')};
  }
  return {request,reset,retire,site};
}
module.exports={createOpening};
