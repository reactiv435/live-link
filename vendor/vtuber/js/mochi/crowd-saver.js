// A FULL ROOM ON ANY COMPUTER (Jan 1). Thirty Mochis cost more than the mask, the lights and the world behind the host together:
// about 600 pasted pieces in every picture. Viewers get 30 pictures a second from OBS, so a Mochi that only sits, sways or dances
// is drawn 30 times a second at most, in turns, and only moved in between. All Mochis of one turn share one sheet, and a sheet is
// drawn in one go after the picture is finished, for the next one: a small canvas for each Mochi cost as much as it saved.
// When this computer falls behind (under 27 pictures a second for four seconds) the turns get longer, one step at a time, so the
// host keeps moving and the small viewers give way first. When there is room again the steps are taken back, slowly.
// The tilt and the squash of the dance are put round the small picture, so they stay smooth in every picture.
// Always drawn in full, as before: a Mochi in a hand or a mouth, on the host, thrown, in an act, fading, big, or under a spell.
// Lighter effects (the host's button) starts at the second step: 15 drawings a second. Nothing is announced and nothing is stored. Off: RVCrowdSaver.on=false. Look: RVCrowdSaver.status().
(function(root,make){
  const api=make();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const P=root.MochiPerformance,D=root.MochiDoll;if(!P?.paint||!D?.pose)return;
  const s=api.create({canvas:(w,h)=>{const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;}});
  D.pose=s.doll(D.pose);P.paint=s.picture(P.paint);root.RVCrowdSaver=s;
})(globalThis,function(){
'use strict';
const TURN=[1/30,1/15,1/10,1/7];                     // how long a resting Mochi keeps its drawing, for each step
const K={slow:27,fine:29,look:4,hold:20,most:240,soon:30,few:6,tall:96};
// what one Mochi can reach round its feet, in hundredths of its height. Measured with all 76 items: 122 wide (light strings), 152 tall (the
// Stetson), 12 below; a jump adds up to 45.
const BOX={side:150,up:215,down:30};
const resting=s=>!(s.carried||s.grip>.008||s.bitten!=null||s.seated>.008||s.kind==='enter'||Math.abs(s.jump||0)>45||s.magic||s.stage>0||s.eyes>.012||s.squeeze||s.cord>0||s.emerge)&&s.h<=K.tall;
function create(env){
  let pictures=0,last=null,step=0,span=[],sum=0,sinceStep=0,good=0,hold=K.hold,raised=1e9,ids=0,tried=true,crowd=0,usual=1/30,turns=1,feet=[0,0];
  let calls=[],real=null;const kept=new Map(),sheets=[];
  function pace(t,n){
    const dt=last===null?0:t-last;last=t;if(!(dt>0)||dt>1){span=[];sum=0;return;}      // just opened, hidden or stopped: that says nothing
    span.push(dt);sum+=dt;while(span.length>2&&sum-span[0]>=K.look){sum-=span.shift();}
    sinceStep+=dt;raised+=dt;
    const fps=span.length/sum,full=sum>=K.look*.98;
    if(full&&fps<K.slow){good=0;if(n>=K.few&&step<TURN.length-1&&sinceStep>=K.look){if(raised<K.soon)hold=Math.min(K.most,hold*2);raised=1e9;step++;sinceStep=0;span=[];sum=0;}}
    else if(full&&fps>=K.fine){good+=dt;if(step&&good>=(fps>=52?K.hold:hold)){step--;good=0;sinceStep=0;raised=0;span=[];sum=0;}}
    else if(full)good=0;
    // the usual length of a picture, without the single long ones
    if(pictures%15===0&&span.length>8){const a=span.slice(-31).sort((x,y)=>x-y);usual=a[a.length>>1];}
    const want=clamp(Math.round(TURN[api.light?Math.max(1,step):step]/usual-.15),1,9);if(want!==turns){turns=want;for(const e of kept.values())e.at=-9;sheets.length=Math.min(sheets.length,want);}
  }
  const clamp=(x,a,b)=>x<a?a:x>b?b:x;
  const same=(e,s,hot,calm)=>e.look===s.look&&e.view===s.faceView&&e.mug===s.mug&&e.hot===hot&&e.calm===calm&&Math.abs(s.h/e.tall-1)<.06;
  /** the sheet of this turn, drawn in one go from what the picture just asked for */
  function sheet(){
    const g=pictures%turns,mine=calls.filter(k=>k.e.id%turns===g);calls=[];if(!mine.length)return;
    let w=0,h=0;for(const k of mine){const u=k.s.h/100*k.q;w=Math.max(w,Math.ceil(2*BOX.side*u)+4);h=Math.max(h,Math.ceil((BOX.up+BOX.down)*u)+4);}
    const row=Math.max(1,Math.min(mine.length,Math.floor(2048/w))),W=row*w,H=Math.ceil(mine.length/row)*h;if(H>4096)throw new Error('too big');
    let a=sheets[g];if(!a||a.w<W||a.h<H){const c=env.canvas(Math.ceil(W*1.1),Math.ceil(H*1.1)),x=c.getContext('2d');if(!x)throw new Error('no sheet');a=sheets[g]={c,x,w:c.width,h:c.height};}
    const x=a.x;x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,a.w,a.h);x.lineJoin='round';x.lineCap='round';x.imageSmoothingEnabled=true;x.imageSmoothingQuality='low';
    mine.forEach((k,i)=>{
      const {e,s,q}=k,u=s.h/100*q,cx=i%row*w,cy=Math.floor(i/row)*h,ox=Math.ceil(BOX.side*u)+2,oy=Math.ceil(BOX.up*u)+2;
      // the same place between two dots as on the crowd itself: pasted on whole dots it is the same picture
      const fx=k.even?k.X-Math.round(k.X):0,fy=k.even?k.Y-Math.round(k.Y):0;
      x.setTransform(q,0,0,q,cx+ox+fx-q*s.x,cy+oy+fy-q*s.y);x.globalAlpha=1;
      real(x,k.art,s,k.rig,k.hot,1,k.calm);
      Object.assign(e,{at:pictures,a,even:k.even,q,cx,cy,w,h,ox,oy,fx,fy,look:s.look,view:s.faceView,mug:s.mug,hot:k.hot,calm:k.calm,tall:s.h});
    });
  }
  const api={on:true,light:false,
    picture:paint=>function(c,art,state){
      pictures++;calls=[];if(Number.isFinite(state?.t))pace(state.t,state.people?.length||0);
      crowd=0;const r=paint.apply(this,arguments);
      if(calls.length)try{sheet();}catch{tried=false;calls=[];kept.clear();sheets.length=0;}
      if(pictures%90===0)for(const [p,e] of kept)if(pictures-e.seen>60)kept.delete(p);
      return r;
    },
    doll:pose=>{real=pose;return function(c,art,s,rig,hot,opacity,calm){
      const whole=()=>pose.apply(this,arguments);
      if(turns<2||!api.on||!tried||c?.canvas?.id!=='rv-mochi-crowd'||!s?.p||!(opacity>.995)||!resting(s))return whole();
      let m;try{m=c.getTransform();}catch{return whole();}
      const even=!m.b&&!m.c&&m.a>0&&m.a===m.d,q=even?m.a:1.25*Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));      // tilted: a little finer, so the second pasting stays sharp
      const X=m.a*s.x+m.c*s.y+m.e,Y=m.b*s.x+m.d*s.y+m.f;if(!(q>0&&q<8)||!Number.isFinite(X+Y+s.h))return whole();
      hot=!!hot;calm=!!calm;
      let e=kept.get(s.p);if(!e)kept.set(s.p,e={id:ids++,at:-9,seen:-9});
      calls.push({e,art,s,rig,hot,calm,q,even,X,Y});const ran=e.seen===pictures-1;e.seen=pictures;
      if(!ran||pictures-e.at>2*turns||e.even!==even||!same(e,s,hot,calm))return whole();       // new, changed or back from an act: itself, until its turn has come
      crowd++;feet=[e.ox,e.oy];c.save();c.globalAlpha=opacity;
      if(even&&s.h===e.tall){c.setTransform(1,0,0,1,0,0);c.drawImage(e.a.c,e.cx,e.cy,e.w,e.h,Math.round(X-e.fx)-e.ox,Math.round(Y-e.fy)-e.oy,e.w,e.h);}
      else{const k=s.h/e.tall/e.q;c.setTransform(m.a*k,m.b*k,m.c*k,m.d*k,X,Y);c.drawImage(e.a.c,e.cx,e.cy,e.w,e.h,-e.ox,-e.oy,e.w,e.h);}
      c.restore();
    };},
    status:()=>({on:api.on&&tried,light:api.light,wait:step,turns,kept:kept.size,resting:crowd,feet,sheets:sheets.filter(Boolean).map(a=>a.w+'x'+a.h),fps:span.length>5?Math.round(span.length/sum):0})};
  return api;
}
return{create,TURN,K,BOX};
});
