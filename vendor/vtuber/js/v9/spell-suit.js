// The rendered costumes. Modelled and lit in 3D ahead of time (next-spells/forge),
// shown here from a measured face. One pack per power: 21 head angles, a body,
// an arrival, and a light-only layer that the music drives.
// Reads its own artwork only. No camera pixels, storage or hand decisions.
// Units match spell-wear.js: the eye line is the origin, a face is 200 x 250.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellSuit=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,min,max,abs,floor,round,PI}=Math,ok=Number.isFinite,unit=x=>x>0?x<1?x:1:0;
  const KINDS=['fire','lightning','void','star','mech'],LEN=2.1,OUT=1,N=48,FIRST=5,AHEAD=6;
  const packs=new Map();let shown='',angle=10;
  // --- which picture ------------------------------------------------------
  function plan({age,remain,reduced}){
    if(reduced)return {come:-1,wear:1,fade:0};
    if(remain<OUT)return {come:min(N-1,max(0,floor(unit(remain/OUT)*N))),wear:0,fade:1};
    if(age<LEN)return {come:min(N-1,max(0,floor(age/LEN*N+1e-6))),wear:0,fade:1};
    // The last arrival picture melts into the parts that follow the head.
    const u=unit((age-LEN)/.22);return u<1?{come:N-1,wear:1,fade:1-u}:{come:-1,wear:1,fade:0};
  }
  function turn(yaw,was){
    if(!ok(yaw))return 10;
    const v=min(20,max(0,10+yaw*180/PI/3));
    return ok(was)&&abs(v-was)<.68?was:round(v);
  }
  const kick=shots=>{let k=0;for(const s of shots||[])if(s.age>=0)k=max(k,s.age<.08?2:s.age<.20?1:0);return k;};
  // --- the packs ----------------------------------------------------------
  function open(kind){
    if(packs.has(kind))return packs.get(kind);
    const p={meta:null,base:0,bytes:null,live:new Map(),failed:false};packs.set(kind,p);
    if(typeof root.fetch!=='function'||typeof root.createImageBitmap!=='function'){p.failed=true;return p;}
    root.fetch('/assets/v9/spells/'+kind+'.bin').then(r=>{if(!r.ok)throw Error(String(r.status));return r.arrayBuffer();}).then(b=>{
      const v=new DataView(b);if(v.getUint32(0,true)!==0x31535652)throw Error('pack');
      const n=v.getUint32(4,true);p.meta=JSON.parse(new TextDecoder().decode(new Uint8Array(b,8,n)));p.base=8+n;p.bytes=b;
      for(let i=0;i<FIRST;i++)want(p,'come',i);
    }).catch(()=>{p.failed=true;});
    return p;
  }
  // Decoding happens beside the page. A picture is drawn once it is ready.
  function want(p,group,i){
    const q=p.meta?.[group]?.[i];if(!q)return null;
    const key=group+i;let e=p.live.get(key);
    if(!e){
      e={q,art:null,glow:null,group,i,gone:false,ready:!q.art&&!q.glow};p.live.set(key,e);let left=0;
      for(const part of ['art','glow'])if(q[part]){
        left++;const s=q[part];
        root.createImageBitmap(new root.Blob([new Uint8Array(p.bytes,p.base+s.o,s.n)],{type:'image/webp'})).then(b=>{
          if(e.gone){b.close?.();return;}e[part]=b;if(!--left)e.ready=true;
        }).catch(()=>{if(!--left)e.ready=true;});
      }
    }
    return e;
  }
  function free(p,keep){
    for(const [key,e] of p.live)if(!keep(e)){e.gone=true;e.art?.close?.();e.glow?.close?.();e.art=e.glow=null;p.live.delete(key);}
  }
  const first=e=>e.group==='come'&&e.i<FIRST;
  function rest(){for(const p of packs.values())free(p,first);shown='';}
  function warm(kinds=KINDS){for(const k of kinds)open(k);}
  function best(p,group,i,back){
    const e=p.live.get(group+i);if(e?.ready)return e;
    let pick=null;for(const q of p.live.values())if(q.group===group&&q.ready&&(!pick||(back?abs(q.i-i)<abs(pick.i-i):q.i<=i&&(pick.i>i||q.i>pick.i))))pick=q;
    return pick;
  }
  // --- drawing ------------------------------------------------------------
  function put(c,e,a,light){
    if(!e||a<=.004)return false;
    const {art,glow}=e.q,was=c.globalAlpha,op=c.globalCompositeOperation;
    if(e.art){c.globalAlpha=was*a;c.drawImage(e.art,art.x,art.y,art.w,art.h);}
    if(e.glow&&light>.01){c.globalCompositeOperation='lighter';c.globalAlpha=was*a*unit(light);c.drawImage(e.glow,glow.x,glow.y,glow.w,glow.h);
      if(light>1){c.globalAlpha=was*a*unit(light-1);c.drawImage(e.glow,glow.x,glow.y,glow.w,glow.h);}c.globalCompositeOperation=op;}
    c.globalAlpha=was;return !!(e.art||e.glow);
  }
  // Shoulders hang from the neck. They take a quarter of a head tip and none of
  // the turn, which swings the eyes away from the middle of the body.
  const NECK=165;
  function trunk(f){
    const a=ok(f.tilt)?f.tilt:0,y=ok(f.yaw)?f.yaw:0,own=f.bodyW>0&&f.bodyH>0,sx=(own?f.bodyW:f.faceW)/200,sy=(own?f.bodyH:f.faceH)/250,b=a*.25;
    const swing=115*sin(y)*f.faceW/200,neck=NECK*sy-(own&&ok(f.bodyUp)?f.bodyUp:0);
    return {a:b,x:f.x-sin(a)*neck-cos(a)*swing+sin(b)*NECK*sy,y:f.eye+cos(a)*neck-sin(a)*swing-cos(b)*NECK*sy,sx,sy};
  }
  // The arrival is one picture of head and body. On a host whose head and body
  // differ in size it is laid down in strips that change width through the neck.
  // The sides change above the shoulders, so the cannons and wings hang from the
  // body. They go down first, as the worn body does, with the head over them.
  function drape(c,e,f,a,light){
    const hx=f.faceW/200,hy=f.faceH/250,bx=f.bodyW/200,by=f.bodyH/250,lift=f.lift||0,up=f.bodyUp||0,was=c.globalAlpha,op=c.globalCompositeOperation;
    const SIDE=112,at=(y,from,span)=>{const u=unit((y-from)/span),k=u*u*(3-2*u);return {k:hx+(bx-hx)*k,y:(hy*y-lift)*(1-k)+(by*y-up)*k};};
    const strips=(img,q,x0,x1,from,span)=>{
      x0=max(x0,q.x);x1=min(x1,q.x+q.w);if(x1-x0<.5)return;
      const cuts=[q.y];for(let i=0;i<=20;i++){const y=from+span*i/20;if(y>q.y&&y<q.y+q.h)cuts.push(y);}cuts.push(q.y+q.h);
      const sx=(x0-q.x)/q.w*img.width,sw=(x1-x0)/q.w*img.width;
      for(let i=1;i<cuts.length;i++){const y0=cuts[i-1],y1=cuts[i],m=at((y0+y1)/2,from,span).k,t=at(y0,from,span).y,b=at(y1,from,span).y;
        c.drawImage(img,sx,(y0-q.y)/q.h*img.height,sw,(y1-y0)/q.h*img.height,x0*m,t,(x1-x0)*m,b-t+(i<cuts.length-1?.3:0));}
    };
    // The star's wings rise past the ears. The line between them and the tiara
    // leans outward, so every feather keeps the body's size and stays straight.
    const winged=(img,q)=>{
      for(const own of [true,false]){
        c.save();c.translate(0,own?-up:-lift);c.scale(own?bx:hx,own?by:hy);c.beginPath();
        if(own){c.moveTo(-999,-999);c.lineTo(999,-999);c.lineTo(999,999);c.lineTo(-999,999);c.closePath();}
        c.moveTo(-152,-999);c.lineTo(152,-999);c.lineTo(152,-52);c.lineTo(143,-45);c.lineTo(105,10);c.lineTo(-105,10);c.lineTo(-143,-45);c.lineTo(-152,-52);c.closePath();
        c.clip('evenodd');c.drawImage(img,q.x,q.y,q.w,q.h);c.restore();
      }
    };
    const lay=(img,q)=>{if(f.element==='star'){winged(img,q);return;}strips(img,q,-1e3,-SIDE,-10,55);strips(img,q,SIDE,1e3,-10,55);strips(img,q,-SIDE,SIDE,70,100);};
    c.save();c.translate(f.x,f.eye);c.rotate(ok(f.tilt)?f.tilt:0);
    if(e.art){c.globalAlpha=was*a;lay(e.art,e.q.art);}
    if(e.glow&&light>.01){c.globalCompositeOperation='lighter';c.globalAlpha=was*a*unit(light);lay(e.glow,e.q.glow);if(light>1){c.globalAlpha=was*a*unit(light-1);lay(e.glow,e.q.glow);}c.globalCompositeOperation=op;}
    c.restore();return !!(e.art||e.glow);
  }
  // The part of the arrival that belongs to the head: over the ears, down to the chin.
  function crown(c){
    c.beginPath();c.moveTo(-230,-999);c.lineTo(230,-999);c.lineTo(230,-90);c.lineTo(150,-60);c.lineTo(118,0);c.lineTo(108,70);c.lineTo(62,128);c.lineTo(-62,128);c.lineTo(-108,70);c.lineTo(-118,0);c.lineTo(-150,-60);c.lineTo(-230,-90);c.closePath();c.clip();
  }
  function draw(c,f){
    if(!c||!KINDS.includes(f?.element)||![f.x,f.eye,f.faceW,f.faceH,f.age,f.remain].every(ok)||f.faceW<=0||f.faceH<=0)return false;
    if(shown!==f.element){if(shown){const old=packs.get(shown);if(old)free(old,first);}shown=f.element;angle=10;}
    const p=open(f.element);if(!p.meta)return false;
    const w=plan(f),leaving=f.remain<OUT&&!f.reduced,beat=f.reduced?0:unit(f.beat),i=w.come;
    angle=turn(f.yaw,angle);
    const recoil=f.element==='mech'&&!f.reduced?kick(f.shots):0;
    if(i>=0){for(let k=0;k<AHEAD;k++)want(p,'come',leaving?i-k:i+k);}
    if(leaving||f.age>LEN-.9||w.wear){want(p,'head',angle);if(!f.bare){for(let k=0;k<p.meta.body.length;k++)want(p,'body',k);want(p,'wing',0);}}
    // Face and eyes only: the body and wing pictures are not even unpacked.
    // The spinning star waits until the arrival pictures have been let go.
    if(w.wear&&i<0)for(let k=0;k<p.meta.prop.length;k++)want(p,'prop',k);
    if(w.wear){want(p,'head',min(20,angle+1));want(p,'head',max(0,angle-1));}
    free(p,e=>first(e)||(e.group==='come'?i>=0&&(leaving?e.i<=i+1&&e.i>i-AHEAD:e.i>=i-1&&e.i<i+AHEAD)||e.i===N-1&&w.come===N-1||!e.ready&&abs(e.i-i)<AHEAD||e===p.last:e.group==='head'?abs(e.i-angle)<4:true));
    const t=ok(f.t)?f.t%3600:0,pulse=f.reduced?.45:.42+.10*sin(t*2.3)+.85*beat;let any=false;
    const inHead=fn=>{c.save();c.translate(f.x,f.eye);c.rotate(ok(f.tilt)?f.tilt:0);if(f.lift>0)c.translate(0,-f.lift);c.scale(f.faceW/200,f.faceH/250);fn();c.restore();};
    // On a real camera the host's own neck, shoulders and hands stay free.
    if(w.wear&&!f.bare){
      const b=trunk(f);c.save();c.translate(b.x,b.y);c.rotate(b.a);c.scale(b.sx,b.sy);
      const back=best(p,'wing',0);
      if(back){const flap=f.reduced?0:.012*sin(t*1.9)+.030*beat;c.save();c.translate(0,190);c.scale(1+flap,1+flap*.8);c.translate(0,-190);any=put(c,back,1,pulse)||any;c.restore();}
      any=put(c,best(p,'body',recoil)||best(p,'body',0),1,pulse+(recoil?.7:0))||any;c.restore();
    }
    if(w.wear){
      inHead(()=>{any=put(c,best(p,'head',angle,true),1,pulse)||any;});
    }
    if(i>=0&&(w.fade>0)){
      let e=best(p,'come',i,leaving);if(!e&&p.last?.ready&&!p.last.gone)e=p.last;
      if(e){p.last=e;const heat=leaving?.9:.55+1.1*unit((f.age-LEN+.7)/.35)*(1-unit((f.age-LEN)/.3));const a=w.wear&&any?w.fade:1;if(f.bare)inHead(()=>{crown(c);any=put(c,e,a,heat+.4*beat)||any;});else if(f.bodyW>0&&f.bodyH>0)any=drape(c,e,f,a,heat+.4*beat)||any;else inHead(()=>{any=put(c,e,a,heat+.4*beat)||any;});}
    }
    return any;
  }
  // One jewelled star, turned through half a circle by "spin" (1 = once round).
  function star(c,x,y,size,spin,a){
    const p=packs.get('star'),n=p?.meta?.prop.length;if(!n||!(size>.3)||![x,y,spin,a].every(ok))return false;
    const e=best(p,'prop',floor((spin%1+1)%1*n),true);if(!e)return false;
    c.save();c.translate(x,y);c.rotate(a);c.scale(size/50,size/50);put(c,e,1,.6);c.restore();return true;
  }
  // Where the twin cannons end, in picture units.
  function muzzles(h){
    if(!h||![h.x,h.eye,h.faceW,h.faceH].every(ok))return [];
    const b=trunk(h);return [-1,1].map(s=>{const x=s*171*b.sx,y=59*b.sy;return {x:b.x+cos(b.a)*x-sin(b.a)*y,y:b.y+sin(b.a)*x+cos(b.a)*y};});
  }
  // Where each flying piece starts and locks: [start, length, x, y, x, y].
  const flight=kind=>packs.get(kind)?.meta?.fly||[];
  const status=()=>({shown,open:[...packs].map(([k,p])=>[k,p.failed?'failed':p.meta?p.live.size:'loading'])});
  return Object.freeze({draw,warm,rest,plan,turn,kick,star,muzzles,flight,status,LEN,KINDS});
});
