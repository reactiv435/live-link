// CAMERA VIEW: draws one camera picture as the finished 9:16 shot (js/v9/camera-frame.js does the sums).
// Used by the phone picture (js/phone-cam.js) and by a camera plugged into this PC (js/v9/camera-source.js). mask-cam.js asks
// map() for the same numbers, so face pieces, hands, spells and Mochis stay on the host through every crop, turn and mirror.
// "Show more of the room": the camera sits in a gold and ruby frame; behind it is his own room, blurred deep and tinted crimson.
(function(root,factory){
  const make=factory();
  if(typeof module==='object'&&module.exports)module.exports=make;
  else root.RVCameraView=make(root);
})(typeof self!=='undefined'?self:globalThis,()=>function(root){
  'use strict';
  const F=root.RVCameraFrame,ART='assets/v9/stage/',SW=90,SH=160;
  const shot=F.create(),PI=Math.PI;
  let want=F.clean(),v=null,at=-1e9,moves=false,turn=0,art=null,soft=null,softAt=-1e9,rings=null;
  const clock=()=>root.performance.now()/1000;
  const canvas=(w,h)=>{const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;};
  const pen=(c,o)=>{const x=c.getContext('2d',o);x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';return x;};

  function loadArt(){
    if(art)return art;
    art={left:2,ok:false};
    for(const k of ['frame','medal']){
      const i=new root.Image();
      i.onload=()=>{const ok=()=>{art[k]=i;if(!--art.left)done();};i.decode?i.decode().then(ok,ok):ok();};i.onerror=()=>{if(!--art.left)done();};
      i.src=ART+'room-'+k+'.webp';
    }
    // The frame fades the shot in only once it can be drawn whole. A missing file still gives a room, with a plain edge.
    const done=()=>{art.ok=true;kept.key='';apply();};
    return art;
  }
  // Nobody found yet (or he has left): the whole room, framed, so an off-centre host is never cut in half meanwhile.
  function apply(){const a=alone&&!group;shot.set({...want,...(a?{zoom:.5,x:0,y:0}:null),room:(want.room||a)&&!!(art&&art.ok)});}
  let alone=false,group=false;                            // group: several people and no face. An empty seat never moves their shot.
  function configure(o,many=false){
    const next=F.clean(o);
    if(JSON.stringify(next)===JSON.stringify(want)&&many===group)return;
    want=next;group=many;if(want.room)loadArt();apply();
  }

  /** true = this face was measured on another picture (another shape, or the tracker is trying another way up) */
  function stranger(f){
    if(!v||!f||clock()-at>1.2)return false;
    return !!(f.w>1&&f.h>1&&Math.abs(f.w/f.h/(v.w/v.h)-1)>.055||direct&&looking!==turn);
  }
  let direct=false,looking=0,grab=null;
  function face(f){if(f?.lm&&f.w>1&&f.h>1&&!stranger(f))shot.face(f.lm,f.w,f.h,clock());}
  function hands(list,w,h){if(w>1&&h>1&&!stranger({w,h}))shot.hands(list,w,h,clock());}

  // ---- black bars that are already inside the picture of a PC camera (a phone in a capture card, 16:9 inside 4:3). They are
  // looked for in the raw picture, before any turn, and kept for each camera. 96 x 96 points, read twice a second.
  const barsOf=new Map(),PTS=96;let bars=null,barKey='',probe=null,part;
  function trim(src,sw,sh,rot,name,t){
    const key=name+'|'+sw+'x'+sh;
    if(key!==barKey){barKey=key;bars=barsOf.get(key)||F.createBars();barsOf.delete(key);barsOf.set(key,bars);if(barsOf.size>8)barsOf.delete(barsOf.keys().next().value);}
    if(bars.due(t)){
      if(!probe){const c=canvas(PTS,PTS);probe=c.getContext('2d',{alpha:false,willReadFrequently:true});probe.imageSmoothingEnabled=false;}
      bars.look((x0,x1,y0,y1,n)=>{
        probe.drawImage(src,x0*sw,y0*sh,(x1-x0)*sw,(y1-y0)*sh,0,0,n,n);
        const d=probe.getImageData(0,0,n,n).data,a=new Uint8Array(n*n);for(let i=0,j=0;i<a.length;i++,j+=4)a[i]=Math.max(d[j],d[j+1],d[j+2]);
        return a;
      },sw,sh,t);
    }
    const c=bars.cut(),{x,y,w,h}=c;
    return rot===90?{x:1-y-h,y:x,w:h,h:w}:rot===180?{x:1-x-w,y:1-y-h,w,h}:rot===270?{x:y,y:1-x-w,w:h,h:w}:c;
  }

  // ---- the room behind the frame: his own picture, 18 x 32 points of it, warmed to crimson. Nothing in it can be read.
  function softer(src,sw,sh,rot,t,every){
    if(t-softAt<every&&t>=softAt)return;
    if(!soft)soft={a:canvas(SW,SH),b:canvas(18,32),c:canvas(36,64),out:canvas(SW,SH)};
    const S=soft;if(!S.pa){S.pa=pen(S.a,{alpha:false});S.pb=pen(S.b,{alpha:false});S.pc=pen(S.c,{alpha:false});S.po=pen(S.out,{alpha:false});}
    const side=rot===90||rot===270,pw=side?sh:sw,ph=side?sw:sh,q=part||{x:0,y:0,w:1,h:1},k=Math.max(SW/(pw*q.w),SH/(ph*q.h))*1.12;
    S.pa.setTransform(1,0,0,1,SW/2,SH/2);if(want.mirror)S.pa.scale(-1,1);S.pa.translate((.5-q.x-q.w/2)*pw*k,(.5-q.y-q.h/2)*ph*k);S.pa.rotate(rot*PI/180);S.pa.scale(k,k);
    S.pa.imageSmoothingQuality='medium';S.pa.drawImage(src,-sw/2,-sh/2,sw,sh);
    S.pb.drawImage(S.a,0,0,18,32);S.pc.drawImage(S.b,0,0,36,64);
    const o=S.po,first=softAt<0||t-softAt>1.5;
    if(!S.mid){S.mid=canvas(SW,SH);S.pm=pen(S.mid,{alpha:false});}
    S.pm.globalAlpha=first?1:.3;S.pm.drawImage(S.c,0,0,SW,SH);     // calm: a light that jumps in the room only breathes here
    o.globalCompositeOperation='source-over';o.globalAlpha=1;o.drawImage(S.mid,0,0);
    if(!S.tint){
      const g=o.createLinearGradient(0,0,0,SH);
      for(const [p,q] of [[0,'#7d2036'],[.3,'#c0455a'],[.62,'#9a2f47'],[1,'#8a2a40']])g.addColorStop(p,q);S.tint=g;
      const h=o.createRadialGradient(SW/2,SH*.46,4,SW/2,SH*.46,SH*.7);
      h.addColorStop(0,'rgba(196,34,66,.40)');h.addColorStop(.55,'rgba(120,16,40,.30)');h.addColorStop(1,'rgba(74,10,28,.30)');S.glow=h;
    }
    o.globalCompositeOperation='multiply';o.fillStyle=S.tint;o.fillRect(0,0,SW,SH);
    o.globalCompositeOperation='screen';o.fillStyle=S.glow;o.fillRect(0,0,SW,SH);
    o.globalCompositeOperation='source-over';softAt=t;
  }

  // Three thin gold orbits, the mark of the show, far behind the frame.
  function orbits(W,H){
    if(rings&&rings.width===W&&rings.height===H)return rings;
    rings=canvas(W,H);const g=pen(rings),R=W*.80;
    g.translate(W/2,H*.45);
    for(const [wide,alpha] of [[W*.012,.05],[W*.0050,.12],[W*.0019,.62]])for(let i=0;i<3;i++){
      g.save();g.rotate(PI/2+(i-1)*PI/3);
      const q=g.createLinearGradient(-R,-R*.3,R,R*.3);
      for(const [p,c] of [[0,'rgba(255,214,140,.9)'],[.24,'rgba(150,72,34,.34)'],[.5,'rgba(255,232,190,.95)'],[.72,'rgba(140,60,34,.3)'],[1,'rgba(255,205,128,.85)']])q.addColorStop(p,c);
      g.strokeStyle=q;g.globalAlpha=alpha;g.lineWidth=wide;g.beginPath();g.ellipse(0,0,R,R*.40,0,0,PI*2);g.stroke();g.restore();
    }
    return rings;
  }

  // The frame is one modelled picture cut in nine, so its corners never stretch. What does not change is kept: the shadow, the
  // finished frame and its image on the floor are worked out once for each place of the panel, not for every picture.
  // Art pixels: IN = where the picture begins, OUT = how far the gold reaches outside it.
  const IN=66,OUT=58,CUT=230,SIZE=1032,LOW=3;
  const kept={key:'',box:'',boxAt:0,dress:null,dark:null,dark_:'',floor:null,mask:null,floor_:'',glass:null,pin:null,pin_:'',still:null,still_:'',stillAt:0,on:0,t:-1e9};
  const edge=W=>W/720*.5*(v?.film?v.film.s:1),keyOf=(b,W,H)=>[b.x,b.y,b.w,b.h].map(n=>Math.round(n*2)).join()+'|'+W+'x'+H+'|'+!!art?.frame;
  const fresh=(name,w,h)=>{let c=kept[name];if(!c||c.width!==w||c.height!==h)c=kept[name]=canvas(w,h);const g=pen(c);g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,w,h);return g;};
  const round=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r);};
  function rails(g,b,k){
    const q=IN*k,cut=CUT*k,x=b.x-q,y=b.y-q,w=b.w+2*q,h=b.h+2*q,f=art?.frame;
    if(!f){g.strokeStyle='#d9a45b';g.lineWidth=12*k;round(g,b.x,b.y,b.w,b.h,58*k);g.stroke();return;}
    const m=SIZE-2*CUT,put=(sx,sy,sw,sh,dx,dy,dw,dh)=>g.drawImage(f,sx,sy,sw,sh,dx,dy,dw,dh),c=Math.min(cut,w/2,h/2),far=SIZE-CUT;
    if(w-2*c>1){put(CUT,0,m,CUT,x+c-.5,y,w-2*c+1,c);put(CUT,far,m,CUT,x+c-.5,y+h-c,w-2*c+1,c);}
    if(h-2*c>1){put(0,CUT,CUT,m,x,y+c-.5,c,h-2*c+1);put(far,CUT,CUT,m,x+w-c,y+c-.5,c,h-2*c+1);}
    put(0,0,CUT,CUT,x,y,c,c);put(far,0,CUT,CUT,x+w-c,y,c,c);put(0,far,CUT,CUT,x,y+h-c,c,c);put(far,far,CUT,CUT,x+w-c,y+h-c,c,c);
  }
  /** what the frame throws on the wall and on its own picture, at half size */
  function dark(b,W,H,key){
    if(kept.dark_===key)return kept.dark;
    const g=fresh('dark',Math.ceil(W/2),Math.ceil(H/2)),k=edge(W),o=OUT*k;g.save();g.scale(.5,.5);
    // It stands off the wall: a deep shadow below, cut out where the picture is.
    g.save();g.shadowColor='rgba(6,0,3,.80)';g.shadowBlur=W*.036;g.shadowOffsetY=W*.014;g.fillStyle='#000';round(g,b.x-o*.8,b.y-o*.8,b.w+o*1.6,b.h+o*1.6,110*k);g.fill();g.restore();
    g.save();g.globalCompositeOperation='destination-out';round(g,b.x-2,b.y-2,b.w+4,b.h+4,58*k);g.fill();g.restore();
    // The glass sits a little below the gold.
    g.save();round(g,b.x,b.y,b.w,b.h,58*k);g.clip();g.strokeStyle='rgba(8,0,4,.75)';g.shadowColor='rgba(8,0,4,.9)';g.shadowBlur=18*k;g.lineWidth=10*k;round(g,b.x-2,b.y-2,b.w+4,b.h+4,58*k);g.stroke();g.restore();
    g.restore();kept.dark_=key;kept.darkBox={...b};return kept.dark;
  }
  /** true once the panel has stood in one place for a moment: then what never changes is worked out, once */
  function stands(b,W,H){
    const key=keyOf(b,W,H),t=clock();if(key!==kept.box){kept.box=key;kept.boxAt=t;}
    return key===kept.key||t-kept.boxAt>.15;
  }
  /** the frame around b. While the panel moves, its shadow is only stretched */
  function dressing(g,b,W,H,calm){
    const key=keyOf(b,W,H),k=edge(W);
    if(calm){
      if(key!==kept.key){const d=fresh('dress',W,H);d.drawImage(dark(b,W,H,key),0,0,W,H);rails(d,b,k);kept.key=key;}
      g.drawImage(kept.dress,0,0);return;
    }
    if(!kept.dark_){const p=v?.panel||b;dark(p,W,H,keyOf(p,W,H));}
    const a=kept.darkBox,kx=b.w/a.w,ky=b.h/a.h;
    g.drawImage(kept.dark,b.x-a.x*kx,b.y-a.y*ky,W*kx,H*ky);rails(g,b,k);
  }
  /** the medal that hangs on the lower rail */
  function medal(g,b,W){
    if(!art?.medal)return;
    const s=Math.max(8,Math.round(W*.115*(v?.film?v.film.s:1))),big=Math.round(s*1.5),key=W+'|'+s;
    if(kept.pin_!==key){const p=fresh('pin',big,big);p.save();p.shadowColor='rgba(6,0,3,.8)';p.shadowBlur=W*.018;p.shadowOffsetY=W*.008;p.drawImage(art.medal,(big-s)/2,(big-s)/2,s,s);p.restore();kept.pin_=key;}
    g.drawImage(kept.pin,b.x+b.w/2-big/2,b.y+b.h+IN*.42*edge(W)-big/2,big,big);
  }
  /** The floor catches the frame and a little of the picture: it begins where the gold ends and fades out on every side. */
  function floor(g,b,W,H,alpha,live){
    const k=edge(W),out=OUT*k,y=b.y+b.h+out,rw=Math.round(W/LOW),rh=Math.round(H*.19/LOW),key=keyOf(b,W,H);
    if(kept.floor_!==key){
      const f=fresh('floor',rw,rh);f.save();f.setTransform(1/LOW,0,0,-1/LOW,0,y/LOW);rails(f,b,k);f.restore();
      const m=fresh('mask',rw,rh),down=m.createLinearGradient(0,0,0,rh),l=(b.x-out)/LOW,r=(b.x+b.w+out)/LOW,across=m.createLinearGradient(l,0,r,0);
      for(const [p,a] of [[0,.62],[.16,.40],[.42,.17],[.72,.045],[1,0]])down.addColorStop(p,'rgba(0,0,0,'+a+')');
      for(const [p,a] of [[0,0],[.06,.35],[.2,1],[.8,1],[.94,.35],[1,0]])across.addColorStop(p,'rgba(0,0,0,'+a+')');
      m.fillStyle=down;m.fillRect(0,0,rw,rh);m.globalCompositeOperation='destination-in';m.fillStyle=across;m.fillRect(0,0,rw,rh);m.globalCompositeOperation='source-over';
      kept.floor_=key;
    }
    const r=fresh('glass',rw,rh);
    if(live){r.save();r.imageSmoothingQuality='medium';r.beginPath();r.rect(b.x/LOW,out/LOW,b.w/LOW,b.h/LOW);r.clip();r.setTransform(1/LOW,0,0,-1/LOW,0,y/LOW);live(r);r.restore();}
    r.drawImage(kept.floor,0,0);r.globalCompositeOperation='destination-in';r.drawImage(kept.mask,0,0);r.globalCompositeOperation='source-over';
    g.save();g.globalAlpha=alpha;g.drawImage(kept.glass,0,y,W,rh*LOW);g.restore();
  }
  // Without a working graphics card every blended layer costs the processor. There the room behind the frame is one still picture
  // with a hole in it, and only the camera moves.
  let flat=null,slow=0;
  function weak(){
    if(flat===null){flat=false;try{if(root.WebGLRenderingContext){const x=canvas(1,1).getContext('webgl',{failIfMajorPerformanceCaveat:true});flat=!x;x?.getExtension?.('WEBGL_lose_context')?.loseContext?.();}}catch{flat=false;}}
    return flat;
  }
  function still(b,W,H){
    const key=keyOf(b,W,H)+want.mirror,t=clock();
    if(kept.still_!==key){kept.still_=key;kept.stillAt=t;kept.again=true;}
    else if(!(kept.again&&t-kept.stillAt>3))return kept.still;
    else kept.again=false;                                 // once more when the camera has found its light
    const g=fresh('still',W,H),k=edge(W);
    g.drawImage(soft.out,0,0,W,H);g.save();g.globalCompositeOperation='screen';g.drawImage(orbits(W,H),0,0);g.restore();
    g.save();g.globalCompositeOperation='destination-out';round(g,b.x,b.y,b.w,b.h,60*k);g.fill();g.restore();
    dressing(g,b,W,H,true);floor(g,b,W,H,1);medal(g,b,W);return kept.still;
  }
  function picture(g,src,sw,sh,rot,q){
    g.translate(q.x+q.sx/2,q.y+q.sy/2);if(q.sx<0)g.scale(-1,1);g.rotate(rot*PI/180);
    const k=q.sy/q.h;g.scale(k,k);g.drawImage(src,-sw/2,-sh/2,sw,sh);
  }
  // WHILE A FILM PLAYS the finished shot stands small under it, whole, in the same window as masks and 3D hosts (the CSS in
  // js/host28/watch-party.js). It is one more step on the map, so face pieces, hands, spells and Mochis make the very same move.
  const SMALL=.4,TX=.016,TY=.37;let drawn=0;
  function filmed(q,dt){
    let to=0;try{to=Math.max(0,Math.min(1,+root.RVWatchParty?.stage?.move?.()||0));}catch{/* no film screen */}
    drawn+=Math.max(-dt*2.6,Math.min(dt*2.6,to-drawn));
    if(!(drawn>0))return q;
    const s=1-(1-SMALL)*drawn,x=TX*drawn,y=TY*drawn,X=n=>x*q.W+s*n,Y=n=>y*q.H+s*n,b=q.box;
    return {...q,x:X(q.x),y:Y(q.y),sx:q.sx*s,sy:q.sy*s,box:{...b,x:X(b.x),y:Y(b.y),w:b.w*s,h:b.h*s},film:{s,x,y,k:drawn}};
  }
  /** null, or where the small window is in the picture that map() describes: page = (x, y in parts of the page) + s * full size */
  const film=()=>map()&&v.film?{s:v.film.s,x:v.film.x,y:v.film.y}:null;
  /** draw the newest camera picture. rot: quarter turns that stand it upright. Returns the map the lens and overlays use. */
  function paint(g,src,sw,sh,rot,W,H,o={}){
    const t=clock(),side=rot===90||rot===270,pw=side?sh:sw,ph=side?sw:sh;
    direct=o.direct===true;turn=rot;looking=direct?o.looking||0:rot;
    if(want.room)loadArt();
    part=direct?trim(src,sw,sh,rot,o.name||'',t):undefined;
    const was=v;v=filmed(shot.step(pw,ph,W,H,t,part),t-at>1.2?1:Math.max(0,t-at));at=t;
    const s=shot.status().alone;if(s!==alone){alone=s;if(alone)loadArt();apply();}
    moves=!was||Math.abs(was.x-v.x)+Math.abs(was.y-v.y)+Math.abs(was.sy-v.sy)+Math.abs(was.box.k-v.box.k)*99+Math.abs(was.box.w-v.box.w)>.04;
    softer(src,sw,sh,rot,t,flat?1:v.box.k>0?.045:.4);
    if(grab){const f=grab;grab=null;try{f(whole(src,sw,sh,rot,pw,ph));}catch{/* the room keeps the crop it was saved with */}}
    return compose(g,src,sw,sh,rot,W,H);
  }
  /** one whole picture as the finished shot: the live camera, or the empty room Vanish kept */
  function compose(g,src,sw,sh,rot,W,H){
    const m=v.box.k;
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    if(m<=0&&v.film){
      const b=v.box,k=v.film.k,r=Math.max(0,H*.011*k),on=soft&&softAt>=0;
      if(on)g.drawImage(soft.out,0,0,W,H);else{g.fillStyle='#160708';g.fillRect(0,0,W,H);}
      g.fillStyle='rgba(6,2,3,'+.5*k+')';g.fillRect(0,0,W,H);
      g.save();round(g,b.x,b.y,b.w,b.h,r);g.clip();picture(g,src,sw,sh,rot,v);g.restore();
      g.save();g.globalAlpha=k;g.strokeStyle='#a3122a';g.lineWidth=Math.max(1,W*.0035);round(g,b.x,b.y,b.w,b.h,r);g.stroke();g.restore();
      return map();
    }
    if(m<=0){g.save();picture(g,src,sw,sh,rot,v);g.restore();return map();}
    const b=v.box,k=edge(W),t0=clock(),live=x=>picture(x,src,sw,sh,rot,v),calm=stands(b,W,H);
    if(weak()&&m>=.999&&calm){
      g.save();g.imageSmoothingQuality='low';g.beginPath();g.rect(b.x,b.y,b.w,b.h);g.clip();live(g);g.restore();
      g.drawImage(still(b,W,H),0,0);return map();
    }
    g.drawImage(soft.out,0,0,W,H);
    g.save();g.globalCompositeOperation='screen';g.globalAlpha=m;g.drawImage(orbits(W,H),0,0);g.restore();
    g.save();round(g,b.x,b.y,b.w,b.h,60*k*m);g.clip();live(g);g.restore();
    g.save();g.globalAlpha=Math.min(1,m*1.4);dressing(g,b,W,H,calm);g.restore();
    // The floor waits until the frame stands still.
    const dt=Math.max(0,Math.min(.1,t0-kept.t));kept.t=t0;kept.on=Math.max(0,Math.min(1,kept.on+(calm?dt/.45:-dt/.12)));
    if(kept.on>0&&calm)floor(g,b,W,H,m*kept.on,live);
    g.save();g.globalAlpha=Math.min(1,m*1.4);medal(g,b,W);g.restore();
    // A card that only pretends to work: the drawing itself takes too long for seconds on end. One hiccup changes nothing.
    if(m>=.999){slow=Math.max(0,slow+(clock()-t0>.007?1:-2));if(slow>150)flat=true;}
    return map();
  }
  /** the whole upright picture, not cut to the shot. Only for the empty room of Vanish, only in this page's memory. */
  function whole(src,sw,sh,rot,pw,ph){
    const k=Math.min(1,1920/Math.max(pw,ph)),c=canvas(Math.round(pw*k),Math.round(ph*k)),x=pen(c,{alpha:false});
    x.translate(c.width/2,c.height/2);x.rotate(rot*PI/180);x.scale(k,k);x.drawImage(src,-sw/2,-sh/2,sw,sh);
    return c;
  }
  /** a kept whole picture drawn into c with the shot on the page now. false = no shot, or another camera shape */
  function lay(room,c){
    if(!room||!map()||Math.abs(room.width/room.height/(v.w/v.h)-1)>.055)return false;
    if(c.width!==v.W||c.height!==v.H){c.width=v.W;c.height=v.H;}
    compose(pen(c,{alpha:false}),room,v.w,v.h,0,v.W,v.H);return true;
  }
  /** where the upright picture is on the page now (view form), or null when no camera picture is being drawn */
  function map(){return v&&clock()-at<1.6?{x:v.x,y:v.y,sx:v.sx,sy:v.sy,w:v.w,h:v.h,W:v.W,H:v.H}:null;}
  /** the same map for mask-cam.js, or null when the tracked picture is not the picture on the page */
  function overlay(picW,picH,pageW,pageH){
    const q=map();
    if(!q||!(picW>0&&picH>0)||Math.abs(picW/picH/(q.w/q.h)-1)>.055)return null;
    const kx=pageW/q.W,ky=pageH/q.H;
    return {s:q.sy*ky/picH,sx:q.sx<0?-1:1,to:(a,b)=>[(q.x+a*q.sx)*kx,(q.y+b*q.sy)*ky]};
  }
  /** true for about a second when a new camera seems to have black bars: the page keeps the waiting screen until they are cut */
  const holding=()=>direct&&!!bars?.pending(clock());
  return {configure,face,hands,stranger,paint,map,film,overlay,lay,holding,save(f){grab=f;},moving:()=>moves,reset(){shot.reset();v=null;at=-1e9;if(alone){alone=false;apply();}},
    /** the last picture, far too blurred to read: what the waiting screen glows with instead of black */
    last:()=>soft&&softAt>=0?soft.out:null,forget(){softAt=-1e9;soft=null;},
    status(){const s=shot.status();return {live:!!map(),w:s.w,h:s.h,turn,face:s.face,turnBy:s.turnBy,room:want.room,panel:s.room>.5&&v?.panel?{...v.panel,W:v.W,H:v.H}:null,roomy:s.roomy,close:s.close,low:s.low,high:s.high,bars:s.bars,flat:flat===true};}};
});
