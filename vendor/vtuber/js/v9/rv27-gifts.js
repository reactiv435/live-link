// Realtime show reactions. The tumbling rock and the volume samples are ray-marched by
// tools/rv27/galaxy-materials.html. The paths, depth, timing, lights and debris are live.
(function(root){
  'use strict';
  function create({g,radial,gem,queue}){
    const pi=Math.PI,tau=pi*2,clamp=v=>Math.min(1,Math.max(0,v)),smooth=v=>(v=clamp(v),v*v*(3-2*v));
    const ease=v=>1-(1-clamp(v))**3;
    const mix=(a,b,t)=>a+(b-a)*t;
    const seed=i=>{const z=Math.sin(i*728.345+3.4)*32473.124;return z-Math.floor(z);};
    function sheet(name,columns,rows){
      const img=new Image();
      let ready=false;
      img.onload=()=>{ready=true;queue();};
      img.src='/assets/v9/stage/'+name;
      return (i,x,y,w,angle=0,h=w,alpha=1)=>{
        if(alpha<.01||w<.1||h<.1||!ready)return false;
        const a=img.naturalWidth/columns,b=img.naturalHeight/rows;
        g.save();g.globalAlpha*=clamp(alpha);g.translate(x,y);g.rotate(angle);
        g.drawImage(img,i%columns*a+.5,Math.floor(i/columns)*b+.5,a-1,b-1,-w/2,-h/2,w,h);
        g.restore();return true;
      };
    }
    const tile=sheet('gifts.png',2,2),stone=sheet('meteor.webp',8,4),cloud=sheet('plumes.webp',4,4);
    function sprite(i,x,y,w,a=0,h=w){if(!tile(i,x,y,w,a,h))gem(x,y,Math.min(1.7,w/45));}
    function flare(x,y,s,bright=1){
      g.save();g.globalAlpha*=clamp(bright);g.globalCompositeOperation='lighter';
      radial(x,y,s,s,['#ffdbabca','#ff760c49','#cc140000']);g.translate(x,y);
      g.beginPath();g.moveTo(0,-s);
      for(let i=0;i<4;i++){g.quadraticCurveTo(s*.032,-s*.026,s,0);g.rotate(pi/2);}
      g.fillStyle='#fff9e1';g.fill();g.restore();
    }
    function line(x,y,x1,y1,w,c){
      g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke();
    }
    function star(x,y,r,roll,yaw){
      g.save();g.translate(x,y);g.rotate(roll);g.scale(r,r);
      const p=[];
      for(let i=0;i<10;i++){
        const a=i*pi/5-pi/2,d=i%2?.485:1;
        p.push([Math.cos(a)*d*Math.cos(yaw),Math.sin(a)*d]);
      }
      function triangle(a,b,c,col){
        g.fillStyle=g.strokeStyle=col;g.lineWidth=.012;
        g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(...c);g.closePath();g.fill();g.stroke();
      }
      const back=p.map(([u,v])=>[u+.1*Math.sin(yaw),v+.085]);
      for(let i=0;i<10;i++){
        const j=(i+1)%10;triangle(p[i],p[j],back[j],'#8a3904');triangle(p[i],back[i],back[j],'#d77213');
      }
      const hues=['#8c3307','#c9610d','#ee8613','#faba29','#ffcd47','#ffe689','#fff6c9'];
      for(let i=0;i<10;i++){
        const j=(i+1)%10,a=(i+.45)*pi/5+roll;
        const v=clamp(.51+.28*Math.cos(a+1-yaw)+.24*(i%2?-1:1));
        triangle([-.34*Math.sin(yaw),-.04],p[i],p[j],hues[Math.round(6*v)]);
        line(...p[i],...p[j],.028,v>.58?'#fff9c8':'#ffb538');
      }
      g.restore();
    }
    function halo(t,a){
      const u=t-.68,k=smooth(u/.5)*smooth((3.15-t)/.5);
      if(k<=0)return;
      const x=a.topX??a.x;
      const unit=a.rig?Math.min(1.22,Math.max(.51,a.faceW/162)):1;
      const y=a.rig?a.y-(44+11*Math.sin(u*3.4))*unit:Math.max(292,a.y-68-12*Math.sin(u*3.4));
      const rx=a.rig?Math.max(89,Math.min(250,1.18*a.faceW+40)):
        Math.min(228*a.zoom,Math.max(115,Math.min(621-x,x-61)));
      const ry=36*(a.rig?unit:a.zoom);
      g.save();g.globalAlpha*=k;g.translate(x,y);g.rotate(-.085+.09*Math.sin(u*2.4));
      const list=[0,1,2].map(i=>u*3.1+tau*i/3).sort((a,b)=>Math.sin(a)-Math.sin(b));
      for(const phase of list){
        const z=Math.sin(phase),px=rx*Math.cos(phase),py=ry*z,r=(32+10*z)*k*unit;
        g.save();g.globalCompositeOperation='lighter';
        for(let j=0;j<31;j++){
          const p=phase-j*.071;
          g.globalAlpha=k*(1-j/31)*.77;
          line(rx*Math.cos(p),ry*Math.sin(p),rx*Math.cos(p-.074),ry*Math.sin(p-.074),1.4+1.2*(1-j/31),'#ffb42c');
          if(!(j%4))g.fillStyle='#ffd24d',g.fillRect(rx*Math.cos(p)+seed(j)*16-8,ry*Math.sin(p)+8*seed(j+8)-4,3,3);
        }
        radial(px,py,r*1.8,r*1.8,['#ff90117e','#ff6a0000']);g.restore();
        star(px,py,r,.12*Math.cos(phase*4)-.15,.7*Math.sin(phase*2));
        flare(px-r*.37,py-r*.32,r*.45,.63);
      }
      g.restore();
    }
    // The rock accelerates in perspective. Its leading edge meets the tracked crown at exactly 5 s.
    function flight(t,a,side){
      const p=clamp(t/5),k=.56*p+.44*p*p*p,dir=side?-1:1;
      const r=(22+123*Math.pow(p,1.52))*a.zoom;
      const hit=a.topX??a.x;
      const entry=a.rig?Math.min(612,Math.max(74,hit+dir*269)):hit+dir*Math.min(251,side?hit-68:602-hit);
      const x=mix(entry,hit,k)+dir*29*Math.sin(pi*p);
      // It enters through the clear side of the stage below the sender
      // strip. Bring it towards the camera on the last beat of the dive.
      const y=a.rig ? mix(Math.max(42,Math.min(276,a.y-104)),a.y-r*.12,k)+32*Math.sin(pi*p) :
        mix(Math.min(276,a.y-48),a.y-r*.06+40,k)+28*Math.sin(pi*p);
      g.save();g.translate(x,y);g.scale(dir,1);
      g.globalAlpha*=smooth(t/.23)*smooth((5.10-t)/.10);
      const radius=r*1.475,frame=t*8.7;
      for(let i=0;i<30;i++){
        const u=1-((t*.75+i/30)%1);
        const d=r*(.08+u*4.65),s=seed(i),bend=18*Math.sin(t*2.6+u*6.);
        const w=r*(1.8+1.45*u)*(.73+.37*s),dx=d*.83+Math.sin(i*8.3)*w*.16;
        cloud(8+i%8,dx,-d+bend+(seed(i+67)-.5)*r*.61,w,i*2.5+.44*t,w,.61*smooth((1-u)*4));
      }
      g.save();g.globalCompositeOperation='lighter';
      radial(0,0,r*2.1,r*2.1,['#ffb23acf','#ff460868','#b81b0000']);
      g.restore();
      for(let i=0;i<56;i++){
        const u=(i/56+t*1.07)%1,v=seed(i+49),d=r*(.09+u*3.72);
        const x=.83*d+r*(v-.5)*(1.4-1.06*u),y=-d+r*(seed(i+326)-.5);
        const w=r*(1.29-.88*u)*(.58+.41*seed(i+128));
        cloud(i%8,x,y,w,(v-.46)*.33+.70,w*3.42,clamp(1.11-u*1.24)*.79);
      }
      // Hot surface streamers carry bright fragments back into the cooler smoke.
      g.save();g.globalCompositeOperation='lighter';g.lineCap='round';
      for(let i=0;i<155;i++){
        const p=(frame*.11+seed(i*13))%1,d=r*(.12+3.6*p),a=seed(2*i+5);
        const k=(i%2?-1:1)*(.3+.67*a)*r*(1-.54*p);
        const x=d*.76+.8*k,y=-d+.64*k,l=(.02+.18*seed(i-35))*r*(1-p*.68);
        g.globalAlpha=clamp((1-p)*1.5)*.8;
        line(x,y,x+.71*l,y-l,.6+seed(i+290)*2.05,i%3?'#ff7619':'#fff3ae');
      }
      g.restore();
      // Rotated views are sampled from a continuous 3D surface.
      const size=radius*1.96,ph=Math.floor(frame);
      if(!stone(ph%32,0,0,size,.18*Math.sin(t),size)){
        radial(0,0,r,r,['#511714','#91210b','#ff8f08','#fffbba00']);
      }
      g.save();g.globalCompositeOperation='lighter';
      radial(-r*.54,r*.78,r*.8,r*.56,['#ffeb87d0','#ff65056b','#ff200000']);
      radial(-r*.55,r*.76,r*1.4,r*.036,['#fffde3ee','#ffba3890','#ff670000']);g.restore();
      g.restore();
    }
    function shock(x,y,t,a){
      if(t<0||t>1.2)return;
      const v=ease(t/1.2);
      g.save();g.globalCompositeOperation='lighter';g.translate(x,y);g.rotate(-.04);
      for(let i=0;i<7;i++){
        const d=(110+442*v-i*9)*a;
        g.globalAlpha=clamp((1-t/1.2)*.72)/(i*.82+1);
        g.strokeStyle=i?'#ff7012':'#ffd17c';g.lineWidth=(i%2?13:3)*(1-t*.66);
        g.beginPath();g.ellipse(0,0,d,d*.235,0,0,tau);g.stroke();
      }
      g.restore();
    }
    function impact(t,a){
      if(t<0||t>3.18)return;
      const x=a.topX??a.x,y=a.y,scale=a.zoom;
      g.save();g.translate(x,y);g.scale(scale,scale);
      // The crown takes the first impulse. Hot lobes roll down the sides
      // before they lift. Tangential eddies go off at different depths.
      const drop=Math.max(a.rig?86:160,Math.min(332,(a.eye-y)/scale));
      const radius=Math.min(264,Math.max(153,a.faceW/scale+76));
      for(let i=0;i<34;i++){
        const side=i%2?1:-1,lane=seed(i+71),u=t-.045-.105*lane-.115*seed(i*13);
        if(u<0||u>2.66)continue;
        const r=seed(i+219),s=seed(i+381),push=1-Math.exp(-6.4*u);
        const dx=side*(42+push*(radius-73+r*104)+34*u+25*Math.sin(i+u*3.3));
        const dy=(drop*(.45+1.21*lane)-10)*push-184*u*u+23*Math.cos(i*3.4+u);
        const d=(131+114*s)*smooth(u*5.9)*(1+.14*u),spin=side*(.54+u*.32)+(r-.5)*.46;
        cloud(8+i%8,dx+side*18,dy-35,d*1.23,spin,d*1.79,.86*smooth((2.48-u)*1.4));
        if(u<1.46)cloud(i%8,dx,dy,d,spin,d*(1.29+.42*r),smooth(u*8)*smooth((1.42-u-.21*s)*1.6));
      }
      // Outward pressure and buoyancy. The smoke lives longer than the hot core.
      for(let i=0;i<37;i++){
        const r=seed(i+22),delay=.26*seed(7*i),u=t-delay;if(u<0)continue;
        const s=i%2?1:-1,alpha=smooth(u*6)*smooth((3.-t)/.95)*(.73-.30*r);
        const span=1-Math.exp(-3.6*u),dx=s*(54+290*r)*span+18*Math.sin(u*1.2+i),
         dy=(95-386*seed(i+90))*span-60*u*u;
        const w=(127+154*seed(i+3))*smooth(u*4.6)*(1+.32*u);
        cloud(8+i%8,dx,dy,w,i*3.9+s*u*.45,w,alpha);
      }
      for(let i=0;i<40;i++){
        const u=t-.18*seed(i+90);if(u<0||u>1.82)continue;
        const a=-pi*(i/39)+.1*Math.sin(i);
        const m=seed(i+73),d=(66+231*m)*(1-Math.exp(-5*u));
        const x=Math.cos(a)*d*1.15,y=Math.sin(a)*d*1.37-102*u*u+36;
        const w=(96+195*seed(i+552))*(.27+.88*ease(u*3.8));
        cloud(i%8,x,y,w,.6*Math.cos(i+u),w*(1+.31*m),smooth(u*11)*smooth((1.46-u-.43*m)*1.48));
      }
      const k=smooth(t*12)*smooth((1.14-t)/.9);
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=k;
      radial(0,32,276,256,['#fffacbfd','#ff770d99','#fe190000']);
      radial(0,2,465,16,['#fffdeaec','#ffb334ac','#ff420000']);g.restore();
      shock(0,12,t,1);
      // Independent ballistic pieces with air drag, depth scaling, spin and cooling.
      g.save();g.lineCap='round';
      for(let i=0;i<375;i++){
        const v=seed(i+92),u=t-.015-.31*seed(i*29+66);
        const lifetime=.74+v*1.54;
        if(u<0||u>lifetime)continue;
        const a=seed(i+315)*tau,z=.65+seed(167+i)*.75,drag=1.15+1.95*seed(i-982);
        const speed=(324+1347*seed(i+321))*z;
        const range=speed*(1-Math.exp(-u*drag))/drag;
        const x=Math.cos(a)*range,y=(Math.sin(a)-.36)*range+225*u*u;
        const vx=Math.cos(a)*speed*Math.exp(-u*drag),vy=(Math.sin(a)-.36)*speed*Math.exp(-u*drag)+450*u;
        g.globalAlpha=clamp((lifetime-u)*2.4);
        if(i%9===0){
          const size=10+44*seed(i+4)*z;
          stone((i+Math.floor(u*26))%32,x,y,size,u*5+i,size*(.28+.56*v));
        }else{
          const streak=(.005+.066*seed(43+i))*clamp(1.2-u*.59);
          g.globalCompositeOperation='lighter';
          line(x,y,x-vx*streak,y-vy*streak,1.1+v*3,'#fd400740');
          line(x,y,x-vx*streak,y-vy*streak,.6+v*1.52,i%3===0?'#ff8c17':'#ffe785');
          if(i%33===0)flare(x,y,7+7*v);
          g.globalCompositeOperation='source-over';
        }
      }
      g.restore();g.restore();
    }
    function cinders(t,a){
      if(t<.49)return;
      const k=smooth((t-.49)/.58)*smooth((3.2-t)/.5);
      for(let i=0;i<22;i++){
        const side=i%2?1:-1,u=(t*.51+seed(8+i))%1;
        const x=a.x+side*(a.faceW*.9+u*(120+80*seed(i+91))+22*Math.sin(i+u*3));
        const y=a.eye+15-u*(200+118*seed(i+60));
        const w=(110+128*seed(i*6))*(.32+u*.96);
        cloud(8+i%8,x,y,w,i+t*.31*side,w,.76*k*Math.sin(pi*u));
      }
    }
    function shower(t,a,event){
      const f=event.count,spread=event.side?1:-1,n=52+Math.min(f,5)*6;
      const warm=smooth(t/.26)*smooth((3.95-t)/.35);
      const items=[];
      for(let i=0;i<n;i++){
        const u=t-1.91*seed(i+11);if(u<0||u>2.2)continue;
        const v=seed(i+135),wind=spread*(12*Math.sin(t*3)+39);
        const z=Math.sin(i*2.39+u*1.3),s=.69+.32*z;
        const x=a.x+(i%2?1:-1)*(32+275*v)+Math.sin(i+u*2.9)*(52+42*v)+wind*u;
        const y=Math.max(-42,a.y-445)-57+u*(272+232*seed(i+41))+126*u*u;
        const angle=(i%2?1:-1)*(.2+u*.84)*(.44+v);
        const size=(i%5===2?37:83+seed(i+61)*53)*s;
        items.push({x,y,z,u,size,angle,i});
      }
      items.sort((p,q)=>p.z-q.z);
      for(const {x,y,u,z,size,angle,i} of items){
        g.save();g.globalAlpha=warm*smooth(u*4)*smooth((2.21-u)*2.8);
        radial(x,y,.91*size,size,['#ff495b51','#ff250000']);
        if(i%5===2){g.translate(x,y);g.rotate(angle*2.1);g.fillStyle=i%3?'#da1233':'#ff9555';
          g.beginPath();g.ellipse(0,0,size*.35,size*.16,0,0,tau);g.fill();}
        else sprite(i%2,x,y,size*(.77+.23*Math.cos(u*4+i)),angle,size);
        if(i%4===1)flare(x-13,y-size*.25,size*.23,.7);
        g.restore();
      }
    }
    function clearFace(a){
      g.save();g.globalCompositeOperation='destination-out';
      g.translate(a.x,a.eye);
      if(a.tilt)g.rotate(a.tilt);
      radial(0,0,a.faceW*1.26,a.faceH*1.24,['#000','#000','#000','#000d','#0000']);
      radial(0,0,a.faceW*1.18,a.faceH*.62,['#000','#000','#000','#000','#0000']);
      g.restore();
    }
    function draw(item,age,focus){
      if(item.key==='heart')shower(age,focus,item);
      else if(item.key==='galaxy'){
        if(age<5.1)flight(age,focus,item.side);
        if(age>=5){impact(age-5,item.hit||focus);cinders(age-5,focus);halo(age-5,focus);}
      }
    }
    return {draw,sprite,clearFace,flare};
  }
  root.RVGiftFX={create};
})(globalThis);
