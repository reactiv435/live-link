// One selected, measured hand. The caller owns camera freshness, visibility,
// hand identity and projection into the centered 360 by 640 stage.
// t is monotonic seconds. sample is a strictly advancing exposure number.
// Call reset on a source, lens, mirror, host or hand-mode change.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellTrace=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const dist=(p,q)=>{const x=p.x-q.x,y=p.y-q.y;return Math.sqrt(x*x+y*y);};
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mirror=p=>({x:1-p.x,y:p.y});
  // Points compared so far. A test holds every single step to a limit, so a
  // spell never costs the picture a frame.
  let spent=0;
  const FULL=16000;                 // enough for one step; the rest waits for the next picture
  const dot=(x,y)=>({x,y});
  // s: where this place is shown, when that is not where the finger is.
  const spot2=(x,y,s)=>s?{x,y,s}:{x,y};

  // Remove tiny tracking ripples before comparing distance along the stroke.
  // The original observations, never interpolations, drive the time gates.
  function simplify(points,tolerance){
    const last=points.length-1,keep=new Set([0,last]),stack=[[0,last]];
    while(stack.length){
      const [i,j]=stack.pop(),a=points[i],b=points[j];
      const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
      let far=tolerance,at=-1;
      for(let k=i+1;k<j;k++){
        const p=points[k],u=l?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l):0;
        const d=Math.hypot(p.x-a.x-dx*u,p.y-a.y-dy*u);
        if(d>far){far=d;at=k;}
      }
      if(at!==-1){keep.add(at);stack.push([i,at],[at,j]);}
    }
    return points.filter((_,i)=>keep.has(i));
  }
  function box(points){
    let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
    for(const p of points){
      if(p.x<x)x=p.x;if(p.x>right)right=p.x;
      if(p.y<y)y=p.y;if(p.y>bottom)bottom=p.y;
    }
    const w=right-x,h=bottom-y;
    return {w,h,unit:()=>points.map(p=>dot((p.x-x)/w,(p.y-y)/h))};
  }
  function along(points){
    const stops=[0],samples=[];
    let length=0,area=0;
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i];
      length+=dist(p,q);stops.push(length);
      area+=p.x*q.y-q.x*p.y;
    }
    const a=points[0],b=points[points.length-1];
    area=Math.abs(area+b.x*a.y-a.x*b.y)/2;
    for(let i=0,j=1;i<=32;i++){
      const d=length*i/32;
      while(j<points.length-1&&d>stops[j])j++;
      const p=points[j-1],q=points[j];
      const u=(d-stops[j-1])/(stops[j]-stops[j-1]||1);
      samples.push(dot(p.x+(q.x-p.x)*u,p.y+(q.y-p.y)*u));
    }
    return {length,area,samples};
  }
  function fits(path,template,avg,peak){
    let total=0;
    for(let i=0;i<path.samples.length;i++){
      const d=dist(path.samples[i],template.samples[i]);
      if(d>peak)return false;
      total+=d;
    }
    return total<=path.samples.length*avg;
  }
  // The flame's dip, hook, round base and return to the tip are intentional.
  const reference=p=>along(box(p.map(([x,y])=>dot(x,y))).unit());
  const flame=reference([[222,42],[203,82],[207,119],[177,100],[160,131],[155,164],
    [169,197],[201,216],[239,214],[267,193],[277,154],[263,117],[222,42]]);
  const bolt=reference([[252,40],[164,139],[247,130],[166,220]]);
  const corners=[[.5,0],[0,1],[1,1]];
  const triangles=corners.map((_,i)=>reference([0,1,2,3].map(k=>corners[(i+k)%3])));
  function hook(p){
    // A slow camera may sample just before and after the short upward
    // hook. It must still catch a deliberate inward corner and a left turn.
    for(let i=1;i<p.length-2;i++){
      const a=p[i];
      if(a.y<.27||a.y>.56||a.x<.28||a.x>.68)continue;
      for(let j=i+1;j<p.length-1&&p[j].y<.535;j++){
        const b=p[j];
        if(b.x>.35||b.y<.16||a.x-b.x<.105||b.y-a.y>.105)continue;
        const inset=a.x-p[0].x-(b.x-p[0].x)*(a.y-p[0].y)/(b.y-p[0].y);
        if(inset>.092)return true;
      }
    }
    return false;
  }
  function zigzag(p){
    // Three strokes with two sharp reversals. The connecting bar is
    // approximately level, unlike the middle of an S or a smooth wave.
    const end=p[p.length-1];
    if(p[0].x<.76||p[0].y>.15||end.x>.24||end.y<.85)return false;
    let left=0,right=p.length-1;
    for(let i=1;i<p.length-1;i++){
      if(p[i].y>.29&&p[i].y<.71&&p[i].x<p[left].x)left=i;
      if(p[i].y>.25&&p[i].y<.67&&p[i].x>p[right].x)right=i;
    }
    const a=p[left],b=p[right];
    return left<right&&a.x<.23&&b.x>.73&&b.x-a.x>.58&&b.y-a.y<.13&&a.y-b.y<.23;
  }
  // The projected fingertip on a seated, bent arm travels in an arc on
  // the way back up. Limit compensation to a low, flat, corner-to-corner
  // base and three identifiable strokes. Curves or a missing corner fail.
  const seated=reference([[.32,0],[0,1],[1,.978],[.72,.22],[.51,.02],[.32,0]]);
  function seatedTriangle(p,q){
    const start=p[0],end=p.at(-1);
    if(start.y>.09||end.y>.12||q.area<.48||q.area>.68)return false;
    // A close seated shot can center the apex while the projected wrist
    // bows on the return. Require a tight closure, a standard triangle
    // fit and both low corners. The camera and pointer rules stay separate.
    const oblique=start.x>=.265&&start.x<=.44&&fits(q,seated,.082,.197);
    const centered=start.x>=.4&&start.x<=.6&&q.area>=.583&&q.area<=.64&&
      dist(start,end)<.14&&fits(q,triangles[0],.102,.23);
    if(!oblique&&!centered)return false;
    const left=p.findIndex(d=>d.y>.91&&d.x<=.08);
    const right=p.findIndex(d=>d.y>.89&&d.x>=.92);
    if(left<1||right<=left||right>=p.length-1||Math.abs(p[left].y-p[right].y)>.11)return false;
    for(let i=1;i<p.length;i++){
      const x=p[i].x,y=p[i].y,prev=p[i-1];
      if(i<=left){
        if(prev.y-y>.055||Math.abs(x-(1-y)*start.x)>.10)return false;
      }else if(i<=right){
        if(prev.x-x>.05||y<.88)return false;
      }else if(x-prev.x>.072||y-prev.y>.067)return false;
    }
    return true;
  }
  // Newer powers. They are only asked after Fire and Lightning both said no,
  // so they can never take a drawing that already worked.
  const tips=[[.5,0],[.81,1],[0,.38],[1,.38],[.19,1]];
  const stars=tips.map((_,i)=>reference([0,1,2,3,4,5].map(k=>tips[(i+k)%5])));
  const guard=[[0,0],[1,0],[.5,1]];
  const shields=guard.map((_,i)=>reference([0,1,2,3].map(k=>guard[(i+k)%3])));
  const corners4=[dot(0,0),dot(1,0),dot(0,1),dot(1,1)];
  // Two triangles that meet at a point. Circles, eights and loops never
  // reach all four corners, and the crossing halves cancel their area.
  const glass=[reference([[0,0],[1,0],[0,1],[1,1],[0,0]]),reference([[0,0],[1,1],[0,1],[1,0],[0,0]])];
  function hourglass(p,q){
    if(q.area>.2||q.length<4.05||q.length>5.25)return false;
    if(!corners4.every(c=>p.some(v=>dist(v,c)<.24)))return false;
    const waist=q.samples.filter(s=>s.y>.42&&s.y<.58);
    return waist.length>1&&waist.every(s=>Math.abs(s.x-.5)<.24)&&glass.some(g=>fits(q,g,.115,.31));
  }
  // One line through all five tips, crossing itself like a real star.
  function star(p,q){
    return q.length>4.35&&q.length<5.85&&tips.every(([x,y])=>p.some(v=>Math.hypot(v.x-x,v.y-y)<.2))&&
      stars.some(s=>fits(q,s,.115,.3));
  }
  // Fire's triangle upside down. The top edge must be flat and reach both
  // corners, so a heart, a drop or a V does not count.
  function shield(p,q){
    if(q.area<.36||q.area>.6||q.length<2.8||q.length>3.6)return false;
    if(!guard.every(([x,y])=>p.some(v=>Math.hypot(v.x-x,v.y-y)<.17)))return false;
    const top=q.samples.filter(s=>s.y<.4&&s.x>.32&&s.x<.68);
    return top.length>1&&top.every(s=>s.y<.15)&&shields.some(s=>fits(q,s,.095,.21));
  }
  function figure(u,aspect,closed){
    if(aspect<.55||aspect>1.75)return null;
    if(!closed)return null;
    for(const p of [u,u.map(mirror)]){
      const q=along(p);
      if(shield(p,q))return 'shield';
      if(hourglass(p,q))return 'glass';
      if(star(p,q))return 'star';
    }
    return null;
  }
  // The smallest and flattest drawing that counts. An avatar's arm moves
  // about twice as far across as down, so a VTuber's drawing comes out small
  // and flat. In a camera picture a line like that is mostly talk.
  const LIVE={w:42,h:60,low:56,wide:1.9,flat:2.1,flame:1.5,least:[34,36],talk:.95,most:.22,skip:2.4},AVATAR={w:30,h:28,low:28,wide:3.2,flat:3.2,flame:2.6,least:[22,15],talk:.8,most:.28,skip:3.2};
  function recognize(points,projected,size=LIVE){
    if(points.length<7)return null;
    const bounds=box(points);
    if(bounds.w<size.w||bounds.h<size.h)return null;
    const path=simplify(points,Math.max(4.65,Math.min(7,Math.hypot(bounds.w,bounds.h)*.027)));
    if(path.length<4||path.length>20)return null;
    const b=box(path),aspect=b.w/b.h;
    if(b.w<size.w||b.h<size.h||aspect<.3||aspect>size.wide)return null;
    const u=b.unit();
    const closed=dist(u[0],u[u.length-1])<=.235;
    for(const p of [u,u.map(mirror)]){
      const q=along(p);
      if(q.length<2.46||q.length>3.96)continue;
      if(!closed){
        if(aspect<1.24&&zigzag(p)&&fits(q,bolt,.127,.285))return 'bolt';
        continue;
      }
      if(aspect>.4&&aspect<1.18&&q.area>.395&&q.area<.755&&hook(p)&&
         fits(q,flame,.114,.245))return 'flame';
      if(projected&&aspect>.56&&aspect<1.48&&seatedTriangle(p,q))return 'triangle';
      if(aspect>.5&&q.area>.345&&q.area<.583&&
         triangles.some(triangle=>fits(q,triangle,.102,.23)))return 'triangle';
    }
    return figure(u,aspect,closed);
  }
  // Rough drawings. A tired hand at 15 updates a second rounds a corner,
  // bows a side or misses the start, so point-by-point templates fail it.
  // Ask a simpler question instead: which few straight sides explain this
  // line, and do those sides make a spell? Circles, hearts, drops, eights
  // and handwriting are not made of the right straight sides.
  const SIDES=36;
  function even(points,n){
    const stops=[0],out=[];
    for(let i=1;i<points.length;i++)stops.push(stops[i-1]+dist(points[i-1],points[i]));
    for(let i=0,j=1;i<n;i++){
      const d=stops[stops.length-1]*i/(n-1);
      while(j<points.length-1&&stops[j]<d)j++;
      const p=points[j-1],q=points[j],u=(d-stops[j-1])/(stops[j]-stops[j-1]||1);
      out.push(dot(p.x+(q.x-p.x)*u,p.y+(q.y-p.y)*u));
    }
    return out;
  }
  // The best three, four and five sided lines through the drawing, each
  // with its average miss as a share of the drawing's size.
  function sides(points){
    const q=even(points,SIDES),n=SIDES,b=box(q),size=Math.hypot(b.w,b.h),u=b.unit();
    const cost=q.map(()=>new Float64Array(n).fill(1e12));spent+=n*n*n/6;
    for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
      const dx=q[j].x-q[i].x,dy=q[j].y-q[i].y,l=dx*dx+dy*dy||1e-9;let e=0;
      for(let k=i+1;k<j;k++){
        const px=q[k].x-q[i].x,py=q[k].y-q[i].y,v=clamp((px*dx+py*dy)/l);
        e+=(px-dx*v)**2+(py-dy*v)**2;
      }
      cost[i][j]=e;
    }
    let prev=cost[0];const from=[],out={};
    for(let k=2;k<=5;k++){
      const cur=new Float64Array(n).fill(1e12),at=new Int32Array(n);
      for(let j=1;j<n;j++)for(let i=1;i<j;i++){const e=prev[i]+cost[i][j];if(e<cur[j]){cur[j]=e;at[j]=i;}}
      from.push(at);prev=cur;
      const v=[u[n-1]];
      for(let z=k-2,j=n-1;z>=0;z--){j=from[z][j];v.unshift(u[j]);}
      v.unshift(u[0]);out[k]={miss:Math.sqrt(cur[n-1]/n)/size,v};
    }
    return out;
  }
  const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const crosses=(a,b,c,d)=>side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
  // Three sides that close. A flat base is Fire, a flat top is Robot.
  function roughThree(v){
    const m=dot((v[0].x+v[3].x)/2,(v[0].y+v[3].y)/2),t=[m,v[1],v[2]].sort((p,q)=>p.y-q.y);
    if(Math.abs(side(t[0],t[1],t[2]))<.6)return null;
    const upper=t[1].y-t[0].y,lower=t[2].y-t[1].y;
    if(lower<.3&&upper>.55&&Math.abs(t[1].x-t[2].x)>.62)return 'triangle';
    if(upper<.3&&lower>.55&&Math.abs(t[0].x-t[1].x)>.62)return 'shield';
    return null;
  }
  // Down and across, back over, down and across again, or the same from the
  // bottom up. Each long stroke has to travel sideways. Where the line starts
  // and ends does not matter. A Z starts flat and a stair or a wave keeps
  // falling on its middle stroke.
  function roughBolt(v){
    const down=v[0].y>v[3].y?v.slice().reverse():v,[a,b,c,d]=down[1].x>down[2].x?down.map(mirror):down;
    return a.y<.22&&d.y>.78&&a.x-b.x>.3&&c.x-d.x>.3&&b.x<.44&&c.x>.56&&c.x-b.x>.26&&
      b.y-a.y>.2&&d.y-c.y>.2&&c.y-b.y<.24&&b.y-c.y<.4;
  }
  // A shield with bulging sides, the way one is worn. The flat top reaches
  // both corners and one point stands below. Circles and hearts have no top
  // corners, a square has bottom ones and a house stands the other way up.
  function roughCrest(u){
    const near=(x,y,d)=>u.some(p=>Math.hypot(p.x-x,p.y-y)<d);
    return near(0,0,.17)&&near(1,0,.17)&&near(.5,1,.17)&&!near(0,1,.24)&&!near(1,1,.24)&&
      near(.03,.42,.17)&&near(.97,.42,.17)&&
      u.every(p=>p.x<.27||p.x>.73||p.y>.55||p.y<(p.x>.36&&p.x<.64?.14:.22));
  }
  // Two level strokes joined by two long strokes that cross.
  function roughGlass(v){
    const w=i=>Math.abs(v[i].x-v[i+1].x),h=i=>Math.abs(v[i].y-v[i+1].y);
    const flat=i=>w(i)>.45&&h(i)<.5&&h(i)<w(i)*.65,long=i=>h(i)>.5&&w(i)>.35;
    return flat(0)&&flat(2)&&long(1)&&long(3)&&crosses(v[1],v[2],v[3],v[4])||
      flat(1)&&flat(3)&&long(0)&&long(2)&&crosses(v[0],v[1],v[2],v[3]);
  }
  // Five long strokes, every turn sharp and the same way, each crossing others.
  function roughStar(v){
    if(!tips.every(([x,y])=>v.some(p=>Math.hypot(p.x-x,p.y-y)<.36)))return false;
    let cuts=0,turn=0;
    for(let i=0;i<5;i++)for(let j=i+2;j<5;j++)if(crosses(v[i],v[i+1],v[j],v[j+1]))cuts++;
    for(let i=1;i<5;i++){
      const ax=v[i].x-v[i-1].x,ay=v[i].y-v[i-1].y,bx=v[i+1].x-v[i].x,by=v[i+1].y-v[i].y;
      const angle=Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
      if(Math.abs(angle)<1.5)return false;
      turn+=Math.sign(angle);
    }
    return cuts>=4&&Math.abs(turn)===4;
  }
  // The flame has no straight sides. Compare it with its nearest
  // look-alikes, letting each part of the line run a little long or short.
  const WARP=32;
  let rowA=new Float64Array(WARP+1),rowB=new Float64Array(WARP+1);
  function warp(a,b,enough){
    let prev=rowA.fill(1e9),cur=rowB;prev[0]=0;
    for(let i=1;i<=WARP;i++){
      cur.fill(1e9);let low=1e9;spent+=7;
      for(let j=Math.max(1,i-3);j<=Math.min(WARP,i+3);j++){
        {const dx=a[i-1].x-b[j-1].x,dy=a[i-1].y-b[j-1].y;cur[j]=Math.sqrt(dx*dx+dy*dy)+Math.min(prev[j-1],prev[j]+.01,cur[j-1]+.01);}
        if(cur[j]<low)low=cur[j];
      }
      if(low>enough*WARP)return Infinity;
      [prev,cur]=[cur,prev];
    }
    return prev[WARP]/WARP;
  }
  const model=p=>{const u=even(box(p.map(([x,y])=>dot(x,y))).unit(),WARP),r=u.slice().reverse();return [u,r,u.map(mirror),r.map(mirror)];};
  const flames=model([[222,42],[203,82],[207,119],[177,100],[160,131],[155,164],
    [169,197],[201,216],[239,214],[267,193],[277,154],[263,117],[222,42]]);
  const lookalikes=[
    Array.from({length:17},(_,i)=>[50+50*Math.sin(i*Math.PI/8),50-50*Math.cos(i*Math.PI/8)]),
    [[45,0],[33,20],[5,42],[0,68],[10,88],[37,100],[72,95],[94,78],[100,55],[80,33],[45,0]],
    [[50,20],[30,0],[8,6],[0,28],[10,55],[50,100],[92,55],[100,28],[90,6],[70,0],[50,20]],
    [[50,0],[0,38],[0,100],[100,100],[100,38],[50,0]],[[50,0],[0,50],[50,100],[100,50],[50,0]],
    [[50,0],[0,0],[0,100],[100,100],[100,0],[50,0]],[[0,0],[0,100],[100,100],[100,0],[0,0]]
  ].flatMap(p=>[p,p.map(([x,y])=>[x+.3*y,y]),p.map(([x,y])=>[x-.3*y,y])]).flatMap(model);
  function roughFlame(points){
    const turned=[0,-.17,.17].map(a=>{
      const c=Math.cos(a),q=Math.sin(a);
      return even(box(points.map(p=>dot(p.x*c-p.y*q,p.x*q+p.y*c))).unit(),WARP);
    });
    let best=.098,pose=null;
    for(const u of turned)for(const f of flames){const d=warp(u,f,best);if(d<best){best=d;pose=u;}}
    // Nearly every other line stops here, so the look-alikes cost nothing.
    if(pose===null)return false;
    // A flame has a round base. Two square corners are some other shape.
    if([dot(0,1),dot(1,1)].every(c=>pose.some(v=>dist(v,c)<.1)))return false;
    // With the little inward hook in plain sight it only has to be close.
    const back=pose.slice().reverse(),hooked=[pose,back,pose.map(mirror),back.map(mirror)].some(hook);
    const rival=best/(hooked?1.25:.97);
    return !lookalikes.some(f=>warp(pose,f,rival)<=rival);
  }
  const away=v=>dist(v[0],v[v.length-1]);
  // A finger that rests at a corner scribbles a small knot there. Keep only
  // the points that travel, so a pause to think does not bend the shape.
  function thin(points,step){
    const out=[points[0]];
    for(let i=1;i<points.length;i++)if(dist(out[out.length-1],points[i])>=step)out.push(points[i]);
    const end=points[points.length-1];
    if(out.length>1&&dist(out[out.length-1],end)<step*.6)out[out.length-1]=end;else out.push(end);
    return out;
  }
  function rough(line,gap=1,size=LIVE){
    if(line.length<6)return null;
    const b=box(line),aspect=b.w/b.h;
    if(b.w<size.w||b.h<size.low||aspect<.35||aspect>size.flat)return null;
    const points=thin(line,Math.hypot(b.w,b.h)*.03);
    if(points.length<6)return null;
    const s=sides(points);
    if(s[3].miss<.06){
      const kind=away(s[3].v)>=.44*gap?roughBolt(s[3].v)?'bolt':null:s[3].miss<.05?roughThree(s[3].v):null;
      if(kind)return kind;
    }
    if(s[4].miss<.055&&away(s[4].v)<.42*gap&&roughGlass(s[4].v))return 'glass';
    if(s[5].miss<.06&&away(s[5].v)<.45*gap&&roughStar(s[5].v))return 'star';
    if(s[5].miss<.075&&away(s[5].v)<.45*gap&&roughCrest(box(even(points,SIDES)).unit()))return 'shield';
    return away(s[5].v)<.52*gap&&aspect<size.flame&&roughFlame(points)?'flame':null;
  }
  // A finger often runs on past the start before it stops. Read the line
  // once more, ending where it came back closest to its first dot.
  function comeBack(points){
    let total=0;const run=[0];
    for(let i=1;i<points.length;i++)run.push(total+=dist(points[i-1],points[i]));
    let at=-1,near=Infinity;
    for(let i=1;i<points.length;i++)if(run[i]>total*.66){
      const d=dist(points[0],points[i]);if(d<near){near=d;at=i;}
    }
    const b=box(points);
    return at>5&&at<points.length-1&&total-run[at]>10&&near<Math.hypot(b.w,b.h)*.22?points.slice(0,at+1):null;
  }
  // While the finger still points, a star passes close to other shapes, so
  // the line must really have come home. An open palm says it is finished.
  function read(points,gap=1,size=LIVE){
    const kind=rough(points,gap,size);if(kind)return kind;
    const cut=comeBack(points);return cut&&rough(cut,gap,size);
  }
  // --- the closest symbol ----------------------------------------------
  // December 24, Ryan: a finger that glowed first means it. Take the nearest
  // of the symbols, however shaky, tilted, small, flat or open the line is.
  // Every way to draw each one is kept here, next to what a talking hand
  // makes: rings, wags, swings, boxes and loose strokes. Whichever is nearest
  // wins. A line that is near nothing, or nearest to talk, is no spell.
  const EASE=.8;
  const NEAR=28,BAND=4,TURNS=[0,-.16,.16,-.32,.32],LOOKS=8;
  // The library is made once, a few paths at a time: while the page has
  // nothing to do, and with every place of a first line until it is complete.
  let todo=null,known=[];
  // Six places along a path, enough to tell most of them apart.
  const glance=v=>{const s=new Float64Array(12);for(let k=0,i=8;i<NEAR*4;i+=20){s[k++]=v[i];s[k++]=v[i+1];}return s;};
  // Only this much of a path, or a little more than all of it.
  function cut(p,k,out){
    let all=0;
    for(let i=1;i<p.length;i++){const x=p[i][0]-p[i-1][0],y=p[i][1]-p[i-1][1];all+=Math.sqrt(x*x+y*y);}
    let left=k<1?all*k:Infinity;out.push(p[0][0],p[0][1]);
    for(let i=1;i<p.length&&left>1e-6;i++){
      const a=p[i-1],b=p[i],x=b[0]-a[0],y=b[1]-a[1],l=Math.sqrt(x*x+y*y),u=Math.min(1,left/l);
      out.push(a[0]+x*u,a[1]+y*u);left-=l;
    }
    if(k>1){
      const x=p[1][0]-p[0][0],y=p[1][1]-p[0][1],u=Math.min(.9,(k-1)*all/Math.sqrt(x*x+y*y));
      out.push(p[0][0]+x*u,p[0][1]+y*u);
    }
  }
  function stock(some){
    todo||=library();
    for(;some>0&&known.length<todo.length;some--){
      const m=todo[known.length],u=[];cut(m[1],m[2],u);
      const v=outline(u,u.length/2);known.push({kind:m[0],v,s:glance(v)});
    }
    return known.length===todo.length;
  }
  // The line u (x,y,x,y,...) in its own box, at NEAR equal steps, with the
  // direction at each. One loop without objects: this runs for every path.
  function outline(u,n){
    let x=1e9,y=1e9,r=-1e9,b=-1e9;
    for(let i=0;i<n;i++){const p=u[2*i],q=u[2*i+1];if(p<x)x=p;if(p>r)r=p;if(q<y)y=q;if(q>b)b=q;}
    const w=1/(r-x),h=1/(b-y),out=new Float64Array(NEAR*4);
    let all=0;
    for(let i=1;i<n;i++){const p=(u[2*i]-u[2*i-2])*w,q=(u[2*i+1]-u[2*i-1])*h;all+=Math.sqrt(p*p+q*q);}
    const step=all/(NEAR-1);
    let k=0,done=0,ax=(u[0]-x)*w,ay=(u[1]-y)*h,bx=(u[2]-x)*w,by=(u[3]-y)*h,l=Math.sqrt((bx-ax)*(bx-ax)+(by-ay)*(by-ay));
    for(let i=0;i<NEAR*4;i+=4){
      const d=step*i/4;
      while(k<n-2&&done+l<d){
        done+=l;k++;ax=bx;ay=by;bx=(u[2*k+2]-x)*w;by=(u[2*k+3]-y)*h;
        l=Math.sqrt((bx-ax)*(bx-ax)+(by-ay)*(by-ay));
      }
      const f=l?(d-done)/l:0;out[i]=ax+(bx-ax)*f;out[i+1]=ay+(by-ay)*f;
    }
    for(let i=0;i<NEAR*4;i+=4){
      const a=i?i-4:0,c=i<NEAR*4-4?i+4:i,p=out[c]-out[a],q=out[c+1]-out[a+1],m=Math.sqrt(p*p+q*q)||1;
      out[i+2]=p/m;out[i+3]=q/m;
    }
    return out;
  }
  function library(){
    const list=[],flip=p=>p.map(([x,y])=>[1-x,y]);
    const put=(kind,p,k=1)=>list.push([kind,p,k]);
    const round=(kind,p,ends,starts=true)=>{       // a closed path, from any corner, either way
      const n=p.length;
      for(let i=0;i<(starts?n:1);i++)for(const w of [1,-1]){
        const q=Array.from({length:n+1},(_,k)=>p[((i+w*k)%n+n)%n]);
        for(const [k,name] of ends)put(name||kind,q,k);
      }
    };
    const WAIT='unfinished';
    round('triangle',[[.5,0],[0,1],[1,1]],[[1],[.84],[1.12],[.66,WAIT]]);
    round('shield',[[0,0],[1,0],[.5,1]],[[1],[.84],[1.12],[.66,WAIT]]);
    round('shield',[[0,0],[1,0],[.97,.45],[.5,1],[.03,.45]],[[1],[.9]]);
    // Curved sides, as most people draw it.
    round('shield',[[0,0],[.5,0],[1,0],[1,.4],[.87,.7],[.5,1],[.13,.7],[0,.4]],[[1],[.9]]);
    round('star',tips,[[1],[.9],[1.08],[.8,WAIT],[.6,WAIT],[.4,WAIT]]);
    for(const g of [[[0,0],[1,0],[0,1],[1,1]],[[0,0],[.5,.5],[1,1],[0,1],[1,0]],[[.5,.5],[1,1],[0,1],[.5,.5],[0,0],[1,0]]])
      round('glass',g,[[1],[.88],[1.1],[.66,WAIT],[.5,WAIT]]);
    const f=[[222,42],[203,82],[207,119],[177,100],[160,131],[155,164],[169,197],[201,216],[239,214],[267,193],[277,154],[263,117]];
    for(const p of [f,f.map(([x,y])=>[-x,y])])round('flame',p,[[1],[.88],[1.1],[.6,WAIT]],false);
    for(const z of [[[.92,0],[.1,.43],[.9,.4],[.05,1]],[[.7,0],[.05,.55],[.95,.5],[.3,1]],[[1,0],[0,.36],[1,.6],[0,1]],[[1,0],[.3,.5],[.8,.52],[0,1]]])
      for(const p of [z,flip(z)])for(const q of [p,p.slice().reverse()]){put('bolt',q);put('bolt',q,.88);put(WAIT,q,.62);}
    const ring=n=>Array.from({length:n},(_,i)=>[50+50*Math.sin(i*2*Math.PI/n),50-50*Math.cos(i*2*Math.PI/n)]);
    // The host draws circles without thinking about it (December 25), so one
    // round is a spell. Round and round again is still a talking hand.
    round('ring',ring(12),[[1],[.88],[1.12],[.66,WAIT]]);
    for(const k of [1.5,2])for(let i=0;i<8;i++)for(const w of [1,-1])
      put('talk',Array.from({length:25},(_,j)=>{const a=(i/8+w*k*j/24)*2*Math.PI;return [Math.sin(a),Math.cos(a)];}));
    round('talk',[[0,0],[1,0],[1,1],[0,1]],[[1],[.85]]);
    round('talk',[[.5,0],[1,.38],[1,1],[0,1],[0,.38]],[[1],[.85]]);
    round('talk',[[.51,.2],[.31,0],[.1,.06],[0,.28],[.11,.6],[.51,1],[.93,.58],[1,.3],[.9,.04],[.68,0]],[[1]]);
    for(const p of [[[0,0],[1,1]],[[0,0],[1,1],[0,0]],[[0,0],[1,1],[0,.1],[1,1]],[[0,0],[1,.3],[0,.6],[1,1]],[[0,0],[1,.25],[0,.5],[1,.75],[0,1]],
      [[0,0],[0,1],[1,1]],[[0,1],[0,0],[1,0]],[[0,0],[.5,1],[1,0]],[[0,1],[.5,0],[1,1]],[[0,0],[1,0],[1,1],[0,1]],[[0,0],[1,0],[0,1],[1,1]],[[1,0],[1,.32],[0,.32],[0,.63],[1,.63],[1,1]],[[0,0],[.5,0],[.5,.5],[1,.5],[1,1]],[[0,0],[.5,0],[.5,1],[1,1]]])
      for(const q of [p,flip(p)])for(const o of [q,q.slice().reverse()])put('talk',o);
    return list;
  }
  let lineA=new Float64Array(NEAR+1),lineB=new Float64Array(NEAR+1);
  function apart(a,b,enough){
    let prev=lineA.fill(1e9),cur=lineB;prev[0]=0;
    for(let i=1;i<=NEAR;i++){
      cur.fill(1e9);let low=1e9;const p=i*4-4;spent+=2*BAND+1;
      for(let j=Math.max(1,i-BAND);j<=Math.min(NEAR,i+BAND);j++){
        const q=j*4-4,dx=a[p]-b[q],dy=a[p+1]-b[q+1];
        const d=Math.sqrt(dx*dx+dy*dy)+.07*(1-a[p+2]*b[q+2]-a[p+3]*b[q+3])+Math.min(prev[j-1],prev[j]+.012,cur[j-1]+.012);
        cur[j]=d;if(d<low)low=d;
      }
      if(low>enough*NEAR)return Infinity;
      const s=prev;prev=cur;cur=s;
    }
    return prev[NEAR]/NEAR;
  }
  // How far the line is from the nearest symbol, the next one, a talking hand
  // and a drawing that has only begun, as a share of the drawing.
  function compare(points,size=LIVE){
    if(points.length<6)return null;
    let b=box(points);
    if(b.w<size.least[0]||b.h<size.least[1]||b.w/b.h<.3||b.w/b.h>size.wide+.6)return null;
    let line=thin(points,Math.hypot(b.w,b.h)*.045);
    if(line.length<5)return null;
    line=even(line,48);
    for(let k=0;k<2;k++)line=line.map((p,i)=>i&&i<47?dot((line[i-1].x+2*p.x+line[i+1].x)/4,(line[i-1].y+2*p.y+line[i+1].y)/4):p);
    stock(Infinity);
    const far={},turned=new Float64Array(96);b=box(line);const u=b.unit();
    // Most paths go somewhere else entirely, and a few places tell. Only the
    // most likely ones of each kind are followed all the way, nearest first.
    const hope={},likely=[];
    for(const a of TURNS){
      const c=Math.cos(a),q=Math.sin(a);
      for(let i=0;i<48;i++){const p=u[i];turned[2*i]=p.x*c-p.y*q;turned[2*i+1]=p.x*q+p.y*c;}
      const v=outline(turned,48),s=glance(v);
      const tax=1+.35*Math.abs(a),field=a?likely:known;spent+=field.length*4;
      for(const m of field){
        const w=m.v,z=m.s,list=hope[m.kind]||=[],most=list.length<LOOKS?size.skip:list[LOOKS-1].off;
        const half=Math.abs(s[0]-z[0])+Math.abs(s[1]-z[1])+Math.abs(s[4]-z[4])+Math.abs(s[5]-z[5])+Math.abs(s[8]-z[8])+Math.abs(s[9]-z[9]);
        if(!a&&half<size.skip*.8)likely.push(m);
        if(half>=most)continue;
        const off=half+Math.abs(s[2]-z[2])+Math.abs(s[3]-z[3])+Math.abs(s[6]-z[6])+Math.abs(s[7]-z[7])+Math.abs(s[10]-z[10])+Math.abs(s[11]-z[11]);
        if(off>=most)continue;
        let at=list.length<LOOKS?list.length:LOOKS-1;
        while(at>0&&list[at-1].off>off){list[at]=list[at-1];at--;}
        list[at]={off,v,w,tax};
      }
    }
    for(const k in hope)for(const q of hope[k]){
      const best=far[k]??size.most,d=apart(q.v,q.w,best/q.tax)*q.tax;
      if(d<best)far[k]=d;
    }
    let kind=null,best=Infinity,second=Infinity;
    for(const k in REACH){
      const d=far[k]??Infinity;
      if(d<best){second=best;best=d;kind=k;}else if(d<second)second=d;
    }
    return kind?{kind,far:best,near:far,clear:second-best,talk:far.talk??Infinity,begun:far.unfinished??Infinity}:null;
  }
  const spellOf=kind=>({bolt:'lightning',glass:'void',star:'star',shield:'mech'})[kind]||'fire';
  // done: the hand has finished, so nothing is a start.
  function nearest(points,size=LIVE,done=true){
    const q=compare(points,size);
    return q&&q.far<=REACH[q.kind]&&q.talk>=q.far*size.talk&&(done||q.begun>=q.far)?q:null;
  }
  // A long path has more room to go wrong, so it may miss by more.
  const REACH={triangle:.156,flame:.119,bolt:.143,glass:.187,star:.197,shield:.145,ring:.125};
  // Why a finished line was not a spell, for the desk. Never coordinates.
  function fault(points,size=LIVE){
    if(points.length<4)return 'small';
    const b=box(points);
    if(b.w<size.w||b.h<size.low)return 'small';
    return dist(points[0],points[points.length-1])>Math.hypot(b.w,b.h)*.36?'open':'shape';
  }
  // A failed line is either a real try or a hand that talks. A try is made
  // of a few straight strokes, runs about twice across itself and covers
  // some ground, whatever its size. A tap, a wag or a sweep does not.
  function tried(points){
    if(points.length<6)return false;
    const b=box(points),size=Math.hypot(b.w,b.h),line=thin(points,size*.03);
    if(line.length<6||!(b.w>b.h*.4&&b.w<b.h*2.3))return false;
    let run=0,at=points[0];
    for(const p of points)if(dist(p,at)>size*.053){run+=dist(p,at);at=p;}
    if(run<size*1.6||run>size*4.8)return false;
    const s=sides(line);
    if(Math.min(s[3].miss,s[4].miss,s[5].miss)>=.05)return false;
    const sorted=points.slice().sort((p,q)=>p.x-q.x||p.y-q.y),edge=[];
    for(const list of [sorted,sorted.slice().reverse()]){
      const half=[];
      for(const p of list){
        while(half.length>1&&side(half[half.length-2],half[half.length-1],p)<=0)half.pop();
        half.push(p);
      }
      edge.push(...half.slice(0,-1));
    }
    let area=0;
    edge.forEach((p,i)=>{const q=edge[(i+1)%edge.length];area+=p.x*q.y-q.x*p.y;});
    return Math.abs(area)/2>=size*size*.2;
  }

  // Inward diagonals shorten in the portrait as the fist turns outward.
  // Check the two lateral reversals against the wrist. Keep the regular
  // shape rules on the measured motion, even if its projection flattened.
  function projectedBolt(p,q,image,meter){
    const reverse=q[0].x>.5;
    if((p[0].x>.5)!==reverse||image.area>.22||image.length<2.46||image.length>3.8)return false;
    const path=reverse?p.map(mirror):p,a=path[0],b=path.at(-1);
    if(a.x>.18||a.y>.12||b.x<.80||b.y<.88)return false;
    let outward=0;
    for(let j=1;j<path.length-1;j++){
      if(path[j].y<.68&&path[j].x>path[outward].x)outward=j;
    }
    let inward=outward;
    for(let j=outward+1;j<path.length-1;j++)if(path[j].x<path[inward].x)inward=j;
    const u=path[outward],v=path[inward];
    if(!outward||inward<=outward||u.x<.81||u.y<.07||v.x>.19||v.y<.29||v.y>.71)return false;
    let total=0;
    for(let k=0;k<image.samples.length;k++){
      const delta=Math.abs(image.samples[k].x-meter.samples[k].x);
      if(delta>.19)return false;
      total+=delta;
    }
    return total/image.samples.length<=.095;
  }

  // A seated arm arcs and the portrait can tighten while a host draws.
  // Use a second description of that same movement only if every point
  // was also measured at the wrist and both paths agree in order and scale.
  // The actual fingertip still owns every line, time gate and release.
  function matchedArc(ink,motion){
    if(!motion||ink.length!==motion.length||ink.length<7)return null;
    const screen=box(ink),arm=box(motion);
    if(screen.w<42||screen.h<52||arm.w<42||arm.h<60||
        screen.w<arm.w*.42||screen.w>arm.w*2.1||screen.h<arm.h*.42||screen.h>arm.h*2.1)return null;
    const p=screen.unit(),q=arm.unit();
    // The rendered arm trails the phone while the elbow bends. Compare
    // equal distances along the two curves, never equal frame indices.
    const screenPath=along(p),meter=along(q);
    const samePath=fits(screenPath,meter,.21,.35);
    if(screen.h<60||!samePath||!zigzag(p)&&!zigzag(p.map(mirror))){
      if(screen.w>=56&&arm.w>=60&&arm.h>=80&&recognize(motion,false)==='bolt'&&
          projectedBolt(p,q,screenPath,meter))return 'bolt';
      if(screen.h<60)return null;
    }
    // A wrist making three straight strokes can draw a slightly
    // asymmetric triangle. Fit the apex to the measured start and
    // require a tight match to both bottom corners and the return.
    const peak=q[0].x;
    const triangle=peak>=.25&&peak<=.75&&q[0].y<.07&&dist(q[0],q.at(-1))<.15&&
      [0,1].some(x=>fits(meter,reference([[peak,0],[x,1],[1-x,1],[peak,0]]),.055,.13));
    const kind=triangle?'triangle':recognize(motion,false);
    if(kind==='triangle'){
      if(dist(p[0],p.at(-1))>.29||p[0].y>.15||p.at(-1).y>.16)return null;
      const a=p.findIndex(v=>v.y>.78&&v.x<.16), b=p.findIndex(v=>v.y>.78&&v.x>.84);
      if(a<=0||b<=0||Math.max(a,b)>=p.length-1)return null;
      if(!samePath){
        // A bent arm can shift the top of the drawn triangle sideways
        // while leaving its base fixed. Undo that one shear only when
        // the wrist itself traced three straight sides in the same order.
        if(!triangle||screenPath.area<.36||screenPath.area>.72||
           screenPath.length>3.9||Math.max(p[0].y,p.at(-1).y)>.09)return null;
        const left=q.findIndex(v=>v.y>.82&&v.x<.14);
        const right=q.findIndex(v=>v.y>.82&&v.x>.86);
        if(left<1||right<1||(a<b)!==(left<right))return null;
        const shift=peak-(p[0].x+p.at(-1).x)*.5;
        if(Math.abs(shift)>.47)return null;
        const corrected=p.map(v=>dot(v.x+shift*(1-v.y),v.y));
        if(!fits(along(corrected),meter,.18,.35))return null;
      }
      return kind;
    }
    if(samePath&&(kind==='glass'||kind==='star'||kind==='shield'))return kind;
    if(samePath&&kind==='bolt'&&(zigzag(p)||zigzag(p.map(mirror))))return kind;
    return null;
  }
  // Drawing or talk? How near the line is, how long the finger waited, how
  // much it wandered lately, how fast and how far it went. Above zero is a
  // spell. The weights come from thousands of simulated drawings and many
  // hours of simulated talk. An avatar's arm moves less and needs its own.
  const over=(v,from)=>Math.max(0,v-from),
    SURE={triangle:18.42,flame:19.27,bolt:17.96,glass:18.61,star:20.14,shield:17.24,ring:15.45},
    LIKELY_AVATAR={triangle:.04,flame:.04,bolt:-.2,glass:0,star:.17,shield:-.08,ring:-.2};
  // One straight path, back and forth: the host tries the line and it stays.
  // Talking hands wander over a field.
  function backForth(p){
    let x=0,y=0,a=0,b=0,c=0;for(const q of p){x+=q.x/p.length;y+=q.y/p.length;}
    for(const q of p){a+=(q.x-x)**2;b+=(q.y-y)**2;c+=(q.x-x)*(q.y-y);}
    const m=(a+b)/2,d=Math.hypot((a-b)/2,c);
    return m-d<.06*(m+d);
  }
  function likely(f){
    const far=f.best/REACH[f.kind],room=Math.min(.24,f.talk)-f.best,open=f.kind==='bolt'?0:over(Math.min(f.close,.6),.25);
    const size=Math.log(f.span),busy=Math.log(200+Math.min(1500,f.stir)),wait=over(.9,f.dwell),small=over(4.6,size),unsure=.55*(1-f.proof);
    if(f.avatar)return 3.19+(f.shake>7?.1:0)+LIKELY_AVATAR[f.kind]-unsure-
      (far-.8*room+Math.min(.6,.15*over(f.dur,4.5))+1.09*wait+.353*busy+1.03*open+.68*small);
    // Fitted on simulated phones that misread fingers and jump, with their
    // talking, pointing and dancing hosts as the other side.
    const bolt=f.kind==='bolt',pace=Math.log(Math.max(.05,f.pace)),shut=Math.min(f.close,1.2),clean=over(.6,far);
    // After a scribble he tries again at once. A finger that waited and then
    // drew a nearly perfect sign means it, whatever came before.
    const stirred=f.best<.05&&f.dwell>=.6&&(bolt||f.close<.2)?Math.min(busy,5.7):busy;
    // A still hand that waits, draws one thing and opens is no talk. A shape
    // that is still wide open is not finished, so it waits for the rest.
    return (SURE[f.kind]-6.7*far+.47*over(far,1)+.1*room-1.05*Math.min(.15,f.second)-(pace>0?(bolt?.85:2.97)*pace:.95*Math.max(pace,-1.5))-
      .42*over(f.dur,4.3)-.46*over(1.2,f.dur)-3.93*wait-2.22*stirred-(bolt?.1*over(.85,shut):3.95*over(shut,.12)+.4*over(shut,.3))+
      1.22*over(size,5.2)-3.24*small-1.32*(1-f.proof)+(!bolt&&f.close>.4?f.done?-1.6:-2.6:f.done&&f.proof>=1&&f.stir<12&&f.dwell<1.2?1.4:0)+1.9*(Math.min(.3,f.begun)-f.best)-clean*(1.5+1.33*(stirred-5.3))-(bolt?1.39*far+.09*stirred:0))/3.5;
  }
  // One plain stroke and then a rest: is that the first side of a symbol, or
  // did the hand only come to its place? Nobody can tell yet. So a second
  // reader waits there, ready to draw, while the first keeps the line. Only
  // one of them is ever shown, and the first spell ends both.
  function create(){
    let main=reader(),next=null;
    function reset(){next=null;main.reset();}
    function step(t,input){
      const out=main.step(t,input);
      if(next){
        const other=next.step(t,input);
        // The time for one symbol is over for both of them.
        if(out.state==='cast'||out.reason==='timeout')next=null;
        else if(other.state==='cast'||out.state==='idle'&&other.state==='drawing'){main=next;next=null;return other;}
        else if(other.state==='miss'||other.state==='idle')next=null;
      }else if(out.state==='drawing'){
        const place=main.settled();
        if(place){next=reader();next.ready(place);}
      }
      return out;
    }
    function away(seconds){
      const out=main.away(seconds)||next?.away(seconds)||null;
      if(out)next=null;
      return out;
    }
    return {reset,step,away,dropped:()=>main.dropped()};
  }
  // Numbers for a line that ends because it was never a drawing, or because
  // the hand was put down: seconds, and places in the 360 by 640 picture.
  const CALL={gap:.28,gone:.5,near:40,side:45,raise:.3,lift:40,quick:450,slow:180,dy:45,v:400,up:60,cont:.35,r:14,far:90,steps:2,rest:.4,firm:.12,trust:.3,many:.16,many2:.35,big:150,faint:1.5,fs:70};
  function reader(){
    // Time to think. The charge is quick, the ready finger may wait, and a
    // stroke may take its time and stop at a corner.
    const hold=.25,wait=8,limit=15,LIMIT=30,rest=1.6,leave=18;
    // One line until he ends it (Ryan, December 25: "Even when I'm moving
    // slowly, it's broken in between"). A slow turn, a corner or a thought is
    // no ending. Only a rest longer than any of those is.
    const REST=4,ROOM=480;
    // A pen that is down stays down. A hand the camera loses, a blurred finger
    // or a pose that reads wrong for a moment only leaves a gap, and the gap is
    // bridged. An open hand has to stay open this long to be the end.
    const lost=.75,BRIDGE=1.1,OPENED=.195;
    // A rough shape counts when the finger waited for the glow first. A hand
    // that points at three things while it talks makes the same line, and it
    // almost never waits. A neat shape needs no such proof.
    const patience=.45,BUSY=180;
    // A try is told why it failed once the finger waited this long and the
    // line ran this far. A talking hand seldom does both.
    const TOLD={wait:.7,run:160};
    // He waited: in one go, or with small moves in between while the glow
    // showed for this long.
    const GLOW=.35,
      // At five pictures a second the wait is only known to within one picture.
      patient=()=>dwell+Math.max(0,Math.min(.1,(beat-.1)*.6))>=patience||glowed>=GLOW;
    let state,points,motion,owner,clock,watermark,last,armAt,anchor,start,head,moveAt,liftAt;
    let trail,prior,parked,dimAt,readAt,ran,raw=null,soft=null,shake=0,stir=0,stirred=null,rests=[],proof=0,spot=null,homeAt=null,homeAs=null,stray=null;
    let maybe=[],openAt=null,openN=0,opened=0,vague=0,vagueAt=null,seam=null,leaps=0,beat=.1;
    let memo=null,late=null,since=-Infinity,base=null,fell=null,size=LIVE,glowed=0,near=false;
    const looks=new Map();let second=false;let begunAt=0,owed=false;
    let n,quiet,locked,lockAt,roam=null,roams=0,seenAt=-Infinity,dwell,early,seated=false,before=[],heard=null;
    function result(s,reason,progress=0,element=null){
      // How long the finger waited before it set off. A wait is meant.
      // A character shows the line at its own fingertip.
      return {state:s,points:(s==='drawing'?[...points,...maybe]:points).map(p=>p.s?dot(p.s.x,p.s.y):dot(p.x,p.y)),progress,element,reason,waited:state==='drawing'?dwell:0,ran};
    }
    // A resting finger adds nothing to the line, so read each line once.
    function match(p,loose){
      const now=points.length+'/'+loose+'/'+Math.floor(proof*4);
      if(now===readAt)return null;
      readAt=now;
      let sure=recognize(points,p,size)||matchedArc(points,motion);
      // A finger that roamed a lot just now makes neat shapes by accident.
      if(sure&&stir>BUSY&&!close(true,-.9))sure=null;
      if(sure||!loose){early=false;return sure;}
      if(patient()||rests.some(q=>q.held>=patience)){early=false;const got=close(loose===1);if(owed&&!got)readAt=null;if(got||p||!patient())return got?.kind??(p&&(known.length!==todo?.length||close(true,-.1))?read(points,loose,size):null);return null;}
      const kind=read(points,loose,size);
      early=!!kind&&!patient();
      return early?null:kind;
    }
    // A performer in a hurry draws before the glow. Read those first strokes
    // together with the line. The hand may have come up from below, so the
    // shape can also begin at one of the last sharp turns.
    function whole(rough){
      if(before.length<4)return null;
      const key=before.length+'/'+points.length+'/'+rough;
      if(heard?.key===key)return heard.kind;
      const all=[...before,...points],from=[0];
      for(let i=before.length-2;i>0&&from.length<8;i--){
        const a=before[i-1],b=before[i],c=before[i+1];
        if((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)<=.64*dist(a,b)*dist(b,c))from.push(i);
      }
      let kind=null;
      for(const i of from){kind=recognize(all.slice(i),seated,size);if(kind&&fair(all.slice(i)))break;kind=null;}
      // Told as too early, so only when the finger hardly waited.
      if(!kind&&rough)for(const i of from)if((!i||state!=='drawing'||dwell<patience)&&(kind=read(all.slice(i),1,size)))break;
      heard={key,kind};return kind;
    }
    // Where the line may begin. The finger is often up already while the hand
    // comes into the picture, so the glow can start on the way. Then the place
    // where it came to rest is the real beginning.
    function starts(){
      const all=[{from:0,dwell,ran,at:start}];
      for(const q of rests)if(q.held>=patience&&points.length-q.from>=6)
        all.push({from:q.from,dwell:q.held,ran:ran-q.ran,at:q.at+q.held,roamed:bare(points.slice(0,q.from+1))?0:q.ran});
      return all;
    }
    // Several rules ask about the same line. It is compared once.
    function look(from){
      const key=from+'/'+points.length+'/'+(size===AVATAR);
      if(!looks.has(key)){
        if(known.length!==todo?.length||spent-begunAt>FULL){owed=true;return null;}
        if(looks.size>12)looks.clear();
        looks.set(key,compare(from?points.slice(from):points,size));
      }
      return looks.get(key);
    }
    function weigh(q,v,line){
      const b=box(line),span=Math.hypot(b.w,b.h),time=Math.max(.3,last-v.at),home=dist(line[0],line[line.length-1])/span;
      return {proof,shake,kind:q.kind,best:q.far,talk:Math.min(.24,q.talk),second:q.clear,begun:Math.min(1,q.begun),pace:v.ran/time/span,dur:time,ran:v.ran,span,dwell:v.dwell,stir:stir+(v.roamed||0),close:home,avatar:size===AVATAR};
    }
    // A finger that roamed a lot just now makes neat shapes by accident.
    function fair(line){
      if(stir<=BUSY)return true;
      if(known.length!==todo?.length)return false;
      const q=compare(line,size);return !!q&&likely(weigh(q,starts()[0],line))>-.9;
    }
    // The closest symbol, from any of those beginnings, or null.
    function close(done,least=0){
      let top=null;
      for(const v of starts()){
        const line=v.from?points.slice(v.from):points,q=look(v.from);
        // Plain talk stays talk however long he waited. One straight stroke is
        // the talk that looks most like a bolt.
        if(!q||!done&&q.begun<q.far||q.talk<q.far*Math.max(size.talk*(q.kind==='bolt'?1:.8),q.kind==='flame'&&size!==AVATAR?1:0)||q.kind==='bolt'&&bare(line,.07))continue;
        const sc=likely({...weigh(q,v,line),done});if(sc>least&&(!top||sc>top.score))top={...q,score:sc};
      }
      return top;
    }
    // One stroke that goes somewhere and does not turn.
    function bare(line,give=.14){
      const a=line[0],z=line[line.length-1],l=dist(a,z)||1,b=box(line);
      return l>.8*Math.hypot(b.w,b.h)&&line.every(q=>Math.abs((q.x-a.x)*(z.y-a.y)-(q.y-a.y)*(z.x-a.x))/l<Math.max(12,give*l));
    }
    // He came home: the line is back near its start and went all the way
    // round. Then a charged finger need not stop or open for its spell.
    function round(){
      const now=points.length;
      if(!(patient()||rests.some(q=>q.held>=patience))||now<8||now===homeAt)return null;
      homeAt=now;
      const p=points[now-1];
      const back=starts().some(v=>{
        const b=v.from?box(points.slice(v.from)):box(points),span=Math.hypot(b.w,b.h);
        return v.ran>=span*1.75&&dist(points[v.from],p)<=span*.17;
      });
      if(!back)return homeAs=null;
      // Seen twice in a row, so a star that only passes by goes on.
      const got=close(false);
      if(owed&&!got){homeAt=null;return null;}
      const kind=got&&got.kind!=='bolt'&&got.clear>.02?got.kind:null,twice=kind&&homeAs===kind;
      homeAs=kind;return twice?kind:null;
    }
    // The phone puts a finger in the wrong place for a moment now and then: it
    // reads the finger as bent, or the whole hand jumps and comes back. The
    // palm tells the first, the way back tells the second. Neither belongs to
    // the line. Null: wait a picture or two to see which it is.
    function mend(input,gap){
      const p=input.palm,w=input.wrist,known=!!p&&!!w&&Number.isFinite(p.x+p.y+w.x+w.y),m=memo;
      let {x,y,draw}=input;
      if(!m||m.id!==input.id||gap>.4||!input.point&&!input.unsure){
        memo={id:input.id,x,y,vx:0,vy:0,ox:known?x-p.x:null,oy:known?y-p.y:0,wx:known?p.x-w.x:0,wy:known?p.y-w.y:0,at:clock,good:clock,held:[],draw};return input;
      }
      if(known){
        const ox=x-p.x,oy=y-p.y,hand=Math.hypot(p.x-w.x,p.y-w.y);
        // The palm may only speak for the finger when it is right itself: it still
        // sits on the wrist as before, and the place it gives fits the way the
        // finger was going better than the place that was seen.
        const k=(clock-m.at)*.8,near=(a,b)=>Math.hypot(a-m.x-m.vx*k,b-m.y-m.vy*k),
          firm=Math.hypot(p.x-w.x-m.wx,p.y-w.y-m.wy)<=Math.max(5,CALL.firm*hand,CALL.trust*Math.hypot(ox-m.ox,oy-m.oy))+60*gap&&near(p.x+m.ox,p.y+m.oy)<near(x,y);
        if(m.ox!==null&&firm&&Math.hypot(ox-m.ox,oy-m.oy)>Math.max(8,.15*hand)+150*gap&&clock-m.good<.45){x=p.x+m.ox;y=p.y+m.oy;draw=draw&&m.draw;}
        else{m.ox=ox;m.oy=oy;m.good=clock;m.wx=p.x-w.x;m.wy=p.y-w.y;}
      }
      const dt=clock-m.at,off=Math.hypot(x-m.x-m.vx*dt*.8,y-m.y-m.vy*dt*.8),put=m.held[m.held.length-1],
        leap=off>14+.8*Math.hypot(m.vx,m.vy)*dt+200*dt||!!put&&off>20&&Math.hypot(x-put.x,y-put.y)<off*.45;
      // Three pictures in a row that go on the same way are a quick stroke.
      // Two are enough when they are small, even steps on one straight way.
      const on=m.held.length>1?off>put.off*1.2&&Math.hypot(x-put.x,y-put.y)>off*.4:
        !!put&&put.off<32&&Math.hypot(x-2*put.x+m.x,y-2*put.y+m.y)<put.off*.35;
      if(leap&&!on&&dt<.14&&gap<.11){m.held.push({...spot2(x,y,draw),at:clock,off});return null;}
      // It stayed there, so he really went that way.
      if(leap){
        const k=put?Math.max(.02,clock-put.at):0;late=m.held;m.vx=k?(x-put.x)/k:0;m.vy=k?(y-put.y)/k:0;
      }
      else{const k=Math.max(.02,dt);m.vx+=((x-m.x)/k-m.vx)*.5;m.vy+=((y-m.y)/k-m.vy)*.5;}
      m.held=[];m.x=x;m.y=y;m.at=clock;m.draw=draw;
      return {...input,x,y,...(draw?{draw}:null)};
    }
    // An avatar's arm shudders and throws a stray place now and then. The
    // middle one of three places is followed, eased a little.
    function calm(input,gap){
      if(input.avatar!==true||gap>.13)return raw=soft=null,input;
      // Judged while the finger waits. A steady arm keeps its own exact line.
      if(state!=='drawing'&&raw){
        const [a,b]=raw.slice(-2),d=Math.min(60,Math.hypot(input.x-2*b.x+a.x,input.y-2*b.y+a.y));shake+=(d-shake)*.12;
      }
      const mid=(a,b,c)=>Math.max(Math.min(a,b),Math.min(Math.max(a,b),c)),p=dot(input.x,input.y);
      raw=[...(raw||[p,p]).slice(-2),p];
      const m=dot(mid(raw[0].x,raw[1].x,raw[2].x),mid(raw[0].y,raw[1].y,raw[2].y));
      soft=soft?dot(soft.x+(m.x-soft.x)*EASE,soft.y+(m.y-soft.y)*EASE):p;
      return shake>4.5?{...input,x:soft.x,y:soft.y}:input;
    }
    // The line itself, the same one for the picture and for the reader. The
    // tremble is taken out against the measured places on both sides, so the
    // line never lags. A gap becomes a curve that leaves the way the finger
    // went and arrives the way it goes on.
    function even3(from){
      const s=size===AVATAR?2.6:5,cut=-1/(2*s*s);
      for(let i=Math.max(1,from);i<points.length-1;i++){
        const p=points[i],a=p.raw||{x:p.x,y:p.y,s:p.s};let x=0,y=0,w=0,sx=0,sy=0;
        for(let k=Math.max(0,i-3);k<=Math.min(points.length-1,i+3);k++){
          const q=points[k].raw||points[k],d=dist(a,q),g=Math.exp(cut*d*d);x+=q.x*g;y+=q.y*g;w+=g;
          if(q.s){sx+=q.s.x*g;sy+=q.s.y*g;}
        }
        p.raw=a;p.x=x/w;p.y=y/w;if(a.s)p.s=dot(sx/w,sy/w);
      }
    }
    function way(i,step){
      const a=points[i];let k=i+step;
      while(points[k+step]&&dist(a,points[k])<16)k+=step;
      const b=points[k],d=b?dist(a,b):0;
      return d>5?dot((b.x-a.x)/d,(b.y-a.y)/d):null;
    }
    function bend(){
      const {from,to}=seam,a=points[from],b=points[to],d=dist(a,b),u=way(from,-1),v=way(to,1);
      if(points.length-1-to<1)return;
      const cx=(b.x-a.x)/d,cy=(b.y-a.y)/d;
      // A finger that turned round while it was out of sight gets a straight line.
      const m=u&&-u.x*cx-u.y*cy>-.2?dot(-u.x*d,-u.y*d):dot(b.x-a.x,b.y-a.y),n=v&&v.x*cx+v.y*cy>-.2?dot(v.x*d,v.y*d):dot(b.x-a.x,b.y-a.y);
      for(let i=from+1;i<to;i++){
        const s=(i-from)/(to-from),q=s*s,c=q*s,h=2*c-3*q+1,j=c-2*q+s,k=-2*c+3*q,l=c-q;
        points[i]=spot2(clamp((h*a.x+j*m.x+k*b.x+l*n.x)/360)*360,clamp((h*a.y+j*m.y+k*b.y+l*n.y)/640)*640,points[i].s);
      }
      if(v||points.length-to>4){seam=null;even3(from);}
      looks.clear();
    }
    function ink(p,arm,gap){
      const a=points[points.length-1],d=dist(a,p),w=motion?.[motion.length-1];
      // A slow camera has wide steps all the time. Those are no gaps.
      const hole=gap>Math.max(.16,1.6*beat);
      if(gap<3*beat)beat+=(gap-beat)*.2;
      if(hole&&d>24){
        const k=Math.min(18,Math.round(d/9)),from=points.length-1;
        for(let i=1;i<k;i++){
          points.push(spot2(a.x+(p.x-a.x)*i/k,a.y+(p.y-a.y)*i/k,a.s&&p.s&&dot(a.s.x+(p.s.x-a.s.x)*i/k,a.s.y+(p.s.y-a.s.y)*i/k)));
          if(motion&&arm)motion.push(dot(w.x+(arm.x-w.x)*i/k,w.y+(arm.y-w.y)*i/k));
        }
        seam={from,to:points.length};
      }
      points.push(p);
      if(motion){if(arm)motion.push(arm);else motion=null;}
      if(seam)bend();else even3(points.length-4);
    }
    // Places seen while the pose could not be read. They belong to the line as
    // soon as the finger points again. A hand that opens or drops for good
    // takes them back.
    function keep(){
      for(const q of maybe)if(dist(points[points.length-1],q)>2.4)ink(spot2(q.x,q.y,q.s),null,q.gap);
      maybe=[];
    }
    // A very long line gives up its oldest end. It never breaks.
    function forget(k){
      points.splice(0,k);if(motion)motion.splice(0,k);
      if(seam)seam=seam.from>=k?{from:seam.from-k,to:seam.to-k}:null;
      rests=rests.filter(q=>q.from>=k);for(const q of rests)q.from-=k;
      looks.clear();readAt=homeAt=fell=null;
    }
    function clear(){
      maybe=[];openAt=seam=vagueAt=null;openN=opened=leaps=vague=0;
      raw=soft=homeAt=homeAs=stray=null;rests=[];spot=null;looks.clear();
      before=[];heard=null;
      state='idle';points=[];motion=null;owner=null;anchor=head=null;faint=0;
      armAt=start=moveAt=last=-Infinity;liftAt=dimAt=null;n=quiet=0;trail=[];prior=readAt=fell=null;ran=glowed=0;early=false;
    }
    function reset(){
      clear();way2=[];back=null;crowd=0;manyAt=null;stir=0;stirred=null;clock=watermark=lockAt=-Infinity;locked=false;parked=null;
    }
    // A cast or miss lasts exactly one call. Do not keep claiming an index
    // that stays pointed for an existing menu, laser or guest action.
    // A clear shape that no spell was sure enough for: which one or two did he
    // most likely mean? The desk lets him pick.
    function guesses(line){
      const q=look(0),b=box(line);
      if(!q||Math.hypot(b.w,b.h)<70||q.far>REACH[q.kind]*1.3||q.talk<q.far*.9)return [];
      const at=k=>(q.near[k]??9)/REACH[k],best=at(q.kind),list=Object.keys(REACH).filter(k=>at(k)<=Math.min(1.45,best+.45)).sort((a,b)=>at(a)-at(b)).map(spellOf);
      return [...new Set(list)].slice(0,2);
    }
    // What the real finger did counts, but only for a line that people saw. A
    // character's hand that stood still or slid on one straight way drew nothing.
    function seen(){
      const s=points.filter(p=>p.s);
      if(!s.length||s.length<points.length*.6)return true;
      const a=box(s.map(p=>p.s)),b=box(points),low=Math.min(a.w,a.h);
      if(low<Math.max(12,.2*Math.min(b.w,b.h)))return false;
      let o=s[0].s,z=o;for(const p of s)if(dist(o,p.s)>dist(o,z))z=p.s;
      const l=dist(o,z)||1;return s.some(p=>Math.abs((p.s.x-o.x)*(z.y-o.y)-(p.s.y-o.y)*(z.x-o.x))/l>=Math.max(9,.1*l));
    }
    // Is it a circle or a shield? A shield is wide at the top and narrow at the
    // bottom, and its own path is about as near as the ring's.
    function between(){
      const q=look(0)||compare(points,size);if(!q)return null;
      const shield=q.near.shield??9,gap=shield-(q.near.ring??9);
      if(gap>=.055)return null;
      const b=box(points),path=along(points).samples,mid=points.reduce((s,p)=>Math.min(s,p.y),Infinity)+b.h/2,
        wide=y=>{let l=9e9,r=-9e9;for(const p of path)if(Math.abs((p.y-mid)/b.h*2-y)<.2){l=Math.min(l,p.x);r=Math.max(r,p.x);}return r>l?(r-l)/b.w*2:0;};
      return gap<.01||wide(-.65)-wide(.65)>.3?[spellOf('shield'),spellOf('ring')]:null;
    }
    function finish(why,cast=false,lock=false,palm=false){
      if(cast&&!seen()){cast=false;why='shape';}
      // A round shield and a wobbly circle can be one and the same line. Then
      // nothing is cast, and the desk offers both.
      const torn=cast&&why==='ring'&&between();
      if(torn){cast=false;why='shape';}
      if(!cast&&state==='drawing'){
        // A failed try near a symbol is meant. Anything else was wandering.
        const q=look(0);
        if(!q||q.far>REACH[q.kind]*1.1||q.talk<q.far*.8)stir+=ran*(size===AVATAR?2:1);
      }
      const element=cast?spellOf(why):null;
      const out=result(cast?'cast':'miss',why,cast?1:0,element);
      if(!cast){
        out.drew=state==='drawing';out.charged=progress()===1;
        // Never tell a finger to wait for the glow when it already did.
        if(torn){out.tried=true;out.guess=torn;}
        else if(why==='shape')out.fault=early||(state!=='drawing'||glowed<GLOW&&dwell<TOLD.wait)&&whole(true)?'early':fault(points,size);
        // A long line that waited for the glow and ended with an open hand
        // was meant as well, even when it looks like nothing.
        if(!torn&&(why==='shape'||why==='long'))out.tried=early||out.fault==='early'||
          dwell>=(out.fault==='small'?patience:.3)&&clock-start>=1&&tried(points)||
          palm&&dwell>=.8&&dist(points[0],points[points.length-1])>=130||
          why==='shape'&&out.fault!=='small'&&dwell>=TOLD.wait&&ran>=TOLD.run;
        if(!torn&&state==='drawing'&&(out.tried??dwell>=.3))out.guess=guesses(points);
      }
      roam=!cast&&why==='long'?{x:NaN,y:NaN,at:clock}:null;
      roams=roam?roams+1:cast?0:roams;
      parked=lock&&prior?{x:prior.x,y:prior.y,id:owner}:null;clear();locked=lock;lockAt=clock;
      return out;
    }
    function begin(t,id,p,arm){
      // A finger that only drifts is still waiting. A new place is a new wait.
      if(state!=='arming'||!base||dist(base,p)>34){since=t;base=p;}
      motion=arm?[arm]:null;
      state='arming';owner=id;armAt=t;anchor=p;points=[p];n=1;trail=[];maybe=[];seam=null;looks.clear();
    }
    function progress(){
      if(state==='drawing')return 1;
      return state==='arming'?Math.min(1,(n-1)/2,clamp((last-armAt+1e-9)/hold)):0;
    }
    // He lowered his hand while the finger still pointed. Forget the last way
    // down and read what stood before it. Every line is looked at once.
    function lowered(extra){
      const key=points.length+(extra?'+':'');
      if(state!=='drawing'||fell===key)return null;
      fell=key;
      const p=extra?[...points,extra]:points,end=p.length-1;let i=end;
      while(i>0&&p[i].y>p[i-1].y&&Math.abs(p[i].x-p[i-1].x)<.6*(p[i].y-p[i-1].y))i--;
      if(p[end].y-p[i].y<60)return null;
      let home=i;
      for(let k=i;k<end;k++)if(dist(p[k],p[0])<dist(p[home],p[0]))home=k;
      // A very long line gets fewer looks, so the picture never waits for it.
      for(const k of new Set([home,i,i+1,i-1,i+2,i-2].slice(0,end>240?1:end>120?2:6)))if(k>=5&&k<=end){
        const line=p.slice(0,k+1),kind=recognize(line,seated,size)||(patient()?read(line,1,size):null);
        if(kind&&fair(line))return kind;
      }
      return null;
    }
    // The hand dropped out of sight. Read the line like a finger that came to
    // rest: a closed shape at once, an almost closed one after .6 s.
    function away(seconds){
      proof=clamp((seconds-.2)/.6);begunAt=spent;owed=false;
      const kind=state==='drawing'&&last-start>=.34&&(match(seated,seconds>=.95?.66:0)||lowered()||seconds>=.95&&whole());
      return kind?finish(kind,true):null;
    }
    // A hand that was put down, or that rested and then was gone, and comes
    // back at another place: he pointed at something else. That is a new line.
    // The last thing before a lost picture tells the two apart: a finger that
    // draws goes on where it was going.
    let way2=[],seen2=0,first=null,back=null,crowd=0,manyAt=null,faint=0;
    // Times are those of the pictures, because late answers come in bunches. A
    // source that only counts its pictures has no such time, so ours is used.
    function taken(t,input){
      const s=input.sample/1000;
      if(!first||!(s>=first.s)||t-first.last>5)first={s,t};
      first.last=t;const mine=t-first.t,its=s-first.s;
      return Number.isFinite(s)&&(mine<.1||its>mine*.5&&its<mine*2)?first.t+its:t;
    }
    function putDown(least=CALL.v,deep=CALL.dy,many=CALL.steps){
      const z=way2[way2.length-1];if(!z)return 0;
      let k=way2.length-1,steps=0,top=z;
      while(k>0&&z.t-way2[k-1].t<=.3&&way2[k].y-way2[k-1].y>6){if(way2[k].y-way2[k-1].y>12)steps++;top=way2[--k];}
      const fall=z.y-top.y,side=Math.abs(z.x-top.x),v=fall/Math.max(.05,z.t-top.t);
      return steps>=many&&fall>deep&&side<fall*.8&&v>least?v:0;
    }
    function elsewhere(input,now){
      const z=way2[way2.length-1],gap=now-seen2;
      // Gone for long, and then up from below faster than anybody draws: the
      // hand was put away and is raised again.
      if(back&&now-back.t>CALL.raise)back=null;
      if(back){
        const rise=back.y-input.y;
        if(rise>CALL.lift&&rise>CALL.quick*(now-back.t)&&Math.abs(input.x-back.x)<rise*.9){back=null;return true;}
      }
      const o=way2[way2.length-2],fell=!!z&&!!o&&z.t-o.t<.3&&z.y-o.y>20;
      if(z&&now-z.t>=CALL.gone&&(fell||input.y>z.y+CALL.near))back={x:input.x,y:input.y,t:now};
      if(!z||gap<CALL.gap||dist(z,input)<CALL.near)return false;
      // One missing picture of a slow phone is no hand that went away.
      if(way2.length>1&&gap<2.2*(z.t-way2[0].t)/(way2.length-1))return false;
      const v=putDown();
      if(v&&input.y<z.y+Math.max(CALL.up,CALL.cont*v*gap))return true;
      // Slower, but gone for long and back higher up at the side.
      if(gap>=CALL.gone&&input.y<=z.y&&Math.abs(input.x-z.x)>CALL.side&&putDown(CALL.slow,30,1))return true;
      if(!CALL.rest||way2.length<4||dist(z,input)<=CALL.far)return false;
      // The last place may be the first bit of the way down.
      const y=way2[way2.length-2],old=way2.filter(q=>q!==z&&y.t-q.t<=CALL.rest);
      return y.t-old[0].t>CALL.rest*.6&&old.every(q=>dist(q,y)<CALL.r)&&dist(y,z)<CALL.r*2.2;
    }
    function step(t,input){
      if(!Number.isFinite(t)||t<clock){
        clear();return result('idle','clock');
      }
      const elapsed=t-clock;begunAt=spent;owed=false;
      if(state!=='idle'&&known.length!==todo?.length)stock(40);
      clock=t;
      const valid=input&&(Number.isFinite(input.id)||typeof input.id==='string'&&input.id.length>0)&&
        Number.isFinite(input.sample)&&typeof input.point==='boolean'&&
        Number.isFinite(input.x)&&Number.isFinite(input.y)&&
        input.x>=0&&input.x<=360&&input.y>=0&&input.y<=640;
      if(input!=null&&!valid){
        if(state!=='idle')return finish('invalid');
        return result('idle','invalid');
      }
      const fresh=valid&&input.sample>watermark&&elapsed>0;
      // Two late answers can arrive together. Judge a finger's speed by when
      // its pictures were taken, not only by when they came in.
      const apart=fresh?Math.min(BRIDGE,Math.max(0,(input.sample-watermark)/1000)):0;
      if(fresh)watermark=input.sample;
      // A short dropout only keeps history. It can never append or finish.
      if(state!=='idle'&&t-Math.max(last,dimAt??-Infinity)>(state==='drawing'&&dwell>=.3?BRIDGE:lost))return finish('lost');
      if(!fresh)return result(state,input?'repeat':'waiting',progress());
      if(t-seenAt>.455||input.point===false&&!input.unsure)roams=0;
      // The hand was gone. What it did before says little about this try.
      if(t-seenAt>.455)stir=Math.min(stir,90);
      seenAt=t;
      if(locked&&t-lockAt>.455)locked=false;
      // How far this finger wandered lately without drawing. A host who talks
      // with a finger up moves it all the time.
      stir*=Math.exp(-Math.min(30,t-(stirred?.t??t))/10);
      const same=stirred&&stirred.id===input.id&&t-stirred.t<.5,ease=same?.4:1;
      const x=same?stirred.x+(input.x-stirred.x)*ease:input.x,y=same?stirred.y+(input.y-stirred.y)*ease:input.y;
      if(same&&input.point&&state!=='drawing'){
        // Without the tremble.
        const d=Math.hypot(x-stirred.x,y-stirred.y);
        if(d>2)stir+=(d-2)*(input.avatar===true?2:1);
      }
      stirred={id:input.id,x,y,t};
      // A finger that travels away from a finished or failed stroke is a new
      // try. It must not stay switched off until the whole hand is dropped.
      // A finger that only roamed is talking. It has to come to rest, or be
      // lowered, before it can start a line again. Each time in a row it has
      // to rest longer, so a finger that stays up stops scribbling.
      if(locked&&input.point&&roam){
        if(!(dist(roam,input)<=12))roam={x:input.x,y:input.y,at:t};
        else if(t-roam.at>Math.min(1.8,.6*roams))locked=false;
      }else if(locked&&input.point&&parked?.id===input.id&&dist(parked,input)>44)locked=false;
      if(locked){
        lockAt=t;
        if(!input.point)locked=false;
        return result('idle',roam?'roaming':'release');
      }
      if(state!=='idle'&&owner!==input.id)return finish('hand');
      const dt=t-last,gap=Math.max(dt,apart);
      const now=taken(t,input);
      // The same for a finger that glowed, was gone, and comes up somewhere else.
      if(state==='arming'&&input.point&&way2.length&&now-way2[way2.length-1].t>=CALL.gone&&dist(way2[way2.length-1],input)>CALL.far)clear();
      if(state==='drawing'&&input.point&&elsewhere(input,now)){const out=finish('lost');out.tried=false;way2=[];return out;}
      // Two or three fingers up are a number. A line that is there gets a moment,
      // because one wrong reading is common, and a finished sign still counts.
      crowd=input.many===true?crowd+(manyAt===null?0:Math.min(.16,t-manyAt)):Math.max(0,crowd-Math.min(.16,gap));manyAt=input.many===true?t:null;
      if(input.many===true&&state==='idle'){prior=null;return result('idle','count');}
      if(input.many===true&&crowd>=(state==='drawing'&&ran>=CALL.big?CALL.many2:CALL.many)){
        const kind=state==='drawing'&&t-start>=.34&&(match(seated,1)||lowered()||whole());crowd=0;
        const out=kind?finish(kind,true):finish('lost');if(!kind)out.tried=false;return out;
      }
      seen2=now;if(input.point)way2.push({x:input.x,y:input.y,t:seen2});if(way2.length>12)way2.shift();
      late=null;const put=input.avatar||input.projected?input:mend(input,gap);
      if(!put){if(state!=='idle')last=t;return result(state,'resume',progress());}
      input=put.draw?{...put,draw:calm({x:put.draw.x,y:put.draw.y,avatar:true},gap)}:calm(put,gap);
      const p=spot2(input.x,input.y,input.draw),down=state==='drawing';
      const tail=maybe[maybe.length-1]||points[points.length-1];
      if(down&&!input.point&&input.track!==false&&tail&&dist(tail,p)>2.4&&
         dist(tail,p)<=Math.min(200,30+700*Math.min(gap,t-(tail.t??last)||gap)))maybe.push({...p,t,gap:Math.min(gap,t-(tail.t??last))});
      if(state==='arming'&&progress()===1)glowed+=dt;
      seated=input.projected===true;size=input.avatar===true?AVATAR:LIVE;
      const w=seated&&input.point&&input.arm;
      const arm=w&&Number.isFinite(w.x)&&Number.isFinite(w.y)&&Math.abs(w.x)<=2.5&&Math.abs(w.y)<=2.5?
        dot(w.x*160,w.y*160):null;
      if(state==='drawing'&&t-start>(patient()?LIMIT:limit))return finish('timeout',false,input.point);
      proof=input.point?clamp((Math.max(t-moveAt,spot&&t-spot.at>=.6?t-spot.at-.1:0)-.3)/.9):input.unsure?0:1;
      if(!input.point){
        // The hand is there but its pose cannot be read, or it looks like a
        // fist because the finger points at the lens. Keep the line for a
        // moment. An open hand is the deliberate finish.
        if(input.unsure===true){
          if(liftAt===null){
            liftAt=t;
            const kind=state==='drawing'&&t-start>=.34&&match(input.projected===true,0);
            if(kind)return finish(kind,true);
          }
          // Only time in which the hand was really seen like this counts.
          vague+=vagueAt===null?0:Math.min(.16,t-vagueAt);vagueAt=t;
          if(down&&dwell>=.3||progress()===1&&!down?vague<.7:down?vague<.45:t-liftAt<lost){dimAt=t;return result(state,'resume',progress());}
        }
        // A single missed pose as the finger leaves the start dot must
        // not discard a measured dwell. A second release ends it.
        if(state==='arming'&&progress()===1&&(liftAt===null||input.unsure!==true&&(openAt===null||opened+Math.min(Math.max(.16,1.6*beat),t-openAt)<OPENED))){
          opened+=openAt===null?0:Math.min(Math.max(.16,1.6*beat),t-openAt);liftAt??=t;openAt=t;dimAt=t;return result(state,'resume',1);
        }
        if(state!=='drawing'){
          // A whole shape from a finger that never stood still for its glow.
          if(whole(true)){const out=finish('shape');out.drew=true;return out;}
          clear();return result('idle','ready');
        }
        // One wrong pose is common while a finger moves. A finished shape is a
        // spell at once. For anything less the hand has to stay open.
        liftAt??=t;opened+=openAt===null?0:Math.min(Math.max(.16,1.6*beat),t-openAt);openAt=t;openN++;
        const sure=input.unsure===true||openN>1&&opened>=(beat>.15?.18:OPENED);
        const kind=t-start>=.34&&(match(input.projected===true,sure?1:.66)||sure&&(lowered()||whole()));
        if(kind)return finish(kind,true);
        if(!sure){dimAt=t;return result(state,'resume',1);}
        return finish('shape',false,false,true);
      }
      const ready=progress()===1,from=prior;
      if(state!=='drawing'&&!ready){
        if(!before.length||dist(before[before.length-1],p)>5)before.push(p);
        if(before.length>90)before.shift();
      }
      last=t;liftAt=dimAt=openAt=vagueAt=null;openN=opened=vague=0;prior=p;
      if(down)keep();
      if(!arm)motion=null;
      if(state==='idle'){
        begin(t,input.id,p,arm);return result(state,'steady');
      }
      if(state==='arming'){
        if(t-armAt>wait)return finish('still',false,true);
        const drift=dist(p,anchor);
        // A still wrist can slide in the picture while Talk eases out.
        // Keep the first dot under the last visible fingertip. Once the
        // wrist moves, retain the original anchor and dwell requirements.
        const still=motion&&arm&&dist(motion[0],arm)<=6;
        const settling=input.penRoom===true&&still&&drift<=38&&dist(points[0],p)<=17;
        // Nobody holds a finger perfectly still. While charging, follow a
        // slow hand instead of starting over. Only a real sweep restarts.
        const slow=dist(p,from)<=(size===AVATAR?9:5)+100*gap&&drift<=44;
        if(settling||(still&&drift<=23)||(ready?drift<=(size===AVATAR&&!(shake>7)?11:leave):slow)){
          n++;
          const a=points[0],k=ready?(drift<=5?Math.max(1/n,.05):Math.min(.05,.3*gap)):.45;
          points[0]=settling?p:spot2(a.x+(p.x-a.x)*k,a.y+(p.y-a.y)*k,a.s&&p.s&&dot(a.s.x+(p.s.x-a.s.x)*k,a.s.y+(p.s.y-a.s.y)*k));
          if(!settling&&!still)anchor=points[0];
          if(!ready||drift<=9)trail=[];else trail.push([p,arm]);
          return result(state,progress()===1?'move':'steady',progress());
        }
        if(!ready){
          begin(t,input.id,p,arm);return result(state,'steady');
        }
        state='drawing';head=points[0];moveAt=start=t-dt;dwell=start-Math.min(armAt,since);near=true;
        // The first slow part of the stroke belongs to the line.
        for(const [q,w] of trail)if(dist(points[points.length-1],q)>2.4){
          points.push(q);if(motion&&w)motion.push(w);else motion=null;
        }
        trail=[];
      }
      const previous=points[points.length-1];
      if(dist(previous,p)>Math.min(170,20+1100*gap)){
        // One stray place is the tracker's mistake. A finger that is still
        // there two pictures later really went that way.
        if(!stray||dist(stray,p)>44+500*dt){if(++leaps<4){stray=p;last=t-dt;prior=from;return result(state,'resume',1);}}
        else if(dist(previous,p)<=230)leaps=-1;
        if(leaps>=0){
        const kind=t-start>=.34&&lowered(p);
        return kind?finish(kind,true):finish('jump');
        }
      }
      stray=null;leaps=0;
      // A line can begin while the hand is still on its way up. Then he waits
      // for the glow right after the start, and that counts as well.
      if(state!=='drawing'||dist(points[0],p)>34)near=false;
      else if(near&&dist(previous,p)<=70*gap)dwell+=dt;
      if(late)for(const q of late)if(dist(points[points.length-1],q)>2.4)ink(q,null,.03);
      if(dist(previous,p)>2.4){
        ink(p,arm,gap);
      }
      // Where the finger stays about in one place, for a new beginning.
      if(!spot||Math.hypot(p.x-spot.ox,p.y-spot.oy)>24||dist(spot,p)>(size===AVATAR?shake>7?12:10:17))spot={x:p.x,y:p.y,ox:p.x,oy:p.y,at:t,ran};
      else{
        spot.x+=(p.x-spot.x)*.12;spot.y+=(p.y-spot.y)*.12;
        const held=t-spot.at,now=rests[rests.length-1];
        if(held>=.3){
          if(now&&now.spot===spot)Object.assign(now,{held,from:points.length-1,ran});
          else{rests.push({spot,from:points.length-1,at:spot.at,held,ran});if(rests.length>4)rests.shift();}
        }
      }
      const b=box(points),span=Math.hypot(b.w,b.h);
      if(dist(head,p)>11){ran+=dist(head,p);head=p;moveAt=t;quiet=0;}
      else quiet++;
      // Even a star is under four times its own width. A finger that keeps
      // roaming is talk, so put the line away instead of following it.
      // Count real steps only, so a trembling hand may draw slowly.
      // Going over itself again and again is talk, but only when it is quick. A
      // slow finger may go up and down as long as he likes.
      if(ran>Math.max(300,span*(patient()?5:4.6))&&(!patient()||ran/(t-start)>(size===AVATAR?41:67)&&!backForth(points)))return finish('long',false,true);
      if(points.length>ROOM)forget(points.length-ROOM+40);
      // A hand whose finger never points clearly is only held up.
      faint=input.weak===true?faint+Math.min(.16,gap):0;
      if(faint>=CALL.faint&&span<(size===AVATAR?30:CALL.fs)){const out=finish('lost');out.tried=false;return out;}
      const home=t-start>=.6&&round();
      // Not sure which of the two? He may still be drawing, so wait for his rest.
      if(home&&!(home==='ring'&&between()))return finish(home,true,true);
      const still=Math.max(t-moveAt,spot&&t-spot.at>=.6?t-spot.at-.1:0);
      if((quiet||still>=.6)&&still>=.15&&t-start>=.34){
        const kind=match(input.projected===true,still>rest?1:still>=(!patient()?.6:starts().some(v=>dist(points[v.from],p)<span*.25)?.3:.7)?.66:0);
        if(kind)return finish(kind,true,true);
        const low=still>=.6&&lowered();
        if(low)return finish(low,true,true);
        // A twitch is not a drawing. Go back to ready and wait for one. A
        // very slow hand still moves a little in this time and keeps its line.
        if(t-moveAt>=(patient()?REST:.9)&&span<44){
          begin(moveAt,input.id,p,arm);n=3;return result(state,'move',1);
        }
        if(still>rest){const all=whole();
          // A hand that creeps on is not at rest yet.
          if(all||!owed&&still>(patient()?REST:rest)&&(size===AVATAR||t-moveAt>rest*.6||still>REST*1.5))return finish(all||'shape',!!all,true);}
      }
      return result(state,'drawing',1);
    }
    // Where a plain first stroke came to rest, told once for each place.
    let place=null;
    function settled(){
      if(state!=='drawing'||!spot||spot===place)return null;
      const still=Math.max(last-moveAt,last-spot.at-.1);
      // A slow hand creeps on, so only a real stop counts.
      if(still<.8||size===LIVE&&last-moveAt<.6||!bare(points))return null;
      place=spot;return {at:last-still,t:last,id:owner,p:prior,sample:watermark,stir,shake,size,seated};
    }
    function ready(q){
      ({stir,shake,size,seated}=q);second=true;
      begin(q.at,q.id,q.p,null);n=3;clock=last=q.t;prior=q.p;watermark=q.sample;
    }
    reset();
    return {reset,step,away,settled,ready,dropped:()=>putDown()>0};
  }
  // Pointer exercise only. Do not send synthetic hands to the picture.
  function matchPractice(points){
    if(!Array.isArray(points)||points.length<7||points.length>512||
      !points.every(p=>p&&Number.isFinite(p.x)&&p.x>=0&&p.x<=210&&Number.isFinite(p.y)&&p.y>=0&&p.y<=192))return null;
    return recognize(points,false)||read(points);
  }
  // On the start screen, long before a hand is on. A busy page waits at most
  // a few seconds in all, and an idle one does more at a time.
  {
    const DRAWN=10,wait=typeof requestIdleCallback==='function'?f=>requestIdleCallback(f,{timeout:80}):
      typeof document==='undefined'&&typeof process!=='undefined'?null:
      typeof setTimeout==='function'?f=>setTimeout(f,16):null;
    // The first run of any code is slow, so after the paths a finger nobody has
    // draws some of them for this reader alone, a few pictures at a time.
    let runs=0,at=0,t=1,n=0,line=null,hand=null;
    const draw=()=>{
      if(!line){
        if(runs===DRAWN)return false;
        const m=todo[runs*37%todo.length][1],k=runs%2?85:150,u=m.map(([x,y])=>[150+k*x,150+k*y]);
        line=Array.from({length:9},()=>u[0]);
        for(let i=1;i<u.length;i++)for(let q=1;q<=5;q++)line.push([0,1].map(d=>u[i-1][d]+(u[i][d]-u[i-1][d])*q/5));
        for(let i=0;i<14;i++)line.push(u[u.length-1]);
        hand=create({});at=0;runs++;
      }
      const [x,y]=line[at++];
      hand.step(t+=1/15,{id:'none',sample:n+=67,x,y,point:at<line.length-3});
      if(at===line.length)line=null;
      return true;
    };
    const more=left=>{
      let go,some=0;
      do go=stock(12)?draw():true;while(go&&(known.length===todo.length&&++some<6||left?.timeRemaining?.()>8));
      if(go)wait(more);
    };
    wait?.(more);
  }
  // Are all paths made? With true: how many so far.
  const ready=count=>count?known.length:!!todo&&known.length===todo.length;
  return {create,matchPractice,nearest,ready,cost:()=>spent};
});
