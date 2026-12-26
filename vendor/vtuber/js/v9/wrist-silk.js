// ReactivVibeAI 2.8 / Flow. One piece of silk per measured wrist.
// Integrated hosts draw in their existing HDR target before hands and bloom.
// The two native hosts project the same material onto a transparent layer.
// Input units: [0,1] image coordinates, top left. t in seconds, sample in ms.
(function (root) {
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), unit=x=>clamp(x,0,1);
  const mix=(a,b,k)=>a+(b-a)*k;
  function smooth(a,b,x){const t=unit((x-a)/(b-a));return t*t*(3-2*t);}
  const ok=p=>!!p&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
  const TAU=2*Math.PI, LIFE=.5, MAX_STRIPS=4, MAX_ROWS=105, MAX_COLS=27, MAX_SPARKS=252;
  const SETTINGS={
    low: {rows:42,cols:10,sparks:68,rate:64},
    med: {rows:72,cols:16,sparks:136,rate:123},
    high:{rows:104,cols:26,sparks:MAX_SPARKS,rate:225}
  };
  const levels=['low','med','high'];
  let quality='auto';
  const clean=q=>q==='medium'?'med':levels.includes(q)?q:'auto';
  const setQuality=q=>quality=clean(q);
  // Each stream carries a two-float material attribute after its geometry:
  // the wardrobe choice and position along the silk (frozen at spark birth).
  const CLOTH_STRIDE=14, SPARK_STRIDE=10;
  const palette=Object.freeze({crimson:0,blue:1,pink:2,gradient:3,granite:4,gold:5,violet:6,mint:7,aurora:8,lime:9,copper:10,ivory:11});
  const shade=id=>typeof id==='string'&&Object.hasOwn(palette,id)?palette[id]:palette.crimson;
  function sideOf(value){
    if(typeof value!=='string')return null;
    const s=value.toLowerCase();
    return s==='left'||s==='l'?'left':s==='right'||s==='r'?'right':null;
  }
  // Linear HDR swatches. Woven pile, raised fold, selvedge, incandescent
  // filament and cooling embers have separate responses to light. Do the
  // colour work per row vertex, leaving both wrists in the same depth sort.
  const DYE_V=`
    flat out float vPaint;
    out vec3 vPile,vRidge,vRim,vCore,vAsh;
    struct Dye { vec3 pile; vec3 ridge; vec3 rim; vec3 core; vec3 ash; };
    const Dye cobalt=Dye(vec3(.003,.051,1.), vec3(.006,.19,1.17), vec3(.028,.53,1.24),
                         vec3(4.16,6.25,8.1), vec3(.044,.47,1.12));
    const Dye fuchsia=Dye(vec3(.99,.0017,.24), vec3(1.08,.008,.37), vec3(1.15,.061,.63),
                         vec3(7.9,4.1,6.42), vec3(1.08,.10,.45));
    const Dye scarlet=Dye(vec3(1.,.0026,.03), vec3(1.,.007,.016), vec3(1.,.061,.007),
                         vec3(7.2,4.66,2.9), vec3(1.,.298,.0165));
    const Dye nickel=Dye(vec3(.072,.087,.111), vec3(.245,.297,.371), vec3(.54,.66,.79),
                        vec3(6.01,6.51,7.16), vec3(.61,.72,.82));
    const Dye honey=Dye(vec3(.82,.205,.005), vec3(1.,.398,.016), vec3(1.08,.66,.081),
                       vec3(7.6,6.41,3.33), vec3(1.,.45,.036));
    const Dye iris=Dye(vec3(.205,.007,.91), vec3(.36,.016,1.13), vec3(.61,.17,1.27),
                      vec3(6.36,4.42,8.35), vec3(.49,.134,1.1));
    const Dye jade=Dye(vec3(.002,.55,.235), vec3(.015,.82,.432), vec3(.15,.97,.655),
                      vec3(4.31,7.55,6.18), vec3(.046,.84,.47));
    const Dye lagoon=Dye(vec3(.001,.637,.591), vec3(.005,.85,.963), vec3(.055,.98,1.04),
                        vec3(4.1,7.27,7.6), vec3(.039,.816,.93));
    const Dye citron=Dye(vec3(.12,.57,.001),vec3(.27,.88,.01),vec3(.51,1.12,.04),
                          vec3(5.98,8.1,3.09),vec3(.36,1.05,.033));
    const Dye copperMetal=Dye(vec3(.72,.061,.008),vec3(.99,.159,.023),vec3(1.04,.38,.084),
                              vec3(7.95,5.39,3.67),vec3(1.,.234,.03));
    const Dye pearl=Dye(vec3(.38,.285,.152),vec3(.55,.444,.275),vec3(.92,.82,.581),
                        vec3(7.34,6.89,5.55),vec3(.91,.81,.54));
    Dye dyeMix(Dye a,Dye b,float x){
      return Dye(mix(a.pile,b.pile,x),mix(a.ridge,b.ridge,x),mix(a.rim,b.rim,x),
                 mix(a.core,b.core,x),mix(a.ash,b.ash,x));
    }
    void colourSilk(vec2 code){
      vPaint=code.x;
      int id=int(code.x);
      Dye silk=scarlet;
      if(id==${palette.blue})silk=cobalt;
      else if(id==${palette.pink})silk=fuchsia;
      else if(id==${palette.gradient}){
        silk=dyeMix(cobalt,fuchsia,smoothstep(.054,.48,code.y));
        silk=dyeMix(silk,scarlet,smoothstep(.53,.89,code.y));
      }
      else if(id==${palette.granite})silk=nickel;
      else if(id==${palette.gold})silk=honey;
      else if(id==${palette.violet})silk=iris;
      else if(id==${palette.mint})silk=jade;
      else if(id==${palette.lime})silk=citron;
      else if(id==${palette.copper})silk=copperMetal;
      else if(id==${palette.ivory})silk=pearl;
      else if(id==${palette.aurora}){
        silk=dyeMix(lagoon,cobalt,smoothstep(.025,.49,code.y));
        silk=dyeMix(silk,iris,smoothstep(.48,.91,code.y));
      }
      vPile=silk.pile; vRidge=silk.ridge; vRim=silk.rim; vCore=silk.core; vAsh=silk.ash;
    }`;
  const DYE_F=`
    flat in float vPaint;
    in vec3 vPile,vRidge,vRim,vCore,vAsh;
    // Keep the original crimson shader's exact constants on every layer.
    vec3 ink(vec3 crimson,vec3 custom){return vPaint<.5?crimson:custom;}`;

  // Coordinates on the sheet are in picture heights so that a turn has the
  // same radius on a portrait, horizontal, cropped or mirrored camera.
  const KEEP=`
    uniform vec4 uFace;
    uniform vec3 uLeft,uRight;
    float handKeep(vec2 p,vec3 h){
      return h.z>0.?smoothstep(.59,1.11,length(p-h.xy)*h.z):1.;
    }
    float keep(vec2 p){
      float face=uFace.z>0.?smoothstep(.92,1.19,length((p-uFace.xy)*uFace.zw)):1.;
      return face*handKeep(p,uLeft)*handKeep(p,uRight);
    }`;
  const CLOTH_V=`#version 300 es
  precision highp float;
  layout(location=0) in vec4 aSurface;
  layout(location=1) in vec4 aWeft;
  layout(location=2) in vec4 aFolds;
  layout(location=3) in vec2 aDye;
  uniform float uAspect;
  out vec4 vSurface,vWeft,vFolds;
  ${DYE_V}
  void main(){
    colourSilk(aDye);
    vSurface=aSurface; vWeft=aWeft; vFolds=aFolds;
    gl_Position=vec4(2.*aSurface.x/uAspect-1.,1.-2.*aSurface.y,0.,1.);
  }`;
  const CLOTH_F=`#version 300 es
  precision highp float;
  in vec4 vSurface,vWeft,vFolds;
  out vec4 color;
  uniform float uMusic;
  ${KEEP}
  ${DYE_F}
  // Filaments stay in material space. Fade subpixel strands away instead of
  // letting them twinkle when the wrist rolls an edge towards the camera.
  float thread(float a){
    return .5+.5*cos(a)*(1.-smoothstep(.98,3.46,fwidth(a)));
  }
  float twist(vec2 k){
    vec3 p=fract(k.xyx*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
  }
  float yarnNoise(float across,float along){
    vec2 a=vec2(across,along),k=floor(a),u=fract(a);u=u*u*(3.-2.*u);
    float n=mix(mix(twist(k),twist(k+vec2(1,0)),u.x),
                mix(twist(k+vec2(0,1)),twist(k+vec2(1)),u.x),u.y);
    return .5+(n-.5)*(1.-smoothstep(.68,1.39,fwidth(across)));
  }
  float line(float x,float r,float pix){
    return 1.-smoothstep(r,r+pix,abs(x));
  }
  void main(){
    float v=vWeft.x, phase=vWeft.y, opacity=vWeft.z, speed=vWeft.w;
    float fold=vFolds.x, lip=vFolds.y, roll=vFolds.z, front=vFolds.w;
    float s=phase*.07634, a=phase+v*.26;
    float px=clamp(fwidth(v),.001,.26);
    float d=v-fold, e=v-lip;
    // Analytical normal of the rolled cross-section. Interpolation along
    // the row removes the hard facets of a per-triangle lighting derivative.
    float slope=-.34*d*inversesqrt(d*d+.009)+.17*e*inversesqrt(e*e+.01)
      +.442*cos(v*4.7+phase*.54)+.36*v*(.5+.5*roll);
    float cs=.24+.76*sqrt(max(.0,1.-roll*roll));
    vec2 norm=normalize(vec2(roll+cs*slope,cs-roll*slope));
    float key=max(0.,norm.y*.644+norm.x*vSurface.w);
    float rim=1.-abs(norm.y);
    float satin=pow(clamp(.86*norm.y-.54*norm.x,0.,1.),12.);
    float hotFacing=clamp(.55+.45*cos(a*.97+1.6*v+roll),0.,1.);
    float knot=yarnNoise(v*3.05,phase*.74);
    float bend=.081*sin(phase*.93+2.32*v)+.042*cos(s*21.2+v*3.91)+.083*(knot-.5);
    float warp=v+bend+.0095*sin(v*13.3+phase*.67);
    float velvet=yarnNoise(warp*9.4,phase*.622);
    float grain=yarnNoise(warp*34.,phase*.27);
    float spun=yarnNoise(warp*80.,phase*.42);
    // Coarse spun strands layered with a finer weft. Their wavelength
    // changes continuously with the amount of silk visible to the lens.
    float yarn=thread(warp*103.+sin(warp*24.+s*7.)*2.15);
    float fil=thread(warp*261.+.95*sin(v*28.+s*11.));
    float cable=thread(warp*46.+2.2*sin(v*7.7+phase*.53));
    float fibre=.18*fil*fil+.13*yarn*yarn+.065*cable+.57*grain*grain+.21*spun;
    float ribbons=mix(knot,velvet,.57);
    float raised=exp(-abs(d)*7.6);
    float u=abs(d+.013*sin(6.7*v+phase*1.73));
    float hot=line(u,.007+.009*hotFacing,.008+1.34*px);
    float secondary=exp(-abs(e)*27.)*(.39+.61*hotFacing);
    float edge=exp(-abs(1.-abs(v))*28.);
    float keyLine=exp(-u*22.);
    float fall=1.-smoothstep(.61,.995,abs(v));
    float slopeLight=.12+.26*key+.37*satin+.11*rim+.14*ribbons;
    float threadLight=.077+.72*fibre+.16*cable+.42*pow(velvet,2.);
    float streak=thread(warp*20.2+s*7.2+2.7*cos(v*3.6+phase*.66));
    float brightness=clamp(1.45*slopeLight*threadLight,.01,1.);
    vec3 body=mix(ink(vec3(.003,.000011,.00021),vPile*.003),
                  ink(vec3(.84,.0022,.025),vPile*.84),brightness*brightness);
    body+=ink(vec3(.129,.00033,.0072),vPile*.129)*streak*(.04+.96*fibre*velvet);
    body+=ink(vec3(.49,.0034,.008),vRidge*.49)*raised*(.32+.64*fibre+.343*grain);
    body+=ink(vec3(.09,.00021,.00171),vPile*.09)*pow(max(.0,spun),3.);
    body+=ink(vec3(.064,.00058,.0026),vRidge*.064)*hotFacing*hotFacing*velvet;
    body+=ink(vec3(.34,.004,.003),vRidge*.34)*secondary;
    // The hot fold, edge glints and white centre retain separate colours.
    vec3 lit=ink(vec3(1.31,.08,.009),1.31*vRim)*keyLine*(.36+.61*fibre+.44*hotFacing);
    lit+=ink(vec3(.64,.028,.007),.64*vRim)*edge*(.16+.28*hotFacing+.68*fibre);
    lit+=ink(vec3(1.4,.125,.031),vRim*1.02+vAsh*.38)*line(e,.002,.003+px*.77)*(.12+.62*hotFacing);
    lit+=ink(vec3(7.2,4.66,2.9),vCore)*hot*(.58+.53*hotFacing+.37*front);
    float ember=thread(55.*warp+6.*knot+phase*.73);
    float echo=exp(-18.*abs(.68*e+.22*warp+.103*cos(phase*.69)));
    lit+=ink(vec3(1.31,.075,.009),1.31*vRim)*echo*ember*(.32+fibre);
    float stitch=thread(125.*(d+.037*sin(a+v*4.))+.71*sin(s*13.));
    lit+=ink(vec3(1.13,.097,.008),1.13*vRim)*exp(-u*8.57)*(stitch*stitch+.51*fibre);
    float lock=abs(d-.136*sin(phase*1.33+.61));
    lit+=ink(vec3(1.91,.31,.057),vRim*.98+vAsh*.93)*line(lock,.003,1.1*px+.008)*(.24+.47*velvet+.31*front);
    float seam=1.-smoothstep(.0,.029,u);
    float cover=clamp(.87+.053*slopeLight+.132*ribbons+.084*seam,.72,.988);
    float cut=smoothstep(.0,.107+.106*velvet+px*1.045,1.-abs(v));
    cut*=mix(.48+.51*grain,1.,fall);
    // A downbeat travels over the raised seam. No strobe or large
    // screen-space flash, and the two saved wrist dyes remain independent.
    float crestLight=.5+.5*cos(phase*1.19-v*1.35+front*1.1);
    float caustic=uMusic*(.17+.83*pow(crestLight,4.));
    body+=ink(vec3(.27,.0028,.009),vPile*.27)*(.34+.67*velvet+.88*caustic);
    lit+=ink(vec3(1.64,.145,.019),vRim*1.64)*line(abs(v)-.87,.007,px+.011)*(.19+.59*caustic);
    float blend=.57+.21*front+.22*caustic+.13*speed;
    float k=keep(vSurface.xy)*opacity*cut;
    // Premultiplied alpha. Suppress the milky fringe in the brightest
    // parts of a room, leaving the fold visible against LED walls.
    color=vec4((body*(.32+.75*fall)*cover+lit*blend)*k*k,cover*k);
  }`;

  // One instanced draw for detached edge embers and the moving wrist crest.
  const SPARK_V=`#version 300 es
  precision highp float;
  layout(location=0) in vec4 aPose;
  layout(location=1) in vec4 aForm;
  layout(location=2) in vec2 aDye;
  uniform float uAspect;
  out vec2 vUv,vPos;
  out float vHeat,vKind;
  ${DYE_V}
  void main(){
    colourSilk(aDye);
    vec2 q=vec2((gl_VertexID==1||gl_VertexID==3)?1.:-1.,gl_VertexID>=2?1.:-1.);
    vec2 axis=aPose.zw;
    vec2 p=aPose.xy+axis*aForm.x*q.x+vec2(-axis.y,axis.x)*aForm.y*q.y;
    vUv=q; vPos=p; vHeat=aForm.z; vKind=aForm.w;
    gl_Position=vec4(2.*p.x/uAspect-1.,1.-2.*p.y,0.,1.);
  }`;
  const SPARK_F=`#version 300 es
  precision highp float;
  in vec2 vUv,vPos;
  in float vHeat,vKind;
  out vec4 color;
  ${KEEP}
  ${DYE_F}
  void main(){
    float x=vUv.x, y=vUv.y+.12*(x*x-.2);
    float d=abs(y)+.47*abs(x-.26);
    float cut=1.-smoothstep(.64,1.,max(abs(x),abs(y)));
    float tip=exp(-13.*d);
    float hot=exp(-5.*abs(y)/max(.25,.77+.38*x)-2.8*abs(x-.16));
    float haze=exp(-3.9*(x*x+y*y));
    float k=vHeat*cut*keep(vPos);
    vec3 ember=ink(vec3(4.9,1.46,.081),4.9*vAsh)*hot+ink(vec3(1.56,1.24,.67),vCore*.225)*tip
      +ink(vec3(.81,.112,.003),.81*vRidge)*haze;
    vec3 knot=ink(vec3(4.7,2.89,1.4),.59*vCore+.45*vRim)*hot+ink(vec3(2.6,1.3,.43),.36*vCore)*tip
      +ink(vec3(.24,.009,.002),.24*vPile)*haze;
    color=vec4(mix(ember,knot,vKind)*k,k*min(.58,hot*.38));
  }`;

  function stream(G,vs,fs,count,instanced){
    const gl=G.gl,p=G.program(vs,fs),vao=gl.createVertexArray(),buf=gl.createBuffer();
    const cols=instanced?2:3,floats=instanced?SPARK_STRIDE:CLOTH_STRIDE;
    const data=new Float32Array(count*floats);
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<=cols;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===cols?2:4,gl.FLOAT,false,floats*4,i*16);
      if(instanced)gl.vertexAttribDivisor(i,1);
    }
    let index=null,order=null;
    if(!instanced){
      order=new Uint16Array(MAX_STRIPS*(MAX_ROWS-1)*(MAX_COLS-1)*6);
      index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,order.byteLength,gl.DYNAMIC_DRAW);
    }
    gl.bindVertexArray(null);
    return {data,order,draw(n,m,view){
      if(!n)return;
      p.use().u('uAspect',view.aspect).u('uFace',view.face)
        .u('uLeft',view.left).u('uRight',view.right);
      if(!instanced)p.u('uMusic',view.music);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n*floats);
      if(instanced)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
      else{
        gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,order,0,m);
        gl.drawElements(gl.TRIANGLES,m,gl.UNSIGNED_SHORT,0);
      }
      gl.bindVertexArray(null);
    }};
  }

  function create(G,requested){
    const gl=G.gl, lanes=[],rows=Array.from({length:MAX_ROWS},()=>({}));
    const list=[],parts=[],available=[];
    let leftShade=0,rightShade=0;
    const paint=side=>side==='right'?rightShade:leftShade;
    // The camera light reads the same accepted side as the woven sheet.
    // Never look up detached particles by the track id, which can be reused.
    const sideFor=key=>lanes.find(l=>l.key===key&&!l.ended)?.owner.hand;
    const view={aspect:G.W/G.H,face:[0,0,0,0],left:[0,0,0],right:[0,0,0],music:0};
    let mat=null,glow=null,failed=false,verts=0,lights=0;
    let clock=-1,running=false,serial=0,seed=0x495268;
    let slow=0,fast=0,tier=clean(requested)==='low'?0:clean(requested)==='med'?1:2;
    let qualityNow=levels[tier],cfg=SETTINGS[qualityNow];
    function random(){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return seed/4294967296;
    }
    function prepare(){
      if(mat&&glow)return true;
      if(failed||gl.isContextLost?.())return false;
      try{
        mat=stream(G,CLOTH_V,CLOTH_F,MAX_STRIPS*MAX_ROWS*MAX_COLS,false);
        glow=stream(G,SPARK_V,SPARK_F,MAX_SPARKS+MAX_STRIPS,true);
        return true;
      }catch(_){
        // This optional effect must not take the stage down if the shader is
        // unsupported. The host can still fall back to its simple wrist trail.
        gl.bindVertexArray(null);failed=true;return false;
      }
    }
    function reset(){
      lanes.length=parts.length=list.length=0;clock=-1;running=false;
      verts=lights=0;view.music=0;view.face[2]=view.left[2]=view.right[2]=0;
    }
    function budget(dt,q){
      // 30 fps OBS is normal. Require sustained pressure or headroom and
      // change tessellation and emissions, never playback speed or lifetime.
      if(dt>.041){slow+=Math.min(.085,dt);fast=0;}
      else if(dt>0){slow=Math.max(0,slow-dt*.4);fast=dt<.037?fast+dt:0;}
      if(slow>1.35&&tier>0){tier--;slow=fast=0;}
      if(fast>8.5&&tier<2){tier++;slow=fast=0;}
      const selected=clean(q??quality);
      qualityNow=selected==='auto'?levels[tier]:selected;
      cfg=SETTINGS[qualityNow];
    }
    // Bounded cubic interpolation. A secant reversal has zero slope on that
    // axis, preventing loops or a spike past a corner on uneven phone frames.
    function slope(p,a,b,k){
      const l=(a[k]-p[k])/Math.max(.001,a.t-p.t);
      const r=(b[k]-a[k])/Math.max(.001,b.t-a.t);
      return l*r>0?2*l*r/(l+r):0;
    }
    function interpolate(p,a,b,c,f,span,k){
      const m=p?slope(p,a,b,k)*span:b[k]-a[k];
      const n=c?slope(a,b,c,k)*span:b[k]-a[k];
      return a[k]+f*(m+f*(3*(b[k]-a[k])-2*m-n+f*(2*(a[k]-b[k])+m+n)));
    }
    // Reproject the existing trail when the private operator lens moves.
    // Only the camera changes coordinates here. Holding one wrist still and
    // raising the other must not ignite both ribbons through a zoom.
    function followLens(lane,h,A) {
      const a=lane.lens,b=h.lens,z=h.depth;
      lane.lens=b;
      if(!a||!b||!Number.isFinite(z+a.x+a.y+a.z+a.factor+b.x+b.y+b.z+b.factor))return;
      const size=(b.z-z)*b.factor, ratio=(a.z-z)*a.factor/size;
      if(!(size>.05 && ratio>.5 && ratio<2))return;
      const dx=(1-ratio)*A*.5+(b.x-a.x)/size;
      const dy=(1-ratio)*.5+(b.y-a.y)/size;
      if(Math.abs(dx)+Math.abs(dy)+Math.abs(1-ratio)<.000001)return;
      for(const s of lane.samples){
        s.x=s.x*ratio+dx;s.y=s.y*ratio+dy;
        s.rawX=s.rawX*ratio+dx;s.rawY=s.rawY*ratio+dy;
        s.vx*=ratio;s.vy*=ratio;s.s*=ratio;s.reach*=ratio;
      }
      for(const e of parts)if(e.owner===lane.owner){
        e.x=e.x*ratio+dx;e.y=e.y*ratio+dy;
        e.vx*=ratio;e.vy*=ratio;
      }
    }
    function ingest(h,t,A,i){
      if(!h||h.ambiguous===true)return;
      const key=h.id??h.side??h.screen;
      if(key==null||!ok(h.wrist)||h.fresh===false||h.ageMs>160||h.confidence<.24)return;
      if(h.ageMs!=null&&(!Number.isFinite(h.ageMs)||h.ageMs< -5)||
         h.sample!=null&&!Number.isFinite(h.sample)||h.confidence!=null&&!Number.isFinite(h.confidence))return;
      const x=h.wrist[0]*A,y=h.wrist[1],sample=Number.isFinite(h.sample)?h.sample:t*1000;
      if(x<-.15||x>A+.15||y<-.15||y>1.15)return;
      let lane=lanes.find(l=>l.key===key&&!l.ended);
      const prev=lane?.samples.at(-1),gap=prev?(sample-prev.sample)*.001:0;
      if(prev&&gap<0)return;
      if(lane&&h.lens)followLens(lane,h,A);
      const palm=ok(h.palm)?h.palm:null;
      const reach=palm?Math.hypot(palm[0]*A-x,palm[1]-y):.055;
      if(palm){
        const hp=i?view.right:view.left;
        hp[0]=palm[0]*A;hp[1]=palm[1];hp[2]=1/clamp(.97*reach,.0145,.082);
      }
      if(prev&&gap===0){
        // The display skeleton continues to ease between measured
        // frames. Follow its visible wrist without recording new history,
        // changing measured speed or extending a lost strip.
        if(ok(h.anchor)&&t-prev.t<.16&&Math.hypot(prev.rawX-x,prev.rawY-y)<.24){
          lane.anchor=h.anchor;lane.anchorAt=t;
        }
        return;
      }
      // A healthy measured wrist can arrive five times per second. Keep
      // the fabric continuous at that cadence, without ever interpolating
      // a hand into the gesture reader or joining a re-entry across frame.
      const phoneAgeOK=h.ageMs==null||h.phoneHand===true&&Number.isFinite(h.ageMs)&&h.ageMs>=0&&h.ageMs<=160;
      const direct=!!(h.confidence>=.62&&h.fresh!==false&&phoneAgeOK&&ok(h.anchor)&&
        ok(h.palm)&&x>=0&&x<=A&&y>=0&&y<=1&&Number.isFinite(h.sample));
      const slow=prev&&direct&&lane.direct&&gap>=.145&&gap<=.255&&t-prev.t<=.265&&
        Math.abs(t-prev.t-gap)<=.063&&sideOf(h.side)===lane.owner.hand&&
        Math.hypot(prev.rawX-x,prev.rawY-y)<.209;
      if(prev&&((!slow&&(gap>.175||t-prev.t>.175))||
        Math.hypot(prev.rawX-x,prev.rawY-y)>Math.min(.355,.107+4.3*gap))){
        // Keep the detached tail alive, but never draw a connection to a
        // newly found hand, swapped wrist, or a discontinuous camera cut.
        lane.ended=true;lane=null;
      }
      // A colour belongs to a measured wrist, never its array slot or the
      // side of the picture it crosses. Share one small owner with the
      // sparks of this continuous strip, never with a reacquired track.
      // A clear Pose match outranks a tentative gesture label. Without
      // Pose, accept the gesture reader's own later corrections.
      const hand=sideOf(h.side)||sideOf(h.handedness)||sideOf(h.id);
      const matched=!!hand&&h.poseMatched===true;
      if(!lane){
        if(lanes.length>=MAX_STRIPS){
          const dormant=lanes.findIndex(l=>l.ended);
          lanes.splice(dormant>=0?dormant:0,1);
        }
        lane={key,owner:{hand,matched},ended:false,samples:[],lens:h.lens,anchor:null,phase:serial++%2?2.34:.27,
          spin:i?-1:1,credit:0,hop:1/30,front:0};
        lanes.push(lane);
      }else if(hand&&(matched||!lane.owner.matched)){
        lane.owner.hand=hand;lane.owner.matched=matched;
      }
      lane.direct=direct;
      lane.anchor=ok(h.anchor)?h.anchor:h.wrist;lane.anchorAt=t;
      const points=lane.samples,last=points.at(-1);
      if(!last){
        points.push({sample,t,x,y,rawX:x,rawY:y,speed:0,reach,s:0,vx:0,vy:0,heading:null});
        return;
      }
      if(t-last.t<.002)return;
      // Use capture cadence with gradual clock correction. Packet delivery
      // can jitter, and the capture clock need not match performance.now().
      const at=clamp(mix(last.t+gap,t,.22),Math.max(last.t+.002,t-.048),t);
      const dt=at-last.t;
      // Subpixel landmark chatter does not keep a glowing knot alive.
      const motion=Math.max(0,Math.hypot(x-last.rawX,y-last.rawY)-clamp(.027*reach,.001,.003));
      const measured=Math.min(3.6,motion/Math.max(.008,gap));
      const speed=mix(last.speed,measured,1-Math.exp(-dt*(measured>last.speed?22:13)));
      const cut=3.5+Math.min(18,12*speed);
      const alpha=1-Math.exp(-TAU*cut*dt);
      const px=mix(last.x,x,alpha),py=mix(last.y,y,alpha);
      const distance=Math.hypot(px-last.x,py-last.y);
      lane.hop=mix(lane.hop,clamp(gap,.012,.08),.24);
      lane.front=mix(lane.front,speed,.4);
      let heading=last.heading;
      if(distance>clamp(.022*reach,.00074,.002)){
        const angle=Math.atan2(py-last.y,px-last.x);
        if(heading==null)last.heading=heading=angle;
        // Choose the closest side of the material frame. Ignore arbitrary
        // direction changes on a stationary, sub-pixel sample.
        const unrolled=angle+Math.round((heading-angle)/Math.PI)*Math.PI;
        heading=mix(heading,unrolled,clamp(distance/(.003+.04*reach),.19,1));
      }
      points.push({sample,t:at,x:px,y:py,rawX:x,rawY:y,speed,heading,
        s:last.s+distance,reach:mix(last.reach,reach,.28),
        vx:mix(last.vx,clamp((px-last.x)/dt,-3,3),.5),
        vy:mix(last.vy,clamp((py-last.y)/dt,-3,3),.5)});
      if(points.length>66)points.shift();
    }

    // Reconstruct a continuous path at 60 Hz or finer. Delay the middle of
    // the path by up to 80 ms to get real samples on each side of a bend.
    // Pin the leading edge to the displayed wrist instead of adding that
    // much delay to the hand itself. Up to 70 ms of decaying coasting covers
    // a missed camera frame. It never generates a gesture or a second strip.
    function path(lane,t){
      const P=lane.samples,last=P.at(-1);
      if(P.length<2)return 0;
      const age=t-last.t,pinAge=t-lane.anchorAt,hold=Math.min(.16,Math.max(0,age),.07+Math.max(0,lane.anchorAt-last.t));
      const start=Math.max(P[0].t,t-LIFE),end=last.t+(lane.ended?0:hold);
      const span=end-start;
      if(span<.004||last.s-P[0].s<.003)return 0;
      const n=Math.min(cfg.rows,Math.max(4,Math.ceil(span*118+(last.s-P[0].s)*79)));
      const lag=clamp(lane.hop*1.28,.022,.08);
      let j=0;
      for(let i=0;i<=n;i++){
        const tt=start+span*i/n,a=t-tt,r=rows[i];
        const time=tt-lag*smooth(.0,.16,a)*(1-smooth(.32,.5,a));
        while(j<P.length-2&&P[j+1].t<time)j++;
        const l=P[j],h=P[j+1],range=h.t-l.t;
        const f=unit((time-l.t)/range);
        r.x=interpolate(P[j-1],l,h,P[j+2],f,range,'x');
        r.y=interpolate(P[j-1],l,h,P[j+2],f,range,'y');
        if(time>last.t){
          const predict=.03*(1-Math.exp(-(time-last.t)/.03));
          r.x+=last.vx*predict;r.y+=last.vy*predict;
        }
        if(!lane.ended&&pinAge<.13&&lane.anchor){
          const pin=(1-smooth(.004,.057,a))*(1-smooth(.05,.13,pinAge));
          // Carry the offset through the leading segment. Pulling every
          // point onto the exact wrist collapses its tangent at the hem.
          const ahead=.03*(1-Math.exp(-hold/.03));
          r.x+=pin*(lane.anchor[0]*view.aspect-last.x-last.vx*ahead);
          r.y+=pin*(lane.anchor[1]-last.y-last.vy*ahead);
        }
        const direction=mix(l.heading??h.heading??0,h.heading??l.heading??0,f);
        r.dirX=Math.cos(direction);r.dirY=Math.sin(direction);
        r.s=mix(l.s,h.s,f);r.speed=mix(l.speed,h.speed,f);
        r.reach=mix(l.reach,h.reach,f);r.age=a;
        // Anchor the first and last tones. The transition breathes down the
        // strip in real seconds, independent of sample density or screen x.
        const u=unit(a/.37);
        r.dye=u+.092*Math.sin(t*1.42-u*3.85)*4*u*(1-u);
        // The fading end loses tension. A little sag and a slower wave
        // keep a stationary hand from looking like a rigid light wand.
        r.y+=a*a*(.064+.016*Math.sin(r.s*13.1-t*3.4));
        r.x+=a*a*.018*Math.sin(r.s*16.3-t*2.4+lane.phase);
      }
      return n;
    }
    // Keep the displayed hand pinned. A symmetric curve filter goes on
    // the interior of the path only, so it costs no extra camera latency.
    function relax(n) {
      const steps=Math.min(7,Math.max(1,Math.round(n*.059)));
      for(let pass=0;pass<2;pass++){
        for(let i=1;i<n;i++){
          const r=rows[i];let x=0,y=0,norm=0;
          const radius=Math.min(i,n-i,steps);
          for(let j=-radius;j<=radius;j++){
            const p=rows[i+j],w=radius+1-Math.abs(j);
            x+=p.x*w;y+=p.y*w;norm+=w;
          }
          r.fx=x/norm;r.fy=y/norm;
        }
        for(let i=1;i<n;i++){const r=rows[i];r.x=r.fx;r.y=r.fy;}
      }
    }
    // Fold the silk in section. At a tight turn, shorten the inside edge
    // continuously so it can curl back on itself without a polygonal spike.
    function section(r,v,c){
      const a=v-r.crest,b=v-r.lip;
      const z=.34*(1-Math.sqrt(a*a+.009))-.17*(1-Math.sqrt(b*b+.01))
        +.094*Math.sin(v*4.7+r.phase*.54)+.18*v*v*(.5+.5*r.roll);
      const distance=r.width*(r.cos*v-r.sin*z-r.axis);
      const pinch=distance*r.curve;
      c[0]=pinch>0 ? distance/(1+.72*pinch) : distance;
      c[1]=r.depth+r.width*(r.sin*v+r.cos*z);
      // An abrupt change of direction rolls the fold forward in the
      // direction of travel. Bow the outside hems back around that fold.
      c[2]=r.width*r.hem*(.54-1.15*v*v+.11*z+.13*v*r.roll);
    }
    const cross=[0,0,0];
    function shape(lane,n){
      relax(n);
      const span=Math.min(7,Math.max(1,Math.round(n*.064)));
      // A ribbon has an axis, not an arrow. A wrist reversing along its
      // incoming path should fold, never swap hem and seam in a single row.
      // Keep the same choice of hem as the oldest samples leave the strip.
      for(let i=0;i<=n;i++){
        const r=rows[i],lo=Math.max(i-span,0),hi=Math.min(i+span,n);
        let dx=0,dy=0;
        for(let j=lo;j<=hi;j++){
          const u=rows[j],w=(span+1-Math.abs(i-j))*(.21+u.speed);
          dx+=u.dirX*w;dy+=u.dirY*w;
        }
        const den=Math.hypot(dx,dy);
        r.tx=den>.0001?dx/den:r.dirX;r.ty=den>.0001?dy/den:r.dirY;
        r.sign=(rows[hi].x-rows[lo].x)*r.tx+(rows[hi].y-rows[lo].y)*r.ty<0?-1:1;
      }
      for(let i=0;i<=n;i++){
        const r=rows[i],lo=rows[Math.max(i-span,0)],hi=rows[Math.min(i+span,n)];
        const len=Math.hypot(hi.x-lo.x,hi.y-lo.y);
        const turn=lo.tx*hi.ty-lo.ty*hi.tx;
        const align=clamp(lo.tx*hi.tx+lo.ty*hi.ty,-1,1);
        const bend=smooth(-.98,.3,align);
        r.curve=clamp(turn/Math.max(.029,len),-20,20)*r.sign*smooth(.008,.046,len);
        const speed=smooth(.022,1.02,r.speed),age=r.age;
        const a=rows[Math.max(i-2*span,0)],b=rows[Math.min(i+2*span,n)];
        const ix=r.x-a.x,iy=r.y-a.y,ox=b.x-r.x,oy=b.y-r.y;
        const previous=(ix*r.tx+iy*r.ty)/Math.max(.009,Math.hypot(ix,iy));
        const next=(ox*r.tx+oy*r.ty)/Math.max(.009,Math.hypot(ox,oy));
        // Lift a sharp return edge-on to the audience. The outer edge of
        // the curve carries on while the hand pulls the seam back.
        r.hem=.65*(previous-next)*smooth(.0,.066,age)*smooth(.0,.055,rows[0].age-age);
        r.hem*=smooth(.3,1.48,Math.abs(previous-next));
        const front=Math.exp(-((age-.12)**2)/.016);
        const near=smooth(.023,.103,r.reach);
        // Draw the narrow cuff right up to the joint. At full reach even
        // a 35 ms transparent lead can leave an entire hand of empty space.
        const tuck=.13+.87*smooth(0,.098,age);
        const taper=Math.pow(1-unit(age/LIFE),.59);
        const phase=lane.phase+lane.spin*(r.s*15.6+age*3.14);
        const spin=1.18*Math.sin(phase*.73)+.21*Math.sin(phase*1.48+.66)+.096*turn;
        r.front=front;r.velocity=speed;r.phase=phase;
        r.spin=spin;
        r.crest=.42*Math.sin(phase*.89+.14)+.125*Math.sin(phase*1.68);
        r.lip=-.57*Math.sin(phase*.79+.65)+.115*Math.cos(phase*1.62);
        const crestZ=.34*(1-Math.sqrt(.009))-.17*(1-Math.sqrt((r.crest-r.lip)**2+.01))
          +.094*Math.sin(r.crest*4.7+r.phase*.54);
        r.crestZ=crestZ;
        r.depth=(near-.5)*.164+front*.041+.031*Math.cos(phase*.75);
        const flare=1+view.music*(.10+.22*front);
        r.width=(.014+.099*Math.pow(speed,.51))*(.99+.13*near)*(.85+.2*front)*tuck*taper
          *flare*(.475+.525*bend);
        r.ink=(.75+.25*smooth(.0,.021,age))*smooth(.018,.105,r.speed)*(1-smooth(.355,.5,age))
          *smooth(0,.07,i/n)*(.95+.05*front)*(.76+.24*bend);
      }
      // The shoulders of the fold should roll like continuous fabric.
      // Isolated impulses from a detected wrist reversal soften over a few
      // millimetres, without adding a render frame of delay.
      for(let i=1;i<n;i++){
        const r=rows[i],a=rows[i-1],b=rows[i+1];
        r.fw=.5*r.width+.25*(a.width+b.width);
        r.fc=.5*r.curve+.25*(a.curve+b.curve);
        let norm=0,hem=0;
        for(let j=Math.max(i-span,0);j<=Math.min(n,i+span);j++){
          const w=span+1-Math.abs(i-j);
          norm+=w;hem+=w*rows[j].hem;
        }
        r.fh=hem/norm;
      }
      for(let i=0;i<=n;i++){
        const r=rows[i];
        if(i&&i<n){r.width=r.fw;r.curve=r.fc;r.hem=r.fh;}
        const curl=smooth(.06,.99,Math.abs(r.hem));
        const wrap=mix(r.spin,1.42*lane.spin,.63*curl);
        r.roll=Math.sin(wrap);r.sin=r.roll;r.cos=.24+.76*Math.cos(wrap);
        r.axis=.68*(r.cos*r.crest-r.sin*(r.crestZ+.18*r.crest*r.crest*(.5+.5*r.roll)));
        r.depth+=.016*curl;
        const drift=.011*curl*lane.spin*r.hem;
        r.x-=r.ty*drift;r.y+=r.tx*drift;
      }
    }

    const blocks=Array.from({length:MAX_STRIPS*(MAX_ROWS-1)*2},()=>({}));
    function fabric(n,shadeId){
      const data=mat.data,cols=cfg.cols;
      for(let i=0;i<=n;i++){
        const r=rows[i],base=verts;
        for(let j=0;j<=cols;j++){
          const v=2*j/cols-1;
          section(r,v,cross);
          const k=verts++*CLOTH_STRIDE;
          data[k]=r.x-r.ty*cross[0]+r.tx*cross[2];data[k+1]=r.y+r.tx*cross[0]+r.ty*cross[2];
          data[k+2]=cross[1];data[k+3]=-.55*r.ty-.65*r.tx;
          data[k+4]=v;data[k+5]=r.phase;data[k+6]=r.ink;data[k+7]=r.velocity;
          data[k+8]=r.crest;data[k+9]=r.lip;data[k+10]=r.roll;data[k+11]=r.front;
          data[k+12]=shadeId;data[k+13]=r.dye;
        }
        if(!i)continue;
        // Sort the two halves of each cross-section with both wrists in a
        // single draw. A return can tuck under a newer fold at a crossover.
        for(let offset=0;offset<cols;offset+=cols/2){
          const block=blocks[list.length];
          block.at=base+offset;
          block.z=(data[block.at*CLOTH_STRIDE+2]+data[(block.at+cols/2)*CLOTH_STRIDE+2])*.5;
          list.push(block);
        }
      }
    }
    function ordered(){
      const index=mat.order,col=cfg.cols;
      list.sort((a,b)=>a.z-b.z);
      let m=0;
      for(const b of list){
        for(let k=0;k<col/2;k++){
          const v=b.at+k,w=v-col-1;
          index[m++]=w;index[m++]=v;index[m++]=w+1;
          index[m++]=v;index[m++]=v+1;index[m++]=w+1;
        }
      }
      return m;
    }
    function sprite(x,y,dx,dy,len,width,power,kind,hand,dye){
      if(lights>=MAX_SPARKS+MAX_STRIPS||power<.006)return;
      const b=glow.data,k=lights++*SPARK_STRIDE;
      b[k]=x;b[k+1]=y;b[k+2]=dx;b[k+3]=dy;
      b[k+4]=len;b[k+5]=width;b[k+6]=power;b[k+7]=kind;
      b[k+8]=paint(hand);b[k+9]=dye;
    }
    function shed(lane,n,t,dt){
      if(lane.ended||t-lane.samples.at(-1).t>.102)return;
      const end=rows[n];
      // A stretched hot seam, attached at the fold where the hand pulls it.
      section(end,end.crest,cross);
      const power=end.ink*(.37+.44*end.velocity+.17*view.music);
      sprite(end.x-end.ty*cross[0]-.005*end.tx*end.sign,end.y+end.tx*cross[0]-.005*end.ty*end.sign,
        end.sign*end.tx,end.sign*end.ty,.017+.025*end.velocity,.007+.011*end.velocity,power,1,lane.owner.hand,end.dye);
      lane.credit=Math.min(10,lane.credit+Math.min(dt,.056)*cfg.rate
        *smooth(.055,1.03,lane.front)*(.68+.95*view.music));
      while(lane.credit>=1){
        lane.credit--;
        if(parts.length>=cfg.sparks)break;
        const r=rows[Math.floor(n*(.21+.79*random()))];
        if(r.ink<.16)continue;
        const side=random()>.5?1:-1;
        section(r,side,cross);
        const x=r.x-r.ty*cross[0]+r.tx*cross[2],y=r.y+r.tx*cross[0]+r.ty*cross[2];
        const e=available.pop()||{};
        e.owner=lane.owner;e.dye=r.dye;
        const away=side*(.041+.185*random());
        const drift=(.042+.27*random())*(.47+.84*r.velocity);
        e.x=x;e.y=y;e.t=t-random()*dt;
        e.vx=r.sign*r.tx*drift-r.ty*away;e.vy=r.sign*r.ty*drift+r.tx*away;
        e.lift=-.17+.61*random();e.air=2.35+random()*2;
        e.life=.24+.44*random();e.size=.377+.704*random();
        e.strength=(.58+random()*1.1)*(.63+.37*r.velocity);
        e.phase=random()*TAU;parts.push(e);
      }
    }
    function sparks(t){
      for(let i=parts.length-1;i>=0;i--){
        const e=parts[i],a=t-e.t,u=a/e.life;
        if(u>=1||i>=cfg.sparks){
          available.push(e);parts[i]=parts[parts.length-1];parts.pop();continue;
        }
        const speed=Math.exp(-a*e.air),run=(1-speed)/e.air;
        const phase=e.phase+a*9;
        const x=e.x+e.vx*run+.0035*(Math.sin(phase)-Math.sin(e.phase));
        const y=e.y+e.vy*run+.5*e.lift*a*a;
        const dx=e.vx*speed+.0315*Math.cos(phase),dy=e.vy*speed+e.lift*a;
        const d=Math.max(.0001,Math.hypot(dx,dy));
        const length=(.0027+.032*d)*e.size;
        const width=Math.max(1.18/G.H,.00248*e.size);
        const power=e.strength*(1-smooth(.09,1,u))*(.67+.33*smooth(0,.1,u));
        sprite(x,y,dx/d,dy/d,length,width,power,0,e.owner.hand,e.dye);
      }
    }
    function update(input){
      const {t,hands,face}=input;
      verts=lights=0;
      if(!Number.isFinite(t)||!Array.isArray(hands)){reset();return false;}
      const A=input.aspect||G.W/G.H;
      if(clock>=0&&(t<clock||t-clock>.31||Math.abs(view.aspect-A)>.032))reset();
      const dt=clock<0?1/60:t-clock;
      clock=t;view.aspect=A;
      // Recolour every surviving fold, crest and spark on this frame. Each
      // instance receives its own setting. No history or motion reset on edit.
      const ribbon=input.ribbon;
      leftShade=shade(typeof ribbon==='string'?ribbon:ribbon?.left);
      rightShade=ribbon?.right==null?leftShade:shade(ribbon.right);
      budget(dt,input.quality);
      const level=unit(.74*(+input.beat||0)+.57*(+input.level||0));
      view.music=mix(view.music,level,1-Math.exp(-dt*(level>view.music?29:9)));
      const f=view.face;
      if(face&&face.rx>0&&face.ry>0&&Number.isFinite(face.x+face.y+face.rx+face.ry)){
        f[0]=A*face.x;f[1]=face.y;f[2]=1/(face.rx*A);f[3]=1/face.ry;
      }else f[2]=0;
      view.left[2]=view.right[2]=0;
      if(!lanes.length&&!hands.length&&!parts.length){running=false;return false;}
      if(!prepare())return false;
      for(let i=lanes.length-1;i>=0;i--){
        const lane=lanes[i],P=lane.samples;
        if(t-P.at(-1).t>LIFE){lanes.splice(i,1);continue;}
        while(P.length>2&&t-P[1].t>LIFE+.045)P.shift();
      }
      for(let i=0;i<Math.min(hands.length,2);i++)ingest(hands[i],t,A,i);
      list.length=0;verts=lights=0;
      for(const lane of lanes){
        const n=path(lane,t);
        if(!n)continue;
        shape(lane,n);
        fabric(n,paint(lane.owner.hand));shed(lane,n,t,dt);
      }
      sparks(t);
      running=lanes.length>0||parts.length>0;
      return !!(verts||lights);
    }
    function draw(){
      if(failed||!mat||(!verts&&!lights))return;
      gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.colorMask(true,true,true,true);
      if(verts)mat.draw(verts,ordered(),view);
      if(lights)glow.draw(lights,0,view);
    }
    return {prepare,reset,update,draw,sideFor,alive:()=>running,failed:()=>failed,quality:()=>qualityNow};
  }

  // Native/Babylon hosts use their own projected wrists. This one optional
  // layer is allocated only on the first active Flow hand and shared by both.
  // It never queries a camera or runs another timer or animation loop.
  let canvas=null,G=null,silk=null,owner='',lost=false,disabled=false;
  function hide(){
    if(canvas&&canvas.style.display!=='none')canvas.style.display='none';
  }
  function clear(source){
    if(source&&owner&&source!==owner)return;
    silk?.reset();hide();owner='';
  }
  function mount(){
    if(disabled||lost||!root.VTMaskGL?.create||!root.document?.body)return false;
    if(!canvas){
      const w=root.innerWidth||360,h=root.innerHeight||640;
      const ratio=Math.min(root.devicePixelRatio||1,1440/Math.max(w,h),Math.sqrt(1180000/(w*h)));
      canvas=root.document.createElement('canvas');
      canvas.width=Math.max(2,Math.round(w*ratio));
      canvas.height=Math.max(2,Math.round(h*ratio));
      canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:2';
      canvas.setAttribute('aria-hidden','true');
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;clear();G=silk=null;});
      canvas.addEventListener('webglcontextrestored',()=>{lost=disabled=false;});
      root.document.body.appendChild(canvas);
    }
    G=root.VTMaskGL.create(canvas,{alpha:true,msaa:1});
    silk=create(G,'high');
    return true;
  }
  function frame(input){
    if(!input||!Array.isArray(input.hands)){clear();return false;}
    const source=input.source||'hero';
    if(owner&&owner!==source)clear();
    if(!input.hands.length&&!silk?.alive()){hide();return false;}
    try{
      if(!silk&&!mount())return false;
      owner=source;
      const a=(root.innerWidth||360)/(root.innerHeight||640);
      const draw=silk.update({...input,aspect:a});
      if(!draw){hide();return false;}
      G.beginScene();silk.draw();
      G.endScene({bloom:.265,exposure:1,cover:.815});
      if(canvas.style.display!=='block')canvas.style.display='block';
      return true;
    }catch(_){
      clear();disabled=true;G=silk=null;
      return false;
    }
  }
  root.RVWristSilk={
    create,frame,clear,setQuality,
    get canvas(){return canvas;},
    status:()=>({active:!!canvas&&canvas.style.display==='block',quality:silk?.quality()||quality,
      available:!disabled&&!lost&&!silk?.failed()})
  };
})(typeof window!=='undefined'?window:globalThis);
