// Made-up music for practice mode. Every note is worked out here, on this computer, from the few
// numbers below. No files, no website, no recorder. The app keeps this window muted, so nothing is heard
// until the app itself opens it for a practice song.
(function(root){
  'use strict';
  const LENGTH=30,RATE=22050;
  // Tempo, key (semitones from A), chord steps, lead steps, feel.
  const SONGS=[
    {bpm:112,key:0,chords:[0,-4,3,-2],lead:[0,3,7,10,7,3,12,7],swing:0,air:.5},
    {bpm:92,key:5,chords:[0,5,-4,-5],lead:[12,7,3,7,10,5,3,0],swing:.12,air:.8},
    {bpm:126,key:-2,chords:[0,3,-2,5],lead:[0,12,7,12,3,12,10,7],swing:0,air:.35},
    {bpm:84,key:3,chords:[0,-2,-4,-5],lead:[7,3,0,3,7,10,12,10],swing:.16,air:.9},
    {bpm:104,key:-4,chords:[0,-5,-4,3],lead:[0,7,3,10,7,12,10,3],swing:.06,air:.6},
  ];
  // Sine and decay from tables: a song takes a moment to write, not seconds.
  const N=8192,TAU=6.283185307,WAVE=new Float32Array(N),FALL=new Float32Array(4096);
  for(let i=0;i<N;i++)WAVE[i]=Math.sin(TAU*i/N);
  for(let i=0;i<4096;i++)FALL[i]=Math.exp(-i/256);
  const sin=x=>WAVE[(x*(N/TAU))&(N-1)],exp=x=>FALL[Math.min(4095,(-x*256)|0)];
  const hz=n=>110*Math.pow(2,n/12);
  // Stops for breath after every beat, so the desk stays quick while a song is written.
  function* write(index,rate){
    const s=SONGS[((index|0)%SONGS.length+SONGS.length)%SONGS.length],shift=Math.floor(Math.max(0,index|0)/SONGS.length)*2;
    const out=new Float32Array(LENGTH*rate),beat=60/s.bpm,root=s.key+shift;
    let seed=9301+(index|0)*733;const noise=()=>{seed=(seed*16807)%2147483647;return seed/1073741823.5-1;};
    const add=(at,len,fn)=>{
      const a=Math.max(0,Math.round(at*rate)),n=Math.min(out.length-a,Math.round(len*rate));
      for(let i=0;i<n;i++)out[a+i]+=fn(i/rate,1-i/n);
    };
    const minor=[0,3,7];
    for(let bar=0;bar*4*beat<LENGTH;bar++){
      const t0=bar*4*beat,ch=root+s.chords[bar%4],full=bar>=2,lift=bar%8>=4;
      // A warm chord, three soft voices.
      for(const m of minor){
        const w=6.28318*hz(ch+12+m);
        add(t0,4*beat*1.02,(t,k)=>.052*s.air*Math.min(1,t*5)*Math.min(1,k*6)*(sin(w*t)+.45*sin(w*1.004*t)+.2*sin(2*w*t)));
      }
      for(let q=0;q<4;q++){
        const t=t0+q*beat;
        if(full)add(t,.34,(x,k)=>.62*k*k*sin(6.28318*(46*x+3.1*(1-exp(-x*34)))));
        if(full&&q%2)add(t,.19,(x,k)=>.2*k*k*k*noise()+.12*k*k*sin(6.28318*188*x));
        const w=6.28318*hz(ch-12+(q===3?7:0));
        add(t,beat*.86,(x,k)=>.24*Math.min(1,x*90)*Math.min(1,k*7)*exp(-x*2)*(sin(w*x)+.38*sin(2*w*x)+.16*sin(3*w*x)));
        for(let h=0;h<2;h++){
          const x=t+(h*.5+(h?s.swing:0))*beat;
          if(full)add(x,.055,(v,k)=>.07*k*k*k*noise());
          const step=(bar*8+q*2+h),note=s.lead[(step*(lift?3:1))%8];
          if((step+index)%3!==2||lift){
            const l=6.28318*hz(root+24+note);
            add(x,.42,(v,k)=>.11*Math.min(1,v*160)*k*exp(-v*6)*(sin(l*v)+.5*sin(2*l*v)+.22*sin(3.01*l*v)));
          }
        }
        yield;
      }
    }
    let peak=0;for(let i=0;i<out.length;i++){out[i]=Math.tanh(out[i]*1.35);peak=Math.max(peak,Math.abs(out[i]));if(i%80000===0)yield;}
    const edge=.35*rate,k=.85/(peak||1);
    for(let i=0;i<out.length;i++){out[i]*=k*Math.min(1,i/(edge*.1),(out.length-1-i)/(edge*4));if(i%80000===0)yield;}
    return out;
  }
  function compose(index,rate=RATE){return whole(write(index,rate));}
  // The picture of a song, in the four bands the desk draws for a real one: height, bass (under 200 Hz), middle and
  // treble (over 2.2 kHz), 384 steps. A low rate is enough to see it, and it works with no sound device at all.
  const STEPS=384,LOW=8000;
  function* sketch(index){
    const x=yield* write(index,LOW),got=[0,1,2,3].map(()=>new Array(STEPS)),f=hz=>1-Math.exp(-2*Math.PI*hz/LOW),a=f(200),b=f(2200);
    const level=v=>Math.round(Math.min(1,v)*1e4)/1e4;
    let bass=0,body=0,i=0;
    for(let k=0;k<STEPS;k++){
      const from=i,end=Math.floor((k+1)*x.length/STEPS);let peak=0,l=0,m=0,h=0;
      for(;i<end;i++){const v=x[i];peak=Math.max(peak,Math.abs(v));bass+=a*(v-bass);body+=b*(v-body);l+=bass*bass;m+=(body-bass)**2;h+=(v-body)**2;}
      [peak,...[l,m,h].map(e=>Math.sqrt(e/(end-from)))].forEach((v,n)=>{got[n][k]=level(v);});
      if(k%48===47)yield;
    }
    return {duration:LENGTH,peaks:got[0],low:got[1],mid:got[2],hi:got[3]};
  }
  const whole=work=>{let step;do step=work.next();while(!step.done);return step.value;};
  const shape=index=>whole(sketch(index));
  // The same song for a program that must not stop, such as the app's own engine: short pieces with a rest between.
  function slowly(index,rate,done,env=root){
    const work=write(index,rate),slice=()=>{
      const until=Date.now()+4;let step;
      do step=work.next();while(!step.done&&Date.now()<until);
      if(step.done)done(step.value);else env.setTimeout(slice,12);
    };
    env.setTimeout(slice,0);
  }
  function create(env=root){
    const Ctx=env.AudioContext;
    let ctx=null,gain=null,source=null,closed=false,volume=.7,running=false,wait=null,share=1,rest=0;
    const made=new Map(),tracks=new Map();
    const now=()=>env.performance?.now?.()??Date.now();
    const have=i=>made.has(i)||tracks.has(i);
    // One line of work for songs and their pictures. A piece is at most 4 ms, so the desk keeps drawing. What the host
    // waits for goes first and rests briefly; what is only prepared for later rests much longer.
    const jobs=[];
    function run(){
      if(running||closed||!jobs.length)return;
      running=true;
      env.setTimeout(()=>{
        running=false;
        if(closed||!jobs.length)return;
        const job=jobs[0],until=now()+4;let step;
        do step=job.work.next();while(!step.done&&now()<until);
        if(step.done){jobs.splice(jobs.indexOf(job),1);job.done(step.value);}
        run();
      },jobs[0].soon?0:16);
    }
    function add(job){if(job.soon)jobs.unshift(job);else jobs.push(job);run();}
    function store(i,data){
      while(tracks.size>2)tracks.delete(tracks.keys().next().value);
      tracks.set(i,data);
      const w=wait;
      if(w?.i===i){wait=null;const at=w.at+(now()-w.asked)/1000;if(at<LENGTH)begin(i,at);}
    }
    function prepare(i,soon=true){
      if(!Ctx||closed||have(i))return;
      if(!env.setTimeout){if(soon)store(i,compose(i));return;}
      const old=jobs.find(j=>j.i===i&&j.song);
      if(old){if(!soon)return;jobs.splice(jobs.indexOf(old),1);old.soon=true;add(old);return;}
      add({i,song:true,soon,work:write(i,RATE),done:data=>store(i,data)});
    }
    function pause(){wait=null;if(source){const s=source;source=null;try{s.stop();}catch{/* already over */}s.disconnect?.();}}
    function open(){
      if(ctx||closed||!Ctx)return !!ctx;
      try{ctx=new Ctx();gain=ctx.createGain();gain.gain.value=out();gain.connect(ctx.destination);return true;}catch{ctx=null;return false;}
    }
    function buffer(i){
      if(!made.has(i)){
        const data=tracks.get(i)||compose(i),b=ctx.createBuffer(1,data.length,RATE);b.copyToChannel(data,0);
        while(made.size>2)made.delete(made.keys().next().value);
        made.set(i,b);tracks.delete(i);
      }
      return made.get(i);
    }
    function begin(i,at){
      try{
        if(ctx.state==='suspended')ctx.resume().catch(()=>{});
        source=ctx.createBufferSource();source.buffer=buffer(i);source.connect(gain);
        source.start(0,Math.min(LENGTH,Math.max(0,at)));return true;
      }catch{source=null;return false;}
    }
    // Under the Golden Buzzer the practice song goes down and comes back by itself, like the real one. The host's level stays.
    const out=()=>volume*share;
    function glide(slow){if(ctx&&gain)gain.gain.setTargetAtTime(out(),ctx.currentTime,slow);}
    const undo=env.RVStageAudio?.onPictureDuck?.((level,ms)=>{
      if(closed||!env.setTimeout||!(level>=.1&&level<=1)||!(ms>=0&&ms<=15000)||share<level&&level<1)return;
      env.clearTimeout?.(rest);share=level;glide(level<1?.1:.4);
      if(level<1)rest=env.setTimeout(()=>{share=1;glide(.4);},ms);
    });
    return {
      available:!!Ctx,
      prepare,
      ahead(list){for(const i of list)prepare(i,false);},
      // The song's picture, worked out in short slices like the song itself.
      shape(i,done){
        if(!env.setTimeout){done(shape(i));return;}
        add({i,soon:false,work:sketch(i),done});
      },
      // The clock starts with the press. If the song is still being written it joins at the right second.
      play(i,at=0){
        if(closed||!open())return false;
        pause();
        if(have(i)||!env.setTimeout)return begin(i,at);
        wait={i,at,asked:now()};prepare(i);return true;
      },
      pause,
      level(v){volume=Math.min(1,Math.max(0,Number(v)||0));glide(.02);return closed?0:volume;},
      close(){pause();closed=true;undo?.();env.clearTimeout?.(rest);jobs.length=0;made.clear();tracks.clear();if(ctx){const c=ctx;ctx=null;try{c.close()?.catch?.(()=>{});}catch{/* closing */}}},
    };
  }
  const api=Object.freeze({LENGTH,compose,slowly,shape,create});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVPracticeSound=api;
})(typeof globalThis!=='undefined'?globalThis:this);
