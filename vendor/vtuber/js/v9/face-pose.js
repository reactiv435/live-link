// Where the host's head really is, between tracker packets.
// The tracker answers about 15 times a second, the picture moves 60. This keeps
// the last few measured faces with the time they were captured, reads the face
// for the picture that is on screen now, and fits a rigid head to it so that a
// piece can sit on the forehead or behind an ear and turn with the head.
// Numbers only. No camera, network, storage or sound.
(function(root){
'use strict';
const {abs,min,max,hypot,sqrt,exp}=Math,ok=Number.isFinite;
// An average head. 1 = between the outer eye corners. x to the picture's right,
// y up, z toward the camera, zero in the middle of the eyes. Bone, not muscle:
// no jaw, lips or brows.
const HEAD={10:[.0,.628,.145],338:[.21,.622,.125],109:[-.21,.622,.125],297:[.387,.585,.054],67:[-.387,.585,.054],332:[.547,.51,-.066],103:[-.547,.51,-.066],
284:[.653,.402,-.2],54:[-.653,.402,-.2],251:[.718,.264,-.325],21:[-.718,.264,-.325],151:[0,.448,.2],9:[0,.251,.244],8:[0,.152,.238],168:[0,.061,.242],6:[0,-.028,.297],
197:[0,-.101,.358],195:[0,-.166,.426],5:[0,-.238,.495],4:[0,-.328,.531],1:[0,-.402,.514],127:[-.754,-.063,-.55],356:[.754,-.063,-.55],162:[-.746,.116,-.454],389:[.746,.116,-.454],
234:[-.746,-.231,-.583],454:[.746,-.231,-.583],33:[-.5,0,0],133:[-.2,-.018,.063],362:[.2,-.018,.063],263:[.5,0,0]};
const RIG=Object.keys(HEAD).map(Number),MID=RIG.reduce((s,i)=>HEAD[i].map((v,k)=>s[k]+v/RIG.length),[0,0,0]),SPREAD=RIG.reduce((s,i)=>s+HEAD[i].reduce((q,v,k)=>q+(v-MID[k])**2,0),0);
const KEEP=9,AHEAD=90,GAP=620,HOLD=830,GLIDE=110;
let ring=[],out=null,lead=null,lag=60,lagAt=-1e9,glide=null,last=null,miss=0,missAt=-1e9,speed=0;
const clock=()=>root.performance?.now?.()??Date.now(),origin=()=>root.performance?.timeOrigin||0;
function reset(){ring=[];lead=glide=last=null;miss=speed=0;}
// The usual age of the picture, for a source that cannot say when a frame was
// taken. The phone's comes a little after its numbers, a webcam's sooner.
function delay(t,source){
  if(t-lagAt>1000||t<lagAt){
    lagAt=t;let m=NaN;
    if(source==='phone')try{const d=root.__phoneCam?.state?.()?.draw;if(d?.n>5)m=d.med;}catch(_){/* keep the usual delay */}
    lag=ok(m)?max(15,min(220,m)):60;
  }
  return lag;
}
// When was the frame that is on screen now taken? Every frame this page draws
// itself carries its own capture time, on the same clock as the numbers.
function pictured(t,source){
  let at=NaN;
  try{const own=root.RVCameraSource?.on?.()?root.RVCameraSource:source==='phone'?root.__phoneCam:null,p=own?.picture?.();if(p?.at>1e12)at=p.at-origin();}catch(_){/* the usual age */}
  return at>t-1700&&at<t+60?min(at,t):t-delay(t,source);
}
// A head is stiff: one turn, shift and stretch for all of it. Fitting that to
// the measured change of the whole face leaves the shimmer of single points out.
const SKIN=[];for(let i=0;i<468;i+=5)SKIN.push(i);
function stiff(lm,V){
  const n=SKIN.length,c=[0,0,0],m=[0,0,0],S=[0,0,0,0,0,0,0,0,0];let a=0,b=0,g=0,e=0,f=0,h=0;
  for(const i of SKIN)for(let k=0;k<3;k++)c[k]+=lm[i*3+k]/n;
  for(const i of SKIN){
    const x=lm[i*3]-c[0],y=lm[i*3+1]-c[1],z=lm[i*3+2]-c[2];a+=x*x;b+=x*y;g+=x*z;e+=y*y;f+=y*z;h+=z*z;
    for(let k=0;k<3;k++){const v=V[i*3+k];m[k]+=v/n;S[k*3]+=v*x;S[k*3+1]+=v*y;S[k*3+2]+=v*z;}
  }
  const r=(a+e+h)*.004;a+=r;e+=r;h+=r;
  const A=e*h-f*f,B=g*f-b*h,C=b*f-g*e,D=a*A+b*B+g*C,E=a*h-g*g,F=b*g-a*f,H=a*e-b*b;if(!(abs(D)>1e-18))return null;
  const M=[0,1,2].map(k=>{const x=S[k*3],y=S[k*3+1],z=S[k*3+2];return [(A*x+B*y+C*z)/D,(B*x+E*y+F*z)/D,(C*x+F*y+H*z)/D];});
  return (i,k)=>m[k]+M[k][0]*(lm[i]-c[0])+M[k][1]*(lm[i+1]-c[1])+M[k][2]*(lm[i+2]-c[2]);
}
// How the head was moving when the newest numbers were taken: its speed, and
// whether it is speeding up or slowing down, from the last three measurements.
function aim(){
  lead=null;const n=ring.length;if(n<2)return;
  const back=(i,ms)=>{let j=i-1;while(j>0&&ring[i].at-ring[j].at<ms)j--;return j;};
  const b=ring[n-1],i=back(n-1,42),p=ring[i],j=i>0?back(i,42):-1,q=j<0?null:ring[j],h1=b.at-p.at,L=b.lm.length;
  if(!(h1>0)||p.lm.length!==L||h1>330)return;
  const V=new Float32Array(L);for(let k=0;k<L;k++)V[k]=(b.lm[k]-p.lm[k])/max(24,h1);
  let A=null;const h2=q?p.at-q.at:0;
  if(q&&q.lm.length===L&&h1<175&&h2>0&&h2<175){A=new Float32Array(L);for(let k=0;k<L;k++)A[k]=2*(V[k]-(p.lm[k]-q.lm[k])/h2)/(h1+h2);}
  const fv=stiff(b.lm,V),fa=A&&stiff(b.lm,A),trust=fa?(max(h1,h2)>100?.35:.7):0;if(!fv)return;
  for(let k=0;k<L;k++){const at=k-k%3,x=k%3,a=trust?trust*fa(at,x):0;V[k]=V[k]*.2+fv(at,x)*.8+a*h1/2;if(A)A[k]=a;}
  lead={v:V,a:trust?A:null};
}
// Where one number of the last packet has gone by time t. Carry on the way the
// head was going, and ease to a stop, so a late packet makes a piece coast
// instead of jump.
function ahead(b,i,t){const d=AHEAD*(1-exp(-max(0,t-b.at)/AHEAD));return lead?b.lm[i]+lead.v[i]*d*(lead.a?1:.86)+(lead.a?lead.a[i]*d*d/2:0):b.lm[i];}
function push(f,t=clock()){
  const lm=f?.lm;if(!lm||lm.length<1404||!(f.w>0&&f.h>0)||!ok(t))return false;
  for(const i of RIG)if(!ok(lm[i*3]+lm[i*3+1]+lm[i*3+2]))return false;
  const aspect=f.w/f.h,u=hypot((lm[99]-lm[789])*aspect,lm[100]-lm[790]);if(!(u>.012))return false;
  // Capture time on this page's clock. Packets without a real stamp count as now.
  let at=t,timed=false;
  if(f.at>1e12){const age=origin()+clock()-f.at;if(age>-60&&age<420){at=t-age;timed=true;}}
  const old=ring[ring.length-1];
  if(old&&(at<=old.at||at-old.at>GAP||abs(aspect-old.aspect)>.035||hypot((lm[3]-old.lm[3])*aspect,lm[4]-old.lm[4])>u*1.6))reset();
  // After a hole in the numbers the head is somewhere else. Glide there.
  else if(old&&at-old.at>165&&last&&t-last.t<90)glide={t,from:Float32Array.from(last.lm),u,D:null};
  const prev=ring[ring.length-1],q=Float32Array.from(lm);
  // Still skin gets a little averaging against tracker shimmer. Motion does not,
  // and neither does a glance or a lid in a head that keeps still.
  if(prev){
    const dx=(q[3]-prev.raw[0])*aspect,dy=q[4]-prev.raw[1],calm=max(0,1-hypot(dx,dy)/(u*.022))*.45,o=prev.lm;
    for(let i=0;i<q.length;i+=3){const far=hypot((q[i]-o[i])*aspect,q[i+1]-o[i+1])/(u*.02),k=far<1?calm*(1-far):0;for(let j=i;j<i+3;j++)q[j]=ok(q[j])?q[j]+(o[j]-q[j])*k:o[j];}
  }
  // How far off the last guess was, at the eyes, in eye distances. A small and
  // exact piece asks for this before it trusts a guess.
  const eyes=q.length>=1434?[468,473]:[133,362];
  if(prev){
    const e=eyes.reduce((s,i)=>s+hypot((ahead(prev,i*3,at)-lm[i*3])*aspect,ahead(prev,i*3+1,at)-lm[i*3+1])/2,0)/u;
    // A guess that is right again earns the trust back sooner.
    miss=max(miss*exp(-(at-prev.at)/(e<.012?80:180)),ok(e)?min(1,e):1);missAt=t;
  }
  ring.push({at,lm:q,raw:[lm[3],lm[4]],aspect,timed,source:f.source});if(ring.length>KEEP)ring.shift();
  aim();speed=lead?eyes.reduce((s,i)=>s+hypot(lead.v[i*3]*aspect,lead.v[i*3+1])*500,0)/u:0;
  return true;
}
// The face for the picture on screen at page time t (ms), or null.
// Numbers that stop coming leave the last pose standing for a moment. Who asks
// decides how long that is worth showing: see fresh, in ms.
function sample(t=clock()){
  const n=ring.length;if(!n)return null;
  const b=ring[n-1];if(!(t-b.at<HOLD)||t<b.at-60)return null;
  const want=b.timed?pictured(t,b.source):t,L=b.lm.length;
  if(!out||out.length!==L)out=new Float32Array(L);
  if(want>=b.at&&lead)for(let i=0;i<L;i++)out[i]=ahead(b,i,want);else if(want<b.at&&n>1){
    let p=b,q=b;for(let i=n-1;i>0;i--){p=ring[i-1];q=ring[i];if(want>=p.at)break;}
    const k=max(0,(want-p.at)/max(1,q.at-p.at)),x=p.lm,y=q.lm;
    if(x.length!==L||y.length!==L)out.set(b.lm);else for(let i=0;i<L;i++)out[i]=x[i]+(y[i]-x[i])*k;
  }else out.set(b.lm);
  let lm=out;
  if(glide){
    const k=(t-glide.t)/GLIDE;
    if(!glide.D){glide.D=new Float32Array(L);if(glide.from.length===L)for(let i=0;i<L;i++)glide.D[i]=glide.from[i]-out[i];if(hypot(glide.D[3]*b.aspect,glide.D[4])>glide.u*1.2)glide=null;}
    if(!glide||!(k<1)){glide=null;}
    else{const w=1-max(0,k)**2*(3-2*max(0,k));lm=glide.lm||=new Float32Array(L);for(let i=0;i<L;i++)lm[i]=out[i]+glide.D[i]*w;}
  }
  last={t,lm};
  return {lm,now:out,aspect:b.aspect,fresh:t-b.at,past:max(0,want-b.at)/1000,source:b.source,want,miss:miss*exp(-max(0,t-missAt-70)/180),speed};
}
// The face as it really was at page time t, the readings around that moment, and
// how fast the head moved then (eye distances a second).
// null: not known yet, or the eyes were moving in their sockets just then.
// loose: the readings on both sides are enough, moving or not.
function seen(t,loose){
  for(let i=ring.length-(loose?1:2);i>0;i--){
    const p=ring[i-1],q=ring[i];if(t>q.at+1)return null;if(t<p.at)continue;
    const near=(loose?[p,q]:[ring[i-2],p,q,ring[i+1]]).filter(r=>r&&r.lm.length===p.lm.length&&abs(r.at-t)<190);if(q.at-p.at>115||near.length<(loose?2:3)||!near.includes(q))return null;
    if(!loose&&p.lm.length>=1434){
      const rel=l=>{const w=l[789]-l[99];return [((l[1404]+l[1419])/2-(l[99]+l[789])/2)/w,((l[1405]+l[1420])/2-(l[100]+l[790])/2)/w];},v=near.map(r=>rel(r.lm));
      for(let n=1;n<v.length;n++)if(hypot(v[n][0]-v[n-1][0],v[n][1]-v[n-1][1])>.028)return null;
    }
    const k=min(1,max(0,(t-p.at)/max(1,q.at-p.at))),o=new Float32Array(p.lm.length);for(let n=0;n<o.length;n++)o[n]=p.lm[n]+(q.lm[n]-p.lm[n])*k;
    let speed=0;for(let n=1;n<near.length;n++){const x=near[n-1],y=near[n],A=p.aspect||1;let far=0;for(const e of [99,789])far=max(far,hypot((y.lm[e]-x.lm[e])*A,y.lm[e+1]-x.lm[e+1]));speed=max(speed,far/max(.01,hypot((y.lm[789]-y.lm[99])*A,y.lm[790]-y.lm[100]))/max(1,y.at-x.at)*1000);}
    return {lm:o,near:near.map(r=>r.lm),speed};
  }
  return null;
}
// Largest eigenvector of a small symmetric matrix, by plain Jacobi turns.
function turn(m){
  const v=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  for(let s=0;s<12;s++){let off=0;
    for(let p=0;p<3;p++)for(let q=p+1;q<4;q++){
      const g=m[p*4+q];off+=abs(g);if(abs(g)<1e-12)continue;
      const h=(m[q*5]-m[p*5])/(2*g),t=(h<0?-1:1)/(abs(h)+sqrt(h*h+1)),c=1/sqrt(t*t+1),n=t*c;
      for(let k=0;k<4;k++){const a=m[k*4+p],b=m[k*4+q];m[k*4+p]=c*a-n*b;m[k*4+q]=n*a+c*b;}
      for(let k=0;k<4;k++){const a=m[p*4+k],b=m[q*4+k];m[p*4+k]=c*a-n*b;m[q*4+k]=n*a+c*b;}
      for(let k=0;k<4;k++){const a=v[k*4+p],b=v[k*4+q];v[k*4+p]=c*a-n*b;v[k*4+q]=n*a+c*b;}
    }
    if(off<1e-10)break;
  }
  let b=0;for(let i=1;i<4;i++)if(m[i*5]>m[b*5])b=i;
  return [v[b],v[4+b],v[8+b],v[12+b]];
}
// The head on the page. to(u,v) gives page pixels. at([x,y,z]) puts a point of
// the average head on the page; dir gives the turned direction (z toward you).
function fit(lm,to){
  if(!lm||lm.length<1404||typeof to!=='function')return null;
  const o=to(0,0),e=to(1,0),wide=e[0]-o[0],flip=wide<0?-1:1,z=abs(wide);
  if(!(z>0))return null;
  const P=[],c=[0,0,0];
  for(const i of RIG){const p=to(lm[i*3],lm[i*3+1]),q=[p[0]*flip,-p[1],-lm[i*3+2]*z];if(!ok(q[0]+q[1]+q[2]))return null;P.push(q);for(let k=0;k<3;k++)c[k]+=q[k]/RIG.length;}
  const S=[0,0,0,0,0,0,0,0,0];
  RIG.forEach((i,n)=>{const a=HEAD[i];for(let r=0;r<3;r++)for(let k=0;k<3;k++)S[r*3+k]+=(a[r]-MID[r])*(P[n][k]-c[k]);});
  const [xx,xy,xz,yx,yy,yz,zx,zy,zz]=S;
  const [w,x,y,q]=turn([xx+yy+zz,yz-zy,zx-xz,xy-yx, yz-zy,xx-yy-zz,xy+yx,zx+xz, zx-xz,xy+yx,yy-xx-zz,yz+zy, xy-yx,zx+xz,yz+zy,zz-xx-yy]);
  const R=[1-2*(y*y+q*q),2*(x*y-w*q),2*(x*q+w*y),2*(x*y+w*q),1-2*(x*x+q*q),2*(y*q-w*x),2*(x*q-w*y),2*(y*q+w*x),1-2*(x*x+y*y)];
  const dir=v=>[R[0]*v[0]+R[1]*v[1]+R[2]*v[2],R[3]*v[0]+R[4]*v[1]+R[5]*v[2],R[6]*v[0]+R[7]*v[1]+R[8]*v[2]];
  let s=0;RIG.forEach((i,n)=>{const a=HEAD[i],d=dir([a[0]-MID[0],a[1]-MID[1],a[2]-MID[2]]);s+=d[0]*(P[n][0]-c[0])+d[1]*(P[n][1]-c[1])+d[2]*(P[n][2]-c[2]);});
  s/=SPREAD;
  // A tracker that gives no depth flattens the fit. Trust the flat distances then.
  let m=0,k=0;RIG.forEach((i,n)=>{const a=HEAD[i],d=dir([a[0]-MID[0],a[1]-MID[1],a[2]-MID[2]]);m+=d[0]*(P[n][0]-c[0])+d[1]*(P[n][1]-c[1]);k+=d[0]*d[0]+d[1]*d[1];});
  if(k>1e-6)s=max(s,m/k);
  if(!(s>4&&ok(s)))return null;
  const t=[0,1,2].map(i=>c[i]-s*dir(MID)[i]);
  const pose={s,R,t,flip,dir,yaw:Math.atan2(R[2],R[8]),roll:Math.atan2(R[3],R[0]),pitch:Math.asin(max(-1,min(1,-R[5]))),
    at(v){const d=dir(v);return [(t[0]+s*d[0])*flip,-(t[1]+s*d[1]),t[2]+s*d[2]];}};
  // The fit is an average over the whole head. Pull a part of it onto the skin
  // that was really measured there, so a piece on the forehead never slides.
  pose.pin=(i,v=HEAD[i])=>{const a=pose.at(v),b=to(lm[i*3],lm[i*3+1]),dx=b[0]-a[0],dy=b[1]-a[1];if(!(hypot(dx,dy)<s*.16))return pose;return {...pose,at(q){const p=pose.at(q);return [p[0]+dx,p[1]+dy,p[2]];}};};
  return pose;
}
root.RVFacePose=Object.freeze({push,sample,seen,fit,reset,HEAD});
if(typeof module==='object'&&module.exports)module.exports=root.RVFacePose;
})(typeof window==='object'?window:globalThis);
