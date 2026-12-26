// The forms a host grows through, on their own face. Shared by the supercharge
// (spell-stage.js) and by the hype bar.
//
//   window.RVSpellForms.level(k, opts) -> true when something was painted
//
//   k     0 to 1, continuous. 0 is the plain host.
//           above .02  form 1: a thin outline runs round the edge of the face
//           above .34  form 2: the outline burns bright, with rays, and the eyes are lit
//           above .68  form 3: ruby enamel with molten gold runs in from the edge
//   opts  c         2D canvas context. All sizes below are in its current units.
//         x, eye    middle of the eye line        faceW, faceH  size of the face
//         tilt      radians, default 0            gap     half the eye distance in hundredths
//                                                         of half a face width, default 39
//         outline   measured edge of the face, [[x,y],...] or [{x,y},...] in order,
//                   at least 8 points. Left out: a face shape from faceW and faceH.
//         element   'gold' (default), 'fire', 'lightning', 'void', 'star', 'mech'
//         t         seconds                       beat    0 to 1, default 0
//         burst     0 to 1 while the form bursts. Left out or below 0: no burst.
//         eyes      false when the caller lights the eyes
//         alpha     default 1                     reduced true: nothing moves
//
//   RVSpellForms.warm() prepares the textures a few rows at a time and returns
//   true when they are all ready. level() never prepares anything itself.
//
// The eyes and the mouth stay clear. No camera pixels, files, storage, network.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVSpellForms=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,min,max,abs,floor,hypot,exp,PI}=Math,tau=PI*2,ok=Number.isFinite;
  const unit=x=>x>0?x<1?x:1:0,mix=(a,b,k)=>a+(b-a)*k,ss=(a,b,x)=>{const u=unit((x-a)/(b-a));return u*u*(3-2*u);};
  function hash(n){let k=(n|0)^0x195b9df;k=Math.imul(k^(k>>>16),0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}
  // deep: glow. hot: core light. metal: the molten seams. enamel: the plates.
  const INK={
    gold:{deep:[255,150,24],hot:[255,232,160],metal:[255,186,66],enamel:[150,6,30]},
    fire:{deep:[255,92,10],hot:[255,220,130],metal:[255,170,46],enamel:[146,8,14]},
    lightning:{deep:[30,120,255],hot:[205,240,255],metal:[120,206,255],enamel:[8,22,84]},
    void:{deep:[142,36,255],hot:[232,196,255],metal:[206,130,255],enamel:[34,4,62]},
    star:{deep:[255,34,110],hot:[255,226,190],metal:[255,196,96],enamel:[158,8,66]},
    mech:{deep:[255,48,14],hot:[255,214,140],metal:[255,150,50],enamel:[42,8,12]}};
  const css=(q,a)=>`rgba(${q[0]},${q[1]},${q[2]},${a})`;
  const FORMS=Object.freeze([.02,.34,.68]);
  // --- the textures ---------------------------------------------------------
  // Face space: the eye line is the origin, a face is 200 x 250.
  const L=-112,T=-122,W=224,H=276,S=1.25,PW=W*S,PH=H*S; // 280 x 345: 4.6 MB for all the textures
  // 0 over the eyes and the mouth, 1 where paint may lie.
  function clear(x,y){
    const e=hypot((abs(x)-44)/35,(y+1)/21),m=hypot(x/43,(y-83)/25);
    return ss(.95,1.42,min(e,m));
  }
  // Half width of the plain face shape at a height.
  function edge(y){const v=(y-16)/(y<16?110:116);return abs(v)>=1?0:91*Math.sqrt(1-v*v)*(v>.25?1-.20*ss(.25,1,v):1);}
  let field=null,row=0;const skins=new Map();
  function noise(x,y){const i=floor(x),j=floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),h=(a,b)=>hash(a*157+b*7919);return mix(mix(h(i,j),h(i+1,j),u),mix(h(i,j+1),h(i+1,j+1),u),v);}
  // How far each spot is from the nearest seam between plates, and its relief.
  function carve(y0,y1){
    for(let py=y0;py<y1;py++)for(let px=0;px<PW;px++){
      const x=L+px/S,y=T+py/S,i=py*PW+px,wide=edge(y),into=wide-abs(x);
      if(into<-3){field.a[i]=0;continue;}
      const wx=x+9*(noise(x*.05,y*.05)-.5),wy=y+9*(noise(x*.05+40,y*.05)-.5),gx=wx/27,gy=wy/27,ci=floor(gx),cj=floor(gy);let a=9,b=9,id=0;
      for(let j=-1;j<2;j++)for(let k=-1;k<2;k++){const n=(ci+k)*131+(cj+j)*977,dx=ci+k+.15+.7*hash(n)-gx,dy=cj+j+.15+.7*hash(n+5)-gy,d=hypot(dx,dy);if(d<a){b=a;a=d;id=n;}else if(d<b)b=d;}
      const top=ss(-40,-104,y),rim=max(1-ss(2,34,into),top);
      field.a[i]=clear(x,y)*ss(-2,2,into);field.seam[i]=(b-a)*27;field.rim[i]=rim;field.tone[i]=hash(id+3)+.5*(noise(x*.35,y*.35)-.5);
    }
  }
  function paint(kind){
    const q=INK[kind],make=()=>{const c=new root.OffscreenCanvas(PW,PH);return c;},art=make(),glow=make(),a=art.getContext('2d'),g=glow.getContext('2d'),A=a.createImageData(PW,PH),G=g.createImageData(PW,PH);
    for(let i=0,n=PW*PH;i<n;i++){
      const on=field.a[i];if(!on)continue;const s=field.seam[i],rim=field.rim[i],reach=ss(.10,.75,rim),seam=exp(-s*s/2.6)*(.30+.70*reach),heat=exp(-s/5)*(.2+.8*reach),tone=field.tone[i];
      const bevel=ss(1.5,7,s)*(1-ss(7,15,s)),lit=.45+.75*tone+.55*bevel,plate=on*reach*.80,o=i*4,m=unit(seam*1.25);
      for(let k=0;k<3;k++){A.data[o+k]=min(255,mix(q.enamel[k]*lit+q.metal[k]*heat*.42+42*bevel*tone,mix(q.metal[k],q.hot[k],m*m),m));G.data[o+k]=mix(q.deep[k],q.hot[k],m);}
      A.data[o+3]=255*max(plate,on*m*.96);G.data[o+3]=255*on*unit(seam*.8+heat*.34);
    }
    a.putImageData(A,0,0);g.putImageData(G,0,0);skins.set(kind,{art,glow});
  }
  let dead=false;
  function warm(){
    if(dead||skins.size===Object.keys(INK).length)return true;
    if(typeof root.OffscreenCanvas!=='function'){dead=true;return true;}
    try{
      if(!field){const n=PW*PH;field={a:new Float32Array(n),seam:new Float32Array(n),rim:new Float32Array(n),tone:new Float32Array(n)};row=0;return false;}
      if(row<PH){const to=min(PH,row+16);carve(row,to);row=to;return false;}
      const next=Object.keys(INK).find(k=>!skins.has(k));paint(next);
      if(skins.size===Object.keys(INK).length){field=null;return true;}
      return false;
    }catch{dead=true;field=null;return true;}
  }
  // --- the edge of the face ---------------------------------------------------
  const PLAIN=Array.from({length:40},(_,i)=>{const a=i*tau/40,c=cos(a),s=sin(a);return [91*c*(s>.25?1-.20*ss(.25,1,s):1),16+s*(s<0?110:116)];});
  function rim(o){
    const list=o.outline;if(!Array.isArray(list)||list.length<8)return PLAIN;
    const c=cos(o.tilt),s=sin(o.tilt),out=[];
    for(const p of list){const x=(p?.x??p?.[0])-o.x,y=(p?.y??p?.[1])-o.eye;if(!ok(x+y))return PLAIN;out.push([(x*c+y*s)*200/o.faceW,(y*c-x*s)*250/o.faceH]);}
    // A jumbled measurement would draw a star over the face.
    const r=out.map(([x,y])=>hypot(x/95,(y-18)/118));return min(...r)<.55||max(...r)>1.8?PLAIN:out;
  }
  function trace(c,p,k=1,dy=16){
    const at=i=>{const q=p[(i+p.length)%p.length];return [q[0]*k,dy+(q[1]-dy)*k];};
    c.beginPath();let a=at(-1),b=at(0);c.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);
    for(let i=0;i<p.length;i++){a=at(i);b=at(i+1);c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}
    c.closePath();
  }
  // Rays that stand on the edge and point away from the face, never over it.
  function rays(c,p,n,long,t,seed,beat){
    c.beginPath();
    for(let i=0;i<n;i++){const u=(i+.5*hash(seed+i))/n*p.length,j=floor(u),a=p[j%p.length],b=p[(j+1)%p.length],f=u-j,x=mix(a[0],b[0],f),y=mix(a[1],b[1],f),d=hypot(x,y-16)||1,nx=x/d,ny=(y-16)/d;
      if(ny>.72)continue;const l=long*(.35+.9*hash(seed+i*3))*(.80+.20*sin(t*(2+2*hash(i))+i*2.4)+.45*beat),w=1.5+2.4*hash(seed+i*7);
      c.moveTo(x-ny*w,y+nx*w);c.lineTo(x+nx*l,y+ny*l);c.lineTo(x+ny*w,y-nx*w);}
    c.fill();
  }
  function level(k,opts){
    const o=opts||{},c=o.c,q=INK[o.element]||INK.gold,kind=INK[o.element]?o.element:'gold';
    if(!c||!ok(k)||![o.x,o.eye,o.faceW,o.faceH].every(ok)||!(o.faceW>2&&o.faceH>2))return false;
    k=unit(k);const burst=ok(o.burst)&&o.burst>=0&&o.burst<1?o.burst:-1,alpha=ok(o.alpha)?unit(o.alpha):1;
    if(!alpha||k<=FORMS[0]&&burst<0)return false;
    const still=o.reduced===true,t=still?0:(ok(o.t)?o.t:0)%3600,beat=still?0:unit(o.beat),tilt=ok(o.tilt)?o.tilt:0;
    const one=ss(.02,.12,k),two=ss(.34,.44,k),three=ss(.68,.80,k),p=rim({...o,tilt});
    c.save();
    try{
      const base=c.globalAlpha*alpha;c.globalCompositeOperation='source-over';if(c.filter!==undefined)c.filter='none';c.shadowColor='transparent';c.lineCap=c.lineJoin='round';
      // The eyes first. They are lit by the same light as in every spell.
      if(o.eyes!==false&&two>0)try{root.RVSpellWear?.gaze?.(c,{x:o.x,eye:o.eye,faceW:o.faceW,faceH:o.faceH,tilt,gap:o.gap,t,beat,reduced:still,element:kind==='gold'?'fire':kind},alpha*two*(.70+.30*three));}catch{/* the rest goes on */}
      c.translate(o.x,o.eye);c.rotate(tilt);c.scale(o.faceW/200,o.faceH/250);
      // Form 3: plates of enamel and the molten seams between them.
      const skin=skins.get(kind);
      if(three>0&&skin){
        c.save();trace(c,p);c.clip();c.globalAlpha=base*three*.92;c.drawImage(skin.art,L,T,W,H);
        c.globalCompositeOperation='lighter';c.globalAlpha=base*three*(.34+.12*sin(t*2.1)+.44*beat);c.drawImage(skin.glow,L,T,W,H);c.restore();
      }
      c.globalCompositeOperation='lighter';
      const line=(w,col,a,s=1)=>{if(a<=.004)return;c.globalAlpha=base*unit(a);c.lineWidth=w;c.strokeStyle=css(col,1);trace(c,p,s);c.stroke();};
      // Form 1: it is drawn on, then a glint keeps running round it.
      const all=700,run=still?1:one;
      if(run<1)c.setLineDash([all*run,all]);
      line(6+2*beat,q.deep,(.22+.10*beat)*one);line(1.7,q.hot,.92*one);
      if(!still&&run>=1){c.setLineDash([46,all-46]);c.lineDashOffset=-(t*230%all);line(2.6,[255,255,255],.85*(1-.4*two));}
      c.setLineDash([]);
      // Form 2: wide light, a second line outside, and rays.
      if(two>0){
        line(38+14*beat,q.deep,two*(.17+.10*beat),1.05);line(17,q.deep,two*(.38+.16*beat),1.02);line(5.2,q.hot,two*(.80+.20*beat));line(2.6,q.metal,two*.95,1.12+.03*beat);
        c.globalAlpha=base*two*(.62+.25*beat);c.fillStyle=css(q.metal,1);rays(c,p,26,mix(42,58,three),t,11,beat);
      }
      if(three>0){
        line(4.4,q.metal,three,1.24+.03*beat);line(1.4,q.hot,three,1.24+.03*beat);line(26,q.deep,three*(.26+.14*beat),1.24);
        c.globalAlpha=base*three*(.50+.25*beat);c.fillStyle=css(q.hot,1);rays(c,p,18,116,t*1.3,57,beat);
      }
      // The burst: the outline flies apart in rings and pieces of the enamel.
      if(burst>=0){
        const u=burst,e=1-(1-u)**3,fade=(1-u)**1.6;
        for(let i=0;i<3;i++)line(mix(12,2,e)*(1-i*.22),i?q.deep:q.hot,fade*(.85-.2*i),1+(.9+.75*i)*e);
        c.globalAlpha=base*fade*.8;c.fillStyle=css(q.metal,1);rays(c,p,30,60+190*e,t,91,0);
        c.globalCompositeOperation='source-over';
        if(!still)for(let i=0;i<22;i++){const a=hash(i+400)*tau,s=p[floor(hash(i+421)*p.length)],v=(70+190*hash(i+431))*e,x=s[0]+cos(a)*v*.35+s[0]/90*v,y=s[1]+(s[1]-16)/110*v+70*u*u,r=(3+7*hash(i+441))*(1-u*.6),z=a+u*7*(hash(i+451)-.5);
          c.globalAlpha=base*fade;c.fillStyle=css(i%3?q.metal:q.enamel,1);c.beginPath();c.moveTo(x+cos(z)*r,y+sin(z)*r);c.lineTo(x+cos(z+2)*r*.8,y+sin(z+2)*r*.8);c.lineTo(x+cos(z+4)*r,y+sin(z+4)*r);c.closePath();c.fill();}
      }
    }finally{c.restore();}
    return true;
  }
  const status=()=>({ready:dead||skins.size===Object.keys(INK).length,off:dead,skins:skins.size});
  return Object.freeze({level,warm,status,clear,FORMS,KINDS:Object.freeze(Object.keys(INK))});
});
