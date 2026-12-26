'use strict';

// The picture's sounds (Dec 25). The picture window is muted for a reason: it may hold a camera, a sign video, the site's
// film and the opening song, and none of that may ever reach the stream from there. So it sends a small cue instead, and
// the main LIVE Link window, the app's only speaker, plays the sound. The pads, Mochi voices and burst already work so.
//   - Only the names below. The picture cannot choose a file, and each file is checked before it is loaded.
//   - Nothing plays before the host's own press on Sound on. The Sounds fader and its Mute set the level.
//   - A song that plays goes down for a moment under the Golden Buzzer, less under a won fight, and comes back by itself.
//     Only the time and the depth leave here. The website's player and the practice song keep the host's own level.
//   - A cue that arrives late is dropped, never played afterwards. Cues are capped. Boss music needs a fresh word from
//     the picture every few seconds, so a picture that stops, hangs or closes ends its sound as well.
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const outputURL=pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const FILES=Object.freeze({
  award:['assets/host28/award.mp3',123693,'998e52b83becda4b45756f465176308c872e108de75d7a2ba79c083d84e1b77b'],
  arrival:['assets/host28/arrival.mp3',22317,'0d52a4c178e2440fc551103fd2810dca6c3b097d51b24d46d734bad98c91b8d1'],
  gold:['assets/host28/gold.mp3',193581,'6e1763f999931875f622880d1137acca11c497503a985399976c358a570fb553'],
  'timer-bell':['assets/v9/stage/timer-bell.mp3',136365,'2d67f4131350c27dc9ca3324398b8b624a04438e4881954a219862a337842b10'],
  'timer-brass':['assets/v9/stage/timer-brass.mp3',207069,'4118daedd2f4fcfd464a953fff632da6a0a91f502057e9754490ce2e9605c898'],
  spinup:['assets/v9/missiles/sfx/spinup.mp3',23030,'bb25d03c885aa1e54bb03263f20b614a269d232639669a271335cf77b6558dc2'],
  launch:['assets/v9/missiles/sfx/launch.mp3',20105,'a57e9db242a860cc6b0c52d10917cd75227b4c39cd5bfd754231ae8f7dfedc25'],
  'boom-1':['assets/v9/missiles/sfx/boom-1.mp3',13836,'37db3fdd789b196b0290f7199e633bf737ad094c2d5b40d20f1005a075af15f1'],
  'boom-2':['assets/v9/missiles/sfx/boom-2.mp3',21358,'71e8ef25bbad7652ff31c766a5e72c87d25d79357968c3af15f2ba28efeb68ce'],
  'boom-3':['assets/v9/missiles/sfx/boom-3.mp3',36405,'80abe2294111e672c3eaf880b88cf2b74c64fcb6241a359089044a2465b305d0'],
  'boom-4':['assets/v9/missiles/sfx/boom-4.mp3',52287,'0452d8359fe416f1ac781528b7bc52b519d39b7bdca7eeba7af505d7fc6ee1a8'],
  'boom-5':['assets/v9/missiles/sfx/boom-5.mp3',81127,'8c5d52fe2f9f20da9cd6e7881b8801144d9580a0ac849b508e378aeabb8bb0ba'],
  applause:['assets/sfx/applause.mp3',97220,'b43cef7b8342584d618c7dd42937e26b35728dcd43089e66c3cf31bd5467d455'],
  cheer:['assets/sfx/cheer.mp3',81547,'6b640ebd8fd54e7797afd37172a18f4a8dc855f870b796808ad0568dd77fdcc2'],
  yee:['assets/sfx/mochi-cheer.mp3',111326,'85f1eb5982b4ff476de7e78ca58f0fb3b27f181cc2aa83257413891ec2555b47'],
  impact:['assets/sfx/impact.mp3',61171,'99eddb4a10dae9cbc0a5e1708c3089e2842551f598438d785f8abd298f9036d4'],
  revcym:['assets/sfx/revcym.mp3',50722,'20ab27419ecab27805ddd5eb1aa67e0911dfe429151aa96eca642b5a7bbd1a5d'],
  drumroll:['assets/sfx/drumroll.mp3',81547,'6f5608c9fdbdeabe99e8ae83b1d2b61b2cbbd23d413e0815931322c46010454f'],
  boss:['assets/v9/boss/mortis-rex.mp3',2964859,'300681bf26910c73e3c6b8d798d0ecb441dd280e4d753c048487e546435b0c92']
});
// What a cue may ask for. The rest of FILES are parts of the two golden cues.
const PLAY=new Set(['award','arrival','timer-bell','timer-brass','spinup','launch','boom-1','boom-2','boom-3','boom-4','boom-5','chime','gold-wait','gold-rise','gold-land','squeak']);
const STOP=new Set(['award','arrival','timer-bell','timer-brass','gold','gold-wait']);
const KINDS=new Set(['whoosh','bang','boom','charge','goo','fire','melt','pop','crack','slurp','chomp','rise','ping','laser','scream','glass','laugh','whine','hyper','swat','poof']);
const LATE=400,GAP=45,BIG=3000,BURST=24,SQUEAK=700,SQUEAKS=4,PER_SECOND=30,MUSIC=3000;
const between=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
const ok=()=>({ok:true});
const fail=(note='Press Sound on to hear the show sounds.')=>({ok:false,note});

