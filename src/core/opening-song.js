'use strict';
// The host's own song under the opening countdown (Dec 24). The file stays where it is on this PC: the app remembers only
// where, the page of the desk learns only its name, and nothing is sent anywhere. It is read when a countdown starts and let
// go when it ends. The sound comes out of the app itself, like the Mochis and the pads (preload.js installOpeningSong).
// Until a host chooses one, the show's own countdown song (BUILTIN, Dec 26: on for every host) is that song. off = no music.
//   state | choose | clear (back to the show's song) | off | drop, seconds or null | start, seconds left, level | status, seconds left, level | stop
//   listen, null, level: twelve seconds for the host's own ear. OBS can hear this PC, so never while the show is on air.
// No drop time: the song plays from its start and is silent at the zero. With one: that moment is heard at the zero.
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const OUT=pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const LIMIT=Object.freeze({bytes:60*1024*1024,seconds:8*60,least:3}),KINDS=['.mp3','.wav','.m4a'];
const TRY=12000;
const TAIL=5200;                      // after a drop the song goes on under WE ARE LIVE, then fades
const RUNS=' The countdown still runs, without music.';
const BUILTIN=Object.freeze({name:'Reactiv Awakening (Countdown)',length:150,drop:106.88,builtin:true});
const DENY=Object.freeze({allowed:false,name:'',length:0,drop:null,ready:false,active:false,playing:false,note:''});

/** { kind, length in seconds } from the bytes themselves; null = not a song this app can play. */
function probe(b){
  try{return b&&b.length>44?wav(b)||m4a(b)||mp3(b):null;}catch{return null;}
}
function wav(b){
  if(b.toString('latin1',0,4)!=='RIFF'||b.toString('latin1',8,12)!=='WAVE')return null;
  let rate=0;
  for(let at=12;at+8<=b.length;){
    const id=b.toString('latin1',at,at+4),n=b.readUInt32LE(at+4);
    if(id==='fmt ')rate=b.readUInt32LE(at+16);
    if(id==='data')return rate>0?{kind:'wav',length:Math.min(n,b.length-at-8)/rate}:null;
    at+=8+n+(n&1);
  }
  return null;
}
function m4a(b){
  if(b.toString('latin1',4,8)!=='ftyp')return null;
  const find=(from,to,name)=>{
    for(let at=from;at+8<=to;){
      let n=b.readUInt32BE(at),head=8;
      if(n===1){n=Number(b.readBigUInt64BE(at+8));head=16;}else if(n===0)n=to-at;
      if(n<head)return null;
      if(b.toString('latin1',at+4,at+8)===name)return [at+head,Math.min(to,at+n)];
      at+=n;
    }
    return null;
  };
  const moov=find(0,b.length,'moov'),h=moov&&find(moov[0],moov[1],'mvhd');if(!h)return null;
  const wide=b[h[0]]===1,scale=b.readUInt32BE(h[0]+(wide?20:12)),n=wide?Number(b.readBigUInt64BE(h[0]+24)):b.readUInt32BE(h[0]+16);
  return scale>0&&n>0?{kind:'m4a',length:n/scale}:null;
}
const RATES={3:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]};
const BITS={3:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]};
function frame(b,at){
  if(at+4>b.length||b[at]!==0xff||(b[at+1]&0xe0)!==0xe0)return null;
  const v=b[at+1]>>3&3,layer=b[at+1]>>1&3,bits=(BITS[v===3?3:2])[b[at+2]>>4],rate=RATES[v]?.[b[at+2]>>2&3];
  if(v===1||layer!==1||!bits||!rate)return null;
  const samples=v===3?1152:576;
  return {bits:bits*1000,rate,samples,size:Math.floor(samples/8*bits*1000/rate)+(b[at+2]>>1&1)};
}
function mp3(b){
  let at=0;
  if(b.toString('latin1',0,3)==='ID3')at=10+((b[6]&127)<<21|(b[7]&127)<<14|(b[8]&127)<<7|b[9]&127);
  for(const end=Math.min(b.length,at+65536);at<end;at++){
    const f=frame(b,at),g=f&&frame(b,at+f.size);
    if(!g||g.rate!==f.rate||!frame(b,at+f.size+g.size))continue;
    const tag=b.toString('latin1',at,at+Math.min(200,f.size)),x=Math.max(tag.indexOf('Xing'),tag.indexOf('Info'));
    if(x>0&&b.readUInt32BE(at+x+4)&1){const n=b.readUInt32BE(at+x+8);if(n>0)return {kind:'mp3',length:n*f.samples/f.rate};}
    return {kind:'mp3',length:(b.length-at)*8/f.bits};
  }
  return null;
}
const clean=s=>s.normalize('NFC').replace(/[\p{C}\u2028\u2029]/gu,'').trim().slice(0,80)||'My song';

