// The show's plaque and medallions: one rendered picture (next-spells/forge/sign.py) used by the
// viewer banner, the Hatter's opening questions and the vote card. Pictures only. While it loads,
// or if it never does, ready() is false and every caller keeps its own drawing.
(function(root){
  'use strict';
  const doc=root.document;
  // Pixels in show-sign.webp: the plaque with its soft shadow, then eight 256 px medallions, then one brass tag.
  const PLATE={w:1200,h:344,edge:24,corner:84},CELL=256,TOP=344,TAG={x:1024,y:344,w:176,h:47,end:26};
  const ICON=Object.freeze({hand:0,mochi:1,heart:2,next:3,star:4,atom:5,notes:6,ask:7});
  const FONT='RVLabel,"Chakra Petch",Bahnschrift,"Segoe UI",sans-serif';
  let img=null,ok=false;
  function load(){
    if(img||!root.Image)return;
    img=new root.Image();img.decoding='async';
    img.onload=()=>{ok=img.naturalWidth===PLATE.w;};
    img.onerror=()=>{ok=false;};
    img.src='assets/v9/stage/show-sign.webp';
  }
  // The pieces of a stretched picture must meet on whole pixels, or the seams show as faint lines.
  function whole(c,xs,ys){
    const q=c.getTransform?.();
    return q&&q.a>0&&q.d>0&&!q.b&&!q.c?[xs.map(v=>(Math.round(v*q.a+q.e)-q.e)/q.a),ys.map(v=>(Math.round(v*q.d+q.f)-q.f)/q.d)]:[xs,ys];
  }
  // x,y,w,h is the metal itself. The shadow falls outside it. u is the size of the rail (1 = 720 wide picture).
  function frame(c,x,y,w,h,u=1){
    if(!ok)return false;
    const k=u/2,m=PLATE.edge*k,s=PLATE.corner,d=s*k,X=x-m,Y=y-m,W=w+2*m,H=h+2*m;
    if(W<2*d||H<2*d)return false;
    const sx=[0,s,PLATE.w-s,PLATE.w],sy=[0,s,PLATE.h-s,PLATE.h],[dx,dy]=whole(c,[X,X+d,X+W-d,X+W],[Y,Y+d,Y+H-d,Y+H]);
    for(let j=0;j<3;j++)for(let i=0;i<3;i++)
      c.drawImage(img,sx[i],sy[j],sx[i+1]-sx[i],sy[j+1]-sy[j],dx[i],dy[j],dx[i+1]-dx[i],dy[j+1]-dy[j]);
    return true;
  }
  function medal(c,icon,x,y,size){
    if(!ok||!(icon>=0&&icon<8))return false;
    c.drawImage(img,icon%4*CELL,TOP+(icon>>2)*CELL,CELL,CELL,x-size/2,y-size/2,size,size);
    return true;
  }
  // The small brass tag that hangs on a rail, with its word cut into the metal.
  function badge(c,value,x,y,w,h,px){
    if(ok){
      const e=TAG.end,d=e*h/TAG.h,[dx,dy]=whole(c,[x,x+d,x+w-d,x+w],[y,y+h]),sx=[0,e,TAG.w-e,TAG.w];
      for(let i=0;i<3;i++)c.drawImage(img,TAG.x+sx[i],TAG.y,sx[i+1]-sx[i],TAG.h,dx[i],dy[0],dx[i+1]-dx[i],dy[1]-dy[0]);
    }else{c.fillStyle='#e8a83e';c.fillRect(x+3,y+3,w-6,h-6);}
    c.save();c.textAlign='center';c.textBaseline='alphabetic';c.font='700 '+px+'px '+FONT;space(c,.6);
    const at=x+w/2+.3,line=y+h/2+px*.36;
    c.fillStyle='rgba(255,240,200,.75)';c.fillText(value,at,line+1.2);c.fillStyle='#2b0f04';c.fillText(value,at,line);
    c.restore();space(c,0);
  }
  // One soft highlight crossing the plaque. p runs 0 to 1.
  function sweep(c,x,y,w,h,p,a=1){
    if(p<=0||p>=1||a<=0)return;
    const at=x+w*(p*1.3-.15),b=w*.11;
    c.save();c.beginPath();c.rect(x+4,y+4,w-8,h-8);c.clip();c.globalCompositeOperation='lighter';
    c.transform(1,0,-.35,1,.35*(y+h/2),0);
    const g=c.createLinearGradient(at-b,0,at+b,0);
    g.addColorStop(0,'rgba(255,214,150,0)');g.addColorStop(.5,'rgba(255,224,176,'+(.2*a).toFixed(3)+')');g.addColorStop(1,'rgba(255,214,150,0)');
    c.fillStyle=g;c.fillRect(at-b,y,2*b,h);c.restore();
  }
  const space=(c,px)=>{try{c.letterSpacing=px+'px';}catch{/* no tracking */}};
  // Metal lettering that shrinks to fit and then trims. Returns the width drawn.
  function type(c,value,x,y,{px=30,min=px*.72,max=Infinity,align='left',metal='chrome',track=0,font=FONT}={}){
    let s=String(value||''),size=px;
    const set=()=>{c.font='700 '+size+'px '+font;space(c,track*size/px);};
    c.save();c.textAlign=align;c.textBaseline='alphabetic';set();
    let w=c.measureText(s).width;
    if(w>max){size=Math.max(min,size*max/w);set();w=c.measureText(s).width;}
    if(w>max){const chars=Array.from(s);while(chars.length>1&&w>max){chars.pop();s=chars.join('').trimEnd()+'…';w=c.measureText(s).width;}}
    c.lineJoin='round';c.lineWidth=Math.max(2,size*.12);c.strokeStyle='rgba(8,2,3,.92)';c.strokeText(s,x,y);
    if(metal==='chrome'||metal==='gold'){
      const g=c.createLinearGradient(0,y-size*.76,0,y+size*.04);
      for(const [k,v] of metal==='gold'?[[0,'#fff3cd'],[.45,'#ffcf6b'],[.55,'#dd8f2b'],[1,'#ffdc8f']]:
        [[0,'#ffffff'],[.46,'#efe8e3'],[.56,'#b9aea8'],[.66,'#fbf7f4'],[1,'#d6ccc6']])g.addColorStop(k,v);
      c.fillStyle=g;
    }else c.fillStyle=metal;
    c.fillText(s,x,y);c.restore();space(c,0);
    return w;
  }
  const api={ready:()=>ok,load,frame,medal,badge,sweep,type,ICON,FONT,PLATE};
  root.RVSignArt=api;
  if(doc)load();
})(typeof window!=='undefined'?window:globalThis);
