// Molten release sprite for a fully charged Fire throw. Coordinates are stage pixels.
// The contact point is the end of the muzzle. No input or unlock logic here.
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVFlameDragon=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const {sin,cos,min,max,PI}=Math;
  const clamp=n=>max(0,min(1,n));
  const num=(n,d=0)=>Number.isFinite(n)?n:d;
  const ease=n=>{n=clamp(n);return n*n*(3-2*n);};
  const ink='#351219',wine='#8a170f',gold='#ffb627',sun='#ffe684',white='#fff9c8';
  const paths=new Map();
  function paint(c,fill,line,width=.8){
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke();}
  }
  // Cache the fixed horn, mask and scale outlines. Animated silhouettes
  // are traced directly in the local 2D context each frame.
  function art(c,d,fill,line,width=.8){
    width*=.52;
    let p=paths.get(d);
    if(!p){
      if(typeof root.Path2D==='function')p=new root.Path2D(d);
      else{
        // A canvas supplied by a host may not expose its Path2D constructor.
        const ops={M:'moveTo',Q:'quadraticCurveTo',C:'bezierCurveTo',L:'lineTo',Z:'closePath'};
        p=d.split(/(?=[A-Z])/).map(s=>[ops[s[0]],s.slice(1).trim().split(/\s+/).filter(Boolean).map(Number)]);
      }
      paths.set(d,p);
    }
    if(Array.isArray(p)){
      c.beginPath();
      for(const [method,values] of p)c[method](...values);
      paint(c,fill,line,width);
      return;
    }
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(p);}
  }
  function tone(c,x,y,X,Y,...colors){
    const g=c.createLinearGradient(x,y,X,Y);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function disc(c,x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=color;c.fill();
  }
  function halo(c,x,y,w,h,hue,alpha=1){
    c.save();
    try{
      c.translate(x,y);c.scale(w,h);c.globalAlpha*=alpha;
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,hue+'db');g.addColorStop(.38,hue+'73');g.addColorStop(1,hue+'00');
      c.fillStyle=g;c.fillRect(-1,-1,2,2);
    }finally{c.restore();}
  }
  // Independent vanes sweep away from the crest. The flick at the end
  // travels farther than the base and is delayed along the mane.
  function vane(c,x,y,dx,dy,w,bend,fill){
    c.beginPath();c.moveTo(x,y);
    c.bezierCurveTo(x+dx*.28,y-w,x+dx*.67,y+dy*.63+bend-w*.45,x+dx,y+dy);
    c.bezierCurveTo(x+dx*.81,y+dy*.61+bend+w*.80,x+dx*.47,y+dy*.67+w,x,y+w*.43);
    c.closePath();paint(c,fill);
  }
  // The relief comes from these outlines alone. Sample their height field
  // on our own small transparent plate once. No stage pixels are read.
  function temper(plate,ember){
    const c=plate?.c;
    if(!c?.getImageData||!c?.putImageData)return;
    const {width:w,height:h}=plate.surface;
    const image=c.getImageData(0,0,w,h),pixels=image.data;
    if(pixels.length!==w*h*4)return;
    const z=new Float32Array(w*h),m=new Float32Array(w*h);
    for(let i=0,j=0;i<z.length;i++,j+=4){
      z[i]=pixels[j+3]/255*(.16+(.34*pixels[j]+.49*pixels[j+1]+.01*pixels[j+2])/255);
    }
    // Smooth only the virtual bevel, keeping the silhouette and eye sharp.
    for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
      m[i]=(4*z[i]+2*(z[i-1]+z[i+1]+z[i-w]+z[i+w])+
        z[i-w-1]+z[i-w+1]+z[i+w-1]+z[i+w+1])*.0625;
    }
    for(let y=2;y<h-2;y++){
      const ripple=sin(y*.21),line=cos(y*.077);
      for(let x=2;x<w-2;x++){
        const i=y*w+x,j=i*4;
        if(!pixels[j+3])continue;
        const r=pixels[j],g=pixels[j+1],b=pixels[j+2];
        if(g>r+20&&b>r+20){pixels[j+1]=min(255,1.27*g);pixels[j+2]=254;continue;}
        const nx=3.1*(m[i-2]-m[i+2]),ny=3.1*(m[i-w*2]-m[i+w*2]);
        const inv=1/Math.sqrt(1+nx*nx+ny*ny);
        const light=clamp((.61*nx-.77*ny+.54)*inv),spec=light*light*light*light;
        const rim=1-inv;
        const grain=(((x*7919+y*4033)^(x*y*511))&255)/255-.5;
        const texture=.033*grain+.035*sin(.59*x+1.82*ripple)*line;
        const bronze=r/255,heat=g/255,ivory=b/255;
        const base=.29*bronze+.52*heat+.13*ivory;
        const signal=clamp((base+.06)*(1.01-.27*y/h)+texture+
          (.33*(light-.53)+.32*spec*spec+.22*rim)*min(1,base*1.7));
        const k=signal*signal,glow=k*k,burn=1-signal;
        pixels[j]=255*(1-burn*burn*burn*burn)-16*(1-bronze);
        pixels[j+1]=252*signal*(.23+.81*signal)+13*spec;
        pixels[j+2]=12+228*glow+12*spec+8*(1-bronze);
        if(r<125&&g<55){
          // The deepest cuts keep the teeth, pupil and brow readable.
          pixels[j]=r*.64+rim*55;pixels[j+1]=g*.64+rim*16;pixels[j+2]=b*.62;
        }
        pixels[j+3]*=ember?.56+.39*signal:.93+.07*signal;
      }
    }
    c.putImageData(image,0,0);
  }
  function scute(c){
    // Three staggered scales over the illuminated underside of a segment.
    const edge=tone(c,-1,-10,2,10,'#ffb319','#cc3112','#631217','#eb3908','#ff9210','#fff597','#f56c07','#bf110d');
    art(c,'M-6 -8 Q0 -12 5 -8 Q2 -5 6 -1 Q3 3 6 7 Q2 11 -7 9 C-1 4 -5 3 -4 1 Q-2 -4 -6 -8 Z',edge,'#ff7d23',.5);
    art(c,'M-6 9 Q-1 8 -5 1 Q1 6 5 3 Q1 8 -6 9 Z','#ffe65f');
    art(c,'M-4 8 Q-1 7 -2 5 Q1 7 4 4 Q1 8 -4 8 Z','#fffce4');
    art(c,'M-4 9 Q3 11 5 6',null,'#ffcf39',.9);
    const g=tone(c,-3,-5,2,3,'#fffacc','#ff940c','#d4290f','#7d1111');
    art(c,'M-6 -5 Q0 -9 5 -6 Q2 -3 4 -2 Q-1 0 -6 -5 Z',g,'#ff7906',.5);
    art(c,'M-6 -5 Q-2 -8 4 -6 Q-1 -6 -6 -5 Z','#fff6a1');
    art(c,'M-5 -4 Q1 -2 4 -3 L4 -2 Q0 0 -5 -4 Z','#96140b');
    art(c,'M-8 -1 Q-3 -4 2 -1 Q4 1 5 1 Q0 6 -8 -1 Z',
      tone(c,-2,-2,-2,3,'#ffa818','#ff6012','#c5150e','#74110c'),'#fb4914',.53);
    art(c,'M-6 -1 Q0 -3 3 1 Q-1 -1 -6 -1 Z','#fffca3');
    art(c,'M-4 -1 L1 0 L-1 1 Z','#ffca1c');
    art(c,'M-6 -8 Q-3 -12 4 -9 Q-3 -9 -6 -8 Z','#ffeb96');
  }
  function flash(c){
    halo(c,0,0,5.8,5.8,'#ff5416',.88);
    halo(c,0,0,3.5,3.5,'#ffce4a',.95);disc(c,0,0,1.2,'#fffef2');
  }
  function putLight(c,x,y,w,h,alpha,stamp=layer?.spark){
    if(!stamp)return;
    const a=c.globalAlpha;c.globalAlpha*=alpha;
    c.drawImage(stamp.surface,x-w,y-h,w*2,h*2);
    c.globalAlpha=a;
  }
  // Local amber bounce around the moving volume. The underside catches
  // it first, leaving the brow and other dark cuts available for contrast.
  function ion(c,L,t,beat){
    const a=c.globalAlpha;
    for(let i=0;i<12;i++){
      const g=i*.7548+t*.112,h=g-Math.floor(g),dir=i%2?1:-1;
      const x=-29-h*min(61,L*.66),y=dir*(9+10*sin(g*3.17))+5*cos(g*2.3);
      const r=(3.8+(i%4)*2.83)*sin(h*PI);
      if(r<.15)continue;
      putLight(c,x,y,2.26*r,r,.27+.17*beat);
      if(i%2){
        vane(c,x,y,-r*1.42,-dir*r*.58,r*.16,dir*2.4,'#ffc74b77');
      }
    }
    c.globalAlpha=a;
  }
  function particles(c,L,t,beat,seed,front){
    const alpha=c.globalAlpha;
    const n=front?26:78;
    for(let i=0;i<n;i++){
      const phase=i*.7549+(front?.27:.52)+seed*.189;
      const offset=phase+t*.135*(.72+.13*(i%6)),f=offset-Math.floor(offset);
      const weight=sin(PI*f),side=i%2?1:-1;
      const x=-12-(front?.78:.90)*L*f-14*f;
      const y=sin(2.14*phase+f*3.41)*5.5+side*(7+f*16+7.4*sin(phase*9.41+f*3))+1.7*sin(t+phase);
      const size=(.13+.082*(i%6))*(.7+.42*weight+.24*beat),speed=1.8+3.4*weight;
      c.globalAlpha=alpha*weight*min(1,L*.028)*(front?.82:.98);
      if(i%6===0)putLight(c,x,y,5*size+1.8,4*size+1.2,.94);
      if(i%8===0){
        c.fillStyle='#fff9b9';c.fillRect(x-size*1.5,y,size*2.4,.25);
        c.fillRect(x,y-size,.22,size*2.4);
      }
      if(i%4<2){
        c.fillStyle=i%4?'#f95316':'#ffde76';
        c.fillRect(x,y,size*.89,size*.87);
        c.fillRect(x-1.2,y+1.5,size*.53,size*.56);
        continue;
      }
      c.beginPath();c.moveTo(x-size*speed,y+.5*side);c.lineTo(x,y-size);
      c.lineTo(x+size*1.3,y);c.lineTo(x,y+size);c.closePath();
      paint(c,i%7===0?'#fff698':i%3===1?'#ff7e18':i%3?'#ff3c0f':'#ffd75b');
    }
    c.globalAlpha=alpha;
  }

  // A ribbon in a moving frame. The dorsal plates and belly markings
  // travel with the same backbone, while fragments shed at a slower speed.
  function body(c,L,phase,beat,still){
    if(L<2)return;
    const n=36,p=[],growth=min(1,L/78),reach=min(1,L/49);
    const alpha=c.globalAlpha;
    for(let i=0;i<=n;i++){
      const u=i/n,t=phase-8.3*u;
      const y=4-5*u+sin(t)*(6.5+8*u)*ease(u*2.85)*growth+2.9*sin(u*8);
      const r=(12.8+.9*beat+.94*cos(t)+.74*sin(2*t))*Math.pow(1-u,.65)*reach+.13;
      p.push({x:-25-L*u,y,r});
    }
    for(let i=0;i<=n;i++){
      const a=p[max(0,i-1)],b=p[min(n,i+1)],d=p[i];
      const dx=b.x-a.x,dy=b.y-a.y,s=d.r/Math.hypot(dx,dy);
      d.nx=-dy*s;d.ny=dx*s;d.angle=Math.atan2(-dy,-dx);
    }
    function ribbon(hi,lo,fill,stroke,width){
      c.beginPath();
      for(let i=0;i<=n;i++){
        const d=p[i];c.lineTo(d.x+d.nx*hi,d.y+d.ny*hi);
      }
      for(let i=n;i>=0;i--){
        const d=p[i];c.lineTo(d.x+d.nx*lo,d.y+d.ny*lo);
      }
      c.closePath();paint(c,fill,stroke,width);
    }
    // Short swept sheets of flame on the two sides of the spine.
    function curl(i,side,hot,f){
      const d=p[i],v=phase*1.7+i*3.18+2.3*side;
      const s=side*(hot?.62:.58);
      const x=d.x+d.nx*s,y=d.y+d.ny*s,w=d.r*side;
      const tx=max(-117,x-(.96+.38*sin(v)+f*.52)*d.r-3*growth);
      const ty=max(-33,min(33,y-w*(.24+.49*sin(v*.84)+.61*f)));
      const hx=d.r*(.78+.38*sin(v)),hy=w*(hot?.56:.89);
      c.beginPath();c.moveTo(x,y+.28*w);
      c.bezierCurveTo(x-.27*hx,y-hy,tx+hx*.24,ty+.72*hy,tx,ty);
      c.bezierCurveTo(tx+.16*hx,ty+1.12*hy,x-hx,y+.08*w,x,y+.28*w);
      paint(c,hot?'#ffb61e96':'#f64113aa',hot?'#ffe87152':'#fb601c65',.37);
      c.beginPath();c.moveTo(x-.1*hx,y+.09*w);
      c.bezierCurveTo(x-.36*hx,y-.58*hy,tx+hx*.16,ty+.96*hy,tx,ty);
      c.quadraticCurveTo(tx+hx*.47,ty+hy,x-.1*hx,y+.09*w);
      paint(c,hot?'#fffbbcd5':'#ffc318c4');
    }
    if(!still){
      for(let i=4;i<35;i+=2)curl(i,i%4===0?1:-1,false,i%3===0?1.08:.76);
    }
    ribbon(1.22,-1.15,'#f1241048','#ff542045',.53);
    ribbon(.98,-.95,'#d62c0d9e','#ff9f127f',.54);
    ribbon(.98,.01,'#8a0d0dba');
    ribbon(.73,-.86,'#ff78179e');
    ribbon(.18,-.74,'#ffe336ab');
    ribbon(-.12,-.48,'#fffcd4d4');
    if(layer?.scale){
      // Each plate rides the local tangent. The small overlap hides the
      // curved joins while the bare embers remain visible in the gaps.
      for(let i=32;i>=4;i-=3){
        const d=p[i],k=min(1,d.r/6.4);
        c.save();
        try{
          c.translate(d.x,d.y);c.rotate(d.angle);
          c.scale((1.02+.13*sin(phase-i*.25))*reach*k,.108*d.r);
          c.globalAlpha=alpha*(.86+.12*cos(phase-.44*i));
          plate(c,layer.scale);
        }finally{c.restore();}
      }
    }
    if(!still){
      for(let i=5;i<35;i+=4)curl(i,i%8===1?1:-1,true,.82);
      for(let i=5;i<35;i+=3){
        const d=p[i],v=.52+.4*sin(phase-i*.43),w=1.3+d.r*(.24+.39*v);
        putLight(c,d.x-.37*d.nx,d.y-.37*d.ny,w,w*.76,.33+.54*v);
        if(v>.5){
          const px=d.x-.35*d.nx,py=d.y-.35*d.ny;
          c.beginPath();c.moveTo(px-w*.52,py-w*.24);
          c.quadraticCurveTo(px,py+w*.12,px+.46*w,py-.17*w);
          paint(c,null,'#fffdbeaa',.32);
        }
      }
    }
    c.globalAlpha=alpha;
  }
  function mane(c,phase,beat,still){
    const fire=tone(c,-54,-11,-21,7,'#d31e29','#ff6422','#ffbf20');
    art(c,'M-15 -8 Q-23 -20 -34 -18 Q-43 -17 -47 -22 Q-46 -16 -40 -13 Q-51 -13 -55 -17 Q-53 -9 -45 -6 Q-55 -4 -63 -10 Q-58 1 -49 2 Q-57 8 -64 5 Q-58 14 -48 11 Q-49 18 -59 19 Q-47 25 -37 18 Q-36 23 -43 27 Q-28 26 -25 14 Q-17 10 -15 -8 Z',fire,ink,1.25);
    for(let i=0;i<6;i++){
      const a=phase*1.23+i*1.58,k=still?0:sin(a);
      const x=-30+i*.6,y=-12+i*5;
      const dx=-17-(i%3)*4.6-2.4*k;
      const dy=(i-2.5)*3.2+sin(i*.8)*2+2.8*k;
      vane(c,x,y,dx,dy,5.3+.5*beat,3*sin(a+1),i%2?gold:'#ffba19');
      vane(c,x-2,y,dx*.72,dy*.75,2.1,1.9*sin(a+1),i%2?white:'#ffef80');
    }
    art(c,'M-32 -10 Q-43 -15 -50 -9 Q-47 -12 -36 -6 Q-44 -6 -49 -1 Q-45 -4 -38 1 L-32 9 Q-37 12 -39 18 Q-29 17 -22 9 Z','#c11b24');
    // Forked, backward-swept antlers, a dark far horn and a gilt near horn.
    art(c,'M-24 -9 Q-26 -19 -31 -22 L-29 -28 Q-34 -26 -34 -22 L-41 -26 L-44 -31 Q-45 -24 -40 -21 Q-30 -15 -30 -8 Z','#df4a1c',ink,1.12);
    art(c,'M-25 -11 Q-28 -18 -35 -20 L-40 -24 L-35 -22 Q-32 -26 -31 -26 L-32 -21 Q-26 -18 -25 -11',sun);
    art(c,'M-31 -7 Q-33 -15 -41 -17 Q-50 -17 -55 -25 Q-51 -22 -46 -22 Q-51 -26 -49 -31 Q-47 -26 -40 -22 Q-39 -27 -42 -32 Q-35 -28 -36 -21 Q-27 -18 -26 -12 L-28 -7 Z',
      tone(c,-43,-30,-33,-10,'#fff6b9','#ffd359','#e27624','#ae3228'),ink,1.28);
    art(c,'M-51 -23 Q-43 -18 -39 -19 L-33 -16 Q-37 -21 -37 -25 Q-39 -21 -38 -20 Q-44 -21 -47 -25 L-45 -21 Z',white);
    art(c,'M-32 -11 Q-40 -11 -44 -15 Q-43 -6 -34 -5 L-29 -7 Z','#e74720',ink,1.13);
    art(c,'M-41 -12 Q-36 -11 -33 -8 Q-39 -8 -41 -12',sun);
  }
  function jaw(c,phase,age,beat,still){
    const open=still?.1:.025+.19*ease(age/.09)+.072*sin(phase*1.35)+.058*beat;
    // A hinged lower jaw reveals the dark mouth and the glowing tongue.
    art(c,'M-29 -3 C-19 4 -12 -3 -3 1 L-5 12 Q-10 18 -22 11 L-29 8 Z',tone(c,-16,-1,-16,13,'#310f1d','#5c1013','#fd3e1a'),ink,1.15);
    putLight(c,-14.8,6.5,7.8,4.3,.57);
    c.save();
    try{
      c.translate(-23,4);c.rotate(open);c.translate(23,-4);
      art(c,'M-29 4 C-24 6 -18 2 -12 6 Q-7 9 -4 6 Q-1 5 -1 8 Q-1 12 -9 14 Q-15 15 -19 12 L-26 13 Q-21 15 -18 16 Q-24 19 -31 14 L-27 10 L-31 7 Z',
        tone(c,-14,6,-13,17,'#ffdf46','#ff7816','#bf2424'),ink,1.3);
      art(c,'M-22 7 Q-15 3 -11 7 Q-7 10 -4 7 Q-4 12 -11 12 Q-22 12 -22 7 Z','#7a1415');
      art(c,'M-23 6 C-17 5 -17 9 -11 8 Q-7 9 -7 11 Q-18 11 -23 6 Z','#ff7622');
      art(c,'M-20 6 Q-17 6 -14 9 Q-18 7 -20 6',sun);
      art(c,'M-13 11 L-11 7 L-10 11 L-8 11 L-5 5 Q-3 9 -6 12 Z',white,ink,.58);
      art(c,'M-18 12 Q-9 15 -2 9 Q-9 17 -18 12',white);
      art(c,'M-22 12 Q-20 17 -14 17 Q-18 18 -21 17 Q-23 24 -31 24 Q-27 22 -27 18 Q-31 22 -38 20 Q-30 18 -29 11 Z',gold,wine,.9);
      art(c,'M-23 15 Q-23 20 -29 23 Q-25 21 -25 15 L-27 15 Q-23 11 -20 14 Z',white);
    }finally{c.restore();}
  }
  function skull(c){
    // The high brow and nostril break the silhouette even at 1x.
    art(c,'M-38 -3 L-39 -8 L-34 -6 Q-38 -15 -29 -13 Q-23 -20 -15 -12 L-13 -15 Q-10 -10 -14 -7 Q-12 -5 -9 -5 Q-7 -9 -3 -8 Q2 -6 0 -2 L-1 1 Q-1 4 -5 4 L-12 3 Q-15 1 -18 2 L-23 8 Q-26 15 -35 11 L-39 14 Q-41 8 -36 4 L-44 4 Q-42 -2 -38 -3 Z',
      tone(c,-23,-15,-22,13,'#fff29c','#ffb62a','#e9411c','#b11730'),ink,1.52);
    art(c,'M-37 -5 Q-30 -6 -29 -1 Q-28 4 -21 4 Q-25 10 -32 9 L-30 12 Q-39 10 -36 5 Q-41 6 -41 3 Q-35 3 -35 0 Z','#ab172c');
    // Gold cheek curls and raised bone plate.
    art(c,'M-42 1 Q-34 -4 -31 2 Q-28 6 -23 5 Q-24 10 -33 8 Q-36 7 -34 5 Q-32 4 -31 6 Q-34 6 -32 7 Q-29 8 -29 5 Q-29 1 -35 1 Z',sun,wine,.78);
    art(c,'M-36 11 Q-36 8 -32 9 Q-26 12 -23 5 Q-24 15 -32 15 Q-30 12 -36 11 Z','#ff8214',ink,.98);
    art(c,'M-34 11 Q-30 13 -26 10 Q-30 14 -34 11',white);
    art(c,'M-26 -11 Q-23 -17 -19 -14 L-17 -18 Q-15 -15 -17 -12 Q-14 -13 -14 -14 Q-14 -9 -19 -9 Z',sun,wine,.8);
    art(c,'M-21 -13 L-19 -16 L-20 -12 L-24 -11 Z',white);
    // Deep socket, luminous iris and a vertical pupil.
    art(c,'M-33 -7 C-29 -13 -22 -10 -16 -6 L-14 -2 L-18 -3 Q-24 4 -30 -1 L-28 1 Q-33 1 -35 -4 L-30 -3 Z',ink);
    art(c,'M-30 -6 Q-25 -8 -18 -4 Q-23 1 -28 -2 Z',white);
    disc(c,-23.35,-4.35,2.86,'#08bbb2');
    disc(c,-22.78,-4.1,2.03,'#83ffef');
    art(c,'M-22.4 -6.6 Q-20.4 -4.1 -22.7 -1.9 Q-24.6 -4 -22.4 -6.6 Z','#261231');
    disc(c,-21.54,-5.1,.75,'#ffffff');
    art(c,'M-17 -5 Q-21 -14 -30 -12 L-37 -16 Q-36 -11 -29 -9 L-34 -10 Q-31 -7 -25 -7 Q-20 -6 -17 -4 Z',
      tone(c,-28,-13,-28,-5,'#fffed5','#ffc52e','#ff7311'),ink,1.15);
    art(c,'M-34 -13 Q-31 -10 -27 -11 Q-23 -11 -19 -6 Q-24 -9 -28 -9 Q-32 -9 -34 -13',white);
    art(c,'M-26 .3 Q-20 1 -17 -4 L-14 -1 Q-18 -1 -20 1 L-25 4 Z',gold,wine,.62);
    art(c,'M-13 -5 Q-11 -3 -8 -5 L-6 -7 Q-3 -7 -1 -5 L-4 -1 L-12 -1 Z',sun);
    art(c,'M-8 -4 C-5 -8 -2 -6 -3 -4 Q-5 -2 -8 -4 Z',ink);
    art(c,'M-6 -3 Q-2 -3 -2 -6 Q0 -2 -6 -3 Z',white);
    art(c,'M-15 -4 L-10 -3 L-12 -1 L-16 -2 Z','#ed4921');
    // Broken ivory teeth against the purple mouth cavity.
    art(c,'M-19 1 L-10 .6 L-3 2 Q-3 6 -7 8 L-7 4 L-9 6 L-10 3 L-12 5 L-14 2 L-16 4 Z',white,ink,.73);
    art(c,'M-21 2 C-16 -5 -10 1 -6 .1 Q-1 -.8 -.2 -1 Q1 3 -4 3 Q-13 0 -17 2 L-20 5 Z',gold,ink,.98);
    art(c,'M-19 1 C-14 -3 -8 2 -2 .2 Q-4 2 -9 1 Q-17 .1 -19 1 Z',white);
  }
  function whiskers(c,phase,still){
    const a=still?0:sin(phase+.95),b=still?0:cos(phase*1.1);
    c.beginPath();
    c.moveTo(-6,-1);c.bezierCurveTo(-13,-2,-11,4.7,-22,4);
    c.bezierCurveTo(-37,2,-36,-8-2*a,-52,-5+b*3);
    c.bezierCurveTo(-63,-2+4*b,-56,6+3*a,-51,2+3*a);
    c.bezierCurveTo(-55,4+3*a,-58,-2+4*b,-52,-3+3*b);
    c.bezierCurveTo(-40,-5-2*a,-34,6,-22,6);
    c.bezierCurveTo(-13,6,-12,-.5,-6,-1);
    paint(c,tone(c,-31,-1,-31,4,'#ff8808','#fff397','#fffedd','#ffac13'),ink,.55);
    c.beginPath();c.moveTo(-9,-1);
    c.bezierCurveTo(-16,1,-14,6,-27,4);c.bezierCurveTo(-36,3,-43,-8-2*a,-54,-4+b*3);
    paint(c,null,white,.82);
    c.beginPath();c.moveTo(-5,1);
    c.bezierCurveTo(-1,-2,5,-1,6,4);
    c.bezierCurveTo(10,13,2,20+b*2,-4,22+b*2);
    c.bezierCurveTo(-14,25+a*3,-8,19+a*2,-5,20+a*2);
    paint(c,null,'#e23c1377',1.9);paint(c,null,'#ffe471',.87);
  }

  // Composite the plume once so it fades evenly. Cache the relief and
  // two sizes of emission sprite on transparent private surfaces.
  let layer=null;
  function buffer(target){
    if(layer!==null)return layer;
    const scale=3;
    function make(w,h,x,y,fn){
      const width=w*scale,height=h*scale;
      const surface=typeof root.OffscreenCanvas==='function'?new root.OffscreenCanvas(width,height):
        (target.canvas?.ownerDocument||root.document)?.createElement?.('canvas');
      if(!surface)return null;
      surface.width=width;surface.height=height;
      const c=surface.getContext('2d',{willReadFrequently:true});
      if(!c)return null;
      c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
      c.lineCap='round';c.lineJoin='round';
      if(fn)fn(c);
      return {c,surface,x,y,w,h};
    }
    try{
      const whole=make(138,84,-124,-42);
      if(whole){
        whole.back=make(70,67,-67,-35,c=>mane(c,1.4,.5,false));
        whole.front=make(49,41,-46,-22,skull);
        whole.scale=make(18,24,-9,-12,scute);
        whole.spark=make(12,12,-6,-6,flash);
        whole.light=make(38,38,-19,-19,c=>halo(c,0,0,19,19,'#ff511b'));
        temper(whole.back,true);temper(whole.front,false);temper(whole.scale,true);
        return layer=whole;
      }
    }catch(_){/* draw directly on a basic 2D surface */}
    return layer=false;
  }
  function plate(c,p){c.drawImage(p.surface,p.x,p.y,p.w,p.h);}
  function plume(c,age,t,v,seed,still){
    const phase=still?1.8:1+age*6.8+.34*sin(t*2.8)+seed*.37;
    const beat=still?0:v;
    const length=still?45:90*ease((age+.01)/.185);
    const k=still?1:.57+.43*ease(age/.085);
    c.save();
    try{
      c.lineCap='round';c.lineJoin='round';
      c.scale(k,k);
      if(!still){
        if(layer?.light){
          putLight(c,-28,0,41,37,.89+.11*beat,layer.light);
          putLight(c,-28-length*.45,0,26+length*.27,27,.59+.21*beat,layer.light);
          putLight(c,-6,4,18.5,18,.39+.13*beat+.11*cos(phase),layer.light);
        }else{
          halo(c,-28,0,41,35,'#ff6021',.8+.18*beat);
          halo(c,-28-length*.45,0,26+length*.27,25,'#ff3822',.43+.19*beat);
        }
        ion(c,length,phase,beat);
        particles(c,length,phase,beat,seed,false);
      }
      body(c,length,phase,beat,still);
      if(layer?.back)plate(c,layer.back);else mane(c,1.4,.5,false);
      jaw(c,phase,age,beat,still);
      if(layer?.front)plate(c,layer.front);else skull(c);
      whiskers(c,phase,still);
      if(!still){
        particles(c,length,phase,beat,seed,true);
        c.globalCompositeOperation='screen';
        putLight(c,-28,-10,7,4,.54+.28*beat);
        putLight(c,-39,-20,4.3,3,.4+.24*cos(phase));
        putLight(c,-42,-18,4,2,.31+.29*sin(phase));
        putLight(c,-3,-6,3.6,2.6,.57+.22*sin(phase));
        putLight(c,-16,8,6.6,4,.36+.15*sin(phase*1.35));
        putLight(c,-35,4,7,5,.41+.32*cos(phase*1.14));
      }
    }finally{c.restore();}
  }
  function draw(ctx,opts){
    if(!ctx||!opts||!Number.isFinite(opts.x)||!Number.isFinite(opts.y))return false;
    const age=num(opts.age),power=clamp(num(opts.power,1)),angle=num(opts.angle);
    if(age<0||power<=0||ctx.globalAlpha===0)return false;
    const still=opts.reduced===true,beat=clamp(num(opts.beat)),t=num(opts.t,age);
    const seed=((num(opts.seed)|0)>>>0)%97;
    const fade=power*(still?1:.12+.88*ease(age/.065));
    const b=buffer(ctx);
    ctx.save();
    try{
      ctx.translate(opts.x,opts.y);ctx.rotate(angle);
      if(cos(angle)<-1e-6)ctx.scale(1,-1);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha*=fade;
      ctx.shadowColor='transparent';ctx.shadowBlur=0;
      if('filter' in ctx)ctx.filter='none';
      if(b){
        if(!still||!b.staticFrame){
          b.c.clearRect(b.x,b.y,b.w,b.h);
          plume(b.c,age,t,beat,seed,still);
          b.staticFrame=still;
        }
        ctx.imageSmoothingEnabled=true;
        plate(ctx,b);
      }else plume(ctx,age,t,beat,seed,still);
      return true;
    }finally{ctx.restore();}
  }
  return {draw};
});
