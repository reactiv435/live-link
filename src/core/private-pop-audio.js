'use strict';

// The only automatic costume sound. An explicit session opt-in warms one
// verified MP3 on the private controller. The page cannot choose a filename.
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {shortMP3}=require('./private-mochi-audio');
const outputURL=pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const digest='1f62e2b8e0d82873a8dd8448122634c71e998e87d15209e7c796d9994dc3048a';
const ok=()=>({ok:true});
const fail=(note='Press Burst sound to enable it.')=>({ok:false,note});
const valid=n=>Number.isFinite(n) && n>=0 && n<=1;
const validCue=id=>typeof id==='string' && id.length<=40 && /^(?:cat07|hatter15)-[a-z0-9]{1,18}-[a-z0-9]{1,10}$/.test(id);
async function popBuffer(directory) {
  if (!directory) return null;
  const file=path.join(directory,'assets','sfx','costumepop.mp3');
  let handle;
  try {
    if(path.relative(file,await fs.realpath(file))!=='' || !(await fs.lstat(file)).isFile())return null;
    handle=await fs.open(file,'r');
    const st=await handle.stat();
    if (!st.isFile() || st.size<256 || st.size>128*1024) return null;
    const bytes=Buffer.alloc(st.size);
    if ((await handle.read(bytes,0,st.size,0)).bytesRead!==st.size || !shortMP3(bytes) ||
        createHash('sha256').update(bytes).digest('hex')!==digest)return null;
    return bytes.buffer;
  } catch {return null;}
  finally {await handle?.close().catch(()=>{});}
}

function createPopAudio({context,output,directory,MessageChannelMain,now=()=>performance.now()}) {
  let armed=null;
  function board(event) {
    const b=context(), w=b?.window, sender=event.sender, frame=event.senderFrame;
    if (!b?.owner || !b.url || !b.session || !w || w.isDestroyed() ||
        !sender || sender!==w.webContents || sender.isDestroyed() || sender.session!==b.session ||
        !frame || frame!==sender.mainFrame || frame.url.split('#')[0]!==b.url ||
        sender.getURL().split('#')[0]!==b.url)return null;
    return b;
  }
  function speaker() {
    const out=output();
    if (!out || out.isDestroyed())return null;
    const s=out.webContents;
    return s && !s.isDestroyed() && s.getURL().split('#')[0]===outputURL &&
      s.mainFrame?.url.split('#')[0]===outputURL ? s : null;
  }
  function settle(s,value) {
    clearTimeout(s.timeout);
    s.ack?.(value);s.ack=null;
  }
  function reset(window,notify=true,note='Burst sound stopped.') {
    const s=armed;
    if (!s || window && s.window!==window)return;
    armed=null;clearInterval(s.check);settle(s,fail(note));
    s.seen.clear();
    if (s.port) {
      try {s.port.postMessage({op:'off'});} catch {}
      try {s.port.close();} catch {}
    }
    if (notify) {
      try {
        if (!s.sender.isDestroyed() && s.sender.mainFrame===s.senderFrame &&
            s.senderFrame.url.split('#')[0]===s.url) s.sender.send('private-pop-off');
      } catch {}
    }
  }
  function trusted(s) {
    if (!s || s!==armed)return false;
    try {
      const b=board(s), page=speaker();
      if (b?.window===s.window && b.owner===s.owner && page===s.page &&
          page.mainFrame===s.destination)return true;
    } catch {}
    reset();return false;
  }
  function receipt(s,ms) {
    s.timeout=setTimeout(()=>{if (s===armed)reset(null,true,'Burst output timed out.');},ms);
    return new Promise(resolve=>{s.ack=resolve;});
  }
  async function arm(event,b) {
    const page=speaker();
    if (!page || !b.window.isVisible() || b.window.isMinimized() || !b.window.isFocused())
      return fail('Open the controls and press Burst sound.');
    if (armed)return armed.ready;
    const s=armed={window:b.window,owner:b.owner,url:b.url,sender:event.sender,senderFrame:event.senderFrame,
      page,destination:page.mainFrame,level:1,last:-Infinity,seen:new Map(),seq:0,warm:false};
    s.ready=receipt(s,5000);
    s.check=setInterval(()=>trusted(s),1000);
    s.check.unref?.();
    const buffer=await popBuffer(directory);
    if (!trusted(s))return s.ready;
    if (!buffer) {reset(null,false,'The local burst sound is unavailable.');return s.ready;}
    const {port1,port2}=new MessageChannelMain();
    s.port=port1;
    port1.on('close',()=>{if (armed===s)reset();});
    port1.on('message',({data})=>{
      if (!trusted(s))return;
      if (data==='ready' && !s.warm) {s.warm=true;settle(s,ok());}
      else if (data==='error')reset(null,true,'The burst sound could not play.');
      else if (s.warm && data?.op==='started' && data.seq===s.seq)settle(s,ok());
    });
    port1.start();
    page.postMessage('private-pop-output',{buffer},[port2]);
    return s.ready;
  }
  async function request(event,op,id,gain) {
    try {
      const b=board(event);
      if (!b)return fail();
      if (armed)trusted(armed);
      if (op==='arm')return await arm(event,b);
      if (op==='off'){reset(b.window,false);return ok();}
      const s=armed;
      if (!s || s.senderFrame!==event.senderFrame || !s.warm)return fail();
      if (op==='quiet' || op==='level') {
        if (op==='level') {
          if (!valid(gain))return fail('Choose a volume from 0 to 100%.');
          s.level=gain;
        }
        if (op==='quiet' || !s.level)settle(s,fail('Burst sound muted.'));
        s.port.postMessage({op,gain:s.level});return ok();
      }
      if (op!=='play' || !validCue(id) || !valid(gain))return fail('Unrecognized burst cue.');
      if (s.seen.has(id))return s.seen.get(id);
      if (!s.level || !gain)return fail('Burst sound muted.');
      const time=now();
      if (time-s.last<1700 || s.ack)return fail('The last burst is still playing.');
      s.last=time;
      const started=receipt(s,1200);
      s.seen.set(id,started);
      if (s.seen.size>256)s.seen.delete(s.seen.keys().next().value);
      s.port.postMessage({op:'play',seq:++s.seq,gain:Math.min(s.level,gain)});
      return started;
    } catch {reset();return fail();}
  }
  return {request,reset};
}
module.exports={createPopAudio,popBuffer};
