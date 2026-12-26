// Supporting particles for deliberate hand powers. All coordinates are
// logical stage pixels. No camera, audio or input access is needed.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellParticles=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {min,max,sin,cos,PI,floor}=Math,tau=2*PI;
  const real=Number.isFinite,number=(v,d=0)=>real(v)?v:d;
  const unit=(x,d=0)=>max(0,min(1,number(x,d)));
  const frac=x=>x-floor(x);
  const ramp=x=>{x=unit(x);return x*x*(3-2*x);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const flame={rim:'#ff3911',light:'#ff9c20',gold:'#ffe26a',white:'#fffde5',edge:'#8c1714',mist:'#ff5415',blue:false};
  const volt={rim:'#7142fd',light:'#327aff',gold:'#60edff',white:'#f6ffff',edge:'#163799',mist:'#414dff',blue:true};

  function hash(n){
    let k=(n|0)^0x195b9df;
    k=Math.imul(k^(k>>>16),0x45d9f3b);
    k=Math.imul(k^(k>>>16),0x45d9f3b);
    return ((k^(k>>>16))>>>0)/4294967296;
  }
  function noise(x,y){
    const ix=floor(x),iy=floor(y),a=ramp(x-ix),b=ramp(y-iy),s=ix+iy*137;
    return mix(mix(hash(s),hash(s+1),a),mix(hash(s+137),hash(s+138),a),b);
  }
  function fill(c,color){c.fillStyle=color;c.fill();}
  function stroke(c,color,w){c.strokeStyle=color;c.lineWidth=w;c.stroke();}
  function spot(c,x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,tau);fill(c,color);
  }
  function halo(c,x,y,r,color){
    const a=c.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,color+'e5');a.addColorStop(.25,color+'99');
    a.addColorStop(.58,color+'40');a.addColorStop(1,color+'00');
    c.fillStyle=a;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function skew(c,x,y,w,h,a,start,end){
    // Elliptical arc in the local orbital plane.
    c.beginPath();
    if(c.ellipse){c.ellipse(x,y,w,h,a,start,end);return;}
    const n=Math.ceil((end-start)*4);
    for(let i=0;i<=n;i++){
      const t=mix(start,end,n?i/n:0),dx=w*cos(t),dy=h*sin(t);
      c.lineTo(x+dx*cos(a)-dy*sin(a),y+dx*sin(a)+dy*cos(a));
    }
  }
  function fleck(c,x,y,dx,dy,r,color){
    const d=Math.hypot(dx,dy)||1,nx=-dy*r/d,ny=dx*r/d;
    c.beginPath();c.moveTo(x-dx,y-dy);c.lineTo(x+nx,y+ny);
    c.lineTo(x+dx*r/d,y+dy*r/d);c.lineTo(x-nx,y-ny);c.closePath();fill(c,color);
  }
  // Local cached sprites supply smooth emission without canvas shadows
  // or reading any pixels from the caller.
  let tiles=null;
  function prepare(ctx){
    if(tiles!==null)return tiles;
    function make(w,h){
      const canvas=typeof root.OffscreenCanvas==='function'?new root.OffscreenCanvas(w,h):
        (ctx.canvas?.ownerDocument||root.document)?.createElement?.('canvas');
      if(!canvas)return null;
      canvas.width=w;canvas.height=h;
      const c=canvas.getContext('2d',{willReadFrequently:true});
      return c?{canvas,c}:null;
    }
    try{
      const tile=make(276,276);
      if(!tile)return tiles=false;
      return tiles={make,tile};
    }catch(_){return tiles=false;}
  }
  // Heat and cracks follow one shared height field. The base and the
  // outer sparks turn at different rates so the surface stays in motion.
  function field(){
    if(tiles.map)return tiles.map;
    const v=new Uint8ClampedArray(88*88*4);
    for(let y=0;y<88;y++)for(let x=0;x<88;x++){
      const u=(x-43.5)/43.5,w=(y-43.5)/43.5,d=u*u+w*w;
      if(d>=1)continue;
      const i=(y*88+x)*4,z=Math.sqrt(1-d);
      const a=1.71*z,ca=cos(a),sa=sin(a),dx=ca*u-sa*w,dy=sa*u+ca*w;
      const n=noise(dx*3.4+2.1*z,dy*3.7-8*z);
      const m=noise(dx*7.9+n*3,dy*8.8+n*5);
      const vein=max(0,1-12*Math.abs(.74*n+.26*m-.51));
      const edge=max(0,1-4.2*z),glint=max(0,.55*z-.29*u-.59*w);
      const heat=unit(.56*z+.29*n+.17*m+.16*glint+.42*vein+.42*edge-.13*d-.025);
      v[i]=255*heat;v[i+1]=255*vein;v[i+2]=255*edge;v[i+3]=255*unit((1-d)*18);
    }
    return tiles.map=v;
  }
  function texture(p,art){
    const a=tiles.make(88,88),b=tiles.make(88,88);
    if(!a||!b)return;
    if(!a.c.createImageData||!a.c.putImageData){
      halo(a.c,44,44,43,p.light);spot(a.c,44,44,25,p.gold);spot(a.c,44,44,12,p.white);
      art.core=a;return;
    }
    const map=field(),image=a.c.createImageData(88,88),veil=b.c.createImageData(88,88);
    const v=image.data,r=veil.data;
    for(let i=0;i<map.length;i+=4){
      if(!map[i+3])continue;
      const h=map[i]/255,s=h*h,g=s*s,vein=map[i+1]/255,edge=map[i+2]/255;
      r[i]=v[i]=p.blue?24+221*g+12*vein:255*(1-Math.pow(1-h,4));
      r[i+1]=v[i+1]=p.blue?41+215*s:250*s+7*g;
      r[i+2]=v[i+2]=p.blue?163+94*h:10+241*g*g;
      v[i+3]=map[i+3]*(.93+.07*s);
      r[i+3]=map[i+3]*unit(vein*.95+edge*.41+g*.3);
    }
    a.c.putImageData(image,0,0);b.c.putImageData(veil,0,0);
    art.core=a;art.rind=b;
  }
  function brushes(p,orb){
    if(!tiles)return null;
    const key=p.blue?'blue':'red';
    if(!tiles[key]){
      const haze=tiles.make(76,76),spark=tiles.make(32,32);
      if(!haze||!spark)return null;
      halo(haze.c,38,38,38,p.mist);
      halo(spark.c,16,16,16,p.light);halo(spark.c,16,16,9,p.gold);
      spot(spark.c,16,16,2.5,p.white);
      tiles[key]={haze,spark};
    }
    const b=tiles[key];
    if(orb&&!b.core)texture(p,b);
    return b;
  }
  function lamp(c,b,x,y,r,k=1,soft=false){
    if(r<=.05||k<=.003)return;
    const stamp=soft?b.art?.haze:b.art?.spark,a=c.globalAlpha;
    c.globalAlpha=a*min(1,k);
    if(stamp)c.drawImage(stamp.canvas,x-r,y-r,r*2,r*2);
    else halo(c,x,y,r,soft?b.p.mist:b.p.light);
    c.globalAlpha=a;
  }
  function flare(c,b,x,y,r,k=1){
    const a=c.globalAlpha;
    lamp(c,b,x,y,r*1.7,k);c.globalAlpha=a*k;
    fleck(c,x,y,r,0,r*.064,b.p.white);fleck(c,x,y,-r,0,r*.064,b.p.white);
    fleck(c,x,y,0,r*.58,r*.061,b.p.gold);fleck(c,x,y,0,-r*.58,r*.061,b.p.gold);
    c.globalAlpha=a;
  }
  function bulb(c,b,r){
    const {p,art,phase,beat,bass,still}=b;
    const size=r*(1+.032*bass+.04*beat);
    lamp(c,b,0,0,size*2.12,.81+.16*bass,true);
    if(art?.core){
      c.save();
      try{
        c.rotate(.4*phase);
        c.drawImage(art.core.canvas,-size,-size,size*2,size*2);
        if(art.rind&&!still){
          c.rotate(2.87-1.5*phase);c.globalAlpha*=.83;
          c.drawImage(art.rind.canvas,-size,-size,size*2,size*2);
        }
      }finally{c.restore();}
    }else{
      const g=c.createRadialGradient(-2,-2,0,0,0,size);
      g.addColorStop(0,p.white);g.addColorStop(.5,p.gold);g.addColorStop(.84,p.light);
      g.addColorStop(1,p.edge);spot(c,0,0,size,g);
    }
    lamp(c,b,-r*.12,-r*.09,size*.98,.57+.26*beat);
    skew(c,0,0,size*.92,size*.91,.14,3.18,5.18);
    stroke(c,p.gold+'b5',.97);stroke(c,p.white,.43);
    lamp(c,b,-size*.62,-size*.61,size*.45,.88);
  }

  // Keep the stroke attached at both endpoints, with asymmetric kinks
  // and thinner, split leaders growing out of the main channel.
  function ionize(c,p,w,main){
    if(main){
      stroke(c,p.rim+'0c',w*6.1);
      stroke(c,p.rim+'14',w*4.55);
      stroke(c,p.light+'23',w*3.28);
      stroke(c,p.light+'32',w*2.41);
    }
    stroke(c,p.light+'c6',w*1.69);
    stroke(c,p.gold,w*.96);
    stroke(c,p.white,w*.58);
  }
  function branch(c,b,x,y,dx,dy,k,width){
    const h=b.seed+37*k,a=hash(h+193),q=b.phase*(1.1+.51*a);
    const f=(a<.5?-.95:.95)*(1+.24*sin(q));
    const tx=.38+.12*cos(q+k),ty=.47+.08*sin(q);
    const hx=x+dx*tx-.115*dy*f,hy=y+dy*ty+.115*dx*f;
    const bend=(.08+.11*hash(h+63))*f;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+dx*.21+dy*.061*f,y+dy*.19-dx*.061*f);
    c.lineTo(hx,hy);c.lineTo(x+dx*.62+dy*bend,y+dy*.6-dx*bend);
    c.lineTo(x+dx*.71-dy*.058*f,y+dy*.81+dx*.058*f);c.lineTo(x+dx,y+dy);
    ionize(c,b.p,width,false);
    if(!b.still&&a>.36){
      const u=hx+dx*.16-dy*.2*f,v=hy+dy*.16+dx*.22*f;
      c.beginPath();c.moveTo(hx,hy);c.lineTo(u,v);
      c.lineTo(u+dx*.095+dy*.046*f,v+dy*.08-dx*.025*f);
      c.lineTo(hx+dx*.27-dy*.293*f,hy+dy*.27+dx*.293*f);
      stroke(c,b.p.gold+'b4',width*.57);
    }
  }
  function discharge(c,b,L){
    const {p,phase,beat,bass,seed,level,still}=b;
    const count=max(4,min(74,Math.round(L/(still?26:9.6))));
    const amp=min(7+6*level,L*.112)*(still?.57:1),points=[];
    const width=(1.42+1.36*level+.46*bass)*(still?.86:1);
    for(let i=0;i<=count;i++){
      const u=i/count,side=hash(seed+i*67)<.5?-1:1;
      const x=L*(u-1)+(i>0&&i<count?(hash(seed+i*118)-.5)*L/count*.67:0);
      const sway=.51*sin(14*u+phase*.67)+.24*cos(27*u-phase*.87);
      const rough=side*(.4+.47*hash(seed+i*111)+.27*sin(i*11+phase*1.64));
      const y=amp*min(1,u*6,(1-u)*6)*(sway+rough);
      points.push({x,y});
    }
    // The thinner filaments share real attachment points with the main
    // trunk. Soft light and a handful of ion flecks trace individual kinks.
    if(!still&&L>14){
      for(let i=1;i<count;i++){
        const {x,y}=points[i],u=hash(seed+i*81);
        lamp(c,b,x,y,10+6*u+2*bass,.35+.19*beat,true);
        if(u>.5){
          const dx=points[i-1].x-x,dy=points[i-1].y-y;
          const next=points[i+1],s=(u-.75)*18;
          c.beginPath();c.moveTo(x+dx*.81,y+dy*.81);
          c.lineTo(x+dx*.6,y+dy*.42+s);
          c.lineTo(x+1.2,y+s*1.76);
          c.lineTo(next.x,next.y);
          stroke(c,p.gold+'87',.51);
        }
        if(i%2){
          const h=sin(phase*.71+i),d=6+7*u;
          fleck(c,x+3*h,y+h*d,.76,h*1.28,.34,p.gold);
          fleck(c,x+5+h*4,y+h*d+1.6,.93,h*.84,.21,p.white);
        }
      }
    }
    c.beginPath();c.moveTo(-L,0);
    for(let i=1;i<=count;i++)c.lineTo(points[i].x,points[i].y);
    ionize(c,p,width,true);
    if(L>18){
      const branches=still?1:min(10,Math.ceil(L/48)+1);
      for(let k=0;k<branches;k++){
        const q=seed+61*k;
        const i=max(1,min(count-1,floor((k+.36+.32*hash(q))*count/branches)));
        const {x,y}=points[i],s=k%2===0?1:-1;
        const dx=min(10-x,L*.24,21+28*hash(q+2));
        const dy=s*min((L*.2),12+15*hash(q+1)+3*sin(phase+k),39-s*y);
        branch(c,b,x,y,dx,dy,q,.55+.74*level);
        if(!still){
          lamp(c,b,x,y,12+7*beat,.58+.18*cos(phase+k));
          lamp(c,b,x+dx,y+dy,2.7,.69);
        }
      }
    }
    lamp(c,b,-L,0,16,.83,true);
    if(!still)flare(c,b,-L,0,3.8+.9*beat,.86);
    lamp(c,b,0,0,20+12*level,.86,true);
    lamp(c,b,0,0,9+5*level,.98);
    if(!still){
      for(let i=0;i<5;i++){
        const a=phase*.31+i*2.45,d=5+11*hash(seed+i);
        branch(c,b,0,0,d*cos(a),d*sin(a),i,.76);
      }
      flare(c,b,0,0,8+2*beat);
    }else spot(c,0,0,2.2,p.white);
  }

  function orbit(c,b,r,direction,front){
    const {p,phase,beat,still}=b;
    const tilt=direction*(.58+.13*sin(phase*.43)),a=phase*direction;
    const h=r*(.31+.068*sin(a)),w=r*(1.37+.07*beat);
    const start=front?.04:PI+.04,end=start+PI-.08;
    const headAngle=(frac(a/tau))*tau;
    c.save();
    try{
      c.rotate(tilt);
      skew(c,0,0,w,h,0,start,end);
      stroke(c,p.rim+'52',2.3);stroke(c,p.gold+'c6',.61);
      if(!still&&headAngle>=start&&headAngle<=end){
        const x=w*cos(a),y=h*sin(a);
        skew(c,0,0,w,h,0,max(start,headAngle-.78),headAngle);
        stroke(c,p.white,1.05);
        lamp(c,b,x,y,4.2+beat,.96);
      }
    }finally{c.restore();}
  }
  function charge(c,b){
    const {p,phase,beat,level,seed,merged,still}=b;
    const r=(5.1+10.5*level)*(merged?1.23:1);
    if(!still){
      const n=merged?24:15;
      const a=c.globalAlpha;
      for(let i=0;i<n;i++){
        const h=hash(seed+i*313),u=frac(h+phase*.123),aa=11*h+phase*.24+u;
        const d=r*(1.13+.94*(1-u));
        const x=d*cos(aa),y=d*sin(aa),s=sin(PI*u);
        c.globalAlpha=a*s*(.54+.42*level);
        if(i%5===0)lamp(c,b,x,y,2.6+beat,.88);
        fleck(c,x,y,-cos(aa)*s*3.2,-sin(aa)*s*3.2,.29+.4*h,i%3?p.light:p.gold);
      }
      c.globalAlpha=a;
      if(merged||level>.76){
        skew(c,0,0,r*1.49,r*1.49,phase*.21,.43,2.2);stroke(c,p.light+'a0',.83);
        skew(c,0,0,r*1.49,r*1.49,phase*.21,PI+.43,PI+2.2);stroke(c,p.gold+'d9',.67);
      }
    }
    orbit(c,b,r,1,false);
    if(merged)orbit(c,b,r,-1,false);
    if(p.blue){
      const n=still?2:5;
      for(let i=0;i<n;i++){
        const aa=phase*.47+tau*i/n,dx=cos(aa),dy=sin(aa);
        const d=r*(.85+.13*sin(phase+i*3.2));
        branch(c,b,dx*r*.73,dy*r*.73,d*dx-r*.33*dy,d*dy+r*.33*dx,51+i,.71+.47*level);
      }
    }else if(!still){
      // Small tongues curl toward the fist, drawing the charge inwards.
      for(let i=0;i<5;i++){
        const a=tau*i/5+phase*.42,h=.72+.28*sin(phase+i*3.42);
        c.save();
        try{
          c.rotate(a);c.beginPath();c.moveTo(.57*r,.54*r);
          c.bezierCurveTo(r,.32*r,r*.8,-r*.41,r*1.4*h,-r*.83);
          c.bezierCurveTo(r*.86,-r*.56,r*.47,.16*r,.57*r,.54*r);
          fill(c,p.rim+'b3');stroke(c,p.gold+'8a',.36);
        }finally{c.restore();}
      }
    }
    bulb(c,b,r);
    orbit(c,b,r,1,true);
    if(merged)orbit(c,b,r,-1,true);
    if(!still&&(merged||level>.87))flare(c,b,-r*.55,-r*.8,r*.39+.9*beat,.86);
  }

  function wake(c,b,dragon){
    if(b.still)return;
    const {level,seed,phase,p,beat}=b,a=c.globalAlpha;
    const n=dragon?16:21;
    for(let i=0;i<n;i++){
      const h=hash(seed+311*i),u=frac(h+phase*(.11+.048*(i%3)));
      const side=i%2===0?1:-1;
      const x=(dragon?-25:-5)-u*(dragon?43:30+20*level);
      const y=side*((dragon?18:3)+7*u+5*sin(h*31.7+u*3.2)+3*h);
      const s=sin(PI*u),r=(.25+.58*h)*(.67+.37*s);
      c.globalAlpha=a*s;
      if(i%4===0)lamp(c,b,x,y,2+2*level+beat,.8);
      fleck(c,x,y,1+3.6*h,side*(u-.5),r,i%5===0?p.white:i%2===0?p.gold:p.light);
    }
    c.globalAlpha=a;
  }
  function fireball(c,b){
    const {phase,seed,level,beat,still,p}=b;
    const r=6.2+5.6*level;
    wake(c,b,false);
    if(!still){
      lamp(c,b,-r*.81,0,r*1.86,.83,true);
      for(let i=0;i<8;i++){
        const f=hash(seed+i*17),dir=i%2?1:-1,q=phase+i*2.04;
        const x=-r*(1.32+f*1.43+.29*sin(q));
        const y=dir*r*(.18+f*.67+.46*cos(q*.72));
        const start=dir*r*(.26+.62*f);
        c.beginPath();c.moveTo(0,start);
        c.bezierCurveTo(-r,1.51*start,x*.58,y+dir*.62*r,x,y);
        c.bezierCurveTo(.83*x,y+dir*.48*r,-r,start*.18,0,start*.72);
        fill(c,i%3?p.rim+'b6':p.light+'ee');
        stroke(c,p.light+'a1',.55);
        c.beginPath();c.moveTo(0,start*.81);
        c.quadraticCurveTo(-r,start*1.19,x*.79,y+dir*.26*r);
        c.quadraticCurveTo(-r,start*.69,0,start*.43);fill(c,p.gold+'ce');
      }
      // A single curling core bridges the flickering outer tongues.
      const w=r*(.34+.13*sin(phase*.86)),end=-r*(2.22+.26*cos(phase));
      c.beginPath();c.moveTo(0,-.66*r);
      c.bezierCurveTo(-r,-.78*r,-r*1.7,w*1.24,end,-w*.52);
      c.bezierCurveTo(-r*1.89,r*.76,-r,.13*r,0,.76*r);
      const g=c.createLinearGradient?.(end,0,0,0);
      g?.addColorStop(0,p.rim+'3a');g?.addColorStop(.5,p.light+'f3');
      g?.addColorStop(1,p.gold);fill(c,g||p.light+'d6');
      c.beginPath();c.moveTo(0,-.32*r);
      c.bezierCurveTo(-r,-.52*r,-r*1.33,w,-1.86*r,w*.53);
      c.quadraticCurveTo(-1.34*r,.28*r,0,.26*r);
      fill(c,p.gold+'bc');
      lamp(c,b,-r*.85,0,r*.99,.94);
    }
    bulb(c,b,r);
    skew(c,0,0,r*1.12,r*1.1,-.09,-1.25,1.62);
    stroke(c,p.rim+'69',2.71);stroke(c,p.gold,1.08);stroke(c,p.white,.52);
    if(!still)flare(c,b,r*.82,-r*.58,3.5+1.7*beat,.92);
  }

  function burst(c,b,age){
    const {p,level,beat,seed,still}=b;
    const u=age/.52,d=1-Math.pow(1-u,3),a=c.globalAlpha;
    if(still){
      lamp(c,b,0,0,19+10*level,.68,true);
      lamp(c,b,0,0,8+5*level);
      skew(c,0,0,11+3*level,11+3*level,0,0,tau);stroke(c,p.gold,.75);
      return;
    }
    const r=(23+22*level)*d;
    const decay=1-ramp((u-.19)/.59);
    lamp(c,b,0,0,18+23*level+7*beat,.93*decay,true);
    if(r>.1&&decay>.01){
      c.globalAlpha=a*decay;
      skew(c,0,0,r*.78,r,0,0,tau);stroke(c,p.light+'73',2.8);stroke(c,p.gold+'cc',.78);
      skew(c,0,0,r*.81,r*1.05,0,-.9,1.26);stroke(c,p.white,.76);
      c.globalAlpha=a;
    }
    const n=15+floor(10*level);
    for(let i=0;i<n;i++){
      const k=seed+4111*i,h=hash(k),dir=tau*(i+hash(k+11)*.82)/n;
      const dx=cos(dir),dy=sin(dir),m=(.42+.84*h)*r;
      const x=dx*m,y=dy*m+u*u*(p.blue?0:4);
      const s=(.42+.65*h)*(1-u);
      c.globalAlpha=a*(1-ramp((u-.5)/.5));
      if(p.blue&&i%4===0&&u<.72){
        branch(c,b,x*.26,y*.26,x*.74,y*.74,k,.69+.72*s);
      }else{
        const len=min(m,3+13*s);
        fleck(c,x,y,len*dx,len*dy,s*(i%3===0?1.21:.66),i%3?p.light:p.gold);
        fleck(c,x,y,dx*len*.55,dy*len*.55,.38*s,p.white);
      }
      if(i%3===0)lamp(c,b,x,y,1.8+4*s,.88);
    }
    c.globalAlpha=a;
    if(decay>.02){
      const core=(6+8*level)*decay;
      lamp(c,b,0,0,(17+9*level)*(1-u),decay);
      c.globalAlpha=a*decay;
      for(let i=0;i<11;i++){
        const h=hash(seed*113+i),dir=i*tau/11+u*(h-.4)*1.7;
        const dx=cos(dir),dy=sin(dir),amp=(.69+h*.67)*core;
        const ax=dx*amp,ay=dy*amp,tx=-dy*core,ty=dx*core;
        c.beginPath();c.moveTo(.24*tx,.24*ty);
        c.quadraticCurveTo(.61*ax+.28*tx,.61*ay+.28*ty,ax,ay);
        c.quadraticCurveTo(.29*ax-.22*tx,.29*ay-.22*ty,-.22*tx,-.22*ty);
        fill(c,i%2?p.light+'b7':p.gold+'ac');
        fleck(c,ax*.84,ay*.84,ax*.9,ay*.9,core*(.038+.067*h),p.white);
        if(i%2)lamp(c,b,ax*.82,ay*.82,2.6+2.8*h,.88);
      }
      c.globalAlpha=a;
      flare(c,b,0,0,(10+15*level)*(1-u),decay);
      spot(c,0,0,max(.15,core*.23),p.white);
    }
  }

  // Work in a tightly bounded private area, then apply the caller's
  // opacity once to the finished effect. A stripped-down 2D host can
  // paint directly if it has no offscreen surface.
  function composite(ctx,v,angle,alpha,x,y,w,h,fn){
    const fit=tiles&&(w<=138?tiles.tile:(tiles.strip||(tiles.strip=tiles.make(1644,240))));
    ctx.save();
    try{
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha*=alpha;
      ctx.shadowColor='transparent';ctx.shadowBlur=0;
      if('filter' in ctx)ctx.filter='none';
      ctx.lineJoin='round';ctx.lineCap='round';
      ctx.translate(v.x,v.y);ctx.rotate(angle);
      if(!fit){fn(ctx);return;}
      const c=fit.c;
      c.save();
      try{
        c.setTransform(2,0,0,2,-2*x,-2*y);
        // Clear beyond the cropped edge to prevent texture filtering
        // from picking up a previous, larger effect on this surface.
        c.clearRect(x,y,w+1,h+1);
        c.lineJoin='round';c.lineCap='round';
        fn(c);
      }finally{c.restore();}
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(fit.canvas,0,0,w*2,h*2,x,y,w,h);
    }finally{ctx.restore();}
  }
  function draw(ctx,opts){
    if(!ctx||!opts||ctx.globalAlpha===0)return false;
    const p=opts.element==='fire'?flame:opts.element==='lightning'?volt:null;
    const alpha=unit(opts.alpha,1),still=opts.reduced===true;
    if(!p||!alpha)return false;
    const beat=still?0:unit(opts.beat),bass=still?0:unit(opts.bass);
    const t=still?0:max(-1e10,min(1e10,number(opts.t)));
    let painted=false;
    function render(list,kind){
      if(!Array.isArray(list))return;
      for(const v of list){
        if(!v||!real(v.x)||!real(v.y))continue;
        const age=number(v.age),dragon=kind===1&&v.dragon===true;
        if(age<0||(kind===2&&age>=.52)||(dragon&&still))continue;
        const fade=alpha*(kind===1?unit(v.alpha,1):kind===2?
          (1-ramp((age-(still?.1:.36))/(still?.42:.16))):1);
        if(fade<=0)continue;
        const seed=(number(v.seed)*317|0)>>>0;
        const phase=still?0:hash(seed)*tau+t*2.21+min(age,1e10)*(kind===0?2.45:5.72);
        const level=unit(kind===0?v.charge:v.power,.5);
        prepare(ctx);
        const art=brushes(p,kind===0||(kind===1&&!dragon&&!p.blue));
        const b={p,art,beat,bass,still,level,seed,phase,merged:v.merged===true};
        const angle=number(v.angle);
        if(kind===0){
          composite(ctx,v,angle,fade,-48,-48,96,96,c=>charge(c,b));
        }else if(kind===2){
          composite(ctx,v,angle,fade,-66,-66,132,132,c=>burst(c,b,age));
        }else if(dragon){
          composite(ctx,v,angle,fade,-76,-39,82,78,c=>wake(c,b,true));
        }else if(p.blue){
          const dx=v.x-number(v.ox,v.x),dy=v.y-number(v.oy,v.y);
          const L=min(758,Math.hypot(dx,dy)),back=Math.ceil(L)+19;
          composite(ctx,v,L>0?Math.atan2(dy,dx):angle,fade,-back,-60,back+39,120,c=>discharge(c,b,L));
        }else{
          composite(ctx,v,angle,fade,-65,-31,96,62,c=>fireball(c,b));
        }
        painted=true;
      }
    }
    render(opts.hands,0);render(opts.shots,1);render(opts.impacts,2);
    return painted;
  }
  return {draw};
});