async function soundFile(directory,name) {
  const [file,size,digest]=FILES[name],full=path.join(directory,...file.split('/'));
  if(path.relative(full,await fs.realpath(full))!=='')throw Error('moved');
  const bytes=await fs.readFile(full);
  if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('changed');
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
}
/** a checked copy of one cue with nothing else in it, or null */
function readCue(m) {
  if(!m||typeof m!=='object')return null;
  if(m.op==='stop')return STOP.has(m.name)?{op:'stop',name:m.name}:null;
  if(m.op==='music')return typeof m.on==='boolean'?{op:'music',on:m.on}:null;
  if(m.op==='play'){
    const {name,gain=1,rate=1,len=0}=m;
    return PLAY.has(name)&&between(gain,0,1.5)&&between(rate,.5,2)&&between(len,0,4)?{op:'play',name,gain,rate,len}:null;
  }
  if(m.op==='win')return {op:'win'};
  if(m.op==='boost')return typeof m.on==='boolean'&&between(m.from??0,0,61)?{op:'boost',on:m.on,from:m.from??0}:null;
  if(m.op!=='fx'||!Array.isArray(m.cues)||!m.cues.length||m.cues.length>24||!between(m.gain,0,1))return null;
  const cues=[];
  for(const c of m.cues){
    if(!c||!KINDS.has(c.kind)||!between(c.t,-1,2))return null;
    const n={t:Math.max(0,c.t),kind:c.kind,size:between(c.size,0,1e6)?Math.min(4,c.size):1};
    if(between(c.dur,0,1e6))n.dur=Math.min(4,c.dur);
    if(between(c.pitch,.25,4))n.pitch=c.pitch;
    cues.push(n);
  }
  return {op:'fx',cues,gain:m.gain};
}

