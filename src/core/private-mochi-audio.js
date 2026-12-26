'use strict';

const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');

// These exact names are a separate channel from the manual sound pads.
// No text-to-speech, renderer-provided paths, URLs, or input samples.
const voices=Object.freeze(['cheer','gold','pick1','pick2','squeeze','chat1','chat2','chat3','chat4','chat5',
  'chat6','chat7','chat8','chat9','chat10']);
const outputURL=pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const gainOK=g=>Number.isFinite(g) && g>=0 && g<=1;
const yes=()=>({ok:true});
const no=(note='Turn on Mochi voices in the private controls.')=>({ok:false,note});

// Bound the amount a decoder could allocate before it sees the file. A short
// MP3 may include encoder delay and padding. The player also checks the actual
// decoded duration and refuses anything longer than eight seconds.
function shortMP3(bytes) {
  let pos=0, length=bytes.length, seconds=0;
  if (bytes.toString('ascii',0,3)==='ID3') {
    if (length<10 || bytes.subarray(6,10).some(n=>n>127)) return false;
    pos=10+(bytes[6]<<21)+(bytes[7]<<14)+(bytes[8]<<7)+bytes[9];
    if (bytes[3]===4 && (bytes[5]&16)) pos+=10;
  }
  if (length>128 && bytes.toString('ascii',length-128,length-125)==='TAG') length-=128;
  const v1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
  const v2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  while(pos+4<=length) {
    const h=bytes[pos+1], spec=bytes[pos+2], version=(h>>3)&3;
    if (bytes[pos]!==255 || (h&0xe0)!==0xe0 || (h&6)!==2 || version===1) return false;
    const hz=[44100,48000,32000][(spec>>2)&3]/(version===3?1:version===2?2:4);
    const bits=(version===3?v1:v2)[spec>>4]*1000;
    if (!bits || !hz) return false;
    pos+=Math.floor((version===3?144:72)*bits/hz)+((spec>>1)&1);
    seconds+=(version===3?1152:576)/hz;
    if (seconds>8.3) return false;
  }
  return pos===length && seconds>0;
}
async function readVoice(directory,id) {
  if (!directory || !voices.includes(id)) return null;
  const file=path.join(directory,'assets','sfx','mochi-'+id+'.mp3');
  let h;
  try {
    if (path.relative(file,await fs.realpath(file))!=='' || !(await fs.lstat(file)).isFile()) return null;
    h=await fs.open(file,'r');
    const st=await h.stat();
    if (!st.isFile() || st.size<256 || st.size>384*1024) return null;
    const bytes=Buffer.alloc(st.size);
    if ((await h.read(bytes,0,st.size,0)).bytesRead!==st.size || !shortMP3(bytes)) return null;
    return {buffer:bytes.buffer,revision:createHash('sha256').update(bytes).digest('hex')};
  } catch {return null;}
  finally {await h?.close().catch(()=>{});}
}

