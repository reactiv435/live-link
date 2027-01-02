// The show's song strip, painted on the same unmirrored surface as artist
// credits. The caller owns the current play, time, data and free space.
(function(root){
 'use strict';
 const TAU=2*Math.PI;
 const levels=['TAP TO HYPE','WARMING UP','HEATING UP','ON FIRE','WILDFIRE','LEGENDARY','MYTHIC'];
 const steps=[0,300,900,1800,3600,8000];
 const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n)),ease=n=>(n=clamp(n),n*n*(3-2*n));
 const num=n=>Math.round(n).toLocaleString('en-US');
 const pigments=[
   ['#f64958','#ff975a','#ffdb90'],['#fb3742','#ff8046','#ffe0b4'],
   ['#ff3b16','#ff9e30','#fff1b0'],['#fc210d','#ff800a','#ffd277'],
   ['#db0622','#ff4622','#ffb529'],['#ff9814','#ffd974','#fff4ba'],
   ['#9252ff','#ff47c4','#52edff']
 ];
 function tier(taps){
   let rank=taps>0?1:0;
   while(rank<6&&taps>=steps[Math.max(1,rank)])rank++;
   const mythic=rank===6?Math.max(0,Math.floor(taps/8000)-1):0;
   const lo=rank===6?8000*(mythic+1):steps[Math.max(0,rank-1)];
   const hi=rank===6?lo+8000:steps[Math.max(1,rank)];
   const progress=clamp((taps-lo)/(hi-lo));
   return {rank,mythic,progress,lo,hi};
 }
 function name(rank,extra){
   return rank===6&&extra>0?'MYTHIC ×'+(extra+1):levels[rank];
 }
 function draw(c,frame,o){
   if(!frame)return;
   const {rank,mythic,progress,taps,phase,rise,wave,wavePhase,hi}=frame;
   const ask=frame.tell?'LIVE REVIEW':'TAP TO HYPE';      // the same place and width, in turn (Jan 1): what this is, and what to do
   const {title,artist,cover}=frame;
   const palette=root.RVColours,theme=palette?.panels();
   const p=theme&&theme!=='crimson'?palette.paint(theme):null;
   // Preserve the shared Mythic signature at every venue.
   const [red,amber,lemon]=p&&rank!==6?[p[1],p[2],p[3]]:pigments[rank];
   const glow=rank===6,clock=frame.time||0;
   const large=rise>.001&&!o.quiet,still=o.calm,style=o.style||'rail';
   const symbol=style==='deck';
   const scale=o.w/576;
   function strip(x,y,u,v,colors){
     const grad=c.createLinearGradient(x,y,u,v);
     colors.forEach((col,i)=>typeof col==='string'?grad.addColorStop(i/(colors.length-1),col):grad.addColorStop(col[0],col[1]));
     return grad;
   }
   function fill(v){c.fillStyle=v;c.fill()}
   function outline(col,w=1){c.strokeStyle=col;c.lineWidth=w;c.stroke()}
   function shape(pts,color,edge,width){
     c.beginPath();for(let j=0;j<pts.length;j+=2)c.lineTo(pts[j],pts[j+1]);c.closePath();if(color)fill(color);if(edge)outline(edge,width);
   }
   function ray(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
   function circle(x,y,r,color,edge,w){
     c.beginPath();c.arc(x,y,r,0,TAU);if(color)fill(color);if(edge)outline(edge,w);
   }
   function lens(x,y,rx,ry,col,alpha=1){
     if(alpha<.009||rx<=0||ry<=0)return;
     c.save();c.globalAlpha*=alpha;c.translate(x,y);c.scale(rx,ry);
     const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(.27,col+'74');g.addColorStop(1,col+'00');ray(-1,-1,2,2,g);c.restore();
   }
   function label(word,x,y,size,max,col,align='left',dig=false,small=16){
     let s=String(word||'');
     c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;
     const set=()=>c.font='700 '+size+'px '+(dig?'RVNumber,':'')+'RVLabel,"Segoe UI",Arial,sans-serif';
     set();while(size>small&&c.measureText(s).width>max){size--;set()}
     if(c.measureText(s).width>max){
       const letters=[...s];while(letters.length&&c.measureText(letters.join('')+'…').width>max)letters.pop();s=letters.join('')+'…';
     }
     c.fillText(s,x,y,max);return Math.min(max,c.measureText(s).width);
   }
   function flare(x,y,k,col){
     lens(x,y,k*2,k*1.9,col,.48);
     shape([x,y-k,x+1.1,y-1.2,x+k*1.6,y,x+1.1,y+1,x,y+k,x-1,y+1,x-1.65*k,y,x-1,y-1.1],'#fffbe9');
   }
   // A beveled ruby cut from two alternating rings. The three ellipses
   // pass in front of and behind the nucleus as the Atom precesses.
   function atom(x,y,r,t){
     c.save();c.translate(x,y);c.scale(r/50,r/50);
     const k=still?0:t;
     const col=strip(-46,21,41,-25,[red,'#fff5e0',amber,'#fff9f8',lemon]);
     function orbit(j,front){
       c.save();c.rotate(j*TAU/6-.28+k*.68);
       const a=front?0:Math.PI,ry=17+4.3*Math.cos(j+k*1.9);
       c.beginPath();c.ellipse(0,0,45,ry,0,a,a+Math.PI);
       outline('#281120',4.4);outline(col,2.7);
       const f=(j*TAU/3+1.4+k*4.4)%TAU;
       if((Math.sin(f)>=0)===front){
         const x=45*Math.cos(f),y=ry*Math.sin(f);
         lens(x,y,14,14,lemon,.75);circle(x,y,4.1,'#fff8eb');circle(x-1,y-1,1.6,amber);
       }
       c.restore();
     }
     lens(0,0,62,62,amber,.48);
     for(let j=0;j<3;j++)orbit(j,false);
     const r1=16.6,cut=i=>{const a=i*TAU/8-.44+k*.54;return [Math.cos(a)*r1,Math.sin(a)*r1]};
     for(let i=0;i<8;i++){
       const p=cut(i),q=cut(i+1),hi=i<2||i===5;
       shape([...p,...q,1.2,-2.8],strip(p[0],p[1],1,-2,[hi?lemon:'#501323',i%2?amber:red,hi?'#fff0dc':amber]));
     }
     shape([-7,-8,-2,-11,5,-9,2,-7,-5,-5],'#fff8e4cc');
     for(let j=0;j<3;j++)orbit(j,true);
     c.restore();
   }
   function mark(x,y,r,on){
     shape([x-r,y,x,y-r,x+r,y,x,y+r],'#08060a',on?'#fff1bc':'#837277',1.3);
     if(on)shape([x-r*.69,y,x,y-r*.7,x+r*.7,y,x,y+r*.69],lemon);
   }
   function track(x,y,w,h){
     // The site has five equal intervals. After MYTHIC, one lap is 8k.
     if(!glow){vessel(x,y,w,h);return}
     const count=5;
     const width=w*(glow?1:clamp((Math.max(0,rank-1)+progress)/5));
     const left=x+width;
     const bar=strip(x,0,x+w,0,glow?[red,amber,lemon]:p?[p[7],red,amber,lemon]:['#eb1838','#fc3f20','#ff9a31','#ffce4c','#fff09f']);
     rectMetal(x-1.5,y-1.5,w+3,h+3,3,'#08060b','#66525e');
     c.save();c.beginPath();c.roundRect(x,y,w,h,2);c.clip();
     ray(x,y,w,h,strip(0,y,0,y+h,p?[p[4],p[6],p[5]]:['#221822','#473239','#291c26']));
     if(width>0){
       ray(x,y,width,h,bar);
       ray(x,y,width,h,strip(0,y,0,y+h,[[0,'#fff4daab'],[.36,'#ffc68314'],[.42,'#b22b1909'],[.91,'#9b11232e'],[1,'#ffedb4b9']]));
       ray(x,y,width,1.5,'#ffe8cc96');
       const chase=wave>.008&&!still?wavePhase:(large&&!still?phase*1.74:-1);
       if(chase>0&&chase<1.18){
         const m=x+width*chase;
         ray(x,y,width,h,strip(m-46,y,m+35,y,['#fff5e900','#fff8eca0','#fffac500']));
       }
     }
     for(let i=1;i<50;i++)ray(x+i*w/50-.72,y,1.42,h,i%10?'#170a16a3':'#140d17fa');
     if(width>1){
       ray(left-2,y,2,h,'#fffde9');
       lens(left,y+h*.45,18,h,lemon,.83);
     }
     c.restore();
     for(let i=1;i<count;i++)mark(x+w*i/count,y+h/2,6.6,rank>i);
     if(glow){
       ray(x,y+h-4,w,4,'#201230');
       ray(x,y+h-4,w*progress,4,'#fff8ea');
       lens(x+w*progress,y+h-3,13,8,lemon,.74);
     }
     if(width>1)lens(left,y+h*.45,17,17,lemon,.3+wave*.18);
   }
   // Every level below MYTHIC: a glass tube of ruby enamel in a gold bezel. It
   // turns to molten gold where it is full, and a cut stone rides on the end.
   function vessel(x,y,w,h){
     const width=w*clamp((Math.max(0,rank-1)+progress)/5),left=x+width,cy=y+h*.5;
     const gold=strip(0,y-3,0,y+h+3,[[0,'#fff3cb'],[.16,'#e9b45c'],[.5,'#7d4a22'],[.84,'#b87a35'],[1,'#ffe2a0']]);
     rectMetal(x-3.4,y-3.4,w+6.8,h+6.8,(h+6.8)/2,'#050307','#000000c4');
     c.beginPath();c.roundRect(x-2.2,y-2.2,w+4.4,h+4.4,(h+4.4)/2);outline(gold,2);
     c.save();c.beginPath();c.roundRect(x,y,w,h,h/2);c.clip();
     ray(x,y,w,h,strip(0,y,0,y+h,p?[p[4],p[6],p[5]]:['#0a0609','#1f1319','#2d1c22']));
     if(width>0){
       const hot=Math.min(120,width*.8);
       ray(x,y,width,h,strip(x,0,left,0,[[0,p?p[7]:'#6d0418'],[clamp(1-hot/width),p?red:'#c90a26'],[clamp(1-hot*.42/width),p?amber:'#f2481c'],[1,p?lemon:'#ffc861']]));
       ray(x,y,width,h,strip(0,y,0,y+h,[[0,'#fff1dc00'],[.10,'#fff1dc30'],[.17,'#fff6e8c0'],[.33,'#ffdcb050'],[.42,'#ffb08000'],[.62,'#30000800'],[.90,'#24000688'],[1,'#ff9c6a70']]));
       const chase=wave>.008&&!still?wavePhase:(large&&!still?phase*1.74:-1);
       if(chase>0&&chase<1.18){
         const m=x+width*chase;
         ray(x,y,width,h,strip(m-46,y,m+35,y,['#fff5e900','#fff8eca0','#fffac500']));
       }
     }
     // engraved marks: a dark cut with a lit edge
     for(let i=1;i<25;i++)if(i%5){const q=x+i*w/25;ray(q-.8,y+h*.56,1.2,h*.44,'#12050ab8');ray(q+.4,y+h*.56,.8,h*.44,q<left?'#ffd9a05c':'#ffd9a01f');}
     c.restore();
     for(let i=1;i<5;i++)stone(x+w*i/5,cy,h*.40,rank>i);
     if(width>1){lens(left,cy,h*1.5,h*1.35,amber,.50+wave*.25);stone(clamp(left,x+h*.4,x+w-h*.4),cy,h*.70,true,true);}
   }
   // A square stone on its point, four cut sides and a flat top, in a gold setting.
   function stone(x,y,r,on,lead){
     const k=r*.76,f=r*.34;
     shape([x-r-1.6,y,x,y-r-1.6,x+r+1.6,y,x,y+r+1.6],'#050307');
     shape([x-r,y,x,y-r,x+r,y,x,y+r],lead?'#ffe9b4':on?'#d99f4c':'#5d4a45');
     const tone=lead?['#fffdf2','#ffd27a','#ff8a2e','#ffb04a','#fff6d8']:on?['#ffb09a','#f02a3e','#8a0720','#c4102e','#ff5a54']:['#3b2d33','#231a20','#120c11','#1a1218','#2c2127'];
     shape([x-k,y,x,y-k,x,y-f,x-f,y],tone[0]);shape([x,y-k,x+k,y,x+f,y,x,y-f],tone[1]);
     shape([x+k,y,x,y+k,x,y+f,x+f,y],tone[2]);shape([x,y+k,x-k,y,x-f,y,x,y+f],tone[3]);
     shape([x-f,y,x,y-f,x+f,y,x,y+f],tone[4]);
   }
   // Polished gold for the words that count.
   const foilText=y=>glow||p?lemon:strip(0,y-11,0,y+11,[[0,'#fffbe8'],[.44,'#ffe3a0'],[.52,rank>2?'#f0a84a':'#f4bd6c'],[1,'#ffeec2']]);
   function rectMetal(x,y,w,h,r,bg,ed){
     c.beginPath();c.roundRect(x,y,w,h,r);fill(bg);if(ed)outline(ed,1.4);
   }
   function sleeve(x,y,size){
     rectMetal(x,y,size,size,5,'#140e16','#7e635a');
     if(cover?.width&&cover?.height){
       const w=cover.naturalWidth||cover.width,h=cover.naturalHeight||cover.height,z=Math.min(w,h);
       c.save();c.beginPath();c.roundRect(x+2,y+2,size-4,size-4,4);c.clip();c.drawImage(cover,(w-z)/2,(h-z)*.32,z,z,x+2,y+2,size-4,size-4);c.restore();
     }else atom(x+size/2,y+size/2,size*.435,0);
   }
   const titleString=title||artist||'Now playing';
   const subtitle=title&&artist?artist:'LIVE MUSIC REVIEW';
   const mission=name(rank,mythic);
   c.save();c.translate(o.x,o.y);c.scale(scale,scale);c.lineJoin='round';c.lineCap='round';
   if(o.small){
     const accent=strip(0,0,576,0,p?[p[1],p[2],p[3],p[6],p[1]]:[red,amber,'#ffedca','#844f48',lemon]);
     const body=[0,11,11,0,576,0,576,44,564,55,0,55];
     shape(body,strip(0,0,0,55,p?[p[5]+'fb',p[4]+'fc',p[4]+'fa']:['#38232afa','#180f17fc','#110912fa']),accent,1.5);
     c.save();c.clip();
     ray(0,1,576,2,strip(0,0,576,0,[red,amber,'#ffa76600',lemon]));
     if(rise>.001){
       lens(486,12,138,53,amber,rise*.32);
       if(!still)lens(576*ease(phase/.73),4,47,18,lemon,rise*.58);
     }
     c.restore();
     sleeve(8,6,42);
     const headline=rise>.001?(glow?'MYTHIC':mission):titleString;
     // The artist stays beside the title (Dec 25): a long title gives way first, never the artist's name.
     const count=label(num(taps)+'    '+(rise>.001?'TAPS':rank?mission:'HYPE'),558,17,21,243,foilText(17),'right',false,16);
     const by=rise>.001||!title?'':artist||'',room=Math.max(120,483-count);
     c.font='700 16px RVLabel,"Segoe UI",Arial,sans-serif';
     const byWide=by?Math.min(c.measureText(by).width+1,room*.55):0;
     const at=label(headline,61,17,21,by?room-byWide-10:Math.max(room,233),rise>.001?lemon:'#fff4e6','left',false,17);
     if(by)label(by,71+at,18,16,byWide,'#ebd4c7','left',false,14);
     label(ask,61,39,16,101,'#fff2e1','left',false,15);
     track(176,32,379,14);
     c.restore();return;
   }
   const metal=strip(0,-1,576,107,p?[p[1],p[6],p[3],p[2],p[6],p[1]]:['#f78459','#80585c','#fff0cb','#bda8a0','#5b4046','#c3a693']);
   const base=strip(0,0,0,108,p?[[0,p[5]+'fc'],[.6,p[4]+'fa'],[1,p[4]+'f8']]:[[0,'#3b2326fa'],[.1,'#25171bfa'],[.57,'#130d15fb'],[1,'#0c090ef8']]);
   const edge=[0,11,11,0,576,0,576,91,561,106,0,106];
   c.save();c.translate(0,4);shape(edge,'#07040aa6');c.restore();
   shape(edge,base,metal,1.6);c.save();c.clip();
   ray(0,1,576,3,strip(0,0,566,0,[red,amber,'#ffcd8800',lemon]));
   ray(0,5,576,17,strip(0,5,0,22,['#ffcf920e','#ffac8000']));
   lens(505,0,184,83,red,.2);
   if(!glow&&rank)c.restore(),shape([5.5,13.4,13.4,5.5,570.5,5.5,570.5,88.6,558.6,100.5,5.5,100.5],null,strip(0,5,0,101,[amber+'8c',amber+'1c',lemon+'5e']),1);
   else c.restore();
   sleeve(10,10,86);
   if(!symbol){
     label(titleString,109,25,27,232,'#fff4e6','left',false,21);
     label(subtitle,109,51,20,218,'#ebd4c7','left',false,18);
     const goal=glow?'MYTHIC ×'+(mythic+2):levels[Math.max(2,rank+1)];
     const active=rank===0?'HYPE':mission;
     label(num(taps)+'    '+active,561,25,25,211,foilText(25),'right',false,20);
     label(num(hi-taps)+' TO '+goal,561,51,18.8,220,'#fff6ed','right',true,16);
     label(ask,108,82,17.8,110,'#fff2e1','left',false,15);
     track(226,73,329,18);
   }else{
     label(titleString,109,24,26.5,240,'#fff4e6','left',false,20);
     label(subtitle,109,50,20,215,'#ebd4c7','left',false,17);
     label('HYPE   '+num(taps),560,23,24,197,lemon,'right',true,16);
     label(mission,561,49,21,204,'#fff5e9','right',false,18);
     track(109,70,443,21);
   }
   if(large){
     c.save();c.globalAlpha*=rise*(o.fade??1);
     // Over the meter, or under it where the bar has nothing free above (Dec 31: the bar itself never moves).
     // A short lift off the meter. The idle shot never runs a particle loop.
     const lift=still?0:4*Math.sin(phase*TAU)*Math.exp(-phase*2);
     const center=288,cy=(o.below?152:-46)+lift,wide=glow?212:193;
     c.translate(0,cy);
     const wing=strip(center-wide-30,0,center+wide+30,0,[red+'00',amber,lemon,amber,lemon+'00']);
     lens(center,4,278,69,amber,.53);
     for(const side of [-1,1]){
       c.save();c.translate(center,0);c.scale(side,1);
       if(!glow)for(let j=2;j>=0;j--){
         // three gold blades, each with a lit upper and a dark lower side
         const x0=176-j*10,y0=-15+j*13,x1=266-j*22,y1=y0-9,m=x0+(x1-x0)*.30;
         shape([x0,y0-6,x1,y1,m,y0+6.5,x0,y0+6.5],'#0a0508','#0a0508',3);
         shape([x0,y0-6,x1,y1,x0,y0+.5],strip(x0,0,x1,0,[amber,'#fff3cd',lemon]));
         shape([x0,y0+.5,x1,y1,m,y0+6.5,x0,y0+6.5],strip(x0,0,x1,0,['#5c2a14','#c07a30',lemon]));
       }else for(let j=0;j<3;j++){
         const dx=171-j*9;
         shape([dx,-22+j*14,263-j*17,-28+j*14,233-j*9,-17+j*14,dx+2,-12+j*14],wing);
       }
       c.restore();
     }
     const foil=strip(0,-31,0,27,['#fff3cd',amber,red,'#b56342',lemon]);
     shape([center-wide+27,-31,center+wide,-31,center+wide-26,31,center-wide,31],
       strip(0,-31,0,30,glow?['#362127','#110a16','#23151c']:[[0,'#4a0a1a'],[.10,'#2a0911'],[.55,'#0d070c'],[1,'#2b0d15']]),foil,glow?2:3);
     if(!glow)shape([center-wide+30,-26,center+wide-7,-26,center+wide-28.5,26,center-wide+8,26],null,'#ffe0a05c',1);
     shape([center-wide+29,-26,center+wide-8,-26,center+wide-11,-22,center-wide+28,-23],wing);
     atom(center-wide+21,0,glow?48:43,phase*2.75);
     const lit=strip(0,-18,0,20,['#fffdee','#fff2d0',lemon]);
     label(mission,center+26,-1.5,42,glow?281:246,lit,'center',false,27);
     if(!still){
       const sweep=ease(phase/.61);
       flare(center-wide+25+2*(wide-25)*sweep,-28,8,lemon);
       for(let j=0;j<(glow?42:16);j++){
         const a=(j*.618034)%1,side=j%2?1:-1,step=clamp((phase-a*.17)/.76);
         const px=center+side*(48+(147+65*a)*Math.sqrt(step));
         const py=8-4*step*(1-step)*(15+56*a)+step*(j%4)*9;
         c.save();c.globalAlpha*=Math.sin(Math.PI*step);
         if(Math.abs(px-center)>181||Math.abs(py)>32){
           if(j%5===0)flare(px,py,4.7+3*a,lemon);
           else if(!glow){circle(px,py,3.4,amber+'40');circle(px,py,1.3+a*.7,'#fff0c8')}
           else{c.translate(px,py);c.rotate(a*TAU+step*8);ray(-2,-5,3+a*3,6+4*a,j%3?lemon:amber)}
         }
         c.restore();
       }
     }
     c.restore();
   }
   c.restore();
 }
 root.RVHypeArt=Object.freeze({tier,name,draw});
})(globalThis);
