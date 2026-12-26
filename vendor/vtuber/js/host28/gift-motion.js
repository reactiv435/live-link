// Optional costume animation. Billable events live outside this module.
// State is fixed size for a single Rose or an entire streak. Never replay a
// previously counted gift on character load or on re-enabling the switch.
((G)=>{
'use strict';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const fresh=()=>({units:0,queued:0,shape:0,phase:'fill',hold:0,t:-Infinity,
  lift:0,lean:0,vLift:0,vLean:0,impulse:1});
// Exact step of a damped oscillator. The length of a frame can change without
// changing the oscillation or pumping more energy into the movement.
function advance(b,k,v,omega,damp,dt){
  const x=b[k],u=b[v],m=Math.exp(-damp*dt),c=Math.cos(omega*dt),s=Math.sin(omega*dt)/omega;
  let y=m*(x*c+(u+damp*x)*s);
  let w=m*(u*c-(x*(omega*omega+damp*damp)+u*damp)*s);
  if(Math.abs(y)>.965){y=Math.sign(y)*.965;w*=-.18;}
  if(Math.abs(y)<.0002&&Math.abs(w)<.005){y=0;w=0;}
  b[k]=y;b[v]=w;
}
function tick(b,dt,t,elastic){
  if(b.phase==='fill'){
    const n=Math.min(b.queued,20-b.units);
    b.units+=n;b.queued-=n;
    const target=b.units*.05;
    if(n>0&&elastic){
      const kick=Math.min(1,.45+target*.47+Math.min(n-1,5)*.072);
      b.vLift=Math.min(20,Math.max(-5,b.vLift*.45)+kick*19);
      b.vLean=Math.max(-11,Math.min(11,b.vLean*.35+b.impulse*kick*10));
      b.impulse*=-1;
    }
    b.shape+=(target-b.shape)*(-Math.expm1(-dt/.115));
    if(target-b.shape<.006)b.shape=target;
    if(b.units===20&&b.shape>=.992){b.hold=elastic?.42:.34;b.phase='poise';}
  }else if(b.phase==='poise'){
    if((b.hold-=dt)<=0){
      b.t=t;b.units=0;b.phase='settle';
      if(elastic){b.vLift=17;b.vLean=-6;}
    }
  }else{
    const age=t-b.t;b.shape=1-smooth(age/.29);
    if(age>=.92){b.phase='fill';b.shape=0;}
  }
  if(elastic){
    advance(b,'lift','vLift',17.4,4.75,dt);
    advance(b,'lean','vLean',12.6,4.5,dt);
    if(b.shape===0&&b.phase==='settle')b.lift=b.vLift=b.lean=b.vLean=0;
  }
  return b.shape;
}
// One pressure clock for cloth, posture and artwork. Preserve the actual
// impact timestamp through the gap so a queued streak can't erase the tail.
function airAge(b,t){
  if(b.phase==='poise')return -b.hold;
  return Number.isFinite(b.t)&&t>=b.t?t-b.t:-Infinity;
}
// Signed chest pitch in degrees. Draw in, kick, settle past neutral, then
// give the tiny last escape of air a distinctly smaller second response.
function recoil(age){
  if(!Number.isFinite(age)||age<-.32||age>1.58)return 0;
  const pulse=(start,peak,end)=>smooth((age-start)/(peak-start))*(1-smooth((age-peak)/(end-peak)));
  return -1.32*pulse(-.32,-.062,.056)+5.65*pulse(-.008,.098,.335)
    -1.83*pulse(.181,.354,.543)+.66*pulse(.406,.556,.79)
    -.39*pulse(.986,1.085,1.153)+1.19*pulse(1.098,1.19,1.36)-.31*pulse(1.276,1.356,1.58);
}

/* Secondary cloth motion in metres, independent of the size/points counter.
 * Filter the speed of the post-retarget torso, then apply the change of
 * velocity as the base excitation of a damped spring. This also works for
 * reversed phrases and mid-dance blends. No timers or generated beat bob. */
function hem(){
  return {x:0,y:0,valid:false,xs:0,ys:0,lift:0,vLift:0,lean:0,vLean:0,up:0,side:0};
}
function inertia(b,dt,x,y,weight,reduce=false){
  if(reduce||!Number.isFinite(dt)||dt<0||dt>=.095){
    Object.assign(b,hem());return b;
  }
  if(dt<.00015)return b;
  const w=Number.isFinite(weight)?Math.min(1,Math.max(0,weight)):0;
  const moving=w>.001&&Number.isFinite(x)&&Number.isFinite(y);
  let du=0,dv=0;
  if(moving&&b.valid){
    // A seek, origin shift or pose reset is not a kick to the fabric.
    const dx=x-b.x,dy=y-b.y;
    if(dx*dx+dy*dy<Math.pow(.035+2.65*dt,2)){
      const rate=-Math.expm1(-dt/.039);
      const sat=n=>Math.max(-1.8,Math.min(1.8,n));
      du=rate*(sat(dx/dt)-b.xs);
      dv=rate*(sat(dy/dt)-b.ys);
      b.xs+=du;b.ys+=dv;
    }else{b.xs=0;b.ys=0;}
  }else{b.xs=0;b.ys=0;}
  b.valid=moving;
  if(moving){b.x=x;b.y=y;}
  const step=dt*.5;
  const solve=()=>{advance(b,'lift','vLift',20.7,7.85,step);advance(b,'lean','vLean',16.2,6.8,step);};
  solve();
  b.vLift-=w*dv*9.5;b.vLean-=w*du*6.45;
  solve();
  b.up=.34*Math.tanh(b.lift/.34);b.side=.245*Math.tanh(b.lean/.245);
  return b;
}
G.RVGiftMotion={fresh,tick,airAge,recoil,hem,inertia};
})(globalThis);
