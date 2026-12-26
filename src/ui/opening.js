'use strict';
// The desktop shell owns this one opening. No new bridge calls or windows.
// Keep the normal pairing, update, help and setup pages in charge.
(()=>{
  const by=id=>document.getElementById(id);
  const tray=by('rv-opening'),app=tray?.parentElement;
  if(!app||!window.liveLink)return;
  const note=by('rv-opening-note'),details=by('rv-opening-details'),canvas=by('rv-orbit'),motion=matchMedia('(prefers-reduced-motion: reduce)');
  let done=false,sawState=false,local=false,edition31=false,build='',scene,drawId=0,start=-1,last=-1;
  // Fast IPC replies go straight to the controls. This only suppresses a
  // one-frame decoration and is never a minimum time spent on startup.
  app.classList.add('rv-opening');
  details.addEventListener('click',()=>{
    if(!sawState||done)return;
    retire();
    const action=by('light-btn');
    if(action?.getClientRects().length)action.focus();
  });
  const first=requestAnimationFrame(()=>{if(!done)drawId=requestAnimationFrame(open);});
  const slow=setTimeout(()=>{if(!done)note.textContent=sawState?'Still checking. Make sure this computer is online.':'Waiting for the LIVE Link desktop app.';},5200);
  function version(s){
    if(s?.private29===true)local=true;
    const v=s?.version??s?.appVersion;
    if(typeof v==='string'&&/^\d+\.\d+(?:\.\d+)?(?:-[a-z0-9.-]+)?$/i.test(v)&&v.length<=28)build='v'+v;
    const edition=local?(s?.show31===true||edition31?(edition31=true,'Show 3.1'):'Private 2.9'):build;
    for(const id of ['rv-edition','rv-app-build','rv-setup-build']){
      const el=by(id);if(!el)continue;
      // In Private fitting, markPrivate and setup-view already print
      // the edition in the screen heading. Don't repeat it in the bar.
      const text=local&&id!=='rv-edition'?'':edition;
      if(el.textContent!==text)el.textContent=text;
      if(id!=='rv-edition')el.hidden=!text;
      if(local&&build)el.title='LIVE Link '+build;
    }
  }
  function retire(){
    if(done)return;
    done=true;
    cancelAnimationFrame(first);cancelAnimationFrame(drawId);clearTimeout(slow);
    document.removeEventListener('visibilitychange',sync);
    window.removeEventListener('resize',resize);
    motion.removeEventListener('change',sync);
    app.classList.remove('rv-opening');
    app.classList.add('rv-signed');
    // Do not replay the small greeting on a later visit to the guide.
    setTimeout(()=>app.classList.remove('rv-signed'),1650);
    tray.remove();
    scene=null;
    canvas.width=canvas.height=1;
  }
  function state(s){
    if(!s||typeof s!=='object')return;
    if((s.private29&&!local)||(!build&&s.appVersion))version(s);
    if(done)return;
    sawState=true;
    if(s.phase!=='starting'||s.siteError||s.connected||s.dryRun||s.paused||s.update?.available||
       s.message?.level==='error'||s.steps?.some?.(x=>x?.state==='problem')){
      retire();return;
    }
    if(!note.dataset.checking){
      delete tray.dataset.failed;
      note.dataset.checking='true';
      note.textContent='Checking your host account';
      details.disabled=false;
      details.title='View connection details';
      if(scene)sync();
    }
  }
  function unavailable(){
    if(done||sawState)return;
    clearTimeout(slow);
    note.textContent='Close and reopen LIVE Link to load your account.';
    tray.dataset.failed='yes';sync();
  }
  window.RVOpening=Object.freeze({state,settings:version,unavailable});

  // Decorative audio engraving, independent of any microphone or output.
  function groove(){
    let a='',b='',c='';
    for(let i=0;i<=640;i+=3){
      const u=Math.min(i,640-i);
      const peak=(x,s)=>Math.exp(-(((u-x)/s)**2));
      const strength=5+27*peak(27,19)+70*peak(80,17)+33*peak(112,12)+44*peak(141,28)+17*peak(179,10);
      const amplitude=(.24+.76*Math.abs(Math.cos(3.31*i)*Math.sin(.79*i)))*strength;
      const slope=4*Math.sin(.055*i);
      a+='M'+i+' '+(100+slope-amplitude).toFixed(1)+'v'+(amplitude*1.9).toFixed(1);
      b+='M'+(i+1)+' '+(100+slope-.96*strength).toFixed(1)+'v'+(strength*1.96).toFixed(1);
      c+=(i?'L':'M')+i+' '+(100+slope+amplitude*.13*Math.sin(.7*i)).toFixed(1);
    }
    by('rv-peak').setAttribute('d',a);by('rv-overtone').setAttribute('d',b);by('rv-track').setAttribute('d',c);
  }
  function still(){
    canvas.hidden=true;
    const staticMark=by('rv-static-mark'),svg=document.querySelector('.brand .mark')?.cloneNode(true);
    if(svg){svg.querySelector('defs')?.remove();staticMark.replaceChildren(svg);staticMark.hidden=false;}
    scene=null;
  }
  function open(time){
    if(done)return;
    tray.hidden=false;
    try{
      groove();resize();
      if(scene){cancelAnimationFrame(drawId);frame(time);}
    }catch{still();}
  }
  function sync(){
    cancelAnimationFrame(drawId);
    if(done||document.hidden||tray.hidden||canvas.hidden)return;
    if(!scene){resize();return;}
    last=-1;
    drawId=requestAnimationFrame(frame);
  }
  function resize(){
    if(done||tray.hidden||canvas.hidden||document.hidden)return;
    const size=Math.min(672,Math.max(320,Math.round(canvas.clientHeight*Math.max(devicePixelRatio,2))));
    if(scene?.size!==size){
      try{scene=atom(canvas,size);}catch{still();return;}
      last=-1;
    }
    sync();
  }
  function frame(time){
    if(done||document.hidden||!scene)return;
    if(start===-1)start=time;
    const rest=motion.matches||tray.dataset.failed==='yes'||time-start>=12000;
    if(rest||last<0||time-last>=1000/60-1){
      last=time;
      try{scene.paint(motion.matches?0:(time-start)/1000);}catch{still();return;}
    }
    if(!rest)drawId=requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',resize);
  motion.addEventListener('change',sync);

  // Dimensions from scripts/make-icon.py. Keep the exact 820 × 300
  // projection, three orbit angles, crimson core and three bead phases.
  // A small software depth buffer keeps the crossings, reflections and
  // highlights in 3D without allocating a second WebGL context on launch.
  function atom(target,n){
    target.width=target.height=n;
    const ctx=target.getContext('2d',{alpha:true});
    const image=ctx.createImageData(n,n),pixels=new Uint32Array(image.data.buffer);
    const z=new Float32Array(n*n),mid=n*.5,scale=n/2048,R=820*scale;
    const tau=2*Math.PI,flatten=300/820,depth=Math.sqrt(1-flatten**2);
    const {cos,sin,sqrt,min,max,round}=Math;
    const clamp=x=>max(0,min(255,round(x)));
    const color=(r,g,b)=>(255<<24)|(clamp(b)<<16)|(clamp(g)<<8)|clamp(r);
    // A pair of long softboxes, a dark reflection break and red bounce
    // from the nucleus. Precompute the two materials once per canvas size.
    const chrome=new Uint32Array(16384),glass=new Uint32Array(16384);
    const light=(d,width)=>1/(1+(d/width)**4);
    for(let i=0;i<16384;i++){
      const x=((i&127)-63.5)/63.5,y=((i>>7)-63.5)/63.5;
      const h=sqrt(max(0,1-x*x-y*y)),a=x*.76+y*.65,b=y*.79-x*.61;
      const rim=(1-h)**2,strip=light(a+.38,.265),panel=light(b+.72,.21),line=light(a-.54,.078);
      const sky=(1-Math.tanh((x*.28+y*.87+.035)*7))*.5;
      const raw=23+95*sky+140*strip+95*panel+125*line+99*rim-16*light(a-.24,.117);
      const white=raw>180?180+78*(1-Math.exp((180-raw)/80)):raw;
      const red=light(b-.48,.14)*(.2+.8*light(a,.56))+rim*.36;
      chrome[i]=color(white+red*110,white-red*8,white*1.03+red*5);
      const spec=light(a+.54,.156)*light(b+.09,.115);
      const fresnel=light(h-.32,.073);
      const lower=light(a-.52,.29)*light(b,.47);
      const inner=light(a+.22,.41)*light(b,.55);
      const shine=spec*220+fresnel*(22+79*sky);
      glass[i]=color(109+83*sky+112*inner+139*lower+shine+rim*102,
        2+19*sky+26*inner+26*lower+shine+rim*30,20+27*sky+30*inner+24*lower+shine+rim*42);
    }
    const index=(x,y)=>round((y+1)*63.5)*128+round((x+1)*63.5);
    function ball(p,r){
      for(let y=max(0,Math.ceil(p.y-r));y<=min(n-1,p.y+r);y++){
        const v=(y-p.y)/r,w=sqrt(max(0,1-v*v))*r;
        for(let x=max(0,Math.ceil(p.x-w));x<=min(n-1,p.x+w);x++){
          const u=(x-p.x)/r,k=y*n+x,d=p.z+r*sqrt(max(0,1-u*u-v*v));
          if(d<=z[k])continue;
          z[k]=d;pixels[k]=glass[index(u,v)];
        }
      }
    }
    // Rasterize short sections of the projected metal tube. The normal
    // facing the camera changes along each tilted ring as it turns.
    const r=40*scale;
    function section(a,b){
      const x=b.x-a.x,y=b.y-a.y,dz=b.z-a.z,d=sqrt(x*x+y*y),length=sqrt(d*d+dz*dz);
      const tx=x/d,ty=y/d,slant=dz/length;
      const rx=r*Math.abs(ty)+.56,ry=r*Math.abs(tx)+.56,raise=r*length/d;
      const l=max(0,Math.ceil(min(a.x,b.x)-rx)),right=min(n-1,max(a.x,b.x)+rx);
      const top=max(0,Math.ceil(min(a.y,b.y)-ry)),bottom=min(n-1,max(a.y,b.y)+ry);
      for(let j=top;j<=bottom;j++){
        const dy=j-a.y;
        for(let i=l;i<=right;i++){
          const dx=i-a.x,u=tx*dx+ty*dy;
          if(u<-.51||u>d+.51)continue;
          const q=(tx*dy-ty*dx)/r;
          if(q*q>1)continue;
          const crest=sqrt(1-q*q),k=j*n+i,depth=a.z+dz*u/d+raise*crest;
          if(depth<=z[k])continue;
          const edge=crest*slant;
          z[k]=depth;
          pixels[k]=chrome[index(-ty*q-tx*edge,tx*q-ty*edge)];
        }
      }
    }
    function halo(p,r,opacity){
      if(z[round(p.y)*n+round(p.x)]>p.z+r+1)return;
      const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r*2.65);
      g.addColorStop(.26,'rgba(255,12,40,'+opacity+')');
      g.addColorStop(.56,'rgba(244,7,36,'+opacity*.38+')');
      g.addColorStop(1,'rgba(219,0,24,0)');
      ctx.fillStyle=g;ctx.fillRect(p.x-r*3,p.y-r*3,r*6,r*6);
    }
    const rings=[0,Math.PI/3,-Math.PI/3],phases=[.1,.43,.77],speeds=[.081,.069,.087];
    const center={x:mid,y:mid,z:0};
    function paint(t){
      pixels.fill(0);z.fill(-10000);
      const roll=.205*t,tilt=.102*sin(.78*t),yaw=.092*sin(1.02*t);
      const sr=sin(roll),cr=cos(roll),st=sin(tilt),ct=cos(tilt),sy=sin(yaw),cy=cos(yaw);
      const beads=[];
      for(let j=0;j<3;j++){
        const angle=rings[j],s=sin(angle),c=cos(angle);
        function point(u){
          const x=R*cos(u),h=R*sin(u),y=h*flatten,Z=h*depth;
          const X=c*x-s*y,Y=s*x+c*y;
          const rotX=X*cy+Z*sy,rotZ=Z*cy-X*sy,rotY=ct*Y-st*rotZ;
          return {x:mid+cr*rotX-sr*rotY,y:mid+sr*rotX+cr*rotY,z:st*Y+ct*rotZ};
        }
        let a=point(0);
        for(let k=1;k<=196;k++){
          const b=point(k*tau/196);section(a,b);a=b;
        }
        beads.push(point((phases[j]+speeds[j]*t)*tau));
      }
      ball(center,190*scale);
      for(const p of beads)ball(p,70*scale);
      ctx.putImageData(image,0,0);
      ctx.globalCompositeOperation='lighter';
      halo(center,190*scale,.15);
      for(const p of beads)halo(p,70*scale,.26);
      ctx.globalCompositeOperation='source-over';
    }
    return {paint,size:n};
  }
})();

