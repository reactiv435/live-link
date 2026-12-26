// 2.9 music venues. Blender supplies the physical stage, two matched light
// passes, lens-space surface geometry and moving light positions. One
// camera-space mesh, skinned mechanical groups, then batched shafts / light.
// No per-frame browser canvas upload or time-based screen flash.
(function(root) {
 'use strict';
 const aspect=9/16,pi=Math.PI, TAU=pi*2;
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
 const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const norm=a=>mul(a,1/(Math.sqrt(dot(a,a))||1));
 const view=`
uniform vec4 frame;  // half field width and height, gate crop, slow travel
uniform vec4 lens;   // dolly in metres, framing offsets
vec4 project(vec3 p) {
  float d=max(p.z,.191);
  vec2 xy=(p.xy-lens.xy)/frame.xy;
  xy=xy*frame.zw+d*lens.zw;
  return vec4(xy, d-.36,d);
}
`;
 const V0=`precision highp float;
attribute vec3 position;
attribute vec2 uv;
varying vec3 vUv;
varying vec3 vEye;
${view}
void main(){ vEye=position;vUv=vec3(uv,1.)*position.z;gl_Position=project(position);}`;
 const glass=`
vec3 spectrum(float u) {
  vec3 colour=mix(vec3(.52,.18,1.),vec3(1.,.12,.57),smoothstep(.06,.49,u));
  return mix(colour,vec3(.06,.92,1.),smoothstep(.51,.94,u));
}`;
 const F0=`precision highp float;
${glass}
uniform sampler2D tungsten;
uniform sampler2D moon;
uniform vec4 act;
uniform vec4 pulse;
uniform vec4 sceneKey;
uniform vec4 house; // tap power, rank light, travel position, Mythic colour
uniform vec4 fixture;  // inverse viewport, aspect, contact pass enabled
uniform vec4 bootA;
uniform vec4 bootB;
// Centre on the projected floor. The inner occlusion retreats before the
// broad shadow when a dancer raises the shoe. No stamp on a cropped boot.
float contact(vec2 p,vec4 boot){
 if(boot.z<=0.)return 0.;
 vec2 d=(p-boot.xy)*vec2(fixture.z,1.)/boot.z;
 if(abs(d.x)>3.5||abs(d.y)>1.)return 0.;
 float x=d.x*d.x,y=d.y*d.y;
 float narrow=exp(-x*2.35-y*39.);
 float floorShade=exp(-x*.54-y*7.9);
 return boot.w*(.40*boot.w*narrow+.34*floorShade);
}
varying vec3 vUv;
varying vec3 vEye;
void main(){
 // Coverage samples at the edge of a triangle may be outside its
 // projected centre. Keep the signed homogeneous ratio at silhouettes.
 vec2 p=vUv.xy/(abs(vUv.z)<.00001?.00001:vUv.z);
 float depth=max(vEye.z,1.);
 float dist=clamp(depth*.053,0.,1.);
 float span=abs(p.x-.5)*2.;
 float roll=act.w*.61;
 float strip=sin((p.x*4.1+p.y*2.+dist*1.9)+roll*.63)*.36+
   .39*cos(p.y*7.-roll-p.x*2.)+.25*sin(roll*.43+dist*4.);
 float m=act.x;
 float local=clamp(m+min(m,1.-m)*strip*mix(.13,1.45,act.y)*sceneKey.y,0.,1.);
 vec3 hot=texture2D(tungsten,p).rgb;
 vec3 cold=texture2D(moon,p).rgb;
 // A local change of illumination follows the room, not the whole viewport.
 vec3 room=sqrt(max(vec3(0.),mix(hot*hot,cold*cold,local)));
 float luma=dot(room,vec3(.26,.62,.12));
 float lamps=smoothstep(.32,.95,max(room.r,max(room.b,room.g)))*smoothstep(.075,.26,luma);
 float upper=1.-smoothstep(.12,.66,p.y);
 float nearFloor=smoothstep(.69,.976,p.y);
 float focus=1.-.17*exp(-32.*(p.x-.49)*(p.x-.49))*smoothstep(.19,.55,p.y);
 float rift=sin(vEye.x*.65+roll+dist*6.);
 float response=sceneKey.y*(.34*pulse.x*nearFloor+.15*act.z*lamps+.12*pulse.z*upper);
 vec3 sheen=mix(vec3(1.,.41,.14),vec3(.23,.75,1.),local);
 float rake=pow(max(0.,rift),6.)*.15*span*act.y*(1.-smoothstep(24.,58.,depth))*sceneKey.y;
 float fall=clamp((vEye.z-.8)*.15,0.,1.);
 room*=focus*(1.+response+rake*fall);
 room+=sheen*nearFloor*sceneKey.z*pow(max(0.,sin((p.x+dist*.087)*12.+roll*.61)),14.)*
  (.038*act.y+.057*pulse.z+.039*act.z);
 if(sceneKey.x<.5){
   // 3D furnace reflected on the graded floor.
   float metal=exp(-pow(abs((p.x-.50)*5.85),1.42))*nearFloor;
   room+=sheen*metal*(.046+.086*pulse.y+.072*act.z);
 }
 // Spill only on emissive fixtures and nearby floor, leaving the middle
 // of the picture and the distant sky alone. No exposure or lens change.
 if(house.x+house.y>.001){
   float wings=smoothstep(.17,.79,span);
   float material=lamps*(.23+.77*wings)*(1.-smoothstep(48.,92.,depth));
   float floorLight=nearFloor*wings*(1.-smoothstep(7.,19.,depth));
   float path=.71*span+.29*dist;
   float rakeUp=1.-smoothstep(.035,.36,abs(path-house.z));
   float spill=.055*house.x+house.y*(.11+.31*rakeUp);
   vec3 light=sceneKey.x>.5&&sceneKey.x<1.5 ? vec3(1.,.59,.16) : sheen;
   if(house.w>.001){
     vec3 prism=spectrum(p.x);
     light=mix(light,prism,house.w);
     if(sceneKey.x<.5){
       // Take the glass rails and their actual reflection out of the
       // blue lighting pass, preserving the luminance of the floor.
       float reflection=nearFloor*smoothstep(.06,.48,luma);
       float steel=max(reflection,.76*lamps);
       room=mix(room,prism*(luma*1.17)+room*.18,.75*house.w*steel);
     }
   }
   room+=light*spill*(.48*material+.35*floorLight)*(vec3(1.)-clamp(room,0.,1.));
 }
 // Preserve deep blacks, a filmic shoulder and fine secondary highlights.
 vec3 halation=mix(texture2D(tungsten,p,3.1).rgb,texture2D(moon,p,3.1).rgb,local);
 room+=max(vec3(0.),halation-.42)*(.095+.066*act.y);
 room=pow(clamp(room,vec3(0.),vec3(1.)),vec3(1.016));
 room*=1.-.14*dot((p-.5)*vec2(1.,.8),(p-.5)*vec2(1.,.8));
 if(fixture.w>.5){
   vec2 at=vec2(gl_FragCoord.x*fixture.x,1.-gl_FragCoord.y*fixture.y);
   float k=contact(at,bootA),j=contact(at,bootB);
   room*=(1.-min(.81,k+j-k*j));
 }
 gl_FragColor=vec4(room,1.);
}`;
 const VM=`precision highp float;
attribute vec3 position;attribute vec3 normal;attribute vec4 color;
uniform vec3 anchor;uniform vec3 right;uniform vec3 up;uniform vec3 front;
uniform vec4 energy;
varying vec3 P;varying vec3 N;varying vec4 C;varying vec3 L;
${view}
void main(){
 mat3 basis=mat3(right,up,front);
 L=position;
 P=anchor+basis*position;
 N=normalize(basis*normal);C=color;gl_Position=project(P);
}`;
 const FM=`precision highp float;
${glass}
uniform vec4 energy;uniform vec4 fire;uniform vec4 house;
varying vec3 P;varying vec3 N;varying vec4 C;varying vec3 L;
void main(){
 vec3 normal=normalize(N);
 vec3 viewer=normalize(-P);
 normal*=dot(normal,viewer)<0.?-1.:1.;
 vec3 r=reflect(-viewer,normal);
 vec3 k=normalize(vec3(-.42,.52,-.51));
 vec3 a=normalize(vec3(.93,-.11,.28));
 float Fresnel=pow(1.-clamp(dot(viewer,normal),0.,1.),3.);
 float spot=pow(max(0.,1.-abs(r.y-.43)),8.);
 float glint=pow(max(0.,dot(r,a)),38.);
 float b=pow(max(0.,dot(r,k)),36.);
 vec3 key=mix(vec3(1.,.32,.082),vec3(.13,.77,1.),energy.y);
 vec3 secondary=mix(vec3(.29,.57,.85),vec3(1.,.52,.21),energy.y);
 vec3 steel=C.rgb*(.26+.21*normal.y+.37*max(0.,dot(normal,k)));
 vec3 diff=steel+(.14+.13*energy.x)*key*(1.-abs(normal.z))*.76;
 diff+=C.a*(key*(.18*Fresnel+.22*spot+.48*b)+secondary*(.10*Fresnel+.46*glint));
 if(C.a>1.){
   float t=sin(L.x*2.+L.y*3.5+energy.w*2.2);
   vec3 tone=mix(key,vec3(1.,.86,.69),clamp(fire.z+.5*energy.z,0.,.95));
   diff=mix(tone,vec3(1.,.96,.87),clamp((C.a-1.5)*.48+.15*t+.24*fire.w,0.,1.))*(.57+.32*energy.x+.18*fire.x);
 }
 if(C.a>3.8){
   float rot=energy.w*.9;
   float n=sin(8.*L.y+cos(6.*L.z-rot))*sin(9.*L.x+rot);
   diff=mix(key,vec3(1.,.94,.75),clamp(.36+.32*n+.28*fire.x+.44*Fresnel,0.,1.));
   diff+=.34*vec3(glint+b);
 }
 if(fire.y>.5){
   // Twilight vane faces catch the setting sky with broken galvanised highlights.
   float a=sin(dot(floor(L.xy*132.),vec2(13.441,21.887)))*4151.;
   float worn=(fract(a)-.5)*.084;
   diff=C.rgb*(.6+.30*normal.y+.38*max(0.,dot(normal,k)))*mix(vec3(1.05,.84,.75),vec3(.43,.54,.68),energy.y)+
      (.23*spot+.29*glint+.12*Fresnel)*mix(vec3(.95,.72,.51),vec3(.37,.5,.74),energy.y)+worn;
 }
 if(house.w>.001 && fire.y>-.5){
   if(fire.y>.5){
     // A coloured rim catches the rolled edge of every real vane. Use
     // the world-space hub and the local radius, preserving the cutouts.
     float rim=smoothstep(.75,1.84,length(L.xy));
     float grazing=abs(dot(normal,normalize(vec3(.64,.51,-.56))));
     vec3 opal=spectrum(.5+.29*(P.x-5.28));
     float gleam=.17+.49*rim*rim+.35*spot+.29*Fresnel;
     diff+=house.w*opal*gleam*(.39+.83*grazing);
   } else {
     // Enamel bands, glass and a few coloured highlights in the steel.
     vec3 opal=spectrum(.5+.20*P.x+.063*normal.y);
     float crest=clamp(spot*.41+glint*.68+.38*Fresnel,0.,1.);
     if(C.a>1.){
       vec3 tube=opal*(.87+.22*crest)+vec3(.072+.13*crest);
       diff=mix(diff,tube,.92*house.w);
     }else diff+=opal*house.w*(.067+.49*crest)*(.25+C.a);
   }
 }
 gl_FragColor=vec4(clamp(diff,0.,1.),1.);
}`;
 const VF=`precision highp float;
attribute vec3 position;attribute vec2 uv;attribute vec4 color;attribute vec3 uv2;
varying vec2 tex;varying vec4 ink;varying vec3 mode;
${view}
void main(){
 vec3 p=vec3((position.x-.5)*2.*frame.x*position.z,(.5-position.y)*2.*frame.y*position.z,position.z);
 gl_Position=project(p);tex=uv;ink=color;mode=uv2;
}`;
 const FF=`precision highp float;
varying vec2 tex;varying vec4 ink;varying vec3 mode;
uniform vec4 density;
float rand2(vec2 p){vec3 c=fract(p.xyx*vec3(.1031,.103,.0973));c+=dot(c,c.yxz+33.33);return fract((c.x+c.y)*c.z);}
float mist(vec2 p){
 vec2 i=floor(p),j=fract(p);j=j*j*(3.-2.*j);
 return mix(mix(rand2(i),rand2(i+vec2(1.,0.)),j.x),mix(rand2(i+vec2(0.,1.)),rand2(i+vec2(1.)),j.x),j.y);
}
void main(){
 // Weighted transverse UV removes the hard diagonal between the two
 // triangles in a widening shaft. Point sprites use a unit cross-section.
 float k=mode.x,y=tex.y;
 float s=tex.x/max(.0001,mode.z),x=abs(s);
 float d=dot(tex,tex),light=0.;
 if(k<.5){
   // Lamp bloom. Fast white centre with a wider, very soft optical falloff.
   light=(.28*exp(-d*5.3)+.79*exp(-d*47.)+.42*exp(-d*183.))*(1.-smoothstep(.32,1.,d));
 }else if(k<1.5){
   vec2 p=vec2(s*1.23+mode.y,y*6.37-density.x*.33);
   float n=.74+.27*mist(p)+.115*mist(p*3.2);
   float x2=abs(s+.023*sin(16.*y+density.x));
   light=(exp(-x2*x2*4.7)*.48+.64*(1.-smoothstep(.27,1.04,x2)))*n*
      (1.-smoothstep(.39,1.,y))*exp(-y*1.75);
 }else if(k<2.5){
   light=(.59*exp(-x*x*4.9)+.76*exp(-x*x*45.))*(1.-smoothstep(.62,1.,y))*smoothstep(-.013,.079,y);
 }else if(k<3.5){
   light=(1.-smoothstep(.05,.66,x))*(.82+.18*sin(y*26.+mode.y))*smoothstep(0.,.33,y)*(1.-smoothstep(.84,1.,y));
 }else if(k<4.5){
   float n=mist(tex*3.+vec2(density.x*.41,mode.y))+.46*mist(tex*7.8-density.x*.3);
   light=(1.-smoothstep(.0,1.,d))*.59*n;
 }else if(k<5.5){
   light=(1.-smoothstep(.18,.89,d))*(.78+exp(-d*13.));
 }else if(k<6.5){
   float e=pow(max(0.,1.-x*x),3.);
   light=e*(.31+.69*smoothstep(0.,.19,y))*(1.-smoothstep(.89,1.,y));
 }else if(k<7.5){
   // An amber aerosol core with much finer filaments at the perimeter.
   float n=mist(vec2(s*6.+mode.y,y*10.-density.x*4.7));
   float c=s+.058*sin(y*10.+mode.y+1.7*density.x);
   float m=mist(vec2(s*23.+mode.y*3.,y*4.1-density.x*8.));
   float skin=.22*exp(-c*c*3.)*(.23+n)+.35*exp(-c*c*11.)+.57*exp(-c*c*71.);
   float strands=.51*smoothstep(.62,.95,m)*exp(-c*c*1.83);
   light=(skin+strands)*smoothstep(0.,.056,y)*(1.-smoothstep(.08,1.,y))*(1.-y);
 }else if(k<8.5){
   float pin=exp(-x*x*23.);
   light=(.88*pin+.31*exp(-x*x*4.3))*(.19+.81*y)*smoothstep(0.,.21,y)*(1.-smoothstep(.82,1.,y));
 }else if(k<10.5){
   // Foreshortened LED bracelets. mode.y points down the photographed
   // forearm. Bend the strip across the wrist and feather its ends.
   float c=cos(mode.y),sine=sin(mode.y);
   float along=dot(tex,vec2(-sine,c));
   float crossBand=dot(tex,vec2(c,sine))-.19*(along*along-.16);
   float band=(1.-smoothstep(.36,.78,abs(along)))*
      (.41*exp(-crossBand*crossBand*12.)+.77*exp(-crossBand*crossBand*87.));
   float cuff=band+.14*exp(-d*4.2)*(1.-smoothstep(.43,1.,d));
   float halo=(1.-smoothstep(.18,.89,d))*(.78+exp(-d*13.));
   light=mix(halo,cuff,clamp(k-9.,0.,1.));
 }else{
   // Emissive filaments on the orbit and vane paths. No taper or
   // repeating end caps along adjacent segments of the same rail.
   light=.21*exp(-x*x*4.7)+.34*exp(-x*x*31.)+.47*exp(-x*x*192.);
 }
 gl_FragColor=vec4(ink.rgb,clamp(light*ink.w*density.y,0.,1.));
}`;

 // A room is made in pieces with a frame between them, so the picture of the
 // room still on air never stops for it.
 const breathe=()=>new Promise(done=>{
   let went=false;const go=()=>{if(!went){went=true;done();}};
   if(root.requestAnimationFrame&&root.document?.visibilityState!=='hidden')root.requestAnimationFrame(go);
   setTimeout(go,40);
 });
 async function stage(ctx,id,data,wanted){
   const B=ctx.BABYLON,scene=ctx.scene,engine=ctx.engine;
   const disposable=[],materials=[];
   const halfW=(data.frame[2]-data.frame[0])*.5,halfH=(data.frame[1]-data.frame[3])*.5;
   const lens=p=>[dot(p,data.vx),dot(p,data.vy),dot(p,data.vz)];
   const space=p=>lens(sub(p,data.origin));
   function project(p) {
     const m=space(p), d=Math.max(.2,m[2]);
     return [.5+.5*m[0]/(halfW*d),.5-.5*m[1]/(halfH*d),d];
   }
   function shader(name,vs,fs,fields,uniforms,samplers=[],alpha=false) {
     // ShaderMaterial's raw-source path keeps each venue independent of
     // the host PBR materials and of any post chain on a previous scene.
     const mat=new B.ShaderMaterial(name,scene,{vertexSource:vs,fragmentSource:fs},
       {attributes:fields,uniforms:['frame','lens',...uniforms],samplers,needAlphaBlending:alpha});
     mat.backFaceCulling=false;
     if(alpha){mat.alphaMode=B.Engine.ALPHA_ADD;mat.disableDepthWrite=true;}
     materials.push(mat);
     return mat;
   }
   function obj(name,mat){
     const o=new B.Mesh(name,scene);o.material=mat;o.isPickable=false;
     o.alwaysSelectAsActiveMesh=true;
     o.cullingStrategy=B.AbstractMesh.CULLINGSTRATEGY_OPTIMISTIC_INCLUSION;
     disposable.push(o);return o;
   }
   function vector(mat,key,values) {mat.setVector3(key,new B.Vector3(values[0],values[1],values[2]));}
   const four=(mat,key,x,y,z,w)=>mat.setVector4(key,new B.Vector4(x,y,z,w));
   const withFarm=id==='willow3d'&&!!root.RVVenueFarm;
   const base=shader('Mapped theatre',V0,F0,['position','uv'],['act','pulse','sceneKey','house','fixture','bootA','bootB'],['tungsten','moon']);
   const mesh=obj('Survey · '+id,base);
   const rows=data.rows,columns=data.columns,num=rows*columns;
   const xy=new Float32Array(num*2), pos=new Float32Array(num*3);
   const index=new Uint16Array((rows-1)*(columns-1)*6),zcode=atob(data.d);
   if(num>65535||zcode.length!==num)throw Error('Invalid venue surface');
   // Filter inverse depth at silhouettes before displacing the surveyed
   // grid. Small foreground wires against the sky then move coherently,
   // even at the sides of a coverage sample in a multisampled scene.
   const inv=new Float32Array(num);
   for(let i=0;i<num;i++)inv[i]=1/(.75*Math.pow(560,zcode.charCodeAt(i)/255));
   const pass=new Float32Array(num);
   for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
     const n=j*columns+i;
     pass[n]=.25*(inv[i?n-1:n]+2*inv[n]+inv[i+1<columns?n+1:n]);
   }
   let cursor=0;
   await breathe();if(!wanted())return null;
   for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
     const n=j*columns+i,u=i/(columns-1),v=j/(rows-1);
     const d=4/(pass[j?n-columns:n]+2*pass[n]+pass[j+1<rows?n+columns:n]);
     xy[n*2]=u;xy[n*2+1]=v;
     pos[n*3]=(u*2-1)*halfW*d;pos[n*3+1]=(1-v*2)*halfH*d;pos[n*3+2]=d;
     if(j<rows-1&&i<columns-1) {
       index[cursor++]=n;index[cursor++]=n+columns;index[cursor++]=n+1;
       index[cursor++]=n+1;index[cursor++]=n+columns;index[cursor++]=n+columns+1;
     }
   }
   mesh.setVerticesData('position',pos,false,3);mesh.setVerticesData('uv',xy,false,2);
   mesh.setIndices(index);
   await breathe();if(!wanted())return null;
   // Compute the optical and heat passes from the two actual irradiance maps.
   function texture(label,file){
     return new Promise((resolve,reject)=>{
       const t=new B.Texture(ctx.assetBase+file,scene,false,false,B.Texture.TRILINEAR_SAMPLINGMODE,
         ()=>resolve(),()=>reject(new Error('Missing venue lighting '+file)));
       t.wrapU=t.wrapV=B.Texture.CLAMP_ADDRESSMODE;
       base.setTexture(label,t);disposable.push(t);
     });
   }
   // Baked and authored three-dimensional geometry share the same physical
   // lens. Each transform is a rigid frame, in metres, relative to the stage.
   const house=new B.Vector4(0,0,0,0);
   function machine(name,g,kind=0){
     const mat=shader(name,VM,FM,['position','normal','color'],['anchor','right','up','front','energy','fire','house']);
     const finish=id==='willow3d'&&!kind?-1:kind; // leave the swallows unlit
     const o=obj(name,mat);
     o.setVerticesData('position',new Float32Array(g.p),false,3);
     o.setVerticesData('normal',new Float32Array(g.n),false,3);
     o.setVerticesData('color',new Float32Array(g.c),false,4);
     o.setIndices(g.p.length>65535*3?new Uint32Array(g.i):new Uint16Array(g.i));
     const put=(p,x,y,z,q,j=0)=>{
       vector(mat,'anchor',space(p));vector(mat,'right',lens(x));vector(mat,'up',lens(y));vector(mat,'front',lens(z));
       four(mat,'energy',q.intensity,q.cool,q.peak,q.t);
       four(mat,'fire',q.accent,finish,j,q.gift);
       mat.setVector4('house',house);
     };
     return {put,o};
   }
   // One FX buffer for all music and all frequencies. Even a sold-out
   // arena never allocates one material or draw call per wristband.
   // Native may return to full cues on a manual override. Reserve once and
   // upload just the active prefix to avoid rebuilding buffers mid-show.
   const cap=!ctx.native&&ctx.quality==='med'?2380:4760;
   const fx=shader('Motes / lenses / beams',VF,FF,['position','uv','color','uv2'],['density'],[],true);
   const light=obj('Atmospheric cues',fx);light.alphaIndex=1;
   const P=new Float32Array(cap*12),UV=new Float32Array(cap*8),K=new Float32Array(cap*12),
     COL=new Float32Array(cap*16),IDX=new Uint16Array(cap*6);
   let n=0,last=0;
   for(let i=0;i<cap;i++){
     const h=i*4;IDX.set([h,h+1,h+2,h,h+2,h+3],i*6);
   }
   for(const [key,arr,size] of [['position',P,3],['uv',UV,2],['color',COL,4],['uv2',K,3]])light.setVerticesData(key,arr,true,size);
   light.setIndices(IDX);
   function paint(mode,phase,color,power,cloud,start=1,end=1){
     const cu=n*8,ox=n*16;
     for(let j=0;j<4;j++){
       COL[ox+4*j]=color[0];COL[ox+4*j+1]=color[1];COL[ox+4*j+2]=color[2];COL[ox+4*j+3]=power;
       const v=n*12+j*3,r=j<2?start:end;
       K[v]=mode;K[v+1]=phase;K[v+2]=r;
       UV[cu+2*j]=(j===0||j===3)?-r:r;
       UV[cu+2*j+1]=j<2?(cloud?-1:0):1;
     }
     n++;
   }
   function dotLight(x,y,w,h,color,amp,mode=0,z=1,phase=0) {
     if(n>=cap||amp<=.002||w<=0||x<-w||x>1+w||y<-h||y>1+h)return;
     const c=n*12;
     P[c]=x-w;P[c+1]=y-h;P[c+2]=z;
     P[c+3]=x+w;P[c+4]=y-h;P[c+5]=z;
     P[c+6]=x+w;P[c+7]=y+h;P[c+8]=z;
     P[c+9]=x-w;P[c+10]=y+h;P[c+11]=z;
     paint(mode,phase,color,amp,true);
   }
   function point(p,size,color,power,mode=0,aspectX=1,phase=0){
     dotLight(p[0],p[1],size/aspect*aspectX,size,color,power,mode,p[2]??1,phase);
   }
   function beam(p,q,w0,w1,color,amp,mode=1,seed=0){
     if(n>=cap||amp<=.002)return;
     const x=p[0],y=p[1],u=q[0],v=q[1],dx=(u-x)*aspect,dy=v-y,len=Math.hypot(dx,dy);
     if(len<.000015)return;
     const a=-dy/(aspect*len),b=dx/len,c=n*12;
     const z0=p[2]??1,z1=q[2]??z0;
     P[c]=x-a*w0;P[c+1]=y-b*w0;P[c+2]=z0;
     P[c+3]=x+a*w0;P[c+4]=y+b*w0;P[c+5]=z0;
     P[c+6]=u+a*w1;P[c+7]=v+b*w1;P[c+8]=z1;
     P[c+9]=u-a*w1;P[c+10]=v-b*w1;P[c+11]=z1;
     const w=Math.max(.000001,w0,w1);
     paint(mode,seed,color,amp,false,w0/w,w1/w);
   }
   const ix=id==='foundry3d'?0:id==='willow3d'?1:2;
   let mode=ctx.quality;
   const api={project,space,machine,beam,point,dotLight,aspect,add,sub,mul,dot,cross,norm,
     compact:()=>mode==='med', room:data};
   const production=root.RVVenueDesign.create(id,api);
   await breathe();if(!wanted())return null;
   const farm=withFarm?root.RVVenueFarm.create({B,ctx,shader,obj,lens,space,four,vector,api,view,halfW,halfH}):null;
   const official=id==='foundry3d'||id==='willow3d'||id==='echo3d';
   const reduced=root.matchMedia?.('(prefers-reduced-motion: reduce)');
   const h={rank:0,power:0,wave:0,wavePhase:0,rise:0,phase:0,prism:0,still:false};
   const {clamp}=root.RVVenueScore;
   // The shared song bar owns all clocks and deduplication. Read once for
   // both the surveyed surfaces and the rig. The warm-up pass has no t.
   function houseCue(input) {
     if(!official||!Number.isFinite(input?.t)||input.artistCard||input.preview||
        (ctx.native ? input.source!=='native' : !ctx.bus||input.source)||
        root.VTBoot?.MANUAL||root.__videoStepped||root.RVStudioCue?.current?.())return null;
     let s;
     try{s=root.RVSongHype?.sample?.();}catch{return null;}
     if(!s)return null;
     h.still=!!reduced?.matches;
     h.rank=Math.floor(clamp(s.rank,0,6));
     h.power=clamp(s.power);
     h.wave=h.still?0:clamp(s.wave);
     h.wavePhase=clamp(s.wavePhase);
     h.rise=clamp(s.rise)*(.46+.09*h.rank)*(h.still ? .54 : 1);
     h.phase=h.still ? .5 : clamp(s.phase);
     h.prism=s.finale&&h.rank===6?Math.min(1,h.rise*1.35):0;
     return h.power+h.wave+h.rise>.001?h:null;
   }
   function draw(q,soles,input) {
     n=0;
     const cue=houseCue(input);
     if(cue)house.set(cue.power,cue.rise,cue.phase,cue.prism);
     else house.set(0,0,0,0);
     base.setVector4('house',house);
     farm?.draw(q);
     production.draw(q,cue);
     // Retain a single global submesh so transparent sorting has the mesh's
     // bound. Degenerate quads outside the written prefix cost no fill.
     if(last>n)P.fill(0,n*12,last*12);
     if(n||last)for(const [key,arr,size] of [['position',P,3],['uv',UV,2],['color',COL,4],['uv2',K,3]]){
       const used=key==='position'?Math.max(n,last):n;
       if(used)light.getVertexBuffer(key).updateDirectly(arr.subarray(0,used*size*4),0);
     }
     last=n;
     four(fx,'density',q.t,.97*q.veil,0,0);
     four(base,'act',q.cool,q.intensity,q.peak,q.t);
     four(base,'pulse',q.accent,q.rise,q.bass,q.treble);
     four(base,'sceneKey',ix,ix===1 ? .145 : 1,ix===1 ? .04 : .88,q.time);
     const width=Math.max(1,engine.getRenderWidth()),height=Math.max(1,engine.getRenderHeight()),ratio=width/height;
     four(base,'fixture',1/width,1/height,ratio,soles?1:0);
     if(soles){base.setVector4('bootA',soles[0]);base.setVector4('bootB',soles[1]);}
     else {four(base,'bootA',0,0,0,0);four(base,'bootB',0,0,0,0);}
     const sx=Math.max(1,aspect/ratio),sy=Math.max(1,ratio/aspect);
     // A short, damped physical dolly. It never scales or displaces the
     // character. There is very little movement near the lens on purpose.
     const x=Math.sin(q.rolling*.48)*(.006+.007*q.live);
     const y=Math.sin(q.rolling*.37)*.008+.004*q.release;
     const b=1.012+.007*q.rise+.012*q.release;
     const ox=0,oy=Math.min(sy-1,.88)*(ix===0?-.32:-.1);
     const aperture=new B.Vector4(halfW,halfH,sx*b,sy*b),motion=new B.Vector4(x,y,ox,oy);
     for(const m of materials){m.setVector4('frame',aperture);m.setVector4('lens',motion);}
   }
   const load=()=>Promise.all([texture('tungsten','warm.webp'),texture('moon','cold.webp'),farm?.load()]);
   function dispose() {
     farm?.dispose();
     for(const m of disposable)try{m.dispose();}catch{}
     for(const m of materials)try{m.dispose();}catch{}
     disposable.length=materials.length=0;
   }
   return {load,draw,dispose,quality(value){mode=value;},farm};
 }
 function world(id,name) {
   let theatre,score,job;
   return {id,name,
     async create(ctx) {
       const set=root.RVVenueSets[id];
       score=root.RVVenueScore.create(id);
       const mine=job={};
       const unit=await stage(ctx,id,set,()=>job===mine);
       if(!unit)return;
       if(job!==mine){unit.dispose();return;}
       theatre=unit;
       await unit.load();
       if(job!==mine||unit!==theatre)return;
       unit.draw(score.state);
     },
     quality(q){theatre?.quality(q);},
     lighting(){return score?.state||null;},
     update(dt,a,soles){if(theatre)theatre.draw(score.frame(dt,a),soles,a);},
     dispose(){job=null;theatre?.dispose();theatre=score=null;}
   };
 }
 root.RVVenueFloor={world};
})(window);
