// THE AURA, in numbers (Ryan, Dec 31: "we just want subtle kind of aura, not an outline like thick overlay ... just a slight aura kind of
// flickering off him or fluttering off of him"). Small torn wisps come loose at the edge of the hair, the neck, the shoulders and the upper arms,
// each nearly unseen at its root and brightest a little way out, split, thin out, shed a little dust and are gone within about a third of a head. Between them the edge of the body is bare. body-glow.js draws what is counted here.
//   outline(bytes,w,h,step)   where the body is, from a small picture of it (0 to 255, first row on top)
//   step(dt,{look,face,on,quiet,swell,beat})   one step in time
//   mesh(out)                 triangles for this moment -> how many corners. NINE numbers a corner: x y  s q  a age  seed kind wide
//   lit()                     which part of the edge of the body has light beside it now, 0 to 1. A new wisp waits while it is over FULL
// Every wisp is a trail: points let go one after the other at one place on the body, carried by the same draught. So the root is always the
// youngest and softest part, and a body that moves away leaves its wisp behind in the air.
// Lengths: 1 is the height of the picture. No drawing, network, storage, camera or sound.
(function(root,make){
  'use strict';
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVAuraWisps=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const {min,max,abs,sin,cos,hypot,exp,sqrt,PI,round,floor,pow}=Math,ok=Number.isFinite,clamp=(x,l=0,h=1)=>max(l,min(h,x)),ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
  const NINE=9,CORNERS=9000,FULL=.20,SPARK=1.75,LEAN=.60,KIND={rise:0,lick:1,sink:2,thread:3,mote:4,glint:5,dash:6};
  function dice(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

  function create({seed=(Date.now()&0xffffff)}={}){
    const R=dice(seed),rnd=(a,b)=>a+(b-a)*R();
    let body=null,places=[],rim=[],trails=[],bits=[],due={},recent=[],T=0,face=null,look=null,strong=0,deep=.03,guess=false,was=null,calm=0,known=false;

    // ---- the body
    const at=(x,y)=>{if(!body)return 0;const {w,h,v,asp}=body;x=clamp(x/asp*w-.5,0,w-1.001);y=clamp(y*h-.5,0,h-1.001);const i=floor(x),j=floor(y),a=x-i,b=y-j,k=j*w+i;return mix(mix(v[k],v[k+1],a),mix(v[k+w],v[k+w+1],a),b);};
    /** the edge nearest to a place, straight out or straight in: a root stays on the body when it leans, and is never inside it */
    function edge(x,y,nx,ny){const d=.0035,In=at(x,y)>.5,s=In?1:-1;for(let i=1;i<=26;i++){const X=x+nx*d*i*s,Y=y+ny*d*i*s;if((at(X,Y)>.5)!==In)return[X,Y];}return null;}
    /** which side is out, from a wide look round */
    function away(i,j,w,h,v){let x=0,y=0;for(let b=-4;b<=4;b++)for(let a=-4;a<=4;a++){const p=clamp(i+a,0,w-1),q=clamp(j+b,0,h-1),d=v[q*w+p];x-=a*d;y-=b*d;}const l=hypot(x,y);return l>1e-6?[x/l,y/l]:[0,-1];}
    function outline(bytes,w,h,step=1,asp=.5625){
      const v=new Float32Array(w*h);let many=0;for(let i=0;i<v.length;i++){v[i]=bytes[i*step]/255;if(v[i]>.5)many++;}
      if(many<w*h*.004){body=null;places=[];rim=[];return false;}
      body={w,h,v,asp};places=[];rim=[];const In=(i,j)=>v[j*w+i]>.5,top=new Int16Array(w).fill(-1);
      for(let i=0;i<w;i++)for(let j=0;j<h;j++)if(In(i,j)){top[i]=j;break;}
      const shown=(i,j)=>{if(step<2)return false;for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)if(bytes[(clamp(j+b,0,h-1)*w+clamp(i+a,0,w-1))*step+1]>110)return true;return false;};
      const put=(i,j,weight)=>{const [nx,ny]=away(i,j,w,h,v);places.push({x:(i+.5)/w*asp,y:(j+.5)/h,nx,ny,weight,sure:shown(i,j)});};
      let first=h;for(let i=1;i<w-1;i++){const j=top[i];if(j>2){first=min(first,j);if(j<h*.80)put(i,j,.62);}}      // everything that looks up: hair, shoulders, arms
      for(let j=first+2;j<h*.72;j++){let l=-1,r=-1;for(let i=0;i<w;i++)if(In(i,j)){if(l<0)l=i;r=i;}if(l>2)put(l,j,.8);if(r>0&&r<w-3)put(r,j,.8);}      // and the sides down to the upper arms
      for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++)if(In(i,j)&&(!In(i-1,j)||!In(i+1,j)||!In(i,j-1)||!In(i,j+1)))rim.push([(i+.5)/w*asp,(j+.5)/h]);
      known=places.filter(p=>p.sure).length>places.length*.12;return places.length>0;
    }
    /** how much of the edge has light beside it, and whether this place would be next to it */
    function lit(px,py,room=0){
      if(!rim.length)return 0;const dots=[];for(const q of trails)for(const p of q.p)if(p.a*q.a>.05)dots.push([p.x,p.y,p.w*.7+.009]);
      if(px!==undefined)return dots.some(([x,y,w])=>hypot(x-px,y-py)<w+room);
      let n=0,all=0;for(let i=0;i<rim.length;i+=3){all++;const [x,y]=rim[i];for(const d of dots)if(abs(x-d[0])<d[2]&&hypot(x-d[0],y-d[1])<d[2]){n++;break;}}return n/all;
    }
    /** on Face Cam the shape is a guess, and it is widest of the person in the hollow between neck and shoulder: nothing starts there, unless the camera picture itself has shown the edge. Once it has shown enough of it, they start only there */
    const hollow=p=>{if(p.sure)return false;const x=abs(p.x-face.x)/face.u,y=(p.y-face.y)/face.u;return y>.42&&y<1.5&&x<1.25;};
    /** a free place, not where the last ones were */
    function choose(room){
      if(!places.length)return null;recent=recent.filter(q=>T-q[2]<1.6);      // a place is free again after a while, or a still host runs out of places
      for(let n=0;n<(known&&guess?40:14);n++){const p=places[floor(R()*places.length)];if(R()>p.weight||p.ny>.45||guess&&(known&&!p.sure||face&&hollow(p))||p.x<.07*body.asp||p.x>.93*body.asp)continue;      // not at the border of the picture, it would leave at once
        if(recent.some(q=>hypot(q[0]-p.x,q[1]-p.y)<room)||lit(p.x,p.y,room*.55))continue;recent.push([p.x,p.y,T]);while(recent.length>6)recent.shift();return p;}
      return null;
    }

    // ---- births
    const U=()=>clamp(face?.u||.15,.085,.27);
    function trail(kind,p,o){const q={kind,seed:R()*7,age:0,p:[],gone:0,hold:rnd(.15,.21),off:[p.x-face.x,p.y-face.y],n:[p.nx,p.ny],shed:0,ph:[rnd(0,6.3),rnd(0,6.3),rnd(0,6.3)],turn:R()<.5?-1:1,a:1,u:U(),sure:p.sure!==false,...o};trails.push(q);return q;}
    function dust(p,k){const u=U();bits.push({kind:KIND.mote,x:p.x+rnd(-.03,.03)*u,y:p.y-rnd(0,.04)*u,vx:rnd(-.12,.12)*u,vy:-rnd(.12,.36)*u*(k.lick?1.6:k.sink?-.5:1),age:0,life:rnd(.8,1.7)*(k.lick?.6:1),r:rnd(.0007,.0016),seed:R()*7,a:rnd(.45,1),ph:rnd(0,6.3)});}
    const born={
      rise(k){      // k.many counts little groups: about four small ones in the air for each
        const long=R()<k.grace*.42&&trails.filter(q=>q.long).length<2,p=choose(.055);if(!p||lit()>FULL-.03+.019*k.many)return .06;
        const life=k.life*(long?1.6:rnd(.7,1.25)),tall=k.reach*(long?rnd(1.7,2.3):rnd(.62,1.12)),wide=rnd(.55,1.02),o={long,life,emit:life*(long?.62:rnd(.50,.72)),v:tall/life*1.5,most:long?26:15,wide,flutter:k.flutter*rnd(.75,1.35),a:k.glow*rnd(.55,1),shed:floor(rnd(.3,1.7)+k.motes*.10)};
        const q=trail(KIND.rise,p,o);if(R()<.42)trail(KIND.rise,p,{...o,shed:0,wait:life*rnd(.05,.16),v:o.v*rnd(.6,.85),wide:wide*rnd(.5,.75),a:o.a*.75,life:life*rnd(.7,.9),emit:o.emit*.8,n:[q.n[0]+rnd(-.5,.5),q.n[1]]});      // some fork at the root
        return k.life*.19/max(.2,k.many+.12)*(R()<.3?rnd(.10,.4):rnd(.6,1.9));      // sometimes two follow close, then a pause
      },
      lick(k){      // fire: one or two quick small tongues close together, then a pause somewhere else
        const p=choose(.06);if(!p||lit()>FULL)return .06;const n=1+floor(R()*2.2);
        for(let i=0;i<n;i++){const q=i?places[clamp(places.indexOf(p)+round(rnd(-4,4)),0,places.length-1)]:p,life=rnd(.45,.85)*(i?.85:1);if(hypot(q.x-p.x,q.y-p.y)>.05)continue;trail(KIND.lick,q,{life,emit:life*.55,wait:i*rnd(.06,.16),v:rnd(1.1,2.1)*(i?.8:1),most:13,wide:rnd(.6,1.25),flutter:rnd(.6,1),a:rnd(.55,1),shed:R()<.5?1:0});}
        return rnd(.07,.22)/max(.3,k.lick);
      },
      sink(k){      // void: a thread of dark violet light found in the air beside the body, drawn down and round into it
        const p=choose(.07);if(!p||lit()>FULL)return .08;const life=rnd(1.2,2.0),turn=p.nx>=0?1:-1,far=rnd(.38,.78);
        trail(KIND.sink,p,{life,emit:life*.62,v:.55,most:22,wide:rnd(.6,1.1),flutter:.35,a:rnd(.65,1),turn,far,from:[p.nx*far*.75,p.ny*far*.6-far*.45]});
        return rnd(.16,.42)/max(.3,k.sink);
      },
      thread(k){      // lightning: hair-thin threads that stay rooted on the body, climb off it, glow up softly and die. Two or three round the person
        const p=choose(.17);if(!p)return .12;const u=U(),a=Math.atan2(p.ny-.9,p.nx*.9)+rnd(-.35,.35),l=u*rnd(.55,1.0),pts=[[0,0],[cos(a)*l,sin(a)*l]];
        for(let r=l*.24,g=0;g<4;g++,r*=.52)for(let i=pts.length-1;i>0;i--){const [x,y]=pts[i-1],[s,t]=pts[i],d=hypot(s-x,t-y)||1,o=rnd(-r,r);pts.splice(i,0,[(x+s)/2-(t-y)/d*o,(y+t)/2+(s-x)/d*o]);}
        const life=rnd(.60,.95);trail(KIND.thread,p,{life,hold:life,emit:0,pts,go:[p.nx*u*.10,-u*.10],a:rnd(.75,1)});
        if(R()<.45){const i=5+floor(R()*6),b=a+rnd(.5,1)*(R()<.5?-1:1),m=l*rnd(.22,.4),[x,y]=pts[i];trails.at(-1).twig=[[x,y],[x+cos(b+.3)*m*.4,y+sin(b+.3)*m*.4],[x+cos(b-.1)*m*.7,y+sin(b-.1)*m*.7],[x+cos(b)*m,y+sin(b)*m]];}
        return rnd(.16,.46)/clamp(k.thread,.4,1);
      },
      mote(k){
        const from=trails.filter(q=>q.kind<=2&&q.p.length>4),q=from[floor(R()*from.length)];if(!q)return .15;dust(q.p[floor(R()*q.p.length*.6)],k);
        return 1.5/max(.5,k.motes)*rnd(.4,1.6);
      },
      glint(k){      // star: a breath of rose dust leaves the body and carries two or three points that open slowly, shine once and close
        const p=choose(.13);if(!p)return .1;const u=U(),life=rnd(1.3,1.8),n=2+floor(R()*1.7);
        trail(KIND.rise,p,{life,emit:life*.5,v:.62/life*1.5,most:17,wide:rnd(.6,.9),flutter:.5,a:rnd(.85,1)});
        for(let i=0;i<n;i++)bits.push({kind:KIND.glint,tie:1,x:p.x-p.nx*.01*u,y:p.y-p.ny*.01*u,vx:p.nx*rnd(.14,.28)*u+rnd(-.04,.04)*u,vy:-rnd(.16,.30)*u,age:-i*rnd(.18,.34),life:rnd(1.7,2.5),r:rnd(.0135,.0245)*(i?.8:1),seed:R()*7,a:rnd(.8,1),ph:rnd(0,6.3)});
        return rnd(.45,.95)/max(.3,k.glint);
      },
      dash(k){      // a machine: equal sparks side by side, one direction, one length, that slide out from behind the body
        const p=choose(.17);if(!p)return .12;const u=U(),w=round(Math.atan2(p.ny-.5,p.nx)/(PI/4))*PI/4,x=cos(w),y=sin(w),n=2+floor(R()*2.5);
        for(let i=0;i<n;i++){const X=p.x-y*(i-(n-1)/2)*.12*u,Y=p.y+x*(i-(n-1)/2)*.12*u,e=edge(X,Y,p.nx,p.ny)||[X,Y];bits.push({kind:KIND.dash,tie:1,x:e[0]-x*.10*u,y:e[1]-y*.10*u,vx:x*SPARK*u,vy:y*SPARK*u,dx:x,dy:y,age:-i*.07,life:rnd(.86,.94),r:.0027,long:.23*u,seed:R()*7,a:1,ph:0});}
        return rnd(.30,.58)/clamp(k.dash,.4,1.5);
      }};

    // ---- one step in time
    function draught(q,p,t,dt){
      const u=q.u;
      if(q.kind===KIND.sink){      // round and down toward the place it belongs to
        const x=face.x+q.off[0],y=face.y+q.off[1]+.18*u,dx=x-p.x,dy=y-p.y,d=max(1e-4,hypot(dx,dy)),far=q.far*u,s=far/q.life*1.75,c=clamp(d/far);
        p.x+=(dx/d*s*.75-dy/d*q.turn*s*1.05*c)*dt;p.y+=(dy/d*s*.75+dx/d*q.turn*s*1.05*c+s*.20)*dt;p.x+=sin(p.y*46+t*1.3+q.ph[0])*q.flutter*.16*u*dt;p.near=ss(.10,.42,d/far);return;
      }
      const g=ss(.05,.75,p.age/(q.life*.6)),k=q.kind===KIND.lick?1.9:1,f=q.flutter*u*(q.kind===KIND.rise?.55:1);
      const side=(sin(p.y*(31*k)+t*1.7*k+q.ph[0])*.55+sin(p.y*(67*k)-t*2.6*k+q.ph[1])*.33+sin(p.x*41+p.y*120*k+t*3.9*k+q.ph[2])*.16)*g*f;
      const out=exp(-p.age*(q.kind===KIND.lick?3.4:2.1))*.50;
      const up=max(.45*q.v*u,q.v*u*(.72+.28*sin(p.age*2.1+q.ph[1])*g)*(1-.35*ss(.5,1,p.age/q.life))-q.n[1]*out*.4*q.v*u),cap=up*(q.kind===KIND.lick?.56:.50);
      p.x+=cap*Math.tanh((side+q.n[0]*out*q.v*u)/cap)*dt;p.y-=up*dt;
    }
    function step(dt,o={}){
      dt=clamp(dt,0,.1);if(o.face&&[o.face.x,o.face.y,o.face.u].every(ok))face=o.face;deep=o.deep??.03;guess=!!o.guess;look=o.look||look;strong=o.on??1;if(!face||!look)return;
      const n=max(1,Math.ceil(dt/.0251)),h=dt/n;
      const go=was&&face?[(face.x-was.x)/n,(face.y-was.y)/n]:[0,0];was=face;
      for(const b of bits)if(b.tie){const k=b.age<0?1:exp(-pow(b.age/.17,2));b.x+=go[0]*n*k;b.y+=go[1]*n*k;}      // a spark leaves with the body
      for(let i=0;i<n;i++)tick(h*(o.quiet?.45:1),!!o.quiet,o.swell||0,o.beat||0);
    }
    function tick(dt,quiet,swell,beat){
      T+=dt;const k=look;
      if(strong>.05&&places.length)for(const n of ['rise','lick','sink','thread','mote','glint','dash']){
        const want=n==='rise'?k.many*k.rise:n==='mote'?k.motes:k[n];if(!(want>.04)){due[n]=null;continue;}
        if(quiet&&(n==='thread'||n==='dash'||n==='lick'))continue;
        due[n]??=T+rnd(0,.35);
        if(n==='rise'&&T>=calm&&T<due[n]&&k.least>0&&trails.filter(q=>q.kind===KIND.rise&&q.age<q.life*.75).length<round(k.least*strong)){calm=T+rnd(.06,.30);due[n]=T;}      // no rank has an empty moment
        if(T<due[n])continue;due[n]=T+born[n](n==='rise'?{...k,many:want*(1+1.1*swell)}:k)*(1-.25*beat);
      }
      for(const q of trails){
        if(q.wait>0){q.wait-=dt;continue;}q.age+=dt;
        {let x=face.x+q.off[0],y=face.y+q.off[1];if(q.from){x+=q.from[0]*q.u;y+=q.from[1]*q.u;}
          else{const e=edge(x,y,q.n[0],q.n[1]);if(e)[x,y]=e;}      // the body has turned or leaned since: always from its edge
          if(q.root&&hypot(x-q.root[0],y-q.root[1])<.12){const k=1-exp(-dt/.04);x=mix(q.root[0],x,k);y=mix(q.root[1],y,k);}      // a sway is followed softly
          const go=q.root?[x-q.root[0],y-q.root[1]]:[0,0];q.root=[x,y];if(q.kind===KIND.thread)continue;
          // for its first four to six pictures a wisp is held by the body and goes with it as one piece. Then it lets go over about eight more, and its end lifts off too
          const loose=q.kind!==KIND.sink,c=loose&&q.age>q.hold?exp(-pow((q.age-q.hold)/.15,2)):1;
          for(const p of q.p){const k=loose?c:.94*exp(-pow(p.age/(q.life*.25),2));p.x+=go[0]*k;p.y+=go[1]*k;}
          if(!loose)q.src=[x,y];else if(q.age<=q.hold||!q.src)q.src=[x-q.n[0]*deep*q.u,y-q.n[1]*deep*q.u];else{q.src[0]+=go[0]*c;q.src[1]+=go[1]*c-q.v*q.u*.10*ss(0,.22,q.age-q.hold)*dt;}
          if(q.age<q.emit&&(!q.p.length||q.age-q.last>=q.emit/q.most)){q.last=q.age;q.p.push({x:q.src[0],y:q.src[1],age:0,a:0,w:0,near:1,q:q.age*q.v*q.u});}}
        if(q.kind<=KIND.lick&&q.p.length&&q.age>q.hold+.1){      // the body has moved on and left it behind: it goes out, it never hangs beside the person
          const e=q.p.at(-1);let d=9;for(const p of places)d=min(d,hypot(p.x-e.x,p.y-e.y));q.keep=min(q.keep??1,mix(q.keep??1,1-ss(.30,.62,d/q.u),1-exp(-dt/.09)));}
        const m=q.p.length,held=1-ss(q.hold,q.hold+.14,q.age);      // held: it is seen to come out at the edge
        for(let i=0;i<m;i++){const p=q.p[i];p.age+=dt;draught(q,p,T,dt);const l=p.age/q.life,e=i/max(1,m-1);
          if(q.kind===KIND.lick){p.w=q.u*q.wide*.095*(.30+.70*sin(PI*min(1,.16+.84*(1-e)*.9)))*(1-.45*l);p.a=ss(.02,.22,l)*(1-ss(.42,1,l))*ss(0,.30,e)*mix(ss(1.02,.62,e),1,held*.7);}
          else if(q.kind===KIND.sink){p.w=q.u*q.wide*(.085-.03*l)*(.25+.75*ss(0,.45,e));p.a=ss(0,.18,l)*(1-ss(.42,1,l))*ss(0,.42,e)*ss(1,.55,e)*p.near;}
          else{p.w=q.u*q.wide*(.040+.080*ss(0,.8,l))*(.35+.65*ss(0,.5,e));p.a=ss(0,.12,l)*(1-ss(.26,1,l))*1.06*ss(0,.30,e)*mix(ss(1,.84,e),1,held);}}      // light falls off along its length
        if(q.shed>0&&m>3&&q.age>q.life*(.62+.1*q.shed)){q.shed--;dust(q.p[floor(R()*min(3,m))],k);}
      }
      trails=trails.filter(q=>q.age<(q.kind===KIND.thread?q.life:q.life+q.emit)&&(q.age<q.emit||q.p.length>0||q.kind===KIND.thread));
      for(const b of bits){b.age+=dt;if(b.age<0)continue;
        if(b.kind===KIND.dash){const d=exp(-dt*2.6);b.x+=b.vx*dt;b.y+=b.vy*dt;b.vx*=d;b.vy*=d;}
        else{const w=b.kind===KIND.glint?.05:.24;b.x+=(b.vx+sin(b.y*38+T*1.4+b.ph)*w*U())*dt;b.y+=b.vy*dt;}}
      bits=bits.filter(b=>b.age<b.life);
    }

    // ---- triangles
    function mesh(out){
      let n=0;const put=(x,y,s,q,a,age,sd,kind,w)=>{if(n>=CORNERS)return;const i=n++*NINE;out[i]=x;out[i+1]=y;out[i+2]=s;out[i+3]=q;out[i+4]=a;out[i+5]=age;out[i+6]=sd;out[i+7]=kind;out[i+8]=w;};
      const ribbon=(p,sd,kind)=>{      // p: x y wide a age q
        const far=kind===3?1:3,m=p.length-1,N=[];let all=0;for(let i=1;i<=m;i++)all+=hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);const cap=kind===3?1:all*(kind===1?.32:.17);      // never wider than long: a short one is a small one
        for(let i=0;i<=m;i++){const a=p[max(0,i-far)],b=p[min(m,i+far)],x=b[0]-a[0],y=b[1]-a[1],d=hypot(x,y)||1,c=p[i],tight=kind===3?1:min(cap,d*(far*2)/max(1,min(m,i+far)-max(0,i-far))*.62)+1e-6;N.push([-y/d,x/d,tight*(1-exp(-c[2]/tight)),1]);}
        // never wider than the bend it follows, or its two sides cross and it folds into a bright star; a sharp corner is gone altogether
        if(kind!==3){for(let i=1;i<=m;i++){const A=N[i-1],B=N[i],x=p[i][0]-p[i-1][0],y=p[i][1]-p[i-1][1],turn=abs(Math.atan2(A[0]*B[1]-A[1]*B[0],A[0]*B[0]+A[1]*B[1])),along=max(0,(x*(A[1]+B[1])-y*(A[0]+B[0]))/2),most=turn<.02?1:.42*along/sin(min(turn,1.5));for(const q of [A,B])if(q[2]>most){q[3]=min(q[3],ss(.05,.8,most/q[2]));q[2]=most;}}
          for(const way of [1,-1])for(let i=way>0?1:m-1;i>=0&&i<=m;i+=way){const q=N[i],r=N[i-way],d=hypot(p[i][0]-p[i-way][0],p[i][1]-p[i-way][1]);q[2]=min(q[2],r[2]+d*.45);q[3]=min(q[3],r[3]+d*26);}}
        let L=null;for(let i=0;i<=m;i++){const c=p[i],[x,y,w,fade]=N[i],E=[[c[0]+x*w,c[1]+y*w,-1,c,fade],[c[0]-x*w,c[1]-y*w,1,c,fade]];
          if(L)for(const [X,Y,s,z,f] of [L[0],L[1],E[0],E[0],L[1],E[1]])put(X,Y,s,z[5],z[3]*f,z[4],sd,kind,z[2]);L=E;}};
      const upright=(kind,p)=>{if(kind>1)return p;const X=p.map(q=>q[0]),m=p.length-1;for(let i=m-1;i>=0;i--){const h=max(0,p[i+1][1]-p[i][1])*LEAN+1e-5;p[i][0]=p[i+1][0]+clamp(X[i]-X[i+1],-h,h);}return p;};      // a last guard: no piece lies flatter than about 30 degrees
      const soft=p=>{for(let r=0;r<3;r++){let x=p[0][0],y=p[0][1];for(let i=1;i<p.length-1;i++){const a=p[i][0],b=p[i][1];p[i][0]=.25*x+.5*a+.25*p[i+1][0];p[i][1]=.25*y+.5*b+.25*p[i+1][1];x=a;y=b;}}return p;};      // air has no corners
      for(const q of trails){
        if(q.kind===KIND.thread){const l=q.age/q.life,a=q.a*ss(0,.24,l)*(1-ss(.34,1,l)),z=q.root||[face.x+q.off[0],face.y+q.off[1]],x=z[0]-q.n[0]*deep*q.u+q.go[0]*q.age,y=z[1]-q.n[1]*deep*q.u+q.go[1]*q.age;
          for(const [g,pts] of [q.pts,q.twig].entries())if(pts)ribbon(pts.map(([a0,b0],i)=>{const e=i/(pts.length-1);return[x+a0,y+b0,.0085,a*(g?.55:1)*(g?1-e*.8:ss(0,.05,e)*(1-.72*e)),l,e];}),q.seed,3);continue;}
        if(q.p.length>2)ribbon(upright(q.kind,soft(q.p.map(p=>[p.x,p.y,p.w,p.a*q.a*(q.keep??1),clamp(p.age/q.life),p.q]))),q.seed,q.kind);
      }
      const quad=(x,y,ax,ay,bx,by,a,age,sd,kind,w)=>{for(const [s,q] of [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]])put(x+ax*s+bx*q,y+ay*s+by*q,s,q,a,age,sd,kind,w);};
      for(const b of bits){if(b.age<0)continue;const l=b.age/b.life;
        if(b.kind===KIND.dash){const v=.30+.70*hypot(b.vx,b.vy)/(SPARK*U());quad(b.x,b.y,-b.dy*b.r*2.4,b.dx*b.r*2.4,b.dx*b.long*v*.5,b.dy*b.long*v*.5,ss(0,.08,l)*(1-ss(.35,1,l)),l,b.seed,6,b.r);}
        else if(b.kind===KIND.glint){const a=b.a*(.16+.84*Math.pow(sin(PI*l),3))*ss(0,.16,l)*(1-ss(.8,1,l));quad(b.x,b.y,b.r,0,0,b.r,a,l,b.seed,5,b.r);}
        else quad(b.x,b.y,b.r*2.6,0,0,b.r*2.6,b.a*ss(0,.18,l)*(1-ss(.45,1,l))*(.72+.28*sin(T*(2.2+b.seed*.3)+b.ph)),l,b.seed,4,b.r);}
      return n;
    }
    const clear=()=>{trails=[];bits=[];due={};recent=[];was=null;calm=0;};
    return{outline,step,mesh,lit:()=>lit(),clear,blank(){body=null;places=[];rim=[];},trails:()=>trails,bits:()=>bits,places:()=>places,has:()=>places.length>0,at};
  }
  return{create,NINE,CORNERS,FULL,KIND};
});
