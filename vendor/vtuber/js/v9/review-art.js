// Shared by the private stage and the offline desk. The caller supplies only
// approved public fields and decoded art. No requests, timers or audio here.
(function(root) {
'use strict';
const TAU=Math.PI*2,cl=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const sat=(t,d)=>cl(t/d),out=x=>1-(1-cl(x))**4,ss=x=>{x=cl(x);return x*x*(3-2*x)};
// The Golden Buzzer card lands this long after it appears (Dec 25: was 2.8; the host felt it as a delay).
const GOLD_LANDS=1.6;
const span={arrive:6,intro:7.2,award:11.5,pass:9.5,gold:13.6,badge:9,boost:6,placed:7,wait:12};
const duration=k=>span[k]||6;
const words={fire:'Fire',gem:'Hidden Gem',solid:'Solid',promising:'Promising'};
const clean=(s,m=110)=>Array.from(String(s||'').replace(/[\x00-\x1F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim()).slice(0,m).join('');
// The one word a boost or a tip gets. Never an amount: that does not reach this file.
const tiers={moment:'MY MOMENT',next:'HEARD NEXT',serious:"SHOW YOU'RE SERIOUS",production:'PRODUCTION',boost:'BOOST',tip:'TIP',spark:'SPARK TIP'};
const gradable=v=>['A','B','C','D','F'].includes(v);
const safeChat=n=>typeof n==='number'&&n>=1&&n<=10&&Number.isFinite(n);
const hash=i=>{let x=Math.sin(i*73.192+93)*43751;return x-Math.floor(x)};
const copper='#ff405b',snow='#fff6e5',au='#ffca60',ice='#a1e5ff',dark='#0c070c';
const tint=(hex,a)=>hex+Math.round(255*cl(a)).toString(16).padStart(2,'0');
const metal=['#8e430c','#fff3b3','#d4831e','#fff0a9','#995017','#edac42','#fff4b2'];
function create({display='"RV Review", "DK Oxanium", "Bahnschrift", sans-serif',face='"Segoe UI", sans-serif',cond='"DK Chakra Petch", "Bahnschrift",sans-serif',atlas=null,medal=null,jewel=null,plaque=null,jet=null}={}) {
 let g,reduce=false,calm=false,life=6,accent=copper,accent2=au,hostTrim=null;
 const line=(x,y,x1,y1,p,w=1)=>{g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.strokeStyle=p;g.lineWidth=w;g.stroke()};
 const path=(arr,f=null,s=null,w=1)=>{g.beginPath();for(let i=0;i<arr.length;i+=2)if(i)g.lineTo(arr[i],arr[i+1]);else g.moveTo(arr[i],arr[i+1]);g.closePath();if(f){g.fillStyle=f;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=w;g.stroke()}};
 const rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 const roll=(x,y,a,b,r=0)=>{g.translate(x,y);g.rotate(r);g.scale(a,b)};
 function circle(x,y,r,col,stroke,w){g.beginPath();g.arc(x,y,r,0,TAU);if(col){g.fillStyle=col;g.fill()}if(stroke){g.lineWidth=w||1;g.strokeStyle=stroke;g.stroke()}}
 const grad=(x,y,X,Y,...cols)=>{let lg=g.createLinearGradient(x,y,X,Y);cols.forEach((c,i)=>lg.addColorStop(i/(cols.length-1),c));return lg};
 function haze(x,y,w,h,col,a){if(!a||w<.1||h<.1)return;g.save();g.translate(x,y);g.scale(1,h/w);const r=g.createRadialGradient(0,0,0,0,0,w);r.addColorStop(0,tint(col,a));r.addColorStop(.37,tint(col,a*.41));r.addColorStop(1,tint(col,0));rect(-w,-w,2*w,2*w,r);g.restore()}
 function print(s,x,y,px,col=snow,width=740,ft=display,align='left',weight=700,spacing=0){
   s=clean(s);if(!s||width<2)return;
   g.save();
   g.textBaseline='middle';g.textAlign=align;g.fillStyle=col;g.font=weight+' '+px+'px '+ft;
   if(spacing&&'letterSpacing' in g)g.letterSpacing=spacing+'px';
   if(g.measureText(s).width>width*1.22){
     const cs=Array.from(s);let l=0,h=cs.length;
     while(l<h){const i=Math.ceil((l+h)/2);if(g.measureText(cs.slice(0,i).join('')+'…').width>width*1.22)h=i-1;else l=i}
     s=cs.slice(0,l).join('').trimEnd()+'…';
   }
   g.fillText(s,x,y,width);g.restore();
 }
 function gleam(x,y,s,col,opacity){
   if(opacity<=0||s<=0)return;
   g.save();g.globalAlpha*=opacity;g.translate(x,y);
   haze(0,0,s*1.65,s*.65,col,.66);
   path([-s,0,-s*.1,-s*.08,0,-s*.62,s*.065,-s*.07,s,0,s*.07,s*.08,0,s*.64,-s*.08,s*.09],snow);
   g.restore()
 }
 function emblem(x,y,r,p,ink){
   g.save();g.translate(x,y);g.rotate(p);
   for(let i=0;i<3;i++){
    g.rotate(TAU/6);g.beginPath();g.ellipse(0,0,r,r*.39,0,0,TAU);g.strokeStyle=ink;g.lineWidth=Math.max(1.7,r*.061);g.stroke();
    circle(r*Math.cos(.5+i*1.3),r*.39*Math.sin(.5+i*1.3),r*.104,ink,dark,.8)
   }
   circle(0,0,r*.19,copper,snow,r*.04);g.restore()
 }
 function crop(img,x,y,w,h){
   if(!img||!(img.naturalWidth||img.width))return false;
   const W=img.naturalWidth||img.width,H=img.naturalHeight||img.height;
   if(!H||!W)return false;const z=Math.min(W/w,H/h);
   try{g.drawImage(img,(W-w*z)*.5,(H-h*z)*.5,w*z,h*z,x,y,w,h);return true}catch(_){return false}
 }
 function bounds(x,y,w,h,b=17){return [x,y+b,x+b,y,x+w-6,y,x+w,y+6,x+w,y+h-b,x+w-b,y+h,x+7,y+h,x,y+h-7]}
 function plate(x,y,w,h,t,fg,gem,kind){
   g.save();let edge=gem?grad(x,y,x+w,y+h,...metal):grad(x,y,x+w,y+h,fg,snow,fg,'#501126',tint(fg,.88));
   path(bounds(x+2,y+6,w,h),dark,'#14060a',3);
   path(bounds(x,y,w,h),edge,edge,2);
   path(bounds(x+3,y+3,w-6,h-6),gem?grad(x+63,y-20,x+200,y+h,'#753a15','#311709','#1a0a0c','#271307'):grad(x+108,y-37,x+166,y+h,'#473243','#211421','#100e19','#14101a'));
   path(bounds(x+6,y+7,w-12,h-13,14),tint(dark,.54),tint(gem?au:fg,.36),1.15);
   g.save();path(bounds(x+7,y+7,w-14,h-14,12));g.clip();
   haze(x+65,y,w*.65,h*1.44,fg,.32);
   haze(x+w,y+h,w*.4,h*.92,fg,.11);
   for(let i=0;i<20;i++){
     let u=x+w+20-i*6;
     line(u,y,u-65,y+h,tint(fg,.07*(1-i/20)),2)
   }
   if(!reduce){
    const q=(t+.02)%5.7;if(q>0&&q<1.45){
     const pos=x-120+q*w*1.19;
     path([pos-55,y,pos+25,y,pos-45,y+h,pos-125,y+h],grad(pos-145,y,pos+60,y,'#ffffff00','#fff4eb1b','#ffffff00'))
    }
   }
   g.restore();
   line(x+34,y+1,x+w*.48,y+1,grad(x,y,x+w*.48,y,tint(fg,0),snow,tint(fg,0)),2);
   // Only the time remaining follows the host on a result card. Keep the
   // grade, medal, buzzer and their backgrounds in their original colours.
   const frac=cl(1-t/life),trim=hostTrim||fg;
   path([x+19,y+h-7,x+19+(w-46)*frac,y+h-7,x+16+(w-46)*frac,y+h-4,x+16,y+h-4],trim);
   if(!reduce)gleam(x+17+(w-46)*frac,y+h-5,12,trim,.77);
   g.restore();
 }
 function grooves(x,y,r,t,col,spinning=true) {
   g.save();g.translate(x,y);g.rotate(reduce? .25:t*(spinning?1.3:.25));
   const disc=grad(-r*.86,-r,r,r,'#080712','#38323c','#0a0b10','#231625','#07080a');
   circle(0,0,r,disc,'#867587',1.95);
   for(let i=.4;i<1;i+=.042)circle(0,0,i*r,null,'#e3ecff25',i%2>.76?1:.55);
   for(let a of [.15,Math.PI+.15]){
    g.beginPath();g.arc(0,0,r*.968,a,a+.48);g.arc(0,0,r*.4,a+.48,a,true);g.closePath();g.fillStyle='#eeeaff25';g.fill()
   }
   circle(0,0,r*.37,col,'#fdf8fe35',1.1);circle(0,0,r*.31,null,'#ffffff88',1);
   circle(0,0,5,dark,'#fffbea94',1);g.restore();
 }
 function jacket(x,y,w,t,d,on){
   const src=d.coverImage||d.faceImage;
   const fg=accent;
   g.save();g.translate(x,y);
   if(!reduce){g.translate(-80*(1-on),0);g.rotate(-.16*(1-on))}
   const q=reduce?1:out((t-.26)/.87);
   grooves(w*.5+46*q,w*.5,w*.476,t,fg);
   g.save();g.translate(w*.5,w*.5);g.rotate(-.052*(reduce?1:on));g.translate(-w*.5,-w*.5);
   rect(-4,-3,w+7,w+9,'#070308');rect(-1,-1,w+2,w+2,grad(0,0,w,w,snow,'#311626',fg,'#d6a7a2'));
   rect(2,2,w-4,w-4,grad(0,0,w,w,'#551128','#170614','#340b1a'));
   if(!crop(src,3,3,w-6,w-6)){
     for(let i=0;i<25;i++)line(4+i*5,w-5,4+i*5,w-5-18*hash(i),tint(fg,.68),2);
     emblem(w*.5,w*.48,w*.335,t*.17,grad(0,0,w,w,snow,fg,snow))
   }
   path([2,2,2,w*.6,w*.73,2],grad(0,0,w*.4,w*.5,'#ffffff38','#ffffff00'));
   line(6,5,6,w-5,'#fff9ea77',1.35);g.restore();g.restore()
 }
 function labels(t,d,intro){
   let artist=clean(d.artist,44),title=clean(d.title,80);
   const video=d.media==='film'||d.media==='video';
   let n=reduce?1:out((t-.06)/.43);
   g.save();
   let h=intro?172:136,w=intro?670:615;
   g.translate(-w/2,-h/2);const fg=accent,rim=accent2;
   plate(0,0,w,h,t,fg,false,d.kind);
   let s=intro?160:128;
   jacket(-5,(h-s)*.5-2,s,t,d,n);
   let x=intro?217:180;
   g.save();g.globalAlpha*=reduce?1:ss((t-.13)/.23);g.translate(12*(1-n),0);
   let wide=w-x-21;
   let label=intro?d.ready?'UP NOW':'NOW PLAYING':video?'VIDEO IN QUEUE':'NEW SUBMISSION';
   for(let i=0;i<5;i++){const h=6+14*(reduce? .6:Math.abs(Math.sin(i*27+t*6)));rect(x+i*5,intro?36-h/2:28-h/2,3,h,rim)}
   print(label,x+34,intro?36:28,20,rim,wide-46,cond,'left',700,2.5);
   print((intro?title:artist)||title||artist,x,intro?87:68,intro?47:38,snow,wide);
   const secondary=intro?artist:title;
   if(artist&&title){
    if(intro&&d.faceImage){g.save();circle(x+15,133,16,dark,fg,2);g.clip();crop(d.faceImage,x-1,117,32,32);g.restore()}
    const off=intro&&d.faceImage?41:0;
    print(secondary,x+off,intro?133:105,intro?32:25,'#ffebf0',wide-off,face,'left',700)
   }
   g.restore();g.restore()
 }
 // Satin streamers originate behind an enamel pin. Keep every strand
 // inside the waist band so a celebration never hides a brow or smile.
 function rosette(x,y,r,t,actual,ink=au){
   g.save();roll(x,y,r/90,r/90);
   let metal1=grad(-66,-68,73,52,...metal),brass=grad(0,-85,0,83,...metal.slice().reverse());
   for(let sign of [1,-1]){
     g.save();g.scale(sign,1);g.rotate(-.3);
     path([1,33,49,36,56,121,28,103,8,120],grad(0,50,56,116,'#360912','#cf0a28','#720618','#cc1025'),metal1,2.5);
     line(46,56,51,111,'#f69a5a',1.9);line(14,60,15,106,'#f69a5a',1.9);
     g.restore()
   }
   const teeth=[];for(let i=0;i<36;i++){const a=i*TAU/36,r=i%2?81:90;teeth.push(Math.sin(a)*r,Math.cos(a)*r)}
   path(teeth,metal1,'#391406',2);circle(0,0,79,'#7a3b08',brass,4);
   circle(0,0,74,grad(-42,-48,42,68,'#ffcc67','#fff3ae','#a25d0d','#e1a348'),metal1,2);
   circle(0,0,69,grad(-42,-68,8,58,'#451616','#24060e','#8a1220'),'#64250b',3);
   for(let i=0;i<36;i++){let a=i*TAU/36;circle(Math.cos(a)*62,Math.sin(a)*62,i%3===0?2:1.05,metal1)}
   if(actual){g.save();circle(0,0,56);g.clip();crop(actual,-56,-56,112,112);g.restore()}
   else emblem(0,0,48,.16+(!reduce? .09*Math.sin(t*2):0),metal1);
   if(!reduce)gleam(Math.sin(t*1.3)*73,-Math.cos(t*1.3)*73,18,ink,ss(.6+.36*Math.cos(t*4)));
   g.restore()
 }
 function fireworks(t,punch,col){
   if(t<0||reduce)return;
   const tail=ss(t/.21)*(1-ss((t-1.8)/1.46));
   if(!tail)return;
   g.save();g.globalAlpha*=tail*punch;
   g.scale(1,.78);haze(-132,0,506,271,col,.49);
   g.save();g.translate(-143,-5);
   for(let i=0;i<29;i++){
    const a=hash(i)*TAU+t*.085;
    const e=out(t/.8),b=a+.009+.094*hash(i+25);
    let rx=(218+240*hash(i+11))*e,ry=(130+145*hash(i+22))*e;
    let lx=cl(rx*Math.cos(a),-288,505),ly=cl(ry*Math.sin(a),-244,217);
    if(Math.abs(lx)+Math.abs(ly)<80)continue;
    path([0,0,lx,ly,cl(rx*Math.cos(b),-288,505),cl(ry*Math.sin(b),-244,217)],grad(0,0,lx,ly,tint(col,.18),tint(col,.48*hash(i+56)),tint(col,0)))
   }
   g.restore();
   for(let i=0;i<54;i++){
     const p=cl((t-hash(i+8)*.46)/(1.7+hash(i+24)*1.4));if(p<=0||p>=1)continue;
     const sign=i%2===0?-1:1;
     const q=1-Math.pow(1-p,2.75);
     const x=(sign>0?400:280)*sign*q*(.19+.89*hash(i+4))-60*(1-q);
     const y=p*p*171-(65+263*hash(i+1))*q;
     const w=(i%4===0?14:5)*(1-p),v=ss(p/.18)*(1-ss((p-.54)/.46));
     g.save();g.translate(x,y);g.rotate(-sign*.4+p*3+hash(i+623)*6);g.globalAlpha*=v;
     if(i%6===0)gleam(0,0,w*1.6+5,col,.92);
     else path([-w,0,0,-2,2*w,0,0,2.6],grad(-w,0,w*2,0,tint(col,0),i%2?snow:col,col));
     g.restore()
   }
   g.restore();
 }
 // A narrow, slanted edge changes the two faces of the same plate.
 // No frame fades both sets of lettering out or superimposes them.
 function splitAt(t,len,w){
   if(t<=0)return -60;
   if(reduce||t>=len)return w+60;
   const u=t/len;
   return -60+(w+120)*(.72*u+.28*ss(u))
 }
 function clipSide(x,w,h,incoming){
   const far=incoming?-70:w+70;
   path([far,-25,x+24,-25,x-24,h+25,far,h+25]);g.clip()
 }
 function glint(x,w,h,col){
   if(reduce||x<=-48||x>=w+48)return;
   g.save();
   path(bounds(3,7,w-6,h-16,10));g.clip();
   const a=24-32*48/(h+50);
   const shine=grad(x+a-50,8,x+a+9,20,tint(col,0),tint(col,.16),tint(col,.66),snow,tint(col,0));
   path([x+a-54,7,x+a+12,7,x-a+12,h-9,x-a-54,h-9],shine);
   line(x+a,7,x-a,h-9,snow,2.4);
   line(x+a-17,7,x-a-17,h-9,tint(col,.54),1.2);
   gleam(x+a*.53,h*.23,19,col,.9);g.restore()
 }
 function bezel(t,d,compact=false){
   const k=d.kind;
   const prize=k!=='pass',small=k==='badge',pop=small?0:1.5;
   const main=prize?au:ice,leader=small?'CONGRATULATIONS':k==='pass'?'HOST REVIEW':'HOST AWARD';
   const grade=gradable(d.grade)?d.grade:'';
   const reveal=t-pop;
   const cur=d.word?words[String(d.word).toLowerCase()]||clean(d.word,28):d.quote?clean(d.quote,28):'';
   const guest=clean(d.artist),title=clean(d.title),sheet=Array.isArray(d.grades)&&d.grades.length===6&&d.grades.every((v,i)=>gradable(v)||(v==='N/A'&&(i===1||i===4)));
   const later=safeChat(d.chat)&&!small,at=k==='pass'?5.9:6.6;
   // A single retractable rail, unrolled only after the headline holds.
   const tail=later?at-.63:duration(k)-.74;
   const s=(!small&&sheet)?(reduce?+(t>3.02&&t<tail):ss((t-2.96)/.28)*(1-ss((t-tail)/.34))):0;
   const dims=small?155:192,w=678,h=dims;
   // The envelope stays put as the lettering turns over. The host is never
   // shrunk or recoloured by the reveal.
   if(prize)fireworks(reveal,1,au);
   g.save();g.translate(-w/2,-h/2);
   plate(0,0,w,h,t,main,prize,k);
   const pos=small?172:188,right=w-pos-24;
   const edge=small?w+60:splitAt(reveal,.33,w);
   if(edge<w+48){
    g.save();if(edge>-48)clipSide(edge,w,h,false);
    grooves(95,h*.5,72,t,main,true);emblem(95,h*.5,23,reduce? .2:t,snow);
    print('HOST REVIEW',pos,46,23,main,right,cond,'left',700,3.4);
    print(guest||title,pos,97,42,snow,right);
    if(reduce) print(guest?title:'',pos,144,26,snow,right,face);
    else {
      for(let i=0;i<29;i++){
        let q=cl(t/pop*29-i);rect(pos+i*15,137,11,19,'#ffffff17');
        if(q>0)rect(pos+i*15,137,11*q,19,main)
      }
    }
    g.restore();
    if(edge<=-48){g.restore();return}
   }
   const slide=reduce?1:out(reveal/.46);
   g.save();if(edge<w+48)clipSide(edge,w,h,true);
   g.translate(0,8*(1-slide));
   if(prize) {
    const scale=reduce?1:slide+.135*Math.sin(cl(reveal/.6)*Math.PI);
    if(medal?.width&&!d.badgeImage){
      const f=reduce?29:cl(Math.floor(reveal*30),0,29);
      const w=small?126:153,h=w*300/252;
      g.drawImage(medal,(f%6)*252,Math.floor(f/6)*300,252,300,90-w*.5,(dims-h)*.5,w,h);
      if(!reduce&&reveal>1)gleam(93+43*Math.sin(t*1.1),66-48*Math.cos(t*1.1),16,au,.72*ss((reveal-1)*3)*ss(Math.cos(t*2.4)));
     }else rosette(89,small?69:84,(small?72:81)*scale,t,d.badgeImage);
   }else jacket(13,h/2-62,124,t,d,1);
   const host=clean(d.host,34);
   g.save();g.translate(pos,0);
   const note=small||!host?leader:host.toUpperCase()+(prize?'  ·  AWARD':'  ·  REVIEW');
   if(small){
     print(note,0,30,22,main,right,cond,'left',700,1.8);
     print(guest||title,0,75,42,snow,right);
     print(clean(d.badge)||'Badge earned',0,119,29,main,right,face);
   }else {
     const pivot=later?splitAt(t-at,.29,right):-60;
     const mark=prize?cur||clean(d.badge)||'Badge earned':'Pass';
     const track=[guest,title].filter(Boolean).join('  /  ');
     if(pivot<right+48){
       g.save();if(pivot>-48)clipSide(pivot,right,h,false);
       print(note,0,28,23,main,right,cond,'left',700,1.4);
       print(mark,0,79,47,snow,right-(grade?86:0));
       if(grade){
         const gx=right-70;
         const color=prize?grad(0,46,0,101,'#ffe39a','#fff5b0','#f9bb4c'):main;
         path(bounds(gx,40,69,67,10),color,snow,1);
         print(grade,gx+34,78,56,'#301009',53,display,'center')
       }
       // The compact rail replaces these two lines. Hide them before it fades in.
       g.save();
       if(compact)g.globalAlpha*=1-ss(s*2.5);
       print(track,0,128,28,snow,right,face,'left',600);
       if(prize&&d.badge&&cur)print(d.badge,0,163,24,au,right,face);
       else if(!prize)print('Thank you for sharing',0,163,23,'#c8d9e9',right,face);
       else print('BADGE EARNED',0,163,21,au,right,cond,'left',700,2);
       g.restore();
       g.restore()
     }
     if(pivot>-48){
       g.save();if(pivot<right+48)clipSide(pivot,right,h,true);
       print(track,0,30,29,snow,right,face,'left',700);
       const half=Math.round(right*.5);
       const ember=prize?au:main;
       const iceInk=prize?'#aceeff':'#ffd297';
       line(half,56,half,170,'#ffffff42',1.6);
       print((host||'Host').toUpperCase(),0,70,21,ember,half-13,cond,'left',700,1.6);
       print(d.chatPoll?'CHAT POLL':'CHAT',half+21,70,21,iceInk,half-25,cond,'left',700,1.6);
       if(grade){
         path(bounds(0,93,69,70,10),grad(0,93,0,168,snow,ember),snow,1.2);
         print(grade,34,133,56,'#1d0f0d',53,display,'center');
         print(mark,82,129,29,snow,half-92,display);
       }else print(mark,0,129,39,snow,half-8,display);
       print(d.chat.toFixed(1),half+19,115,59,iceInk,half-100,display);
       print('/ 10',right,121,29,snow,68,display,'right');
       const pitch=(right-half-17)/20;
       for(let i=0;i<20;i++){
         const f=(reduce?1:out((t-at-.03)/.79))*d.chat*2-i;
         const u=half+20+i*pitch;
         rect(u,154,pitch-2,13,'#ffffff2b');
         if(f>0)rect(u,154,(pitch-2)*cl(f),13,i>15?snow:iceInk)
       }
       g.restore();glint(pivot,right,h,prize?ice:main)
     }
   }
   g.restore();
   if(s>.003){
     g.save();g.globalAlpha*=s;g.translate(8,compact?121:-58*s-3);
     path(bounds(0,0,w-16,59,9),compact?'#100b13':'#100b13f8',tint(main,.72),1.3);
     const heads=['BEAT','LYRICS','MIX','AUTH.','VOCALS','RADIO'];
     for(let i=0;i<6;i++){
       const x=11+i*108;let q=reduce?1:ss((t-2.96-i*.050)/.2);
       if(i)line(x-6,11,x-6,47,'#fff9d637');
       print(heads[i],x+46,15,21,main,96,cond,'center',700,.32);
       g.save();g.globalAlpha*=q;print(d.grades[i],x+46,42,30,snow,92,display,'center');g.restore()
     }
     g.restore();
   }
   g.restore();glint(edge,w,h,main);g.restore()
 }
 // Twin cold-spark fountains. Each trace samples the recent path of one
 // pellet under gravity. All motion stays outside the reaction close-up.
 function fountains(t,small,above){
   if(reduce||t<0||t>(small?3:5.5))return;
   const feed=small?1.15:3.45,peak=cl(above-95,132,small?254:472);
   const height=peak/470;
   const edge=ss(t/.09)*(1-ss((t-feed)/.98));
   const body=ss(t/.2)*(1-ss((t-feed)/1.65));
   const length=small?58:103;
   g.save();g.lineCap='round';g.globalAlpha*=small? .81:1;
   for(const side of [-1,1]){
     g.save();g.translate(side*(side===-1?319:336),61);g.scale(side,1);
     const tone=side===1?'#ff9746':'#ffcc57';
     if(edge>.003){
       g.save();g.globalAlpha*=edge;g.globalCompositeOperation='lighter';
       haze(2,-108*height,97,274*height,tone,.25);
       haze(1,-41*height,55,149*height,'#ffac3d',.54);
       for(let j=0;j<5;j++){
         const u=j*21+7*side,a=(j/4-.5)*.5+Math.sin(t*3+u)*.038;
         const z=(peak*.81+90*height*hash(u))*(.73+.24*Math.cos(t*3.1+u));
         const x=a*z;
         path([-2,0,x-14,-z,x+15,-z,7,0],grad(0,0,x,-z,'#fff4c0d0','#feb03942','#ff994000'));
       }
       g.restore()
     }
     // Staggered jets, with more hot streaks during the first accent.
     for(let i=0;i<length;i++){
       const id=i+317*(side+1)+37;
       const sz=hash(id+4),r=hash(id+17),a=hash(id+23);
       const period=1.04+r*.71;
       const offset=(i<25? .048:period)*a;
       if(t<offset)continue;
       const dt=(t-offset)%period,start=t-dt;
       if(start>feed)continue;
       const life=dt/period,burst=start<.051;
       const reach=peak*(.24+.79*hash(id+19))*(burst?1.14:1);
       const key=1-ss((life-.36)/.59);
       const f=1-ss((start-feed+.57)/.66);
       const opacity=key*f*(.52+.46*sz);
       if(opacity<.045)continue;
       const vel=(hash(id+97)-.47)*193;
       const drift=7*Math.sin(6*life+3.1*i)+3*Math.sin(11*life+i);
       const x=cl(vel*life+drift,-102,112),y=reach*(-4.1*life+4.27*life*life);
       if(y>32)continue;
       const k=(.87+sz*2.12)*(1-.68*life);
       const spread=cl((4.10-8.54*life)*reach*(.005+.019*hash(id+1)),-14,45);
       const dx=vel*.011;
       const pop=.64+.34*Math.sin(19*dt+id);
       g.save();g.globalAlpha*=opacity;
       if(i%4===0)line(x,y,x-dx*1.3,y+spread*1.16,'#ff751366',k*2.65);
       line(x,y,x-dx,y+spread,sz>.58?'#ffb039':'#ff8f25',k*1.38);
       line(x,y,x-dx*.62,y+spread*.65,pop>.4?'#fffbd8':'#ffe596',k);
       if(i%17===0&&pop>.66)gleam(x,y,6+8*sz,tone,pop);
       g.restore()
     }
     if(body>.002){
       g.save();g.globalCompositeOperation='lighter';
       haze(-2,-4,79,99,tone,.61*edge);
       gleam(-1,-44,31+18*body,au,.84*edge);g.restore()
     }
     g.restore()
   }
   g.restore();
 }
 // The press sends one sweep of light along the brass rail.
 function contactLight(t){
   if(reduce||t<=0||t>.83)return;
   const a=t/.83,x=-236+572*out(a),f=ss(a/.12)*(1-ss((a-.3)/.7));
   g.save();g.globalAlpha*=f;g.globalCompositeOperation='lighter';
   haze(x,83,177,27,'#ff9823',.6);gleam(x,84,55,au,.98);
   line(Math.max(-305,x-210),83,x,83,grad(x-214,83,x,83,'#f8942500','#ffd03688','#fffcd1'),3.3);
   g.restore()
 }
 // The host has pressed, the website has not answered. The plate of the Golden Buzzer's own build-up, and not a word or a
 // picture of an award: a ring of lights runs where the buzzer will stand once the answer is yes.
 function wait(t,d){
   const x=-195,left=218,run=reduce?0:t*13;
   g.save();g.translate(0,-4);
   haze(x,18,256,160,au,.6+(reduce?0:.14*Math.sin(t*2.25)));
   g.save();g.translate(-322,-88);
   plate(0,0,658,177,t,au,true,'gold');
   print('AT THE DESK',left,35,22,au,412,cond,'left',700,2.5);
   print(clean(d.host)||'The host',left,85,44,snow,404);
   if(!reduce)for(let i=0;i<33;i++){
     const base=20*(.22+Math.abs(Math.sin(7*i-t*13))*.7),far=Math.abs(i-(16+16*Math.sin(t*2.1)));
     rect(left+i*12.2,132-base/2,8,base,far<6?au:'#fff6eb39')
   }else print('One moment',left,132,30,au,409);
   g.restore();
   g.save();g.translate(-232,0);
   for(let i=0;i<24;i++){
     const a=i*Math.PI/12,on=reduce?.6:Math.max(0,1-((i-run)%24+24)%24/9);
     g.save();g.rotate(a);g.beginPath();g.arc(0,-62,3.4+2*on,0,7);g.fillStyle='#fff6eb39';g.fill();
     g.globalAlpha*=on;g.fillStyle=au;g.fill();g.restore()
   }
   g.restore();
   g.restore()
 }
 function gold(t,d,above){
   const release=t-GOLD_LANDS;
   const engaged=release>=0;
   const x=-195;
   let ease=reduce?Number(engaged):out(release/.55);
   if(engaged){
     if(above>278){fountains(release,false,above);fountains(release-6.7,true,above)}
     fireworks(release,1,au);
     if(!reduce)fireworks(release-6.7,.68,'#ffa136')
   }
   g.save();
   g.translate(0,-4);
   const burn=reduce? .35:.4+.28*Math.sin(t*2.25);
   haze(x,18,256,160,au,.45+burn*.44);
   // Keep the contact frame on the sound, not at the beginning of the roll.
   const n=reduce?0:cl(Math.floor(release*24)+5,0,19);
   const px=reduce?-232:x-42-3*ease;
   const size=(reduce?222:204+17*ease+10*Math.sin(sat(release,.68)*Math.PI));
   g.save();g.translate(-322,-88);
   plate(0,0,658,177,t,au,true,'gold');
   const left=218,ink=grad(0,30,0,117,'#ffcd67','#fff7d5','#ffdb70','#db8c2d');
   if(!engaged){
     let a=cl(t/GOLD_LANDS);
     print(d.replay?'GOLDEN BUZZER  /  REPLAY':'AT THE DESK',left,35,22,au,412,cond,'left',700,2.5);
     print(clean(d.host)||'The host',left,85,44,snow,404);
     if(!reduce){
      for(let i=0;i<33;i++){
       const rx=left+i*12.2,base=20*(.22+Math.abs(Math.sin(7*i-t*13))*.7);
       const on=i<33*a;
       rect(rx,132-base/2,8,base,on?au:'#fff6eb39')
      }
     }else print('Golden Buzzer',left,132,30,au,409);
   }else {
     g.save();
     // The winning artist must already be legible on the contact frame.
     if(!reduce){const settle=1-out(release/.23);g.translate(7*settle,0);g.globalAlpha*=1-.13*settle}
     const third=release>5.7&&!!d.host;
     print(d.replay?'REPLAY  /  GOLDEN BUZZER':'GOLDEN BUZZER',left,38,31,ink,415,display,'left',700,1.7);
     const lp=clean(d.artist)||clean(d.title);
     print(lp||'Awarded',left,89,45,snow,411);
     const by=clean(d.host);
     print(d.artist?d.title:'',left,third?126:136,third?27:30,'#ffdfa0',412,face,'left',700);
     if(third){g.save();g.globalAlpha*=reduce?1:ss((release-5.7)/.32);
       print('Awarded by '+by,left,155,20,'#f3d3b2',407,face,'left',600);g.restore()}
     g.restore()
   }
   g.restore();
   for(let i=0;i<2;i++){
    const a=reduce? .35:t*.8+i*2.2;
    g.save();g.translate(px,0);g.scale(1,.48);g.rotate(a*.15);
    g.beginPath();g.arc(0,0,size*.56,a,a+3.8);g.strokeStyle=grad(-100,0,100,0,'#ffad2c01','#ffd14bdb','#fffde3bf','#ffcd3700');g.lineWidth=i?3:1.7;g.stroke();g.restore()
   }
   if(atlas&&atlas.width){g.drawImage(atlas,(n%5)*352,Math.floor(n/5)*352,352,352,px-size*.5,-size*.5-6,size,size)}
   else rosette(px,-12,84,t,null);
   contactLight(release);
    if(!reduce&&engaged)gleam(px+36*Math.sin(release*1.26),-47+11*Math.sin(release),36,au,.54+.44*Math.sin(release*3.42));
   g.restore()
 }
 // --- The thank-you for a boost or a tip.
 // The plaque (ruby enamel over an engraved sunburst, milled gold, black chrome) and the stone are small local
 // renders. Everything that changes, the words, the time left and the light, is drawn on top of them. Until they
 // are decoded, the drawn plate and a drawn stone carry the same words in the same places.
 const part=fn=>{g.save();try{fn()}finally{g.restore()}};
 const engraved=y=>grad(0,y-15,0,y+15,'#fff8dc','#ffd873','#d08a2f','#ffe39a');
 function cut(s,s1){                                                  // the drawn stone
   const r=s*.31,a=s1*.35;
   circle(0,0,r*1.42,'#120b10','#5b4a52',1.5);circle(0,0,r*1.24,grad(-r,-r,r,r,...metal),'#3a1706',1.5);circle(0,0,r*1.02,'#2a0309');
   for(let i=0;i<16;i++){
     const p=a+i*TAU/16,q=p+TAU/16,lit=Math.sin(p*2+1)*.5+.5;
     path([r*Math.cos(p),r*Math.sin(p),r*Math.cos(q),r*Math.sin(q),r*.56*Math.cos((p+q)/2),r*.56*Math.sin((p+q)/2)],i%2?tint('#ff5a6a',.35+.6*lit):tint('#8d0719',.95));
   }
   const table=[];for(let i=0;i<8;i++)table.push(r*.56*Math.cos(a+i*TAU/8),r*.56*Math.sin(a+i*TAU/8));
   path(table,grad(-r*.5,-r*.6,r*.4,r*.6,'#ff9aa2','#c01029','#5a0312'),'#ffb3a8',1)
 }
 const CELL=200,CELLS=24;
 function stone(x,y,s,t,lit=0){
   part(()=>{
     g.translate(x,y);
     if(!jewel?.width){cut(s,reduce?1:t);return}
     const f=reduce?5:Math.floor(t*13)%CELLS;
     const image=()=>g.drawImage(jewel,(f%6)*CELL,Math.floor(f/6)*CELL,CELL,CELL,-s/2,-s/2,s,s);
     image();
     // The stone itself lights up when it lands: the same picture once more, added on top. No round glow behind it.
     if(lit>.01){g.globalCompositeOperation='lighter';g.globalAlpha*=lit;image()}
   })
 }
 // x, y, w and h are the plaque itself. The picture is a little larger, for its soft shadow.
 function slab(x,y,w,h,t,pic=plaque,fg='#ff405b',gem=true,from=176){
   if(!pic?.width){plate(x,y,w,h,t,fg,gem,'boost');return}
   const image=()=>g.drawImage(pic,x-16,y-18,w+32,202*h/168);
   part(()=>{if('imageSmoothingQuality' in g)g.imageSmoothingQuality='medium';image();
     // One pass of light from the stone to the far end, once, right after it lands. It brightens the engraved metal
     // and leaves the dark enamel dark. Five strips, each narrower than the last, so the light has no edge.
     // A slow computer and "less motion" do without.
     const q=(t-.5)/.85;
     if(!reduce&&!calm&&q>0&&q<1){
       const u=x+60+(w+90)*ss(q);
       g.globalCompositeOperation='lighter';g.globalAlpha*=.24*Math.sin(q*Math.PI);
       for(let i=0;i<5;i++){const n=88-i*17;path([u-n+22,y-4,u+n+22,y-4,u+n-22,y+h+4,u-n-22,y+h+4]);g.clip();image()}
     }
   });
   // The time left runs in the lower lip of the enamel, in the colour of the host's panels.
   const x0=x+from,x1=x+w-30,yy=y+h-24,frac=cl(1-t/life);
   rect(x0,yy,x1-x0,3,'#0a0205c0');
   if(frac>0)rect(x0,yy,(x1-x0)*frac,3,hostTrim||au)
 }
 // Engraved gold lettering: a dark cut above it, then the metal.
 const inlay=(s,x,y,px,w,align='left',space=2.4)=>{
   print(s,x,y-1.6,px,'#1c0306',w,cond,align,700,space);print(s,x,y,px,engraved(y),w,cond,align,700,space)};
 const land=t=>{const q=sat(t,.42);return reduce?{size:1,lit:0}:{size:1+.75*(1-q)**2*(q<1?1:0),lit:t<.42?0:.7*Math.max(0,1-(t-.42)/.62)**2}};
 const fit=(s,px,low,w,ft)=>{g.font='700 '+px+'px '+ft;const m=g.measureText(s).width;return m>w?Math.max(low,Math.floor(px*w/m)):px};
 function boost(t,d){
   const w=640,h=168,x=178,right=w-32,wide=right-x;
   const who=clean(d.artist,44)||'A fan',title=clean(d.title,80),word=tiers[d.tier]||tiers.boost;
   g.translate(-w/2,-h/2);slab(0,0,w,h,t);
   const drop=land(t);
   if(t>.05||reduce)stone(86,84,132*drop.size,t,calm?0:drop.lit);
   part(()=>{
     const n=reduce?1:out((t-.05)/.4);g.globalAlpha*=reduce?1:ss((t-.02)/.2);g.translate(14*(1-n),0);
     inlay('THANK YOU',x,40,30,220,'left',3);
     const size=fit(who,50,38,wide,display);
     print(who,x+1.5,86+2,size,'#1b0206',wide);print(who,x,86,size,snow,wide);
     if(title){inlay(word,right,41,fit(word,22,17,wide-206,cond),wide-222,'right',.8);print(title,x,127,fit(title,27,22,wide,face),'#ffe3e0',wide,face,'left',700)}
     else inlay(word,x,127,24,wide,'left',1.6)
   })
 }
 // --- A song or a film the audience can find on the site from now on.
 // The same plaque in black chrome. AI Radio shows the record in its sleeve, AIflix a wide still in a gold film frame;
 // the small ruby is the seal. Without a cover both carry the show's own emblem.
 function still(x,y,w,h,t,d,on){
   part(()=>{
     g.translate(x-(reduce?0:70*(1-on)),y);
     path(bounds(-3,-4,w+12,h+20,9),'#050306a8');
     path(bounds(-6,-13,w+12,h+26,10),grad(-6,-13,w+6,h+13,...metal),'#2c1004',1.4);
     // the holes of a film strip, cut through the gold
     for(let i=0,n=13,p=w/n;i<n;i++)for(const yy of [-9.5,h+4])rect(i*p+p*.24,yy,p*.52,5.5,'#1c0b06');
     path(bounds(-1.6,-1.6,w+3.2,h+3.2,4),'#120709');
     part(()=>{path(bounds(0,0,w,h,3));g.clip();
       if(!crop(d.coverImage||d.faceImage,0,0,w,h)){rect(0,0,w,h,grad(0,0,w,h,'#4a1120','#16060c','#2c0a13'));emblem(w*.5,h*.5,h*.33,t*.17,grad(0,0,w,h,snow,accent,snow))}
       path([0,0,w*.62,0,w*.2,h,0,h],grad(0,0,w*.5,h*.5,'#ffffff30','#ffffff00'))
     })
   })
 }
 function placed(t,d){
   const w=640,h=168,film=d.media==='film'||d.media==='video',x=film?240:196,right=w-32,wide=right-x;
   const title=clean(d.title,80)||clean(d.artist,44),who=clean(d.title,80)?clean(d.artist,44):'',n=reduce?1:out((t-.06)/.45);
   g.translate(-w/2,-h/2);slab(0,0,w,h,t,jet,au,true,x-2);
   part(()=>{g.globalAlpha*=reduce?1:ss((t-.02)/.16);if(film)still(26,30,188,106,t,d,n);else jacket(22,21,122,t,d,n)});
   const drop=land(t);
   if(t>.12||reduce)stone(right-16,40,60*drop.size,t,calm?0:drop.lit);
   part(()=>{
     const n=reduce?1:out((t-.08)/.4);g.globalAlpha*=reduce?1:ss((t-.05)/.2);g.translate(14*(1-n),0);
     inlay(film?'NOW ON AIFLIX':'NOW ON AI RADIO',x,41,30,wide-56,'left',2.6);
     const size=fit(title,47,34,wide,display);
     print(title,x+1.5,89+2,size,'#070509',wide);print(title,x,89,size,snow,wide);
     if(who)print(who,x,127,fit(who,27,22,wide,face),'#f2e4dc',wide,face,'left',700)
   })
 }
 // A sample says so, on every card: in its top right corner, on the new cards under the stone or the cover.
 const corner={arrive:[307,-68],intro:[335,-86],badge:[339,-77.5],award:[339,-96],pass:[339,-96],gold:[336,-92],boost:[-155,44],placed:[-155,44]};
 function practiceMark(k){
   const [r,y]=corner[k]||corner.award,w=118,x=r-w-20;
   path(bounds(x,y+13,w,26,7),grad(x,y+13,x,y+39,'#4a4450','#17131a','#0b080c'),'#e8c06f',1.4);
   print('PRACTICE',x+w/2+1,y+27,18,'#ffe6b0',w-14,cond,'center',700,1.6)
 }
 // A new drawing that stops halfway must not leave the canvas turned, cut or faded for whatever is drawn after it.
 // So its open saves are counted and closed, also after a mistake.
 function alone(fn){
   const c=g,save=c.save,back=c.restore;let open=0;
   c.save=()=>{open++;save.call(c)};c.restore=()=>{if(open){open--;back.call(c)}};
   try{c.save();fn()}finally{while(open){open--;back.call(c)}c.save=save;c.restore=back}
 }
 function draw(c,t,d,opts={}){
   if(!d||!Object.hasOwn(span,d.kind)||!Number.isFinite(t)||t<0)return false;
   life=d.secs>0?d.secs:duration(d.kind);if(t>=life)return false;
   // "An artist" is a safe word, not a name. Then the song title is the headline.
   if(d.artist==='An artist'&&d.title&&d.kind!=='intro'&&d.kind!=='placed')d={...d,artist:d.title,title:d.artist};
   let W=opts.width||c.canvas.width,H=opts.height||c.canvas.height;if(!W||!H)return false;
   g=c;g.save();
   try{
    reduce=opts.reduced===true;calm=opts.calm===true;
    const ok=x=>typeof x==='string'&&/^#[a-f\d]{6}$/i.test(x);
    accent=ok(opts.accent)?opts.accent:copper;
    accent2=ok(opts.edge)?opts.edge:'#ffd19b';
    hostTrim=ok(opts.accent)&&accent.toLowerCase()!==(root.RVColours?.palettes?.crimson?.[1]||'#ff636b')?accent:null;
    const done=life-t;
    let entry=reduce?1:out(t/.53),exit=ss(done/(reduce? .2:.38));
    const flash=ss(t/(reduce? .18:.24))*exit;
    if(flash<.001)return true;
    const s=Math.min(W/864,H/1180)*cl(opts.scale||1,.64,1.14);
    let cy=Number.isFinite(opts.y)?opts.y:H*.548;
    let cx=Number.isFinite(opts.x)?opts.x:W*.466;
    g.globalAlpha*=flash;
    g.translate(cx+(reduce?0:(1-entry)*(-152)+32*(1-exit)),cy+(reduce?0:21*(1-entry)+8*(1-exit)));
    g.scale(s,s*(reduce?1:.86+.14*entry));
    g.lineJoin='round';g.lineCap='round';g.imageSmoothingEnabled=true;
    if(d.kind==='intro'||d.kind==='arrive')labels(t,d,d.kind==='intro');
    else if(d.kind==='gold')gold(t,d,cy/s);
    else if(d.kind==='wait')alone(()=>wait(t,d));
    else if(d.kind==='boost')alone(()=>boost(t,d));
    else if(d.kind==='placed')alone(()=>placed(t,d));
    else bezel(t,d,opts.compactGrades===true);
    if(d.practice===true)alone(()=>practiceMark(d.kind));
    return true;
   } finally{g.restore();g=null}
 }
 return Object.freeze({draw,duration});
}
const api=Object.freeze({create,duration,GOLD_LANDS});
root.RVReviewArt=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
