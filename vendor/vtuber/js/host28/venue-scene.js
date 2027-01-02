// 07, 15 and the original 3D characters render the concert into their
// existing canvas first. No second WebGL context or per-frame canvas copy.
(function(root){
  'use strict';
  const clamp=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
  function create(B,engine,front,host,Beat) {
    let pick='',generation=0,current=null,pending=null,parked=null,parkTimer=null,state='idle',when=0,retryAt=0;
    const meter=Beat?.createClock?.(), spec=new Float32Array(32), gate=host?.createVenueGate?.();
    const a={kick:0,kickAge:99,drop:false,level:0,bass:0,mids:0,highs:0,hit:0,
      beat:0,beatN:0,bpm:0,source:'native',fft:spec,artistCard:false,music:false,events:[]};
    let at=-Infinity,pulseAt=-Infinity,power=0,beatAt=-Infinity,prevF=0,rawAt=-Infinity,top=.12;
    let src='',last=0,submerged=false,giftAt=-Infinity;
    // The host and the room share a canvas. Leave its resolution, the two
    // plates and all tracking alone. Only thin secondary atmosphere cues.
    const glass=root.RVSceneGlass;
    const reduce=root.matchMedia?.('(prefers-reduced-motion: reduce)');
    let veil=null,move=null,style='prism',onBeat=true,leaving='',underlay=null,prior='';
    function prepareVeil() {
      if(!veil&&glass&&engine._gl)veil=glass.create(engine._gl);
      return !!veil?.init?.();
    }
    function finishMove(){
      veil?.drop();move=null;
      if(underlay){
        if(pick===(host?.stand?.(underlay.bg)||underlay.bg))root.VTBoot?.paint?.(underlay);
        underlay=null;
      }
    }
    function startMove(t,entry) {
      const kind=glass?.pick(style,reduce?.matches);
      move={t,kind,entry,seconds:glass.span(kind)};
    }
    function applyMove(t) {
      if(!move)return;
      const k=(t-move.t)/move.seconds;
      if(k>=1||k<-.001){finishMove();return;}
      try{ if(!veil.render(move.kind,k,move.entry))finishMove(); }
      catch{finishMove();}
    }
    function greenLight(u,t){
      if(!u?.ready||move)return false;
      // Quantise only with a fresh tempo. Never make a host wait through
      // silence, slow network activity or lost music for a nonexistent beat.
      if(!current||reduce?.matches||!onBeat||!a.music||a.bpm<72||a.bpm>210||t-at>.32||t-beatAt>1)return true;
      if(u.beatAt==null){u.beatAt=beatAt;u.until=t+.55;}
      return t>=u.until||beatAt>u.beatAt||t-beatAt<.038;
    }
    const aim=[0,0,.3,.4];
    // The festival rig over the room, behind the host: js/v9/light-show.js.
    function rig(u,sceneState){
      const show=root.RVLightShow,gl=engine._gl;
      if(!show?.draw||!gl)return;
      const w=engine.getRenderWidth(),h=engine.getRenderHeight(),aspect=w/Math.max(1,h);
      let f=null;try{f=root.RVStage?.focus?.();}catch{}
      const seen=f&&Number.isFinite(f.eye)&&f.faceH>0&&!away();
      if(seen){aim[0]=((Number.isFinite(f.x)?f.x:360)/360-1)*aspect;aim[1]=1-f.eye/640;aim[2]=f.faceH/640*.62;aim[3]=f.faceH/640*.8;}
      try{if(show.draw(gl,{world:u.id,aspect,face:seen?aim:null,A:sceneState.music===false?null:sceneState,gain:1}))engine.wipeCaches(true);}
      catch{show.enable?.(false);engine.wipeCaches(true);}
    }
    function stageArt(u,dt,sceneState,feet){
      u.show.update(dt,sceneState,feet);
      u.scene.render();
      rig(u,sceneState);
    }
    const late=new Uint8Array(90);
    let drivenBeat=null,wasDriven=false;
    let samples=0,index=0,over=0,pressure=0,reduced=false;
    function resetWindow(){
      samples=index=over=pressure=0;
      late.fill(0);
    }
    const request=()=>host?.venueQuality?.()??root.VTWorld3D?.CONFIG?.quality??'auto';
    const tier=q=>q==='med'||(q==='auto'&&reduced)?'med':'high';
    function adapt(gap){
      const q=request();
      if(q!=='auto'){
        reduced=false;
        if(samples)resetWindow();
      } else if(!reduced){
        if(pending||current.id!==pick||gap<=0||gap>=250||root.__videoStepped||
          root.VTBoot?.MANUAL||root.document?.visibilityState==='hidden'){
          if(samples)resetWindow();
        } else {
          // Count long frames in a sliding window. This is the host's median
          // threshold without sorting the last 90 times on every single tick.
          over-=late[index];
          late[index]=gap>(root.VTWorld3D?.CONFIG?.slowFrameMs||40)?1:0;
          over+=late[index];
          index=(index+1)%late.length;
          samples=Math.min(samples+1,late.length);
          if(samples===late.length)pressure=over>=late.length/2?pressure+1:Math.max(0,pressure-2);
          // Latch across room changes, with a short wait for a quiet beat.
          if(pressure>150&&((!a.drop&&a.kick<.25&&!a.events.length)||pressure>180))reduced=true;
        }
      }
      const next=tier(q);
      if(next!==current.quality){current.show.quality?.(next);current.quality=next;}
    }
    function release(u) {
      if(!u||u.dead)return;
      u.dead=true;
      try { u.show?.dispose?.(); } catch {}
      try { u.scene?.dispose(); } catch {}
    }
    // The one room he just left stays made for two minutes, so going back is
    // instant. Never more than that one, and none on a computer under strain.
    function unpark(){clearTimeout(parkTimer);const u=parked;parked=null;return u;}
    function park(u){
      if(!u||u.dead)return;
      release(unpark());
      if(reduced||!root.VTWorld3D?.CONFIG?.keep){release(u);return;}
      parked=u;
      parkTimer=setTimeout(()=>release(unpark()),root.VTWorld3D.CONFIG.keepMs||120000);
    }
    function clearSignal() {
      at=pulseAt=beatAt=rawAt=-Infinity;prevF=power=0;src='';
      a.level=a.bass=a.mids=a.highs=a.hit=a.kick=a.beatN=a.bpm=0;
      // Gifts are direct audience events. A simultaneous audio interruption
      // or source change must never erase their visual cue.
      a.beat=0;a.drop=a.music=false; spec.fill(0);top=.12;
      meter?.reset();
    }
    function fail(u) {
      if(!u||u.dead)return;
      // A may still be on screen as B loads. A failure must retire its
      // pointer but leave B's pending state alone.
      if(current===u)current=null;if(pending===u)pending=null;
      release(u);if(u.gen!==generation)return;
      state='failed';retryAt=performance.now()+30000;
    }
    async function open(id) {
      release(pending);pending=null;
      if(current?.id===id){current.gen=++generation;state='ready';return;}
      const back=unpark();
      if(back&&!back.dead&&back.id===id){
        back.gen=++generation;back.beatAt=back.until=null;back.ready=true;
        pending=back;state='loading';when=performance.now();return;
      }
      release(back);
      const u={id,gen:++generation,scene:null,show:null,dead:false};
      pending=u;state='loading';when=performance.now();
      try {
        const floor=await host.venue(id);
        if(u.dead||u.gen!==generation)return;
        const stage=u.scene=new B.Scene(engine);
        stage.clearColor=new B.Color4(.008,.006,.009,1);
        stage.skipPointerMovePicking=true;stage.autoClear=true;
        const camera=new B.FreeCamera('House lens',new B.Vector3(0,0,0),stage);
        stage.activeCamera=camera;camera.minZ=.05;camera.maxZ=2000;
        u.show=floor.world(id,id);
        u.quality=tier(request());
        await u.show.create({BABYLON:B,engine,scene:stage,camera,assetBase:host.venueBase(id),
          quality:u.quality,post:{set(){}},native:true});
        if(u.dead||u.gen!==generation){release(u);return;}
        await stage.whenReadyAsync();
        if(u.dead||u.gen!==generation){release(u);return;}
        u.ready=true; // installed by render(), after the first successful draw
      } catch {fail(u);}
    }
    function select(avatar) {
      const here=avatar?.on&&!avatar.mask;
      const bg=here?avatar.bg:'';
      const id=bg&&host?.isVenue(bg)?host.stand?.(bg)||bg:'';
      style=avatar?.sceneChange||'prism';onBeat=avatar?.sceneBeat!==false;
      if(id===pick) {
        if (pending&&!pending.ready&&performance.now()-when>26000) fail(pending);
        else if(id&&state==='failed'&&performance.now()>retryAt)open(id);
        if(!id&&leaving&&bg?.startsWith('preset:')&&bg!==leaving){
          when=performance.now();leaving=bg;root.VTStage?.bgImage?.(bg);
        }
        if(!id&&(!here||bg==='green'||bg==='transparent'||bg==='black')){
          if(leaving||move){leaving='';finishMove();release(current);current=null;clearSignal();}
        }
        prior=bg;return;
      }
      pick=id;
      resetWindow();
      if(!id){
        generation++;release(pending);pending=null;underlay=null;
        // A clean cut to a key, black or output-off is intentional. Never
        // retain a previous audience picture over a safety switch.
        const soft=here&&bg?.startsWith('preset:')&&!!current;
        if(soft){when=performance.now();leaving=bg;root.VTStage?.bgImage?.(bg);}
        else{leaving='';finishMove();release(current);release(unpark());current=null;last=0;clearSignal();}
        state='idle';a.events.length=0;reduced=false;gate?.reset();prior=bg;return;
      }
      leaving='';
      if(!current){
        clearSignal();
        if(!move&&(prior?.startsWith('preset:')||prior==='black'))underlay=avatar;
        else if(underlay)underlay=avatar;
      }
      prior=bg;
      try{prepareVeil()}catch{}
      open(id);
    }
    function audio(f,m,t,own=false){
      if(!pick)return;
      if(!gate?.hear(m,t,own)||!f){
        if(src)clearSignal();
        return;
      }
      t=t*.001;
      if(src!==m.s||t-at>.45||t<at) clearSignal();
      src=m.s;at=t;
      const k=meter?.push(f,t);
      const bass=clamp(f.bass), mid=clamp(f.mid), high=clamp(f.high), level=clamp(f.level);
      a.bass=bass;a.mids=mid;a.highs=high;a.hit=clamp(f.hit);a.level=level;
      const fresh=k?.locked&&!k.silent;
      if(fresh)a.bpm=k.bpm;
      else a.bpm=0;
      if(level>.018 && !k?.silent) {
        const edge=f.kick>.41&&prevF<=.41;
        if(edge && t-pulseAt>.156 || (k?.beat && t-pulseAt>.235)){
          pulseAt=t;power=Math.max(clamp(f.kick),k?.beat ? .52:0);
        }
        if(fresh?k.beat:(edge&&t-beatAt>.26)){
          beatAt=t;a.beatN++;a.bar=Math.floor(a.beatN/4);
        }
        if(k?.boundary==='drop')a.drop=true;
      }
      prevF=f.kick;
      if(m.b?.length===32){
        const dt=Math.max(.005,Math.min(.15,t-rawAt));rawAt=t;
        top=Math.max(.14,top*Math.exp(-dt/6));
        for(let i=0;i<32;i++)top=Math.max(top,clamp(m.b[i]/99));
        for(let i=0;i<32;i++){
          const amt=clamp(m.b[i]/99)/top;
          spec[i]+=(amt-spec[i])*(-Math.expm1(-dt/(amt>spec[i] ? .045:.17)));
        }
      } else {
        for(let i=0;i<32;i++)spec[i]=i<11?bass+(mid-bass)*i/11:mid+(high-mid)*(i-11)/20;
      }
    }
    const ground=new B.Vector3(),basis=B.Matrix.Identity();
    const soles=[new B.Vector4(0,0,0,0),new B.Vector4(0,0,0,0)];
    function footlights(hero){
      const floor=hero?.lowerBody?.floorY,cam=front.activeCamera;
      if(!hero?.spec?.faceit||!Number.isFinite(floor)||!cam)return null;
      const view=cam.viewport,transform=front.getTransformMatrix();
      const vp={x:view.x,y:1-view.y-view.height,width:view.width,height:view.height};
      let seen=false;
      for(let i=0;i<2;i++){
        const pad=hero.node(i?'RV_Sole.R':'RV_Sole.L'),s=soles[i];
        s.set(0,0,0,0);if(!pad)continue;
        pad.computeWorldMatrix(true);
        const point=pad.getAbsolutePosition();
        const viewHeight=(cam.position.z-point.z)*2*Math.tan(cam.fov*.5);
        if(!(viewHeight>.1))continue;
        ground.set(point.x,floor,point.z);
        const p=B.Vector3.Project(ground,basis,transform,vp);
        if(!(p.z>=0&&p.z<=1&&p.x>=-.06&&p.x<=1.06&&p.y>=.51&&p.y<=1.06))continue;
        const lift=clamp((point.y-floor)/.155);
        // The contact is independent of the other foot. The pad, shoe
        // size and floor plane all come from the skinned asset in metres.
        const radius=.095*vp.height*(1+.43*lift)/viewHeight;
        const weight=(1-.76*lift)*clamp((1.035-p.y)/.063);
        if(!Number.isFinite(radius+weight)||weight<=0)continue;
        s.set(p.x,p.y,radius,weight);seen=true;
      }
      return seen?soles:null;
    }
    const away=()=>(root.RVSpellVanish?.host?.()||0)>.5;
    function render(ms,hero) {
      if(!current&&!pending?.ready&&!move)return false;
      const t=ms*.001;
      const gap=last>0?(t-last)*1000:0;
      const dt=last>0?Math.max(0,Math.min(t-last,.085)):1/60;last=t;
      if(src&&!gate?.active(ms))clearSignal();
      // The desk knows the song on air. Its own beat and shape move the room when
      // the meter is quiet, muted, or held back under a sound of this page.
      const drive=root.RVSongDrive,known=drive?.sample?.(Date.now())||null,heard=!!src&&a.level>.016;
      const driven=!!known&&drive.leads(known,heard);
      if(driven){
        a.level=known.level;a.bass=known.bass;a.mids=known.mid;a.highs=known.high;a.hit=known.hit;
        if(known.drop)a.drop=true;
        if(known.exact){
          a.bpm=known.bpm;
          if(known.beatN!==drivenBeat){drivenBeat=known.beatN;a.beatN++;a.bar=Math.floor(a.beatN/4);beatAt=t-known.phase*60/known.bpm;}
          if(known.kickAge<90){pulseAt=t-known.kickAge;power=.8;}
        }
        for(let i=0;i<32;i++)spec[i]=clamp((i<9?a.bass:i<21?a.mids:a.highs)*(.62+.38*Math.sin(t*(3+i*.31)+i*2.4)));
        wasDriven=true;
      }else{
        if(wasDriven){wasDriven=false;drivenBeat=null;if(!heard)clearSignal();}
        if(heard&&a.bpm&&t-beatAt<.05)drive?.learn?.(a.bpm,Date.now()-(t-beatAt)*1000);
      }
      a.t=t;a.music=driven||heard;
      a.coast=!a.music&&root.VTMaskPage?.venueHold?.()===true;
      a.artistCard=['call','reveal'].includes(root.RVStage?.step?.());
      a.kickAge=t-pulseAt;a.kick=power*Math.exp(-Math.min(99,a.kickAge)*9);
      a.beat=clamp((t-beatAt)*(a.bpm||120)/60);
      if(a.events.length&&performance.now()-giftAt>1500)a.events.length=0;
      const card=root.RVStudioCue?.current(hero);
      if(current)adapt(gap);
      const features=card?.venue||a,feet=footlights(away()?null:hero);
      let drawn=false;
      // Keep the current show alive until a complete frame of its successor
      // actually exists. Snapshot before drawing the host, sign and audience.
      const swap=greenLight(pending,t);
      const off=!!leaving&&!!current&&!move&&
        (!!root.VTStage?.bgImage?.(leaving)||performance.now()-when>2500);
      if(current){
        try{stageArt(current,dt,features,feet);drawn=true;}
        catch{fail(current);}
      }
      if(swap||off){
        let caught=false,entry=false;
        try{
          if(prepareVeil()){
            if(drawn)caught=veil.save();
            else if(underlay){caught=veil.black();entry=caught;}
          }
        }catch{}
        if(off){
          leaving='';park(current);current=null;clearSignal();last=0;
          if(caught){startMove(t,false);engine.clear(front.clearColor,true,true,true);drawn=true;}
          else drawn=false;
        }else if(pending?.ready){
          const next=pending,old=current;
          try{
            stageArt(next,dt,features,feet);
            current=next;pending=null;state='ready';drawn=true;
            if(caught)startMove(t,entry);else finishMove();
            park(old);
          }catch{
            fail(next);finishMove();drawn=false;
            if(old)try{stageArt(old,0,features,feet);drawn=true;}catch{fail(old);}
          }
        }
      }
      if(!current&&move&&!drawn){engine.clear(front.clearColor,true,true,true);drawn=true;}
      if(drawn)applyMove(t);
      a.drop=false;a.events.length=0;
      if(!drawn)return false;
      // Keep the outgoing scene's depth out of the host and costume.
      engine.clear(front.clearColor,false,true,true);
      return true;
    }
    function picture(ms,hero) {
      const saved=front.autoClear;
      try {
        if(render(ms,hero))front.autoClear=false;
        // Vanish takes the performer out and leaves this room as it is.
        // The body glow lies behind the performer: it takes the outline from this very picture, before Vanish cuts into it.
        const van=root.RVSpellVanish,glow=root.RVBodyGlow,paint=glow?.wants?.('host')?()=>glow.cut(engine,!front.autoClear,()=>front.render()):()=>front.render();
        if(van?.scene)van.scene(engine._gl,!front.autoClear,paint,()=>engine.wipeCaches(true));else paint();
      } finally {front.autoClear=saved;}
    }
    engine.onContextLostObservable?.add(()=>{
      root.RVSpellVanish?.lost?.();
      const id=pick;veil=null;move=null;underlay=null;select(null);release(unpark());submerged=!!id;
    });
    engine.onContextRestoredObservable?.add(()=>{submerged=false;});
    return {
      select(a){if(!submerged)select(a);}, picture,audio,
      event(kind){
        if(!pick||kind!=='gift')return;
        giftAt=performance.now();
        if(a.events.length<4)a.events.push({type:kind});
      },
      lighting:()=>current?.show?.lighting?.()||null,
      weigh:()=>({now:host?.weigh?.(current?.scene),kept:host?.weigh?.(parked?.scene)}),
      keepUnderlay:()=>!!underlay,
      active:()=>!!pick, status:()=>pick?{id:pick,state,listening:!!(a.music&&state==='ready'),
        changing:!!move,waiting:!!pending?.ready,displaying:current?.id||'',kept:parked?.id||'',style:move?glass.modes[move.kind]:style}:null
    };
  }
  root.RVHouseScene={create};
})(window);
