// What a power does to the host: lit eyes, a costume, a suit. Painted from the
// measured face only. No camera pixels, timers, storage or hand decisions.
// Units: the eye line is the origin, a face is 200 wide and 250 tall.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellWear=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,PI,min,max,abs,floor}=Math,tau=PI*2,ok=Number.isFinite;
  const unit=x=>x>0?x<1?x:1:0,ss=(a,b,x)=>{x=unit((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}
  const KINDS=['fire','lightning','void','star','mech'];
  const grad=(g,a)=>{for(let i=0;i<a.length;i+=2)g.addColorStop(a[i],a[i+1]);return g;};
  const halo=(c,x,y,r,a)=>{c.fillStyle=grad(c.createRadialGradient(x,y,0,x,y,r),a);c.fillRect(x-r,y-r,r*2,r*2);};
  function shape(c,p,fill,edge,w){
    c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=w||1;c.stroke();}
  }
  const wire=(c,p,col,w)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.strokeStyle=col;c.lineWidth=w;c.stroke();};

  // --- eyes -------------------------------------------------------------
  const EYE={fire:['255,92,10','255,206,96'],lightning:['30,120,255','176,240,255'],void:['142,36,255','226,176,255'],
    star:['255,34,96','255,214,190'],mech:['255,40,12','255,204,120'],red:['255,20,36','255,170,140'],blue:['30,90,255','160,214,255']};
  // A long soft streak, as a lens draws a hard light. No hard edges anywhere.
  function streak(c,x,y,l,w,a,deep,hot){
    if(l<1)return;
    c.save();c.translate(x,y);c.rotate(a);c.scale(l,w);
    c.fillStyle=grad(c.createRadialGradient(0,0,0,0,0,1),[0,`rgba(${hot},.95)`,.10,`rgba(${hot},.50)`,.35,`rgba(${deep},.20)`,1,`rgba(${deep},0)`]);c.fillRect(-1,-1,2,2);c.restore();
  }
  // Where the eyes have just been, so a quick head leaves two ribbons of light.
  const past=[];
  const apart=f=>f.gap>8&&f.gap<90?f.gap:39;
  function remember(f){
    const a=ok(f.tilt)?f.tilt:0,s=apart(f)*f.faceW/200,last=past.at(-1);
    if(last&&(f.t<last.t||f.t-last.t>.25||last.e!==f.element))past.length=0;
    if(last&&f.t-last.t<.008)return;
    past.push({t:f.t,e:f.element,x:[f.x-cos(a)*s,f.x+cos(a)*s],y:[f.eye-sin(a)*s,f.eye+sin(a)*s]});
    while(past.length>14||past.length&&f.t-past[0].t>.30)past.shift();
  }
  const side=(f,s)=>EYE[f.element==='void'&&!f.hole?(s<0?'red':'blue'):f.element];
  function wake(c,f,k){
    if(past.length<3||own())return;
    const n=past.length-1,a=c.globalAlpha,W=f.faceW/200;
    c.save();c.globalCompositeOperation='lighter';c.lineCap='round';
    for(const s of [0,1]){
      const [deep,hot]=side(f,s?1:-1);let far=0;
      for(let i=1;i<=n;i++)far+=abs(past[i].x[s]-past[i-1].x[s])+abs(past[i].y[s]-past[i-1].y[s]);
      const go=ss(7*W,34*W,far);if(go<=0)continue;
      for(let i=1;i<=n;i++){const p=past[i-1],q=past[i],u=i/n;
        for(const [w,col,b] of [[15,deep,.20],[6,deep,.45],[2,hot,.8]]){c.globalAlpha=a*unit(k*go*u*u*b);c.strokeStyle=`rgb(${col})`;c.lineWidth=w*W*(.25+.75*u);c.beginPath();c.moveTo(p.x[s],p.y[s]);c.lineTo(q.x[s],q.y[s]);c.stroke();}}
    }
    c.restore();
  }
  function shine(f){
    const still=f.reduced,flare=still?0:ss(0,.10,f.age)*(1-ss(.75,1.9,f.age));
    return {flare,k:(.74+.07*(still?0:sin(f.t*3.1))+.26*f.beat+.8*flare)*ss(0,.12,f.age)*ss(0,.35,f.remain)};
  }
  // Face Cam with Eye color off (js/v9/rv28-camera.js): a spell never lights the host's own eyes.
  const own=()=>!!root.RVRealCamera?.ownEyes?.();
  function eyes(c,f){
    if(own())return;
    const {t,beat}=f,still=f.reduced,{k,flare}=shine(f);
    if(k<=.01)return;
    const base=c.globalAlpha,gap=apart(f),big=max(1,min(1.7,gap/39));
    c.save();c.globalCompositeOperation='lighter';
    for(const s of [-1,1]){
      const [deep,hot]=side(f,s),x=s*gap;
      c.save();c.translate(x,-1);if(big>1)c.scale(big,big);
      // The lids, brow and cheek catch the light first.
      c.globalAlpha=base*unit(k*.40+.30*flare);c.save();c.scale(1.32,.86);halo(c,0,0,40+30*flare+8*beat,[0,`rgba(${deep},.95)`,.16,`rgba(${deep},.62)`,.42,`rgba(${deep},.22)`,.72,`rgba(${deep},.06)`,1,`rgba(${deep},0)`]);c.restore();
      c.save();c.beginPath();c.moveTo(-19,1.5);c.quadraticCurveTo(-1,-13,19,0);c.quadraticCurveTo(0,11.5,-19,1.5);c.clip();
      // The whole eye fills with light, with a darker ring to keep the iris.
      c.globalAlpha=base*unit(k*1.1);
      halo(c,0,-.5,21,[0,`rgba(${hot},1)`,.22,`rgba(${hot},.86)`,.38,`rgba(${deep},.80)`,.47,`rgba(${deep},1)`,.60,`rgba(${hot},.62)`,1,`rgba(${deep},.55)`]);
      if(!still){
        // The electricity runs inside the eye: it starts at the pupil, stays
        // under the lids and leaves the white and the lashes as they are.
        c.lineCap='round';for(let i=0;i<3;i++){const n=floor(t*9)+i*31+(s>0?7:0),z=hash(n)*tau,x1=cos(z)*17,y1=-1+sin(z)*9;c.globalAlpha=base*unit(k)*(.35+.55*hash(n+3))*(1-(t*9%1)*.7);c.strokeStyle=`rgba(${hot},1)`;c.lineWidth=.9;
          c.beginPath();c.moveTo(cos(z)*3,-1+sin(z)*3);c.lineTo(x1*.5+3*(hash(n+5)-.5),y1*.5+3*(hash(n+7)-.5));c.lineTo(x1,y1);c.stroke();}
        c.globalAlpha=base*unit(k*1.1);
        // Fine filaments turn inside the iris.
        c.strokeStyle=`rgba(${hot},.85)`;c.lineWidth=.6;c.beginPath();
        for(let i=0;i<16;i++){const z=i*tau/16+t*.7*s+.25*sin(t*2+i),r=7.6+1.7*hash(i+3);c.moveTo(cos(z)*2.6,-1+sin(z)*2.6);c.lineTo(cos(z+.14)*r,-1+sin(z+.14)*r);}
        c.stroke();
      }
      c.restore();
      c.globalAlpha=base*unit(k);halo(c,0,-1,8+3.4*beat+7*flare,[0,'rgba(255,255,255,1)',.40,`rgba(${hot},.9)`,1,`rgba(${hot},0)`]);
      if(!still){
        // Flame of light streams off the outer corner, longer on a beat.
        for(let i=0;i<4;i++){const u=(t*.62+i/4)%1,l=(16+66*flare+30*beat)*u;c.globalAlpha=base*unit(k)*(1-u)*ss(0,.12,u)*(.30+.5*flare+.3*beat);
          streak(c,s*(14+l),-3-l*.42-3.4*sin(u*5+i*1.7+t*2),15+13*u,4.4+3.2*u,-.42*s,deep,hot);}
        c.globalAlpha=base*unit(.18*k+.3*beat+flare);streak(c,0,-1,34+142*flare+34*beat,1.7+2.6*flare,0,deep,hot);
        if(flare>.02){c.globalAlpha=base*flare;streak(c,0,-1,66*flare,1.6,PI/2,deep,hot);streak(c,0,-1,40*flare,1.2,PI/4,deep,hot);streak(c,0,-1,40*flare,1.2,-PI/4,deep,hot);}
      }
      c.restore();
    }
    c.restore();
  }
  // --- light thrown by the magic -------------------------------------------
  // The nearest orb, beam or blast colours that side of the face and armour.
  function lamps(f){
    const list=[],add=(p,k,pair)=>{if(p&&ok(p.x)&&ok(p.y)&&k>.02&&list.length<5)list.push([p.x,p.y,min(1,k),pair]);};
    if(f.hole)add(f.hole,.8+.5*f.beat,EYE.void);
    for(const h of f.hands||[])add(h,(.35+.65*unit(h.charge))*(.8+.35*f.beat),EYE[h.side]||EYE[f.element]);
    for(const i of f.impacts||[])add(i,1.5*unit(1-i.age/.45),EYE[f.element]);
    for(const s of f.shots||[])add(s,.9*unit(ok(s.alpha)?s.alpha:1),EYE[f.element]);
    return list;
  }
  function relight(c,f){
    const list=lamps(f);if(!list.length)return;
    const a=c.globalAlpha,far=f.faceW*3.1;
    c.save();
    for(const [x,y,k,[deep]] of list){
      const dx=x-f.x,dy=y-(f.eye+f.faceH*.12),d=max(1,Math.hypot(dx,dy)),near=k*(1-ss(.5,1,d/far));if(near<=.02)continue;
      // Whatever costume is already painted takes the colour of the light.
      c.globalCompositeOperation='source-atop';c.globalAlpha=a*unit(near*.55);const R=f.faceW*1.9;
      halo(c,x,y,R,[0,`rgba(${deep},.85)`,.35,`rgba(${deep},.38)`,1,`rgba(${deep},0)`]);
      // The skin on the lit side does too. It fades out before the far cheek.
      c.globalCompositeOperation='source-over';c.save();c.beginPath();c.ellipse(f.x,f.eye+f.faceH*.10,f.faceW*.47,f.faceH*.56,ok(f.tilt)?f.tilt:0,0,tau);c.clip();
      const ux=dx/d,uy=dy/d,ex=f.x+ux*f.faceW*.60,ey=f.eye+f.faceH*.10+uy*f.faceH*.66;c.globalAlpha=a*unit(near*.42);
      halo(c,ex,ey,f.faceW*.86,[0,`rgba(${deep},.9)`,.4,`rgba(${deep},.42)`,1,`rgba(${deep},0)`]);c.restore();
    }
    c.restore();
  }
  // -------------------------------------------------------------------------
  function starShape(c,x,y,r,a,fill,edge,w){const p=[];for(let i=0;i<10;i++){const d=i%2?r*.46:r;p.push(x+sin(a+i*PI/5)*d,y-cos(a+i*PI/5)*d);}shape(c,p,fill,edge,w);}

  // --- the air round a costume ---------------------------------------------
  // A burst as the last piece locks, then a little drift for the whole minute.
  function air(c,f){
    const {t,age,remain,beat,element}=f;if(f.reduced)return;
    const [deep,hot]=EYE[element],a=c.globalAlpha,out=ss(0,.6,remain);
    c.save();c.globalCompositeOperation='lighter';
    const u=(age-1.62)/.85;
    if(u>0&&u<1){
      const e=1-(1-u)**3;c.globalAlpha=a*(1-u)**1.6;
      halo(c,0,-20,60+260*e,[0,`rgba(${hot},.62)`,.25,`rgba(${deep},.34)`,.72,`rgba(${deep},.05)`,1,`rgba(${deep},0)`]);
      for(let i=0;i<16;i++){const z=hash(i+5)*tau,d=(70+190*hash(i+9))*e;streak(c,cos(z)*d,-20+sin(z)*d*1.1,(12+34*hash(i+2))*(1-u),1.5,z,deep,hot);}
    }
    const rush=ss(.1,.5,age)*(1-ss(1.7,2.5,age)),n=12+30*rush|0;
    for(let i=0;i<n;i++){
      const life=(t*(.13+.15*hash(i)+.30*rush*hash(i+50))+hash(i+70))%1,z=hash(i+9)*tau+t*(element==='void'?.55:.16)*(1+2.2*rush),r=mix(118,215,hash(i+21))*(1-.18*life);
      const y=element==='star'?mix(-230,300,life):mix(300,-240,life),x=cos(z+life*2.4)*r;
      if(abs(x)<88&&y>-60&&y<150)continue;
      const q=(1.6+3.4*hash(i+31)**2)*(1+.6*beat+.5*rush);c.globalAlpha=a*sin(PI*life)*(.30+.55*abs(sin(t*3.1+i*2.3)))*out;
      halo(c,x,y,q*3,[0,'rgba(255,250,240,1)',.16,`rgba(${hot},.8)`,.45,`rgba(${deep},.30)`,1,`rgba(${deep},0)`]);
      if(hash(i+44)>.72)streak(c,x,y,q*7*(.6+beat),.8,0,deep,hot);
    }
    c.restore();
  }

  function draw(c,f){
    if(!c||!f||!KINDS.includes(f.element)||![f.x,f.eye,f.faceW,f.faceH,f.age,f.remain].every(ok)||f.faceW<=0||f.faceH<=0||f.age<0||f.remain<=0)return false;
    const alpha=ok(f.alpha)?unit(f.alpha):1;if(!alpha)return false;
    const q={...f,t:ok(f.t)?f.t%3600:f.age,beat:f.reduced?0:unit(f.beat)};
    c.save();
    try{
      c.globalAlpha*=alpha;c.globalCompositeOperation='source-over';if(c.filter!==undefined)c.filter='none';c.shadowColor='transparent';c.lineCap=c.lineJoin='round';c.setLineDash([]);
      // The costume may start later than the eyes (spell-stage.js, item 8).
      const worn=ok(f.suitAge)?f.suitAge:f.age,dress={...q,age:worn};
      if(worn>=0)try{root.RVSpellSuit?.draw(c,dress);}catch{/* the eyes still light */}
      if(!f.reduced){relight(c,q);remember(q);wake(c,q,shine(q).k);}
      c.translate(f.x,f.eye);c.rotate(ok(f.tilt)?f.tilt:0);c.scale(f.faceW/200,f.faceH/250);
      if(worn>=0)air(c,dress);eyes(c,q);
    }finally{c.restore();}
    return true;
  }
  // The eyes alone, while power gathers and before any costume.
  function gaze(c,f,k){
    if(!c||!(k>0)||!f||![f.x,f.eye,f.faceW,f.faceH].every(ok)||f.faceW<=0||f.faceH<=0)return false;
    c.save();
    try{c.globalAlpha*=unit(k);c.lineCap=c.lineJoin='round';c.translate(f.x,f.eye);c.rotate(ok(f.tilt)?f.tilt:0);c.scale(f.faceW/200,f.faceH/250);
      eyes(c,{...f,element:KINDS.includes(f.element)?f.element:'mech',t:ok(f.t)?f.t%3600:0,age:9,remain:9,beat:f.reduced?0:unit(f.beat)});}
    finally{c.restore();}
    return true;
  }
  // Where the shoulder blasters end, in picture units.
  const muzzles=h=>root.RVSpellSuit?.muzzles(h)||[];
  // Plain versions of the casts for a computer without a usable graphics
  // card, and for reduced motion. Same places, sizes and moments.
  const INK={red:EYE.red,blue:EYE.blue,void:EYE.void,star:EYE.star,mech:EYE.mech};
  function cast(c,p){
    const kind=p?.element;if(!c||!['void','star','mech'].includes(kind))return false;
    const beat=p.reduced?0:unit(p.beat),t=p.reduced?0:ok(p.t)?p.t%3600:0,a=c.globalAlpha*(ok(p.alpha)?unit(p.alpha):1);
    const ball=(x,y,r,[deep,hot],k)=>{if(r<.5||k<=0)return;c.globalAlpha=a*k;halo(c,x,y,r*2.6,[0,`rgba(${hot},.85)`,.25,`rgba(${deep},.62)`,1,`rgba(${deep},0)`]);
      c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=grad(c.createRadialGradient(x-r*.3,y-r*.3,0,x,y,r),[0,'#fff',.35,`rgb(${hot})`,1,`rgb(${deep})`]);c.fill();};
    const place=v=>v&&ok(v.x)&&ok(v.y);
    c.save();
    try{
      c.lineCap=c.lineJoin='round';if(c.filter!==undefined)c.filter='none';
      for(const h of p.hands||[])if(place(h))ball(h.x,h.y,(8+13*unit(h.charge))*(1+.08*beat),INK[h.side]||INK[kind],1);
      for(const s of p.shots||[])if(place(s)){const k=ok(s.alpha)?unit(s.alpha):1;
        if(kind==='mech'){for(const m of [{x:s.ox,y:s.oy},...(p.muzzles||[])])if(place(m)){c.globalAlpha=a*k;wire(c,[m.x,m.y,s.x,s.y],'rgba(255,40,10,.5)',9);wire(c,[m.x,m.y,s.x,s.y],'#ffb060',4);wire(c,[m.x,m.y,s.x,s.y],'#fff',1.7);}}
        else{ball(s.x,s.y,9+7*unit(s.power),INK[kind],k);if(kind==='star')starShape(c,s.x,s.y,15,t*3,'#fff0a8','#ff5fae',2);}}
      const h=p.hole;
      if(place(h)){const R=23*(ok(h.size)?h.size:1)*(1+.1*beat)*ss(0,.4,ok(h.age)?h.age:1);if(R>.5){
        c.save();c.translate(h.x,h.y);c.rotate(ok(h.tilt)?h.tilt:0);c.globalAlpha=a;halo(c,0,0,R*4,[0,'rgba(130,40,255,.9)',.3,'rgba(120,30,240,.5)',1,'rgba(90,20,200,0)']);
        for(const [r,w,col] of [[3,5,'rgba(255,40,80,.55)'],[2.6,6,'rgba(70,120,255,.6)'],[2,9,'rgba(170,70,255,.9)'],[1.6,4,'#f3dcff']]){c.beginPath();c.ellipse(0,0,R*r,R*r*.27,0,0,tau);c.strokeStyle=col;c.lineWidth=w*R/23;c.stroke();}
        c.beginPath();c.arc(0,0,R,0,tau);c.fillStyle='#030007';c.fill();c.strokeStyle='#e9c9ff';c.lineWidth=2;c.stroke();
        c.beginPath();c.ellipse(0,0,R*2,R*.54,0,0,PI);c.strokeStyle='rgba(190,100,255,.95)';c.lineWidth=7*R/23;c.stroke();c.restore();}}
      for(const i of p.impacts||[])if(place(i)&&i.age>=0&&i.age<.52){const u=i.age/.52,r=(26+44*unit(i.power))*(i.rip?2:1)*(1-(1-u)**3),[deep,hot]=INK[kind];c.globalAlpha=a*(1-u);
        c.beginPath();c.arc(i.x,i.y,max(.1,r),0,tau);c.strokeStyle=`rgb(${hot})`;c.lineWidth=5*(1-u)+1;c.stroke();halo(c,i.x,i.y,r+8,[0,`rgba(${hot},.8)`,1,`rgba(${deep},0)`]);}
    }finally{c.restore();}
    return true;
  }
  // A jewelled star spins on every Transform shot, and hits throw more.
  function trim(c,p){
    const star=root.RVSpellSuit?.star;if(p?.element!=='star'||p.reduced||!star)return;
    const a=ok(p.alpha)?unit(p.alpha):1,t=ok(p.t)?p.t%3600:0;c.save();c.globalAlpha*=a;
    for(const s of p.shots||[]){c.save();c.globalAlpha*=ok(s.alpha)?unit(s.alpha):1;star(c,s.x,s.y,19+7*unit(s.power),t*1.9,t*2.2);c.restore();}
    for(const i of p.impacts||[]){const u=i.age/.52;if(u>=0&&u<1)for(let k=0;k<9;k++){const z=k*tau/9+hash(i.seed+k),d=(18+80*unit(i.power)*hash(i.seed+k*3+1))*(1-(1-u)**2.4);
      c.save();c.globalAlpha*=1-u;star(c,i.x+cos(z)*d,i.y+sin(z)*d+16*u*u,(7+7*hash(k))*(1-u*.4),t*2.6+hash(k+8),t*3+k);c.restore();}}
    c.restore();
  }
  // Ask for the costume pictures while nobody is casting.
  const warm=()=>{root.RVSpellSuit?.warm?.(['star']);};      // only the star is still thrown; the costumes of the others are not worn any more and stay on the disk
  return Object.freeze({draw,gaze,cast,trim,muzzles,warm,KINDS});
});
