'use strict';
// The only bridge between the window and the app. The page gets these functions and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

// The private controller is the only sound output. No method is exposed to
// its page and no device permission, network request or media URL is needed.
if (process.isMainFrame && process.argv.includes('--rv-private-stage-audio') &&
    location.protocol==='file:' && location.pathname.endsWith('/ui/index.html')) {
  // Independent sources, volume nodes and decoded caches. A crowd reaction
  // cannot interrupt the host's sound pad or take over its controls.
  installOutput('private-stage-output',false);
  installOutput('private-mochi-output',true);
  installBurst();
  installOpening();
  installOpeningSong();
  installPicture();
}
// The session owns one decoded burst. No source starts while warming it.
function installBurst() {
  let close;
  ipcRenderer.on('private-pop-output',async(event,{buffer})=>{
    if (event.ports.length!==1)return;
    close?.();
    const port=event.ports[0];
    let context,pcm,source,volume,stopped=false,number=0,muted=false;
    function quiet() {
      if (!source)return;
      source.onended=null;
      try {source.stop();} catch {}
      source.disconnect();source=null;
    }
    function finish(failed=false) {
      if (stopped)return;
      stopped=true;quiet();volume?.disconnect();pcm=null;
      if (close===finish)close=null;
      if (failed) {try {port.postMessage('error');} catch {}}
      port.close();context?.close().catch(()=>{});
    }
    close=finish;
    port.addEventListener('close',()=>finish());
    port.onmessage=({data})=>{
      if (stopped)return;
      const {op,gain,seq}=data||{};
      if (op==='off')return finish();
      if (op==='quiet')return quiet();
      if (!pcm || !Number.isFinite(gain) || gain<0 || gain>1)return finish(true);
      if (op==='level') {
        muted=!gain;
        if (muted)quiet();
        volume.gain.setTargetAtTime(gain,context.currentTime,.012);return;
      }
      if (op!=='play' || !Number.isSafeInteger(seq) || seq<=number ||
          muted || !gain || context.state!=='running')return finish(true);
      try {
        number=seq;
        quiet();
        volume.gain.cancelScheduledValues(context.currentTime);
        volume.gain.setValueAtTime(gain,context.currentTime);
        const player=source=context.createBufferSource();
        player.buffer=pcm;player.connect(volume);
        player.onended=()=>{player.disconnect();if(source===player)source=null;};
        player.start();
        port.postMessage({op:'started',seq});
      } catch {finish(true);}
    };
    try {
      if (!buffer || buffer.byteLength>128*1024)return finish(true);
      context=new AudioContext({latencyHint:'interactive'});
      if(context.state!=='running')await context.resume();
      if(stopped)return;
      const decoded=await context.decodeAudioData(buffer);
      if(stopped)return;
      if (context.state!=='running' || !decoded?.length || decoded.duration<1 || decoded.duration>2 ||
          decoded.numberOfChannels>2)return finish(true);
      pcm=decoded;
      volume=context.createGain();
      volume.connect(context.destination);
      port.postMessage('ready');
    } catch {finish(true);}
  });
  window.addEventListener('pagehide',()=>close?.(),{once:true});
}
// Fixed, owner-only opening. Only the isolated controller can hear this
// port. Its deadline and heartbeat remain in force even during decode.
function installOpening(){
  let close;
  ipcRenderer.on('private-opening-output',async(event,{buffer,gain,end})=>{
    if(event.ports.length!==1)return;
    const port=event.ports[0],valid=g=>Number.isFinite(g)&&g>0&&g<=1;
    close?.();
    let ctx,mix,closed=false,level=gain,last=Date.now();
    const guard=setInterval(()=>{if(Date.now()-last>1800||Date.now()>=end)finish();},150);
    function finish(result='ended'){
      if(closed)return;
      closed=true;clearInterval(guard);
      try{mix?.disconnect();ctx?.close().catch(()=>{});}catch{}
      try{port.postMessage(result);port.close();}catch{}
      if(close===finish)close=null;
    }
    close=finish;
    port.onmessage=({data})=>{
      if(data?.stop||!valid(data?.gain))return finish();
      last=Date.now();level=data.gain;
      if(mix)mix.gain.setTargetAtTime(level,ctx.currentTime,.02);
    };
    port.addEventListener('close',()=>finish());
    try{
      if(!valid(gain)||buffer?.byteLength!==3601302||!Number.isFinite(end)||end<=last||end>last+3600000)return finish('error');
      ctx=new AudioContext({latencyHint:'interactive'});
      if(ctx.state!=='running')await ctx.resume();
      if(closed)return;
      const pcm=await ctx.decodeAudioData(buffer);
      if(closed)return;
      if(ctx.state!=='running'||!(pcm.duration>=149&&pcm.duration<=152)||pcm.numberOfChannels>2)return finish('error');
      // Same bar boundaries as v9-countdown-music. Loop the first bars
      // only when the countdown exceeds the lead-in. Never run past zero.
      const left=(end-Date.now())/1000-.045;
      if(left<=.08)return finish();
      const start=ctx.currentTime+.045,drop=106.88,a=.156,b=13.887;
      mix=ctx.createGain();mix.gain.value=level;mix.connect(ctx.destination);
      const fade=ctx.createGain();
      fade.connect(mix);fade.gain.setValueAtTime(0,start);
      fade.gain.linearRampToValueAtTime(1,start+Math.min(.15,left/3));
      fade.gain.setValueAtTime(1,start+left-Math.min(.35,left/3));
      fade.gain.linearRampToValueAtTime(0,start+left);
      const loops=left>drop?left-drop+a:0;
      if(loops>0){
        const intro=ctx.createBufferSource();
        intro.buffer=pcm;intro.loop=true;intro.loopStart=a;intro.loopEnd=b;
        intro.connect(fade);intro.start(start,b-loops%(b-a));intro.stop(start+loops);
      }
      const lastPart=ctx.createBufferSource();
      lastPart.buffer=pcm;lastPart.connect(fade);lastPart.onended=()=>finish();
      lastPart.start(start+loops,loops?a:drop-left,left-loops);
      port.postMessage('started');
    }catch{finish('error');}
  });
  window.addEventListener('pagehide',()=>close?.(),{once:true});
}
// The host's own countdown song. It comes in whole, plays once and is let go: nothing of it is kept here.
function installOpeningSong(){
  let close;
  ipcRenderer.on('private-opening-song-output',async(event,{buffer,gain,end,drop,from:hear})=>{
    if(event.ports.length!==1)return;
    const port=event.ports[0],valid=g=>Number.isFinite(g)&&g>=0&&g<=1;
    close?.(true);
    let ctx,mix,fade,src,closed=false,leaving=false,level=gain;
    function finish(result='ended'){
      if(closed)return;
      closed=true;
      try{src?.disconnect();mix?.disconnect();if(src)src.buffer=null;ctx?.close().catch(()=>{});}catch{}
      src=null;
      try{port.postMessage(result);port.close();}catch{}
      if(close===leave)close=null;
    }
    // Never a hard cut: 0.6 s down, then everything is released.
    function leave(){
      if(closed||leaving)return;
      if(!src)return finish();
      leaving=true;
      try{mix.gain.cancelScheduledValues(0);mix.gain.setTargetAtTime(0,ctx.currentTime,.13);}catch{return finish();}
      setTimeout(finish,600);
    }
    close=leave;
    port.onmessage=({data})=>{
      if(data?.stop||!valid(data?.gain))return leave();
      level=data.gain;
      if(mix&&!leaving)mix.gain.setTargetAtTime(level,ctx.currentTime,.03);
    };
    port.addEventListener('close',()=>leave());
    try{
      if(!valid(gain)||!(buffer?.byteLength>0)||!Number.isFinite(end)||end<=Date.now())return finish('error');
      ctx=new AudioContext({latencyHint:'playback',sampleRate:44100});
      if(ctx.state!=='running')await ctx.resume();
      if(closed)return;
      const pcm=await ctx.decodeAudioData(buffer);
      if(closed||leaving)return;
      if(!(pcm.duration>0))return finish('error');
      let peak=0;
      for(let c=0;c<Math.min(2,pcm.numberOfChannels);c++){const x=pcm.getChannelData(c);for(let i=0;i<x.length;i+=7)if(x[i]>peak)peak=x[i];else if(-x[i]>peak)peak=-x[i];}
      if(peak<.002)return finish('silent');
      const left=(end-Date.now())/1000-.045;
      if(left<=.1)return finish();
      const start=ctx.currentTime+.045,zero=start+left,len=pcm.duration,hit=Number.isFinite(drop)&&drop>=0&&drop<=len;
      // With a drop time that moment lands on the zero. A countdown longer than the song goes round it again.
      // Listen (the desk's short try-out) starts at its own moment and is over at the end time, drop or not.
      const tryOut=Number.isFinite(hear)&&hear>=0&&hear<len;
      const from=tryOut?hear:hit?((drop-left)%len+len)%len:0,down=tryOut?zero-1.2:hit?zero+1.2:zero-Math.min(4,left/2),out=hit&&!tryOut?zero+4.6:zero;
      mix=ctx.createGain();mix.gain.value=level;mix.connect(ctx.destination);
      fade=ctx.createGain();fade.connect(mix);
      fade.gain.setValueAtTime(0,start);fade.gain.linearRampToValueAtTime(1,start+Math.min(.4,left/4));
      fade.gain.setValueAtTime(1,down);fade.gain.linearRampToValueAtTime(0,out);
      src=ctx.createBufferSource();src.buffer=pcm;src.loop=true;src.connect(fade);src.onended=()=>finish();
      src.start(start,from);src.stop(out+.05);
      port.postMessage('started');
    }catch{finish('error');}
  });
  window.addEventListener('pagehide',()=>close?.(),{once:true});
}
// The picture's show sounds (core/private-picture-audio.js): Golden Buzzer, card music, boss music, gifts, fights and the
// timer. The picture window is muted and only sends cues. Several sounds may overlap here; the pads have their own voice.
function installPicture(){
  let close;
  ipcRenderer.on('private-picture-output',async(event,{sounds,gain})=>{
    if(event.ports.length!==1)return;
    close?.();
    const port=event.ports[0],pcm={},live=new Set(),groups=new Map(),synth=maskSounds();
    const good=g=>Number.isFinite(g)&&g>=0&&g<=1;
    let ctx,master,press,fader,roar,roarEnd=0,theme=null,wanted=false,closed=false,boostReady=null,boostTurn=0;
    // Hearing is not linear: the same curve as the Mochi fader, silent at 0 and full at 100.
    const loud=v=>Math.sqrt(v);
    function finish(failed=false){
      if(closed)return;
      closed=true;wanted=false;
      if(close===finish)close=null;
      try{press?.disconnect();fader?.disconnect();ctx?.close().catch(()=>{});}catch{}
      live.clear();groups.clear();for(const k in pcm)delete pcm[k];
      try{if(failed)port.postMessage('error');port.close();}catch{}
    }
    close=finish;
    port.addEventListener('close',()=>finish());
    const node=v=>{const g=ctx.createGain();g.gain.value=v;return g;};
    /** everything of one name goes through one small mixer, so it can leave together */
    function group(name){
      const bus=node(1);bus.connect(master);
      const set=groups.get(name)||new Set();set.add(bus);groups.set(name,set);
      return bus;
    }
    function leave(name,seconds=.25){
      const set=groups.get(name);if(!set)return;
      groups.delete(name);
      for(const bus of set){bus.gain.setTargetAtTime(0,ctx.currentTime,seconds/4);setTimeout(()=>{try{bus.disconnect();}catch{}},seconds*1000+200);}
    }
    function voice(bus,name,{gain=1,rate=1,at=0,from=0,dur=0,pan=0}={}){
      const buffer=typeof name==='string'?pcm[name]:name;
      if(!buffer||live.size>=48)return null;
      const s=ctx.createBufferSource(),v=node(gain),p=ctx.createStereoPanner();
      s.buffer=buffer;s.playbackRate.value=rate;p.pan.value=pan;s.connect(v);v.connect(p);p.connect(bus);
      s.onended=()=>{live.delete(s);p.disconnect();};live.add(s);
      const t=ctx.currentTime+.005+at;
      s.start(t,from);if(dur)s.stop(t+dur);
      return s;
    }
    /** a brass section made here: three slightly different saws to a note, and a mute that opens */
    function brass(bus,notes,at,len,gain,swell=1){
      const t=ctx.currentTime+.005+at,f=ctx.createBiquadFilter(),g=node(0);
      f.type='lowpass';f.Q.value=.8;f.frequency.setValueAtTime(900,t);f.frequency.exponentialRampToValueAtTime(3600,t+.05);f.frequency.exponentialRampToValueAtTime(swell>1?6400:1700,t+len);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.018);g.gain.linearRampToValueAtTime(gain*swell,t+Math.max(.03,len-.05));g.gain.linearRampToValueAtTime(0,t+len);
      f.connect(g);g.connect(bus);
      for(const hz of notes)for(const cents of [-7,0,8]){
        const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=hz;o.detune.value=cents;o.connect(f);o.start(t);o.stop(t+len+.02);
      }
    }
    // The host pressed and the website has not answered yet: a drum roll that promises nothing. It ends by itself.
    function roll(gain){
      leave('gold-wait',.05);
      const drum=pcm.drumroll;if(!drum)return;
      const bus=group('gold-wait'),t=ctx.currentTime+.005,S=12,step=1.4;
      bus.gain.setValueAtTime(0,t);bus.gain.linearRampToValueAtTime(.42*gain,t+.08);bus.gain.linearRampToValueAtTime(.62*gain,t+4);
      bus.gain.setValueAtTime(.62*gain,t+S-1.5);bus.gain.linearRampToValueAtTime(0,t+S);
      // The file dies away after two seconds. Only its steady part is used, each piece under the end of the one before.
      for(let at=0;at<S;at+=step){
        const v=node(0),len=Math.min(step+.5,S-at);v.connect(bus);
        v.gain.setValueAtTime(at?0:1,t+at);v.gain.linearRampToValueAtTime(1,t+at+.5);v.gain.setValueAtTime(1,t+at+Math.max(.5,len-.5));v.gain.linearRampToValueAtTime(0,t+at+Math.max(.6,len));
        voice(v,'drumroll',{at,from:at?.15:0,dur:len});
      }
      setTimeout(()=>{try{bus.disconnect();groups.get('gold-wait')?.delete(bus);}catch{}},(S+1)*1000);
    }
    // One soft rubber chirp, the same pitch line as the Mochi's own (js/mochi/live.js).
    let chirp=null;
    function squeak(gain){
      if(!chirp){
        const n=Math.ceil(.161*ctx.sampleRate),d=(chirp=ctx.createBuffer(1,n,ctx.sampleRate)).getChannelData(0),ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
        let p=0;
        for(let i=0;i<n;i++){const u=i/n;p+=2*Math.PI*(764+684*Math.exp(-((u-.32)**2)/.063)+88*u+24*Math.sin(u*22))/ctx.sampleRate;
          d[i]=ease(u/.07)*ease((1-u)/.51)*(1-.46*u)*(.81*Math.sin(p)+.135*Math.sin(2*p+.3)+.042*Math.sin(3*p));}
      }
      leave('squeak',.03);voice(group('squeak'),chirp,{gain});
    }
    // The press of the Golden Buzzer: trumpets at once, a roll under them, and one swell that arrives with the card.
    function rise(gain,len){
      if(len<.3)return;
      leave('gold',.1);leave('gold-wait',.3);
      const bus=group('gold'),step=Math.min(.21,len/6),k=.13*gain;
      brass(bus,[392,523.25],0,step*.8,k);brass(bus,[392,523.25],step,step*.8,k*1.05);brass(bus,[523.25,659.25],step*2,step*.8,k*1.1);
      brass(bus,[392,523.25,659.25,783.99],step*3,len-step*3,k*.8,1.5);
      voice(bus,'drumroll',{gain:.7*gain,dur:len});
      voice(bus,'revcym',{gain:1.5*gain,from:Math.max(0,2.38-len),at:Math.max(0,len-2.38)});
    }
    // The landing: the hit, the chord, and the whole crowd for the length of the moment.
    function land(gain){
      leave('gold',.12);leave('gold-wait',.3);
      const bus=group('gold'),t=ctx.currentTime+.005,S=11,main=node(0);
      voice(bus,'impact',{gain:.95*gain});voice(bus,'gold',{gain:1.5*gain,from:2.78});
      brass(bus,[261.63,392,523.25,659.25,783.99,1046.5],0,2.3,.1*gain);
      main.gain.setValueAtTime(.0001,t);main.gain.linearRampToValueAtTime(.95*gain,t+.12);main.gain.setValueAtTime(.95*gain,t+S-4.2);main.gain.linearRampToValueAtTime(0,t+S-.2);
      main.connect(bus);
      const a=pcm.applause;
      if(a)for(let i=0;i<10;i++){const at=i*Math.max(.8,a.duration*.62);if(at>S-2)break;voice(main,'applause',{at,gain:.8,rate:i%2?.94:1.03,pan:i%2?.45:-.45,dur:S-at});}
      for(const [at,g,rate,pan] of [[0,.95,1,-.3],[.35,.7,.88,.4],[3.1,.75,1.06,.1],[5.6,.5,.93,-.4]])voice(main,'cheer',{at,gain:g,rate,pan});
      voice(main,'yee',{at:.5,gain:.75});voice(main,'yee',{at:3.9,gain:.5,rate:1.08,pan:.4});
      for(const [hz,q,vol,pan] of [[520,.7,.9,-.5],[980,.9,.55,.5]]){
        const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),v=node(0),p=ctx.createStereoPanner();
        s.buffer=roar;s.loop=true;s.loopEnd=roarEnd;p.pan.value=pan;
        f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(hz*.7,t);f.frequency.linearRampToValueAtTime(hz*1.25,t+.9);f.frequency.linearRampToValueAtTime(hz,t+S);
        v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(vol,t+.7);v.gain.setValueAtTime(vol,t+3);v.gain.linearRampToValueAtTime(vol*.45,t+S-2);v.gain.linearRampToValueAtTime(0,t+S-.2);
        s.connect(f);f.connect(v);v.connect(p);p.connect(main);s.start(t);s.stop(t+S);
      }
      setTimeout(()=>{try{bus.disconnect();groups.get('gold')?.delete(bus);}catch{}},(S+1)*1000);
    }
    function chime(gain){
      const bus=group('chime'),t=ctx.currentTime+.005;
      for(const [hz,d] of [[880,0],[1320,.09]]){
        const o=ctx.createOscillator(),g=node(0);o.type='triangle';o.frequency.value=hz;
        g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.18*gain,t+d+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d+.35);
        o.connect(g);g.connect(bus);o.start(t+d);o.stop(t+d+.4);
      }
      setTimeout(()=>{try{bus.disconnect();groups.get('chime')?.delete(bus);}catch{}},900);
    }
    // "Mortis Rex" under a boss fight: the same start, level, bar lines and fades as js/v9/boss-music.js.
    function music(on){
      wanted=on;
      if(!on){
        if(!theme)return;
        const {bus,timer,parts}=theme;theme=null;clearTimeout(timer);
        const t=ctx.currentTime;
        bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(0,t,.25);
        for(const s of parts)try{s.stop(t+1.1);}catch{}
        setTimeout(()=>{try{bus.disconnect();}catch{}},1300);
        return;
      }
      if(theme||!pcm.boss||closed)return;
      const bus=node(0),mine=theme={bus,timer:0,parts:[]},t0=ctx.currentTime+.03,A=68.271,B=126.649,X=.12;
      bus.connect(master);bus.gain.setValueAtTime(0,t0);bus.gain.linearRampToValueAtTime(.72,t0+.6);
      const curve=up=>Float32Array.from({length:64},(_,i)=>up?Math.sin(Math.PI/2*i/63):Math.cos(Math.PI/2*i/63));
      function part(k,at){
        if(theme!==mine||closed)return;
        const from=k?A-X/2:.35,dur=B+X/2-from,s=ctx.createBufferSource(),g=node(1);
        s.buffer=pcm.boss;s.connect(g);g.connect(bus);
        if(k)g.gain.setValueCurveAtTime(curve(true),at,X);
        g.gain.setValueCurveAtTime(curve(false),at+dur-X,X);
        s.start(at,from,dur);s.onended=()=>{g.disconnect();mine.parts=mine.parts.filter(x=>x!==s);};mine.parts.push(s);
        const next=at+dur-X;
        mine.timer=setTimeout(()=>part(k+1,next),Math.max(0,(next-ctx.currentTime-10)*1000));
      }
      part(0,t0);
    }
    port.onmessage=({data})=>{
      if(closed)return;
      const {op}=data||{};
      if(op==='off')return finish();
      if(op==='level'&&good(data.gain))gain=data.gain;
      if(!master){if(op==='music')wanted=data.on===true;return;}
      try{
        if(op==='level'){if(good(data.gain))fader.gain.setTargetAtTime(loud(data.gain),ctx.currentTime,.012);return;}
        // The host's own boost video (Dec 26): decoded once, started where the picture is.
        if(op==='boost-load'){delete pcm.boost;boostReady=ctx.decodeAudioData(data.bytes).then(b=>{if(!closed&&b.duration<62)pcm.boost=b;}).catch(()=>{});return;}
        if(op==='boost'){
          const asked=ctx.currentTime,turn=++boostTurn;leave('boost',.05);
          Promise.resolve(boostReady).then(()=>{if(closed||turn!==boostTurn||!pcm.boost)return;const from=data.from+ctx.currentTime-asked;if(from<pcm.boost.duration-.05)voice(group('boost'),'boost',{from,gain:.9});});
          return;
        }
        if(op==='silence'||op==='stop'&&data.name==='boost')boostTurn++;
        if(op==='silence'){music(false);for(const name of [...groups.keys()])leave(name);return;}
        if(op==='stop'){if(data.name==='gold')leave('gold-wait');return leave(data.name,data.name==='gold-wait'?.9:.25);}
        if(op==='music'){if(data.on&&ctx.state!=='running')ctx.resume().catch(()=>{});return music(data.on===true);}
        // A sound device that went to sleep is woken for the next cue. This one belongs to a moment that has passed.
        if(ctx.state!=='running'){ctx.resume().catch(()=>{});return;}
        if(op==='fx'){const out=node(data.gain);out.connect(master);synth(ctx,out,data.cues,ctx.currentTime+.01);setTimeout(()=>out.disconnect(),8000);return;}
        if(op!=='play')return;
        const {name,gain:g,rate,len}=data;
        if(name==='gold-rise')rise(g,len);
        else if(name==='gold-land')land(g);
        else if(name==='chime')chime(g);
        else if(name==='gold-wait')roll(g);
        else if(name==='squeak')squeak(g);
        else {
          if(!pcm[name])return;
          leave(name,.05);                     // the same sound again replaces itself, except the hits, which overlap
          const hits=/^(?:boom|launch|spinup)/.test(name),bus=hits?master:group(name),s=voice(bus,name,{gain:g,rate});
          if(s&&!hits)s.addEventListener?.('ended',()=>{bus.disconnect();groups.get(name)?.delete(bus);});
        }
      }catch{finish(true);}
    };
    try{
      if(!good(gain)||!sounds||typeof sounds!=='object')return finish(true);
      ctx=new AudioContext({latencyHint:'interactive'});
      if(ctx.state!=='running')await ctx.resume();
      if(closed)return;
      const {boss,...short}=sounds;
      await Promise.all(Object.entries(short).map(async([name,bytes])=>{const b=await ctx.decodeAudioData(bytes);if(!b?.length||b.duration>9||b.numberOfChannels>2)throw 0;pcm[name]=b;}));
      if(closed)return;
      const n=ctx.sampleRate*3,d=(roar=ctx.createBuffer(1,n,ctx.sampleRate)).getChannelData(0);
      let low=0;for(let i=0;i<n;i++){low+=.09*((Math.random()*2-1)-low);d[i]=low*2.6;}
      for(let i=0;i<4000;i++)d[i]=d[i]*(i/4000)+d[n-4000+i]*(1-i/4000);
      roarEnd=(n-4000)/ctx.sampleRate;
      press=ctx.createDynamicsCompressor();press.threshold.value=-12;press.ratio.value=8;press.attack.value=.004;press.release.value=.2;
      // The fader comes after the press, so a quieter Sounds fader is really quieter.
      // A ceiling before the fader: untouched up to 0.7, then rounded, never over 0.97. The hit, the crowd and the brass
      // together came to 1.6 without it, and that crackles.
      const half=node(.5),ceiling=ctx.createWaveShaper(),curve=new Float32Array(2049);
      for(let i=0;i<2049;i++){const x=(i-1024)/512,a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.7?a:.7+.27*Math.tanh((a-.7)/.27));}
      ceiling.curve=curve;press.connect(half);half.connect(ceiling);
      fader=node(loud(gain));ceiling.connect(fader);fader.connect(ctx.destination);
      master=press;
      port.postMessage('ready');
      const song=await ctx.decodeAudioData(boss);
      if(closed||!(song.duration>127&&song.duration<131))return;
      pcm.boss=song;if(wanted)music(true);
    }catch{finish(true);}
  });
  window.addEventListener('pagehide',()=>close?.(),{once:true});
}
// The gift and fight sounds are made on the spot. This is mask/mask-sfx.js, line for line: this window cannot load the
// picture's files, and tests/night-picture-sound.test.cjs fails when the two are not the same.
function maskSounds(){
  const noiseOf = new WeakMap();
  function noise(ctx) {
    let b = noiseOf.get(ctx);
    if (b) return b;
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 22222;
    for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }      // the same noise every run
    noiseOf.set(ctx, b);
    return b;
  }
  function nz(ctx, at, len) { const n = ctx.createBufferSource(); n.buffer = noise(ctx); n.loop = true; n.start(at, (at * 0.37) % 1.5); n.stop(at + len + 0.05); return n; }
  const env = (g, at, pts) => { g.gain.setValueAtTime(0.0001, at); for (const [dt, v, exp] of pts) { if (exp) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), at + dt); else g.gain.linearRampToValueAtTime(v, at + dt); } };

  function one(ctx, out, c, at) {
    const k = Math.sqrt(Math.max(0.3, c.size || 1));
    if (c.kind === 'whoosh') {
      const len = Math.max(0.25, c.dur || 0.5), n = nz(ctx, at, len), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(420, at); f.frequency.exponentialRampToValueAtTime(2600, at + len);
      env(g, at, [[len * 0.75, 0.085 * k], [len, 0.0001]]);
      n.connect(f); f.connect(g); g.connect(out);
    } else if (c.kind === 'bang') {
      const n = nz(ctx, at, 0.3), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.setValueAtTime(2600, at); f.frequency.exponentialRampToValueAtTime(320, at + 0.2);
      env(g, at, [[0.004, 0.30 * k], [0.24, 0.0001, true]]);
      n.connect(f); f.connect(g); g.connect(out);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(175 / k, at); o.frequency.exponentialRampToValueAtTime(52 / k, at + 0.18);
      env(og, at, [[0.004, 0.36 * k], [0.22, 0.0001, true]]);
      o.connect(og); og.connect(out); o.start(at); o.stop(at + 0.3);
    } else if (c.kind === 'boom') {
      const len = 0.9 + 0.35 * k, o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(92, at); o.frequency.exponentialRampToValueAtTime(30, at + len * 0.8);
      env(og, at, [[0.008, Math.min(0.9, 0.55 * k)], [len, 0.0001, true]]);
      o.connect(og); og.connect(out); o.start(at); o.stop(at + len + 0.1);
      const n = nz(ctx, at, len), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.setValueAtTime(900, at); f.frequency.exponentialRampToValueAtTime(90, at + len * 0.7);
      env(g, at, [[0.006, Math.min(0.6, 0.34 * k)], [len * 0.8, 0.0001, true]]);
      n.connect(f); f.connect(g); g.connect(out);
    } else if (c.kind === 'charge') {
      const len = Math.max(0.3, c.dur || 1), n = nz(ctx, at, len), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(260, at); f.frequency.exponentialRampToValueAtTime(3400, at + len);
      env(g, at, [[len * 0.96, 0.075 * k], [len, 0.0001]]);
      n.connect(f); f.connect(g); g.connect(out);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(160, at); o.frequency.exponentialRampToValueAtTime(560, at + len);
      env(og, at, [[len * 0.96, 0.05 * k], [len, 0.0001]]);
      o.connect(og); og.connect(out); o.start(at); o.stop(at + len + 0.05);
    }
  }
  // V8: the puppet moves, the fight, the hand puppets. Cartoon sounds: wet and round for goo, a roar for fire, never a retch.
  function one8(ctx, out, c, at) {
    const k = Math.sqrt(Math.max(0.3, c.size || 1)), osc = (type, f0, f1, len, peak, a0 = 0.01) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len); env(g, at, [[a0, peak], [len, 0.0001, true]]); o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.05); return o; };
    const nzf = (type, f0, f1, q, len, pts) => { const n = nz(ctx, at, len), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), at + len); env(g, at, pts); n.connect(f); f.connect(g); g.connect(out); return f; };
    if (c.kind === 'goo') {            // a low gurgle: bubbles of pitch that rise, over a soft wet noise
      const len = Math.max(0.8, c.dur || 1.6);
      nzf('lowpass', 520, 300, 3, len, [[0.08, 0.10 * k], [len * 0.8, 0.07 * k], [len, 0.0001]]);
      for (let i = 0, t = 0.03; t < len - 0.1; i++, t += 0.085 + 0.06 * ((i * 7) % 5) / 5) { const o = ctx.createOscillator(), g = ctx.createGain(), f = 150 + 130 * ((i * 13) % 7) / 7; o.frequency.setValueAtTime(f, at + t); o.frequency.exponentialRampToValueAtTime(f * 2.2, at + t + 0.07); g.gain.setValueAtTime(0.0001, at + t); g.gain.linearRampToValueAtTime(0.11 * k, at + t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + t + 0.08); o.connect(g); g.connect(out); o.start(at + t); o.stop(at + t + 0.1); }
    } else if (c.kind === 'fire') {    // a roar that breathes
      const len = Math.max(0.8, c.dur || 2), f = nzf('bandpass', 380, 520, 0.7, len, [[0.12, 0.20 * k], [len * 0.7, 0.15 * k], [len, 0.0001]]);
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 7.3; lg.gain.value = 170; l.connect(lg); lg.connect(f.frequency); l.start(at); l.stop(at + len + 0.05);
      osc('sine', 70, 48, len, 0.12 * k, 0.15);
    } else if (c.kind === 'melt') { const len = Math.max(0.8, c.dur || 1.6); osc('sawtooth', 420, 70, len, 0.07 * k, 0.05); osc('sine', 300, 55, len, 0.12 * k, 0.05); nzf('lowpass', 900, 200, 2, len, [[0.1, 0.06 * k], [len, 0.0001]]); }
    else if (c.kind === 'pop') { osc('sine', 260, 880, 0.12, 0.30 * k, 0.005); nzf('highpass', 2500, 5000, 0.7, 0.1, [[0.004, 0.10 * k], [0.09, 0.0001, true]]); }
    else if (c.kind === 'crack') { nzf('highpass', 1800, 900, 0.8, 0.22, [[0.002, 0.42 * k], [0.05, 0.10 * k, true], [0.2, 0.0001, true]]); osc('square', 140, 60, 0.12, 0.10 * k, 0.002); }
    else if (c.kind === 'slurp') { const len = Math.max(0.2, c.dur || 0.5); nzf('bandpass', 300, 2400, 5, len, [[len * 0.9, 0.16 * k], [len, 0.0001]]); osc('sine', 180, 720, len, 0.08 * k, len * 0.5); }
    else if (c.kind === 'chomp') { osc('sine', 190, 60, 0.10, 0.40 * k, 0.003); nzf('lowpass', 1800, 400, 1, 0.09, [[0.002, 0.26 * k], [0.08, 0.0001, true]]); nzf('highpass', 3000, 2400, 1, 0.05, [[0.002, 0.10 * k], [0.04, 0.0001, true]]); }
    else if (c.kind === 'rise') { const len = Math.max(0.4, c.dur || 0.9), pt = c.pitch > 0 ? c.pitch : 1; osc('triangle', 220 * pt, 880 * pt, len, 0.09 * k, len * 0.8); osc('sine', 330 * pt, 1320 * pt, len, 0.06 * k, len * 0.8); nzf('bandpass', 600, 5200, 1.5, len, [[len * 0.92, 0.06 * k], [len, 0.0001]]); }
    else if (c.kind === 'ping') { const pt = c.pitch > 0 ? c.pitch : 1; osc('sine', 1560 * pt, 1480 * pt, 0.35, 0.16 * k, 0.003); osc('sine', 2340 * pt, 2300 * pt, 0.22, 0.07 * k, 0.003); }
    else if (c.kind === 'laser') { const len = Math.max(0.2, c.dur || 0.45); osc('sawtooth', 1500, 240, len, 0.09 * k, 0.005); osc('square', 760, 120, len, 0.05 * k, 0.005); }
    else if (c.kind === 'scream') { const len = Math.max(0.5, c.dur || 0.9); for (const m of [1, 1.51, 2.02]) osc('sawtooth', 330 * m, 190 * m, len, 0.07 * k, 0.04); nzf('bandpass', 1400, 700, 1.2, len, [[0.05, 0.16 * k], [len, 0.0001]]); }
    else if (c.kind === 'glass') { for (let i = 0; i < 9; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), t = i * 0.035, f = 1700 + 2900 * ((i * 37) % 11) / 11; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at + t); g.gain.linearRampToValueAtTime(0.09 * k, at + t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + t + 0.4); o.connect(g); g.connect(out); o.start(at + t); o.stop(at + t + 0.45); } nzf('highpass', 4000, 2500, 0.7, 0.3, [[0.003, 0.22 * k], [0.28, 0.0001, true]]); }
    else if (c.kind === 'laugh') { osc('sawtooth', 210, 150, 0.17, 0.13 * k, 0.02); osc('sine', 105, 80, 0.17, 0.16 * k, 0.02); }
    else if (c.kind === 'whine') {     // V9: the hyper beam charging, a quarter second of it; `size` 0.6 .. 1.4 = how far the charge is (it gets higher and louder)
      const len = Math.max(0.15, c.dur || 0.3), p = Math.min(1, Math.max(0, ((c.size || 1) - 0.6) / 0.8)), f0 = 150 * Math.pow(2, 2.4 * p);
      osc('sawtooth', f0, f0 * 1.19, len, 0.07 * (0.6 + p), len * 0.4); osc('sine', f0 * 2.01, f0 * 2.4, len, 0.06 * (0.6 + p), len * 0.4); osc('square', f0 * 0.5, f0 * 0.59, len, 0.035, len * 0.4);
      nzf('bandpass', 900 + 2600 * p, 1200 + 3400 * p, 6, len, [[len * 0.5, 0.05 + 0.07 * p], [len, 0.0001]]);
    }
    else if (c.kind === 'hyper') {     // V9: the hyper beam: a tearing roar that falls, a sub drop under it, a wide burst of air
      const len = Math.max(0.5, c.dur || 0.9);
      for (const m of [1, 1.5, 2.01, 3.02]) osc('sawtooth', 520 * m, 70 * m, len, 0.085 * k / Math.sqrt(m), 0.01);
      osc('sine', 120, 28, len * 1.2, 0.5 * k, 0.01); osc('square', 260, 45, len * 0.8, 0.08 * k, 0.005);
      nzf('bandpass', 2600, 300, 0.6, len, [[0.01, 0.34 * k], [len * 0.6, 0.16 * k], [len, 0.0001]]); nzf('highpass', 5000, 2500, 0.7, len * 0.5, [[0.005, 0.12 * k], [len * 0.5, 0.0001, true]]);
    }
    else if (c.kind === 'swat') {      // V9: a hand knocks a missile away: a hard dry crack, a short pitched thwack under it, a bright tick on top
      nzf('highpass', 2400, 1200, 0.9, 0.09, [[0.0015, 0.46 * k], [0.03, 0.12 * k, true], [0.085, 0.0001, true]]);
      osc('triangle', 640, 150, 0.13, 0.42 * k, 0.002); osc('sine', 300, 70, 0.16, 0.30 * k, 0.003);
      osc('sine', 2100, 1700, 0.07, 0.10 * k, 0.002);
    }
    else if (c.kind === 'poof') { nzf('bandpass', 900, 3200, 0.8, 0.3, [[0.02, 0.16 * k], [0.28, 0.0001, true]]); osc('sine', 520, 1040, 0.18, 0.06 * k, 0.01); }
    else return false;
    return true;
  }
  function schedule(ctx, destination, cues, t0, { volume = 1 } = {}) {
    const master = ctx.createGain();
    master.gain.value = 0.34 * volume;                         // under the music: the loudest boom peaks about 6 dB below full scale
    master.connect(destination);
    // a salvo that lands together is ONE loud moment, not fourteen stacked bangs: each sound is turned down by how many of its kind start with it
    for (const c of cues) {
      let n = 0;
      for (const d of cues) if (d.kind === c.kind && Math.abs(d.t - c.t) < 0.07) n++;
      const g = ctx.createGain(); g.gain.value = 1 / Math.pow(n, 0.85); g.connect(master);
      const at = Math.max(ctx.currentTime, t0 + c.t);
      if (!one8(ctx, g, c, at)) one(ctx, g, c, at);
    }
    return master;
  }
  return schedule;
}
function installOutput(channel,mochi) {
  let context, playing;
  const cache = new Map();
  // Hearing is not linear. At the usual 35 percent the Mochis sat some 10 dB
  // under a talking host. Their fader now follows the ear, silent at 0, full at 100.
  const loud=value=>mochi?Math.sqrt(value):value;
  ipcRenderer.on(channel,async (event,{id,buffer,gain,revision})=>{
    if (event.ports.length!==1) return;
    const port=event.ports[0];
    const valid=mochi ? /^(?:cheer|gold|pick[12]|squeeze|chat(?:[1-9]|10))$/.test(id) && /^[a-f0-9]{64}$/.test(revision)
      : /^[a-z0-9]{1,20}$/.test(id);
    if (!valid || !buffer || buffer.byteLength>(mochi?384:128)*1024 ||
        !Number.isFinite(gain) || gain<0 || gain>1) {
      port.postMessage('error');
      port.close();
      return;
    }
    playing?.();
    let source, volume, stopped=false;
    function finish(result='ended') {
      if (stopped) return;
      stopped=true;
      if (playing===finish) playing=null;
      if (source) {
        source.onended=null;
        try {source.stop();} catch {}
        source.disconnect();
      }
      volume?.disconnect();
      port.postMessage(result);
      port.close();
    }
    playing=finish;
    port.onmessage=({data})=>{
      if (data?.op==='stop') return finish();
      if (data?.op==='level' && Number.isFinite(data.gain) && data.gain>=0 && data.gain<=1) {
        gain=data.gain;
        volume?.gain.setTargetAtTime(loud(gain),context.currentTime,.012);
      }
    };
    port.addEventListener('close',()=>finish());
    try {
      if (!context || context.state==='closed') context=new AudioContext({latencyHint:'interactive'});
      if (context.state!=='running') await context.resume();
      if (stopped) return;
      const key=mochi ? revision : id;
      const pcm=cache.get(key) || await context.decodeAudioData(buffer);
      if (stopped) return;
      if (context.state!=='running' || !pcm?.length || pcm.duration>(mochi?8:6) || pcm.numberOfChannels>2) return finish('error');
      cache.delete(key);
      if (cache.size>=8) cache.delete(cache.keys().next().value);
      cache.set(key,pcm);
      volume=context.createGain();
      volume.gain.value=loud(gain);
      volume.connect(context.destination);
      source=context.createBufferSource();
      source.buffer=pcm;
      source.connect(volume);
      source.onended=()=>finish();
      source.start();
      port.postMessage('started');
    } catch {finish('error');}
  });
  window.addEventListener('pagehide',()=>{playing?.();cache.clear();context?.close().catch(()=>{});},{once:true});
}

