// Ribbons, a spell of its own. One band of heavy silk grows from every
// fingertip. It hangs, drags through the air, follows a gesture late and
// falls back into place. Bigger movement lets out more silk.
// Motion only: no canvas, camera, sound, storage or network. RVSpellCast gives
// it fresh hands in 360 x 640 stage points, RVSpellPlay paints what it returns.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellRibbons=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const {min,max,hypot,exp,sin,cos}=Math,real=Number.isFinite;
  const N=20,KEEP=.42,FALL=1.15;
  // Thumb first. The two long fingers carry the wide bands.
  const SHARE=[.66,.96,1.12,1,.76],WIDE=[4.2,7.4,9.6,7.8,5.0],REST=[[-20,-26],[-9,-48],[1,-52],[10,-48],[19,-38]];
  const LONG=172;
  function create(){
    let at=null,groups=[],serial=0;
    function band(side,finger,x,y){
      const b={side,finger,serial:++serial,x:new Float64Array(N),y:new Float64Array(N),ox:new Float64Array(N),oy:new Float64Array(N),vx:0,vy:0,rx:x,ry:y,full:SHARE[finger]*LONG};
      for(let i=0;i<N;i++){b.x[i]=b.ox[i]=x;b.y[i]=b.oy[i]=y+i*.4;}
      return b;
    }
    function step(t,list){
      advance(t);
      // The nearest hand keeps its silk. Labels can swap for a moment.
      const old=groups.filter(g=>!g.free),pairs=[];
      list.forEach((h,i)=>old.forEach(g=>{const d=hypot(h.palm.x-g.x,h.palm.y-g.y)+(h.id===g.side?0:34);if(d<(t-g.seen<.2?210:150))pairs.push([d,i,g]);}));
      pairs.sort((a,b)=>a[0]-b[0]);const took=new Map(),used=new Set();
      for(const [,i,g] of pairs)if(!took.has(i)&&!used.has(g)){took.set(i,g);used.add(g);}
      list.forEach((h,i)=>{
        let g=took.get(i);
        const tips=REST.map((q,f)=>{
          const p=h.tips?.[f]||(f===1?h.tip:null);
          if(p&&real(p.x)&&real(p.y))return {x:p.x,y:p.y,sure:true};
          const o=g?.off?.[f]||{x:q[0],y:q[1]};return {x:h.palm.x+o.x,y:h.palm.y+o.y};
        });
        if(!g){
          const side=h.id==='l'||h.id==='r'?h.id:h.palm.x<180?'l':'r';
          g={side:groups.some(q=>!q.free&&q.side===side)?side==='l'?'r':'l':side,born:t,energy:0,vx:0,vy:0,px:h.palm.x,py:h.palm.y,pt:t,bands:null};
          g.bands=tips.map((p,f)=>band(g.side,f,p.x,p.y));groups.push(g);
        }else{
          // Speed is measured over a short stretch, so it holds at any hand rate.
          const dt=t-g.pt;
          if(dt>.03){const k=min(1,dt/.095),c=v=>max(-1500,min(1500,v));g.vx+=(c((h.palm.x-g.px)/dt)-g.vx)*k;g.vy+=(c((h.palm.y-g.py)/dt)-g.vy)*k;g.px=h.palm.x;g.py=h.palm.y;g.pt=t;}
        }
        g.x=h.palm.x;g.y=h.palm.y;g.seen=t;g.off=tips.map(p=>({x:p.x-g.x,y:p.y-g.y}));g.tips=tips;
      });
      if(groups.length>5)groups=groups.filter(g=>!g.free).concat(groups.filter(g=>g.free).slice(-2));
    }
    function advance(t){
      if(at===null){at=t;return;}
      let gap=t-at;if(!(gap>0))return;
      // A long stall is not a gust. Let go of what is out of date.
      if(gap>1){at=t-1;gap=1;}
      while(at<t-1e-9){const dt=min(1/120,t-at);at+=dt;move(at,dt);}
      groups=groups.filter(g=>!g.free||t-g.free<FALL);
    }
    function move(t,dt){
      for(const g of groups){
        const quiet=t-g.seen;
        if(!g.free&&quiet>KEEP)g.free=t;
        const speed=hypot(g.vx,g.vy);if(quiet>.12){const k=exp(-9*dt);g.vx*=k;g.vy*=k;}
        g.energy+=(min(1,speed/520)-g.energy)*(1-exp(-(speed/520>g.energy?4.2:.85)*dt));
        const age=t-g.born,grow=1-exp(-age*2.1);
        for(const b of g.bands){
          b.full+=(SHARE[b.finger]*LONG*(1+.62*g.energy)-b.full)*(1-exp(-3*dt));
          const len=b.full*grow/(N-1),slip=exp(-(g.free?1.1:1.9)*dt),face=exp(-(g.free?4.2:12.5)*dt);
          if(!g.free){
            const w=48,lead=min(.075,quiet)+2/w,p=g.tips[b.finger];
            const tx=p.x+g.vx*lead*.88,ty=p.y+g.vy*lead*.88;
            b.vx+=((tx-b.rx)*w*w-2*w*b.vx)*dt;b.vy+=((ty-b.ry)*w*w-2*w*b.vy)*dt;b.rx+=b.vx*dt;b.ry+=b.vy*dt;
            b.x[0]=b.rx;b.y[0]=b.ry;
          }
          for(let i=g.free?0:1;i<N;i++){
            // Silk slips along itself and catches the air with its face. That
            // is what leaves the shape of a gesture standing for a moment.
            const s=i/(N-1),q=i<N-1?i+1:i,o=i?i-1:0;
            let ux=b.x[q]-b.x[o],uy=b.y[q]-b.y[o];const ul=hypot(ux,uy)||1;ux/=ul;uy/=ul;
            const wx=b.x[i]-b.ox[i],wy=b.y[i]-b.oy[i],along=(wx*ux+wy*uy),cx=wx-along*ux,cy=wy-along*uy;
            const vx=along*ux*slip+cx*face,vy=along*uy*slip+cy*face;
            b.ox[i]=b.x[i];b.oy[i]=b.y[i];
            // A slow breath of air, different for each finger, opens the fan.
            const air=(105*sin(t*1.15+b.finger*1.9+s*3.1)+70*sin(t*2.3+b.finger*3.7-s*5.2)+(b.finger-2)*70*(g.side==='l'?-1:1))*s;
            b.x[i]+=vx+air*dt*dt;b.y[i]+=vy+(980+260*s)*dt*dt;
          }
          for(let k=0;k<5;k++)for(let i=1;i<N;i++){
            const dx=b.x[i]-b.x[i-1],dy=b.y[i]-b.y[i-1],d=hypot(dx,dy)||1e-6;if(d<=len)continue;
            const q=(d-len)/d,held=i===1&&!g.free;
            // Weight sits toward the tail, so the pull travels down the band.
            const a=held?0:.42,c=held?1:.58;
            b.x[i-1]+=dx*q*a;b.y[i-1]+=dy*q*a;b.x[i]-=dx*q*c;b.y[i]-=dy*q*c;
          }
          // Cloth resists sharp creases.
          for(let i=1;i<N-1;i++){const k=.055;b.x[i]+=((b.x[i-1]+b.x[i+1])*.5-b.x[i])*k;b.y[i]+=((b.y[i-1]+b.y[i+1])*.5-b.y[i])*k;}
        }
      }
    }
    function pause(t){if(real(t))advance(t);for(const g of groups)g.free??=at??0;}
    function hint(){return groups.some(g=>!g.free)?{step:'dance'}:{step:'show'};}
    function picture(t){
      advance(t);const bands=[];
      for(const g of groups)for(const b of g.bands)bands.push({x:b.x,y:b.y,side:g.side,finger:b.finger,serial:b.serial,held:!g.free,full:b.full,
        wide:WIDE[b.finger]*(1+.38*g.energy),energy:g.energy,age:t-g.born,k:g.free?max(0,1-(t-g.free)/FALL):1});
      return {t,bands};
    }
    return {step,pause,picture,hint};
  }
  return Object.freeze({create});
});
