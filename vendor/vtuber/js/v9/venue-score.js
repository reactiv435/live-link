// The score for the three music rooms. All durations are seconds apart
// from the phrase and bar positions, which are derived from heard beats.
// Only DJ / PC music opens the show. A voice or an idle mic cannot do it.
(function(root) {
  'use strict';
  const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(x)?x:lo));
  const at=(x,a,b)=>{const q=clamp((x-a)/(b-a));return q*q*(3-2*q);};
  const glide=(a,b,dt,seconds)=>a+(b-a)*(-Math.expm1(-dt/seconds));
  const fraction=x=>x-Math.floor(x);
  const hash=n=>fraction(Math.sin(n*157.427+191.713)*43172.2139);
  const rgb=(a,b,v)=>[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v,a[2]+(b[2]-a[2])*v];
  const book={
    foundry3d:{seed:31,minimum:6.4,swell:.73,pace:122,arc:16,blow:1.4},
    echo3d:{seed:67,minimum:7.9,swell:.82,pace:114,arc:16,blow:1.85},
    willow3d:{seed:87,minimum:10.7,swell:.96,pace:89,arc:24,blow:3.25}
  };
  function create(id){
    const art=book[id]||book.foundry3d;
    const q={id,time:0,live:0,intensity:0,bass:0,mid:0,treble:0,beat:0,beatAt:0,
      swing:0,energy:0,low:0,peak:0,air:0,push:0,release:0,accent:0,
      high:0,vol:0,rise:0,heat:0,gift:0,arc:0,from:0,cut:1,scene:0,beatN:0,
      t:0,mode:'house',modeTime:0,pattern:0,bar:0,light:0,opening:0,special:0,
      seq:0,part:0,cool:.11,veil:1,bpm:art.pace,age:999,event:0,hero:0,rolling:0,
      fft:new Float32Array(32)};
    let time=0,quiet=3.5,run=0,phrase=0,first=true,tail=0,seq=0;
    let pre=-1e5,voiced=false,prevBass=.1,prev=.1,low=.1,tiny=.12,crest=.2,top=.15;
    let down=0,latch=0,hit=0,phase=0,peakT=-100,flashT=-100;
    let previous=-1,heard=-9,edge=0,seenPulse=0,change=-5,turn=-10,duck=1;
    let speed=0,hush=0,coolTarget=.14,prevMood=-1,armed=0,coastFor=0;
    const go=mode=>{if(q.mode!==mode){q.mode=mode;q.modeTime=0;}};
    function line(which){
      const old=q.scene;
      let chosen=(which+Math.floor(7*hash(art.seed+seq*83+phrase*17+q.event*7)))%7;
      while(chosen===old||chosen===previous)chosen=(chosen+3)%7;
      previous=old;q.from=old;q.scene=chosen;q.cut=0;
      const lunar=hash(art.seed+103*seq+31*phrase+7*q.event);
      // Swap entire photographed lighting passes locally across the room.
      // Changes come at phrase lines, never at the raw FFT sample rate.
      coolTarget=lunar<.34 ? .04 : lunar>.69 ? .97 : .29+.38*lunar;
      if(Math.abs(coolTarget-prevMood)<.16)coolTarget=prevMood>.49 ? .12 : .88;
      if(id==='willow3d')coolTarget=Math.min(.98,.12+run/278+.22*(lunar-.5));
      prevMood=coolTarget;
      change=time;
    }
    function strike(big,cued=false) {
      peakT=time;q.event++;q.age=0;
      const b=hash(seq*62+q.event*37+art.seed);
      if(big&&(cued||run>19&&time-turn>23.5)){
        q.special=1+((q.event+seq+Math.floor(b*3))%3);turn=time;
      }else q.special=0;
      go('chorus');line(3);
      if(id==='foundry3d'||cued)coolTarget=q.cool<.54 ? .92 : .055;
      else if(id==='echo3d')coolTarget=q.event%3===2 ? .88 : .095;
      latch=0;armed=0;
    }
    function frame(ms,a) {
      const dt=clamp(ms,0,.1);
      const input=a||{};
      // Hold a running phrase across a recognized local sound. Never
      // start a song, mark a beat or launch a drop from that sound. The
      // page gate clears on a song/source change, timeout or stop.
      const measured=input.music!==false&&clamp(input.level)>.014;
      const coasting=!measured&&input.coast===true&&voiced&&quiet===0&&coastFor<2.45;
      coastFor=measured?0:coastFor+dt;
      const sound=measured||coasting;
      const level=measured?clamp(input.level):coasting?q.vol*.968:0;
      const bass=measured?clamp(input.bass):coasting?q.bass*.947:0;
      const mid=measured?clamp(input.mids):coasting?q.mid*.954:0;
      const treble=measured?clamp(input.highs):coasting?q.treble*.946:0;
      const energy=level*.46+bass*.26+mid*.16+treble*.12;
      const tempo=Number(input.bpm);
      time+=dt;q.time=time;q.age=time-peakT;q.modeTime+=dt;
      if(sound){
        if(quiet>=3.2||first){
          ++seq;first=false;run=0;phase=0;phrase=0;
          tail=0;armed=0;previous=-1;seenPulse=0;edge=0;
          q.seq=seq;q.event=0;q.special=0;peakT=-500;q.age=500;
          q.beatN=0;q.beatAt=0;q.bpm=art.pace;prevMood=-1;
          down=hush=latch=hit=0;flashT=-100;pre=0;voiced=true;prev=energy;top=Math.max(.15,energy);
          tiny=low=Math.max(.045,energy);crest=Math.max(.2,energy);prevBass=bass;
          speed=0;line(1);go('intro');
        }
        quiet=0;run+=dt;
      }else {
        quiet+=dt;
        if(quiet>.43&&voiced){
          if(q.mode!=='outro'&&q.mode!=='house')go('outro');
          if(quiet>3.2){voiced=false;go('house');q.special=0;latch=0;armed=0;}
        }
      }
      if(sound && q.mode==='outro')go('verse');
      q.live=glide(q.live,sound?1:0,dt,sound ? .32 : 1.06);
      top=Math.max(energy,.12,top*Math.exp(-dt/7.1));
      low=glide(low,energy,dt,5.4);tiny=glide(tiny,energy,dt,.38);
      crest=glide(crest,energy,dt,energy>crest ? .29 : 4.6);
      const strength=clamp((tiny+.055)/(Math.max(crest,low)+.085));
      const beatRef=Math.max(.12,top);
      q.energy=glide(q.energy,clamp(energy/beatRef),dt,.18);
      q.bass=glide(q.bass,bass,dt,bass>q.bass ? .056 : .215);
      q.mid=glide(q.mid,mid,dt,mid>q.mid ? .085 : .32);
      q.treble=glide(q.treble,treble,dt,treble>q.treble ? .067 : .26);
      q.vol=glide(q.vol,level,dt,.13);
      const kick=measured?clamp(input.kick):0;
      const explicit=Number.isFinite(input.beatN)&&input.beatN!==pre&&input.beatN>0;
      const onset=kick>.32&&seenPulse<.32;
      const newBeat=measured&&time-heard>.206&&(explicit||onset);
      seenPulse=kick;pre=input.beatN;
      const confident=!coasting&&tempo>=54&&tempo<=204&&time-heard<2.55;
      if(confident)q.bpm=glide(q.bpm,tempo,dt,.37);
      if(newBeat){
        const span=time-heard;
        if(!confident&&span>.32&&span<1.02)q.bpm+=.3*(60/span-q.bpm);
        q.beatN++;q.beatAt=time;heard=time;
        edge=Math.max(edge,Math.max(kick,.54));
      }
      const phaseError=newBeat?Math.round(phase)-phase:0;
      if(newBeat)speed=phaseError*.72;
      speed=glide(speed,0,dt,.19);
      // Slew to the new tempo. A correction never reverses machinery or a beam.
      const forward=sound?dt*Math.max(.65,q.bpm/60+speed):0;
      // Reset the phrase at a new track. The fixtures retain their last
      // positions and flow forward instead of jumping to the zero angle.
      phase+=forward;q.swing+=forward;q.beat=fraction(phase);q.bar=Math.floor(phase/4);q.arc=fraction(phase/art.arc);
      const advancing=Math.floor(phase/art.arc);
      edge=Math.max(kick,edge*Math.exp(-dt/.188));
      q.accent=glide(q.accent,edge,dt,.068);
      const flux=coasting?0:clamp((energy-prev)*1.7+(bass-prevBass)*1.5+clamp(input.hit)*.26);
      prev=energy;prevBass=bass;
      hit=Math.max(flux,hit*Math.exp(-dt/.56));q.air=hit;
      if(measured){
        const strongBass=bass>Math.max(.22,low*.69);
        const light=tiny<low*.67&&time-peakT>3.12;
        const build=input.phase==='build'||input.phase==='silence'||input.riser>.48||
          (treble>.26&&bass<Math.max(.17,mid*.55)&&mid+treble>low*.91);
        down=light?down+dt:Math.max(0,down-1.7*dt);
        hush=build?hush+dt:Math.max(0,hush-.72*dt);
        if(hush>.84||down>.46)armed=2.78;
        else armed=Math.max(0,armed-dt);
        const lift=build?clamp(.23+hush*.16+clamp(input.riser)*.57):clamp(hush*.145);
        latch=Math.max(latch*Math.exp(-dt/1.05),lift);
        const downbeat=newBeat||(kick>.49&&time-heard<.23);
        const loud=strongBass&&energy>low*1.09&&energy>.165;
        const breakIn=armed>.01&&downbeat&&!build&&loud;
        const marked=input.drop===true&&energy>.13;
        const heavy=energy>Math.max(.34,low*1.23)&&downbeat&&hit>.42;
        // A loud individual kick earns a short sweep. Keep the larger
        // sequence available for an actual return of the band or a drop.
        if(heavy&&q.age>2.3&&!build&&time-flashT>2.95)flashT=time;
        // A silent private card has one authored downbeat. Its identity
        // can't be supplied by a page message or a live audio packet.
        const cued=root.RVStudioCue?.current()?.venue===input;
        if(cued?input.drop===true:run>2.05&&q.age>art.minimum&&(marked||breakIn)){
          strike(true,cued);
        }else if(q.age>3.25) {
          if(down>.72)go('breakdown');
          else if(hush>.89)go('build');
          else if(q.mode!=='intro'||run>4.25)go('verse');
        }
        // A steady track still receives composed changes on phrases. Keep
        // the occasional large peak tied to a real bass attack.
        if(advancing>phrase){
          phrase=advancing;
          if(time-change>3.32)line(q.mode==='breakdown'?1:0);
          if(phrase%3===2&&strength>.78&&time-peakT>art.minimum+5)tail=2.9;
        }
        if(tail>0&&!build&&armed<.01&&q.age>art.minimum&&(newBeat||onset)&&strongBass&&energy>=low*.97&&time-change>.28) {
          if(!cued&&q.age>28&&run>33)strike(true);
          else flashT=time;
          tail=0;
        }
      }else latch*=Math.exp(-dt/.41);
      tail=Math.max(0,tail-dt);
      q.rise=glide(q.rise,latch*q.live,dt,.25);
      const elapsed=time-flashT;
      q.light=at(elapsed,0,.15)*(1-at(elapsed,.21,1.59))*q.live;
      q.peak=at(q.age,0,.19)*(1-at(q.age,.34,art.blow+1.14))*q.live;
      q.release=at(q.age,.1,.9)*(1-at(q.age,1.57,5.26))*q.live;
      q.hero=q.special?at(q.age,.1,.61)*(1-at(q.age,2.28,5.42))*q.live:0;
      q.cut=at(time-change,0,art.swell*1.74);
      q.cool=glide(q.cool,voiced?coolTarget:(id==='willow3d'?q.cool:.16),dt,q.peak>.25 ? .86 : 2.12);
      if(input.events?.some(e=>e.type==='gift'))q.gift=1;
      else q.gift*=Math.exp(-dt/1.21);
      duck=glide(duck,input.artistCard ? .48 : 1,dt,.32);
      q.veil=duck;
      q.intensity=clamp((.36*q.live+.32*q.energy+.12*q.mid+.24*q.peak+.10*q.air+.14*q.rise+.105*q.light)*duck);
      q.t+=dt*(.157+q.intensity*(.71+.22*q.accent)+.35*q.peak);
      q.rolling+=dt*(.15+q.live*(.39+.32*q.bass+.15*q.mid)+q.peak*.33);
      for(let i=0;i<32;i++){
        const frequency=clamp(measured?(input.fft?.[i]??(i<9?bass:i<21?mid:treble)):coasting?q.fft[i]*.915:0);
        q.fft[i]=glide(q.fft[i],frequency,dt,frequency>q.fft[i] ? .068 : .25);
      }
      return q;
    }
    return {frame,state:q};
  }
  root.RVVenueScore={create,hash,at,fraction,rgb,clamp,glide};
})(typeof window==='object'?window:globalThis);
