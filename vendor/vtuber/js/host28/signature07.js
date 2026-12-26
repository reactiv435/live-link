// ReactivVibeAI / 07. Hand-set ruby glass and rolled velvet.
// Uses the active Babylon camera and two small, reusable meshes. All geometry
// is built here. No video, texture downloads, extra canvas or extra render loop.
(function (root) {
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),unit=x=>clamp(x,0,1);
  const mix=(a,b,k)=>a+(b-a)*k,TAU=2*Math.PI;
  const smooth=x=>{x=unit(x);return x*x*(3-2*x);};
  const dist=(a,b,A)=>Math.hypot((a[0]-b[0])*A,a[1]-b[1]);
  const position=p=>!!p&&Number.isFinite(p[0]+p[1])&&p[0]>=0&&p[1]>=0&&p[0]<=1&&p[1]<=1;
  let rig=null;

  // Physical lengths are fractions of the picture height at the anchor's
  // depth. Convert back to view space before projection. The wings and
  // curved petals keep perspective and the scene depth test at any crop.
  const COMMON=`
    precision highp float;
    attribute vec3 position;
    attribute vec2 uv;
    attribute vec4 stamp;
    uniform mat4 uCamera;
    uniform vec4 uFrame,uPose,uMotion;
    varying vec2 vTex;
    varying vec3 vPoint,vImage;
    varying vec4 vType;
    varying float vFade;
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    void projectAt(vec2 center,vec3 shape,float depth){
      vec2 shift=vec2((center.x-.5)*uFrame.x,.5-center.y);
      float scale=2.*depth/max(.1,abs(uCamera[1][1]));
      vec3 p=vec3((shift+shape.xy)*scale,sign(uCamera[2][3])*(depth-shape.z*scale));
      // Use a camera-facing positive Z for the light rig even when Babylon
      // projects down positive Z. A bent facet then reflects the key on
      // the same side as the satin, glasses and silver on Mel.
      vPoint=vec3(p.xy,shape.z*scale-depth); vTex=uv; vType=stamp;
      gl_Position=uCamera*vec4(p,1.);
      // Divide after interpolation so the protected portrait stays put
      // when the near tip of a large petal rolls across the far tip.
      vImage=vec3(.5*gl_Position.w+vec2(.5,-.5)*gl_Position.xy,gl_Position.w);
    }
  `;
  const LIGHT=`
    #ifdef GL_OES_standard_derivatives
    #extension GL_OES_standard_derivatives : enable
    #endif
    precision highp float;
    varying vec2 vTex;
    varying vec3 vPoint,vImage;
    varying vec4 vType;
    varying float vFade;
    uniform vec4 uFrame,uFace;
    vec3 normalOfSurface(){
      vec3 n=cross(dFdx(vPoint),dFdy(vPoint));
      n*=inversesqrt(max(1.e-18,dot(n,n)));
      return n.z<0.?-n:n;
    }
    float eyes(){
      if(uFace.z<=0.)return 1.;
      vec2 screen=vImage.xy/max(.001,vImage.z);
      return smoothstep(1.,1.29,length((screen-uFace.xy)*uFace.zw));
    }
    float key(vec3 n){return max(0.,dot(n,vec3(-.47,.69,.55)));}
    float trace(float x,float d,float pixels){
      return 1.-smoothstep(pixels-.4,pixels+.55,abs(x)/max(.00035,d));
    }
    float edge(float x,float pixels){return trace(x,fwidth(x),pixels);}
    vec3 brass(float light,float gleam){
      return mix(vec3(.33,.125,.045),vec3(1.,.67,.29),light)
            +vec3(.83,.79,.62)*gleam;
    }
  `;

  const WINGS=COMMON+`
    void main(){
      vec3 p=position;
      float phase=uFrame.z;
      if(stamp.y!=0.){
        // Two independent hind wings follow the fore wings through the fold.
        float a=uMotion.x+step(.5,stamp.x)*.082+.025*sin(phase*8.+stamp.y);
        float reach=p.x;
        p.x=stamp.y*reach*cos(a);
        p.z+=.037+reach*sin(a)+.022*reach*reach*sin(phase*11.+reach*5.);
      }
      p.xz=turn(-uMotion.y)*p.xz;
      // The middle foot stays at the index tip while the thorax pitches.
      p.y+=.225;
      p.yz=turn(-uMotion.z)*p.yz;
      p.x*=uPose.w;
      vFade=uMotion.w;
      projectAt(uPose.xy,p*uPose.z,uFrame.y);
    }
  `;
  const GLASS=LIGHT+`
    void main(){
      vec3 n=normalOfSurface();
      float l=key(n),u=vTex.x,v=vTex.y;
      float t=uFrame.z,kind=vType.x;
      float gleam=pow(max(0.,dot(n,vec3(.28,.66,.69))),14.);
      float sheen=.5+.5*sin(5.*n.x-3.*n.y+2.8*u+1.7*t);
      vec3 rgb;
      float alpha=1.;
      if(kind<1.5){
        // Curved lead came follows authored fore and hind wing surfaces.
        // Variable pane spacing keeps the stained glass legible at phone size.
        float bow=.031*sin(u*5.2+v*2.6+kind)+.061*(1.-u)*(v-.5);
        float band=(v+bow)*(kind<.5?4.6:3.55);
        float seam=band-floor(band+.5);
        float arch=u+.074*sin(v*4.3+kind)+.072*(v-.5);
        float bar=min(abs(arch-.56),abs(arch-.823));
        // Filter on the unwrapped coordinate. Taking fwidth of the seam
        // itself used to draw an extra bright line through a folded pane.
        float dv=fwidth(band),du=fwidth(arch);
        float detail=1.-smoothstep(.25,.62,dv+du);
        float branch=trace(seam,dv,.54)*smoothstep(.03,.19,u);
        float rail=trace(bar,du,.57);
        float outer=min(min(v,1.-v),min(u,1.-u));
        float rim=edge(outer,.96);
        // The same two rails divide the coloured panes and their solder.
        // A cameo cut through the forewing carries the choker's oval setting.
        float col=step(.56,arch)+step(.823,arch);
        float cell=.5+.5*cos(floor(band)*2.14+col*1.83+kind);
        vec2 cameo=vec2((u-.675)*12.7,(v-.553)*6.6);
        cameo.y+=.19*cameo.x;
        float radius=length(cameo);
        float setting=(1.-kind)*(1.-smoothstep(.29,.64,fwidth(radius)));
        float jewel=setting*(1.-smoothstep(.87,1.07,radius));
        float inset=setting*edge(radius-1.,.66);
        float frame=max(max(branch,rail)*detail*(1.-jewel),max(rim,inset));
        float core=max(trace(seam,dv,1.14)*smoothstep(.035,.17,u),trace(bar,du,1.13));
        float under=max(core*detail*(1.-jewel),max(setting*edge(radius-1.,1.19),edge(outer,1.58)));
        float bevel=pow(1.-min(1.,abs(seam)*2.),4.)*detail;
        float flare=pow(max(0.,cos(7.4*u-3.5*v+cell*1.84+t*.94)),13.);
        float hot=clamp(1.16-u*.57-v*.29+.42*(cell-.5)*detail+.082*vType.y,0.,1.);
        vec3 ruby=mix(vec3(.073,.013,.046),vec3(.88,.006,.074),hot*hot);
        ruby+=vec3(.18,.018,.044)*(l+.5*bevel);
        ruby+=vec3(.45,.115,.126)*flare*(.26+.74*sheen);
        ruby+=vec3(.82,.75,.65)*(gleam*.55+bevel*cell*.14);
        // A broad cool window travels with the curved glass. Keep it
        // separate from the smaller warm specular catches in the brass.
        float windowLight=1.-smoothstep(.055,.26,abs(n.x+.36*n.y-.31+.085*u));
        ruby+=vec3(.16,.144,.24)*windowLight*(.34+.54*v);
        vec3 stone=mix(vec3(.17,.003,.039),vec3(1.,.114,.18),
          smoothstep(-.84,.43,.45*cameo.x-.87*cameo.y));
        float fleck=1.-smoothstep(.062,.39,length(cameo+vec2(.25,-.3)));
        ruby=mix(ruby,stone+fleck*vec3(.92,.78,.67),jewel);
        float flash=pow(max(0.,sin(u*7.+v*.92+t*1.4)),15.);
        vec3 lead=brass(.27+.46*l+.19*sheen,gleam+.65*flash);
        rgb=mix(ruby,vec3(.105,.024,.019),under*.88);
        rgb=mix(rgb,lead,frame);
        alpha=mix(.66+.20*hot+.09*windowLight,.995,max(under,jewel));
      }else if(kind>5.5){
        rgb=mix(vec3(.31,.005,.055),vec3(1.,.048,.082),.4*l+.58*sheen);
        rgb+=vec3(1.,.6,.39)*pow(.5+.5*sin(n.y*6.+t),7.);
      }else if(kind>4.5){
        rgb=vec3(.16,.003,.038)+vec3(.54,.009,.022)*l+vec3(.82,.39,.26)*gleam;
      }else{
        float shine=pow(.5+.5*cos(n.x*9.+n.y*6.+t*.73),7.);
        rgb=brass(.29+.68*l,shine*.56+gleam);
        if(kind>2.5&&kind<3.5)rgb*=.36+.64*step(.12,fract(u*6.));
      }
      rgb*=.93+.08*uFrame.w;
      float opacity=alpha*eyes()*vFade;
      if(opacity<.012)discard;
      gl_FragColor=vec4(rgb,opacity);
    }
  `;

  const CURL=COMMON+`
    void main(){
      float seed=stamp.x,rank=stamp.y,side=stamp.z,len=abs(stamp.w);
      bool motes=stamp.w<0.;
      if(motes&&side>2.5){
        // A shear of silk strikes before the velvet has unfolded. The
        // moving coordinate is distance along one curved, banked stroke.
        bool dust=side>3.5;
        float t=uMotion.x,dir=uMotion.y;
        float lead=dust ? .006+.119*rank : .011*rank;
        float run=(t-lead)/(.505+.129*seed);
        float stretch=.395+.19*rank;
        float phase=run-(dust?0.:(1.-uv.x)*stretch);
        float s=clamp(phase,.0,1.),inv=1.-s;
        float arc=s*inv,turning=6.3*s+seed*5.73+rank;
        vec2 start=vec2((uPose.x-.5)*uFrame.x,uPose.y);
        float edgeRoom=max(.023,uFrame.x*.5-start.x*dir);
        float outX=min(.192,.934*edgeRoom);
        vec2 shoulder=vec2(dir*outX,-.109-.021*seed);
        vec2 top=vec2(dir*outX*.91,-.372-.083*seed);
        vec2 tip=vec2((uPose.z-.5)*uFrame.x-dir*(.049+.173*seed),.029+.137*rank);
        tip.y+=.079*seed;
        vec2 v=tip-start;
        vec2 curve=3.*arc*(inv*shoulder+s*top)+s*s*s*v;
        vec2 tangent=3.*(inv*inv*shoulder+2.*arc*(top-shoulder)+s*s*(v-top));
        vec2 normal=vec2(-tangent.y,tangent.x)*inversesqrt(max(.00001,dot(tangent,tangent)));
        float crosswind=sin(turning+1.21*rank);
        curve+=normal*arc*(.127*crosswind+.062*cos(16.*s+seed*2.14));
        float width=len*(.44+.50*abs(cos(turning))+.11*arc);
        vec2 c=curve+start;
        if(dust){
          c+=normal*(.027+.104*s)*cos(seed*109.93+rank*41.6);
          c+=position.xy*len;
        }else c+=normal*position.y*width;
        vec2 launch=vec2(.5+c.x/uFrame.x,c.y);
        float z=mix(uMotion.w,uFrame.y,s);
        z*=.985+.063*sqrt(s)*sin(turning-.37);
        vFade=smoothstep(.0,.027,t-lead)*(1.-smoothstep(.301,.837,t));
        vFade*=smoothstep(-.001,.032,phase)*(1.-smoothstep(.791,1.,phase));
        projectAt(launch,vec3(0.),z);
        return;
      }
      bool thread=motes&&abs(side)>1.5;
      if(thread)side=sign(side);
      float delay=.34*rank+.057*seed+(motes ? .058 : 0.)+(thread ? .12*seed : 0.);
      float age=clamp((uMotion.x-delay)/(1.46+.56*seed),0.,1.);
      if(thread)age=max(0.,age-(1.-uv.x)*(.046+.1*seed));
      float fall=age*age;
      float dir=uMotion.y;
      float spread=1.-pow(1.-age,3.);
      float theta=dir*(rank*5.27+age*3.3-.74+seed*.38);
      float skew=sin(theta+seed*.74);
      float rx=min(.417,uFrame.x*.416),ry=.294+.065*seed;
      float ring=.71+.29*seed+.1*len;
      ring+=motes ? .114*sin(29.*seed+4.*rank+.97*age) : .061*side;
      vec2 mid=uPose.zw;
      // Start at the sweeping hand. The wave opens around the shoulders,
      // rises past the ears and then loosens into a falling outer arc.
      vec2 dest=mid+vec2(rx*ring*cos(theta)/uFrame.x,-ry*skew+.32*fall-.048);
      // A light launch down the same tangent as the arm gives each
      // layer a common origin before the staggered petals drift apart.
      float release=smoothstep(0.,.57,spread);
      vec2 launchPoint=uPose.xy+vec2(dir*.081/uFrame.x,-.066)*sin(release*3.14159);
      vec2 center=mix(launchPoint,dest,release);
      float flutter=sin(9.43*age+6.7*seed);
      center+=spread*vec2(.037*flutter/uFrame.x,.032*cos(8.1*age+9.1*rank));
      float spin=side*(age*5.41+seed*5.7)+.31*skew+.36*flutter+.71*sin(rank*31.+3.*age);
      float pitch=.43*sin(theta*1.19+1.1*seed)+.23*cos(5.9*age);
      vec3 p=position;
      float s=uv.x;
      p.z+=.028*sin(s*4.7-age*7.4+seed*6.)*sin(s*3.14159);
      p.yz=turn(spin+.74*(s-.5))*p.yz;
      p.xz=turn(pitch)*p.xz;
      float heading=atan(ry*cos(theta),-rx*sin(theta))+.78*(seed-.5)+.42*sin(23.8*seed+rank*16.);
      center.x+=.018*spread*sin(29.7*seed+15.6*rank)/uFrame.x;
      center.y+=.037*spread*cos(36.2*seed+14.4*rank);
      p.xy=turn(heading+.2*sin(age*7.4+seed*2.))*p.xy;
      if(motes)p=vec3(turn(.41*side)*vec2(.82*position.x,position.y),0.);
      if(thread){
        vec2 drift=vec2(cos(theta),-.84*sin(theta+seed*.74));
        p=vec3(mix(vec2(-.65*dir,-1.),drift,release)*position.y,0.);
      }
      float size=len*(.48+.52*spread)*uMotion.z*(.98+.035*uFrame.w);
      // The near and far arcs physically pass in front of and behind 07.
      float around=uFrame.y*(1.+.136*cos(theta+1.1*seed)-.077*side);
      float depth=mix(uMotion.w,around,release);
      vFade=smoothstep(0.,.063,age)*(1.-smoothstep(.64,1.,age));
      projectAt(center,p*size,depth);
    }
  `;
  const VELVET=LIGHT+`
    void main(){
      float u=vTex.x,v=vTex.y,seed=vType.x;
      if(vType.w<0.&&vType.z>2.5){
        float rank=vType.y;
        float alpha=eyes()*vFade;
        if(vType.z>3.5){
          vec2 p=2.*vTex-1.;
          float d=length(p),star=abs(p.x*p.y);
          float flare=(1.-smoothstep(.001,.016,star))*(1.-smoothstep(.13,.97,d));
          float lit=exp(-4.71*d)+(.18+seed*.74)*flare+.24*(1.-smoothstep(.04,.097,d));
          float spec=.53+.47*pow(.5+.5*cos(uFrame.z*8.+seed*31.),3.);
          vec3 dye=mix(vec3(1.,.16,.23),vec3(1.,.77,.31),seed);
          alpha*=lit*spec;
          if(alpha<.004)discard;
          gl_FragColor=vec4(dye+lit*lit*.55,min(.96,alpha));
        }else {
          float taper=sin(3.14159*u),w=2.*v-1.;
          float wave=w+.091*sin(u*13.+seed*17.)+.11*cos(7.*u+uFrame.z*3.);
          float span=.042+.74*pow(max(0.,taper),.67);
          float axis=abs(wave)/span;
          float profile=(1.-smoothstep(.12,.94,axis));
          float fiber=abs(wave+.072*sin(15.*u+rank*9.));
          float gold=1.-smoothstep(.017,.053+fwidth(v)*.79,fiber);
          float gauze=.46+.32*cos(w*17.+4.*u-5.*uFrame.z+seed)+.19*sin(8.*w+5.*u);
          float glint=pow(.5+.5*cos(13.*u+seed*32.-uFrame.z*3.),4.);
          vec3 red=mix(vec3(.38,.007,.079),vec3(1.,.15,.18),gauze);
          vec3 sun=mix(vec3(1.,.44,.18),vec3(1.,.97,.77),glint);
          float silk=.59*profile*(.39+.62*gauze);
          alpha*=pow(max(.0,taper),.53)*(.39*exp(-3.74*axis)+silk+.97*gold);
          if(alpha<.004)discard;
          gl_FragColor=vec4(mix(red,sun,min(1.,gold+.35*glint)),min(.99,alpha));
        }
        return;
      }
      if(vType.w<0.&&abs(vType.z)>1.5){
        float s=sin(3.14159*u);
        float weft=v+.079*sin(6.*u+seed*11.)+.052*sin(15.*u+uFrame.z*4.)*s;
        float along=pow(.5+.5*cos(54.*u+seed*66.-uFrame.z*3.4),4.);
        float amber=pow(.5+.5*sin(5.7*u+vType.y*38.),3.3);
        float glow=exp(-abs(weft-.5)*10.);
        float spun=(1.-smoothstep(.025,.1+fwidth(v)*.58,abs(weft-.5)))*(.21+.87*along);
        vec3 c=mix(vec3(1.,.23,.31),vec3(1.,.85,.39),amber);
        float o=(.24*glow+.44*spun)*s*s*vFade*eyes();
        if(o<.004)discard;
        gl_FragColor=vec4(c+.49*spun,o);
        return;
      }
      if(vType.w<0.){
        vec2 q=abs(2.*vTex-1.);
        float r=length(q);
        float a=.5+.5*sin(.97*uFrame.z+seed*23.79);
        float glint=.51+.49*pow(.5+.5*sin(uFrame.z*5.04+seed*21.39),3.);
        float core=1.-smoothstep(.052,.142,r);
        float glow=exp(-r*4.9)*(1.-smoothstep(.61,.99,r));
        float flare=pow(max(0.,1.-min(q.x,q.y)*23.),2.)*pow(max(0.,1.-r),2.);
        vec3 col=mix(vec3(.93,.109,.27),vec3(1.,.68,.28),a);
        float opacity=(core+1.04*glow+.93*flare)*vFade*glint*eyes();
        if(opacity<.003)discard;
        gl_FragColor=vec4(col+core*.69+.43*flare,min(.99,opacity));
        return;
      }
      vec3 n=normalOfSurface();
      float edgeLight=pow(max(0.,1.-abs(n.z)),1.6);
      float fall=key(n);
      float lip=min(min(u,1.-u),min(v,1.-v));
      float edgeBand=edge(lip,.58),wire=edge(lip,1.27);
      float fold=.5+.5*cos(6.7*v+1.18*sin(u*4.3)+seed*3.1);
      float strand=.5+.5*sin(v*146.+sin(u*4.9)*4.7);
      strand*=1.-smoothstep(.009,.028,fwidth(v));
      float tease=pow(.5+.5*sin(u*7.+n.x*4.-n.y*1.57+uFrame.z*1.1),9.);
      float rose=clamp(.22+.18*fold+.58*fall+.36*edgeLight+.054*strand,0.,1.);
      float dye=.5+.5*sin(seed*19.5);
      vec3 deep=mix(vec3(.128,.002,.046),vec3(.35,.008,.069),dye);
      vec3 pale=mix(vec3(.94,.036,.169),vec3(1.,.305,.395),dye*dye);
      vec3 cloth=mix(deep,pale,rose*rose);
      float wet=pow(max(0.,dot(n,normalize(vec3(.47,.36,.87)))),12.);
      float tooth=sin(13.*u-v*7.+3.44*seed)+.64*sin(18.9*u+v*4.57);
      float rim=smoothstep(.45,1.,u+.024*tooth);
      cloth+=vec3(.24,.069,.108)*(.49*rim+edgeLight+.47*wet);
      // The folded velvet darkens at the cut base. A crushed satin vein
      // gives a turn a readable front and back even on the small petals.
      float vein=v-.46-.078*sin(u*4.5+.38*seed);
      float welt=(1.-smoothstep(.018,.103,abs(vein)))*sin(3.14159*u);
      cloth*=.69+.31*smoothstep(.01,.48,u);
      cloth=mix(cloth,vec3(.21,.01,.066),.53*welt);
      cloth+=vec3(.19,.071,.103)*welt*smoothstep(-.04,.077,vein)*(.41+.58*fall);
      cloth+=vec3(.26,.019,.128)*tease*edgeLight;
      cloth+=vec3(.118,.021,.061)*(.35+.65*fold)*smoothstep(.76,1.,abs(v*2.-1.));
      float pin=pow(.5+.5*cos(8.7*u-3.8*n.y+uFrame.z*1.61+seed),13.);
      vec3 thread=brass(.39+.55*fall,tease*.62+pin*.95);
      vec3 rgb=mix(cloth,vec3(.43,.041,.033),wire*.76);
      rgb=mix(rgb,thread,edgeBand*(.15+.66*pin+.19*rim));
      rgb*=.94+.095*uFrame.w;
      float fade=vFade*eyes();
      if(fade<.012)discard;
      gl_FragColor=vec4(rgb,fade);
    }
  `;

  function surface(){
    const pos=[],tex=[],tags=[],idx=[];
    function grid(m,n,tag,point){
      const offset=pos.length/3;
      for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
        const u=i/m,v=j/n;
        pos.push(...point(u,v));tex.push(u,v);tags.push(...tag);
        if(!i||!j)continue;
        const b=offset+i*(n+1)+j,a=b-n-1;
        idx.push(a-1,a,b,b,b-1,a-1);
      }
    }
    // A swept, tapered tube with a stable local frame. Used for the bent
    // brass antennae, the segmented body and the three pairs of landing feet.
    function tube(path,radius,kind,res=12,sides=6){
      const length=Math.hypot;
      grid(res,sides,[kind,0,0,0],(u,v)=>{
        const p=path(u),a=path(Math.max(0,u-.002)),b=path(Math.min(1,u+.002));
        let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
        const s=length(x,y,z)||1;x/=s;y/=s;z/=s;
        const l=length(x,y),nx=l?-y/l:1,ny=l?x/l:0;
        const r=radius(u),co=r*Math.cos(v*TAU),si=r*Math.sin(v*TAU);
        return [p[0]+co*nx-si*z*ny,p[1]+co*ny+si*z*nx,p[2]+si*(x*ny-y*nx)];
      });
    }
    function jewel(x,y,z,r,kind=2){
      grid(8,10,[kind,0,0,0],(u,v)=>{
        const f=Math.sin(u*Math.PI);
        return [x+r*f*Math.cos(v*TAU),y+r*Math.cos(u*Math.PI),z+r*f*Math.sin(v*TAU)];
      });
    }
    return {grid,tube,jewel,pos,tex,tags,idx};
  }
  function bez(a,b,c,d,u){
    const v=1-u;
    return v*v*v*a+3*u*v*v*b+3*u*u*v*c+u*u*u*d;
  }
  function butterfly(){
    const g=surface();
    // Positive yaw brings the negative side forward even when the whole
    // insect is mirrored. Lay the far glass first for alpha compositing.
    for(const side of [1,-1]){
      // Closed, asymmetric teardrop profiles with a small notch and a
      // swallowtail. Both sides share a hinge and have separate glass panes.
      g.grid(24,13,[1,side,0,0],(u,v)=>{
        const spread=Math.sin(Math.PI*u);
        const x=mix(bez(.01,.24,.64,.715,u),bez(.007,.245,.756,.715,u),v);
        const y=mix(bez(-.026,-.33,-.44,-.19,u),bez(.016,.176,.122,-.19,u),v);
        return [x,y,.108*spread*(1-.72*v*v)-.063*spread*v];
      });
      g.grid(13,5,[1,side,0,0],(u,v)=>{
        const taper=Math.sin(Math.PI*u);
        return [bez(.55,.64,.76,.854,u),bez(-.19,-.264,-.37,-.387,u)
          +.047*taper*(v-.5),.022*taper+.025*v];
      });
      // A faceted garnet caps each swallowtail. Both ends use the very
      // same hinge as their hind wing, including during the landing fold.
      g.grid(4,6,[6,side,0,0],(u,v)=>{
        const radius=Math.sin(u*Math.PI)*.029;
        return [.854+radius*Math.cos(v*TAU),-.413+.049*Math.cos(Math.PI*u),
          .0125+radius*Math.sin(v*TAU)];
      });
      g.grid(34,16,[0,side,0,0],(u,v)=>{
        const spread=Math.sin(Math.PI*u);
        const x=mix(bez(.004,.79,1.09,1.16,u),bez(.004,.22,.747,1.16,u),v);
        const y=mix(bez(.005,.047,.182,.778,u),bez(.005,.539,.812,.778,u),v);
        const z=spread*(.04+.122*Math.sin(v*2.8))+.064*spread*(v-.5)*u;
        return [x,y,z];
      });
    }
    g.tube(u=>[.118-.171*u,-.13+.194*u,.024+.02*Math.sin(u*Math.PI)],
      u=>.006+.024*Math.sin(u*2.4),3,17,10);
    g.jewel(-.058,.064,.039,.046);
    g.jewel(.014,-.003,.06,.041,5);
    for(const side of [-1,1]){
      g.jewel(-.083,.078,.042+.033*side,.014,5);
      const antenna=u=>[bez(-.077,-.122,-.15,-.235,u),
        bez(.083,.103,.217,.23,u),.041+side*(.015+.111*u)];
      g.tube(antenna,u=>.0054-.002*u,2);
      g.jewel(...antenna(1),.012);
      for(let k=0;k<3;k++){
        const x=(k-1)*.074;
        const stem=u=>[bez(x*.35,x*1.22,x*1.09,x*.97,u),
          bez(-.026,-.088,-.149,-.225,u),side*(.019+Math.sin(u*Math.PI)*.045)];
        g.tube(stem,u=>.0075-.0034*u,2,9,5);
        g.jewel(...stem(1),.0067);
      }
    }
    return g;
  }
  function petals(){
    const g=surface();
    // All layers of the fan share one material. Soft flecks fill the
    // spaces between the large lobes, all in the same draw as the cloth.
    // A few short strands of reflected brass move with the flowing fan.
    // Depth test every section against hair, sleeves and fingers.
    // A short warm edge and flecks of metal travel from the lifted wrist
    // just before the main petals unfold, without another rendering pass.
    for(let j=0;j<5;j++){
      const seed=(j*.754877666+.09)%1;
      g.grid(42,1,[seed,j/4,3,-(j===0?.087:.016+.025*seed)],(u,v)=>[0,v-.5,0]);
    }
    for(let j=0;j<54;j++){
      const seed=(j*.618033989+.411)%1,rank=(j*.27283+.08)%1;
      g.grid(1,1,[seed,rank,4,-(.0085+.031*seed**2)],(u,v)=>[u-.5,v-.5,0]);
    }
    for(let j=0;j<26;j++){
      const seed=(j*.754877666+.04)%1,rank=(j*.569840291+.19)%1;
      g.grid(12,1,[seed,rank,j%3===0?2:-2,-(.007+.012*seed)],(u,v)=>[0,v-.5,0]);
    }
    for(let i=0;i<125;i++){
      const seed=(i*.754877666+.04)%1,rank=(i*.569840291+.19)%1;
      const side=i%3===0?1:-1;
      g.grid(1,1,[seed,rank,side,-(.017+.041*seed**3)],(u,v)=>[u-.5,v-.5,0]);
    }
    // The narrow base gathers to a cup, then fans out to a broad scalloped
    // lip. Curl the corners back and pull one lobe higher than the other.
    for(let i=46;i>=0;i--){
      const seed=(i*.618033989+.117)%1,rank=(i*.473101+.29)%1;
      const large=i<4,mid=i<17;
      const span=large ? .108+.078*seed : mid ? .052+.061*seed : .014+.031*seed;
      const side=large?1:i%3===0?-1:Math.sin(i*17.1);
      const asym=.49-seed;
      g.grid(large?20:mid?11:6,large?22:mid?12:6,[seed,rank,side,span],(u,v)=>{
        const w=2*v-1,t=w*w,a=Math.pow(u,.77),tip=u*u*u;
        const fan=Math.sin(a*1.82),ruffle=Math.sin(w*6.58+TAU*seed);
        const width=(.274+.091*seed)*(.09+.91*fan)*(1-.085*t*u);
        const x=u-.473-.195*t*u*u+.091*w*asym*u
          -(.072+.022*seed)*Math.exp(-16*(w+.24*asym)**2)*tip
          +.018*ruffle*tip-.034*t*Math.pow(1-u,5);
        const y=w*width+.043*Math.sin(3.32*u+seed*4.1)*fan+.056*asym*tip;
        const z=-.124*Math.sin(u*3.45)+.132*t*fan+.125*asym*w*tip
          +.042*ruffle*tip-.046*Math.pow(u,6)*(.14+.86*t)
          -.041*Math.exp(-29*w*w)*fan+.022*Math.sin(11*w+seed*5.4)*fan;
        return [x,y,z];
      });
    }
    return g;
  }

  function makePart(name,B,scene,geo,vertexSource,fragmentSource,order){
    const mesh=new B.Mesh(name,scene);
    let material,failed=false,shown=false;
    try{
      material=new B.ShaderMaterial(name+'-surface',scene,{vertexSource,fragmentSource},{
        attributes:['position','uv','stamp'],
        uniforms:['uCamera','uFrame','uPose','uMotion','uFace'],
        needAlphaBlending:true,needAlphaTesting:false
      });
      material.onError=()=>{failed=true;shown=false;mesh.setEnabled(false);};
      mesh.setVerticesData('position',new Float32Array(geo.pos),false,3);
      mesh.setVerticesData('uv',new Float32Array(geo.tex),false,2);
      mesh.setVerticesData('stamp',new Float32Array(geo.tags),false,4);
      mesh.setIndices(geo.idx);
      material.backFaceCulling=false;
      material.disableDepthWrite=true;
      mesh.material=material;
      mesh.alwaysSelectAsActiveMesh=true;
      mesh.isPickable=false;mesh.receiveShadows=false;
      mesh.alphaIndex=order;
      mesh.setEnabled(false);
    }catch(err){mesh.dispose();material?.dispose();throw err;}
    const frame=new B.Vector4(),pose=new B.Vector4(),motion=new B.Vector4(),face=new B.Vector4();
    return {
      get failed(){return failed;},
      show(ctx,x,y,z,w,a,b,c,d,depth=ctx.depth){
        if(failed)return;
        const f=ctx.face;
        frame.set(ctx.aspect,depth,ctx.clock,ctx.energy);pose.set(x,y,z,w);motion.set(a,b,c,d);
        face.set(f.x,f.y,1/f.rx,1/f.ry);
        material.setMatrix('uCamera',ctx.projection);
        material.setVector4('uFrame',frame);material.setVector4('uPose',pose);
        material.setVector4('uMotion',motion);material.setVector4('uFace',face);
        if(!shown){mesh.setEnabled(true);shown=true;}
      },
      hide(){if(shown){mesh.setEnabled(false);shown=false;}},
      dispose(){mesh.dispose();material.dispose();}
    };
  }

  function reset(r){
    r.readers.clear();r.butterfly=r.burst=r.sweep=null;r.peak=-Infinity;
    r.energy=0;
    r.glass.hide();r.velvet.hide();
  }
  function dispose(){
    const r=rig;rig=null;
    if(!r)return;
    r.glass.dispose();r.velvet.dispose();r.readers.clear();
  }
  function bind(hero,scene,B){
    if(rig&&rig.hero===hero&&rig.scene===scene)return true;
    dispose();
    if(hero?.id!=='cat07'||!scene||!B?.ShaderMaterial)return false;
    const head=hero.node?.('Head');
    if(!head)return false;
    const engine=scene.getEngine();
    if(engine.webGLVersion===1&&!engine.getCaps().standardDerivatives)return false;
    let glass,velvet;
    try{
      glass=makePart('07-ruby-wings',B,scene,butterfly(),WINGS,GLASS,9);
      velvet=makePart('07-velvet',B,scene,petals(),CURL,VELVET,8);
    }catch(err){glass?.dispose();velvet?.dispose();throw err;}
    const tips={},wrists={};
    for(const side of ['Left','Right']){
      tips[side.toLowerCase()]=hero.node('RV_IndexTip.'+side[0]);
      wrists[side.toLowerCase()]=hero.node(side+'Hand');
    }
    rig={hero,scene,head,tips,wrists,glass,velvet,readers:new Map(),last:-Infinity,
      clock:0,energy:0,mode:'off',peak:-Infinity,next:-Infinity,rest:-Infinity};
    return true;
  }
  // guests.js has already projected these precise rig markers. Preserve
  // their view-space depth too, so the finger can occlude a far foot and
  // the front foot actually touches its pad as Mel moves towards camera.
  function depthAt(r,node,fallback){
    const p=node?.getAbsolutePosition();
    if(!p)return fallback;
    const m=r.view;
    const z=Math.abs(p.x*m[2]+p.y*m[6]+p.z*m[10]+m[14]);
    return z>r.camera.minZ*1.08&&z<r.camera.maxZ?z:fallback;
  }
  function clearOfEyes(p,f){
    return Math.hypot((p[0]-f.x)/f.rx,(p[1]-f.y)/f.ry)>1.17;
  }
  function observed(r,h,t){
    const q=r.readers.get(h?.side);
    // The face can update faster than the desktop hands. Keep an already
    // admitted, still-visible hand between exposures without counting it
    // again. Missing, swapped and ambiguous hands still drop their reader.
    const repeat=q&&q.sample===h.sample;
    return h?.fresh===true&&!h.ambiguous&&h.confidence>=.62&&h.ageMs>=0&&Number.isFinite(h.sample)
      &&(!q||h.sample>=q.sample)&&(repeat?h.ageMs<=225&&t-q.arrived<=.19:h.ageMs<=166)
      &&(h.side==='left'||h.side==='right')&&!h.pinching
      &&position(h.index)&&position(h.wrist)&&position(h.palm);
  }
  function measure(r,hand,t){
    const A=r.aspect,f=r.face,key=hand.side;
    let q=r.readers.get(key);
    if(!q||q.sample>hand.sample||t-q.arrived>.19||hand.sample-q.sample>190){
      q={arrived:t,sample:-Infinity,line:[],still:null};
      r.readers.set(key,q);
    }
    // Repeated render frames and a phone's reused hand prediction cannot
    // complete either cue. Require independent observed captures.
    q.measured=q.sample!==hand.sample;
    if(!q.measured)return q;
    // Hold and sweep timing are detector time, in seconds. A late camera
    // packet or two animation frames drawn in quick succession cannot
    // shorten a deliberate hold or turn a slow movement into a sweep.
    q.arrived=t;q.sample=hand.sample;
    const at=q.at=hand.sample*.001;
    const tip=hand.index,palm=hand.palm,wrist=hand.wrist;
    const raised=r.mode==='fire'&&hand.point>=.54&&tip[1]<palm[1]-.009&&tip[1]<wrist[1]-.019
      &&tip[1]>.095&&tip[1]<.8&&clearOfEyes(tip,f);
    if(!raised)q.still=null;
    else if(!q.still||dist(tip,q.still.tip,A)>.031){
      q.still={tip:tip.slice(),at,n:1};
    }else q.still.n++;
    const line=q.line;
    const prev=line.at(-1);
    if(prev&&(dist(wrist,prev.w,A)>.255||at-prev.t>.166))line.length=0;
    const item={w:wrist.slice(),t:at,x:(wrist[0]-f.x)*A,y:wrist[1]-f.y};
    line.push(item);
    // Keep a fourth real sample within reach at 7–9 updates per second.
    // Dense streams still get the usual 342 ms path. Never bridge a
    // missing capture, lower the speed or waive the straightness rule.
    while(line.length>2&&line[0].t<at-.342){
      if(line.length===4&&line[0].t>=at-.444)break;
      line.shift();
    }
    if(line.length<4||t<r.next)return q;
    const start=line[0],span=at-start.t;
    const dx=item.x-start.x,dy=item.y-start.y,len=Math.hypot(dx,dy);
    if(span<.11||len<.167||len/span<.64||dist(wrist,start.w,A)<.156)return q;
    let path=0;
    for(let j=1;j<line.length;j++)
      path+=Math.hypot(line[j].x-line[j-1].x,line[j].y-line[j-1].y);
    if(len<path*.73)return q;
    // Subtract head drift so a camera pan cannot manufacture a sweep.
    const dir=Math.abs(dx)>.052?Math.sign(dx):wrist[0]>=f.x?1:-1;
    r.sweep={at:t-hand.ageMs*.001,tip:wrist.slice(),dir,strength:unit(len/span*.83),
      depth:depthAt(r,r.wrists[key],r.depth)};
    line.length=0;
    return q;
  }
  function scaleAt(r,h,dir){
    const tip=h.index,A=r.aspect;
    const room=(dir>0?1-tip[0]:tip[0])*A;
    // Size from hand length with a second limit from the costume scale.
    // Avoid a huge insect in wide shots and keep the outer wing in frame.
    const span=clamp(dist(h.wrist,tip,A)*.98,.067,.136);
    return Math.min(span,.045+.7*r.face.ry,room*.82,tip[1]*.67,A*.235);
  }
  function pick(r,seen,t){
    if(t<r.rest)return;
    let best=null;
    for(const h of seen){
      const q=r.readers.get(h.side),s=q?.still;
      if(!s||!q.measured||s.n<3||q.at-s.at<.277)continue;
      const dir=h.index[0]>=r.face.x?1:-1,size=scaleAt(r,h,dir);
      if(size<.0435||!clearOfEyes(h.index,r.face))continue;
      if(!best||s.at<best.at)best={h,at:s.at,size,dir};
    }
    if(!best)return;
    const {h,size,dir}=best;
    r.butterfly={side:h.side,tip:h.index.slice(),dir,size,at:t,last:t,out:null,music:0,
      depth:depthAt(r,r.tips[h.side],r.depth)};
  }
  function butterflyFrame(r,seen,t,dt){
    if(r.mode!=='fire'||r.glass.failed){r.butterfly=null;r.glass.hide();return;}
    if(!r.butterfly)pick(r,seen,t);
    const b=r.butterfly;
    if(!b){r.glass.hide();return;}
    const h=seen.find(q=>q.side===b.side);
    if(b.out===null){
      const jump=h?dist(b.tip,h.index,r.aspect):0;
      const step=clamp(.044+dt*1.68,.065,.127);
      const size=h?scaleAt(r,h,b.dir):0;
      if(h&&h.point>.41&&clearOfEyes(h.index,r.face)&&h.index[1]>.065&&size>.034&&jump<step){
        b.tip[0]=h.index[0];b.tip[1]=h.index[1];b.last=t;
        b.depth=depthAt(r,r.tips[h.side],b.depth);
        b.size=mix(b.size,size,1-Math.exp(-dt*9.4));
      }else if(t-b.last>.115||jump>=step)b.out=t;
    }
    const age=t-b.at,u=unit(age/.46),arrive=1-smooth(u);
    const leave=b.out===null?0:unit((t-b.out)/.38);
    if(leave>=1){r.butterfly=null;r.rest=t+.39;r.glass.hide();return;}
    const flight=Math.min(1,arrive+leave*1.75);
    // A short descending arc, two settling flutters and a gentle breathing
    // motion. Once landed there is no positional oscillator under the feet.
    const size=b.size;
    const x=b.tip[0]+size*b.dir*(.47*arrive-.31*Math.sin(u*Math.PI)+.84*leave*leave)/r.aspect;
    const y=b.tip[1]-size*(.95*arrive+.23*Math.sin(u*Math.PI)**2+1.37*leave*leave*(2-leave));
    const fade=smooth(u/.31)*(1-smooth((leave-.37)/.63));
    const settle=Math.exp(-Math.max(0,age-.49)*5.7);
    // Integrate the approach and settling beats analytically so the
    // base landing phase depends on flight time, not a frame count.
    const approach=.46*u*(1-u*u+.5*u*u*u);
    const depart=.38*leave*leave*(.875-.22*leave);
    const land=Math.min(age,.49)+(1-settle)/5.7;
    b.music+=Math.min(dt,age)*r.energy;
    const phase=TAU*(1.13*age+3.47*(approach+depart)+.79*land+.36*b.music);
    const flap=.614+.1*flight+(.162+.35*flight+.083*settle)*Math.sin(phase);
    const yaw=.55+.094*Math.sin(r.clock*1.39)+.24*flight;
    const pitch=.46+.049*Math.cos(r.clock*2.12)+.036*Math.sin(phase);
    r.glass.show(r,x,y,size*(1-.21*flight),b.dir,flap,yaw,pitch,fade,b.depth*(1-.044*flight));
  }
  function bloomFrame(r,t,peak,drop){
    if(r.velvet.failed){r.burst=null;return;}
    if(peak&&t>=r.next)r.peak=t;
    if(t-r.peak>.34)r.peak=-Infinity;
    if(r.sweep&&t-r.sweep.at>.34)r.sweep=null;
    if(r.sweep&&Number.isFinite(r.peak)&&t>=r.next){
      const sweep=r.sweep;
      const costume=clamp(.565+3.05*r.face.ry,.68,1.05);
      r.burst={at:t,x:sweep.tip[0],y:sweep.tip[1],dir:sweep.dir,depth:sweep.depth,
        cx:mix(.5,r.face.x,.58),cy:clamp(r.face.y+.148,.38,.62),
        scale:costume*(.90+.15*unit(.72*sweep.strength+.28*drop))};
      r.next=t+2.66;r.peak=-Infinity;r.sweep=null;
    }
    const q=r.burst;
    if(!q||t-q.at>2.46){r.burst=null;r.velvet.hide();return;}
    r.velvet.show(r,q.x,q.y,q.cx,q.cy,t-q.at,q.dir,q.scale,q.depth);
  }
  function frame(input){
    const r=rig;
    if(!r)return;
    const {t,face,hands,mode,busy,beat,level,drop,peak}=input||{};
    const camera=r.scene.activeCamera;
    const enabled=(mode==='flow'||mode==='fire')&&!busy&&camera&&Number.isFinite(t)
      &&face&&Number.isFinite(face.x+face.y+face.rx+face.ry)&&face.rx>0&&face.ry>0;
    if(!enabled){
      if(r.mode!=='off')reset(r);
      r.mode='off';return;
    }
    const engine=r.scene.getEngine(),w=engine.getRenderWidth(),h=engine.getRenderHeight();
    if(!(w>0&&h>0)){reset(r);r.mode='off';return;}
    const asp=w/h;
    if(t<r.last)r.rest=r.next=-Infinity;
    const cut=mode!==r.mode||t<r.last||t-r.last>.32||Math.abs(asp-r.aspect)>.04;
    if(cut){reset(r);r.origin=t;}
    else if(input.reframed){
      // A new projection cannot finish an earlier sweep or fingertip
      // hold. Keep the flying petals, wing motion and cooldowns intact.
      r.readers.clear();r.sweep=null;r.peak=-Infinity;
    }
    const elapsed=cut?0:t-r.last;
    r.mode=mode;r.last=t;r.aspect=asp;r.clock=t-r.origin;r.face=face;
    r.camera=camera;r.view=camera.getViewMatrix().m;
    r.projection=camera.getProjectionMatrix();
    r.depth=depthAt(r,r.head,camera.minZ*2);
    const energy=unit((+level||0)*.46+(+beat||0)*.33+(+drop||0)*.21);
    r.energy=mix(r.energy,energy,1-Math.exp(-elapsed*8.2));
    const seen=Array.isArray(hands)?hands.filter(h=>observed(r,h,t)):[];
    for(const hand of seen)measure(r,hand,t);
    for(const [side] of r.readers)if(!seen.some(h=>h.side===side))r.readers.delete(side);
    butterflyFrame(r,seen,t,elapsed);
    bloomFrame(r,t,peak===true,unit(+drop||0));
  }
  root.RVSignature07={bind,dispose,frame,
    status:()=>({bound:!!rig,wings:!!rig?.butterfly,petals:!!rig?.burst})};
})(window);
