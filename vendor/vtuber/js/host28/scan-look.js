// THE FACE SCAN'S LOOK (playtest22 item 63). A sculpted face made of fine gold wire over ruby enamel, built from the tracker's
// own face mesh (468 points). It lights from the top down exactly as far as the measurement has got: `y` is the measured
// 0..1 from js/host28/calib-scan.js, never a timer. Drawing only; nothing here measures, stores or sends anything.
(function(root){
  'use strict';
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  /** points x,y (-1..1 across and down the face), z (0..1 towards the lens) and the triangles */
  function mesh(UV,TRIS){
    const P=[];
    for(let i=0;i<UV.length/2;i++){
      const u=UV[2*i]-.5,v=.5-(UV[2*i+1]);              // the UV map has its origin at the chin side
      const y=(-v*2-.06)/.85,x=u*2;
      // a head is an egg: depth falls off to the sides, the forehead and the chin; the nose and brow stand out
      const egg=Math.sqrt(Math.max(0,1-(x*x)*.92-(y*y)*.42));
      const nose=.34*Math.exp(-((x/.13)**2)-((y-.05)/.13)**2)+.17*Math.exp(-((x/.085)**2)-((y+.16)/.17)**2);
      const socket=-.13*Math.exp(-(((Math.abs(x)-.42)/.19)**2)-((y+.35)/.11)**2)+.06*Math.exp(-(((Math.abs(x)-.42)/.26)**2)-((y+.56)/.07)**2);
      const lips=.09*Math.exp(-((x/.27)**2)-((y-.38)/.085)**2)+.08*Math.exp(-((x/.2)**2)-((y-.82)/.12)**2);
      P.push([x*(1-.10*y*y),y,egg+nose+socket+lips]);
    }
    const T=[];for(let i=0;i+2<TRIS.length;i+=3)T.push([TRIS[i],TRIS[i+1],TRIS[i+2]]);
    return {P,T};
  }
  const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
  const DEEP=[40,4,16],RUBY=[214,24,54],GOLD=[255,205,122],IVORY=[255,244,222],STEEL=[150,138,148];
  // one light for the whole sculpture: an ivory key from the upper left, a warm gold rim from the lower right
  const KEY=[-.45,-.55,.70],RIM=[.93,.16,.33],dot=(n,l)=>clamp(n[0]*l[0]+n[1]*l[1]+n[2]*l[2]);
  // [not measured yet: shade, light][measured: shade, light] for ruby enamel and for gold
  const STUFF=[[[15,11,17],[74,64,77],DEEP,RUBY],[[30,22,20],[122,97,70],[104,50,12],[255,206,116]]];
  /** one flat face of a form. q = 3 or 4 points on the canvas with depth; `mid` is a point inside the form, so its back can be left out */
  function facet(F,q,stuff,mid){
    const A=q[0],C=q[2],B=q[1],D=q[3]||q[0],ux=C[0]-A[0],uy=C[1]-A[1],uz=C[2]-A[2],wx=D===A?B[0]-A[0]:D[0]-B[0],wy=D===A?B[1]-A[1]:D[1]-B[1],wz=D===A?B[2]-A[2]:D[2]-B[2];
    let n=[uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx];const l=Math.hypot(...n);if(!(l>1e-6))return;
    let x=0,y=0,z=0,t=1e9,b=-1e9;for(const p of q){x+=p[0]/q.length;y+=p[1]/q.length;z+=p[2]/q.length;t=Math.min(t,p[1]);b=Math.max(b,p[1]);}
    const out=mid?n[0]*(x-mid[0])+n[1]*(y-mid[1])+n[2]*(z-mid[2]):n[2],k=(out<0?-1:1)/l;n=[n[0]*k,n[1]*k,n[2]*k];
    if(mid&&n[2]<=.01)return;
    F.push({q,n,stuff:stuff||0,z,t,b});
  }
  /** a turned form: rings {x,y,z, w (half width), d (half depth), ux,uy (which way is across), s (0 enamel, 1 gold)} joined into flat faces */
  function turned(F,R,sides,yaw=0,cx=0){
    const cs=Math.cos(yaw),sn=Math.sin(yaw),row=r=>Array.from({length:sides},(_,i)=>{
      const a=2*Math.PI*(i+.5)/sides,w=Math.cos(a)*r.w,d=(r.z||0)+Math.sin(a)*r.d,x=r.x+(r.ux??1)*w-cx;return [cx+x*cs+d*sn,r.y+(r.uy||0)*w,d*cs-x*sn];});
    const hub=r=>{const x=r.x-cx,z=r.z||0;return [cx+x*cs+z*sn,r.y,z*cs-x*sn];};
    let A=row(R[0]);
    for(let j=1;j<R.length;j++){const B=row(R[j]),p=hub(R[j-1]),q=hub(R[j]),mid=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2];
      for(let i=0;i<sides;i++){const k=(i+1)%sides;facet(F,[A[i],A[k],B[k],B[i]],R[j].s,mid);}A=B;}
  }
  // The mesh is the unrolled face map. Seen from the front the sides turn away, so an eye corner sits at .58 of the half width, not .43.
  const front=([x,y,z])=>[Math.sin(1.4*x)/.981,y,z];
  /** draw the faces back to front. Above `line` they are lit; the cut is clean, with the light still warm just behind it. */
  function paint(c,F,o){
    F.sort((a,b)=>a.z-b.z);if(o.hot&&o.lit)api.cut=o.line;const line=o.line,over=o.over,dim=o.dim?.62:1,w=o.wire||.8;
    const trace=f=>{c.beginPath();f.q.forEach((p,i)=>c[i?'lineTo':'moveTo'](p[0],p[1]));c.closePath();};
    c.save();c.lineJoin='round';c.shadowBlur=0;
    for(const f of F)if(f.b>line){
      const [d,l]=STUFF[f.stuff],k=dot(f.n,KEY),r=dot(f.n,RIM)**7;trace(f);
      if(!over){c.fillStyle=`rgba(${mix(mix(d,l,(.06+.94*k)*dim),[196,140,84],r*.34*dim)},.97)`;c.fill();}
      c.strokeStyle=`rgba(${STEEL},${over?.2:f.b-f.t<7?.09:.17})`;c.lineWidth=w*.85;c.stroke();
    }
    if(o.lit){
      const x=o.box;c.beginPath();c.rect(x[0],x[1],x[2]-x[0],line-x[1]);c.clip();
      const h=Math.max(6,(x[3]-x[1])*.10),hot=o.hot?c.createLinearGradient(0,line-h,0,line):null;
      if(hot){hot.addColorStop(0,'rgba(255,176,84,0)');hot.addColorStop(.6,`rgba(255,196,112,${over?.16:.26})`);hot.addColorStop(1,`rgba(255,238,206,${over?.4:.66})`);}
      for(const f of F)if(f.t<line){
        const [,,d,l]=STUFF[f.stuff],k=dot(f.n,KEY),spec=k**20,r=dot(f.n,RIM)**7;trace(f);
        c.fillStyle=`rgba(${mix(mix(mix(d,l,.10+.90*k),[255,178,92],r*.72),IVORY,spec*.74)},${over?(.18+.22*spec).toFixed(3):.98})`;c.fill();
        if(hot&&f.b>line-h){c.fillStyle=hot;c.fill();}
        c.strokeStyle=`rgba(${mix(GOLD,IVORY,spec)},${(over?.44:(.26+.3*k)*(f.b-f.t<7?.5:1)).toFixed(3)})`;c.lineWidth=w;c.stroke();
      }
    }
    c.restore();
  }
  const around=F=>{const b=[1e9,1e9,-1e9,-1e9];for(const f of F)for(const p of f.q){b[0]=Math.min(b[0],p[0]-4);b[1]=Math.min(b[1],p[1]-4);b[2]=Math.max(b[2],p[0]+4);b[3]=Math.max(b[3],p[1]+4);}return b;};
  let M=null;
  // the rims of the two eyes in the 468-point face
  const EYES=[[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]];
  /** v: {x,y,a,b (the measured face box, or where a face should go), p 0..1 measured, turn (radians), over (true = the host's own picture is behind), front (true = real front view, to lie on a real face)} */
  function face(c,v,m=M){
    if(!m)return false;
    const cs=Math.cos(v.turn||0),sn=Math.sin(v.turn||0),p=clamp(v.p),F=[];
    const Q=(v.front?m.P.map(front):m.P).map(([x,y,z])=>[v.x+v.a*(x*cs+(z-.45)*sn*.9),v.y+v.b*y,v.a*(z*cs-x*sn)]);
    for(const t of m.T)facet(F,[Q[t[0]],Q[t[1]],Q[t[2]]],0);
    const box=around(F),line=p<=0?box[1]:p>=1?box[3]:v.y+v.b*(-1.06+2.12*p);
    paint(c,F,{line,lit:p>0,hot:p<1,over:v.over,box});
    if(!v.over&&m===M)for(const E of EYES){           // polished glass in the sockets, so the face is not hollow
      let x=0,y=0,l=1e9,r=-1e9;for(const i of E){x+=Q[i][0]/16;y+=Q[i][1]/16;l=Math.min(l,Q[i][0]);r=Math.max(r,Q[i][0]);}
      const R=(r-l)/2,on=y<line&&p>0,g=c.createRadialGradient(x-R*.15,y-R*.1,0,x,y,R*1.1);
      for(const [t,a,b] of [[0,'#120507','#0d0a0e'],[.20,'#1c070b','#120e13'],[.25,'#6d3212','#2b2329'],[.46,'#bd7a30','#3b3138'],[.54,'#351207','#17121a'],[.59,'#f6e6cf','#574c55'],[1,'#a98a72','#2a2229']])g.addColorStop(t,on?a:b);
      c.beginPath();E.forEach((i,k)=>c[k?'lineTo':'moveTo'](Q[i][0],Q[i][1]));c.closePath();c.fillStyle=g;c.fill();c.lineWidth=1.2;c.strokeStyle=on?'rgba(255,214,140,.85)':'rgba(170,156,160,.4)';c.stroke();
      c.beginPath();c.arc(x-R*.22,y-R*.13,Math.max(1,R*.11),0,7);c.fillStyle=on?'rgba(255,250,238,.95)':'rgba(255,250,238,.35)';c.fill();
    }
    return true;
  }
  /** the room behind it: near-black with ruby depth, a floor of light and engraved corner brackets */
  function room(c,W,H){
    let g=c.createRadialGradient(W/2,H*.44,10,W/2,H*.44,Math.max(W,H)*.72);
    g.addColorStop(0,'#4d0b1d');g.addColorStop(.42,'#210812');g.addColorStop(1,'#08060a');c.fillStyle=g;c.fillRect(0,0,W,H);
  }
  let soft=null;
  /** round a camera picture that is not this window's shape (most webcams are wide): the same picture, dark and far out of focus, never a black bar */
  function fill(c,pic,W,H,mirror,box){
    const d=root.document;if(!d||!(pic&&pic.width>0&&pic.height>0))return false;
    soft=soft||[24,72,288].map(()=>d.createElement('canvas'));      // down, then up in steps: a smooth blur without a filter
    let from=pic;for(const [i,w] of [288,72,24].entries()){const k=soft[i];k.width=w;k.height=Math.max(2,Math.round(w*H/W));const q=k.getContext('2d'),s=Math.max(k.width/from.width,k.height/from.height);q.imageSmoothingQuality='high';q.drawImage(from,(k.width-from.width*s)/2,(k.height-from.height*s)/2,from.width*s,from.height*s);from=k;}
    for(const k of [soft[1],soft[0]]){const q=k.getContext('2d');q.drawImage(from,0,0,k.width,k.height);from=k;}
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(mirror){c.translate(W,0);c.scale(-1,1);}c.drawImage(from,0,0,W,H);c.restore();
    const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(18,6,11,.66)');g.addColorStop(.5,'rgba(46,8,22,.36)');g.addColorStop(1,'rgba(18,6,11,.66)');c.fillStyle=g;c.fillRect(0,0,W,H);
    if(box){c.save();c.shadowColor='#000';c.shadowBlur=26;c.fillStyle='#0a0508';c.fillRect(box[0],box[1],box[2],box[3]);c.restore();c.strokeStyle='rgba(240,192,106,.55)';c.lineWidth=1.5;c.strokeRect(box[0]-1,box[1]-1,box[2]+2,box[3]+2);}
    return true;
  }
  /** gold corners that say "put yourself in here" */
  function frame(c,x,y,a,b,ok){
    c.save();c.lineCap='round';c.lineJoin='round';
    for(const [w,s] of [[5,'#2b0b12cc'],[2.4,ok?'#ffd98f':'#c9a27a'],[.8,'#fff6df']]){
      c.lineWidth=w;c.strokeStyle=s;c.beginPath();
      for(const i of [-1,1])for(const j of [-1,1]){const X=x+i*a,Y=y+j*b,k=Math.min(a,b)*.26,r=Math.min(10,k*.4);
        c.moveTo(X-i*k,Y);c.lineTo(X-i*r,Y);c.lineTo(X,Y-j*r);c.lineTo(X,Y-j*k);}
      c.stroke();
    }
    c.restore();
  }
  /** a hand in the same enamel, with gold bands at the joints and a gold cuff. P = 21 points on the canvas (the tracker's order), so it is the host's own pose. */
  const FINGERS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]],GIRTH=[.130,.110,.116,.110,.094];
  const OPEN=[[.02,1],[-.36,.72],[-.62,.44],[-.80,.17],[-.93,-.05],[-.29,.02],[-.36,-.38],[-.40,-.63],[-.43,-.86],[-.03,-.04],[-.03,-.50],[-.03,-.79],[-.03,-1.05],[.22,.03],[.28,-.39],[.31,-.66],[.33,-.90],[.44,.18],[.56,-.12],[.63,-.32],[.69,-.51]];
  const open=(x,y,s,side)=>OPEN.map(([a,b])=>[x+a*s*side,y+(b-.02)*s]);
  function hand(c,P,o={}){
    if(!P||P.length<21)return false;
    const s=Math.hypot(P[9][0]-P[0][0],P[9][1]-P[0][1])||1,F=[],p=clamp(o.p||0);
    const ex=(P[17][0]-P[5][0]),ey=(P[17][1]-P[5][1]),el=Math.hypot(ex,ey)||1,e=[ex/el,ey/el],up=[(P[9][0]-P[0][0])/s,(P[9][1]-P[0][1])/s];   // across the palm from the first finger to the little one, and along it
    const at=(q,a,b)=>[q[0]+e[0]*a*s+up[0]*b*s,q[1]+e[1]*a*s+up[1]*b*s],lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],arc=(a,b,d,t)=>lerp(lerp(a,b,t),lerp(b,d,t),t);
    // the palm: a grid between the wrist and the knuckles, raised at the thumb, the heel and under each finger
    const L=[at(P[0],-.25,.02),at(P[1],-.16,-.02),at(P[5],-.125,.10)],R=[at(P[0],.25,.02),at(lerp(P[0],P[17],.55),.20,0),at(P[17],.108,.08)],K=[L[2],at(P[5],0,.15),at(P[9],0,.16),at(P[13],0,.15),at(P[17],0,.12),R[2]];
    const g=(x,m,w)=>Math.exp(-(((x-m)/w)**2)),N=12,V=9,grid=[];
    for(let j=0;j<=V;j++){const v=j/V,l=arc(...L,v),r=arc(...R,v),row=[];
      for(let i=0;i<=N;i++){const u=i/N,k=u*5,q=Math.min(4,Math.floor(k)),top=lerp(K[q],K[q+1],k-q),flat=lerp(L[2],R[2],u),f=v*v,edge=Math.sqrt(Math.max(0,1-(2*u-1)**2));
        const z=.15*edge+.10*g(u,.17,.2)*g(v,.36,.32)+.07*g(u,.86,.17)*g(v,.36,.36)+.045*g(v,.9,.12)*Math.abs(Math.cos(u*4*Math.PI))*edge-.07*g(u,.54,.2)*g(v,.56,.24);
        const h=lerp(l,r,u);row.push([h[0]+(top[0]-flat[0])*f,h[1]+(top[1]-flat[1])*f,z*s]);}
      grid.push(row);}
    for(let j=0;j<V;j++)for(let i=0;i<N;i++)facet(F,[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]],0);
    // the wrist and its cuff
    const across=[-up[1],up[0]],ring=(q,w,d,z,stuff,u=across)=>({x:q[0],y:q[1],z:z*s,w:w*s,d:d*s,ux:u[0],uy:u[1],s:stuff});
    turned(F,[ring(at(P[0],0,.14),.24,.13,-.02),ring(at(P[0],0,.02),.245,.14,0),ring(at(P[0],0,-.12),.225,.14,0),ring(at(P[0],0,-.16),.27,.17,0,1),ring(at(P[0],0,-.27),.285,.18,0,1),ring(at(P[0],0,-.30),.24,.15,0,1),ring(at(P[0],0,-.50),.27,.16,-.01),ring(at(P[0],0,-.52),.15,.05,-.02)],14);
    // five fingers: a narrow waist between the joints, a gold band at each joint, a round tip
    for(const [n,f] of FINGERS.entries()){
      const w=GIRTH[n],J=f.map(i=>P[i]),dir=(a,b)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/l,(b[1]-a[1])/l];},D=[dir(J[0],J[1]),dir(J[1],J[2]),dir(J[2],J[3])],rings=[];
      const put=(seg,t,k,stuff,z=.10)=>{const a=J[seg],b=J[seg+1],d=D[seg],m=t<.12&&seg?D[seg-1]:t>.88&&seg<2?D[seg+1]:d,u=[d[0]+m[0],d[1]+m[1]],l=Math.hypot(...u)||1;rings.push(ring([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],w*k,w*k*.92,z,stuff,[-u[1]/l,u[0]/l]));};
      put(0,n?-.04:-.34,n?.9:1.42,0,n?.05:.0);put(0,n?.14:.12,n?1.03:1.16,0,n?.085:.05);put(0,.5,.97);put(0,.86,1.03);put(0,.93,1.12,1);put(1,.05,1.12,1);put(1,.13,1.0);put(1,.5,.92);put(1,.82,.97);put(1,.91,1.05,1);put(2,.06,1.05,1);put(2,.16,.93);put(2,.55,.9);put(2,.85,.76);put(2,1.02,.5);put(2,1.1,.18);
      turned(F,rings,12);
    }
    const box=around(F),line=p<=0?box[1]:p>=1?box[3]:o.line??box[1]+(box[3]-box[1])*p;   // two hands share one line, so the caller may give it
    paint(c,F,{line,lit:p>0,hot:p<1,box,dim:o.ghost});
    // the lines of the palm, engraved
    c.save();c.lineCap='round';c.lineWidth=Math.max(1,s*.014);c.strokeStyle=o.ghost?'rgba(255,236,214,.16)':'rgba(255,214,140,.55)';
    for(const l of [[[-.36,-.10],[-.10,-.24],[.36,.02]],[[-.36,-.10],[-.02,-.30],[.38,-.32]],[[-.30,-.10],[.06,-.34],[-.12,-.80]]]){const [a,b,d]=l.map(([u,v])=>at(P[9],u+.03,v));c.beginPath();c.moveTo(a[0],a[1]);c.quadraticCurveTo(b[0],b[1],d[0],d[1]);c.stroke();}
    c.restore();return true;
  }
  /** a standing figure, turned like a wooden lay figure in the same enamel and gold; it lights from the head down as far as the legs have really been measured */
  const MAN={
    trunk:[[.4,.6,.6],[1.6,4.2,5],[4.6,6.9,7.8],[8.6,7.6,8.6],[12.6,6.9,8],[16,5.1,6.6],[18.4,3.3,4.6],[19.6,3.2,3.4],[21,3.9,3.9,1],[22.6,3.9,3.9,1],[23.6,3.5,3.7],[25.6,5.2,4.8],[27.4,10.6,6],[29.4,15.6,7],[32.6,17.6,8.2],[37,17.3,9.6],[42,16.4,10.2],[47,14.9,9.4],[52,13,8.2],[57,11.7,7.4],[59.4,11.5,7.3,1],[61.6,11.6,7.4,1],[64,12.4,7.9],[69,14.2,8.8],[74,15.2,9.4],[79,15,9.2],[83,12.4,8],[85.6,6.5,5]],
    arm:[[17.6,28.8,1.2,1.6],[18.5,29.6,3.5,3.9],[19.3,30.9,4.7,5],[20.4,33,5.4,5.6],[21.6,37,5.2,5.4],[22.9,42,4.5,4.8],[24,47.5,4,4.4],[24.8,51.6,3.6,3.9],[25,52.8,4.2,4.4,1],[25.3,55.4,4.2,4.4,1],[25.6,56.8,3.7,4.1],[26.4,61,4,4.3],[27.3,67,3.3,3.5],[28.1,72.6,2.5,2.8],[28.2,73.8,3.1,3.2,1],[28.4,76,3.1,3.2,1],[28.6,77.2,2.7,3],[28.9,81,3.3,3.4],[29,85.4,3,3.4],[28.8,89.4,2.1,2.6],[28.6,91.4,.7,1]],
    leg:[[7.6,79,7.2,8.2],[8,84,7.6,8.8],[8.3,91,7.2,8.4],[8.6,99,6.2,7.4],[8.9,106,5.3,6.4],[9,108.6,5.9,6.8,1],[9.1,113.4,5.9,6.8,1],[9.2,115.6,5,6],[9.5,121,5.5,6.6],[9.6,127,4.7,5.8],[9.7,134,3.5,4.4],[9.8,139,2.9,3.7],[9.8,140,3.6,4.3,1],[9.9,142.6,3.6,4.3,1],[10,143.6,3.4,4.6],[10.6,146,4.6,7.4],[11.2,148.4,5.4,9.4],[11.4,150,5.3,9.6]]};
  function body(c,x,y,h,p,turn=0){
    const s=h/150,F=[],q=clamp(p);
    turned(F,MAN.trunk.map(([Y,w,d,g])=>({x,y:y+Y*s,z:0,w:w*s,d:d*s,s:g})),18,turn,x);
    for(const side of [-1,1]){
      turned(F,MAN.arm.map(([X,Y,w,d,g])=>({x:x+side*X*s,y:y+Y*s,z:-.4*s,w:w*s,d:d*s,s:g})),12,turn,x);
      turned(F,MAN.leg.map(([X,Y,w,d,g])=>({x:x+side*X*s,y:y+Y*s,z:(Y>143?(Y-143)*.9:0)*s,w:w*s,d:d*s,s:g})),14,turn,x);
    }
    c.save();const g=c.createRadialGradient(x,y+150*s,2,x,y+150*s,44*s);g.addColorStop(0,'rgba(0,0,0,.75)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.beginPath();c.ellipse(x,y+150*s,44*s,7*s,0,0,7);c.fill();c.restore();
    const box=around(F);paint(c,F,{line:q<=0?box[1]:q>=1?box[3]:y+h*q,lit:q>0,hot:q<1,box,wire:.7});
  }
  function load(){const f=root.VTFaceCanonical,t=root.VTMaskTopology;if(!M&&f?.UV&&t?.TRIS)M=mesh(f.UV,t.TRIS);return M;}
  const api={mesh,front,face,hand,open,body,room,fill,frame,load,ready:()=>!!load(),cut:null};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVScanLook=api;
})(typeof window!=='undefined'?window:globalThis);
