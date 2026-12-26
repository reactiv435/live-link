// Vanish: the host breaks into crows, the room stays, the flock brings the
// host back. This module paints and hides. It cannot start a spell.
// Safety: hiding is only ever a short lease that ends visible and has to be
// renewed by the running spell. A crash, a stall or a closed spell can not
// leave the host hidden for more than five seconds. The saved empty room lives
// in this page's memory. A real camera without a usable saved room is refused
// before the spell starts. Nothing is ever painted where the host was.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellVanish=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,PI,min,max,hypot,atan2,floor,abs}=Math,tau=PI*2;
  const OUT=[.12,.85],BACK=[3.7,4.85],LAND=4.6,LONG=5,HOME={x:180,eye:250,faceW:112,faceH:150};
  const unit=x=>x>0?x<1?x:1:0,ss=(a,b,x)=>{x=unit((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}
  // The way out runs from the start, the way back runs up to the end. The end
  // moves: it is far off until the hands call the crows home.
  const gone=(age,left)=>ss(OUT[0],OUT[1],age)*ss(LONG-BACK[1],LONG-BACK[0],left);
  // What cannot be torn is only see-through for a blink, inside the thickest crows.
  const blink=(age,left)=>ss(.30,.50,age)*ss(.46,.66,left);
  let mode='',running=null,flock=null,last=null,cover=null,setup=null,plate=null,ask=null,asked=0,faced=-1e9,failed='',fit=null,good=null,strange=null;

  function view(next){if(next!==mode){stop();unbend();mode=next;last=null;fit=null;sums=null;if(!/^cam/.test(next))ask=null;}}
  // --- hiding ---------------------------------------------------------
  const by=id=>root.document?.getElementById?.(id)||null;
  function phone(){const e=by('phonebg');return e&&e.width>1&&+e.style.opacity>.5?e:null;}
  function stop(){
    if(!running)return;
    for(const a of running.list){try{a.cancel();}catch{/* finished */}}
    running=null;flock=null;
  }
  // One lease: exactly what this layer should show from now on, and visible
  // again at the end whatever happens. Renewed well before that end.
  function lease(el,t,veil,from,to,wide){
    if(typeof el?.animate!=='function')return null;
    const span=min(LONG,veil.until-t);if(!(span>.06))return null;
    // The camera cover does its own dissolve, so it is simply on throughout.
    const at=q=>{const a=q-veil.at,left=veil.until-q;return wide?(a>.02&&left>0?1:0):blink(a,left);};
    const tail=veil.until-t>span+.01,frames=[];
    for(let i=0;i<=50;i++){const u=i/50,k=u===1?0:at(t+u*span)*(tail?1-ss(.88,1,u):1);frames.push({offset:u,opacity:String(+mix(from,to,k).toFixed(4))});}
    try{return el.animate(frames,{duration:min(span*1000,LONG*1000),easing:'linear'});}catch{return null;}
  }
  function start(veil,t){
    stop();unbend();
    running={token:veil.token,at:veil.at,until:veil.until,lease:0,list:[],next:0,end:0,hides:false,layers:[]};
    if(!(veil.until-t>.06))return;
    if(mode.startsWith('mask'))running.hides=true;
    else if(mode.startsWith('cam')){
      const c=plate&&phone()&&ready();
      // The gate has just looked. Here only its answer is used.
      const use=fit?.gain?fit:good;
      if(c){c.match=use?.gain||null;c.fix=use?.fix||STILL;c.whole=false;if(c.match)running.layers=[[c.el,0,1,true],[by('maskcam'),1,0,false]];}
    }else running.hero=true;
    renew(veil,t);
  }
  function renew(veil,t){
    const q=running,moved=abs(veil.until-q.until)>.02&&min(veil.until,q.until)-t<LONG;
    q.until=veil.until;q.lease=t+LONG;
    if(q.hero){
      // In a 3D room only the performer is taken out of the picture, see
      // scene(). A plain background lies under the canvas, so that fades.
      // Counted in pictures, not seconds, so a frozen page changes nothing.
      const inside=roomed&&++idle<15;
      if(inside){for(const a of q.list){try{a.cancel();}catch{/* finished */}}q.list=[];q.layers=[];q.hides=true;return;}
      if(!q.layers.length){q.layers=[[by('stage'),1,0,false]];q.next=q.end=0;}
    }
    if(!q.layers.length||!moved&&(t<q.next||q.end>=veil.until-.02))return;
    const old=q.list;q.list=q.layers.map(([el,a,b,wide])=>lease(el,t,veil,a,b,wide)).filter(Boolean);
    // The new lease is already showing before the old one lets go.
    for(const a of old){try{a.cancel();}catch{/* finished */}}
    q.end=min(veil.until,t+LONG);q.next=t+LONG*.5;q.hides=q.list.length>0;
  }
  // How much of the performer is gone, 0 to 1. It comes from the clock and is
  // zero again whenever the spell stops being renewed.
  const torn=(how=gone)=>{const t=clock();return !running||t<running.at||t>=running.until||t>=running.lease?0:how(t-running.at,running.until-t);};
  const host=()=>running?.hero?ss(.2,.8,torn()):0;
  // Each mask tears once unseen as soon as spells are ready: so little that
  // nothing shows, but the cast finds everything on the graphics card.
  let aired='';
  function tear(){
    let k=torn();const h=last||HOME;
    if(!k&&primed&&aired!==mode&&mode.startsWith('mask'))k=1e-4;
    if(k)aired=mode;
    return k>0?{k,t:clock()%600,head:[h.x,h.eye,h.faceW,h.faceH]}:null;
  }
  // The 3D stage and the performer share a canvas. The room is kept for this
  // one picture, the performer is drawn, and the room is laid back over them.
  // In front of a plain background or a painted world the canvas is opened
  // instead, and what lies under it shows. Torn along the same lines as on a
  // real camera; a card that refuses that gets an even fade.
  let roomed=false,idle=0,shade=null,even=false,blank=false,tried=0;
  function glass(gl){
    for(const own of [PEEL,undefined]){const g=root.RVSceneGlass?.create?.(gl,own);if(g?.init()){even=!own;return g;}}
    return {init:()=>false};
  }
  function peel(gl,k,flat,forget){
    if(even){k=k>.001?torn(blink):0;return k<=0||shade.render(3,k>=1?0:.5-Math.sin(Math.asin(2*k-1)/3),flat,null,forget);}
    const h=last||HOME;
    return shade.render(0,0,flat,at=>{gl.uniform4f(at[4],h.x,h.eye,h.faceW,h.faceH);gl.uniform2f(at[5],k,clock()%600);},forget);
  }
  // forget() tells the 3D engine that its card was used meanwhile. Asking the
  // card for the old settings instead makes the page wait seven times in every
  // picture, .2 ms each on an idle card and far longer on a busy one.
  function scene(gl,drawn,paint,forget){
    const flat=!drawn;let k=0;idle=0;roomed=false;
    try{
      // Made only once spells are on, and tried once unseen for each kind of
      // background, so the cast itself finds everything on the graphics card.
      if(!shade&&(primed||running?.hero))shade=glass(gl);
      if(shade?.init()){
        roomed=true;k=running?.hero?torn():0;
        // Fully gone: the performer keeps moving, but nothing of them is
        // coloured in. So nothing has to be kept and laid back, and a weak
        // computer has less to do than without the spell.
        if(k>=1){
          gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,0,0);
          try{paint();}finally{gl.disable(gl.SCISSOR_TEST);}
          if(flat){gl.colorMask(true,true,true,true);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);forget?.();}
          return;
        }
        const keep=()=>{const ok=flat?blank||shade.black():shade.save();blank=flat&&ok;return ok;};
        if(k>0){if(!keep()){k=0;roomed=false;}}
        else if(tried!==1+flat){tried=1+flat;if(keep())peel(gl,1e-4,flat,forget);}
      }
    }catch{k=0;roomed=false;}
    paint();
    try{if(k>0&&!peel(gl,k,flat,forget))roomed=false;}catch{roomed=false;}
  }
  // The graphics card was reset, so what was made on it is gone.
  function lost(){shade=null;roomed=blank=false;tried=0;}
  // Masks multiply their face by this. It is one again whenever time is up.
  function face(){
    if(!running||!mode.startsWith('mask'))return 1;
    const t=root.performance.now()/1000;
    return t<running.at||t>=running.until||t>=running.lease?1:1-gone(t-running.at,running.until-t);
  }
  // How far gone the performer is from a world of the mask's painter, 0 to 1:
  // a mask in front of it, or a hero with such a world behind.
  const away=()=>running?.hero?host():ss(.2,.8,1-face());

  // --- the empty room behind a real camera ------------------------------
  const HEAD='#version 300 es\nprecision highp float;\n';
  const VS=HEAD+'out vec2 uv;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(c.x,1.-c.y);gl_Position=vec4(c*2.-1.,0.,1.);}';
  // One tear for a camera, a hero and a mask. 0 keeps the host, 1 is the room.
  // p counts in the spell layer's 360 x 640, head is x, eye line, width, height.
  const TEAR=`
float tearHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float tearNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tearHash(i),tearHash(i+vec2(1,0)),f.x),mix(tearHash(i+vec2(0,1)),tearHash(i+vec2(1,1)),f.x),f.y);}
float tearFbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*tearNoise(p);p=p*2.03+7.1;a*=.5;}return s;}
float rvTear(vec2 p,vec4 head,float k,float t){
 if(k<=0.)return 0.;
 if(k>=1.)return 1.;
 // Torn like plumage: long strokes that follow the shoulders outward.
 vec2 d=p-vec2(head.x,head.y+.6*head.w);float side=atan(d.x,abs(d.y)+30.);
 float grain=tearFbm(vec2(side*9.,length(d)*.018-t*.25))*.62+tearFbm(p*.045)*.38;
 // The front runs from the crown down.
 float line=clamp((p.y-(head.y-head.w))/(640.-head.y+head.w),0.,1.)*.42+grain*.58;
 return smoothstep(line-.07,line+.04,k*1.22-.08);
}
`;
  const PEEL={names:['rvHead','rvCut'],fragment:HEAD+'in vec2 sceneUv;out vec4 o;uniform sampler2D rvPlate;uniform vec4 rvHead;uniform vec2 rvCut;'+TEAR+
    'void main(){float c=rvTear(vec2(sceneUv.x,1.-sceneUv.y)*vec2(360.,640.),rvHead,rvCut.x,rvCut.y);o=vec4(texture(rvPlate,sceneUv).rgb*c,c);}'};
  const FS=HEAD+`in vec2 uv;out vec4 o;uniform sampler2D room;uniform vec4 head,fix;uniform vec3 gain;uniform float k,t;`+TEAR+`
void main(){float cut=rvTear(uv*vec2(360.,640.),head,k,t);
 // The saved room itself, in today's light and exactly in its place. Nothing
 // else is ever drawn here.
 vec2 p=(uv-.5)*vec2(24.,42.),q=fix.xy+fix.z*p+fix.w*vec2(-p.y,p.x);
 vec3 c=min(texture(room,uv+q/vec2(24.,42.)).rgb*gain,1.);
 o=vec4(c*cut,cut);}`;
  // The camera picture as 48 x 84 fields, each the mean of 64 points. Quiet
  // enough to tell a phone that moved from one that is only a little noisy.
  const SW=48,SH=84,STILL=[0,0,0,0];
  const LOOK=HEAD+`in vec2 uv;out vec4 o;uniform sampler2D live;
void main(){vec3 c=vec3(0.);vec2 p=vec2(uv.x,1.-uv.y);
 for(int y=0;y<8;y++)for(int x=0;x<8;x++)c+=texture(live,p+(vec2(x,y)-3.5)/vec2(384.,672.)).rgb;
 o=vec4(c/64.,1.);}`;
  // The picture near a black hole: light from behind it is bent into a ring
  // and dragged round. At the rim the picture is exactly itself again.
  const BEND=HEAD+`in vec2 uv;out vec4 o;uniform sampler2D live;uniform vec4 hole;uniform float beat;
vec2 at(vec2 d,float r,float e,float s){float a=s,c=cos(a),n=sin(a);vec2 q=vec2(d.x*c-d.y*n,d.x*n+d.y*c)*(1.-e/(r*r));return clamp((hole.xy+q)/vec2(360.,640.),vec2(.002),vec2(.998));}
void main(){vec2 d=uv*vec2(360.,640.)-hole.xy;float r=max(length(d),1.),R=hole.z,far=min(R*9.,330.);
 if(r>=far){o=vec4(0.);return;}
 float edge=(1.-smoothstep(.30,.97,r/far))*hole.w;
 float e=R*(2.25+.35*beat);e=e*e*edge;float s=1.7*edge*exp(-r/(1.9*R));
 float w=R*(1.6+5.*(1.-beat));float ring=exp(-pow((r-w)/(.55*R),2.))*beat*beat*edge;e+=ring*r*R*.45;
 vec3 c=vec3(texture(live,at(d,r,e*.93,s)).r,texture(live,at(d,r,e,s)).g,texture(live,at(d,r,e*1.07,s)).b);
 float near=exp(-max(r-R,0.)/(1.5*R))*edge;
 c=c*(1.-.62*near)+vec3(.30,.05,.62)*near*(.35+.5*beat)*dot(c,vec3(.33))+vec3(.10,.02,.22)*ring;
 o=vec4(c,1.);}`;
  // Compiling can take seconds on a cold driver, so it happens in the
  // background. Until it is done the crows fly and the host stays visible.
  function ready(){
    // After a graphics reset it is made again. The saved room is still here.
    if(cover){if(!cover.gl.isContextLost())return cover;cover.el.remove?.();cover=setup=null;}
    if(setup==='off')return null;
    const doc=root.document,below=by('phonebg');
    if(!doc?.createElement||!below)return null;
    if(!setup){
      const el=doc.createElement('canvas');el.id='rvVanish';el.width=540;el.height=960;
      const gl=el.getContext?.('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,failIfMajorPerformanceCaveat:true});
      const quiet=gl?.getExtension('KHR_parallel_shader_compile');
      if(!quiet){setup='off';return null;}
      const link=main=>{const p=gl.createProgram();
        for(const [k,src] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,main]]){const x=gl.createShader(k);gl.shaderSource(x,src);gl.compileShader(x);gl.attachShader(p,x);}
        gl.linkProgram(p);return p;};
      setup={el,gl,p:link(FS),b:link(BEND),l:link(LOOK),done:quiet.COMPLETION_STATUS_KHR};
    }
    const {el,gl,p,b,l,done}=setup;
    if(gl.isContextLost()){setup=null;return null;}
    for(const q of [p,b,l])if(!gl.getProgramParameter(q,done))return null;
    for(const q of [p,l])if(!gl.getProgramParameter(q,gl.LINK_STATUS)){root.console?.warn?.('vanish: '+gl.getProgramInfoLog(q));setup='off';return null;}
    const tex=()=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);
      for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return x;};
    const at={};for(const k of ['room','head','fix','gain','k','t'])at[k]=gl.getUniformLocation(p,k);
    const bt={};if(gl.getProgramParameter(b,gl.LINK_STATUS))for(const k of ['live','hole','beat'])bt[k]=gl.getUniformLocation(b,k);
    el.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;opacity:0';
    below.after(el);
    const live=tex(),room=tex();
    // A phone that was nudged shows a hair's breadth more than was saved. There the room goes on like a mirror.
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.MIRRORED_REPEAT);
    const dot=tex(),eye=gl.createFramebuffer(),pack=gl.createBuffer();
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SW,SH*2,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,eye);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dot,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);gl.bufferData(gl.PIXEL_PACK_BUFFER,SW*SH*8,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    return cover={el,gl,p,at,b,bt,l,lt:gl.getUniformLocation(l,'live'),live,room,eye,pack,due:null,looked:-1e9,shown:null,match:null,fix:STILL,whole:false};
  }
  // --- looking at the camera --------------------------------------------
  // Two questions need a small copy of the camera picture: does the saved room
  // still fit, and is somebody still standing in it. Reading a canvas makes the
  // page wait until the graphics card has time, measured at up to 4.5 seconds.
  // So the card makes the copy, and it is picked up on a later turn, when the
  // card says it is done. One look at a time.
  // A room that was laid again is copied in the same look, beside the camera,
  // so both show the very same shot.
  function order(c,src,more){
    const {gl}=c,pics=more.room?[src,more.room]:[src];
    gl.bindFramebuffer(gl.FRAMEBUFFER,c.eye);gl.useProgram(c.l);gl.uniform1i(c.lt,0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.live);
    pics.forEach((pic,i)=>{gl.viewport(0,i*SH,SW,SH);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic);gl.drawArrays(gl.TRIANGLES,0,3);});
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,c.pack);gl.readPixels(0,0,SW,SH*pics.length,gl.RGBA,gl.UNSIGNED_BYTE,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    c.due={...more,sync:gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0),at:clock(),head:last||HOME};gl.flush();
  }
  // The camera shot follows the host. The whole room was kept, so it is laid
  // again exactly as the camera is shown now, before it is compared or drawn.
  // A shot that moved less than LOOSE page pixels since then is left alone.
  const LOOSE=.75;
  function slip(a,b){
    if(!a||a.W!==b.W||a.H!==b.H)return 1e9;
    const far=(x,s,x0,s0,W)=>max(abs(x-x0*s/s0),abs(x+(W-x0)*s/s0-W));
    return hypot(far(b.x,b.sx,a.x,a.sx,b.W),far(b.y,b.sy,a.y,a.sy,b.H));
  }
  function align(){
    const V=root.RVCameraView,w=plate?.wide?.whole,q=w&&V?.map?.();if(!q||slip(plate.laid,q)<LOOSE)return;
    const c=plate.page||(plate.page=new root.OffscreenCanvas(720,1280));
    if(!V.lay(w,c))return;
    plate.laid=q;plate.canvas=c;plate.small=null;if(cover){cover.shown=null;cover.whole=false;}
  }
  function pick(c){
    const {gl,due}=c;if(!due)return null;
    let px=null;
    if(gl.getSyncParameter(due.sync,gl.SYNC_STATUS)===gl.SIGNALED){
      px=new Uint8Array(SW*SH*(due.room?8:4));gl.bindBuffer(gl.PIXEL_PACK_BUFFER,c.pack);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,px);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    }else if(abs(clock()-due.at)<6)return null;
    gl.deleteSync(due.sync);c.due=null;return px&&{...due,px:px.subarray(0,SW*SH*4),small:due.room?px.subarray(SW*SH*4):due.small};
  }
  // Does the saved room still fit this camera and light, and where exactly does
  // it lie? The desk asks all through the show, so that is answered every few
  // seconds. When the ring fills or a cast was refused, twice a second.
  function glance(soon){
    const src=!ask&&!running&&plate&&phone(),c=src&&ready();if(!c)return;
    if(sums)return;
    const got=pick(c),t=clock();
    if(got?.plate===plate)weigh(got);
    if(!c.due&&!(abs(t-c.looked)<(soon||!fit?.45:2.4))){c.looked=t;heed();try{align();order(c,src,{plate,laid:plate.laid,small:plate.small,room:plate.small?null:plate.canvas});}catch{/* the next look */}}
  }
  // The sums take longer than one picture of the show may on a slow computer.
  // So they are done in small pieces, one after another, between the pictures.
  let sums=null;
  function weigh(got){
    const M=root.RVRoomMatch,of=plate,took=r=>{
      if(plate!==of||fit?.at>got.at)return;
      fit={gain:null,...r,at:got.at};
      if(fit.gain){good=fit;strange=null;}else strange??=got.at;
    };
    if(plate.laid===got.laid)plate.small=got.small;
    if(!M)return took({gain:[1,1,1]});
    const job=sums=M.find(got.small,got.px,got.head,fit);
    const on=()=>{if(sums!==job)return;let q={done:true};try{q=job.next();}catch{/* counts as moved */}if(q.done){sums=null;took(q.value);}else root.setTimeout(on,15);};
    on();
  }
  function fill(k,t,head){
    const c=cover;if(!c||!c.match||c.gl.isContextLost())return;
    try{align();}catch{/* the room stays where it was */}
    // Once the whole room is there, that picture simply stays until the shot moves.
    if(k>=1&&c.whole)return;c.whole=k>=1;
    const {gl,at}=c;
    gl.viewport(0,0,c.el.width,c.el.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(c.p);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,c.room);
    if(c.shown!==plate){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plate.canvas);c.shown=plate;}
    gl.uniform1i(at.room,1);gl.uniform4f(at.head,head.x,head.eye,head.faceW,head.faceH);
    gl.uniform4fv(at.fix,c.fix);gl.uniform3fv(at.gain,c.match);gl.uniform1f(at.k,k);gl.uniform1f(at.t,t%600);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // One unseen drawing of a new room, and once the dissolve of the cover while
  // it is clear as glass, so the cast itself has nothing to load.
  let dissolved=false;
  function rehearse(){
    if(!plate||running||bent)return;
    const c=ready();if(!c||c.shown===plate)return;
    const match=c.match;c.match=[1,1,1];
    try{fill(0,0,last||{x:180,eye:250,faceW:112,faceH:150});c.gl.flush();
      if(!dissolved){dissolved=true;c.el.animate([{opacity:'.004'},{opacity:'.004'}],{duration:200});}}catch{/* loads on the cast */}
    c.match=match;
  }
  // Shown by half-second animations that must be renewed. If the page, the
  // hands or the spell stop, the plain camera is back within half a second.
  let bent=null;
  function unbend(){now=null;if(!bent)return;try{bent.run.cancel();}catch{/* finished */}bent=null;}
  // Where a point of the real picture is seen now. The same sums as the
  // shader, solved for the outer image, so light on a face stays on it.
  let now=null;
  function through(x,y){
    if(!now||!bent)return {x,y,clear:1};
    const {h,R,k,beat}=now,dx=x-h.x,dy=y-h.y,d=hypot(dx,dy),far=min(R*9,330);
    if(d>=far)return {x,y,clear:1};
    const parts=r=>{
      const edge=(1-ss(.30,.97,r/far))*k,w=R*(1.6+5*(1-beat)),z=(r-w)/(.55*R),e=R*(2.25+.35*beat);
      return {s:1.7*edge*Math.exp(-r/(1.9*R)),q:r-(e*e*edge+Math.exp(-z*z)*beat*beat*edge*r*R*.45)/r};
    };
    let a=max(1,d),b=far;
    for(let i=0;i<22;i++){const m=(a+b)/2;if(parts(m).q<d)a=m;else b=m;}
    const r=(a+b)/2,z=atan2(dy,dx)-parts(r).s;
    return {x:h.x+cos(z)*r,y:h.y+sin(z)*r,clear:ss(.6*R,2.1*R,d)};
  }
  function bend(h,t,beat=0){
    if(!h||running||!mode.startsWith('cam')||![h.x,h.y,h.size,h.age,h.remain,t].every(Number.isFinite)||h.size<=0||h.remain<=0){unbend();return false;}
    const src=phone(),c=src&&ready();
    if(!c||!c.bt.hole){unbend();return false;}
    const {gl,el,bt}=c;beat=unit(beat);
    const k=ss(0,.6,h.age)*ss(0,.35,h.remain),R=23*h.size*(.12+.88*ss(0,.5,h.age))*(1+.10*beat);
    gl.viewport(0,0,el.width,el.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(c.b);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.live);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
    now={h:{x:h.x,y:h.y},R,k,beat};
    gl.uniform1i(bt.live,0);gl.uniform4f(bt.hole,h.x,h.y,R,k);gl.uniform1f(bt.beat,beat);gl.drawArrays(gl.TRIANGLES,0,3);
    if(!bent||t<bent.at||t-bent.at>.2){
      const old=bent;
      try{bent={at:t,run:el.animate([{opacity:'1'},{opacity:'1'}],{duration:500})};}catch{unbend();return false;}
      try{old?.run.cancel();}catch{/* finished */}
    }
    return true;
  }
  // Where the real face is right now, asked only when it matters.
  const clock=()=>root.performance.now()/1000;
  function seen(q){
    if(!q||![q.x,q.eye,q.faceW,q.faceH].every(Number.isFinite)||!(q.faceW>8))return;
    faced=clock();if(!running)last={x:q.x,eye:q.eye,faceW:q.faceW,faceH:q.faceH};
  }
  function heed(){
    const eye=root.RVRealCamera;
    try{if(eye?.tracking?.()){faced=clock();seen(root.RVSpellAnchor?.camera?.(eye.anchor?.(),by('maskcam')));}}catch{/* no face */}
  }
  // Why the spell cannot be cast right now, or null. Heroes and masks stand
  // in front of a finished world. A real camera needs its own empty room.
  // The newest look decides. It is a few seconds old, or half of one when a
  // ring has just been filled. Without one the cast waits, never the page.
  // Raised hands, a turned lamp or a phone that finds new light all look like
  // another room. So a room that has matched the host's view once is trusted,
  // with the last place that fitted. One that never did may show the host.
  // A room that has matched this camera once is not asked for again because of
  // a lamp or an arm. Only a view that stays another one for MOVED seconds is.
  const FRESH=6,ODD=20,MOVED=90;
  function gate(){
    if(!mode.startsWith('cam'))return null;
    if(!phone())return 'camera';
    const c=ready();if(setup==='off')return 'gpu';
    if(!plate)return 'save';
    if(!c)return 'wait';
    glance(true);if(good)return null;
    if(!fit||abs(clock()-fit.at)>FRESH)return 'wait';
    return fit.gain?null:'moved';
  }
  // The host steps out and the picture is taken by itself, once it is empty
  // and still. It is kept in memory, nothing is written.
  const FIRST=3,GIVEUP=30;
  function configure(m){
    const wall=root.Date?.now?.()??0,at=m?.roomAt;
    if(!(m?.on&&m.camMode)){ask=null;return;}
    // The phone can join after the first warm-up. Asking again is free.
    if(m.drawSpells&&!cover&&phone())ready();
    if(Number.isSafeInteger(at)&&at>asked&&wall-at>=0&&wall-at<2400){
      asked=at;failed='';heed();const t=clock();
      ask={from:t,count:t,first:null,prior:null,calm:0,person:true};
      const c=ready(),src=phone();if(c)pick(c);
      if(c&&src&&!c.due)try{order(c,src,{face:t-faced<.25});}catch{/* the first look comes with the first turn */}
      watch(ask);
    }
  }
  // The busiest parts of two small pictures. The columns round a face alone
  // tell whether the one who stood there has left.
  function change(a,b,face){
    if(!a||!b)return 0;
    const d=[],near=face?max(60,1.2*face.faceW):1e3,mid=face?.x??180;
    for(let y=0;y<SH;y+=2)for(let x=0;x<SW;x+=2){   // four fields as one
      if(abs((x+1)*7.5-mid)>=near)continue;
      let s=0;for(let j=0;j<3;j++){let u=0;for(const k of [0,1,SW,SW+1]){const i=(y*SW+x+k)*4+j;u+=a[i]-b[i];}s+=abs(u)/12;}
      d.push(s);
    }
    d.sort((p,q)=>q-p);const n=max(1,floor(d.length*.06));let s=0;for(let i=0;i<n;i++)s+=d[i];return s/n;
  }
  function watch(q){
    root.setTimeout?.(()=>{
      if(ask!==q)return;
      const src=phone(),t=clock();
      if(!src||t-q.from>GIVEUP){failed=!src?'camera':!q.prior?'busy':q.person?'person':'moving';ask=null;return;}
      heed();const c=ready(),got=c&&pick(c),away=t-faced;
      // A computer that never did this needs a moment first. The count starts when it can look.
      if(!c)q.count=t;
      const age=t-q.count;
      if(got){
        q.calm=q.prior&&change(q.prior,got.px)<(age>14?12:5)?q.calm+1:0;q.prior=got.px;
        if(got.face)q.first??=got;
        // The host is out when no face is seen and the place where they stood looks different.
        // Not a face and not a movement for many seconds is as good.
        q.person=!(away>1.1&&(!q.first||change(q.first.px,got.px,q.first.head)>9)||away>6&&q.calm>7);
        // The picture that is kept is the very one that was looked at, and it has
        // been the same for long enough that nobody is just walking through.
        if(!q.person&&q.calm>(q.first?2:3)&&got.shot){keep(got);return;}
      }else if(away<1.1){q.person=true;q.calm=0;}
      if(c&&!c.due)try{order(c,src,{face:away<.25,...(age>=FIRST-.6&&q.calm>1?{shot:copy(src),wide:wide()}:null)});}catch{/* next turn */}
      watch(q);
    },500);
  }
  function copy(src){const s=new root.OffscreenCanvas(720,1280);s.getContext('2d').drawImage(src,0,0,720,1280);return s;}
  // The next whole camera picture, for a shot that will show another part of it
  // later. One that comes late could already have the host in it again.
  function wide(){const w={},soon=clock()+.4;root.RVCameraView?.save?.(p=>{if(clock()<soon)w.whole=p;});return w;}
  function keep(q){
    ask=sums=null;failed='';plate={canvas:q.shot,small:q.px,wide:q.wide};fit={at:q.at,gain:[1,1,1],fix:STILL,cost:0};good=strange=null;
    warm();rehearse();
  }
  // For the desk, about once a second. So a moved phone shows before the spell
  // is needed and not in the middle of it.
  function room(){
    if(ask)return {state:'waiting',step:ask.person?'out':'still',seconds:ask.person?max(0,Math.ceil(FIRST-(clock()-ask.count))):max(1,3-ask.calm)};
    if(!plate)return {state:'none',...(failed?{why:failed}:null)};
    glance();if(!running)rehearse();
    return {state:'saved',fits:!phone()||strange===null||clock()-strange<(good?MOVED:ODD)};
  }

  // --- crows ------------------------------------------------------------
  // Eight wing positions drawn once, black with a cold rim so the birds
  // read on a dark stage, a camera picture and a light room.
  let sprites=null,puff=null;
  const FR=10,SZ=192;
  function leaf(c,x,y,a,l,w){
    const dx=cos(a),dy=sin(a);c.moveTo(x,y);
    c.bezierCurveTo(x+dx*l*.3-dy*w,y+dy*l*.3+dx*w,x+dx*l*.8-dy*w*.8,y+dy*l*.8+dx*w*.8,x+dx*l,y+dy*l);
    c.bezierCurveTo(x+dx*l*.75+dy*w*.5,y+dy*l*.75-dx*w*.5,x+dx*l*.3+dy*w*.6,y+dy*l*.3-dx*w*.6,x,y);
  }
  function wing(c,lift,far){
    // lift +1 = raised, -1 = down. The hand lags behind the arm.
    const s=far?.9:1,sx=far?5:0,sy=-4;
    const a=-PI/2*lift-(far?.18:.0)+PI*.06,arm=29*s,ex=sx+cos(a+PI*.08)*arm*.62,ey=sy+sin(a+PI*.08)*arm;
    const b=a-lift*.5-.28,hx=ex-6*s+cos(b)*8*s,hy=ey+sin(b)*13*s;
    c.beginPath();c.moveTo(sx+13,sy);c.quadraticCurveTo(ex+8,ey+(sy-ey)*.2,hx+3,hy);
    c.quadraticCurveTo(ex-20,ey+(sy-ey)*.35,sx-19,sy+3);c.closePath();c.fill();
    c.beginPath();
    for(let i=0;i<7;i++){const q=i/6;leaf(c,mix(hx,ex-5,q*.75),mix(hy,ey,q*.75),b-.12-q*(1.05+.28*abs(lift))*(lift>=0?-1:1)*-1-PI*.0+(-PI*.18-q*.45)*(lift>=0?1:-1),(36-13*q)*s,3.4*s);}
    for(let i=0;i<6;i++){const q=i/5;leaf(c,mix(ex-3,sx-7,q),mix(ey,sy,q),PI*.98-(lift>=0?-1:1)*(.62-.42*q),(21-3*q)*s,3.6*s);}
    c.fill();
  }
  function bird(c,lift){
    c.save();c.globalAlpha=.86;wing(c,lift,true);c.restore();
    c.beginPath();c.moveTo(-23,2);c.bezierCurveTo(-13,-8,6,-10,17,-8);c.bezierCurveTo(22,-13,31,-12,33,-6.5);
    c.quadraticCurveTo(40,-6,46,-2.4);c.quadraticCurveTo(38,-2,32,-1.5);c.bezierCurveTo(24,5,-2,11,-23,2);c.fill();
    c.beginPath();for(let i=-2;i<=2;i++)leaf(c,-19,1.5,PI+i*.13,27-abs(i)*2,3.7);c.fill();
    wing(c,lift,false);
  }
  function build(){
    const make=(w,h)=>{const c=new root.OffscreenCanvas(w,h);return {c,g:c.getContext('2d',{willReadFrequently:true})};};   // plain memory: never waits for a busy graphics card
    const list=[];
    for(let i=0;i<FR;i++){
      const lift=cos(i/FR*tau)*.92,ink=make(SZ,SZ),out=make(SZ,SZ);
      if(!ink.g||!out.g)return null;
      const pose=g=>{g.translate(SZ/2,SZ/2);g.scale(1.25,1.25);};
      ink.g.save();pose(ink.g);ink.g.fillStyle='#000';bird(ink.g,lift);ink.g.restore();
      // Offset copies make a thin rim, silver above and crimson below.
      const tint=(col,dx,dy,a)=>{const m=make(SZ,SZ);m.g.drawImage(ink.c,0,0);m.g.globalCompositeOperation='source-in';m.g.fillStyle=col;m.g.fillRect(0,0,SZ,SZ);out.g.globalAlpha=a;out.g.drawImage(m.c,dx,dy);};
      tint('#d3142f',.9,1.6,.62);tint('#e9edf5',-.4,-1.7,.8);
      const body=make(SZ,SZ);body.g.drawImage(ink.c,0,0);body.g.globalCompositeOperation='source-in';
      const s=body.g.createLinearGradient(0,20,0,SZ-20);s.addColorStop(0,'#33363d');s.addColorStop(.42,'#131417');s.addColorStop(.7,'#070708');s.addColorStop(1,'#2c070d');
      body.g.fillStyle=s;body.g.fillRect(0,0,SZ,SZ);out.g.globalAlpha=1;out.g.drawImage(body.c,0,0);
      list.push(out.c);
    }
    const p=make(128,128);
    for(let i=0;i<34;i++){const a=hash(i)*tau,d=36*Math.sqrt(hash(i+50)),x=64+cos(a)*d,y=64+sin(a)*d,r=11+17*hash(i+90),q=p.g.createRadialGradient(x,y,0,x,y,r);
      q.addColorStop(0,'rgba(16,16,17,.27)');q.addColorStop(.6,'rgba(11,11,12,.12)');q.addColorStop(1,'rgba(8,8,9,0)');p.g.fillStyle=q;p.g.fillRect(x-r,y-r,r*2,r*2);}
    puff=p.c;return list;
  }
  function crow(c,x,y,size,angle,beat,alpha,flip,blur){
    const f=sprites[((floor(beat*FR)%FR)+FR)%FR];if(alpha<=.01||size<.4)return;
    c.save();c.translate(x,y);c.rotate(angle);if(flip)c.scale(1,-1);
    const s=size/100;
    if(blur>1){c.globalAlpha*=alpha*.34;for(let i=0;i<3;i++)c.drawImage(f,-SZ/2*s-i*blur,-SZ/2*s,SZ*s,SZ*s);}
    else{c.globalAlpha*=alpha;c.drawImage(f,-SZ/2*s,-SZ/2*s,SZ*s,SZ*s);}
    c.restore();
  }
  function feather(c,x,y,a,l,k){
    c.save();c.translate(x,y);c.rotate(a);c.globalAlpha*=k;c.fillStyle='#0b0b0c';c.strokeStyle='#a9adb6';c.lineWidth=.35;
    c.beginPath();leaf(c,-l/2,0,0,l,l*.15);c.fill();c.beginPath();c.moveTo(-l*.62,0);c.quadraticCurveTo(0,l*.05,l*.46,0);c.stroke();c.restore();
  }
  // A point inside the host: crown first, shoulders last.
  function spot(seed,h){
    const q=hash(seed),top=h.eye-.62*h.faceH,y=mix(top,min(630,h.eye+2.5*h.faceH),q),chin=h.eye+.53*h.faceH;
    const w=y<chin?.55*h.faceW:mix(.5,1.45,unit((y-chin)/(.6*h.faceH)))*h.faceW;
    return {x:h.x+(hash(seed+7)*2-1)*w,y,q};
  }
  function make(seed,h,still){
    const n=still?14:76,list=[];
    for(let i=0;i<n;i++){
      const s=seed*131+i*17,p=spot(s,h),near=hash(s+3)>.83,side=p.x<h.x?-1:1;
      const a=-PI/2+side*(.25+1.25*hash(s+4))+(hash(s+5)-.5)*.5,v=near?250+150*hash(s+6):205+190*hash(s+6);
      // Nothing sits on the eyes or the mouth while the face is solid. Its
      // crows leave as it goes and land before it shows. The last ones land
      // on hair, arms and coat as the host turns solid.
      const clear=hypot((p.x-h.x)/(.5*h.faceW),(p.y-h.eye-.06*h.faceH)/(.5*h.faceH))<1,
        from=clear?.39+hash(s+8)*.14:OUT[0]-.06+p.q*.42+hash(s+8)*.16,to=LAND+(clear?-.32:.18)-p.q*.12-hash(s+9)*.5;
      list.push({p,a,v,near,side,from,to,size:(near?46:21)+15*hash(s+10),curl:(hash(s+11)-.5)*1.3,rate:4.6+2.6*hash(s+12),ph:hash(s+13),
        b:-PI/2+side*(.2+1.5*hash(s+14)),w:215+150*hash(s+15)});
    }
    return list;
  }
  function birds(c,age,left,h){
    for(const b of flock.list){
      const q=age-b.from;
      if(q>-.02&&q<2.1&&left>1.05){
        const u=max(0,q),d=b.v*(u*.55+u*u*.62),a=b.a+b.curl*u*.6,x=b.p.x+cos(b.a)*d*.92+cos(a)*d*.08,y=b.p.y+sin(a)*d+18*u*u;
        const size=b.size*(.35+.65*ss(0,.22,u))*(b.near?1+2.7*u*u:1-.12*u);
        crow(c,x,y,size,atan2(sin(a),abs(cos(a))+.35)*.8*(1),b.ph+age*b.rate*(1.3-.25*min(1,u)),ss(-.02,.05,q)*(1-ss(1.5,2.05,u)),false,b.near?size*.045*u:0,b.side);
      }
      // The way back counts down to the end, whenever that comes.
      const r=left-(LONG-b.to);
      if(r>0&&r<1.5&&age>1.2){
        const d=b.w*(r*.36+r*r*.85),a=b.b+b.curl*r*.7,x=b.p.x+cos(a)*d,y=b.p.y+sin(a)*d*.95;
        crow(c,x,y,b.size*(b.near?1:.92)*mix(.35,1,ss(0,.3,r)),.25+.4*sin(b.ph*9),b.ph+age*b.rate,ss(0,.08,r)*(1-ss(1.25,1.5,r)),false,0,-b.side);
      }
    }
    // They all fly off. Nothing is left in the empty room until the return.
  }
  const plain=crow;
  crow=function(c,x,y,size,angle,beat,alpha,flip,blur,side=1){
    c.save();c.translate(x,y);c.scale(side<0?-1:1,1);plain(c,0,0,size,angle,beat,alpha,flip,blur);c.restore();
  };
  function smoke(c,age,left,h,k){
    for(let i=0;i<30;i++){
      const s=flock.seed*71+i*23,p=spot(s,h);
      // Soot thrown off by the wings, gone in a second. Never a body.
      for(const u of [(age-(OUT[0]-.04+p.q*.4))/.85,(1.17-(1-p.q)*.34-left)/.85]){
        if(u<=0||u>=1)continue;
        const r=(30+34*hash(s+3))*(.55+1.05*u),x=p.x+(hash(s+4)-.5)*46*u,y=p.y-52*u;
        // Clear of the face, so the host is never seen through dirt.
        const near=hypot((x-h.x)/(h.faceW*.5+r*.62),(y-h.eye-.08*h.faceH)/(h.faceH*.52+r*.62)),clean=ss(1,1.35,near);
        if(clean<=0)continue;
        c.save();c.globalAlpha*=k*clean*sin(PI*Math.pow(u,.55))*.36;c.translate(x,y);c.rotate(hash(s+5)*tau+u*.9);c.drawImage(puff,-r,-r,r*2,r*2);c.restore();
      }
    }
  }
  function feathers(c,age,left,h){
    for(let i=0;i<22;i++){
      const s=flock.seed*37+i*29,p=spot(s,h),u=age-(OUT[0]+.1+p.q*.5);if(u<=0||u>3.4)continue;
      const x=p.x+(hash(s+2)-.5)*150*(1-Math.exp(-2*u))+sin(u*2.4+i)*13,y=p.y-46*(1-Math.exp(-3*u))+37*u+5*u*u;
      feather(c,x,y,sin(u*2.4+i)*.9+i,9+8*hash(s+6),min(1,u*6)*(1-ss(2.4,3.4,u)));
    }
  }
  // Before the spell: plumes grow out of the joined hands into two wings, fed
  // by feathers the body gives off. Fully open means it goes.
  let quill=null;
  function plume(){
    const o=new root.OffscreenCanvas(256,80),g=o.getContext('2d',{willReadFrequently:true});if(!g)return null;
    g.translate(12,40);
    const vane=(w,col)=>{g.fillStyle=col;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(40,-15*w,150,-19*w,228,-5);g.bezierCurveTo(212,11*w,120,17*w,0,0);g.fill();};
    g.save();g.translate(1.5,3);vane(1.05,'#c8122e');g.restore();g.save();g.translate(-1,-2.2);vane(1,'#f0f2f6');g.restore();
    const s=g.createLinearGradient(0,-18,0,16);s.addColorStop(0,'#3d4149');s.addColorStop(.35,'#17181b');s.addColorStop(.62,'#050506');s.addColorStop(1,'#37080f');vane(1,s);
    g.lineCap='round';
    for(let i=0;i<34;i++){const x=22+i*5.9,up=i%2,l=(up?-13:11)*(1-pow2(i/34));g.strokeStyle=up?'rgba(190,196,208,.26)':'rgba(214,40,58,.24)';g.lineWidth=.9;g.beginPath();g.moveTo(x,-1);g.quadraticCurveTo(x+7,l*.6,x+17,l);g.stroke();}
    g.strokeStyle='#d8b36a';g.lineWidth=1.5;g.beginPath();g.moveTo(-6,1);g.quadraticCurveTo(110,-5,214,-4);g.stroke();
    return o;
  }
  const pow2=x=>x*x;
  function forming(c,f,t,still,h){
    if(!quill)quill=plume();if(!quill)return;
    const q=f.progress,L=(f.size||48)*1.05,base=c.globalAlpha;
    if(!still)for(let i=0;i<20;i++){
      const s=i*37+5,p=spot(s,h),u=(t*(.9+.7*q)+hash(s+2))%1,e=u*u*(3-2*u),bow=sin(u*PI)*(hash(s+3)-.5)*70;
      feather(c,mix(p.x,f.x,e)+bow,mix(p.y,f.y,e)-20*sin(u*PI),atan2(f.y-p.y,f.x-p.x)+sin(u*7+i),9+7*hash(s+4),sin(u*PI)*ss(.02,.35,q));
    }
    const n=11,beat=sin(t*5.2)*.035*q;
    for(const row of [0,1])for(const side of [-1,1])for(let i=n-1;i>=0;i--){
      const v=i/(n-1),k=ss(0,.42,q*1.42-v*.72-row*.10);if(k<=.01)continue;
      const a=-PI/2+side*(mix(.10,1.62,pow2(v)*.35+v*.65)*mix(.35,1,ss(0,1,q))+beat*(1+v)),l=L*(row?1.05:1.75)*(1-.36*v+.20*sin(PI*v))*k;
      c.save();c.globalAlpha=base*min(1,k*1.6);c.translate(f.x+side*(4+7*v),f.y+L*.34+9*v);c.rotate(a);if(side<0)c.scale(1,-1);
      c.drawImage(quill,-l*.05,-l*.15,l*1.12,l*.35*(row?1.25:1));c.restore();
    }
    c.globalAlpha=base;
  }
  // The way back, on the picture itself: two engraved gold palms that come
  // together. No words: those are on the host's desk. It shows once, when the birds are gone (Dec 25, late).
  const HAND='M-9 27C-10 17-15 9-17 0C-18-4-14-6-12-2L-9 5L-11-19C-11-24-6-24-5-19L-3-3L-3-26C-3-31 3-31 3-26L4-3L7-22C8-27 13-26 12-21L10 1L15-12C17-16 21-14 20-10L14 12C12 19 11 22 11 27Z';
  let card=null,shown=null;
  function cards(){
    const o=new root.OffscreenCanvas(480,300),g=o.getContext('2d');if(!g||!root.Path2D)return null;
    const p=new root.Path2D(HAND),gold=g.createLinearGradient(0,-30,0,28);gold.addColorStop(0,'#fff0c4');gold.addColorStop(.45,'#d8a94f');gold.addColorStop(1,'#8a5a1e');
    // The left hand. Its thumb points right. The other one is its mirror.
    g.save();g.translate(80,90);g.scale(2.5,2.5);g.lineJoin='round';g.shadowColor='#000c';g.shadowBlur=9;g.fillStyle='#16080cd8';g.fill(p);g.shadowBlur=0;g.strokeStyle='#5d0d1c';g.lineWidth=3;g.stroke(p);g.strokeStyle=gold;g.lineWidth=1.5;g.stroke(p);g.restore();
    return o;
  }
  function cue(c,age,call,hand,t,still){
    if(age<2.1){shown=null;return;}
    shown??=t;
    const k=ss(2.1,2.7,age)*(1-ss(6,7,t-shown));if(k<=.01||!card&&!(card=cards()))return;
    const near=max(call,still?.6:ss(.15,.75,.5-.5*cos((age-2.1)*2.1))),x=mix(47,24,near);
    c.save();c.globalAlpha*=k;c.translate(180,410);
    for(const s of [-1,1]){c.save();c.translate(s*x,0);if(s>0)c.scale(-1,1);c.drawImage(card,0,0,160,180,-34,-38,68,76.5);c.restore();}
    c.restore();
  }
  function draw(c,{t,veil,fold,head,reduced=false,hands,beat=0}){
    if(!veil){stop();if(!fold)return false;}
    if(!sprites)sprites=build();
    if(!sprites)return false;
    if(head&&[head.x,head.eye,head.faceW,head.faceH].every(Number.isFinite)&&head.faceW>8)
      last=last&&running?{x:mix(last.x,head.x,.35),eye:mix(last.eye,head.eye,.35),faceW:mix(last.faceW,head.faceW,.2),faceH:mix(last.faceH,head.faceH,.2)}:{x:head.x,eye:head.eye,faceW:head.faceW,faceH:head.faceH};
    const h=last||{x:180,eye:250,faceW:112,faceH:150};
    if(!veil){glance(true);forming(c,fold,t,reduced,h);return true;}
    const age=t-veil.at,left=veil.until-t;
    if(!running||running.token!==veil.token){start(veil,t);flock={seed:veil.seed,list:make(veil.seed,h,reduced)};}
    else renew(veil,t);
    if(running.hides&&mode.startsWith('cam'))fill(gone(age,left),t,h);
    if(!reduced)smoke(c,age,left,h,1);
    feathers(c,age,left,h);birds(c,age,left,h);
    if(!veil.home)cue(c,age,unit(veil.call||0),!!hands?.length,t,reduced);
    return true;
  }
  // Sprites and the cover program are made before the first use.
  // Returns true once nothing is left to prepare.
  // On a slow disk the first use of anything holds the picture, even the first
  // turn of the pen did. So a whole flock flies once on a sheet nobody sees.
  let primed=false;
  function prime(){
    if(primed||running||!sprites||!quill)return;primed=true;
    const h={x:180,eye:250,faceW:112,faceH:150};
    try{
      const g=new root.OffscreenCanvas(360,640).getContext('2d');flock={seed:1,list:make(1,h,false)};
      for(const [age,left] of [[.55,9],[1.4,9],[4,9],[6,.95]]){smoke(g,age,left,h,1);feathers(g,age,left,h);birds(g,age,left,h);}cue(g,4,0,true,4,true);shown=null;
      forming(g,{x:180,y:430,progress:.9,size:48},0,false,h);
    }catch{/* drawn on first use */}
    flock=null;
  }
  function warm(){if(!sprites)sprites=build();if(!quill)quill=plume();prime();return !(mode.startsWith('cam')&&phone())||!!ready()||setup==='off';}
  return Object.freeze({draw,bend,through,view,face,host,away,tear,TEAR,scene,lost,configure,gate,seen,room,warm,stop,status:()=>({hides:!!running?.hides,mode,room:room().state,matched:!!cover?.match})});
});
