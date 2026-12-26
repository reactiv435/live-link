// 2.9 · 07 and 15. One shared camera-space mesh, no screen texture, extra
// WebGL context, light or timer. All positions are measured on the selected
// native rig. A render frame can never substitute for another hand capture.
(function(root){
  'use strict';
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),unit=x=>clamp(x,0,1);
  const lerp=(a,b,t)=>a+(b-a)*t,smooth=x=>{x=unit(x);return x*x*(3-2*x);};
  const valid=p=>!!p&&Number.isFinite(p[0]+p[1])&&p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1;
  const separation=(p,q,a)=>Math.hypot((p[0]-q[0])*a,p[1]-q[1]);
  const clock=()=>performance.now()*.001,TAU=2*Math.PI;
  let rig=null;

  // Every shell consists of two individually capped half hearts. The poles,
  // rounded shoulders and tapered point share a normal across the join until
  // the two halves roll open. The smaller hearts use the same cut, fewer rings.
  function geometry(cat){
    const pos=[],nrm=[],tag=[],tex=[],idx=[];
    const bez=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t*t*t;
    function curve(u){
      const t=u<.5?2*u:2*u-1;
      return u<.5?[bez(0,.166,.497,.497,t),bez(.284,.581,.47,.191,t)]:
        [bez(.497,.497,.165,0,t),bez(.191,-.095,-.34,-.514,t)];
    }
    function patch(nx,ny,meta,point){
      const base=pos.length/3;
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        const u=i/nx,v=j/ny,q=point(u,v);
        pos.push(q[0],q[1],q[2]);nrm.push(q[3]??0,q[4]??0,q[5]??1);
        tex.push(u,v);tag.push(...meta);
        if(j&&i){
          const k=base+j*(nx+1)+i;
          idx.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1);
        }
      }
    }
    function heart(number){
      const main=number===0,n=main?56:16,m=main?22:8;
      for(const side of [-1,1]){
        patch(n,m,[main?0:1,number,side,0],(u,v)=>{
          const [x,y]=curve(u),p=curve(Math.max(0,u-.001)),q=curve(Math.min(1,u+.001));
          // Emit rear faces first. Transparent glass keeps depth writes off.
          const dx=q[0]-p[0],dy=q[1]-p[1],a=Math.PI*(1-v);
          const h=Math.sin(a),d=Math.cos(a),z=.206;
          // Cross the arc and radial tangents. The smaller y slope through
          // the cleft gives a cleaner glint at the top of the central seam.
          const seam=.08+.92*smooth(x/.126);
          const nx=-dy*z*h*seam,ny=dx*z*h,nz=(dx*y-dy*x)*d;
          const norm=Math.hypot(nx,ny,nz)||1;
          return [side*x*h,y*h,d*z,side*nx/norm,ny/norm,nz/norm];
        });
        if(main)patch(2,m,[0,0,side,1],(u,v)=>[0,lerp(-.514,.284,u)*Math.sin(Math.PI*v),
          .206*Math.cos(Math.PI*v),-side,0,0]);
      }
    }
    function orbit(from){
      const point=t=>[.732*Math.cos(t),.181*Math.sin(t),.667*Math.sin(t)];
      patch(48,6,[2,0,0,0],(u,v)=>{
        const t=from+Math.PI*u,p=point(t),c=Math.cos(v*TAU),s=Math.sin(v*TAU),rad=.0075;
        return [p[0]+rad*c*Math.cos(t),p[1]+rad*s,p[2]+rad*c*Math.sin(t)];
      });
      if(from!==0)return;
      for(const k of [0,1])patch(10,6,[2,k+1,0,0],(u,v)=>{
        const h=Math.sin(Math.PI*v)*(k? .026:.038);
        return [h*Math.cos(u*TAU),h*Math.sin(u*TAU),(k? .026:.038)*Math.cos(v*Math.PI)];
      });
    }
    function spray(i){
      const seed=(.2387+i*.61803399)%1,rank=(.51+i*.381966+Math.sin(i*5.11)*.36+1)%1;
      if(cat){
        patch(10,6,[4,seed,rank,i],(u,v)=>{
          const s=v*2-1,h=Math.sin(Math.PI*u),w=Math.sqrt(Math.max(0,h))*(.19+.24*u);
          return [w*s,.97*(u-.49)-.085*Math.exp(-14*s*s)*u*u,
            h*(.17*s*s-.12)+.22*u*u*u+.21*s*(u-.32)];
        });
      }else{
        // Six triangular facets meet at either tip of a stretched ember.
        patch(6,3,[3,seed,rank,i],(u,v)=>[.127*Math.sin(v*Math.PI)*Math.cos(TAU*u),
          v-.5,.127*Math.sin(v*Math.PI)*Math.sin(TAU*u)]);
      }
    }
    function moth(){
      for(const side of [-1,1]){
        for(const k of [0,1])patch(12,9,[5,k,side,0],(u,v)=>{
          const outer=k?bez(.015,.48,.685,.291,u):bez(.012,.57,.803,.682,u);
          const y=k?bez(.024,.15,-.285,-.492,u):bez(.061,.315,.866,.617,u);
          const span=(k? .265:.33)*Math.sin(u*Math.PI*.77);
          return [outer*v+.016*(1-v),y*v+(.078-.128*k)*(1-v)+span*(v-.55),
            .13*v*v-.058*Math.sin(v*Math.PI)+.045*Math.sin(4.2*u)*v];
        });
        patch(6,2,[6,0,side,0],(u,v)=>[side*(.13*u*u+.009*v),.19+.15*u+.014*v,.02]);
      }
      patch(8,8,[6,1,0,0],(u,v)=>[.055*Math.cos(u*TAU)*Math.sin(v*Math.PI),
        .57*(v-.46),.055*Math.sin(u*TAU)*Math.sin(v*Math.PI)+.026]);
    }
    // Transparent surfaces in painter's order. The rear orbital arc sits
    // behind the ruby while the front wire crosses its face.
    patch(1,1,[7,0,0,0],(u,v)=>[u-.5,v-.5,0]);
    if(!cat)orbit(Math.PI);
    const count=cat?16:32;
    for(let i=0;i<count;i++)spray(i);
    for(let j=1;j<=7;j++)heart(j);
    heart(0);
    if(cat)moth();else orbit(0);
    // Specular points travel with the actual lobes, never with the canvas.
    // A pair on the main bevel and a single, later light on a daughter stone.
    for(const [id,sign,w] of [[0,-1,.206],[1,1,.131],[2,1,.091]]){
      patch(1,1,[8,id,sign,w],(u,v)=>[u-.5,v-.5,0]);
    }
    return {pos,nrm,tag,tex,idx};
  }
  const VERTEX=`
    precision highp float;
    attribute vec3 position,normal;
    attribute vec2 uv;
    attribute vec4 mark;
    uniform mat4 uCamera;
    uniform vec4 uFrame,uPose;
    varying vec4 vMark;
    varying vec3 vNormal,vPoint;
    varying vec2 vTex,vScreen;
    varying float vFade;
    mat2 roll(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    void main(){
      float a=uFrame.y,dir=uFrame.w,k=mark.x,s=mark.y,h=mark.z;
      float part=smoothstep(1.066,1.535,a),life=smoothstep(0.,.17,a);
      float yaw=dir*(.36-.58*smoothstep(.03,.98,a)+.104*sin(a*4.7));
      float tilt=dir*(.15*sin(a*3.7+.18)-.075);
      float pitch=-.13+.136*sin(a*3.31);
      vec3 p=position,n=normal;
      float zScale=1.,f=1.;
      if(k<1.5){
        if(k<.5){
          float open=part*h;
          p*=1.+.047*sin(8.2*a-.72)-.34*part;
          p.xz=roll(.97*open)*p.xz;
          n.xz=roll(.97*open)*n.xz;
          p.xy=roll(-.58*open)*p.xy;
          n.xy=roll(-.58*open)*n.xy;
          p.xy+=vec2(.292*open,-.11*part);
          f=life*(1.-smoothstep(1.156,1.596,a));
          if(mark.w>.5)f*=smoothstep(.01,.24,part);
        }else{
          float seed=fract(s*.618034),rank=fract(s*.437371+.074);
          float t=max(0.,a-1.057-.151*rank);
          float u=1.-pow(1.-clamp(t/1.51,0.,1.),2.);
          float angle=s*2.39996+.09;
          float turn=(.5-seed)*1.2+sin(t*4.1+rank*4.)*.238;
          zScale=1.+(.29-.6*rank)*u;
          p*=(.154+.113*rank)*smoothstep(0.,.245,t);
          p.xy=roll(turn)*p.xy;n.xy=roll(turn)*n.xy;
          p.xz=roll(.73*sin(t*3.1+angle))*p.xz;
          n.xz=roll(.73*sin(t*3.1+angle))*n.xz;
          p+=vec3(dir*cos(angle)*(.508+.47*rank)*u,
            (.473*sin(angle)+.07)*u+.126*t*t+.061*sin(5.08*t+angle)*u,.13*rank);
          f=smoothstep(.025,.219,t)*(1.-smoothstep(.722+seed*.12,1.29+.17*seed,t));
        }
        p.xz=roll(yaw)*p.xz;n.xz=roll(yaw)*n.xz;
        p.yz=roll(pitch)*p.yz;n.yz=roll(pitch)*n.yz;
        p.xy=roll(tilt)*p.xy;n.xy=roll(tilt)*n.xy;
      }else if(k<2.5){
        float angle=4.877*a+s*3.24;
        if(s>.5)p+=vec3(.732*cos(angle),.181*sin(angle),.667*sin(angle));
        p*=.815+.361*part;
        p.xy=roll(.391+.166*sin(a*3.4))*p.xy;
        p.yz=roll(-.14+.177*cos(2.44*a))*p.yz;
        f=smoothstep(.36,.73,a)*(1.-smoothstep(1.19,1.63,a));
      }else if(k<4.5){
        bool petal=k>3.5;
        float t=max(0.,a-1.084-h*.169);
        float angle=s*6.2831853+.39;
        float q=1.-exp(-t*(petal?2.37:3.15));
        float dist=(.48+.532*h)*q;
        zScale=1.+(.33-.575*h)*q;
        p*=petal? .103+.176*h:.079+.103*h;
        p.xz=roll(s*4.+t*(petal?4.19:2.055))*p.xz;
        p.yz=roll((.5-h)*3.+t*2.65)*p.yz;
        p.xy=roll(angle-1.5708+(petal?2.64*t:0.))*p.xy;
        p+=vec3(dir*cos(angle)*dist+.077*q*sin(t*5.27+angle),
          sin(angle)*dist*.72+.197*t-(petal? .23:.111)*t*t,.19*(s-.5));
        f=smoothstep(.019,.165,t)*(1.-smoothstep(.54+.06*h,(petal?1.55:1.15)+.18*s,t));
      }else if(k<6.5){
        float t=max(0.,a-1.038);
        float q=1.-exp(-2.11*t);
        if(k<5.5){
          float flap=.615+.538*sin(22.8*t-.41*s);
          p.z+=sin(flap)*p.x;p.x*=h*cos(flap);
        }
        p.yz=roll(.31+.09*sin(t*12.))*p.yz;
        p.xz=roll(dir*.57*cos(t*3.11))*p.xz;
        p.xy=roll(dir*(-.49+.244*sin(t*5.01)))*p.xy;
        p*=.34*smoothstep(.05,.381,t);
        p+=vec3(dir*(.491*q+.152*sin(4.111*t)*q),.379*q+.144*sin(t*4.7)*q+.13*t,.224);
        f=smoothstep(.018,.259,t)*(1.-smoothstep(1.137,1.58,t));
      }else if(k>7.5){
        // Two broad, staggered reflections. A third leaves with the largest
        // little heart. Their soft trails decay rather than flash repeatedly.
        float rank=fract(2.*.437371+.074);
        float t=max(0.,a-1.057-.151*rank);
        float u=1.-pow(1.-clamp(t/1.51,0.,1.),2.);
        float angle=2.*2.39996+.09;
        float beat=s<.5 ? .91:(s<1.5 ? 1.105:1.706);
        float dawn=(a-beat)/.33;
        float beam=1.-smoothstep(.025,1.,abs(dawn));
        vec3 center;
        if(s<1.5){
          center=vec3(h*(.36+.041*dawn),s<.5 ? .326:-.084,.09);
          center*=1.+.047*sin(8.2*a-.72)-.34*part;
          center.xz=roll(.97*part*h)*center.xz;
          center.xy=roll(-.58*part*h)*center.xy;
          center.xy+=vec2(.292*part*h,-.11*part);
        }else{
          zScale=1.+(.29-.6*rank)*u;
          center=vec3(dir*cos(angle)*(.508+.47*rank)*u-.033,
             (.473*sin(angle)+.07)*u+.126*t*t+.061*sin(5.08*t+angle)*u+.055,.13*rank);
        }
        center.xz=roll(yaw)*center.xz;
        center.yz=roll(pitch)*center.yz;
        center.xy=roll(tilt)*center.xy;
        p.xy=roll(.32+.23*dawn)*p.xy*mark.w*(.54+beam);
        p+=center;
        f=beam;
      }else{
        p.xy*=1.81+part*.51;
        f=life*(1.-smoothstep(1.1,1.89,a));
      }
      float depth=uPose.z*zScale;
      float metres=2.*depth/max(.01,abs(uCamera[1][1]));
      vec2 offset=vec2((uPose.x-.5)*uFrame.x,.5-uPose.y)*metres;
      vec3 view=vec3(offset+p.xy*uPose.w,sign(uCamera[2][3])*(depth-p.z*uPose.w));
      gl_Position=uCamera*vec4(view,1.);
      vScreen=vec2(.5)+vec2(.5,-.5)*gl_Position.xy/gl_Position.w;
      vMark=mark;vTex=uv;vPoint=p;vNormal=n;vFade=f*(1.-smoothstep(2.388,2.67,a));
    }
  `;

  const FRAGMENT=`
    precision highp float;
    uniform vec4 uFrame,uEyes,uTilt;
    varying vec4 vMark;
    varying vec3 vNormal,vPoint;
    varying vec2 vTex,vScreen;
    varying float vFade;

    float bell(float x){return exp(-x*x);}
    float trace(float x,float pixels){
      float d=max(fwidth(x),.0001);
      return 1.-smoothstep((pixels-.4)*d,(pixels+.55)*d,abs(x));
    }
    float protect(){
      vec2 xy=(vScreen-uEyes.xy)*vec2(uFrame.x,1.);
      vec2 uv=vec2(dot(xy,uTilt.xy),dot(xy,vec2(-uTilt.y,uTilt.x)));
      float eyes=smoothstep(.925,1.28,length(uv*uEyes.zw));
      vec2 a=smoothstep(vec2(.02,.084),vec2(.065,.149),vScreen);
      float widescreen=smoothstep(.579,.794,uFrame.x);
      vec2 room=vec2(.068,.201)*widescreen;
      vec2 b=1.-smoothstep(vec2(.788,.566)+room,vec2(.849,.62)+room,vScreen);
      return min(eyes,a.x*a.y*b.x*b.y);
    }
    void main(){
      float k=vMark.x,s=vMark.y,h=vMark.z,t=uFrame.y;
      vec2 uv=vTex;
      vec3 d=cross(dFdx(vPoint),dFdy(vPoint));
      d*=inversesqrt(max(dot(d,d),1.e-20));
      if(d.z<0.)d=-d;
      vec3 color;
      float alpha;
      float vis=protect()*vFade;
      vec3 gold=vec3(1.,.565,.146),champagne=vec3(1.,.886,.63);
      if(k<1.5){
        // A rolling pair of studio strips and a cooler reflected floor.
        // Use the surface normal for the interior. Angle-based UVs have a
        // pole at the centre and would pinch the reflections into spokes.
        vec3 n=normalize(vNormal);
        bool rear=n.z<0.;
        if(rear)n=-n;
        n=normalize(mix(n,d,k<.5? .034:.118));
        float view=clamp(n.z,0.,1.),edge=1.-view;
        float rim=edge*edge*(1.08-.08*edge);
        float light=.5+.5*dot(n,vec3(-.485,.731,.48));
        vec3 ref=reflect(vec3(0.,0.,-1.),n);
        vec3 entry=refract(vec3(0.,0.,-1.),n,.659);
        float red=.42+.58*light;
        vec3 tint=mix(vec3(.97,.045,.103),vec3(1.,.045,.394),uFrame.z);
        if(k>.5)tint=mix(tint,vec3(1.,.307,.362),fract(.614*s)*.86);
        float line=ref.y-.184*ref.x;
        float bar=1.-smoothstep(.033,.123,abs(line-.793));
        float sky=smoothstep(-.51,.07,-ref.x)*smoothstep(-.54,-.092,ref.z);
        float pane=(.25*bar+bell(11.*(line-.7))*.66+bell(39.*(line-.574))*.87)
                     *smoothstep(-.967,.235,-ref.x);
        float side=ref.x+.145*ref.y;
        float strip=bell(16.*(side-.764))*(1.-smoothstep(.38,.815,abs(ref.y-.17)));
        float rail=bell(46.*(side+.891))*(1.-smoothstep(.256,.705,abs(ref.y+.057)));
        float pin=pow(max(0.,dot(n,normalize(vec3(-.347,.461,.747)))),162.);
        float slope=ref.y+.317*ref.x+.228*sin(4.11*entry.x+.63*t);
        float horizon=bell((slope+.749)*5.5);
        vec3 fringe=vec3(bell((slope+.678)*20.),bell((slope+.752)*19.),bell((slope+.81)*23.));
        float inner=bell((view-.376)*13.8);
        float near=bell((view-.139)*25.);
        float pool=bell((entry.y+.107*entry.x-.198+.081*sin(4.*entry.x+.81*t))*14.);
        float heat=.132+.278*red+.39*edge+.158*pool;
        vec3 highlight=mix(champagne,vec3(1.,.747,.904),uFrame.z);
        color=mix(vec3(.021,.002,.027),tint,heat);
        color+=tint*(.265*inner+.46*horizon+.315*pool+.42*rim);
        color+=vec3(.413,.232,.381)*fringe+vec3(.257,.013,.061)*sky;
        color+=highlight*(.325*inner+.558*rail+.716*near+.358*pool);
        color+=vec3(.954,.961,1.)*(.934*pane+1.24*pin+.647*strip);
        // Refracted companion to the main strip. The inner reflection
        // turns with the normal, including along the two opening faces.
        float caustic=bell((view-.687+.1*entry.x+.081*entry.y*sin(2.3*t))*43.);
        float fan=pow(clamp(.5-.5*ref.y,0.,1.),2.);
        float facet=bell((line+.13-.27*ref.x+.065*sin(2.61*t)) * 22.);
        color+=highlight*(.64*caustic*fan+.085*facet);
        float gloss=max(max(pane,pin),max(.821*strip,.814*rail));
        alpha=.254+.52*rim+.162*light+.46*inner+.372*pool+.33*horizon+.835*gloss+.2*near;
        if(vMark.w>.5){color=mix(color,highlight,.514);alpha=.64;}
        if(rear){alpha*=.465;color=mix(color,highlight,.099);}
        if(k>.5){alpha+=.226;color+=vec3(.196,.065,.093);}
        else alpha+=.08+.24*caustic*fan;
      }else if(k<3.5){
        float key=max(0.,dot(d,vec3(-.484,.458,.744)));
        float glint=pow(.5+.5*cos(uv.x*12.566-t*4.16+s*5.3),8.);
        float bevel=smoothstep(.23,.95,1.-abs(d.z));
        float star=pow(max(0.,dot(d,normalize(vec3(-.467,.411,.787)))),22.);
        color=mix(vec3(.733,.234,.032),gold,key)+champagne*(.151+.531*glint+.361*bevel+star);
        alpha=k<2.5? .93:.53+.41*key;
      }else if(k<4.5){
        float sheen=pow(max(0.,1.-abs(d.z)),.613);
        float l=clamp(.491+.441*dot(d,vec3(-.35,.91,.207))+.054*h,0.,1.);
        float ridge=pow(abs(uv.y-.5)*2.,2.6);
        float fibre=.5+.5*sin(33.*uv.y+6.*uv.x);
        color=mix(vec3(.093,.006,.053),vec3(.88,.035,.222),l*l);
        color+=vec3(.428,.169,.281)*(sheen+.375*ridge)*(.77+.23*fibre);
        alpha=.964;
      }else if(k<5.5){
        float vein=trace(fract(uv.x*4.+.31*uv.y+.52)-.5,.66);
        float lead=max(vein,trace(uv.y-.804-.054*sin(uv.x*5.2),.831));
        float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
        float brass=max(lead,trace(edge,1.16));
        float l=.37+.54*max(0.,dot(d,vec3(.166,.67,.735)));
        color=mix(vec3(.282,.006,.072),vec3(.993,.056,.338),l*uv.y);
        color+=vec3(.63,.188,.253)*pow(.5+.5*sin(uv.x*4.+uv.y*6.+t*4.),5.);
        color=mix(color,mix(vec3(.22,.048,.013),champagne,l),brass);
        alpha=.963;
      }else if(k<6.5){
        color=mix(vec3(.293,.045,.016),gold,d.z);alpha=.997;
      }else{
        float r=length(uv-.5)*2.;
        if(k>7.5){
          vec2 a=abs(uv-.5)*2.;
          float ray=bell(29.*a.x)*bell(a.y*2.82)+bell(25.*a.y)*bell(a.x*3.47);
          float center=bell(10.*r);
          float bloom=bell(4.3*r);
          color=mix(mix(champagne,vec3(1.,.43,.704),uFrame.z),vec3(1.),clamp(center+ray,0.,1.));
          alpha=(.811*ray+center+.34*bloom)*(1.-smoothstep(.73,1.,r));
        }else{
          color=mix(vec3(1.,.184,.037),vec3(1.,.009,.233),uFrame.z);
          alpha=.33*exp(-4.7*r*r)*(1.-smoothstep(.714,1.,r));
        }
      }
      if(vis*alpha<.003)discard;
      gl_FragColor=vec4(color,clamp(alpha*vis,0.,1.));
    }
  `;

  function surface(r){
    const {B,scene,cat}=r,geo=geometry(cat);
    const mesh=new B.Mesh('RV.Kiss',scene);
    let mat;
    try{
      mat=new B.ShaderMaterial('RV.Kiss.Glass',scene,{vertexSource:VERTEX,fragmentSource:FRAGMENT},{
        attributes:['position','normal','uv','mark'],
        uniforms:['uCamera','uFrame','uPose','uEyes','uTilt'],needAlphaBlending:true
      });
      mat.onError=()=>{r.failed=true;mesh.setEnabled(false);};
      mesh.setVerticesData('position',new Float32Array(geo.pos),false,3);
      mesh.setVerticesData('normal',new Float32Array(geo.nrm),false,3);
      mesh.setVerticesData('uv',new Float32Array(geo.tex),false,2);
      mesh.setVerticesData('mark',new Float32Array(geo.tag),false,4);
      mesh.setIndices(geo.idx);
      mat.backFaceCulling=false;mat.disableDepthWrite=true;
      mesh.material=mat;mesh.alphaIndex=12;
      mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false;mesh.receiveShadows=false;
      mesh.setEnabled(false);
      const frame=new B.Vector4(),pose=new B.Vector4(),eyes=new B.Vector4(),axis=new B.Vector4();
      return {
        hide(){mesh.setEnabled(false);},
        dispose(){mesh.dispose();mat.dispose();},
        draw(p,age,x,y,depth,size,dir){
          frame.set(p.aspect,age,cat?1:0,dir);pose.set(x,y,depth,size);
          const w=clamp(1.27*p.span,.022,.199);
          eyes.set(p.eye[0],p.eye[1],1/w,1/(w*.498));
          axis.set(p.down[1],-p.down[0],0,0);
          mat.setMatrix('uCamera',p.camera.getProjectionMatrix());
          mat.setVector4('uFrame',frame);mat.setVector4('uPose',pose);
          mat.setVector4('uEyes',eyes);mat.setVector4('uTilt',axis);
          mesh.setEnabled(true);
        }
      };
    }catch(e){mesh.dispose();mat?.dispose();throw e;}
  }

  function portrait(r){
    const {B,scene}=r,camera=scene.activeCamera;
    if(!camera)return null;
    const engine=scene.getEngine(),v=camera.viewport;
    const aspect=engine.getRenderWidth()/engine.getRenderHeight();
    if(!Number.isFinite(aspect)||aspect<=0)return null;
    const screen={x:v.x,y:1-v.y-v.height,width:v.width,height:v.height};
    const matrix=scene.getTransformMatrix();
    function project(n){
      n.computeWorldMatrix(true);
      const v=B.Vector3.Project(n.getAbsolutePosition(),r.identity,matrix,screen);
      return Number.isFinite(v.x+v.y+v.z)&&v.z>=0&&v.z<=1?[v.x,v.y]:null;
    }
    const lip=project(r.mouth),eye=project(r.eyes);
    if(!lip||!eye)return null;
    const span=separation(lip,eye,aspect);
    if(!(span>.004&&span<.37))return null;
    const down=[(lip[0]-eye[0])*aspect/span,(lip[1]-eye[1])/span];
    const depth=Math.abs(B.Vector3.TransformCoordinates(r.mouth.getAbsolutePosition(),camera.getViewMatrix()).z);
    if(!(depth>camera.minZ*1.14&&depth<camera.maxZ))return null;
    return {lip,eye,aspect,down,span,depth,camera};
  }

  function forget(r){
    r.cue=null;r.relaxed=r.previous=r.handStamp=-Infinity;
  }
  function occupied(r){
    return !!(root.RVHostGuests?.busy?.()||root.RVMochiLive?.hostBusy?.(r.hero.id)||
      root.RVMochiLive?.holding?.()||root.RVHeroFire?.reservesKiss?.());
  }
  function pathFromLips(r,p,hand){
    const start=p.lip.slice(),aspect=p.aspect;
    let dir=hand?Math.sign(hand.palm[0]-start[0]):(r.cat?-1:1);
    if(!dir)dir=1;
    if(start[0]>.635)dir=-1;
    if(start[0]<.297)dir=1;
    // Reserve enough room for both lobes at their largest size. The
    // protected oval tilts with the eyes. Prefer a landing below it, or
    // use an open flank on a low close-up. The path locks at release.
    const dx=p.down[0],dy=p.down[1],e=p.eye[0]*aspect,b=p.eye[1];
    const span=1.28*clamp(1.27*p.span,.022,.199);
    const ex=span*Math.hypot(dy,.498*dx),ey=span*Math.hypot(dx,.498*dy);
    // Leave the comment rail and footer free on 9:16. On a wider portrait
    // the lens can catch more of the glass below the chin.
    const room=smooth((aspect-.579)/.215);
    const l=.065*aspect,u=.151,rightLimit=(.787+.068*room)*aspect,bottom=.567+.201*room;
    const max=Math.min(.193+.104*room,.346*aspect),targetX=(.451+.25*(start[0]-.5)+(.063+.059*room)*dir)*aspect;
    const targetY=clamp(Math.max(start[1]+.077+.023*room,b+1.89*p.span),.338,.469+.151*room);
    let end,best=-1,width;
    function route(left,top,right,base,priority){
      const w=Math.min(max,(right-left)/1.19,(base-top)/1.20);
      if(!(w>.032)||priority*w<=best)return;
      width=w;best=w*priority;
      end=[clamp(targetX,left+.595*w,right-.595*w)/aspect,
        clamp(targetY,top+.607*w,base-.593*w)];
    }
    route(l,Math.max(u,b+ey+.009),rightLimit,bottom,1.26);
    route(l,u,Math.min(rightLimit,e-ex-.009),bottom,dir<0?1.07:1);
    route(Math.max(l,e+ex+.009),u,rightLimit,bottom,dir>0?1.07:1);
    route(l,u,rightLimit,Math.min(bottom,b-ey-.012),.86);
    if(!end){end=[.436,.38];width=max*.62;}
    if(Math.abs(end[0]-p.eye[0])>.134)dir=end[0]<p.eye[0]?-1:1;
    return {start,end,dir,aspect,width,depth:p.depth};
  }
  function launch(r,p,t,hand,manual){
    if(!p||!valid(p.lip)||!Number.isFinite(t)||r.shot||r.failed||t<r.until||occupied(r))return false;
    const launch=t+(manual? .308:0);
    r.shot={launch,at:t,manual};
    if(!manual)Object.assign(r.shot,pathFromLips(r,p,hand));
    r.until=launch+2.87;
    forget(r);
    return true;
  }

  // All three phases are measured. Contact alone, an open hand over a cup,
  // a held O vowel or a reused face sample cannot advance through the cue.
  function handInfo(p,h,perf,q){
    const raw=perf.hands?.[h.screen],arm=perf.body?.arms?.[h.screen];
    const repeat=q&&h.screen===q.screen&&h.sample===q.hand;
    if(h.fresh!==true||h.ambiguous||!(h.ageMs>=0&&h.ageMs<=(repeat?225:164))||!(h.confidence>=.66)||h.pinching||
       !valid(h.palm)||!valid(h.wrist)||!valid(h.index)||!(raw?.whole===true)||
       raw.ambiguous||(Object.hasOwn(perf.hands,'observedAt')&&perf.hands.observedAt!==h.sample)||
       raw.pose==='fist'||raw.pose==='thumb'||raw.pose==='point'||raw.pose==='peace'||
       !(raw.open>.50&&raw.gap>.409)||raw.curl?.length!==5||!raw.curl.every(Number.isFinite)||
       raw.curl.slice(1).filter(x=>x<.486).length<3||arm?.src!=='hand'||
       arm.wrist?.length!==3||!arm.wrist.every(Number.isFinite)||
       !Number.isFinite(h.sample)||h.sample!==(raw.at??perf.hands.at)||Math.abs(h.sample-perf.at)>(repeat?225:181))return null;
    const a=p.aspect,m=p.lip,unit=clamp(p.span,.025,.137);
    const tip=separation(h.index,m,a),palm=separation(h.palm,m,a);
    const lateral=(h.palm[0]-m[0])*a,vertical=h.palm[1]-m[1];
    const under=lateral*p.down[0]+vertical*p.down[1];
    const near=(tip<unit*1.18||palm<unit*.95)&&palm<unit*2.13&&under>-.37*unit&&under<1.99*unit;
    return {screen:h.screen,stamp:h.sample,arm:arm.wrist,palm:h.palm,tip,range:palm,
      x:lateral,y:vertical,near,unit,distance:Math.min(tip,palm)};
  }
  function sense(r,p,t,hands,perf){
    const bs=perf?.face?.bs,stamp=perf?.at;
    if(!bs||perf.face.ok===false||![stamp,bs.mouthPucker,bs.jawOpen].every(Number.isFinite)||
        !valid(p.lip)||!hands.length||hands.some(h=>h.pinching)){
      forget(r);return;
    }
    if(stamp===r.previous){
      // Losing the selected side must still interrupt contact when the
      // opposite hand remains visible on a repeated phone face.
      const q=r.cue;
      if(q&&(t-q.arrived>.20||!hands.some(h=>h.screen===q.screen&&h.sample===q.hand&&!h.ambiguous)))
        r.cue=null;
      return;
    }
    if(stamp<r.previous||stamp-r.previous>218)forget(r);
    r.previous=stamp;
    const purse=bs.mouthPucker,jaw=bs.jawOpen,occluded=!!perf.hands?.overFace;
    if(purse<0||purse>1||jaw<0||jaw>.398||!occluded&&bs.mouthFunnel>.71){
      r.cue=null;return;
    }
    let q=r.cue;
    if(!occluded&&purse<.31&&jaw<=.32)r.relaxed=stamp;
    let h=null;
    for(const hand of hands){
      if(q&&hand.screen!==q.screen)continue;
      const pose=handInfo(p,hand,perf,q);
      if(pose&&(!h||pose.distance<h.distance))h=pose;
    }
    if(!h){r.cue=null;return;}
    if(q&&(h.stamp<q.hand||h.stamp-q.hand>200||stamp-q.at>919||h.stamp-q.first>919)){
      r.cue=null;return;
    }
    // A newer phone face can break a hold, but it cannot vote a second
    // time for an old hand, establish a new contact or move the launch.
    if(h.stamp<=r.handStamp){
      if(q&&(t-q.arrived>.20||(occluded?stamp-q.seen>=223:!q.armed&&(purse<.494||jaw>.293))))
        r.cue=null;
      return;
    }
    r.handStamp=h.stamp;
    // hands.overFace is intentionally wider than the mouth. Fingers can
    // pass the chin after a real pucker without producing another measured
    // mouth sample. Never arm or launch while the face is occluded.
    if(occluded){
      if(q&&stamp-q.seen<223){q.hand=h.stamp;q.arrived=t;}
      else r.cue=null;
      return;
    }
    if(!q){
      if(!h.near||purse<.57||jaw>.253||stamp-r.relaxed>1290)return;
      r.cue={screen:h.screen,at:stamp,first:h.stamp,hand:h.stamp,arrived:t,seen:stamp,count:1,armed:false};return;
    }
    q.hand=h.stamp;q.arrived=t;q.seen=stamp;
    if(!q.armed){
      if(!h.near||purse<.494||jaw>.293){r.cue=null;return;}
      if(++q.count>=3&&stamp-q.at>=104&&h.stamp-q.first>=104){
        q.armed=true;q.origin=h;q.since=stamp;q.steps=0;
      }
      return;
    }
    // The launch must move AWAY from the lips. Require both an observed
    // wrist displacement and growth relative to the rendered head. A push
    // straight toward the lens can instead use measured arm depth.
    const dt=stamp-q.since,o=q.origin,handDt=h.stamp-o.stamp;
    if(dt>616||handDt>616||h.y-o.y>.963*o.unit){r.cue=null;return;}
    const screen=Math.hypot(h.x-o.x,h.y-o.y);
    const travel=Math.hypot(h.arm[0]-o.arm[0],h.arm[1]-o.arm[1]);
    const away=h.range-o.range,forward=h.arm[2]-o.arm[2];
    const arc=screen>.586*o.unit&&travel>.108&&away>.396*o.unit&&h.y-o.y<.618*o.unit;
    const push=forward>.155&&away>-.22*o.unit&&h.y-o.y<.56*o.unit;
    if(++q.steps>=2&&dt>=67&&handDt>=67&&(arc||push))launch(r,p,t,h,false);
  }

  function draw(r,p,t){
    const s=r.shot,a=t-s.launch;
    if(a<0)return;
    // Reserve the manual gesture during the pucker. Frame the flight only
    // when the heart leaves the lips, after head movement and any dance cut.
    if(!s.start){
      if(!valid(p.lip)){r.shot=null;r.art?.hide();return;}
      Object.assign(s,pathFromLips(r,p,null));
    }
    if(a>2.68||Math.abs(p.aspect-s.aspect)>.038){
      r.shot=null;r.art?.hide();return;
    }
    const f=smooth(a/1.074),opening=smooth((a-1.08)/.57);
    const begin=smooth(a/.28),curve=Math.sin(f*Math.PI);
    // Fixed physical size after the inhale. The expanding silhouette comes
    // from the actual perspective flight toward the lens.
    const near=Math.max(p.camera.minZ*1.48,s.depth*.248);
    const depth=lerp(Math.max(near,s.depth*.896),near,f)-opening*near*.049;
    const maxWidth=s.width;
    const metres=2.*near/maxProjection(p.camera);
    const size=maxWidth*metres*(.24+.76*begin);
    const x=lerp(s.start[0],s.end[0],f)+s.dir*.046*curve;
    const y=lerp(s.start[1]+.004,s.end[1],f)+.030*curve-.026*opening;
    if(!r.art)r.art=surface(r);
    r.art.draw(p,a,x,y,depth,size,s.dir);
  }
  function maxProjection(camera){
    return Math.max(.05,Math.abs(camera.getProjectionMatrix().m[5]));
  }
  function clear(){
    if(!rig)return;
    rig.shot=null;rig.until=rig.last=-Infinity;forget(rig);rig.art?.hide();
  }
  function dispose(){
    if(!rig)return;
    const old=rig;rig=null;old.art?.dispose();
  }
  function bind(hero,scene,B){
    if(rig?.hero===hero&&rig?.scene===scene)return;
    dispose();
    if(!hero?.spec?.faceit||!['cat07','hatter15'].includes(hero.id)||!B?.ShaderMaterial||!scene)return;
    const mouth=hero.node('RV_Mouth'),eyes=hero.node('RV_Eyes');
    if(!mouth||!eyes)return;
    rig={hero,scene,B,mouth,eyes,identity:B.Matrix.Identity(),cat:hero.id==='cat07',
      mode:'off',blocked:false,mirror:false,failed:false,shot:null,art:null};
    clear();
  }
  function frame({t,mode,busy,hands,perf,mirror}){
    const r=rig;
    if(!r||r.failed||!Number.isFinite(t))return;
    try{
      if(t-r.last>.355||t<r.last)clear();
      r.last=t;
      const armed=mode==='flow'||mode==='fire';
      r.blocked=busy||occupied(r);
      const changed=r.mode!==mode||r.mirror!==mirror;
      r.mode=mode;r.mirror=mirror;
      if(changed||r.blocked||!armed||t<r.until)forget(r);
      if(r.blocked||(changed&&!r.shot?.manual)){
        if(r.shot){r.art?.hide();r.shot=null;r.until=t+.32;}
        return;
      }
      if(!r.shot&&(!armed||t<r.until))return;
      if(!r.shot&&!hands?.length){
        // Preserve only a clean neutral baseline before a hand enters the
        // crop. No partially completed kiss may span lost hand tracking.
        forget(r);
        const bs=perf?.face?.bs;
        if(!perf?.hands?.overFace&&perf?.face?.ok!==false&&Number.isFinite(perf?.at)&&
           bs?.mouthPucker>=0&&bs.mouthPucker<.31&&bs.jawOpen>=0&&bs.jawOpen<=.32)
          r.previous=r.relaxed=perf.at;
        return;
      }
      const p=portrait(r);
      if(!p){clear();return;}
      if(!r.shot)sense(r,p,t,hands,perf);
      if(r.shot)draw(r,p,t);
    }catch(_){
      r.failed=true;r.shot=null;r.art?.hide();
    }
  }
  function manual(hero){
    const r=rig,t=clock();
    if(!r||r.hero!==hero||t-r.last>.32||r.blocked||r.failed)return false;
    try{return launch(r,portrait(r),t,null,true);}catch(_){return false;}
  }
  function expression(hero,bs,i,preset){
    const r=rig,s=r?.shot;
    if(!s?.manual||r.hero!==hero||preset||r.blocked||r.failed)return bs;
    const t=clock()-s.at;
    if(t<0||t>.58)return bs;
    const weight=smooth(t/.178)*(1-smooth((t-.278)/.302))*(1-smooth((bs[i.jawOpen]-.056)/.146));
    if(weight<.008)return bs;
    const out=bs.slice();
    // Gather the corners just for the button's short kiss. Keep these
    // final-pose weights out of the measured channels used by sense().
    // A speaking jaw fades out the cue, and a tracked kiss stays the host's.
    out[i.mouthPucker]=Math.max(out[i.mouthPucker],.97*weight);
    out[i.mouthFunnel]=Math.max(out[i.mouthFunnel],.35*weight);
    out[i.cheekPuff]=Math.max(out[i.cheekPuff],.19*weight);
    for(const corner of [i.mouthSmileLeft,i.mouthSmileRight,i.mouthStretchLeft,i.mouthStretchRight])
      out[corner]*=1-weight*.93;
    for(const cheek of [i.cheekSquintLeft,i.cheekSquintRight])
      out[cheek]=Math.max(out[cheek],.175*weight);
    return out;
  }
  function status(){
    const r=rig;
    if(!r)return null;
    return {ready:!r.failed,automatic:r.mode!=='off',blocked:r.blocked,active:!!r.shot||clock()<r.until};
  }
  root.RVHostKiss={bind,clear,dispose,frame,expression,manual,status};
})(window);
