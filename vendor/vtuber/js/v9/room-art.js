// Short music questions for the unmirrored portrait. Draw only the aggregate
// supplied by the current local round. No chat strings or names on the card.
(function(root){
 'use strict';
 const cream='#fff5e8',muted='#dfcbbd',gold='#ffcb73',red='#ff3b52',blue='#65edff',dark='#100d18';
 const clamp=x=>Math.max(0,Math.min(1,x)),ease=t=>(t=clamp(t),t*t*(3-2*t));
 function finish(){
   const palette=root.RVColours,id=palette?.panels();
   return id&&id!=='crimson'?palette.paint(id):null;
 }
 function kit(g){
   function grad(x,y,X,Y,colors){
     const k=g.createLinearGradient(x,y,X,Y);
     colors.forEach((v,i)=>k.addColorStop(i/(colors.length-1),v));return k;
   }
   function fill(v){g.fillStyle=v;g.fill()}
   function edge(v,w=1){g.strokeStyle=v;g.lineWidth=w;g.stroke()}
   function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
   function poly(pts,color,stroke='',w=1){
     g.beginPath();for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();fill(color);if(stroke)edge(stroke,w);
   }
   function text(s,x,y,n,w,col=cream,align='left',number=false){
     g.font='700 '+n+'px '+(number?'RVNumber,':'')+'RVLabel,"Segoe UI",Arial,sans-serif';
     g.textAlign=align;g.textBaseline='middle';g.fillStyle=col;g.fillText(String(s),x,y,w);
   }
   function shell(h,color){
     const p=finish();
     if(p)color=p[1];
     const back=p&&[p[5]+'fb',p[4]+'fc',p[4]+'fa'];
     const lip=p&&[p[1],p[6],p[3],p[2],p[6],p[1]];
     if(h<=58){
       const edge=[0,12,12,0,576,0,576,h-11,565,h,0,h];
       poly(edge,grad(0,0,0,h,back||['#35202afc','#180f17fc','#100b11fa']),
         grad(0,0,576,h,lip||[color,'#7d4846','#ffdcab','#714956','#412b2c',color]),1.4);
       poly([0,12,12,0,114,0,109,3,14,3,3,14,3,h-8,0,h-4],color);
       return;
     }
     const e=[0,16,16,0,576,0,576,h-15,561,h,0,h];
     g.save();g.translate(0,4);poly(e,'#04000995');g.restore();
     poly(e,grad(0,0,0,h,back||['#321c24fa','#191119fa','#110e14f8']),
       grad(0,0,576,h,lip||[color,'#7e4846','#ffe3c2','#885f56','#261d25',color]),1.6);
     poly([0,17,16,0,116,0,113,4,18,4,4,19,4,64,0,68],color);
     for(let i=0;i<3;i++)poly([536+i*10,h-6,540+i*10,h-11,545+i*10,h-11,541+i*10,h-6],color);
   }
   function track(x,y,w,h,col,val,k){
     rect(x,y,w,h,'#08050e');const n=clamp(val)*w;
     rect(x,y+2,w,h-4,grad(x,y,x,y+h,['#35212a','#52404b','#312331']));
     if(n>0){
       rect(x,y+2,n,h-4,grad(x,y,x+n,y,[col,col,cream]));
       rect(x,y+2,n,1.8,'#ffffff94');rect(x,y+h-5,n,2,'#130d194d');
     }
     for(let i=1;i<k;i++)rect(x+i*w/k-.9,y,1.8,h,'#090715aa');
   }
   function flame(x,y,r,hot){
     g.save();g.translate(x,y);g.scale(r/36,r/36);
     g.beginPath();g.moveTo(1,30);g.bezierCurveTo(-41,26,-23,-3,-15,-12);
     g.quadraticCurveTo(-14,-2,-9,0);g.bezierCurveTo(-3,-11,-9,-18,-5,-33);
     g.bezierCurveTo(3,-31,13,-17,14,-8);g.quadraticCurveTo(17,-10,17,-17);
     g.bezierCurveTo(35,1,30,26,1,30);fill(grad(-25,18,12,-23,['#cb1631','#f52616','#ff9c21','#fff3ad']));edge('#ffac52',1.5);
     g.beginPath();g.moveTo(2,28);g.bezierCurveTo(-20,27,-12,10,-8,6);g.lineTo(-4,12);
     g.quadraticCurveTo(1,4,0,-10-hot*5);g.bezierCurveTo(15,3,20,25,2,28);
     fill(grad(0,-10,0,29,['#ff932e','#ffdf72','#fff5d5']));
     g.restore();
   }
   return {text,rect,poly,track,grad,shell,flame};
 }
 function guide(g,m,o,a){
   const {text,rect,shell}=kit(g);
   g.save();g.translate(o.x,o.y);g.scale(o.w/576,o.w/576);g.globalAlpha*=a;
   if(o.small){
     shell(55,gold);text(m.name,17,28,22,139,gold);
     rect(164,9,1,37,'#785343');text(m.title,180,17,21,376);
     text(m.sub,180,39,17,376,muted);g.restore();return;
   }
   shell(89,gold);
   text(m.kind==='mochi'?'JOIN IN':'GIFT EFFECT',20,28,17,118,gold);text(m.name,20,57,23,132,cream);
   rect(166,16,1,54,'#604242');text(m.title,183,28,25,367);text(m.sub,183,58,18,360,muted);g.restore();
 }
 function graph(g,r,o,at,replyAt){
   const {text,rect,poly,track,grad,shell,flame}=kit(g);
   const count=r.count,final=r.phase==='result',age=at-r.startedAt;
   const ping=o.calm?0:ease(1-(at-replyAt)/420);
   const x=o.x,y=o.y+(o.calm||o.small?0:5*(1-ease(age/350)));
   // Keep the flame hot and the two competing stunt colors recognizable.
   const p=finish(),hot=r.kind==='fire',pair=r.kind==='stunt',col=p?p[2]:pair?blue:hot?'#ff9757':gold;
   const number=p?p[3]:gold;
   let a=ease(age/205)*(final?ease((r.expiresAt-at)/380):1);
   if(final&&!count)a*=ease(1-(at-r.endsAt)/260);
   if(a<=.003)return;
   g.save();g.translate(x,y);g.scale(o.w/576,o.w/576);g.globalAlpha*=a;
   const remain=final?0:clamp((r.endsAt-at)/(r.endsAt-r.startedAt));
   if(o.small){
     shell(55,col);
     if(!final)rect(9,52,553*remain,2,col);
     if(hot){
       flame(34,27,23+ping*2,ping);
       text(final?'CHAT HEAT':'IS IT FIRE?',65,17,21,154);
       text(final?'FIRE responses':'Type FIRE in chat',65,38,17,154,gold);
       const heat=Math.max(0,r.momentum||0);
       track(229,19,190,17,'#ff3927',1-Math.exp(-heat/6),21);
       text(count||'FIRE',482,27,26+ping*2,94,cream,'center',true);
     }else if(pair){
       text('PILE',18,17,22,65,gold);text('Jump on the host',18,39,16,135,muted);
       text('POP',557,17,22,56,blue,'right');text('Confetti',557,39,16,89,muted,'right');
       text(r.pile,113,17,21+ping,51,cream,'center',true);
       text(r.pop,463,17,21+ping,51,cream,'center',true);
       text(final?(r.winner?r.winner+' WINS':'SPLIT ROOM'):'Type PILE or POP',286,15,20,235,cream,'center');
       rect(163,30,248,13,'#4b3743');
       if(count){
         const d=248*r.pile/count;
         if(d>0)rect(163,30,d,13,grad(163,0,163+d,0,['#f33635',gold]));
         if(d<248)rect(163+d,30,248-d,13,grad(163+d,0,411,0,[blue,'#3867da']));
         for(let i=1;i<24;i++)rect(163+248*i/24,30,1.4,13,'#150c1e8a');
       }
     }else{
       text(final?'FIRST IMPRESSION':'RATE IT  1 – 10',16,17,21,177);
       text(count?(count===1?'1 response':count+' responses'):'Type 1–10 in chat',16,39,17,178,muted);
       text(count?r.mean.toFixed(1)+'/10':'1–10',246,27,24+ping*2,95,number,'center',true);
       const max=Math.max(1,...r.bins);
       for(let j=0;j<10;j++){
         const xx=306+21.4*j,hh=r.bins[j]*22/max;
         rect(xx,8,15,22,p?p[6]+'91':'#48323e');
         if(hh)rect(xx,30-hh,15,hh,grad(0,8,0,30,p?[p[3],p[2],p[1]]:[j>6?gold:'#ffa158','#fa492b',red]));
         text(j+1,xx+7.5,40,14,20,r.bins[j]?cream:'#c3adb7','center',true);
       }
     }
     if(!pair&&!final)text(Math.ceil((r.endsAt-at)/1000)+'s',558,26,16,32,col,'right',true);
     g.restore();return;
   }
   shell(119,col);
   if(!final){
     rect(20,113,491,2,'#67464a');rect(20,113,491*remain,2,col);
     text(Math.ceil((r.endsAt-at)/1000)+'s',558,20,19,47,col,'right',true);
   }
   if(hot){
     flame(51,54,42+4*ping,ping);
     text(final?'CHAT HEAT':'IS THIS TRACK FIRE?',91,26,27,334);
     text(final?'Listeners who said FIRE':'Type FIRE in chat',92,57,22,302,gold);
     text(count?String(count):'FIRE',477,43,38+4*ping,114,count?cream:'#ff9453','center',true);
     // Heat = distinct responses during the most recent three seconds.
     // No empty percentage or artificial target. Recently active first.
     const history=Math.max(0,r.momentum||0);
     track(22,81,403,19,'#ff3927',1-Math.exp(-history/6),34);
     text(history+' in 3s',556,91,18,115,muted,'right',true);
   }else if(pair){
     const sum=r.pile+r.pop;
     const result=r.winner?(r.winner==='PILE'?'PILE WINS':'POP WINS'):r.tie?'SPLIT ROOM':'MOCHI TAKEOVER';
     text(final?result:'MOCHI TAKEOVER',20,26,25,250);
     text(final?(r.tie?'A draw. Mochis stand down.':sum+' voices'):'Type PILE or POP in chat',288,25,18.8,213,gold);
     text('PILE',20,59,27,78,gold);text('Jump on the host',87,59,18,170,muted);
     text('Confetti cannons',486,59,18,160,muted,'right');text('POP',555,59,27,62,blue,'right');
     text(r.pile,20,92,24+ping*2,50,cream,'left',true);
     text(r.pop,556,92,24+ping*2,50,cream,'right',true);
     const x=76,y=81,w=424;
     rect(x,y,w,20,'#08050e');rect(x+2,y+2,w-4,16,'#4a3a45');
     if(sum>0){
       const d=(w-4)*r.pile/sum;
       if(d>0)rect(x+2,y+2,d,16,grad(x,0,x+2+d,0,['#f33635',gold]));
       if(d<w-4)rect(x+2+d,y+2,w-4-d,16,grad(x+d,0,x+w,0,[blue,'#3867da']));
       for(let i=1;i<36;i++)rect(x+w/36*i,y+2,1.6,16,'#150c1e77');
       poly([x+d-3,y+1,x+d+3,y+1,x+d+7,y+19,x+d+1,y+19],cream);
     }
   }else{
     text(final?'FIRST IMPRESSION':'RATE IT   1 – 10',20,25,24,200);
     if(!count)text('1 – 10',20,62,35,171,number,'left',true);
     else{
       text(r.mean.toFixed(1),20,61,38+ping*3,84,number,'left',true);
       text('/ 10',112,65,22,68,cream,'left',true);
     }
     text(count?(count===1?'1 response':count+' responses'):'Type 1–10 in chat',20,94,19,191,muted);
     const max=Math.max(1,...r.bins);
     for(let j=0;j<10;j++){
       const x=228+33.15*j;
       const val=r.bins[j],h=val/max*49;
       rect(x,40,23,48,p?p[6]+'74':'#4b374365');
       if(val){
         rect(x,88-h,23,h,grad(0,88-h,0,88,p?[p[2],p[1]]:[j>6?gold:'#ff9852',j>6?'#ff582c':red]));
         rect(x,88-h,23,2.15,cream);
         text(val,x+11.5,80-h,16,30,p?p[3]:'#ffecbb','center',true);
       }
       text(j+1,x+11.5,101,16,27,val?cream:'#beabb1','center',true);
     }
   }
   g.restore();
 }
 root.RVRoomArt=Object.freeze({graph,guide});
})(globalThis);
