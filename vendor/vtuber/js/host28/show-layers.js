// Prop graphics shared with the 15 music concept. Attach only to authored costume points.
(()=>{
'use strict';
const tau=Math.PI*2, max=Math.max, min=Math.min,sin=Math.sin,cos=Math.cos;
const clamp=(x,a=0,b=1)=>max(a,min(x,b));
const fade=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const hash=x=>{const z=sin(87.45*x+86)*672.33;return z-Math.floor(z)};
const dot=(c,x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()};
function flare(c,x,y,r,stops){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function trace(c,a,style,width,alpha=1){
 if(!a.length||alpha<.002)return;
 c.save();c.strokeStyle=style;c.lineWidth=width;c.globalAlpha*=alpha;c.beginPath();
 c.moveTo(a[0][0],a[0][1]);for(let i=1;i<a.length;i++)c.lineTo(a[i][0],a[i][1]);c.stroke();c.restore();
}
function ray(c,x,y,len,a,col,w=1,b=1){trace(c,[[x,y],[x+len*cos(a),y+len*sin(a)]],col,w,b)}
function crystal(c,x,y,w,fill){
 c.save();c.translate(x,y);c.scale(w,w);
 c.beginPath();c.moveTo(0,-1.25);c.bezierCurveTo(.025,-.09,.11,-.03,1,0);
 c.bezierCurveTo(.16,.05,.07,.04,0,1.25);c.bezierCurveTo(-.07,.07,-.16,.05,-1,0);c.bezierCurveTo(-.11,-.03,-.025,-.09,0,-1.25);
 c.fillStyle=fill;c.fill();c.restore();
}
// A strip of phosphor behind the physical needle and raised bezel. Coordinates
// are in case-width units in the same local space as the enamel face. No
// canvas pasted over the lens: fingers, cuffs and lapels can cross the dial.
function traceHeight(i,k,samples,mix=1){
 const u=i/90,edge=Math.abs(2*u-1);
 const p=samples[i],q=samples[i?i-1:0];
 const v=q+(p-q)*mix;
 return .142-.029*edge*edge+clamp(v*1.52,-1,1)*(.046+.033*k)*(1-.49*edge*edge);
}
function scope(hero,scene,B){
 const pivot=hero.node('RV_Needle'),base=hero.node('RV_GaugeRoot');
 const width=pivot?.position.z/.199;
 if(!base||pivot?.parent!==base||!(width>0&&Number.isFinite(width))||!B?.ShaderMaterial)return null;
 const vertexSource=`
 precision highp float;
 attribute vec3 position;
 attribute vec2 uv;
 uniform mat4 worldViewProjection;
 varying vec2 vTrace;
 void main(){
   vTrace=uv;
   gl_Position=worldViewProjection*vec4(position,1.);
 }`;
 const fragmentSource=`
 precision highp float;
 varying vec2 vTrace;
 uniform float uSignal;
 void main(){
   float d=abs(vTrace.y);
   // A fine electric core, teal ink around it, then light on the enamel.
   float fall=smoothstep(.0,.052,min(vTrace.x,1.-vTrace.x));
   float filament=1.-smoothstep(.045,.19,d);
   float pool=1.-smoothstep(.23,1.,d);
   float shade=1.-smoothstep(.18,.56,d);
   vec3 ink=mix(vec3(.04,.89,.86),vec3(.002,.17,.17),shade);
   vec3 col=mix(ink,vec3(.25+.38*uSignal,1.,.92),filament);
   float alpha=(.34*pool+.63*shade)*fall*smoothstep(.005,.105,uSignal);
   gl_FragColor=vec4(col,alpha);
 }`;
 let mesh,mat,failed=false;
 const pos=new Float32Array(91*6),uv=new Float32Array(91*4),idx=[];
 for(let i=0;i<=90;i++){
   const u=i/90,j=i*2;
   pos[i*6]=pos[i*6+3]=width*.657*(u-.5);
   pos[i*6+2]=pos[i*6+5]=width*.173;
   uv[i*4]=uv[i*4+2]=u;uv[i*4+1]=-1;uv[i*4+3]=1;
   if(i)idx.push(j-2,j,j-1,j-1,j,j+1);
 }
 function plot(k,s,mix){
   for(let i=0;i<=90;i++){
     const y=traceHeight(i,k,s,mix);
     pos[i*6+1]=width*(y-.058);pos[i*6+4]=width*(y+.058);
   }
 }
 function dispose(){failed=true;mesh?.dispose();mat?.dispose();}
 try{
   plot(0,new Float32Array(91),1);
   mesh=new B.Mesh('RV.Meter.Trace',scene);
   mat=new B.ShaderMaterial('RV.Meter.Phosphor',scene,{vertexSource,fragmentSource},{
     attributes:['position','uv'],uniforms:['worldViewProjection','uSignal'],needAlphaBlending:true
   });
   mat.onError=()=>{if(!failed)mesh.setEnabled(false);failed=true;};
   mesh.setVerticesData('position',pos,true,3);
   mesh.setVerticesData('uv',uv,false,2);mesh.setIndices(idx);
   mat.backFaceCulling=false;mat.disableDepthWrite=true;
   mesh.parent=base;mesh.material=mat;mesh.isPickable=false;
   mesh.alwaysSelectAsActiveMesh=true;mesh.setEnabled(false);
   return {dispose,hide(){if(!failed)mesh.setEnabled(false);},
     frame(k,s,mix){
       if(failed)return;
       if(!(k>.005)){mesh.setEnabled(false);return;}
       plot(k,s,mix);
       mesh.updateVerticesData('position',pos,false,false);
       mat.setFloat('uSignal',k);mesh.setEnabled(true);
     }};
 }catch(_){dispose();return null;}
}
const orbital=(r,i)=>{const a=i*tau/6-.30;let x=cos(r)*64,y=sin(r)*21;
 return [458+x*cos(a)-y*sin(a),196+x*sin(a)+y*cos(a),sin(r)];};
function atom(c,t,k,phrase){
 c.save();c.globalCompositeOperation='lighter';
 c.globalAlpha=phrase*(.24+.46*k);flare(c,458,196,155,['#ff391c','#b319385c','#7d122000']);
 c.globalAlpha=phrase*(.61);
 for(let i=0;i<3;i++){
  const phase=t*1.69+i*2.94+.075*sin(4*t);
  for(let j=11;j>=0;j--){
   const [x,y,z]=orbital(phase-j*.047,i);
   if(z<-.28&&Math.hypot(x-458,y-196)<25) continue;
   c.globalAlpha=phrase*((.6+.4*k)*(.68+z*.31)*Math.pow(1-j/12,2));
   flare(c,x,y,(j?9:22)+k*2,['#ffecb5','#f63c34aa','#eb185600']);
   dot(c,x,y,(j?1.8:3.96)*(1+z*.19),'#fff2d1');
   if(!j)crystal(c,x,y,6+k*5,'#fff5df');
  }
 }
 c.globalAlpha=phrase*(.6);flare(c,458,196,34+12*k,['#ffd3a6','#ff5117ad','#ed104200']);
 c.globalAlpha=phrase*(.76*k);crystal(c,458,196,12,'#fffada');
 for(let j=0;j<13;j++){
   const f=(t*.91+hash(j*.71))%1,ang=hash(j+.07)*tau,rad=56+f*(35+j*1.69);
   const x=458+rad*cos(ang),y=193+rad*sin(ang);
   c.globalAlpha=phrase*(sin(Math.PI*f)*(.24+.76*k));dot(c,x,y,(1.09+hash(j)*1.42)*(1-.45*f),'#ffd394');
 }
 c.restore();
}
function curve(a,b,d,e,u){
 const f=1-u;return [a[0]*f*f*f+3*b[0]*f*f*u+3*d[0]*f*u*u+e[0]*u*u*u,a[1]*f*f*f+3*b[1]*f*f*u+3*d[1]*f*u*u+e[1]*u*u*u];
}
function jagged(t,seed,p0,p1,p2,p3,width,len){
 const a=[];
 for(let j=0;j<=len;j++){
  const u=j/len,base=curve(p0,p1,p2,p3,u),s=sin(Math.PI*u)**.52;
  const r=sin(u*52+seed+t*14)*.57+sin(u*119+seed+t*21)*.26+sin(u*19+seed-t*10)*.74;
  a.push([base[0]+width*s*(.27*r+.55*(hash(j+seed)-.5)),base[1]+width*s*(r+hash(j*32+seed)*.7-.32)]);
 }
 return a;
}
function arc(c,t,energy){
 if(energy<=.001)return;
 c.save();c.globalCompositeOperation='lighter';c.globalAlpha=energy;
 const main=jagged(t,14,[557,122],[543,4],[255,46],[282,252],7.2,72);
 const finish=jagged(t,45,[282,252],[308,193],[352,156],[413,167],4,40);
 for(const a of [main,finish]){
   trace(c,a,'#422cff',41,.076);trace(c,a,'#3173f4',23,.18);
   trace(c,a,'#2998ff',10,.47);trace(c,a,'#5fe4ff',4.65,.84);
   trace(c,a,'#fffaff',2.11);
 }
 for(let i=0;i<7;i++){
  const m=main[8+8*i],ang=.32*i+1.84,l=17+hash(i)*28;
  const a=jagged(t*.75,30+i,m,[m[0]-l*.19,m[1]-5],[m[0]+cos(ang)*l*.7,m[1]-l*.46],[m[0]+cos(ang)*l,m[1]-sin(ang)*l],2.1,16);
  trace(c,a,'#667bff',4,.48);trace(c,a,'#bdeeff',1.18,.8);
 }
 for(const [i,[x,y]] of [[557,122],[282,252],[413,167]].entries()){
   flare(c,x,y,104,['#9cc7ff','#156fd466','#1a56aa00']);
   flare(c,x,y,27,['#ffffff','#91cafabb','#9948ff00']);crystal(c,x,y,17,'#ffffff');
   for(let j=0;j<23;j++){
    const f=(t*1.48+hash(j*7)+i*.34)%1,ang=(hash(3+j)+.11)*tau;
    const r=(16+hash(j*11)*99)*f;
    c.globalAlpha=energy*(1-f)**1.45;
    const u=x+cos(ang)*r,v=y+sin(ang)*r+f*f*32;
    ray(c,u,v,1+hash(j*3)*10,ang,j%3?'#ffd4a4':'#aaf5ff',1+hash(j)*1.43);
   }
   c.globalAlpha=energy;
 }
 c.restore();
}

// Project the Atom and copper arc from the fitted points of the hat.
function prop(c,center,source,scale,tilt,draw){
 c.save();c.translate(...center);c.rotate(tilt);c.scale(scale,scale);c.translate(-source[0],-source[1]);
 try{draw();}finally{c.restore();}
}
function paint(c,t,anchors,scale,tilt,signal,drop){
 const {atom:badge,pencil,book}=anchors;
 if(!badge||!pencil||!book||drop<.005)return;
 const x=pencil[0]-book[0],y=pencil[1]-book[1],dis=Math.hypot(x,y),s=dis/Math.hypot(275,-130);
 if(!Number.isFinite(s)||s<scale*.48||s>scale*1.55)return;
 const theta=Math.atan2(y,x)-Math.atan2(-130,275);
 c.save();c.globalAlpha=drop;
 prop(c,badge,[458,196],s,theta,()=>atom(c,t,signal,drop));c.restore();
 // The copper pencil and notebook clasp remain the two ends of the arc.
 const amount=fade((drop-.29)/.5);
 if(amount>.003)prop(c,book,[282,252],s,theta,()=>arc(c,t,amount));
}
// Three transparent cells. The jet is pinned at its narrow left end.
// The other cells pivot around their mass rather than the canvas corner.
const jet=[0,0,1536,508,.009,.67],roll=[37,514,610,503,.51,.53],curl=[871,552,489,430,.51,.55];
let air=null,loading=false;
function airSheet(image){
 if(!image||(image.naturalWidth||image.width)!==1536||(image.naturalHeight||image.height)!==1024)return false;
 air=image;return true;
}
function warmAir(){
 if(air||loading||!window.Image)return;
 loading=true;
 const image=new window.Image();
 image.decoding='async';image.onload=()=>airSheet(image);
 image.src='assets/host28/gift-air.png';
}
function vapour(c,cell,x,y,width,height,angle,a){
 if(a<=.004||!air)return;
 c.save();c.globalAlpha*=clamp(a);c.translate(x,y);c.rotate(angle);
 c.drawImage(air,cell[0],cell[1],cell[2],cell[3],-width*cell[4],-height*cell[5],width,height);
 c.restore();
}
// A thick front with a warm edge and blue undercut. Taper to a point at
// both ends so each wave breaks up into moving ribbons, never a fixed hoop.
function edge(c,start,length,radius,aspect,weight,colour,a){
 if(a<=.003||length<=.001)return;
 c.save();c.globalAlpha*=clamp(a);
 c.beginPath();
 for(let i=0;i<=24;i++){
  const p=i/24,theta=start+length*p;
  c.lineTo(radius*cos(theta),aspect*radius*sin(theta));
 }
 for(let i=24;i>=0;i--){
  const p=i/24,theta=start+length*p,r=radius-weight*sin(Math.PI*p);
  c.lineTo(r*cos(theta),aspect*r*sin(theta));
 }
 c.closePath();c.fillStyle=colour;c.fill();c.restore();
}
function front(c,t,span){
 if(t<0||t>.52)return;
 const e=1-Math.exp(-6.75*t),a=fade(t/.043)*(1-fade((t-.14)/.38));
 const r=.48+span*1.54*e,aspect=.43-.115*e;
 c.save();c.rotate(-.076+.072*e);
 for(let i=0;i<4;i++){
  const k=i*tau/4+.16+.2*e,arc=i%2?1.35:1.57;
  edge(c,k,arc,r,aspect,.39,'#957ccf',.54*a);
  edge(c,k-.072,arc+.15,r+.044,aspect,.18,'#98e9ff',.78*a);
  edge(c,k-.098,arc+.13,r+.064,aspect,.078,'#fffffa',a);
  edge(c,k+.09,arc*.84,r+.138,aspect,.026,'#ffd3a0',a*.92);
  edge(c,k+.17,arc*.75,r*.8,aspect+.025,.078,'#e4f8ff',.57*a);
 }
 c.restore();
}
const envelope=(t,a,b,d,e)=>fade((t-a)/(b-a))*(1-fade((t-d)/(e-d)));
function drawIn(c,t){
 const p=fade((t+.32)/.32),a=p*(1-fade(t/.066));
 if(a<.003)return;
 const r=.42+1.78*(1-p);
 for(let i=0;i<3;i++){
  const theta=tau*i/3+.93*p;
  edge(c,theta,1.47,r,.49,.035+.066*p,'#ffdfb2',a*.76);
  edge(c,theta+.21,.92,r-.03,.49,.045,'#fffeef',a);
 }
 c.save();c.scale(1,.3);c.globalAlpha*=a*.81;
 flare(c,0,0,.46+.33*p,['#fffffa','#ffe9bbdf','#ffa89d5f','#ff97ba00']);c.restore();
}
// Forward-facing light is short lived and local to the release point.
// The trailing pressure waves stay readable after the white centre clears.
function core(c,t,span){
 if(t<0||t>.32)return;
 const p=1-Math.exp(-20*t),a=envelope(t,-.014,.039,.083,.32);
 c.save();c.globalAlpha*=a;c.scale(1,.29);
 flare(c,0,0,1.26+span*.72*p,['#fffffd','#fff9efef','#ffe1b997','#ee8a994d','#fa879700']);
 c.scale(1,.22);
 flare(c,0,0,.73+span*p,['#ffffff','#fffde5f5','#f3fcff97','#98dcff00']);
 c.restore();
}
function side(c,t,span,dir){
 const v=t-(dir<0?.018:0);
 if(v<0||v>1.21)return;
 const e=1-Math.exp(-9*v),r=1-Math.exp(-4.4*v);
 const travel=(.38+span*e)*(dir<0?.98:1.035);
 const rise=dir<0?.16:.071;
 c.save();c.scale(dir,1);
 // A broad folded wave and a smaller escaping stream, with a dark seam
 // between them. The leading cloud rolls off its own tip as the jet thins.
 const body=envelope(v,0,.058,.215,.572);
 const w=1.22+span*.108;
 vapour(c,jet,.03+v*v*2,.057,travel,w*(.18+.96*e),-rise-.079*v,body);
 vapour(c,jet,.18+v*2.1,.13,travel*.81,w*.59*e,.275-.14*v,.8*envelope(v,.039,.132,.218,.488));
 for(let i=0;i<3;i++){
   const h=v-i*.052;
   if(h<=0)continue;
   const p=1-Math.exp(-(4.1+.71*i)*h),f=i===0?1:i===1?.69:.53;
   const z=(.16+2.09*p)*f;
   const x=(span*(.91-i*.141)+.22)*p+.43*i+.27*h;
   const y=i===0?-.12-rise*x-.71*h*h:i===1?.29+.38*r-.32*h*h:-.42-.65*r-.6*h*h;
   vapour(c,roll,x,y,z*1.16,z,i*.87-.21+(i%2?-.82:1.15)*h,
      (i===0?.96:.82)*envelope(h,.017,.16,.31+i*.035,1.02-i*.064));
 }
 // Wisps peel up from the outer shoulders after the core has dissipated.
 vapour(c,curl,.61+r*(.48*span)+.5*v,.26-.89*v,1.1+.61*r,.54+v*1.31,
    -.27+.37*v,.74*envelope(v,.25,.505,.72,1.21));
 c.restore();
}
function streaks(c,t,span){
 if(t<0||t>.455)return;
 for(let i=0;i<20;i++){
  const age=t-hash(i+40)*.069;
  if(age<=0)continue;
  const p=1-Math.exp(-6.12*age),a=envelope(age,0,.057,.143,.383)*(.46+.51*hash(i+4));
  if(a<.01)continue;
  const r=.34+span*p*(.7+hash(i+75)*.82),w=(.29+.93*hash(i+33))*a;
  c.save();c.scale(i%2?-1:1,1);c.rotate((hash(5+i)-.48)*.93);
  c.globalAlpha*=a;
  c.beginPath();c.moveTo(r-w,0);c.quadraticCurveTo(r-.17,-.064,r,0);
  c.quadraticCurveTo(r-.26,.011,r-w,0);c.fillStyle=i%3?'#fff9df':'#b9edff';c.fill();
  c.restore();
 }
}
function lastBreath(c,t){
 const a=t-1.098;
 if(a<0||a>.702)return;
 const k=1-Math.exp(-10.7*a),p=fade(a/.25),x=.43+1.18*k+.43*a;
 const y=-.06-.57*k-.89*a*a;
 // One tiny off-centre cough, reaching the outer lapel a beat late.
 c.save();c.translate(.3,0);c.scale(.25,.25);
 if(a<.232)core(c,a*1.4,2.8);
 c.restore();
 vapour(c,jet,.28,.07,(x-.16)*1.18,.42*k,-.42,.98*envelope(a,0,.051,.09,.211));
 vapour(c,roll,x,y,.23+.77*k,.19+.73*k,-.28+.94*a,envelope(a,0,.064,.245,.559));
 vapour(c,roll,x+.29,y+.29-.24*p,.36*k,.31*k,.74-a,.89*envelope(a,.075,.142,.217,.421));
 vapour(c,curl,x-.38,y+.175,.47*k,.47+.55*a,-.71+.83*a,.83*envelope(a,.098,.251,.391,.698));
}
function burst(c,fx,x,y,size,eyes,calm=false){
 if(!Number.isFinite(fx+x+y+size)||fx<-.32||fx>=1.8||size<=0)return;
 const span=clamp(c.canvas.width*.55/size,2.72,5.86);
 c.save();
 try{
  c.translate(x,y);c.scale(size,size);
  // Anchor to both moving projections. In a deep bend an eye may cross
  // even a low jet. Remove only that patch, leaving all camera pixels alone.
  if(Number.isFinite(eyes?.[0]+eyes?.[1])){
   const ex=(eyes[0]-x)/size,ey=(eyes[1]-y)/size;
   c.beginPath();c.rect(-x/size,-y/size,c.canvas.width/size,c.canvas.height/size);
   c.moveTo(ex+1.44,ey);c.ellipse(ex,ey,1.44,1.09,0,0,tau);c.clip('evenodd');
  }
  if(calm){
   const a=envelope(fx,-.16,.15,.36,.96);
   vapour(c,roll,.73,-.16-.39*fx,.88,.75,.12,.69*a);
   vapour(c,curl,-.83,-.08-.33*fx,.85,.68,-.18,.87*a);
   return;
  }
  drawIn(c,fx);
  if(fx<0)return;
  front(c,fx,span);
  side(c,fx,span,-1);side(c,fx,span,1);
  streaks(c,fx,span);core(c,fx,span);
  lastBreath(c,fx);
 }finally{c.restore();}
}
window.RVHostLayers={paint,burst,scope,traceHeight,airSheet,warmAir};
})();
