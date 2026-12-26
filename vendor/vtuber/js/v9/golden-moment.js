// The Golden Buzzer (Dec 24 evening, Ryan: "golden confetti raining from above, everywhere ... huge applause, crowd roaring
// and cheering built in ... That's a huge, big moment"). This overrules the old "no confetti" rule, for the Golden Buzzer only.
//
// The card itself (review-art.js, review-moments.js) is not changed. This file stands in front of the artist: it draws the
// two grandest cards larger (the golden title, and the approval with the host's own badge), and when the buzzer lands it
// starts ONE moment: confetti over the whole picture, light, the crowd, and one event for the Mochis:
//   window 'rv-golden-moment'  { detail: { at, seconds } }
// The stage (rv27-stage.js) calls place(), back() and front() on its own canvas (720 x 1280). Every picture a piece needs is
// painted ahead, on an idle moment; the frames of the show only copy them. The face stays clear at every moment.
(function(root){
'use strict';
const SECONDS=11,LAND=root.RVReviewArt?.GOLD_LANDS??1.6,SPAN=13.6,RAIN=8.4,TAU=Math.PI*2;
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ss=x=>{x=cl(x);return x*x*(3-2*x)},out=x=>1-(1-cl(x))**4;
const hash=i=>{const x=Math.sin(i*91.17+17.3)*43758.5453;return x-Math.floor(x)};
const now=()=>root.performance.now()/1000;
const DISPLAY='RVNumber,"RV Review",Bahnschrift,sans-serif',LABEL='RVLabel,Bahnschrift,sans-serif',FACE='"Segoe UI",Arial,sans-serif';
const METAL=['#8a4a10','#ffe9a3','#c98522','#fff6cf','#a35a13','#f2bd52','#fff1ad'];
const clean=(s,n=60)=>Array.from(String(s||'').replace(/[\x00-\x1F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim()).slice(0,n).join('');
const canvas=(w,h)=>{const c=root.document?.createElement?.('canvas');if(!c)return null;c.width=w;c.height=h;return c};
let live=null,room=null,box=null,atlas=null,emblem=null,bits=null,rays=null,burst=null,sounds=true;
const done=new WeakSet();

// ---- the pieces, painted once: foil in five golds and a little crystal, each at six angles of its tumble
const FOILS=[['#fff7cf','#f6c44c','#a8660f'],['#ffe28a','#e79f22','#7d4308'],['#fffbe6','#ffd977','#c98a25'],['#ffd05a','#c47a12','#5f3004'],['#fffef8','#f3e6cf','#b99b6b']];
const CELL=40,TURNS=6;
function paintBits(){
  const c=canvas(CELL*TURNS,CELL*(FOILS.length+1));if(!c)return;
  const g=c.getContext('2d');if(!g)return;
  FOILS.forEach((f,j)=>{for(let i=0;i<TURNS;i++){
    const k=Math.cos(i/TURNS*Math.PI),w=Math.max(2.2,Math.abs(k)*20),h=30-4*Math.abs(k);
    g.save();g.translate(CELL*(i+.5),CELL*(j+.5));
    const m=g.createLinearGradient(-w/2,-h/2,w/2,h/2);
    m.addColorStop(0,k>=0?f[0]:f[1]);m.addColorStop(.45,f[1]);m.addColorStop(.55,k>=0?f[0]:f[2]);m.addColorStop(1,f[2]);
    g.beginPath();g.moveTo(-w/2,-h/2);g.quadraticCurveTo(0,-h/2+5*k,w/2,-h/2);g.lineTo(w/2,h/2);g.quadraticCurveTo(0,h/2+5*k,-w/2,h/2);g.closePath();
    g.fillStyle=m;g.fill();g.strokeStyle='#fff6d08c';g.lineWidth=1;g.stroke();g.restore();
  }});
  // a curled streamer, at six moments of its turn
  for(let i=0;i<TURNS;i++){
    g.save();g.translate(CELL*(i+.5),CELL*(FOILS.length+.5));g.lineCap='round';
    for(let y=-17;y<17;y+=1.5){const a=y*.33+i/TURNS*TAU,l=.5+.5*Math.cos(a);
      g.strokeStyle='rgb('+Math.round(150+105*l)+','+Math.round(88+150*l)+','+Math.round(15+150*l*l)+')';g.lineWidth=5;
      g.beginPath();g.moveTo(Math.sin(a)*8,y);g.lineTo(Math.sin(a+.5)*8,y+1.5);g.stroke()}
    g.restore();
  }
  bits=c;
}
function paintLight(){
  const c=canvas(512,512),b=canvas(256,256);if(!c||!b)return;
  let g=c.getContext('2d');if(!g)return;
  g.translate(256,256);
  for(let i=0;i<18;i++){
    const a=i*TAU/18+hash(i)*.16,w=.045+.06*hash(i+40),m=g.createRadialGradient(0,0,10,0,0,256);
    m.addColorStop(0,'rgba(255,236,170,.75)');m.addColorStop(.5,'rgba(255,190,70,.26)');m.addColorStop(1,'rgba(255,160,30,0)');
    g.fillStyle=m;g.beginPath();g.moveTo(0,0);g.arc(0,0,256,a-w,a+w);g.closePath();g.fill();
  }
  rays=c;g=b.getContext('2d');g.translate(128,128);
  const m=g.createRadialGradient(0,0,0,0,0,128);
  m.addColorStop(0,'rgba(255,252,232,1)');m.addColorStop(.12,'rgba(255,232,160,.8)');m.addColorStop(.4,'rgba(255,180,50,.26)');m.addColorStop(1,'rgba(255,140,20,0)');
  g.fillStyle=m;g.fillRect(-128,-128,256,256);
  for(let i=0;i<12;i++){g.save();g.rotate(i*TAU/12);const l=g.createLinearGradient(0,0,i%2?84:126,0);l.addColorStop(0,'rgba(255,255,240,.95)');l.addColorStop(1,'rgba(255,205,90,0)');
    g.fillStyle=l;g.beginPath();g.moveTo(0,-3.4);g.lineTo(i%2?84:126,0);g.lineTo(0,3.4);g.closePath();g.fill();g.restore()}
  burst=b;
}

// ---- the crowd: the app's own applause and cheers, layered and doubled, over a roar made here from shaped noise
const FILES={applause:'assets/sfx/applause.mp3',cheer:'assets/sfx/cheer.mp3',yee:'assets/sfx/mochi-cheer.mp3'};
const crowd={ctx:null,buf:{},asked:false,until:0,gain:null};
function hearCrowd(){
  if(crowd.asked||!root.fetch)return;crowd.asked=true;
  const C=root.AudioContext||root.webkitAudioContext;if(!C)return;
  try{crowd.ctx=new C()}catch{return}
  for(const k in FILES)root.fetch(FILES[k]).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>crowd.ctx.decodeAudioData(a)).then(b=>{crowd.buf[k]=b}).catch(()=>{});
  // It sleeps until a buzzer lands: an open sound device costs the computer something all evening.
  crowd.ctx.suspend?.()?.catch?.(()=>{});
  const n=crowd.ctx.sampleRate*3,b=crowd.ctx.createBuffer(1,n,crowd.ctx.sampleRate),d=b.getChannelData(0);
  let low=0;for(let i=0;i<n;i++){low+=.09*((Math.random()*2-1)-low);d[i]=low*2.6}
  // its end runs into its start, so the loop has no click
  for(let i=0;i<4000;i++)d[i]=d[i]*(i/4000)+d[n-4000+i]*(1-i/4000);
  crowd.roar=b;crowd.roarEnd=(n-4000)/crowd.ctx.sampleRate;
}
function cheer(){
  const c=crowd.ctx;if(!sounds||!c)return;
  try{
    if(c.state==='suspended')c.resume()?.catch?.(()=>{});
    const t=c.currentTime+.02,main=c.createGain(),press=c.createDynamicsCompressor();
    press.threshold.value=-14;press.ratio.value=8;press.attack.value=.004;press.release.value=.2;
    main.gain.setValueAtTime(.0001,t);main.gain.linearRampToValueAtTime(.95,t+.12);main.gain.setValueAtTime(.95,t+SECONDS-4.2);main.gain.linearRampToValueAtTime(0,t+SECONDS-.2);
    main.connect(press);press.connect(c.destination);
    const play=(b,at,vol,rate=1,loop=0,pan=0)=>{if(!b)return;const s=c.createBufferSource(),v=c.createGain();s.buffer=b;s.playbackRate.value=rate;v.gain.value=vol;
      if(loop){s.loop=true;s.loopEnd=loop}
      s.connect(v);const p=c.createStereoPanner?.();if(p){p.pan.value=pan;v.connect(p);p.connect(main)}else v.connect(main);
      s.start(t+at);s.stop(t+SECONDS)};
    const a=crowd.buf.applause;
    if(a)for(let i=0;i<10;i++){const at=i*Math.max(.8,a.duration*.62);if(at>SECONDS-2)break;play(a,at,.8,i%2?.94:1.03,0,i%2?.45:-.45)}
    play(crowd.buf.cheer,0,.95,1,0,-.3);play(crowd.buf.cheer,.35,.7,.88,0,.4);play(crowd.buf.cheer,3.1,.75,1.06,0,.1);play(crowd.buf.cheer,5.6,.5,.93,0,-.4);
    play(crowd.buf.yee,.5,.75);play(crowd.buf.yee,3.9,.5,1.08,0,.4);
    if(crowd.roar)for(const [hz,q,vol,pan] of [[520,.7,.9,-.5],[980,.9,.55,.5]]){
      const s=c.createBufferSource(),f=c.createBiquadFilter(),v=c.createGain();s.buffer=crowd.roar;s.loop=true;s.loopEnd=crowd.roarEnd;
      f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(hz*.7,t);f.frequency.linearRampToValueAtTime(hz*1.25,t+.9);f.frequency.linearRampToValueAtTime(hz,t+SECONDS);
      v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(vol,t+.7);v.gain.setValueAtTime(vol,t+3);v.gain.linearRampToValueAtTime(vol*.45,t+SECONDS-2);
      s.connect(f);f.connect(v);const p=c.createStereoPanner?.();if(p){p.pan.value=pan;v.connect(p);p.connect(main)}else v.connect(main);
      s.start(t);s.stop(t+SECONDS)}
    crowd.gain=main;crowd.until=now()+SECONDS;
    clearTimeout(crowd.rest);crowd.rest=setTimeout(()=>{if(now()>=crowd.until)c.suspend?.()?.catch?.(()=>{})},SECONDS*1000+800);crowd.rest.unref?.();
  }catch{/* the picture has the moment without its sound */}
}
// The press is heard at once: trumpets that climb to the landing. LIVE Link's main window makes them (picture-sound.js).
const rung=new WeakSet();let rising=false,told=false;
function rise(d,t){
  if(rung.has(d))return;rung.add(d);
  if(d.rang||!sounds||t>.6||!root.RVPictureSound?.play('gold-rise',{len:LAND-t}))return;   // rang: they sounded before the picture was restarted
  d.rang=true;
  rolling=false;rising=told=true;crowd.until=now()+LAND-t+.3;
}
// The host pressed and the website has not answered: a drum roll, once for each press. It says nothing of an award.
const rolled=new WeakSet();let rolling=false;
function roll(d){
  if(rolled.has(d))return;rolled.add(d);
  if(sounds&&root.RVPictureSound?.play('gold-wait')){rolling=true;crowd.until=now()+12}
}
function quiet(){
  if(!rolling)return;
  rolling=false;crowd.until=0;root.RVPictureSound?.stop('gold-wait');
}
function hushCrowd(){
  if(told){told=rising=false;crowd.until=0;root.RVPictureSound?.stop('gold')}
  if(!crowd.gain)return;
  try{const t=crowd.ctx.currentTime;crowd.gain.gain.cancelScheduledValues(t);crowd.gain.gain.setTargetAtTime(0,t,.05);const g=crowd.gain;setTimeout(()=>{try{g.disconnect()}catch{}},400)}catch{}
  crowd.gain=null;crowd.until=0;
}

let asked=false;
function prepare(){
  if(asked)return;asked=true;
  const soon=f=>root.requestIdleCallback?root.requestIdleCallback(f,{timeout:4000}):setTimeout(f,300);
  soon(()=>{paintBits();soon(()=>{paintLight();soon(hearCrowd)})});
}
function start(d){
  if(done.has(d))return;done.add(d);
  rising=false;const heard=d.landed===true;d.landed=true;
  if(!heard&&sounds&&root.RVPictureSound?.play('gold-land'))told=true;
  if(!bits)paintBits();if(!rays)paintLight();
  live={t:now(),d};
  if(!heard)cheer();
  try{root.dispatchEvent?.(new root.CustomEvent('rv-golden-moment',{detail:{at:Date.now(),seconds:SECONDS}}))}catch{/* the Mochis miss one party */}
  root.RVStage?.redraw?.();
}
const age=()=>live?now()-live.t:-1;
const active=()=>{if(live&&age()>=SECONDS)live=null;return !!live};

// ---- where the words may stand: the tallest free band above or below the face, off the sign and the companion's strip
// A tall head leaves little over the hair; then the words may come down over the hair, never to the brows.
const roomy=r=>r&&r.bottom-r.top>=190;
function place(head,sign,overlay){
  box=null;
  const last=room;
  // A camera face (Face Cam) is measured from its middle: its chin is lower than a drawn host's. Without that much room, as for the others.
  if(head?.real){
    const big=head.faceH>=150,r=look(head,sign,overlay,big?.95:.67,1.02,6);      // small under a film the plaque fits 120 over the hair
    if(r&&r.bottom-r.top>=120){r.real=true;return r}
    room=last;
    // A close face fills the free band: then it stands right under the chin, a little into the chat's first lines, never on the face.
    if(big){
      const y=Math.min(Math.ceil(head.eye+1.02*head.faceH+6),824);
      if(last?.low&&last.top>=y-4&&last.top-y<40)return last;
      return room={top:y,bottom:y+120,real:true,low:true};
    }
  }
  const a=look(head,sign,overlay,.67);if(roomy(a))return a;
  room=last;return look(head,sign,overlay,.42);
}
function look(head,sign,overlay,up,down=.68,air=14){
  const top=head?.eye-up*head?.faceH-10,chin=head?.eye+down*head?.faceH+air;
  let free=[];
  for(const [a,b] of Number.isFinite(top)&&Number.isFinite(chin)?[[198,Math.min(800,top)],[Math.max(198,chin),800]]:[[198,800]])if(b>a)free.push([a,b]);
  for(const r of [sign,overlay])if(r&&r.w>0&&r.h>0&&r.x<945&&r.x+r.w>46){
    const a=r.y/1.5-8,b=(r.y+r.h)/1.5+8;
    free=free.flatMap(([x,y])=>b<=x||a>=y?[[x,y]]:[[x,a],[b,y]]).filter(([x,y])=>y-x>60);
  }
  free.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
  const next=free[0]?{top:free[0][0],bottom:free[0][1]}:null;
  // it holds its place while the head breathes; it moves only when the face really came into it
  if(room?.want&&next&&room.top>=198&&free.some(([a,b])=>a<=room.top&&b>=room.top+room.want))return room;
  room=next;return room;
}

// ---- the lettering
function letters(g,s,x,y,px,wide,{font=DISPLAY,ink=null,low=20,align='center',spacing=0,cut=true}={}){
  s=clean(s,80);if(!s)return px;
  g.textAlign=align;g.textBaseline='middle';if('letterSpacing' in g)g.letterSpacing=spacing+'px';
  const set=()=>{g.font='700 '+px+'px '+font};set();
  const w=g.measureText(s).width;if(w>wide){px=Math.max(low,Math.floor(px*wide/w));set()}
  if(cut){g.lineJoin='round';g.lineWidth=Math.max(3,px*.13);g.strokeStyle='#1d0206';g.strokeText(s,x,y+px*.035,wide)}
  let fill=ink;
  if(!fill){fill=g.createLinearGradient(0,y-px*.42,0,y+px*.42);for(const [k,c] of [[0,'#fffbe0'],[.3,'#ffe28c'],[.5,'#f6b83a'],[.52,'#b86f12'],[.78,'#ffd873'],[1,'#fff3bd']])fill.addColorStop(k,c)}
  g.fillStyle=fill;g.fillText(s,x,y,wide);if('letterSpacing' in g)g.letterSpacing='0px';
  return px;
}
function plateShape(g,x,y,w,h,b){g.beginPath();g.moveTo(x+b,y);g.lineTo(x+w-b,y);g.lineTo(x+w,y+b);g.lineTo(x+w,y+h-b);g.lineTo(x+w-b,y+h);g.lineTo(x+b,y+h);g.lineTo(x,y+h-b);g.lineTo(x,y+b);g.closePath()}
const metal=(g,x,y,X,Y)=>{const m=g.createLinearGradient(x,y,X,Y);METAL.forEach((c,i)=>m.addColorStop(i/(METAL.length-1),c));return m};
/** ruby enamel over an engraved sunburst, a milled gold frame, a crystal in every corner */
function plaque(g,x,y,w,h,cx=x+w/2,cy=y+h/2){
  g.save();
  plateShape(g,x+2,y+6,w,h,22);g.fillStyle='#050103a0';g.fill();
  plateShape(g,x,y,w,h,22);g.fillStyle=metal(g,x,y,x+w,y+h);g.fill();
  plateShape(g,x+4,y+4,w-8,h-8,19);g.fillStyle='#240208';g.fill();
  plateShape(g,x+7,y+7,w-14,h-14,17);
  let m=g.createLinearGradient(x,y,x+w*.3,y+h);for(const [k,c] of [[0,'#a30d2b'],[.38,'#5f0616'],[.72,'#2f030b'],[1,'#74091e']])m.addColorStop(k,c);
  g.fillStyle=m;g.fill();g.clip();
  g.fillStyle='#ffb05a17';for(let i=0;i<40;i+=2){const a=i*TAU/40,b=a+TAU/40;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+w*Math.cos(a),cy+w*Math.sin(a));g.lineTo(cx+w*Math.cos(b),cy+w*Math.sin(b));g.fill()}
  m=g.createLinearGradient(0,y,0,y+h*.5);m.addColorStop(0,'#ffffff2e');m.addColorStop(1,'#ffffff00');g.fillStyle=m;g.beginPath();g.ellipse(x+w/2,y,w*.62,h*.42,0,0,TAU);g.fill();
  plateShape(g,x+13,y+13,w-26,h-26,13);g.strokeStyle='#ffce6b8c';g.lineWidth=1.4;g.stroke();
  g.restore();
  for(const [a,b] of [[x+13,y+13],[x+w-13,y+13],[x+13,y+h-13],[x+w-13,y+h-13]])crystal(g,a,b,9);
}
function crystal(g,x,y,r){
  g.save();g.translate(x,y);
  for(let i=0;i<8;i++){const a=i*TAU/8+.2,b=a+TAU/8,l=.5+.5*Math.cos(a+2.3);g.beginPath();g.moveTo(0,0);g.lineTo(r*Math.cos(a),r*Math.sin(a));g.lineTo(r*Math.cos(b),r*Math.sin(b));g.closePath();
    g.fillStyle='rgb('+Math.round(150+105*l)+','+Math.round(160+95*l)+','+Math.round(175+80*l)+')';g.fill()}
  g.beginPath();g.arc(0,0,r+1.3,0,TAU);g.strokeStyle='#ffdf90';g.lineWidth=2;g.stroke();g.beginPath();g.arc(-r*.25,-r*.3,r*.24,0,TAU);g.fillStyle='#fff';g.fill();g.restore();
}
function glint(g,x,y,s,a){
  if(a<=0)return;g.save();g.globalAlpha*=a;g.translate(x,y);g.fillStyle='#fffbe6';g.beginPath();
  for(let i=0;i<8;i++){const r=i%2?s*.09:s*(i%4?.62:1),p=i*TAU/8;g.lineTo(r*Math.cos(p),r*Math.sin(p))}g.closePath();g.fill();g.restore();
}
function sweep(g,x,y,w,h,q){                       // one pass of light over the enamel and the metal
  if(q<=0||q>=1)return;
  const u=x-80+(w+160)*ss(q);g.save();plateShape(g,x,y,w,h,22);g.clip();
  const m=g.createLinearGradient(u-60,0,u+60,0);m.addColorStop(0,'#fff6d000');m.addColorStop(.5,'#fff6d06b');m.addColorStop(1,'#fff6d000');
  g.fillStyle=m;g.transform(1,0,-.35,1,.35*(y+h/2),0);g.fillRect(u-60,y,120,h);g.restore();
}

// ---- the golden title: painted once when the card arrives, then only copied
const W=606,X=325;
/** the winner's own profile picture, already checked and loaded by review-moments.js */
const faceOf=d=>{const i=d?.faceImage;return i&&(i.naturalWidth||i.width)>0&&(i.naturalHeight||i.height)>0?i:null};
function portrait(g,img,x,y,r){
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=Math.min(iw,ih)/(2*r);
  g.save();g.beginPath();g.arc(x,y+4,r+9,0,TAU);g.fillStyle='#050103a0';g.fill();
  g.beginPath();g.arc(x,y,r+8,0,TAU);g.fillStyle=metal(g,x-r,y-r,x+r,y+r);g.fill();g.beginPath();g.arc(x,y,r+3,0,TAU);g.fillStyle='#240208';g.fill();
  g.beginPath();g.arc(x,y,r,0,TAU);g.clip();try{g.drawImage(img,(iw-2*r*k)/2,(ih-2*r*k)/2,2*r*k,2*r*k,x-r,y-r,2*r,2*r)}finally{g.restore()}
}
function paintTitle(d,h){
  const c=canvas(W*1.5,h*1.5);if(!c)return null;const g=c.getContext('2d');if(!g)return null;g.scale(1.5,1.5);
  const medal=h>=258&&atlas?.width?Math.min(140,h-194):0;
  plaque(g,3,medal?medal*.5:3,W-6,h-(medal?medal*.5:3)-8,W/2,h*.62);
  // On a tall title the picture takes the place of the buzzer. On a low one it stands at the left and the words move over.
  const face=faceOf(d),pr=face&&!medal?Math.min(70,(h-52)/2):0,cx=pr?(34+2*pr+W)/2:W/2,wide=pr?W-2*pr-62:W-62,tag=pr&&(d.replay||d.practice===true)?112:0;
  if(face&&medal)portrait(g,face,W/2,medal*.52,medal*.47);else if(pr)portrait(g,face,26+pr,h/2-2,pr);
  else if(medal)g.drawImage(atlas,4*352,3*352,352,352,W/2-medal*.62,-medal*.1,medal*1.24,medal*1.24);
  const y0=medal?medal+6:14,y1=h-22,who=clean(d.artist)&&d.artist!=='An artist'?clean(d.artist):clean(d.title),song=who===clean(d.title)?'':clean(d.title),by=clean(d.host,30);
  const rows=[['GOLDEN BUZZER',medal?52:62,1],[who||'Awarded',84,1.42],...(song||by?[[song||'Awarded by '+by,30,.62]]:[])];
  const sum=rows.reduce((a,r)=>a+r[2],0),unit=(y1-y0)/sum;let y=y0;
  rows.forEach(([s,px,k],i)=>{const hh=unit*k;letters(g,s,cx-(i?0:tag/2),y+hh/2,Math.floor(Math.min(px,hh*.92)),wide-(i?0:tag),i===1?{ink:'#fffdf4',low:34}:i===2?{font:FACE,ink:'#ffe6b0',low:20}:{spacing:2,low:34});y+=hh});
  if(song&&by&&unit>=58)letters(g,'Awarded by '+by,cx,h-20,17,wide-28,{font:FACE,ink:'#ffd99a',low:15});
  if(d.practice===true||d.replay)letters(g,d.practice===true?'PRACTICE':'REPLAY',W-34,(medal?medal*.5:3)+30,17,110,{font:LABEL,align:'right',ink:'#ffe6b0',spacing:1});
  return c;
}
let title=null;
/** the lettering, ready before the buzzer lands */
function ready(d){
  if(!room||room.bottom-room.top<(room.real?120:140))return 0;
  const h=Math.floor(Math.min(330,room.bottom-room.top)/12)*12,face=faceOf(d);
  if(!title||title.d!==d||title.h!==h||title.atlas!==atlas||title.face!==face)title={d,h,atlas,face,c:paintTitle(d,h)};
  return h;
}
function goldTitle(g,t,d,opts){
  const h=ready(d);if(!h)return false;
  if(!title.c)return false;
  room.want=h;box={x:X-W/2,y:room.top<360?room.top:room.bottom-h,w:W,h};
  const a=t-LAND,left=SPAN-t,mid=(room.top<360?room.top+h/2:room.bottom-h/2),still=opts.reduced;
  const pop=still?1:1+.55*(1-out(a/.34))-.045*Math.sin(cl((a-.2)/.4)*Math.PI)+.008*Math.sin(a*2.6);
  g.save();g.globalAlpha*=ss(a/.12)*ss(left/.4);g.translate(X,mid);g.scale(pop,pop);g.imageSmoothingEnabled=true;
  g.drawImage(title.c,-W/2,-h/2,W,h);
  if(!still){
    const from=h>=258&&atlas?.width?Math.min(140,h-194)*.5:3;
    sweep(g,-W/2+3,-h/2+from,W-6,h-from-8,((a-.35)%3.1)/1);
    for(let i=0;i<6;i++){const p=(a*.55+hash(i))%1,x=(hash(i*3+Math.floor(a*.55+hash(i)))-.5)*(W-30),e=i%2?-h/2+from+4:h/2-12;glint(g,x,e,20+12*hash(i+9),Math.sin(p*Math.PI)*.95)}
  }
  g.restore();return true;
}

// ---- the approval: a tall plaque, the host's own badge as a medal, the artist large
function initials(s){const w=clean(s,34).split(' ').filter(Boolean);if(w[0]&&/^the$/i.test(w[0])&&w[1])w.shift();return ((w[0]||'R')[0]+(w[1]?.[0]||'')).toUpperCase()}
function medal(g,x,y,r,d,t,still){
  g.save();g.translate(x,y);
  for(const s of [-1,1]){g.save();g.rotate(s*.36);const m=g.createLinearGradient(-20,0,20,0);for(const [k,c] of [[0,'#4d0410'],[.3,'#d11433'],[.55,'#8a0a20'],[.8,'#e42a48'],[1,'#560512']])m.addColorStop(k,c);
    g.fillStyle=m;g.beginPath();g.moveTo(-r*.27,r*.5);g.lineTo(r*.27,r*.5);g.lineTo(r*.27,r*1.3);g.lineTo(0,r*1.14);g.lineTo(-r*.27,r*1.3);g.closePath();g.fill();g.strokeStyle='#f0bf62';g.lineWidth=1.6;g.stroke();g.restore()}
  g.beginPath();for(let i=0;i<64;i++){const a=i*TAU/64,q=i%2?r:r*.945;g.lineTo(q*Math.cos(a),q*Math.sin(a))}g.closePath();g.fillStyle=metal(g,-r,-r,r,r);g.fill();g.strokeStyle='#3b1704';g.lineWidth=1.5;g.stroke();
  g.beginPath();g.arc(0,0,r*.86,0,TAU);g.fillStyle='#160408';g.fill();g.strokeStyle=metal(g,r,-r,-r,r);g.lineWidth=2.4;g.stroke();
  const img=d.badgeImage,iw=img?.naturalWidth||img?.width||0,ih=img?.naturalHeight||img?.height||0,q=r*.8;
  let shown=false;
  if(iw&&ih){g.save();g.beginPath();g.arc(0,0,q,0,TAU);g.clip();
    // a badge has its own shape, often with clear corners: it stands whole on dark enamel, never cut
    const m=g.createRadialGradient(0,-q*.3,0,0,0,q);m.addColorStop(0,'#7b0d22');m.addColorStop(1,'#1c0307');g.fillStyle=m;g.fillRect(-q,-q,q*2,q*2);
    const k=2*q/Math.max(iw,ih);try{g.drawImage(img,-iw*k/2,-ih*k/2,iw*k,ih*k);shown=true}catch{/* the engraved one below */}g.restore()}
  if(!shown){
    const m=g.createRadialGradient(-q*.3,-q*.4,0,0,0,q);m.addColorStop(0,'#c5183a');m.addColorStop(.55,'#6d0718');m.addColorStop(1,'#29030a');g.beginPath();g.arc(0,0,q,0,TAU);g.fillStyle=m;g.fill();
    const name=clean(d.host,22).replace(/^host$/i,'')||'REACTIV VIBE',ring=(name+'  \u2022  ').toUpperCase(),n=Array.from(ring.repeat(Math.max(1,Math.floor(26/Array.from(ring).length))));
    g.font='700 '+Math.round(r*.17)+'px '+LABEL;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffdc8c';
    n.forEach((ch,i)=>{g.save();g.rotate(i*TAU/n.length-(n.length/4)*TAU/n.length/2);g.translate(0,-q*.84);g.fillText(ch,0,0);g.restore()});
    g.beginPath();g.arc(0,0,q*.68,0,TAU);g.strokeStyle='#ffcf6e';g.lineWidth=1.6;g.stroke();
    // the show's own medal in relief; the letters only when that art is not there either
    // (the art is a sheet of 6 x 5 turns, 252 x 300 each: the last one faces the front, its disc in the middle)
    if(emblem?.width){g.save();g.beginPath();g.arc(0,0,q*.67,0,TAU);g.clip();const u=emblem.width/1512;g.drawImage(emblem,(1260+54)*u,(1200+42)*u,148*u,148*u,-q*.67,-q*.67,q*1.34,q*1.34);g.restore()}
    else letters(g,initials(d.host||'Reactiv Vibe'),0,q*.03,Math.round(q*.76),q*1.16,{low:18});
  }
  const m=g.createLinearGradient(0,-q,0,q*.2);m.addColorStop(0,'#ffffff4d');m.addColorStop(1,'#ffffff00');g.beginPath();g.ellipse(0,-q*.42,q*.72,q*.44,0,0,TAU);g.fillStyle=m;g.fill();
  if(!still)glint(g,Math.sin(t*1.2)*r*.88,-Math.cos(t*1.2)*r*.88,r*.26,.55+.4*Math.sin(t*4));
  g.restore();
}
const letter=v=>['A','B','C','D','F'].includes(v),WORDS={fire:'Fire',gem:'Hidden Gem',solid:'Solid',promising:'Promising'};
const HEADS=['BEAT','LYRICS','MIX','AUTH.','VOCALS','RADIO'];
function approve(g,t,d,opts,life){
  const small=d.kind==='badge',from=small?0:1.5,a=t-from,still=opts.reduced,w=684,h=small?164:204;
  let S=Math.min(opts.width/864,opts.height/1180)*cl(opts.scale||1,.6,1.14);
  // The free band decides the size: as large as it allows, with the six grades inside when a rail over it will not fit.
  const tall=room?room.bottom-room.top:0,rail1=tall>=230,need=h+18+(rail1&&!small?64:0),big=Math.min(.86,tall/need);
  if(big>S*1.04){
    S=big;const y0=room.top<360?room.top:room.bottom-need*S;
    opts={...opts,x:X,y:y0+(need-18-h/2)*S,compactGrades:!rail1};box={x:X-w*S/2,y:y0,w:w*S,h:need*S};
  }
  const fade=ss(a/.1)*ss((life-t)/(still?.2:.38));
  const pop=still?1:1+.16*(1-out(a/.3));
  const who=d.artist==='An artist'&&d.title?clean(d.title):clean(d.artist)||clean(d.title),song=who===clean(d.title)?'':clean(d.title),host=clean(d.host,34);
  g.save();g.globalAlpha*=fade;g.translate(opts.x,opts.y);g.scale(S*pop,S*pop);g.lineJoin='round';
  // light behind the plaque, once, as it lands
  if(!still&&burst&&a<1.4){g.save();g.globalAlpha*=.6*(1-a/1.4);g.globalCompositeOperation='lighter';g.scale(1,.55);g.drawImage(burst,-235-300,-300,600,600);g.restore()}
  plaque(g,-w/2,-h/2,w,h,-232,0);
  if(!still)sweep(g,-w/2,-h/2,w,h,(a-.3)/.9);
  const r=small?74:92,land=still?1:1+.5*(1-out((a-.08)/.34));
  g.save();g.translate(-232,-7);g.scale(land,land);medal(g,0,0,r,d,t,still);g.restore();
  const x=-120,right=w/2-28,wide=right-x,grade=!small&&letter(d.grade)?d.grade:'',tag=letters.bind(null,g);
  const chat=!small&&typeof d.chat==='number'&&d.chat>=1&&d.chat<=10?d.chat:null,late=chat!=null&&t>=6.6;
  const sheet=!small&&Array.isArray(d.grades)&&d.grades.length===6&&d.grades.every((v,i)=>letter(v)||(v==='N/A'&&(i===1||i===4)));
  tag(small?'BADGE EARNED':host?'APPROVED BY '+host.toUpperCase():'APPROVED',x,-h/2+(small?34:36),25,wide-(d.practice===true?122:0),{font:LABEL,align:'left',low:16,spacing:1.6});
  if(d.practice===true)tag('PRACTICE',right,-h/2+35,16,110,{font:LABEL,align:'right',ink:'#ffe6b0',spacing:1.2});
  tag(who||'Awarded',x,small?0:-23,54,wide-(grade?96:0),{align:'left',ink:'#fffdf5',low:32});
  if(grade){g.save();g.translate(right-36,-20);const k=still?1:1+.7*(1-out((a-.28)/.3));g.scale(k,k);g.globalAlpha*=still?1:ss((a-.28)/.1);
    plateShape(g,-36,-35,72,70,12);g.fillStyle=metal(g,-36,-35,36,35);g.fill();g.strokeStyle='#fff3c4';g.lineWidth=1.5;g.stroke();
    g.font='700 60px '+DISPLAY;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#4a0310';g.fillText(grade,0,3,60);g.restore()}
  const word=d.word?WORDS[String(d.word).toLowerCase()]||clean(d.word,28):clean(d.quote,40),badge=clean(d.badge,48);
  const inside=sheet&&opts.compactGrades===true&&t>3&&t<(chat!=null?6.4:life-.7);
  if(small)tag(badge||'Badge earned',x,44,30,wide,{align:'left',font:FACE,ink:'#ffe2a0',low:20});
  else if(inside)rail(g,x,25,wide,t,d,still);
  else{
    if(song)tag(song,x,25,29,wide-(grade?96:0),{align:'left',font:FACE,ink:'#ffe2a0',low:20});
    if(late){
      tag('CHAT',x,69,23,80,{align:'left',font:LABEL,ink:'#bfeaff',spacing:1.5});tag(chat.toFixed(1),x+76,67,44,92,{align:'left',ink:'#e4f7ff'});
      const x0=x+166,n=10,p=(right-x0)/n,f=(still?1:out((t-6.6)/.8))*chat;
      for(let i=0;i<n;i++){g.fillStyle='#ffffff26';g.fillRect(x0+i*p,57,p-4,20);if(f>i){g.fillStyle=i>7?'#fffbe8':'#9fdcff';g.fillRect(x0+i*p,57,(p-4)*cl(f-i),20)}}
    }else tag([badge,word].filter(Boolean).join('   \u2022   ')||'HOST AWARD',x,69,25,wide,{align:'left',font:LABEL,low:17});
  }
  // the six grades on their own rail above the plaque, as before, when the picture has room for them
  if(sheet&&!opts.compactGrades&&t>3&&t<(chat!=null?6:life-.7)){
    g.save();g.globalAlpha*=still?1:ss((t-3)/.25)*ss(((chat!=null?6:life-.7)-t)/.3);plateShape(g,-w/2+10,-h/2-62,w-20,58,10);g.fillStyle='#0d0709f2';g.fill();g.strokeStyle='#f0bf62';g.lineWidth=1.6;g.stroke();
    rail(g,-w/2+16,-h/2-60,w-32,t,d,still);g.restore()}
  g.fillStyle='#120206';g.fillRect(x,h/2-19,wide,4);g.fillStyle='#ffcf6e';g.fillRect(x,h/2-19,wide*cl(1-t/life),4);
  g.restore();return true;
}
function rail(g,x,y,w,t,d,still){
  const p=w/6;for(let i=0;i<6;i++){const q=still?1:ss((t-3-i*.05)/.2),cx=x+p*(i+.5);
    letters(g,HEADS[i],cx,y+15,17,p-6,{font:LABEL,ink:'#ffd88a',low:12,cut:false});
    g.save();g.globalAlpha*=q;letters(g,d.grades[i],cx,y+40,30,p-8,{ink:'#fffdf5',low:20});g.restore()}
}

// ---- the picture: light and the far confetti behind the words, the near pieces in front of them
function clearOf(f,x,y){            // 0 on the face .. 1 well outside it
  if(!f||!(f.faceW>0)||!(f.faceH>0))return 1;
  const r=Math.hypot((x-f.x)/(f.faceW*.86),(y-(f.eye+f.faceH*.1))/(f.faceH*.98));
  return ss((r-.86)/.34);
}
const COUNT={back:430,front:46};
function rain(g,t,f,near,lite,still){
  if(!bits||still&&near)return;
  const n=Math.round((near?COUNT.front:COUNT.back)*(still?.25:lite?.5:1)),base=near?9000:0;
  // The first wave is thrown from above the picture all at once; after that it keeps raining.
  const T=typeof g.getTransform==='function'?g.getTransform():null,ka=T?T.a:1,kd=T?T.d:1,kx=T?T.e:0,ky=T?T.f:0;
  const alpha=g.globalAlpha;
  for(let i=0;i<n;i++){
    const id=base+i,h=hash(id),h2=hash(id+.37),h3=hash(id+.71),deep=near?1.65+.7*h:.52+.62*h*h+.2*h2;
    const life=(near?2.1:3.5-1.15*(deep-.52))*(still?1.6:1)*(.86+.3*h3),born0=i%3===0?h2*.55:h2*life;
    const k=Math.max(0,Math.floor((t-born0)/life)),born=born0+k*life,a=t-born;
    if(a<0||born>RAIN)continue;
    const q=a/life,seed=id*3.7+k*19.1,sway=(18+44*hash(seed+1))*deep;
    const x=-20+760*hash(seed)+sway*Math.sin(a*(1.3+1.5*h3)+h*TAU),y=-60+1400*(k===0&&i%3===0?.45*out(q*1.6)*q+q*(1-.45*q):q);
    if(y<-50||y>1330)continue;
    const see=alpha*(near?.96:.82+.18*h)*clearOf(f,x,y)*(t>SECONDS-1.2?ss((SECONDS-t)/1.2):1);if(see<.03)continue;
    const curl=i%11===5,row=curl?FOILS.length:Math.floor(hash(id+5)*FOILS.length*.999),turn=((a*(5+7*h2)+h*TURNS)%TURNS+TURNS)%TURNS|0;
    const s=CELL*deep*(curl?1.5:.92);
    // nothing flies over the title or the name of the artist
    if(near&&box&&x>box.x-s*.7&&x<box.x+box.w+s*.7&&y>box.y-s*.7&&y<box.y+box.h+s*.7)continue;
    const r=h*TAU+a*(h2-.5)*5,c=Math.cos(r),z=Math.sin(r);
    g.globalAlpha=see;
    if(T)g.setTransform(c*ka,z*kd,-z*ka,c*kd,kx+x*ka,ky+y*kd);else{g.save();g.translate(x,y);g.rotate(r)}
    g.drawImage(bits,turn*CELL,row*CELL,CELL,CELL,-s/2,-s/2,s,s);
    if(!T)g.restore();
  }
  if(T)g.setTransform(T);
  g.globalAlpha=alpha;
}
// Bursts at least 0.7 s apart: never near three bright flashes a second, never over the face.
const POPS=[[0,120,250,1.5],[0,600,250,1.5],[.75,360,90,1.7],[1.5,90,900,1.3],[2.25,630,880,1.3],[3.2,170,150,1.2],[4.1,560,140,1.3],[5.1,80,640,1.1],[6,650,620,1.1],[7,360,80,1.4]];
// The light stands BEHIND the host: it is painted on a half-size sheet, the host's head, hair and body are taken out of it
// with soft edges, and only then it goes on the picture.
let sheet=null,soft=null;
function hole(p,x,y,rx,ry){p.drawImage(soft,x-rx,y-ry,rx*2,ry*2)}
function lights(g,t,f,lite){
  if(!rays||!burst)return;
  if(!sheet){
    sheet=canvas(360,640);soft=canvas(128,128);
    const s=soft.getContext('2d'),m=s.createRadialGradient(64,64,0,64,64,64);m.addColorStop(0,'#000');m.addColorStop(.8,'#000');m.addColorStop(1,'rgba(0,0,0,0)');s.fillStyle=m;s.fillRect(0,0,128,128);
  }
  const p=sheet.getContext('2d');p.setTransform(.5,0,0,.5,0,0);p.globalCompositeOperation='source-over';p.globalAlpha=1;p.clearRect(0,0,720,1280);
  p.globalCompositeOperation='lighter';
  const face=f?.faceW>0&&f?.faceH>0,up=ss(t/.25)*ss((SECONDS-1-t)/2.2),hx=face?f.x:360,hy=face?f.eye:500;
  if(up>0){
    for(const [s,v,a] of lite?[[2000,.13,.95]]:[[2000,.13,.95],[1600,-.19,.6]]){p.save();p.translate(hx,hy);p.rotate(t*v);p.globalAlpha=up*a;p.drawImage(rays,-s/2,-s/2,s,s);p.restore()}
    const s=1150*(1+.04*Math.sin(t*2.4));p.globalAlpha=.85*up;p.drawImage(burst,hx-s/2,hy-s/2,s,s);
    for(const x of [0,720]){const m=p.createLinearGradient(x,0,x?610:110,0);m.addColorStop(0,'rgba(255,190,70,.85)');m.addColorStop(1,'rgba(255,170,40,0)');p.globalAlpha=.2*up;p.fillStyle=m;p.fillRect(x?610:0,0,110,1280)}
  }
  for(const [at,x,y,k] of POPS){const a=t-at;if(a<0||a>1)continue;const s=(210+330*out(a/.55))*k;p.globalAlpha=.75*ss(a/.07)*(1-ss((a-.1)/.9));p.drawImage(burst,x-s/2,y-s/2,s,s)}
  if(face){
    const chin=f.eye+.68*f.faceH,crown=Math.min(Number.isFinite(f.y)?f.y:f.eye-f.faceH,f.eye-.8*f.faceH);
    p.globalCompositeOperation='destination-out';p.globalAlpha=1;
    hole(p,f.x,(crown+chin)/2,f.faceW*1.42,(chin-crown)/2*1.14);hole(p,f.x,chin+620,f.faceW*1.28,720);
  }
  g.save();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=true;g.drawImage(sheet,0,0,720,1280);g.restore();
}
function back(g,f,{reduced=false,lite=false}={}){
  if(!active())return false;const t=age();g.save();try{if(!reduced)lights(g,t,f,lite);rain(g,t,f,false,lite,reduced)}finally{g.restore()}return true;
}
function front(g,f,{reduced=false,lite=false}={}){
  if(!active())return false;g.save();try{rain(g,age(),f,true,lite,reduced)}finally{g.restore()}return true;
}

// ---- in front of the artist: his drawing stays, for every other card and as the way back when there is no room
const art=root.RVReviewArt;
// The badge of the host: one clean frame of it, made once when its picture arrives (js/v9/badge-picture.js). Null: the show's medal.
const tidied=new WeakSet();
function tidy(d){
  const i=d?.badgeImage;if(!i||typeof i!=='object'||tidied.has(i)||!root.RVBadgePicture)return;
  let c=null;try{c=root.RVBadgePicture.clean(i,d.badgeFrames)}catch{c=null}
  if(c)tidied.add(c);
  try{d.badgeImage=c}catch{/* a sealed card keeps its own */}
}
if(art&&typeof art.create==='function')root.RVReviewArt=Object.freeze({...art,create(o={}){
  const own=art.create(o);atlas=o.atlas||atlas;emblem=o.medal||emblem;prepare();
  return Object.freeze({...own,draw(g,t,d,opts={}){
    tidy(d);
    const full=opts.width===720&&opts.height===1280,life=d?.secs>0?d.secs:own.duration(d?.kind);
    if(full&&d&&Number.isFinite(t)&&t<life){
      if(d.kind==='wait')roll(d);
      if(d.kind==='gold'&&t<LAND)rise(d,t);
      if(d.kind==='gold'&&t>.45&&t<LAND)try{const h=ready(d);if(h)room.want=h}catch{/* painted at the landing instead */}
      if(d.kind==='gold'&&t>=LAND){
        start(d);
        let ok=false;g.save();try{ok=goldTitle(g,t,d,opts)}catch{ok=false}finally{g.restore()}
        if(ok)return true;
      }else if((d.kind==='award'&&t>=1.5)||d.kind==='badge'){
        let ok=false;g.save();try{ok=approve(g,t,d,opts,life)}catch{ok=false}finally{g.restore()}
        if(ok)return true;
      }
    }
    return own.draw(g,t,d,opts);
  }});
}});
root.RVGolden=Object.freeze({SECONDS,place,back,front,active,prepare,
  configure(m){sounds=!!m?.on&&(m.mask?m.maskSounds:m.sounds)!==false;if(m?.on)prepare();else{live=null}if(!sounds){quiet();hushCrowd()}},
  rect:()=>box,playing:()=>now()<crowd.until,
  // the wait is over without a yes
  quiet,
  // the card was taken away before it landed: its trumpets go with it
  cleared(){if(rising)hushCrowd()},stop(){live=null;hushCrowd()}});
if(typeof module!=='undefined'&&module.exports)module.exports=root.RVGolden;
})(typeof window!=='undefined'?window:globalThis);
