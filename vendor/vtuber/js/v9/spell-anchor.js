// Convert a measured, currently displayed face to the spell layer's
// 360 x 640 portrait coordinates. No stage state, smoothing or edge clamps.
(function(root,make){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=make();
  else if(typeof define==='function'&&define.amd)define([],make);
  else root.RVSpellAnchor=make();
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const finite=Number.isFinite;
  function data(x,eye,faceW,faceH,tilt){
    return faceW>0&&faceH>0&&[x,eye,faceW,faceH,tilt].every(finite)?
      {x,eye,faceW,faceH,tilt}:null;
  }
  function facing(q,R,flip){
    const v=R?.length===9?Number(R[2]):NaN;
    if(q&&finite(v)&&Math.abs(v)<=1.0001)q.yaw=(flip?-1:1)*Math.asin(Math.max(-1,Math.min(1,v)));
    return q;
  }
  // Pupils and face width in the two classic hosts' own 1024 px face art. Their
  // blink areas cover the brows too, so the middle of one is not the pupil.
  const PAINTED={ryo:[[308,475],[660,470],840],melanie:[[297,446],[725,446],900]};
  // Half the distance between the eyes, in hundredths of half a face width.
  function spaced(q,d){
    if(q&&d>0&&finite(d))q.gap=100*d/q.faceW;
    return q;
  }
  function point(p){
    const x=p?.x??p?.[0],y=p?.y??p?.[1];
    return finite(x)&&finite(y)?{x,y}:null;
  }
  // Screen y increases downward. Put the eyes in picture order first so
  // an already mirrored canvas cannot turn a small roll into a half-turn.
  function roll(dx,dy){
    return dx<0?Math.atan2(-dy,-dx):Math.atan2(dy,dx);
  }
  function page(el){
    const w=el?.clientWidth||el?.width,h=el?.clientHeight||el?.height;
    if(!(finite(w)&&finite(h)&&w>0&&h>0))return null;
    return {w,h,k:Math.min(w/360,h/640)};
  }
  function camera(a,el){
    const size=page(el);
    if(!size||!a||a.ok===false)return null;
    const W=a.W??el.width,H=a.H??el.height;
    if(!(W>0&&H>0&&finite(W)&&finite(H)))return null;
    const sx=size.w/W/size.k,sy=size.h/H/size.k;
    const rx=a.rx??1.2*a.unit,ry=a.ry??1.55*a.unit;
    if(!(rx>0&&ry>0&&finite(rx)&&finite(ry)))return null;
    // A glance changes the irises but should not drag the entire plate.
    // Use projected eye sockets, with the two iris centers as a fallback.
    for(const pair of [a.zones,a.iris]){
      const l=point(pair?.[0]),r=point(pair?.[1]);
      if(!l||!r)continue;
      const dx=r.x-l.x,dy=r.y-l.y,d=Math.hypot(dx,dy);
      if(!(d>.13*rx&&d<1.6*rx))continue;
      const along=Math.hypot(dx*sx,dy*sy)/d,up=Math.hypot(dy*sx,dx*sy)/d;
      return facing(spaced(data(180+((l.x+r.x-W)/2)*sx,320+((l.y+r.y-H)/2)*sy,
        2*rx*along,2*ry*up,roll(dx*sx,dy*sy)),d*along),a.R,a.sx<0);
    }
    return null;
  }
  function mask(q,el){
    const size=page(el),R=q?.R;
    if(!size||q?.ok!==true||!finite(q.x)||!finite(q.y)||!finite(q.scale)||q.scale<=0||
      R?.length!==9||!Array.from(R).every(finite))return null;
    // headState() already returns CSS pixels, with the mirror applied to
    // x and row zero of R. Its origin is the midpoint of the neutral eyes.
    const {w,h,k}=size,unit=q.scale/k;
    const tilt=Math.hypot(R[0],R[3])>.2?roll(R[0],-R[3]):
      Math.hypot(R[1],R[4])>.2?Math.atan2(R[1],R[4]):NaN;
    return facing(data(180+(q.x-w/2)/k,320+(q.y-h/2)/k,2.4*unit,3.1*unit,tilt),R,false);
  }
  function measured(eye,crown,chin,left,right,ratio){
    const e=point(eye),u=point(crown),d=point(chin),l=point(left),r=point(right);
    if(!e||!u||!d)return null;
    const dx=u.x-d.x,dy=d.y-u.y,H=Math.hypot(dx,dy);
    if(!(H>0))return null;
    // Prefer the eye line. A crown behind the chin sweeps sideways during
    // yaw. The eye marker and chin are closer to the same depth.
    let tilt;
    if(l&&r&&Math.hypot(l.x-r.x,l.y-r.y)>.055*H)tilt=roll(r.x-l.x,r.y-l.y);
    else if(Math.hypot(e.x-d.x,d.y-e.y)>.15*H)tilt=Math.atan2(e.x-d.x,d.y-e.y);
    else return null;
    const height=.5*(dx*Math.sin(tilt)+dy*Math.cos(tilt));
    return spaced(data(e.x*.5,e.y*.5,ratio*height,height,tilt),l&&r?.5*Math.hypot(l.x-r.x,l.y-r.y):0);
  }
  // Inputs are *unclamped* 720 x 1280 projections from projectHostFocus.
  // RV_Top includes ears and hats, so use only the anatomical crown.
  function rig(eye,crown,chin,leftEye,rightEye){
    return measured(eye,crown,chin,leftEye,rightEye,.78);
  }
  // Call after the painted actor updates its face matrix and the scene
  // updates its transform. Read the existing matrices without mutating them.
  function classic(hero,scene,B,camera=scene?.activeCamera){
    const d=hero?.face?.data,a=hero?.anchor,z=d?.blinkZones,depth=d?.depthRange;
    const matrix=hero?.face?.plugin?.faceMatrix,engine=scene?.getEngine?.();
    if(!matrix?.clone||!a||a.measured===false||!engine||!B?.Vector3||!camera?.viewport||
      !(a.crown>a.eye&&a.eye>a.chin)||!z?.[0]||!z[1]||depth?.length!==2)return null;
    const w=engine.getRenderWidth(),h=engine.getRenderHeight(),v=camera.viewport;
    if(!(w>0&&h>0))return null;
    const span=Math.max(1280,720*h/w),vp={x:v.x,y:1-v.y-v.height,width:v.width,height:v.height};
    const view=scene.getTransformMatrix(),I=B.Matrix.IdentityReadOnly||B.Matrix.Identity(),V=B.Vector3;
    const project=p=>{
      const q=V.Project(p,I,view,vp);
      if(!q||q.z<0||q.z>1||!finite(q.z))return null;
      return point({x:360+(q.x-.5)*span*w/h,y:640+(q.y-.5)*span});
    };
    // Same atlas coordinates and depth convention as avatar.measureFace.
    const inv=matrix.clone().invert(),mid=(depth[0]+depth[1])*.5;
    const crop=(x,y)=>V.TransformCoordinates(new V(x/1024,y/1024,mid),inv);
    const x=(z[0][0]+z[1][0])*.5,y=(z[0][1]+z[1][1])*.5;
    const e=crop(x,y),up=crop(x,y-512);
    const dx=up.x-e.x,dy=up.y-e.y,dz=up.z-e.z,len=Math.hypot(dx,dy,dz);
    if(!(len>0&&finite(len)))return null;
    const sx=hero.holder?.scaling?.x??1,sy=hero.holder?.scaling?.y??1;
    if(!(sx>0&&sy>0))return null;
    const edge=k=>{
      const s=(k-a.eye)*sy/len;
      return project(new V(e.x+s*dx,e.y+s*dy,e.z+s*dz));
    };
    const eye=project(e),chin=edge(a.chin);
    const q=measured(eye,edge(a.crown),chin,
      project(crop(z[0][0],z[0][1])),project(crop(z[1][0],z[1][1])),.795*sx/sy);
    const art=PAINTED[d.id];
    if(q){
      q.chin=.5*Math.hypot(eye.x-chin.x,eye.y-chin.y);
      const far=art&&project(up),iris=art?[art[0],art[1]].map(p=>project(crop(p[0],p[1]))):[];
      if(far&&iris[0]&&iris[1]){
        q.iris=iris.map(p=>({x:.5*p.x,y:.5*p.y})).sort((m,n)=>m.x-n.x);
        q.wide=.5*Math.hypot(far.x-eye.x,far.y-eye.y)*art[2]/512;
      }
    }
    return q;
  }
  // Tracking noise makes a still face breathe a few pixels, and every piece on it with it. Tiny changes are followed
  // slowly, real moves at once. One of these for each camera picture: s(reading, seconds) -> the place to paint.
  function steady(){
    let shown=null,last=-Infinity;
    const glide=(from,to,size,dt,calm,free,slow)=>{
      const u=Math.max(0,Math.min(1,(Math.abs(to-from)/size-calm)/(free-calm)));
      return from+(to-from)*(1-Math.exp(-dt*(slow+(90-slow)*u*u*(3-2*u))));
    };
    return function(q,t){
      const dt=t-last;last=t;
      if(!q){shown=null;return null;}
      if(!shown||!(dt>=0&&dt<.25)||Math.hypot(q.x-shown.x,q.eye-shown.eye)>.6*q.faceW||
        Math.abs(q.faceW/shown.faceW-1)>.4){shown=q;return q;}
      const p=shown,W=q.faceW,o={...q};
      for(const k of ['x','eye'])o[k]=glide(p[k],q[k],W,dt,.025,.065,2.5);
      for(const k of ['faceW','faceH'])o[k]=glide(p[k],q[k],q[k],dt,.03,.10,1.6);
      for(const k of ['tilt','yaw'])if(finite(q[k])&&finite(p[k]))o[k]=glide(p[k],q[k],1,dt,.015,.07,2.5);
      if(finite(q.gap)&&finite(p.gap))o.gap=glide(p.gap,q.gap,q.gap,dt,.03,.10,1.6);
      if(q.iris?.length===2&&p.iris?.length===2)o.iris=q.iris.map((e,i)=>e&&p.iris[i]?{...e,
        x:glide(p.iris[i].x,e.x,W,dt,.008,.035,5),y:glide(p.iris[i].y,e.y,W,dt,.008,.035,5)}:e);
      return shown=o;
    };
  }
  return Object.freeze({steady,camera,mask,rig,classic});
});
