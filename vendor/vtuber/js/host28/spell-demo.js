// The looping lesson in the Spellbook: a gloved hand does the real movement of
// each spell, over and over, on the practice sheet. Everything is drawn here
// from one local picture of the glove and a clock. No camera, no hand data, no
// network, and nothing reaches the audience or can cast.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.RVSpellDemo=api;
})(globalThis,function(root){
  'use strict';
  const {min,max,sin,cos,floor,hypot,PI,abs}=Math,tau=PI*2;
  const unit=v=>min(1,max(0,v)),ss=(a,b,v)=>{v=unit((v-a)/(b-a));return v*v*(3-2*v);},mix=(a,b,u)=>a+(b-a)*u;
  const hash=n=>{const v=sin(n*127.1+11.7)*43758.5453;return v-floor(v);};
  // The glove sheet: point, four between, open palm, five to a fist, two to a pinch.
  const SHEET='assets/v9/spells/hand.webp',FRAMES=13,CELL=[360,423],PER=150,ORIGIN=[1.12,2.20];
  const POINT=0,OPEN=5,FIST=10,PINCH=12;
  const AT={tip:[.46,1.86],palm:[0,.52],wrist:[0,-.30],pinch:[.36,1.42]};
  const TIPS=[[.95,.70],[.45,1.86],[.05,2.04],[-.36,1.84],[-.72,1.50]];
  // What the lesson shows: the practice sheet of 210 by 192, a strip above it
  // for the words, and room beside and below it so the whole hand always fits.
  const VIEW=[-24,-34,278,268],HAND=34,PALM=48;

  // --- the lesson, second by second ------------------------------------------
  // A page either draws its shape and then shows the power, or is a hold.
  const HOLD=1.2,DRAW=2.9,STILL=.40,OPENS=.45,SHOW=1.05,DRAWN=HOLD+DRAW+STILL+OPENS+SHOW;
  const POWER={fire:2.9,lightning:2.9,star:2.9,mech:2.9,void:4.1};
  const WAIT={vanish:5.2,space:6.4};
  const length=d=>d?.hold?WAIT[d.cast]||WAIT.vanish:DRAWN+(POWER[d?.cast]||2.9);
  // What the host is being shown right now: the step to light and one short word.
  function moment(d,t){
    const T=length(d);t=((t%T)+T)%T;
    if(d.hold){
      if(d.cast==='space')return {t,step:t<1.2?1:t<3?2:3,say:t<1.2?'Nothing to draw. Pinch':t<3?'Move it':'Throw your other hand'};
      return {t,step:t<1?1:2,say:t<1?'Palms up, thumbs together':t<2.4?'Hold still':'Gone'};
    }
    if(t<HOLD)return {t,step:1,say:'Point and hold',arm:ss(.25,1.05,t),u:0};
    if(t<HOLD+DRAW)return {t,step:2,say:'Draw',arm:1,u:(t-HOLD)/DRAW};
    if(t<HOLD+DRAW+STILL)return {t,step:3,say:'Pause',arm:1,u:1};
    if(t<DRAWN)return {t,step:3,say:'Open your palm',arm:0,u:1,open:unit((t-HOLD-DRAW-STILL)/OPENS)};
    const p=t-DRAWN;
    if(d.cast==='void')return {t,p,step:-1,u:1,say:p<1.1?'Two fists':p<2.2?'Touch them together':p<3?'Move it':'Pull apart'};
    if(d.cast==='mech')return {t,p,step:-1,u:1,say:(p%1.35)<.62?'Fist':'Open, fire'};
    return {t,p,step:-1,u:1,say:p<1.25?'Fist to charge':'Open to throw'};
  }

  // The crows the hands break into. Few, each on its own way out, and big enough
  // to be known as a crow: which way, how long from beak to tail, how late.
  const FLOCK=[[-1.04,-.34,58,0],[-.70,-.92,54,.09],[-.10,-1.06,60,.03],[.52,-.96,54,.12],[1.02,-.50,60,.05],[.94,.26,56,.14],[-.98,.36,56,.16],[-.30,-.20,74,.24],[.42,.44,62,.20]];
  function flock(t){
    const out=[];
    FLOCK.forEach(([dx,dy,long,late],i)=>{const a=(t-2.35-late)/2.1;if(!(a>0&&a<1))return;const go=1-(1-a)**1.9;
      out.push({x:105+dx*112*go+sin(t*3+i*2)*2,y:104+dy*92*go-12*a+cos(t*4+i)*2.5,size:long*(.40+.60*ss(0,.20,a))*(1+.18*a),k:ss(0,.09,a)*(1-ss(.70,1,a)),left:dx<0,turn:max(-.5,min(.5,dy*.42+.06))*(dx<0?-1:1),pose:floor(t*(10+3*hash(i))+i*3)});});
    return out;
  }

  function create(canvas,{picture,reduced=()=>false,frame=f=>root.requestAnimationFrame(f),cancel=id=>root.cancelAnimationFrame(id),now=()=>root.performance.now()}={}){
    const c=canvas?.getContext?.('2d');if(!c)return null;
    const doc=canvas.ownerDocument;let glove=null,ready=false,page=null,path=null,onStep=()=>{},id=null,from=0,last=-1,on=false,dots=new Map();
    const sprite=(key,size,paint)=>{let s=dots.get(key);if(!s){s=doc.createElement('canvas');s.width=s.height=size;paint(s.getContext('2d'),size);if(dots.size>40)dots.clear();dots.set(key,s);}return s;};
    const glow=col=>sprite('g'+col,64,(g,n)=>{const q=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);q.addColorStop(0,col);q.addColorStop(.35,`color-mix(in srgb,${col} 42%,transparent)`);q.addColorStop(1,'transparent');g.fillStyle=q;g.fillRect(0,0,n,n);});
    // One torn puff of smoke, never a clean ball.
    const puff=(col,k)=>sprite('p'+k+col,128,(g,n)=>{g.filter='blur(3.5px)';for(let i=0;i<44;i++){const id=i+k*50,big=i<12,a=hash(id)*tau,r=hash(id+9)**.7*n*(big?.16:.29),x=n/2+cos(a)*r*1.15,y=n/2+sin(a)*r*.85,s=n*(big?.16+.12*hash(id+17):.05+.09*hash(id+17)),q=g.createRadialGradient(x,y,0,x,y,s);q.addColorStop(0,col);q.addColorStop(1,'transparent');g.globalAlpha=big?.20:.16+.34*hash(id+23);g.fillStyle=q;g.fillRect(x-s,y-s,2*s,2*s);}});
    // The crow of the Vanish spell, ten drawings to a wingbeat: arm feathers and
    // open fingers on the wing, a heavy beak, a fanned tail. Lit from above so it
    // reads on this dark sheet.
    const leaf=(g,x,y,a,l,w)=>{const dx=cos(a),dy=sin(a);g.moveTo(x,y);g.bezierCurveTo(x+dx*l*.3-dy*w,y+dy*l*.3+dx*w,x+dx*l*.8-dy*w*.8,y+dy*l*.8+dx*w*.8,x+dx*l,y+dy*l);g.bezierCurveTo(x+dx*l*.75+dy*w*.5,y+dy*l*.75-dx*w*.5,x+dx*l*.3+dy*w*.6,y+dy*l*.3-dx*w*.6,x,y);};
    const wing=(g,lift,far)=>{const s=far?.9:1,sx=far?5:0,sy=-4,up=lift>=0?1:-1,a=-PI/2*lift-(far?.18:0)+PI*.06,arm=29*s,ex=sx+cos(a+PI*.08)*arm*.62,ey=sy+sin(a+PI*.08)*arm,b=a-lift*.5-.28,hx=ex-6*s+cos(b)*8*s,hy=ey+sin(b)*13*s;
      g.beginPath();g.moveTo(sx+13,sy);g.quadraticCurveTo(ex+8,ey+(sy-ey)*.2,hx+3,hy);g.quadraticCurveTo(ex-20,ey+(sy-ey)*.35,sx-19,sy+3);g.closePath();g.fill();
      g.beginPath();for(let i=0;i<7;i++){const q=i/6;leaf(g,mix(hx,ex-5,q*.75),mix(hy,ey,q*.75),b-.12-q*(1.05+.28*abs(lift))*up-(PI*.18+q*.45)*up,(36-13*q)*s,3.4*s);}
      for(let i=0;i<6;i++){const q=i/5;leaf(g,mix(ex-3,sx-7,q),mix(ey,sy,q),PI*.98+up*(.62-.42*q),(21-3*q)*s,3.6*s);}g.fill();};
    const bird=(g,lift)=>{g.save();g.globalAlpha=.80;wing(g,lift,true);g.restore();g.beginPath();g.moveTo(-23,2);g.bezierCurveTo(-13,-8,6,-10,17,-8);g.bezierCurveTo(22,-13,31,-12,33,-6.5);g.quadraticCurveTo(40,-6,46,-2.4);g.quadraticCurveTo(38,-2,32,-1.5);g.bezierCurveTo(24,5,-2,11,-23,2);g.fill();g.beginPath();for(let i=-2;i<=2;i++)leaf(g,-19,1.5,PI+i*.13,27-abs(i)*2,3.7);g.fill();wing(g,lift,false);};
    const POSES=10,LONG=92,BOX=154;   // drawings to a beat, beak to tail, the square it needs
    const crow=f=>sprite('crow'+f+page.tint+page.color,232,(g,n)=>{const ink=doc.createElement('canvas');ink.width=ink.height=n;const q=ink.getContext('2d');q.save();q.translate(n/2,n/2);q.scale(n/BOX,n/BOX);q.fillStyle='#000';bird(q,cos(f/POSES*tau)*.92);q.restore();
      const cut=(paint,dx,dy,a)=>{const m=doc.createElement('canvas');m.width=m.height=n;const k=m.getContext('2d');k.drawImage(ink,0,0);k.globalCompositeOperation='source-in';k.fillStyle=paint;k.fillRect(0,0,n,n);g.globalAlpha=a;g.drawImage(m,dx,dy);};
      cut(page.color,1.4,2.8,.9);cut(page.tint,-.8,-3,1);const b=g.createLinearGradient(0,n*.10,0,n*.80);b.addColorStop(0,'#59618c');b.addColorStop(.38,'#23263c');b.addColorStop(.66,'#0c0d17');b.addColorStop(1,'#07070c');cut(b,0,0,1);
      g.globalAlpha=1;g.fillStyle='#f4f6ff';g.fillRect(n/2+27.4*n/BOX,n/2-8.9*n/BOX,2.6*n/BOX,2.2*n/BOX);});
    const put=(img,x,y,r,a,rot=0)=>{if(!(a>.004)||!(r>0))return;c.globalAlpha=min(1,a);if(rot){c.save();c.translate(x,y);c.rotate(rot);c.drawImage(img,-r,-r,2*r,2*r);c.restore();}else c.drawImage(img,x-r,y-r,2*r,2*r);};
    const line=(pts,w,col,a)=>{if(pts.length<2)return;c.globalAlpha=min(1,a);c.strokeStyle=col;c.lineWidth=w;c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.stroke();};

    // The glove, placed by a named point of the hand.
    function hand(pose,x,y,{size=PALM,at='palm',roll=0,flip=1,k=1}={}){
      if(!ready||!(k>0))return;const f=min(FRAMES-1,max(0,Math.round(pose))),a=AT[at],s=size/PER;
      c.save();c.globalCompositeOperation='source-over';c.translate(x,y);c.rotate(roll);c.scale(flip*s,s);c.globalAlpha=k;
      c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=9;c.shadowOffsetY=4;
      c.drawImage(glove,f*CELL[0],0,CELL[0],CELL[1],-(ORIGIN[0]+a[0])*PER,-(ORIGIN[1]-a[1])*PER,CELL[0],CELL[1]);c.restore();
    }
    const spot=(p,x,y,{size=PALM,at='palm',roll=0,flip=1}={})=>{const a=AT[at],dx=(p[0]-a[0])*flip*size,dy=-(p[1]-a[1])*size;return [x+dx*cos(roll)-dy*sin(roll),y+dx*sin(roll)+dy*cos(roll)];};
    function along(u){const n=path.pts.length-1,want=unit(u)*path.len;let i=1;while(i<n&&path.at[i]<want)i++;const a=path.at[i-1],b=path.at[i],v=(want-a)/max(1e-6,b-a);return [mix(path.pts[i-1][0],path.pts[i][0],v),mix(path.pts[i-1][1],path.pts[i][1],v)];}

    // --- the magic ------------------------------------------------------------
    const tint=()=>page.tint,deep=()=>page.color;
    // Power comes up out of the body and runs into the hand.
    function gather(x,y,k,t,scale=1){
      if(!(k>.01))return;c.globalCompositeOperation='lighter';
      [[-6,240,1],[216,240,-1],[70,246,1],[140,246,-1]].forEach(([a,b,s],i)=>{const soft=col=>{const g=c.createLinearGradient(0,b-8,0,b-66);g.addColorStop(0,'transparent');g.addColorStop(1,col);return g;};
        const mx=mix(a,x,.42)-s*34,my=mix(b,y,.45)+8,p=u=>{const v=1-u,w=sin(u*8+t*6+i*2)*2.2*u*v*4;return [v*v*a+2*v*u*mx+u*u*x+w,v*v*b+2*v*u*my+u*u*y];};
        const pts=[];for(let j=0;j<=16;j++)pts.push(p(j/16));line(pts,5*scale,soft(deep()),.10*k);line(pts,1,soft(tint()),.24*k);
        for(let j=0;j<4;j++){const u=(t*(.75+.2*j)+hash(i*9+j))%1,q=p(u),r=p(max(0,u-.09)),w=k*ss(0,.25,u);line([r,q],1.8*scale,'#fff4dc',w*(.35+.6*u));put(glow(tint()),q[0],q[1],7*scale,.7*w);}
        for(let j=0;j<4;j++){const u=(t*.33+j/4+i*.11)%1,q=p(u);put(puff(deep(),j%3),q[0],q[1],9+9*(1-u),.60*k*sin(u*PI),t*.4+j);}
      });
      put(glow(deep()),x,y,24*k*scale,.6*k);put(glow(tint()),x,y,(9+2*sin(t*17))*k*scale,.95*k);
    }
    // The written line: a burning thread that keeps giving off smoke.
    function written(u,t,k=1,lift=0){
      if(!(k>.004)||!(u>0))return;const n=max(2,Math.ceil(u*70)),pts=[];for(let i=0;i<=n;i++){const p=along(u*i/n);pts.push([p[0]+sin(i*.9+t*3)*.5,p[1]-lift*(6+5*sin(i*1.7))]);}
      c.globalCompositeOperation='lighter';
      for(let i=0;i<n;i+=1){const a=(t*.42+hash(i+3))%1,p=pts[i];put(puff(i%4===3?tint():deep(),i%3),p[0]+sin(a*5+i)*5*a,p[1]-15*a-1,9+19*a,k*.80*sin(min(1,a*3)*PI/2)*(1-a),i+a*1.4);}
      line(pts,10,deep(),.16*k);line(pts,5,deep(),.42*k);line(pts,2.5,tint(),.9*k);line(pts,1.1,'#fffaf0',k);
      for(let i=0;i<14;i++){const a=(t*.8+hash(i+41))%1,p=pts[floor(hash(i+floor(t*.8+hash(i+41))*7)*n)];put(glow(tint()),p[0]+(hash(i)-.5)*14*a,p[1]-20*a,2.1*(1-a)+.4,k*(1-a));}
    }
    function burst(x,y,a,n,seed,reach=60){if(!(a>0&&a<1))return;c.globalCompositeOperation='lighter';for(let i=0;i<n;i++){const z=hash(seed+i)*tau,r=reach*(.3+.7*hash(seed+i+50))*(1-(1-a)**2.4),q=[x+cos(z)*r,y+sin(z)*r+16*a*a],w=[x+cos(z)*r*.88,y+sin(z)*r*.88+14*a*a];line([w,q],2.6,deep(),(1-a)*.45);line([[mix(w[0],q[0],.45),mix(w[1],q[1],.45)],q],.9,'#fff3df',(1-a)*(.4+.6*hash(seed+i+9)));}
      for(let i=0;i<7;i++){const z=hash(seed+i+7)*tau;put(puff(deep(),i%3),x+cos(z)*reach*.35*a,y+sin(z)*reach*.35*a-9*a,14+26*a,.42*(1-a),z+a);}}
    function star(x,y,r,rot,a){c.save();c.translate(x,y);c.rotate(rot);c.globalAlpha=a;for(let i=0;i<10;i++){const z=i*PI/5-PI/2,y0=(i+1)*PI/5-PI/2,q=i%2?.45:1,w=i%2?1:.45;c.fillStyle=['#fff6ec','#ffc3cf','#ff7f98','#e8375c'][(i*3)%4];c.beginPath();c.moveTo(0,0);c.lineTo(cos(z)*r*q,sin(z)*r*q);c.lineTo(cos(y0)*r*w,sin(y0)*r*w);c.fill();}c.restore();}
    function orb(x,y,r,a,b,t,k=1){c.globalCompositeOperation='lighter';put(glow(a),x,y,r*2.5,.8*k);for(let i=0;i<5;i++)put(puff(i%2?b:a,i%3),x+cos(t*2+i)*r*.2,y+sin(t*2.3+i)*r*.2,r*1.15,.8*k,t*(i%2?1.6:-1.3)+i);put(glow('#ffffff'),x,y,r*.62,.8*k);
      for(let i=0;i<9;i++){const z=t*(2+hash(i)*2)+i*tau/9,e=r*(1.25+.25*sin(t*3+i));put(glow(b),x+cos(z)*e,y+sin(z)*e*.55,1.7,.9*k);}}

    const powers={
      fire(p,t){const x=78,y=132,go=p>1.3?p-1.3:0,k=ss(.2,1.2,p)*(go?0:1);if(!go)gather(x,y-22,k,t);
        if(!go)orb(x,y-28,19*k,deep(),tint(),t,k);else{const u=unit(go/1.0),q=v=>[mix(x,196,v),mix(y-24,6,v)-38*sin(v*PI)*.5];c.globalCompositeOperation='lighter';
          for(let i=0;i<22;i++){const v=u-i*.018;if(v<0)continue;const w=q(v);put(puff(i%3?deep():tint(),i%3),w[0]+sin(i*2+t*9)*2,w[1]+cos(i*3+t*8)*2,(21-i*.6)*(1+.4*u),.95*(1-i/22)*(1-ss(.85,1,u)),i+t*3);}
          const w=q(u);put(glow('#fff0c4'),w[0],w[1],15*(1+.5*u),1-ss(.9,1,u));burst(x,y-24,go/.6,18,7,44);}
        hand(go?mix(FIST,OPEN,unit(go/.16)):mix(OPEN,FIST,unit(p/.3)),x-(go?0:0)+(go?7*ss(0,.15,go)*(1-ss(.3,.9,go)):0),y+20,{roll:.10});},
      lightning(p,t){const x=78,y=132,go=p>1.3?p-1.3:0,k=ss(.2,1.2,p)*(go?0:1);if(!go){gather(x,y-22,k,t);orb(x,y-28,17*k,deep(),tint(),t,k);}else{c.globalCompositeOperation='lighter';const a=1-ss(.35,.85,go);
          for(let b=0;b<3;b++){const pts=[[x,y-24]],s=floor(go*9)*13+b*31;for(let i=1;i<=9;i++)pts.push([mix(x,196,i/9)+(hash(s+i)-.5)*(b?34:20),mix(y-24,4,i/9)+(hash(s+i+40)-.5)*(b?34:20)]);line(pts,b?4:10,deep(),a*.35);line(pts,b?1.2:3.2,tint(),a*(b?.6:.95));if(!b)line(pts,1.4,'#ffffff',a);}
          put(glow(tint()),x,y-24,34*a,a*.8);burst(x,y-24,go/.6,18,5,44);}
        hand(go?mix(FIST,OPEN,unit(go/.16)):mix(OPEN,FIST,unit(p/.3)),x,y+20,{roll:.10});},
      star(p,t){const x=78,y=132,go=p>1.3?p-1.3:0,k=ss(.2,1.2,p)*(go?0:1);if(!go){gather(x,y-22,k,t);c.globalCompositeOperation='source-over';star(x,y-28,15*k,t*1.3,k);}else{const u=unit(go/1.05),q=v=>[mix(x,198,v),mix(y-24,8,v)-34*sin(v*PI)*.5];c.globalCompositeOperation='lighter';
          for(let i=0;i<26;i++){const v=u-i*.02;if(v<0)continue;const w=q(v);put(puff(i%2?deep():tint(),i%3),w[0],w[1],15-i*.4,.8*(1-i/26)*(1-ss(.85,1,u)),i);put(glow('#ffe9cf'),w[0]+sin(i*4)*7,w[1]+cos(i*5)*7,2.2,.9*(1-i/26)*(1-ss(.85,1,u)));}
          const w=q(u);c.globalCompositeOperation='source-over';star(w[0],w[1],14,t*6,1-ss(.9,1,u));burst(x,y-24,go/.6,18,9,44);}
        hand(go?mix(FIST,OPEN,unit(go/.16)):mix(OPEN,FIST,unit(p/.3)),x,y+20,{roll:.10});},
      mech(p,t){const z=p%1.35,x=105,y=128,go=z>.62?z-.62:0,k=go?0:ss(.1,.55,z);if(!go)gather(x,y-6,k,t,.8);else{c.globalCompositeOperation='lighter';const a=1-ss(.25,.62,go),u=ss(0,.12,go);
          for(const s of [-1,1])for(const o of [0,13]){const x0=105+s*(84-o),y0=186,x1=105+s*(34-o*.6),y1=mix(186,-6,u);line([[x0,y0],[mix(x0,x1,u),y1]],13,deep(),.30*a);line([[x0,y0],[mix(x0,x1,u),y1]],5,tint(),.8*a);line([[x0,y0],[mix(x0,x1,u),y1]],1.8,'#fff6e2',a);put(glow('#ffe2b0'),x0,y0,19*a,a);}
          burst(x,y-8,go/.5,14,floor(p/1.35)*9+3,38);}
        hand(go?mix(FIST,OPEN,unit(go/.12)):mix(OPEN,FIST,unit(z/.16)),x,y+14,{size:54});},
      void(p,t){const near=ss(1.1,2.05,p),born=ss(2.05,2.35,p),wide=ss(3.0,3.55,p),drift=p>2.2?sin((p-2.2)*3.6)*13*(1-wide):0,L=[mix(mix(46,88,near),28,wide)+drift,138],R=[mix(mix(164,122,near),182,wide)+drift,138],grow=ss(0,.8,p);
        if(p<1.2){gather(L[0],L[1]-34,.6*(1-ss(.8,1.2,p)),t,.7);}
        if(born<1){orb(L[0],L[1]-40,15*grow,'#ff2030','#ff8a70',t,1-born);orb(R[0],R[1]-40,15*grow,'#2458ff','#86c4ff',t+3,1-born);}
        if(born>0){const x=105+drift,y=84,r=27*born*(1+.5*wide),a=1-ss(3.45,3.8,p);c.globalCompositeOperation='lighter';put(glow('#6a1cff'),x,y,r*2.5,.7*a);
          for(let i=0;i<44;i++){const z=t*(1.5+hash(i)*1.7)+i*2.4,e=r*(1.25+.75*hash(i+8)),sx=cos(z)*e*(1+wide),sy=sin(z)*e*.34;if(sin(z)<0)put(puff(i%3?'#b04dff':'#ff4a78',i%3),x+sx,y+sy,12,.7*a,z);}
          const wx=1+wide*.9;for(let i=0;i<30;i++){const z=i*tau/30+t*.7,e=r*(1.02+.06*sin(i*2.7+t*4));put(puff(i%4?'#8f35ff':'#ff5a86',i%3),x+cos(z)*e*wx,y+sin(z)*e,r*(.40+.18*hash(i)),.75*a*(.45+.55*sin(z-.8)**2),z);}
          c.globalCompositeOperation='source-over';c.save();c.translate(x,y);c.scale(wx,1);const q=c.createRadialGradient(0,0,r*.80,0,0,r*1.04);q.addColorStop(0,'#010003');q.addColorStop(.72,'#010003');q.addColorStop(1,'transparent');c.globalAlpha=a;c.fillStyle=q;c.beginPath();c.arc(0,0,r*1.05,0,tau);c.fill();c.restore();
          c.globalCompositeOperation='lighter';for(let i=0;i<54;i++){const z=i*tau/54,z2=z+tau/50,e=r*(.99+.012*sin(i*5+t*7)),l=.12+.88*max(0,sin(z+t*.5-.6))**2;line([[x+cos(z)*e*wx,y+sin(z)*e],[x+cos(z2)*e*wx,y+sin(z2)*e]],.7+1.3*l,'#d9b4ff',a*l*.7);}
          for(let i=0;i<44;i++){const z=t*(1.5+hash(i)*1.7)+i*2.4,e=r*(1.25+.75*hash(i+8)),sx=cos(z)*e*(1+wide),sy=sin(z)*e*.34;if(sin(z)>=0){put(puff(i%3?'#b04dff':'#ff4a78',i%3),x+sx,y+sy,11,.8*a,z);put(glow('#ffe9ff'),x+sx,y+sy,1.7,a);}}
          burst(x,y,(p-3.4)/.65,26,77,80);}
        const pose=p<.3?mix(OPEN,FIST,p/.3):p<2.1?FIST:mix(FIST,OPEN,unit((p-2.1)/.3));hand(pose,L[0],L[1]+16,{size:44,roll:-.12-.2*wide});hand(pose,R[0],R[1]+16,{size:44,flip:-1,roll:.12+.2*wide});}
    };
    const holds={
      vanish(t){const come=ss(0,.8,t),calm=ss(1,2.2,t),gone=ss(2.35,2.9,t),y=164,k=(1-gone)*ss(0,.2,t)*(1-ss(5,5.2,t)),x=mix(72,49,come),r=mix(.10,-.02,come);
        gather(105,y-52,calm*(1-gone)*.8,t,.9);
        const jig=gone*7;hand(OPEN,105-x-jig,y,{at:'wrist',roll:-r,size:56,k});hand(OPEN,105+x+jig,y,{at:'wrist',flip:-1,roll:r,size:56,k});
        // The hands break up into crows against a pale mist, so every bird is a
        // clear dark shape. A few feathers are left behind.
        const a=(t-2.35)/2.6;if(a>0&&a<1){const out=1-ss(.55,1,a);c.globalCompositeOperation='lighter';put(glow(page.tint),105,96,70+92*ss(0,.4,a),.46*out*ss(0,.12,a));
          for(let i=0;i<9;i++){const z=hash(i+15)*tau;put(puff(i%3?page.color:page.tint,i%3),105+cos(z)*66*ss(0,.7,a),100+sin(z)*46*ss(0,.7,a)-18*a,34+44*a,.42*out*ss(0,.12,a),z+a);}
          c.globalCompositeOperation='source-over';for(let i=0;i<7;i++){const z=hash(i+5)*tau,b=unit(a*2.4);put(puff('#0b0a16',i%3),105+cos(z)*40*b,106+sin(z)*30*b-16*b,24+26*b,.9*(1-b),z);}
          for(let i=0;i<8;i++){const b=a*1.5-.08*i;if(!(b>0&&b<1))continue;const x=105+(hash(i+21)-.5)*150*ss(0,.5,b)+sin(b*9+i)*7,yy=92-34*ss(0,.3,b)+96*b*b,l=9+4*hash(i+3);c.save();c.translate(x,yy);c.rotate(sin(b*8+i)*.9+i);c.globalAlpha=ss(0,.08,b)*(1-ss(.72,1,b));c.fillStyle='#1b1d2e';c.strokeStyle=page.tint;c.lineWidth=.6;c.beginPath();leaf(c,-l/2,0,0,l,l*.17);c.fill();c.stroke();c.restore();}
          for(const q of flock(t)){const r=q.size*BOX/LONG/2;c.save();c.globalAlpha=q.k;c.translate(q.x,q.y);c.rotate(q.turn);c.scale(q.left?-1:1,1);c.drawImage(crow(q.pose%POSES),-r,-r,2*r,2*r);c.restore();}}},
      space(t){const k=ss(0,.25,t)*(1-ss(6.2,6.4,t)),move=t<3?sin(max(0,t-1.2)*2.6)*26*ss(1.2,1.6,t):0,x=76+move,y=74+cos(max(0,t-1.2)*2.2)*7,r=19*ss(.7,1.3,t),bang=(t-3.72)/2.1,hit=ss(3,3.72,t);
        if(bang<=0){c.globalCompositeOperation='lighter';put(glow(page.color),x,y,r*2.7,.75);for(let a=0;a<3;a++)for(let i=0;i<26;i++){const e=i/26,z=a*tau/3+e*4.4+t*1.5,q=r*(.18+e*1.45),px=x+cos(z)*q,py=y+sin(z)*q*.5;put(puff(i%3?page.color:page.tint,i%3),px,py,2.5+5*e*r/19,.7*(1-e*.5),z);if(i%2)put(glow('#fff3da'),px,py,1.6,.95*(1-e*.5));}put(glow('#fff1cd'),x,y,r*.72,1);}
        else if(bang<1){c.globalCompositeOperation='lighter';put(glow('#fff1cd'),x,y,60*(1-ss(0,.25,bang)),1-ss(0,.3,bang));for(let i=0;i<70;i++){const z=hash(i)*tau,e=(24+110*hash(i+80))*(1-(1-bang)**2.2),px=x+cos(z)*e,py=y+sin(z)*e*.75+46*bang*bang;put(puff(i%3?page.color:page.tint,i%3),px,py,6*(1-bang)+2,.6*(1-bang),z);put(glow('#fff3da'),px,py,2.2,1-bang);}}
        hand(t<.35?OPEN:mix(OPEN+6,PINCH,unit((t-.35)/.3)),x,y+22,{at:'pinch',size:46,k});
        if(t>2.7)hand(mix(FIST,OPEN,hit),mix(214,x+34,hit*hit),mix(160,y+36,hit*hit),{flip:-1,size:44,roll:mix(.2,-.5,hit),k:k*ss(2.7,2.95,t)*(1-ss(4.5,4.9,t))});}
    };

    // The lower the finger, the flatter the hand lies, so its wrist stays in view.
    const lean=(x,y)=>-.10-1.12*ss(60,176,y)+.22*ss(130,190,x)*ss(120,165,y);
    function paint(t,still=false){
      const dpr=min(2,root.devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;if(!(w>20&&h>20))return;
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
      const s=min(w/VIEW[2],h/VIEW[3]),m=moment(page,t);
      c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1;c.clearRect(0,0,canvas.width,canvas.height);
      c.setTransform(dpr*s,0,0,dpr*s,dpr*((w-VIEW[2]*s)/2-VIEW[0]*s),dpr*((h-VIEW[3]*s)/2-VIEW[1]*s));c.lineCap=c.lineJoin='round';c.save();
      if(page.hold)(holds[page.cast]||holds.vanish)(m.t);
      else if(m.p!==undefined){(powers[page.cast]||powers.fire)(m.p,m.t);}
      else{
        const q=along(m.u),o=m.open??0,k=m.open===undefined?1:0,after=m.open===undefined?0:m.t-HOLD-DRAW-STILL;
        written(m.u,m.t,1-ss(.45,1.25,after),after>.35?ss(.35,1.3,after):0);
        gather(q[0],q[1],k*(m.u>0?.45:m.arm),m.t);
        if(after>.28)burst(105,96,(after-.28)/.8,30,21,86);
        // The hand leaves the line and opens in the clear.
        const away=ss(0,.45,after);
        if(o>0||after>0){const l=lean(q[0],q[1]),a=spot(AT.palm,q[0],q[1],{at:'tip',size:HAND,roll:l});hand(mix(POINT,OPEN,o),mix(a[0],78,away),mix(a[1],152,away),{size:mix(HAND,PALM,away),roll:mix(l,.10,away)});}
        else hand(POINT,q[0],q[1],{at:'tip',size:HAND,roll:lean(q[0],q[1])+.05*sin(m.t*1.3),k:still?1:ss(0,.18,m.t)});
        if(!o&&after<=0){c.globalCompositeOperation='lighter';put(glow('#fffaf0'),q[0],q[1],5.5+2*m.arm,.95);put(glow(tint()),q[0],q[1],13+4*sin(m.t*13),.75*m.arm);}
      }
      c.restore();
      // One or two words, always in the strip above the sheet.
      c.setTransform(dpr,0,0,dpr,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1;c.font='700 14px RDLabel,"Segoe UI",sans-serif';c.textBaseline='middle';
      const say=still?'':m.say;if(say){const tw=c.measureText(say).width;c.fillStyle='rgba(7,8,14,.82)';c.beginPath();c.roundRect(8,5,tw+22,26,7);c.fill();c.strokeStyle=page.tint;c.globalAlpha=.55;c.lineWidth=1;c.stroke();c.globalAlpha=1;c.fillStyle='#fff';c.fillText(say,19,18.5);}
      if(m.step!==last){last=m.step;onStep(m.step);}
    }
    function stop(clear=true){if(id!==null)cancel(id);id=null;on=false;if(clear)c.setTransform(1,0,0,1,0,0),c.clearRect(0,0,canvas.width,canvas.height);}
    function show(d,step=()=>{}){
      stop();page=d;onStep=step;last=NaN;const pts=d.points,at=[0];for(let i=1;i<pts.length;i++)at.push(at[i-1]+hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));path={pts,at,len:at.at(-1)};
      if(!glove){glove=picture||new root.Image();if(picture)ready=true;else{glove.onload=()=>{ready=true;if(page&&id===null&&reduced())paint(d.hold?1.9:HOLD+DRAW,true);};glove.src=SHEET;}}
      if(reduced()){paint(d.hold?1.9:HOLD+DRAW,true);onStep(-1);return;}
      from=now();on=true;let drawn=-99;
      // Thirty pictures a second is smooth here and leaves the show its time.
      const tick=n=>{if(doc.hidden||!canvas.isConnected){id=null;return;}id=frame(tick);if(n-drawn<30)return;drawn=n;paint(max(0,n-from)/1000);};
      id=frame(tick);again=()=>{if(on&&id===null&&!doc.hidden)id=frame(tick);};
    }
    // The desk window can be covered and come back. The lesson goes on.
    let again=()=>{};doc.addEventListener?.('visibilitychange',()=>again());
    return Object.freeze({show,stop,paint:t=>page&&paint(t),running:()=>id!==null});
  }
  return Object.freeze({create,moment,length,flock,SHEET,FRAMES,CELL,VIEW:Object.freeze(VIEW)});
});