function createMochiAudio({context,output,directory,MessageChannelMain}) {
  let armed=null, playing=null;
  function board(event) {
    const b=context(), sender=event.sender, frame=event.senderFrame;
    if (!b?.owner || !b.url || !b.session || b.window?.isDestroyed()!==false ||
        !sender || sender!==b.window.webContents || sender.isDestroyed() || sender.session!==b.session ||
        !frame || frame!==sender.mainFrame || frame.url.split('#')[0]!==b.url ||
        sender.getURL().split('#')[0]!==b.url) return null;
    return b;
  }
  function controller() {
    const w=output();
    if (w?.isDestroyed()!==false) return null;
    const page=w.webContents;
    return page && !page.isDestroyed() && page.mainFrame?.url.split('#')[0]===outputURL &&
      page.getURL().split('#')[0]===outputURL ? page : null;
  }
  function finish(cue,note='Mochi voice stopped.') {
    if (!cue || playing!==cue) return;
    playing=null;
    clearTimeout(cue.timer);
    cue.pending?.(no(note));
    try {cue.port?.postMessage({op:'stop'});} catch {}
    try {cue.port?.close();} catch {}
  }
  function reset(window,notify=true) {
    if (!armed || (window && window!==armed.window)) return;
    const old=armed;
    armed=null;
    clearInterval(old.check);
    old.files.clear();
    old.cues.clear();
    finish(playing);
    if (notify) {
      try {
        const {sender,senderFrame}=old;
        if (!sender.isDestroyed() && sender.mainFrame===senderFrame && senderFrame.url.split('#')[0]===old.url)
          sender.send('private-mochi-off');
      } catch {}
    }
  }
  function verify() {
    if (!armed) return false;
    try {
      const b=board(armed), out=controller();
      if (b?.owner===armed.owner && b.window===armed.window &&
          out===armed.output && out?.mainFrame===armed.destination) return true;
    } catch {}
    reset();
    return false;
  }
  // Mint no authority from a renderer argument. Only a vetted snapshot can
  // register these ephemeral IDs. A repeated read cannot renew a spent cue.
  function observe(cues) {
    if (!verify() || !Array.isArray(cues)) return;
    const time=Date.now();
    for (const [key,item] of armed.cues) if (time>=item.until) armed.cues.delete(key);
    for (const e of cues.slice(0,13)) {
      const id=e?.kind==='gold'?'gold':e?.kind==='played'?'cheer':null;
      if (!id || typeof e.id!=='string' || !/^[a-f0-9]{32}$/.test(e.id) || armed.cues.has(e.id) ||
          !Number.isSafeInteger(e.at) || e.at<armed.at || e.at>time+1000 || time-e.at>11000) continue;
      armed.cues.set(e.id,{id,until:e.at+12000});
      if (armed.cues.size>128) armed.cues.delete(armed.cues.keys().next().value);
    }
  }
  async function request(event,op,id,gain,cueId) {
    let cue;
    try {
      const b=board(event);
      if (!b) return no();
      if (armed) verify();
      if (op==='off') {reset(b.window,false);return yes();}
      if (op==='quiet') {finish(playing);return yes();}
      if (op==='arm') {
        const out=controller();
        if (!out || !b.window.isVisible() || b.window.isMinimized() || !b.window.isFocused()) return no();
        if (!armed) {
          armed={owner:b.owner,window:b.window,url:b.url,sender:event.sender,senderFrame:event.senderFrame,
            output:out,destination:out.mainFrame,files:new Map(),cues:new Map(),at:Date.now(),
            lease:Object.freeze({}),gain:.65,check:setInterval(verify,1000)};
          armed.check.unref?.();
        }
        return yes();
      }
      if (!armed || armed.senderFrame!==event.senderFrame) return no();
      if (op==='level') {
        if (!gainOK(gain)) return no('Choose a volume from 0 to 100%.');
        armed.gain=gain;
        if (playing) {
          playing.gain=gain;
          playing.port?.postMessage({op:'level',gain});
        }
        return yes();
      }
      if (op!=='play' || !voices.includes(id) || (gain!==undefined && !gainOK(gain))) return no('Choose a Mochi voice and volume.');
      const time=Date.now(), receipt=armed.cues.get(cueId);
      if (cueId!==undefined) {
        if (!receipt || receipt.id!==id || time>=receipt.until) return {...no('This Mochi cue has expired.'), expired:true};
        if (receipt.result) return receipt.result;
      }
      // Coalesce identical, simultaneous calls from old two-argument listeners
      // too. Distinct verified events remain independent.
      if (playing?.id===id && (id==='gold' || id==='cheer') && (!cueId || !playing.cueId) &&
          time-playing.at<350) {
        if (receipt) receipt.result=playing.result;
        return playing.result;
      }
      finish(playing);
      cue=playing={id,gain:gain ?? armed.gain,at:time,cueId};
      cue.result=new Promise(resolve=>{cue.pending=resolve;});
      if (receipt) receipt.result=cue.result;
      if (!armed.files.has(id)) armed.files.set(id,readVoice(directory,id));
      const data=await armed.files.get(id);
      if (playing!==cue || !verify()) return no('Mochi voice stopped.');
      if (!data) {
        armed.files.delete(id);
        finish(cue);
        return no('This Mochi voice is unavailable.');
      }
      const {port1,port2}=new MessageChannelMain();
      cue.port=port1;
      cue.timer=setTimeout(()=>finish(cue,'Mochi audio timed out.'),4000);
      port1.on('close',()=>finish(cue));
      port1.on('message',e=>{
        if (playing!==cue || !verify()) return;
        if (e.data==='started' && cue.pending) {
          clearTimeout(cue.timer);
          cue.timer=setTimeout(()=>finish(cue),8500);
          cue.pending(yes());
          cue.pending=null;
        } else if (e.data==='error' || e.data==='ended') finish(cue,'This Mochi voice could not play.');
      });
      port1.start();
      armed.output.postMessage('private-mochi-output',{id,...data,gain:cue.gain},[port2]);
      return await cue.result;
    } catch {finish(cue);return no();}
  }
  // An identity only, kept inside the main process. A new arm always gets
  // a fresh observation boundary, even on the same host's computer.
  return {request,reset,verify,observe,session:()=>verify()?armed.lease:null};
}
module.exports={createMochiAudio,voices,readVoice,shortMP3};