contextBridge.exposeInMainWorld('liveLink', {
  getState: () => ipcRenderer.invoke('getState'),
  getSettings: () => ipcRenderer.invoke('getSettings'),
  pair: (code) => ipcRenderer.invoke('pair', String(code || '')),
  unpair: () => ipcRenderer.invoke('unpair'),
  retry: () => ipcRenderer.invoke('retry'),
  setManualRoom: (text) => ipcRenderer.invoke('setManualRoom', String(text || '')),
  setSetting: (key, value) => ipcRenderer.invoke('setSetting', String(key), value),
  open: (which) => ipcRenderer.invoke('open', String(which)),
  onState: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('state', f); return () => ipcRenderer.removeListener('state', f); },
  // 2.0: recording + review clips
  getShow: () => ipcRenderer.invoke('show:get'),
  onShow: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('show', f); return () => ipcRenderer.removeListener('show', f); },
  getPreview: () => ipcRenderer.invoke('show:preview'),
  listRecordings: () => ipcRenderer.invoke('show:list'),
  openRecording: (dir) => ipcRenderer.invoke('show:open', dir ? String(dir) : ''),
  deleteRecording: (dir) => ipcRenderer.invoke('show:delete', String(dir || '')),
  makeClips: (dir) => ipcRenderer.invoke('show:makeClips', String(dir || '')),
  stopRecording: () => ipcRenderer.invoke('show:stop'),
  startRecording: () => ipcRenderer.invoke('show:start'),
  chooseRecordFolder: () => ipcRenderer.invoke('show:chooseFolder'),
  // 2.0.3: "Clip that" moments
  markMoment: () => ipcRenderer.invoke('show:mark'),
  openMoments: (dir) => ipcRenderer.invoke('show:openMoments', String(dir || '')),
  // 2.0.5: in-app updates + the full-show file
  getUpdater: () => ipcRenderer.invoke('updater:get'),
  onUpdater: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('updater', f); return () => ipcRenderer.removeListener('updater', f); },
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  retryUpdate: () => ipcRenderer.invoke('updater:retry'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  makeFullShow: (dir) => ipcRenderer.invoke('show:makeFullShow', String(dir || '')),
  openFullShow: (dir) => ipcRenderer.invoke('show:openFullShow', String(dir || '')),
  // 2.0.7: "Not recording" -> ask TikTok for the video again now
  retryRecording: () => ipcRenderer.invoke('show:retryStream'),
  // 2.0.8: TikTok sign-in for the recorder, and the back-up recording of the stream window
  tiktokSignIn: () => ipcRenderer.invoke('tiktok:signin'),
  tiktokSignOut: () => ipcRenderer.invoke('tiktok:signout'),
  tiktokStatus: () => ipcRenderer.invoke('tiktok:get'),
  onTikTok: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('tiktok', f); return () => ipcRenderer.removeListener('tiktok', f); },
  captureSources: () => ipcRenderer.invoke('capture:sources'),
  captureNow: () => ipcRenderer.invoke('show:captureNow'),
  // 2.1.0: an alert when something breaks during a LIVE, and the pre-show check before a scheduled show
  onAlert: (cb) => { const f = (_e, a) => cb(a); ipcRenderer.on('alert', f); return () => ipcRenderer.removeListener('alert', f); },
  onPreshow: (cb) => { const f = (_e, a) => cb(a); ipcRenderer.on('preshow', f); return () => ipcRenderer.removeListener('preshow', f); },
  // 2.2.0: the VTuber card (Ryo, Melanie, the Mask)
  getVtuber: () => ipcRenderer.invoke('vtuber:get'),
  openVtuber: () => ipcRenderer.invoke('vtuber:open'),
  prepareVtuber: (op) => ipcRenderer.invoke('vtuber:setup', op),
  closeVtuber: () => ipcRenderer.invoke('vtuber:close'),
  onVtuber: (cb) => { const f = (_e, c) => cb(c); ipcRenderer.on('vtuber', f); return () => ipcRenderer.removeListener('vtuber', f); },
  // PHONE LINK: the phone camera card
  getPhone: () => ipcRenderer.invoke('phone:get'),
  togglePhone: () => ipcRenderer.invoke('phone:toggle'),
  copyPhoneObs: () => ipcRenderer.invoke('phone:copy-obs'),
  onPhone: (cb) => { const f = (_e, c) => cb(c); ipcRenderer.on('phone', f); return () => ipcRenderer.removeListener('phone', f); },
  // V8: the puppet show keys on the VTuber card
  setPuppetKey: (id, key) => ipcRenderer.invoke('puppet:setKey', String(id), String(key)),
  setPuppetPreset: (which) => ipcRenderer.invoke('puppet:preset', String(which)),
  setPuppetKeysOn: (on) => ipcRenderer.invoke('puppet:setEnabled', !!on),
});