function createOpeningSong({context,output,file,builtin='',MessageChannelMain,choose,started=()=>{},live=()=>false,now=Date.now}){
  const show=builtin?Object.freeze({...BUILTIN,path:builtin}):null;
  let song=show,loaded=null,current=null,note='',siteBusy=false;
  const load=()=>loaded||=(async()=>{
    try{
      const x=JSON.parse(await fs.readFile(file,'utf8'));
      if(x?.off===true)song=null;
      else if(x&&typeof x.path==='string'&&path.isAbsolute(x.path)&&KINDS.includes(path.extname(x.path).toLowerCase())&&x.length>=LIMIT.least&&x.length<=LIMIT.seconds)
        song={path:x.path,name:clean(String(x.name||'')),length:x.length,drop:Number.isFinite(x.drop)&&x.drop>=0&&x.drop<=x.length?x.drop:null};
    }catch{}
    if(song&&!song.builtin)await fs.stat(song.path).catch(()=>{note='Your song was moved or deleted. Choose it again.'+RUNS;});
  })();
  async function keep(){
    try{
      if(song===show){await fs.rm(file,{force:true});return;}
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.writeFile(file+'.new',JSON.stringify(song||{off:true}));await fs.rename(file+'.new',file);
    }catch{note='Your choice could not be saved on this PC. It works until the app closes.';}
  }
  function board(event){
    try{
      const b=context(),w=b?.window,s=event.sender,f=event.senderFrame;
      return b?.owner&&w&&!w.isDestroyed()&&s&&s===w.webContents&&!s.isDestroyed()&&s.session===b.session&&f&&f===s.mainFrame&&
        f.url.split('#')[0]===b.url&&s.getURL().split('#')[0]===b.url?b:null;
    }catch{return null;}
  }
  function speaker(){
    const w=output(),s=w&&!w.isDestroyed()&&w.webContents;
    return s&&!s.isDestroyed()&&s.getURL().split('#')[0]===OUT&&s.mainFrame?.url.split('#')[0]===OUT?s:null;
  }
  function reset(){
    const c=current;current=null;if(!c)return;
    clearInterval(c.timer);
    try{c.port?.postMessage({stop:true});c.port?.close();}catch{}
  }
  /** the zero has come (the song ends by itself), or the desk went quiet */
  function check(){
    const c=current;if(!c)return;
    if(c.hear){if(live()||now()>c.end+400){if(live())note=LIVE;reset();}return;}
    if(now()>c.end+TAIL||(now()<c.end-900&&now()-c.tick>4000))reset();
  }
  const view=()=>({allowed:true,name:song?.name||'',builtin:!!song?.builtin,length:song?.length||0,drop:song?.drop??null,ready:!!song,active:!!current&&!current.hear,playing:!!current?.running&&!current.hear,listening:!!current?.hear,note});
  async function read(p){
    const st=await fs.stat(p).catch(()=>null);
    if(!st?.isFile())return {why:'missing'};
    if(st.size>LIMIT.bytes)return {why:'big'};
    const bytes=await fs.readFile(p).catch(()=>null);
    if(!bytes)return {why:'missing'};
    const got=probe(bytes);
    return !got||!Number.isFinite(got.length)?{why:'bad'}:got.length<LIMIT.least?{why:'short'}:got.length>LIMIT.seconds?{why:'long'}:{bytes,length:got.length};
  }
  const WHY={missing:'That file is not there any more.',big:'That file is too big (over 60 MB). Save it as an mp3 and try again.',bad:'That file could not be read as music. Try another mp3, wav or m4a.',
    short:'That file is too short to play under a countdown.',long:'That song is longer than 8 minutes. Choose a shorter one.',kind:'Choose an mp3, wav or m4a file.'};
  async function pick(b){
    const p=await choose(b.window);if(typeof p!=='string'||!p)return;
    if(!KINDS.includes(path.extname(p).toLowerCase())){note=WHY.kind;return;}
    const r=await read(p);if(r.why){note=WHY[r.why];return;}
    reset();note='';song={path:p,name:clean(path.basename(p,path.extname(p))),length:Math.round(r.length*100)/100,drop:null};
    await keep();
  }
  const LIVE='You are live, and OBS can hear this PC. Listen works before the show.';
  async function open(b,left,gain,hear=false){
    const end=now()+left*1000;
    if(current&&!current.hear&&!hear&&Math.abs(current.end-end)<1600)return;
    reset();note='';
    const to=speaker();if(!to){note='The app\'s sound is not ready.'+RUNS;return;}
    const c=current={hear,end,gain,tick:now(),running:false,port:null,timer:setInterval(check,500)};c.timer.unref?.();
    const r=await read(song.path);if(current!==c)return;
    if(r.why){reset();note=(r.why==='missing'?'Your song was moved or deleted. Choose it again.':WHY[r.why])+RUNS;return;}
    if(hear&&live()){reset();note=LIVE;return;}
    if(hear)c.end=now()+left*1000;
    try{
      const {port1,port2}=new MessageChannelMain();c.port=port1;
      port1.on('message',({data})=>{
        if(current!==c)return;
        if(data==='started'){c.running=true;return;}
        if(data==='silent')note='Your song file is silent.'+RUNS;
        if(data==='error')note='Your song could not be played. Try another file.'+RUNS;
        reset();
      });
      port1.on('close',()=>{if(current===c)reset();});port1.start();
      started();
      const u=r.bytes,buffer=u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength);
      to.postMessage('private-opening-song-output',{buffer,gain:c.gain,end:c.end,drop:song.drop,...(hear?{from:Math.max(0,Math.min((song.drop??0)-6,song.length-TRY/1000))}:{})},[port2]);
    }catch{if(current===c){reset();note='Your song could not be played.'+RUNS;}}
  }
  async function request(event,op,a,g){
    const b=board(event);if(!b)return DENY;
    await load();check();
    const level=Number.isFinite(g)&&g>=0&&g<=1,going=Number.isFinite(a)&&a>0&&a<=3600;
    if(op==='choose')await pick(b);
    else if(op==='clear'){reset();song=show;note='';await keep();}
    else if(op==='off'){reset();song=null;note='';await keep();}
    else if(op==='drop'&&song&&!song.builtin){
      if(a===null||(typeof a==='number'&&a>=0&&a<=song.length)){note='';song.drop=a===null?null:Math.round(a*100)/100;await keep();}
      else note='The drop must be between 0:00 and the end of the song.';
    }
    else if(op==='stop')reset();
    else if(op==='start'&&song){
      if(siteBusy)note='A song is playing on the website, so the countdown music waits.';
      else if(going&&level&&g>0)await open(b,a,g);
    }
    else if(op==='listen'&&song){
      if(live())note=LIVE;
      else if(siteBusy)note='A song is playing on the website. Pause it to listen.';
      else if(level&&g>0&&!(current&&!current.hear))await open(b,TRY/1000,g,true);
    }
    else if(op==='status'&&current?.hear){if(level&&g!==current.gain){current.gain=g;try{current.port?.postMessage({gain:g});}catch{reset();}}}
    else if(op==='status'&&current){
      current.tick=now();
      if(!going&&now()<current.end-900)reset();          // cancelled, or the picture is gone: long before the zero
      else if(level&&g!==current.gain){current.gain=g;try{current.port?.postMessage({gain:g});}catch{reset();}}
    }
    return view();
  }
  /** what the website's player does: its song always has the floor */
  function site(info){siteBusy=info?.playerPlaying===true;if(siteBusy)reset();}
  return {request,reset,site};
}
module.exports={createOpeningSong,probe,LIMIT};