function createPictureAudio({context,picture,pictureURL,output,directory,MessageChannelMain,now=()=>performance.now(),wall=()=>Date.now(),duck=()=>{},mochiVoices=()=>false,boostSound=()=>null}) {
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
  // The one picture that is open now, and only its own page.
  function shown(event) {
    const w=picture(), page=w&&!w.isDestroyed()?w.webContents:null, url=pictureURL();
    return !!page && !!url && event.sender===page && !page.isDestroyed() &&
      !!event.senderFrame && event.senderFrame===page.mainFrame && event.senderFrame.url===url ? page : null;
  }
  /** the song that plays now: down to this share of the host's level, for this long at most. 1 = back up now */
  function lower(s,level,ms) {
    const t=now();
    if(level===1&&!(t<s.lowered))return;
    s.lowered=t+ms;
    try {duck(level,ms);} catch {/* no website panel */}
    try {if(!s.sender.isDestroyed())s.sender.send('private-picture-sound-duck',level,ms);} catch {/* the desk is closing */}
  }
  function settle(s,value) {clearTimeout(s.timeout);s.ack?.(value);s.ack=null;}
  function reset(window,notify=true,note='Show sounds stopped.') {
    const s=armed;
    if (!s || window && s.window!==window)return;
    armed=null;lower(s,1,0);clearInterval(s.check);settle(s,fail(note));
    if (s.port) {
      try {s.port.postMessage({op:'off'});} catch {}
      try {s.port.close();} catch {}
    }
    if (!notify)return;
    try {
      if (!s.sender.isDestroyed() && s.sender.mainFrame===s.senderFrame &&
          s.senderFrame.url.split('#')[0]===s.url) s.sender.send('private-picture-sound-off');
    } catch {}
  }
  function trusted(s) {
    if (!s || s!==armed)return false;
    try {
      const b=board(s), page=speaker();
      if (b?.window===s.window && b.owner===s.owner && page===s.page && page.mainFrame===s.destination)return true;
    } catch {}
    reset();return false;
  }
  function silence(s) {
    s.source=null;s.boostUntil=0;s.musicAt=0;lower(s,1,0);
    try {s.port?.postMessage({op:'silence'});} catch {}
  }
  /** the picture closed, reloaded or stopped answering */
  function pictureGone(page) {
    if(armed&&armed.source&&(!page||page===armed.source))silence(armed);
  }
  function watch(s) {
    if(!trusted(s))return;
    let page=null;
    if(s.source){const w=picture();page=w&&!w.isDestroyed()?w.webContents:null;if(page!==s.source)return silence(s);}
    if(s.boostUntil>now()+600)lower(s,.25,Math.min(5000,s.boostUntil-now()));      // the song stays down under a long boost video
    if(s.musicAt&&now()-s.musicAt>MUSIC){s.musicAt=0;s.port?.postMessage({op:'music',on:false});}
  }
  async function arm(event,b) {
    const page=speaker();
    if (!page || !b.window.isVisible() || b.window.isMinimized() || !b.window.isFocused())
      return fail('Open the controls and press Sound on.');
    if (armed)return armed.ready;
    const s=armed={window:b.window,owner:b.owner,url:b.url,sender:event.sender,senderFrame:event.senderFrame,
      page,destination:page.mainFrame,level:.48,warm:false,source:null,musicAt:0,last:new Map(),times:[],squeaks:[],lowered:0};
    s.ready=new Promise(resolve=>{s.ack=resolve;});
    s.timeout=setTimeout(()=>{if (s===armed)reset(null,true,'The show sounds did not start. Press Sound on again.');},8000);
    s.check=setInterval(()=>watch(s),500);
    s.check.unref?.();
    let sounds;
    try {
      const dir=directory;if(!dir)throw Error('none');
      sounds=Object.fromEntries(await Promise.all(Object.keys(FILES).map(async n=>[n,await soundFile(dir,n)])));
    } catch {if(s===armed)reset(null,false,'A show sound file is missing or changed.');return s.ready;}
    if (!trusted(s))return s.ready;
    const {port1,port2}=new MessageChannelMain();
    s.port=port1;
    port1.on('close',()=>{if (armed===s)reset();});
    port1.on('message',({data})=>{
      if (!trusted(s))return;
      if (data==='ready' && !s.warm) {s.warm=true;settle(s,ok());}
      else if (data==='error')reset(null,true,'The show sounds could not play.');
    });
    port1.start();
    page.postMessage('private-picture-output',{sounds,gain:s.level},[port2]);
    return s.ready;
  }
  async function request(event,op,gain) {
    try {
      const b=board(event);
      if (!b)return fail();
      if (armed)trusted(armed);
      if (op==='arm')return await arm(event,b);
      if (op==='off'){reset(b.window,false);return ok();}
      if (op!=='level' || !between(gain,0,1))return fail('Choose a volume from 0 to 100%.');
      const s=armed;
      if (!s || s.senderFrame!==event.senderFrame)return fail();
      s.level=gain;s.port?.postMessage({op:'level',gain});
      return ok();
    } catch {reset();return fail();}
  }
  /** one cue from the picture. true = handed to the speaker */
  function cue(event,m) {
    try {
      const page=shown(event), s=armed;
      if(!page||!s||!s.warm||!trusted(s))return false;
      const c=readCue(m);
      if(!c)return false;
      if(c.op==='stop'||c.op==='music'&&!c.on){
        if(c.op==='music')s.musicAt=0;
        else for(const n of s.last.keys())if(n===c.name||c.name==='gold'&&n.startsWith('gold-'))s.last.delete(n);
        if(c.name==='gold'||c.name==='gold-wait')lower(s,1,0);
        s.port.postMessage(c);return true;
      }
      // Both clocks are this computer's. A cue that waited behind a stall belongs to a moment that has passed.
      const age=wall()-m.at;
      if(!between(age,-50,LATE))return false;
      const t=now();
      // The host's own boost video: its sound file is read once, then only started and stopped.
      if(c.op==='boost'){
        const b=boostSound();s.boostUntil=0;
        if(!c.on||!b){lower(s,1,0);s.port.postMessage({op:'stop',name:'boost'});return !c.on;}
        const start=()=>{if(armed!==s||!s.boostUntil)return;s.port.postMessage({op:'boost',from:Math.min(b.secs,c.from+Math.max(0,now()-t)/1000)});};
        s.source=page;s.boostUntil=t+Math.max(0,b.secs-c.from)*1000;lower(s,.25,Math.min(5000,s.boostUntil-t));
        if(s.boostKey===b.key){start();return true;}
        fs.readFile(b.file).then(x=>{if(armed!==s||x.length>4e6)return;s.boostKey=b.key;s.port.postMessage({op:'boost-load',bytes:x.buffer.slice(x.byteOffset,x.byteOffset+x.length)});start();}).catch(()=>{});
        return true;
      }
      if(c.op==='music'){
        s.source=page;
        const fresh=!s.musicAt;s.musicAt=t;
        if(fresh)s.port.postMessage(c);
        return true;
      }
      if(!s.level)return false;
      if(c.op==='win'){
        if(t-(s.last.get('win')??-Infinity)<BIG)return false;
        s.last.set('win',t);s.source=page;lower(s,.6,3500);return true;
      }
      if(c.name==='squeak'){
        // However many Mochis are squeezed: one small squeak at a time, a few in ten seconds. The Mochi voices have their own.
        s.squeaks=s.squeaks.filter(x=>t-x<10000);
        if(mochiVoices()||s.squeaks.length>=SQUEAKS||t-(s.squeaks.at(-1)??-Infinity)<SQUEAK)return false;
        s.squeaks.push(t);c.gain=Math.min(.2,c.gain);
      }
      s.times=s.times.filter(x=>t-x<1000);
      const big=typeof c.name==='string'&&/^gold-/.test(c.name);
      if(!big&&(s.times.length>=PER_SECOND||s.times.filter(x=>t-x<250).length>=BURST))return false;
      if(c.op==='play'){
        if(t-(s.last.get(c.name)??-Infinity)<(big?BIG:GAP))return false;
        s.last.set(c.name,t);
      }
      s.times.push(t);s.source=page;
      if(c.name==='gold-wait')lower(s,.6,12500);
      else if(c.name==='gold-rise')lower(s,.3,Math.round(c.len*1000)+4300);
      else if(c.name==='gold-land')lower(s,.3,4300);
      s.port.postMessage(c);return true;
    } catch {reset();return false;}
  }
  return {request,cue,reset,pictureGone};
}
module.exports={createPictureAudio,readCue,soundFile,FILES,PLAY,KINDS};
