// Draw in the same 720 x 1280 coordinates as the song and gift cards.
// Rectangles from the sign and the optional web overlay are in 1080 x 1920.
(function(root){
  'use strict';
  const W=153,H=45,TAU=2*Math.PI;
  // 19 Dec sweep 2 (E3): the clock's top line. 147 put the chip on TikTok's header edge (~12 %, y 154) and over our
  // waveform strip (js/v9/stage-wave.js y 160-192). 198 = under the strip (js/v9/song-hype.js TOP_BAND).
  const TOP=198;
  const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
  const curve=x=>(x=clamp(x),x*x*(3-2*x));
  const intersect=(p,q,m=6)=>!!p&&!!q&&p.x+p.w+m>q.x&&p.y+p.h+m>q.y&&p.x<q.x+q.w+m&&p.y<q.y+q.h+m;
  const unpack=b=>b&&b.w>0&&b.h>0?{x:b.x/1.5,y:b.y/1.5,w:b.w/1.5,h:b.h/1.5}:null;
  function face(h){
    if(!h||!Number.isFinite(h.x)||!Number.isFinite(h.eye))return null;
    const w=Math.max(45,(h.faceW||90)*.8),z=Math.max(48,h.faceH||125);
    return {x:h.x-w-8,y:h.eye-z*.72-9,w:2*w+16,h:z*1.74+18};
  }
  function point(x,y){
    return {x:Math.round(clamp(x,10,710-W)),y:Math.round(clamp(y,8,1272-H)),w:W,h:H};
  }
  function manual(u,v){return point(u*720-W/2,v*1280-H/2)}
  function risky(box){return !box||box.x<23||box.y<TOP||box.x+box.w>617||box.y+box.h>762}
  function reserve(o){
    return [unpack(o.sign),unpack(o.overlay),face(o.head),o.copy,o.panel,...(o.extra||[])].filter(Boolean);
  }
  function positions(s,o){
    // Filter fixed obstacles once. A tracking update need only compare
    // this compact list with the current face.
    const sign=unpack(o.sign),taken=reserve({...o,head:null});
    const fine=b=>!taken.some(p=>intersect(b,p));
    // A hand-placed clock returns to its exact spot after a temporary
    // conflict. Its warning is private. Never put a clock on the eyes.
    const preferred=s.position==='custom'?manual(s.x,s.y):null;
    const a=sign||{x:188,y:105,w:315,h:86};
    const top=clamp(a.y+a.h-H,TOP,711),x=clamp(a.x+(a.w-W)/2,25,615-W);
    const l=point(clamp(a.x-W-9,25,615-W),top),r=point(clamp(a.x+a.w+9,25,615-W),top);
    const middle=point(x,clamp(a.y+a.h+8,TOP,711));
    const left=point(25,TOP),right=point(615-W,TOP);
    const candidates=s.position==='right'?[r,right,l,middle]:s.position==='left'?[l,left,r,middle]:
      s.position==='below'?[middle,l,r]:[l,r,middle];
    candidates.push(left,right,point(x,a.y-H-9));
    for(const y of [Math.max(TOP,a.y+a.h+10),202,257,319,391,459,524,591,660,711]){
      candidates.push(point(25,y),point(615-W,y),point(236,y));
    }
    const unique=new Set(),ok=[];
    if(preferred)candidates.unshift(preferred);
    for(const b of candidates){
      const id=b.y*720+b.x;
      if(unique.has(id)||(b!==preferred&&risky(b))||!fine(b))continue;
      unique.add(id);ok.push(b);
    }
    return ok;
  }
  function choose(list,head,last=null){
    if(!list.length)return null;
    const block=face(head);
    if(!block)return list[0];
    // Give way immediately. Require a little more clearance to move
    // back, so a host near the edge cannot flicker between two slots.
    const hold=last&&!intersect(last,block);
    for(const b of list){
      if(hold&&b===last)return b;
      if(!intersect(b,block,hold?17:6))return b;
    }
    return null;
  }
  function where(s,o){return choose(positions(s,o),o.head)}
  function rectPoint(g,x,y,w,h,cut){
    g.beginPath();g.moveTo(x+cut,y);g.lineTo(x+w,y);g.lineTo(x+w,y+h-cut);
    g.lineTo(x+w-cut,y+h);g.lineTo(x,y+h);g.lineTo(x,y+cut);g.closePath();
  }
  function plate(g,s,b,ms,elapsed=-1,p=root.RVColours.paint(root.RVColours.panels())){
    if(!b)return;
    const pause=s.state==='paused',finish=elapsed>=0,won=elapsed>.36;
    const [name,hot,edge,milk,base,raised,line]=p,gold='#ffce69';
    const primary=finish?gold:hot,second=finish?hot:edge;
    g.save();
    g.translate(b.x,b.y);g.scale(b.w/W,b.h/H);
    if(finish)g.globalAlpha*=curve((5.25-elapsed)/.65);
    const metal=g.createLinearGradient(0,H,W,0);
    for(const [x,col] of [[0,primary],[.21,milk],[.54,line],[.84,second],[1,primary]])metal.addColorStop(x,col);
    const shell=g.createLinearGradient(0,0,9,H);shell.addColorStop(0,raised+'fc');shell.addColorStop(1,base+'fa');
    rectPoint(g,0,3,W,H,8);g.fillStyle='#02000488';g.fill();
    rectPoint(g,0,0,W,H,8);g.fillStyle=shell;g.fill();g.lineWidth=1.5;g.strokeStyle=metal;g.stroke();
    g.save();g.clip();
    g.fillStyle=primary;g.fillRect(4,0,27,2.5);
    const ratio=finish?1:clamp(1-ms/s.duration);
    g.fillStyle=line;g.fillRect(7,H-6,W-18,2.6);
    g.fillStyle=primary;g.fillRect(7,H-6,(W-18)*ratio,2.6);
    if(finish&&elapsed<1.2){
      const x=-30+213*curve(elapsed/1.2);
      const sweep=g.createLinearGradient(x-50,0,x+28,18);
      sweep.addColorStop(0,primary+'00');sweep.addColorStop(.52,milk+'43');sweep.addColorStop(1,primary+'00');
      g.fillStyle=sweep;g.fillRect(0,0,W,H);
    }
    g.restore();
    g.save();g.translate(19,20);g.strokeStyle=primary;g.lineWidth=1.85;
    g.beginPath();g.arc(0,0,10,0,TAU);g.stroke();
    g.fillStyle=pause?milk:primary;
    if(pause){g.fillRect(-4.6,-4.9,3.1,9.8);g.fillRect(1.5,-4.9,3.1,9.8)}
    else if(won){
      g.beginPath();
      for(let i=0;i<10;i++){
        const a=(i/10-.25)*TAU,q=i%2?3.35:7.7;
        g.lineTo(Math.cos(a)*q,Math.sin(a)*q);
      }
      g.closePath();g.fill();
    }else{
      g.beginPath();g.moveTo(-.1,-6.9);g.lineTo(0,.3);g.lineTo(5.1,2.9);
      g.strokeStyle=milk;g.lineCap='round';g.stroke();
      g.fillRect(-2.9,-13.6,5.8,2.1);
    }
    g.restore();
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=won?gold:'#fffdf9';
    if(won){
      g.font='700 21px RVLabel,"Segoe UI",sans-serif';
      g.fillText('WE DID IT!',90,21,112);
    }else{
      // Draw centered digits in fixed cells so the clock never jitters.
      const digits=root.RVStreamTime.label(ms);
      g.font='700 25px RVNumber,Bahnschrift,monospace';
      let x=34;
      for(const digit of digits){
        const sep=digit===':',d=sep?8:15.9;
        g.fillStyle=sep?second:'#fffdf9';g.fillText(digit,x+d*.5,21.7,d+.4);x+=d;
      }
    }
    g.restore();
  }
  // Two volleys. Their flights slow in the air, then the turning foil
  // shows its narrow edge on the way down. No screen flash or camera shake.
  const noise=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a)};
  const pieces=Array.from({length:126},(_,i)=>{
    const j=i*13,z=.45+noise(j)*.70;
    return {side:i%2?1:-1,delay:noise(j+1)*.27+(i>72?.42:0),lift:675+noise(j+2)*515,
      depth:z,vx:18+noise(j+3)*411,spin:(5+noise(j+4)*11)*(i%3?-1:1),a:noise(j+5)*TAU,
      y:568+noise(j+6)*188,w:(3+noise(j+7)*5)*z,h:(7+noise(j+8)*15)*z,
      type:(i+Math.floor(i/9))%6,stream:i%11===0,star:i%9===1,gravity:755+noise(j+9)*389};
  }).sort((a,b)=>a.depth-b.depth);
  function festoon(g,t,o,box,p=root.RVColours.paint(root.RVColours.panels())){
    if(t<0||t>=4.1)return;
    const reserved=reserve(o);if(box)reserved.push(box);
    const colors=['#f6a437',p[1],'#ffde88',p[2],'#ffcb55',p[1]];
    g.save();g.beginPath();g.rect(20,110,601,745);g.clip();g.lineCap='round';
    const base=g.globalAlpha;
    for(const z of pieces){
      const u=t-z.delay;if(u<0||u>3.65)continue;
      const d=(1-Math.exp(-1.29*u))/1.29,q=z.a+z.spin*u;
      const x=320+z.side*(307-z.vx*d)+16*Math.sin(z.a+5.7*u)*u;
      const y=z.y-z.lift*d+z.gravity*(u-d)/1.29+13*Math.cos(q*.63)*u;
      if(y<115||y>850||x<18||x>625)continue;
      const margin=z.stream?44:15;
      if(reserved.some(r=>x>=r.x-margin&&x<=r.x+r.w+margin&&y>=r.y-margin&&y<=r.y+r.h+margin))continue;
      g.globalAlpha=base*curve(u/.1)*curve((3.62-u)/.71)*curve((850-y)/145)*curve((y-115)/96)*curve((625-x)/36)*curve((x-18)/35);
      const k=colors[z.type],glint=.5+.5*Math.cos(q);
      g.save();g.translate(x,y);g.rotate(z.a+u*z.spin*.27);
      if(z.star){
        // Glints on the turning foil stay local to the burst.
        const r=z.w*(.8+glint*.62);
        g.scale(.87,1.12);
        g.beginPath();g.moveTo(0,-r);
        g.quadraticCurveTo(.07*r,-.08*r,r,0);g.quadraticCurveTo(.07*r,.08*r,0,r);
        g.quadraticCurveTo(-.07*r,.08*r,-r,0);g.quadraticCurveTo(-.07*r,-.08*r,0,-r);g.closePath();
        g.fillStyle=glint>.65?'#fff4ca':k;g.fill();
      }else if(z.stream){
        g.rotate(.23*Math.sin(q));
        g.beginPath();g.moveTo(0,-28*z.depth);g.bezierCurveTo(Math.sin(q)*20,-17,-16,-2,0,8);
        g.quadraticCurveTo(15,19,0,31*z.depth);g.strokeStyle=k;g.lineWidth=z.w*.73;g.stroke();
        g.strokeStyle='#ffffff91';g.lineWidth=.9;g.stroke();
      }else{
        const w=z.w*(.13+.87*Math.abs(Math.cos(q))),h=z.h*(.69+.31*Math.abs(Math.sin(q*.63)));
        g.transform(1,0,.27*Math.sin(q),1,0,0);g.fillStyle=k;g.fillRect(-w/2,-h/2,w,h);
        g.fillStyle=glint>.45?'#fffee6a8':'#2a0c2359';g.beginPath();g.moveTo(-w/2,-h/2);g.lineTo(w/2,-h/2);g.lineTo(w/2,-h*.17);g.lineTo(-w/2,h*.08);g.fill();
      }
      g.restore();
    }
    g.restore();
  }
  root.RVTimerArt=Object.freeze({W,H,where,positions,choose,manual,risky,intersect,face,plate,festoon});
})(globalThis);
