// Face Cam's 3D expression pieces: hearts, stars, "HA", "!", "?", horns, a shock
// ring and slime. Modelled in next-spells/forge, packed in face.bin.
// It only paints. When to play stays with rv28-camera, face-extras and
// camera-reactions. Every call answers false until the art is ready, so the
// drawn version shows instead.
(function(root){
  'use strict';
  const {sin,cos,min,max,abs,floor,round,exp,hypot}=Math,sat=x=>x>0?x<1?x:1:0,ease=x=>(x=sat(x),x*x*(3-2*x)),ok=Number.isFinite;
  let art=null,asked=false;
  function warm(){
    if(asked)return;asked=true;
    if(typeof root.fetch!=='function'||typeof root.createImageBitmap!=='function')return;
    root.fetch('/assets/v9/spells/face.bin').then(r=>{if(!r.ok)throw Error(String(r.status));return r.arrayBuffer();}).then(async b=>{
      const v=new DataView(b);if(v.getUint32(0,true)!==0x31535652)throw Error('pack');
      const n=v.getUint32(4,true),meta=JSON.parse(new TextDecoder().decode(new Uint8Array(b,8,n))),out={};
      const one=async p=>p&&{...p,image:await root.createImageBitmap(new root.Blob([new Uint8Array(b,8+n+p.o,p.n)],{type:'image/webp'}))};
      for(const k of Object.keys(meta))if(Array.isArray(meta[k]))out[k]=await Promise.all(meta[k].map(async q=>({art:await one(q.art),glow:await one(q.glow)})));
      art=out;
    }).catch(()=>{/* the drawn versions stay */});
  }
  // k is the size of one hundredth of a face-width unit. light 0 to 1.
  function part(c,name,i,x,y,k,turn=0,alpha=1,light=.6){
    warm();const set=art?.[name];if(!set||![x,y,k,turn,alpha].every(ok))return false;
    if(alpha<.01||abs(k)<1e-5)return true;
    const q=set[((round(i)%set.length)+set.length)%set.length],a=c.globalAlpha,op=c.globalCompositeOperation;
    c.save();c.translate(x,y);if(turn)c.rotate(turn);c.scale(k,k);c.globalAlpha=a*sat(alpha);
    c.drawImage(q.art.image,q.art.x,q.art.y,q.art.w,q.art.h);
    if(q.glow&&light>.01){c.globalCompositeOperation='lighter';c.globalAlpha=a*sat(alpha*light);c.drawImage(q.glow.image,q.glow.x,q.glow.y,q.glow.w,q.glow.h);c.globalCompositeOperation=op||'source-over';}
    c.restore();return true;
  }
  // A small gold glint with four points and a soft middle. No picture and no gradient: two fills.
  function spark(c,x,y,r,turn,alpha){
    if(![x,y,r,turn,alpha].every(ok)||r<.4||alpha<.01)return;
    const a=c.globalAlpha,op=c.globalCompositeOperation;c.save();c.translate(x,y);c.rotate(turn);c.globalCompositeOperation='lighter';
    for(const [k,w,ink,s] of [[1,.20,'#e08a1c',.75],[.62,.17,'#fff0b8',1]]){
      c.globalAlpha=a*sat(alpha*s);c.fillStyle=ink;c.beginPath();
      for(let i=0;i<8;i++){const q=i%2?r*k*w:r*k,z=i*Math.PI/4;if(i)c.lineTo(q*cos(z),q*sin(z));else c.moveTo(q,0);}
      c.closePath();c.fill();
    }
    c.globalCompositeOperation=op||'source-over';c.restore();
  }
  const pop=a=>ease(a/.15)*(1+.34*sin(a*21)*exp(-a*6.5));
  // Keep a piece beside the face and on the picture. In a close-up it moves
  // above the brows instead of over the eyes.
  function spot(b,x,y,r){
    const s=x<0?-1:1,room=(s<0?b.left:b.right)-r;let ax=min(abs(x),max(.05,room));
    if(ax<.60+r)y=min(y,-.62-r);
    return [s*ax,max(y,-b.up+r)];
  }
  // Everything below is drawn around the middle of the eyes, level with them.
  // b: u = px between the outer eye corners, sc = px per hundredth of a face,
  // left/right/up = free picture in u.
  const acts={
    laugh(c,t,b){
      const u=b.u,L=2.1;
      for(const [i,x,y,w] of [[0,1.12,-.34,.86],[1,-1.12,-.62,1.0],[2,.90,-1.24,1.2]]){
        const a=t-.27*i;if(a<=0)continue;
        const [px,py]=spot(b,x,y,w*.5),out=ease((L-t-.05*(2-i))/.24),k=pop(a)*(.75+.25*out)*(1+.07*abs(sin(a*10.5)));
        for(let j=0;j<3;j++){const p=a/.62;if(p<1)part(c,'star',a*22+j*5,(px+Math.sign(px)*(.18+.16*j)*ease(p)*1.3)*u,(py-.30*sin(p*3.1)+(j-1)*.24*p)*u,u*.0017*sin(p*3.1416),0,out,.5);}
        part(c,'ha',4+3.4*sin(a*6.2+i*2),px*u,(py-.05*abs(sin(a*10.5)))*u,u*w/200*k,.13*sin(a*8+i)+(px>0?.09:-.09),out,.4);
      }
    },
    shock(c,t,b){
      const u=b.u,L=1.7,out=ease((L-t)/.32),k=.50+.44*ease(t/.13)+.16*sin(sat(t/.4)*3.1416)*exp(-t*2)+.05*t+.45*(1-out);
      part(c,'burst',0,0,0,b.sc*k,.03*sin(t*46)*exp(-t*4),ease(t/.07)*out,.35+1.1*exp(-t*4));
      for(const [i,x,y,h] of [[0,1.02,-.62,.86],[1,-1.0,-.86,.66]]){
        const a=t-.07-.12*i;if(a<=0)continue;const [px,py]=spot(b,x,y,h*.36);
        part(c,'bang',4+3.6*sin(a*7+i*2),px*u,(py-.10*sin(sat(a/.3)*3.1416))*u,u*h/150*pop(a),(px>0?.16:-.16)+.10*sin(a*30)*exp(-a*5),out,.4);
      }
    },
    glee(c,t,b){
      const u=b.u;
      for(let i=0;i<12;i++){
        const a=t-.075*i,L=1.15+.05*(i%4);if(a<=0||a>=L)continue;
        const s=i%2?1:-1,p=a/L,v=.42+.17*((i*7)%5)/4,x=s*(.66+v*p),y=.30-(1.55+.10*(i%3))*p+.62*p*p;
        const room=(s<0?b.left:b.right)-.06;if(abs(x)>room)continue;
        part(c,i%3===1?'star':'love',a*13+i*3,x*u,y*u,u*(i%3===1?.0036:.0044)*(.8+.35*((i*5)%4)/3)*sin(Math.PI*p**.55),s*.3*sin(a*4+i),ease((L-a)/.25),i%3===1?.55:.10);
      }
    },
    // Full cheeks let go: hearts leave both cheeks, with small gold sparks between them.
    puff(c,t,b){
      const u=b.u;
      for(const s of [-1,1]){
        for(let i=0;i<9;i++){
          const a=t-.03-.045*i,L=.62+.05*(i%4);if(a<=0||a>=L)continue;
          const p=a/L,o=1-(1-p)**2,turn=-.95+.21*((i*4)%9),x=s*(.56+(.42+.62*((i*5)%7)/6)*o*cos(turn)),y=.40+.95*o*sin(turn)+.30*p*p;
          if(abs(x)<=(s<0?b.left:b.right)-.04)spark(c,x*u,y*u,u*(.045+.035*((i*3)%5)/4)*sin(Math.PI*p**.6),a*5+i,ease((L-a)/.2));
        }
        for(let i=0;i<5;i++){
          const a=t-.05-.10*i,L=1.1+.06*(i%3);if(a<=0||a>=L)continue;
          const p=a/L,o=1-(1-p)**3,turn=-.80+.36*((i*2)%5),x=s*(.54+(.62+.30*((i*3)%4)/3)*o*cos(turn)),y=.40+.85*o*sin(turn)-.34*p*p;
          if(abs(x)>(s<0?b.left:b.right)-.14)continue;
          part(c,'heart',1.4+1.1*sin(a*5+i),x*u,y*u,u*.0034*(.62+.38*((i*3)%5)/4)*(.35+.65*ease(a/.3))*pop(a),s*(.10+.16*sin(a*5+i)),ease((L-a)/.3),.55);
        }
      }
    },
    wink(c,t,b){
      const s=b.side,u=b.u,p=sat(t/1.25),x=s*min(.70+.52*ease(p),max(.66,(s<0?b.left:b.right)-.2)),y=-.03-.98*p+.10*sin(p*7);
      for(let j=1;j<5;j++){const q=p-.085*j;if(q>0&&q<.8)part(c,j%2?'love':'star',t*18+j*4,(s*(.70+.50*ease(q))+.05*sin(j*9+t*6))*u,(-.03-.96*q+.05*cos(j*7))*u,u*.0025*sin(q/.8*3.1416),0,1,j%2?.1:.7);}
      part(c,'heart',.8+1.6*sin(t*5),x*u,y*u,u*.0062*pop(t)*(1+.10*sin(t*15)),s*.18,ease((1-p)/.22),.7);
    },
    sour(c,t,b){
      const u=b.u;
      for(let i=0;i<8;i++){
        const a=t-.13*(i>>1)-.05*(i%2),L=1.0;if(a<=0||a>=L)continue;
        const s=i%2?1:-1,hang=ease(a/.34),f=max(0,a-.34)/.66,x=s*(.72+.115*((i>>1)%3)),y=-.62+.12*((i>>1)%3)+1.75*f*f;
        if(abs(x)>(s<0?b.left:b.right))continue;
        c.save();c.translate(x*u,y*u);c.scale(1-.22*f,1+.42*f);part(c,'drop',0,0,0,u*.0052*(.7+.3*((i*3)%4)/3)*hang,.05*sin(a*17+i)*(1-f),ease((L-a)/.16),.18);c.restore();
      }
    }
  };
  function cue(c,kind,t,b){warm();if(!art||!acts[kind]||!(b?.u>0)||!ok(t))return false;
    if(kind==='shock'){gasp.since=seen;gasp.held=true;} // the big gasp was the mark for this face
    acts[kind](c,t,b);return true;}
  // Mochi's hatch. The leaves swing out, the guest rises past the ring, waves
  // and drops back. "guest" paints Mochi with its feet at (0, y).
  function hatch(c,t,b,guest){
    warm();if(!art||!(b?.u>0)||!ok(t))return false;
    const u=b.u,k=u*.0080,cy=max(-.76,-b.up+.50)*u,grow=ease(t/.28)*ease((3.55-t)/.3),open=ease((t-.32)/.42)*ease((3.30-t)/.36),up=ease((t-.55)/.38)*ease((3.02-t)/.30);
    if(grow<.01)return true;
    c.save();c.translate(0,cy);c.scale(grow*(1+.10*sin(t*20)*exp(-t*7)),grow);c.rotate(.02*sin(t*31)*exp(-abs(t-.36)*7));
    part(c,'port',0,0,0,k,0,1,.55+.35*open);
    // Behind the front of the ring, but free to stick out above it.
    c.save();c.beginPath();c.arc(0,0,41.5*k,0,Math.PI);c.lineTo(-41.5*k,-150*k);c.lineTo(41.5*k,-150*k);c.closePath();c.clip();
    if(up>.01)guest?.((38+82*(1-up))*k,106*k);c.restore();
    part(c,'door',11*open,0,0,k,0,1,.5);
    const a=t-1.0;if(a>0)part(c,'hi',4+3.4*sin(a*5.5),84*k,-70*k,u*.0056*pop(a)*ease((2.0-a)/.18),.12+.06*sin(a*9),1,.4);
    c.restore();return true;
  }
  // The small ones, straight from the measured face. A warm smile sends up a few
  // hearts, at most once in twelve seconds. A raised, open look pops one "!".
  const mark=wait=>({since:-1,at:-100,wait,held:false}),smile=mark(12),gasp=mark(6);let seen=-1;
  function step(m,now,on,hold){
    if(m.at>now)m.at=-100;
    if(!on){m.since=-1;m.held=false;}else{if(m.since<0)m.since=now;if(art&&!m.held&&now-m.since>=hold&&now-m.at>=m.wait){m.at=now;m.held=m!==smile;}}
    return now-m.at;
  }
  function aside(c,now,energy,b){
    warm();if(now<seen-1)smile.at=gasp.at=-100;seen=now;
    const joy=energy?.joy||0,wow=energy?.wow||0,t=step(smile,now,joy>.52,.4),q=step(gasp,now,wow>.42,.10);if(!art||!(b?.u>0))return false;
    if(t>=0&&t<2.2)for(let i=0;i<5;i++){
      const a=t-.16*i,L=1.45;if(a<=0||a>=L)continue;const s=i%2?1:-1,p=a/L,x=s*(.72+.08*(i%3)+.06*sin(a*5+i)),room=(s<0?b.left:b.right)-.1;if(abs(x)>room)continue;
      part(c,'love',a*9+i*3,x*b.u,(.36-1.15*p)*b.u,b.u*.0042*(.75+.3*(i%3)/2)*sin(Math.PI*p**.6),s*.2*sin(a*4),ease((L-a)/.3),.10);
    }
    if(q>=0&&q<1.15){const [x,y]=spot(b,.98,-.66,.32);part(c,'bang',4+3.4*sin(q*7),x*b.u,(y-.10*sin(sat(q/.3)*3.1416))*b.u,b.u*.0058*pop(q),.16+.10*sin(q*30)*exp(-q*5),ease((1.15-q)/.2),.45);}
    return true;
  }
  function reset(){smile.since=gasp.since=-1;gasp.held=false;}
  root.RVFaceProps=Object.freeze({warm,part,cue,hatch,aside,reset,art:()=>!!art,ready:()=>!!art&&!root.RVFaceGlass?.warming?.()});
})(typeof window==='object'?window:globalThis);
