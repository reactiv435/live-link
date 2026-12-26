// Choreography, three-dimensional engineering and effects specific to each room.
// All measurements are metres in Blender space until they cross the view lens.
// Apparent radii in a composited beam and spark pass are a fraction of height.
(function(root) {
'use strict';
const {cos,sin,sqrt,PI:pi,exp,pow,max,min,abs}=Math,TAU=pi*2;
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],O=[0,0,0];
const ivory=[1,.932,.75],silver=[.978,.975,1],carmine=[1,.105,.04],amber=[1,.431,.096],
      gold=[1,.706,.225],pool=[.06,.64,1],aqua=[.114,1,.986],blue=[.146,.42,1];
const ink=[.086,.073,.062,.4], copper=[.61,.315,.147,.62],metal=[.253,.257,.263,.77],
      edge=[.66,.63,.55,.92],rubber=[.067,.07,.085,.18],brass=[.41,.205,.078,.75],
      flame=[1,.38,.095,2.18],white=[.9,.912,.88,2.679],deep=[.092,.077,.107,.62];
const lerp=(a,b,n)=>a+n*(b-a);
const line=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2]||0,b[2]||0,t)];
const rot=(a,b,t)=>[cos(t)*a[0]+sin(t)*b[0],cos(t)*a[1]+sin(t)*b[1],cos(t)*a[2]+sin(t)*b[2]];
const pt=(p,w)=>[p[0],p[1],w];
function create(id,g){
 const {room:d,aspect,add,sub,mul,dot,cross,norm,machine,project,point,beam,dotLight,compact}=g;
 const {hash,at,rgb,clamp,fraction:fract}=root.RVVenueScore;
 // One tap front travels left to right. Rank light follows each room's
 // own route. Both have soft edges and stop at the end, without looping.
 const prism=Array.from({length:33},(_,i)=>{
   const x=i/32;
   return rgb(rgb([.52,.18,1],[1,.12,.57],at(x,.06,.49)),[.06,.92,1],at(x,.51,.94));
 });
 function dye(h,x,col){
   if(!h?.prism)return col;
   const p=prism[Math.round(32*clamp(x))];
   return h.prism===1?p:rgb(col,p,h.prism);
 }
 function front(position,t,width) {
   const v=max(0,1-abs(position-t)/width);
   return v*v*(3-2*v);
 }
 function lightAt(h,x,route){
   if(!h)return 0;
   const wave=h.wave>0?h.wave*front(x,h.wavePhase,.19):0;
   const rank=h.rise>0?h.rise*(h.still ? .62 : .23+.77*front(route,h.phase,.29)):0;
   return .13*h.power+.38*wave+rank;
 }
 function steelwork(){
   const model={p:[],n:[],c:[],i:[]};
   function addPoint(v,n,c){const ix=model.p.length/3;model.p.push(...v);model.n.push(...n);model.c.push(...c);return ix;}
   function quad(a,b,c,d,col) {
     const N=norm(cross(sub(b,a),sub(c,a))),i=addPoint(a,N,col);
     addPoint(b,N,col);addPoint(c,N,col);addPoint(d,N,col);
     model.i.push(i,i+1,i+2,i,i+2,i+3);
   }
   function rod(start,stop,r,m,n=7,r2=r,caps=false) {
     const axis=norm(sub(stop,start)), a=norm(cross(axis,abs(axis[1])<.85?Y:X)),b=cross(axis,a);
     const center=caps?addPoint(start,mul(axis,-1),m):0;
     const end=caps?addPoint(stop,axis,m):0;
     for(let j=0;j<=n;j++){
       const t=TAU*j/n,normal=rot(a,b,t);
       const i=addPoint(add(start,mul(normal,r)),normal,m);
       addPoint(add(stop,mul(normal,r2)),normal,m);
       if(!j)continue;
       model.i.push(i-2,i-1,i+1,i-2,i+1,i);
       if(caps)model.i.push(i,center,i-2,i-1,end,i+1);
     }
   }
   function sphere(p,size,m,n=12,rings=8) {
     const s=model.p.length/3;
     for(let k=0;k<=rings;k++){
       const h=pi*k/rings-pi*.5;
       for(let i=0;i<n;i++){
         const alpha=TAU*i/n;
         const normal=[cos(alpha)*cos(h),sin(alpha)*cos(h),sin(h)];
         const a=addPoint(add(p,mul(normal,size)),normal,m);
         if(k){
           const b=i===n-1?s+k*n:a+1;model.i.push(a,b,b-n,a,b-n,a-n);
         }
       }
     }
   }
   function band(rx,ry,rad,m,z=0,N=72,sides=7,from=0,to=TAU) {
     let start=model.p.length/3;
     for(let i=0;i<=N;i++){
       const t=lerp(from,to,i/N),ct=cos(t),st=sin(t),p=[rx*ct,ry*st,z];
       const out=norm([ct/Math.max(.0001,rx),st/Math.max(.0001,ry),0]);
       for(let j=0;j<sides;j++){
         const normal=rot(out,Z,j*TAU/sides);
         const a=addPoint(add(p,mul(normal,rad)),normal,m);
         const b=j===sides-1?start+i*sides:a+1;
         if(i)model.i.push(a-sides,b-sides,b,a-sides,b,a);
       }
     }
   }
   return {quad,rod,sphere,band,model};
 }
 function pupil() {
   const p=d.motor.p;
   const inn=steelwork(),diodes=steelwork();
   inn.sphere(O,.386,[.98,.6,.22,4.2],48,27);
   // Concentric turned rings, short tubes and bronze bearings. The stem
   // is fixed to the ceiling. Flywheels rotate within the suspended cage.
   for(let s of [-1,1]){
     inn.rod([0,0,s*.304],[0,0,s*.46],.205,brass,28,.086,true);
     inn.rod([0,0,s*.455],[0,0,s*.495],.089,edge,16,.074,true);
     inn.band(.367,.367,.018,copper,.17*s);
     inn.band(.241,.241,.029,metal,.327*s);
   }
   for(let j=0;j<8;j++){
     const t=j*pi/4;
     const radial=rot(X,Y,t);
     const a=add(mul(radial,.377),mul(Z,.138));
     inn.rod(a,add(mul(radial,.374),mul(Z,-.138)),.014,brass,5);
   }
   const axes=machine('Heart · spun glass and bronze',inn.model);
   const arcs=[];
   for(let k=0;k<3;k++) {
     const u=steelwork();
     const w=2.04-k*.097,h=1.002-k*.09;
     u.band(w+.074,h+.074,.045,metal,.021,96,8);
     u.band(w,h,.034,flame,-.009,96,7);
     u.band(w-.052,h-.052,.022,copper,.033,96,6);
     for(let i=0;i<18;i++){
       const t=i*TAU/18;
       if(i%3!==0)u.band(w+.116,h+.116,.014,white,.017,6,5,t+.057,t+.304);
       const at=[w*cos(t),h*sin(t),0];
       const normal=norm([h*cos(t),w*sin(t),0]);
       const start=add(at,mul(normal,-.081)),end=add(at,mul(normal,.123));
       u.rod(start,end,.047,i%3===0?copper:ink,7,.056,true);
       u.sphere(end,.044,edge,7,5);
     }
     u.sphere([w,.011,.002],.148,white,18,13);
     u.rod([-w,.03,0],[-w,.041,.13],.102,copper,11,.065,true);
     arcs.push({w,h,unit:machine('Orbit '+(k+1),u.model)});
   }
   const gear=steelwork();
   gear.band(2.61,2.61,.066,metal,.065,108);
   gear.band(2.53,2.53,.038,copper,.11,100);
   gear.band(2.58,2.58,.024,flame,.094,100);
   for(let j=0;j<24;j++){
     const angle=j*TAU/24;
     gear.band(2.511,2.511,.024,j%3===1?white:metal,.06,4,6,angle+.035,angle+.219);
     const v=rot(X,Y,angle),s=mul(v,2.61);
     gear.rod(add(s,[0,0,-.092]),add(s,[0,0,.141]),.061,copper,9,.058,true);
     if(j%3===0)gear.rod(mul(v,2.52),mul(v,2.74),.058,metal,8,.037,true);
   }
   const rim=machine('Rigging · toothed wheel',gear.model);
   const base=project(p);
   return function motor(q,tone,hype){
     const yaw=q.rolling*.416, roll=.15*sin(q.t*.46)+q.rise*.31;
     const p0=add(p,[0,0,.085*sin(q.rolling*.78)-.24*q.release]);
     rim.put(p,rot(X,Y,yaw),rot(X,Y,yaw+pi/2),Z,q);
     const a=rot(X,Z,roll),b=rot(X,Z,roll+pi/2);
     const size=.91+.17*q.rise+.35*q.peak+.08*q.accent;
     axes.put(p0,mul(a,size),mul(b,size),[0,-size,0],q);
     const center=project(p0);
     for(let i=0;i<3;i++){
       const {w,unit}=arcs[i];
       const angle=i*pi/3+roll+q.t*.091;
       const tilt=.34+.39*sin(q.rolling*.71+2.094*i)+.68*q.release;
       const U=rot(X,Z,angle),V=rot(rot(X,Z,angle+pi/2),Y,tilt);
       const W=norm(cross(U,V));const s=1+.078*q.accent+.076*q.peak;
       unit.put(p0,mul(U,s),mul(V,s),W,q,.17);
       const a=project(add(p0,mul(U,w*s)));
       point(pt(a,a[2]-.25),.031,tone,.82);
       const z=q.rolling*(i%2?-.723:.98)+i*2.094,w0=w*s;
       const loc=t=>add(p0,add(mul(U,w0*cos(t)),mul(V,s*arcs[i].h*sin(t))));
       const spot=project(loc(z));
       point(pt(spot,spot[2]-.085),.022,ivory,.91);
       // Charge real orbital tracks beneath the crown, from one to all
       // three. Their speed and the music-driven flywheel stay independent.
       if(hype?.rise>0&&i*2<hype.rank){
         const t=i*TAU/3+(hype.still ? 0 : hype.phase*TAU);
         const count=hype.still?1:compact()?5:9;
         let last=null;
         for(let j=0;j<count;j++){
           const r=project(loc(t-.105*j));r[2]-=.12;
           const colour=dye(hype,r[0],i===1?gold:tone);
           if(!j)point(r,.055,colour,.96*hype.rise);
           else beam(last,r,.0031,.0026,colour,hype.rise*(1-j/count),6);
           last=r;
         }
         // Carry a single crest around the continuous metal rail. Each
         // sample is in the moving mechanical frame, including its depth.
         if(hype.prism>.003&&!hype.still){
           const steps=compact()?24:46;
           let a=project(loc(0));a[2]-=.076;
           for(let j=1;j<=steps;j++){
             const theta=TAU*j/steps,r=project(loc(theta));r[2]-=.076;
             const gleam=pow(.5+.5*cos(theta-t),3);
             const hue=dye(hype,.5+(r[0]-.5)*2.1,tone);
             beam(a,r,.011,.011,hue,hype.prism*(.52+.49*gleam),11);
             if(j%5===0)point(r,.038,hue,.22*hype.prism);
             a=r;
           }
         }
       }
       for(let j=1;j<8;j++){
         const first=project(loc(z-j*.055)),last=project(loc(z-(j-1)*.055));
         first[2]-=.04;last[2]-=.04;
         beam(first,last,.0011,.0016,tone,.85*(1-j/8),2);
       }
     }
     const lit=pt(center,center[2]-.65);
     const core=dye(hype,.48,tone);
     point(lit,.145*size,core,.37+.26*q.accent+.14*q.peak);
     point(lit,.051*size,ivory,.47+.18*q.accent);
     point(lit,.0065+.006*q.peak,core,.22+.24*q.energy,0,15+4*q.peak);
     if(hype?.prism>.003){
       const power=hype.prism;
       for(const side of [-1,1]){
         const l=dye(hype,.5+side*.45,tone);
         const behind=pt(center,center[2]+.81);
         dotLight(center[0]+side*.146,center[1],.253,.168,l,.33*power,4,behind[2],side*.31);
         wash(behind,[.5+side*.56,.39,7.8],.154,l,.68*power,side+.12,.019);
       }
     }
     if(q.gift>.012)for(let i=0;i<22;i++) {
       const a=i*2.4+.53*sqrt(i),r=(1-q.gift)*(.1+.06*hash(i));
       point([base[0]+cos(a)*r/aspect,base[1]+sin(a)*r,8],.006,gold,q.gift*hash(i+2));
     }
   };
 }
 function mill() {
   const {p,radius,basis}=d.motor;
   const geo=steelwork();
   const dull=[.332,.307,.295,.46],rivets=[.19,.17,.168,.55],rim=[.57,.294,.217,.42];
   for(let j=0;j<18;j++) {
     const a=TAU*(j/18+8/360),u=rot(X,Y,a),v=rot(X,Y,a+pi/2);
     const vane=(t,b)=>add(add(mul(u,.686+t*(radius-.686)-.04*b*b),
       mul(v,(.148+.302*t)*b+.023*t*t-.012*(1-t))),mul(Z,.047*(1-4*b*b)-(.131+.041*t)*b+.008*t));
     const base=lerp(.368,.532,hash(j*7));
     const skin=j%6===0?dull:[base,base*.994,base,.54];
     for(let i=0;i<5;i++){
       const x=i/5,y=(i+1)/5;
       for(let k=0;k<8;k++){
         const a=k/8-.5,b=(k+1)/8-.5;
         geo.quad(vane(x,a),vane(x,b),vane(y,b),vane(y,a),skin);
         if(i===4)geo.rod(vane(y,a),vane(y,b),.011,j%3?rim:edge,5);
       }
       for(const s of [-.5,.5])geo.rod(vane(x,s),vane(y,s),.007,metal,5);
     }
     for(let h of [.12,.81])for(let k of [-.24,.24])geo.sphere(vane(h,k),.017,rivets,5,3);
     if(j%3===0)for(let s of [-1,1])geo.rod(mul(Z,s*.125),add(add(mul(u,1.59),mul(v,s*.24)),[0,0,-.107]),.024,metal,6,.014);
   }
   for(const r of [.818,1.593]){
     geo.band(r,r,.026,rivets,-.107,90);
     geo.band(r,r,.013,dull,-.086,90);
   }
   geo.rod([0,0,-.2],[0,0,.222],.194,rim,32,.081,true);
   geo.band(.143,.143,.019,metal,.128,35);
   geo.rod([0,0,.222],[0,0,.271],.052,rivets,8,.045,true);
   const rotor=machine('Wind pump · rolled vanes',geo.model,1);
   const U=basis.x,V=basis.y;
   return (q,h)=>{
     const a=-.12*q.time-.65*q.rolling;
     rotor.put(p,rot(U,V,a),rot(U,V,a+pi/2),basis.z,q);
     // The last pool of light catches the rolled edge of each actual vane.
     // Keep the wind pump on its own clock. No added spin, even at Mythic.
     if(h?.prism>.003&&!h.still){
       // Back-light through the cutouts of the galvanised wheel. The
       // painted vanes occlude the shafts. The hub is in front of them.
       const power=h.prism,centre=project(p),back=pt(centre,centre[2]+.68);
       point(back,.217,aqua,.31*power);
       point(back,.116,prism[24],.61*power);
       const hub=pt(centre,centre[2]-.35);
       point(hub,.057,prism[14],.76*power);
       point(hub,.0097,ivory,.94*power);
       for(let j=0;j<18;j+=compact()?2:1){
         const angle=a+TAU*(j/18+8/360);
         const dir=rot(U,V,angle+.163);
         const crest=.5+.5*cos(angle-h.phase*TAU);
         const col=dye(h,.5+.45*cos(angle),gold);
         const start=project(add(p,mul(dir,radius*.44)));start[2]+=.58;
         const stop=project(add(p,mul(dir,radius*(2.33+.94*crest+.44*(j%3===1)))));
         stop[2]+=.61;
         beam(start,stop,.0041,.032+.031*crest,col,power*(.36+.37*crest),1,j*3.73);
         // One highlight per rolled metal lip. Preserve the narrow
         // gap between neighbouring vanes against the backlight.
         const p1=project(add(p,mul(rot(U,V,angle-.138),radius)));
         const p2=project(add(p,mul(rot(U,V,angle+.138),radius)));
         p1[2]-=.12;p2[2]-=.12;
         beam(p1,p2,.0066,.0066,col,power*(.44+.43*crest),11);
       }
     }
     if(h?.rise>0&&h.rank>=2&&!h.still){
       const glint=h.rise*at(h.phase,.29,.74);
       for(let j=0;j<18;j+=compact()?3:1){
         const angle=a+TAU*(j/18+8/360);
         const tip=project(add(p,mul(rot(U,V,angle),radius)));
         const flare=glint*(.48+.46*cos(angle-h.phase*TAU));
         const col=dye(h,.5+.45*cos(angle),gold);
         point(pt(tip,tip[2]-.18),.021,col,flare);
         point(pt(tip,tip[2]-.19),.0024,col,flare*.89,5);
       }
     }
   };
 }

 // Light field in front of an anchored lens. Fan heads, narrow reflected
 // rays and wide atmosphere have distinct falloff. These layers always live
 // behind the performer, including in the real-time native scene.
 function emitter(p,w,col,power,flare=true) {
   if(power<.008)return;
   point(p,w*4,col,.39*power,0);
   point(p,w*1.14,ivory,.96*power,5);
   if(flare)point(p,w*.53,col,power*.63,0,10.8);
 }
 function wash(p,q,width,color,strength,phase,k=.002){
   if(strength<.005)return;
   beam(p,q,k,width,color,.43*strength,1,phase);
   beam(p,q,k*.72,width*.58,color,.32*strength,1,phase);
   beam(p,q,k*.58,width*.093,ivory,.22*strength,1,phase);
 }
 function place(seed,count){
   return Array.from({length:count},(_,i)=>[hash(seed+i*31),hash(seed+i*83+2),hash(i*3+seed*11),hash(i*79+seed+7),hash(i*17-seed)]);
 }
 const motes=place(55,264),lantern=place(23,63);
 function sweep(q,bass,profile,row,base,sgn){
   const step=.083*q.swing+base;
   const f=row/6;
   switch(profile) {
     case 0:return sgn*(.14-.51*f-.196*cos(step*1.35));
     case 1:return .4*sin(step*1.84+row*.53)+sgn*.08;
     case 2:return sgn*(-.44+.192*cos(step*1.26+row*.081)+bass*.09);
     case 3:return sgn*(.128+f*.35-.21*sin(step*2.61+row*.48));
     case 4:return sgn*(-.28-.23*sin(step*1.19-row*.77));
     case 5:return sgn*(.24*sin(step*1.97)+.34*(f-.5)+.11);
     default:return .38*cos(step*1.287)+sgn*(.36*(f-.5)-.069);
   }
 }
 function moving(q,s,index,offset=0) {
   return lerp(sweep(q,q.bass,q.from,index,offset,s),sweep(q,q.bass,q.scene,index,offset,s),q.cut);
 }
 function filament(a,b,w,c,t,speed,glint){
   const hold=.14;
   const f=fract(t*speed),head=line(a,b,Math.min(1,f*(1+hold)));
   const tail=line(a,b,Math.max(0,f*(1+hold)-hold));
   beam(tail,head,w,w*1.43,c,glint,2);
   point(head,.011,c,.5*glint);
 }
 function foundry(){
   const motor=pupil();
   const heads=d.lamps.map(e=>({...e,start:project(e.p),end:project(e.q)}));
   const rails=d.bands.map(e=>({a:project(e.p),b:project(e.q),kind:e.kind}));
   const meters=d.meters.map(e=>({a:project(e.p),b:project(e.q),side:e.s,i:e.i}));
   const hands=d.hands.map(project);
   return (q,h)=>{
     const tone=rgb([1,.197,.051],aqua,q.cool),fire=rgb(amber,pool,q.cool);
     const whiteHot=rgb([1,.775,.509],[.61,.924,1],q.cool);
     const split=rgb([.446,.758,1],[1,.419,.138],q.cool);
     const breath=q.intensity,sky=.34*q.live+.25*q.energy+.46*q.peak+.19*q.rise+.20*q.light;
     const scan=q.swing*.27;
     motor(q,fire,h);
     // A live 12-column wall uses the actual spectrum, 44 slats per column.
     for(const tile of meters){
       const {i,side}=tile;
       const bin=i*4+(side>0?2:0),v=.15*q.accent+.068*q.live+q.fft[bin]*.69+q.peak*.27;
       const fill=clamp(v);
       const a=pt(tile.a,tile.a[2]-.56),b=pt(tile.b,tile.b[2]-.56);
       if(fill>.01) {
         const tip=line(a,b,fill),w0=.004+.0027*i/6;
         const x=.5+side*(.054+.077*i);
         const primary=dye(h,x,fire),peak=dye(h,x,split);
         beam(a,tip,w0*2.83,w0*2.1,dye(h,x,tone),.35*breath,2);
         for(let j=0;j<44*fill;j++){
           const c=line(a,b,(.47+j)/44);
           const palette=j<31?primary:j<37?whiteHot:peak;
           beam([c[0]-w0*1.53,c[1],c[2]],[c[0]+w0*1.53,c[1],c[2]],.00193,.00193,
              palette,(.36+.44*breath)*clamp(44*fill-j),6);
         }
         point(tip,.024,whiteHot,.45*breath);
       }
     }
     // Fixtures have measured physical mounting positions and grouped motors.
     for(const l of heads){
       const {start,side:s,k,i}=l;
       const p=pt(start,max(.8,start[2]-.55)),row=i+(s>0?1:0);
       const arm=moving(q,s,i,k==='arch' ? .21 : k==='wing' ? .55 : 1.318);
       const j=fract(row*.21+q.swing/9);
       const focus=q.fft[(row*4+3)%32];
       let u,w,c,angle=1;
       if(k==='wing'){
         u=[.5+arm*.85,.18+.185*(.5+.5*cos(scan*.7+i*.47))-.14*q.release,5.2];
         c=i%2?tone:whiteHot;w=.092;
       }else if(k==='arch'){
         u=[.5-s*.12+arm*1.23,.754-.341*q.rise+.11*sin(i*.78+scan),6.21+arm];
         c=i%2?split:whiteHot;w=.068+.026*q.mid;
       }else{
         u=[.5+arm*1.49,.06+.14*cos(q.rolling*.76+row*.51)-.14*q.release,6.7];
         c=i%2===0?fire:tone;w=.093;
       }
       const chase=pow(.5+.5*cos(j*TAU),3);
       const level=.029+(.14+.41*chase+.176*q.accent+.25*focus)*sky;
       // The pit carries the light up the wings into the overhead arch.
       const charge=lightAt(h,p[0],k==='pit' ? .16 : k==='wing' ? .43 : .72);
       const live=level*(k==='wing' ? .82 : k==='arch'?1.07:.81)+.65*charge;
       c=dye(h,p[0],c);
       wash(p,u,w*(1-.41*q.rise),c,live,i+.81);
       if(k==='wing'&&i!==1&&h?.prism>.003){
         const end=[.5+s*(i===0 ? .44 : .23),.79,4.63];
         wash(p,end,.136,c,.65*h.prism,i*4+s,.006);
       }
       emitter(p,k==='wing' ? .006 : .0046,c,.23+live);
       if(k==='arch'&&i%2===0) {
         const pin=[clamp(.5+arm*.7,.08,.92),.83+.1*sin(row+scan*.41),1.74];
         dotLight(pin[0],pin[1],.061,.138,fire,live*.45,4,pin[2],i);
       }
       // A high-frequency section opens a separate horizontal laser harp.
       // These thin edges glide with the truss rather than flash on/off.
       const rail=(.21*q.treble+.47*q.rise+.47*q.hero+.21*q.release+.26*q.light)*q.live+
         (h?.rank>=4&&!h.still ? .55*h.rise : 0);
       if(rail>.014 && k==='wing' && i===1) {
         const amount=compact()?5:9;
         for(let a=0;a<amount;a++){
           const f=a/(amount-1)-.5,delta=q.rolling*.77+s*.31;
           const end=[.5-.68*s,.31+f*(.26+.27*q.rise)+.132*sin(delta)+arm*.316,6];
           beam(p,end,.00072,.0016,dye(h,p[0],(a===4||a===6)?whiteHot:split),rail*.62,2);
         }
       }
     }
     for(const [i,r] of rails.entries()){
       const p=pt(r.a,r.a[2]-.32),v=pt(r.b,r.b[2]-.32);
       if(p[0]<-.25&&v[0]<-.25||p[0]>1.25&&v[0]>1.25)continue;
       if(r.kind==='post'||r.kind==='riser'){
         const glow=lightAt(h,p[0],r.kind==='riser' ? .2 : .49);
         const k=.12*breath+.62*q.fft[(i*11)%32]+q.peak*.39;
         const a=dye(h,p[0],i%4===0?split:ivory);
         beam(p,v,.0021+.0019*glow,.0021+.0019*glow,dye(h,p[0],fire),k*.73+.84*glow,6);
         filament(p,v,.0022,a,q.swing+i*.993,.249,k);
       }
     }
     for(const [j,h] of hands.entries()){
       const p=[h[0]+.0031*sin(j+q.swing*1.43),h[1]-.004*q.accent,h[2]*.8];
       point(p,.0043,j%3?gold:split,(.48+.24*sin(j+scan))*breath);
     }
     // Rare events: unzipping the roof, a diagonal waterfall, a spiral downbeat.
     if(q.hero>0) for(let i=0;i<(compact()?58:142);i++){
       const [r,s,u,v,k]=motes[i],t=q.age*.43+r*.81;
       const f=fract(t),mid=.5+(.39+.12*s)*sin(i*2.4+t);
       let x=.5+(s-.5)*(.42+.74*f),y=.19+.61*f*f;
       if(q.special===1){x=mid;y=.04+.59*f*f;}
       if(q.special===2){x=.19+s*.62+.06*sin(v*21+t);y=.11+.62*f;}
       if(q.special===3){x=.5+(.15+.43*f)*cos(20*r+t*4);y=.19+.274*f+.149*f*sin(20*r+t*4);}
       const a=(1-f)*q.hero*(.18+.71*v);
       beam([x,y,.89],[x+.003*(r-.5),y-.006-.021*u,.89],.00065,.0017,k>.27?gold:ivory,a,3);
       if(i%5===1)point([x,y,3],.0062,gold,a*.81);
     }
     // Low smoke catches light only in the wings.
     for(const side of [-1,1])for(let i=0;i<5;i++){
       let x=.5+side*(.37+.073*sin(q.t*.41+i*.93));
       let y=.43+.225*cos(q.t*.32+i*1.9);
       dotLight(x,y,.24,.19,i%2?split:fire,.03+.024*q.rise+.082*q.peak,4,3.48,i*17);
     }
   };
 }

 function countryside(){
   const turn=mill();
   const bulbs=d.lamps.map(l=>({...l,a:project(l.p)})),flies=d.flecks.map(l=>({...l,a:project(l.p)}));
   // Six transom lights from the barn's joinery. Project both ends of
   // the light in metres so the edge stays on the glass during the dolly.
   const barn=(x,y,z)=>project([-5.3+.996917*x+.078459*y,19.9-.078459*x+.996917*y,.185+z]);
   const loft=Array.from({length:6},(_,i)=>{
     const x=(i-2.5)*.456;
     return {a:barn(x,-.49,7.53),b:barn(4.28+x*1.79,-9.91,3.63)};
   });
   const apron=[-1,1].map(s=>({a:barn(1.94*s,-.83,.708),b:barn(2.19*s,-.64,4.6)}));
   // The glazing and ridges receive the same afternoon light. A handful of
   // golden dust motes, luminous insects and swallows follow separate clocks.
   const wing=steelwork();
   const vane=[.074,.068,.073,.062];
   wing.quad([0,0,0],[.188,-.068,.046],[.326,.064,.077],[.109,.026,.005],vane);
   wing.quad([0,0,0],[.077,-.011,.003],[.051,.101,-.008],[.018,.16,.014],vane);
   const birds=Array.from({length:4},(_,i)=>[
     machine('Swallow · near '+i,wing.model),machine('Swallow · far '+i,wing.model)]);
   return (q,crowd)=>{
     turn(q,crowd);
     const light=rgb([1,.69,.31],[1,.57,.144],q.cool);
     const cream=rgb([1,.88,.66],[1,.748,.37],q.cool);
     const t=q.t;
     const voice=.07+.38*q.mid+.47*q.accent+.58*q.peak;
     const music=q.intensity;
     const sun=[d.sun[0],d.sun[1],32.5];
     point(sun,.105,light,.15*(1-q.cool)+.15*q.rise);
     point(sun,.0051,cream,.26*(1-q.cool),0,18);
     if(crowd?.prism>.003){
       const power=crowd.prism;
       // Drift through the six window bays, then catch the front posts
       // and the floating grain at three depths down the cart track.
       for(let j=0;j<loft.length;j++){
         const {a,b}=loft[j],colour=prism[2+j*3];
         const shaft=power*(.32+.33*front(.14+j*.077,crowd.phase,.35));
         beam(a,b,.009,.092,colour,shaft,1,j*.43);
         beam(a,b,.004,.022,cream,.44*shaft,1,j*.41);
         point(a,.065,colour,.53*shaft);
       }
       for(let j=0;j<apron.length;j++){
         const {a,b}=apron[j],colour=prism[j?13:4];
         wash(a,b,.119,colour,.84*power,.16+j,.007);
         dotLight(a[0],a[1],.126,.047,colour,.35*power,4,a[2]-.21,j*.59);
       }
       const count=compact()?22:49;
       for(let i=0;i<count;i++){
         const [u,v,r,b]=motes[i],bay=loft[i%6],s=.1+.7*u;
         const p=line(bay.a,bay.b,s);
         p[0]+=.052*(v-.5);p[1]+=.033*(r-.5);
         const glint=power*front(s,crowd.phase,.37)*(.38+.52*b);
         point(p,.0012+.0012*v,cream,glint,5);
         if(i%3===0)point(p,.018,prism[6+i%14],.57*glint);
       }
     }
     // The fixture origins are taken directly from the rigged festoon rows.
     for(let i=0;i<bulbs.length;i++){
       const l=bulbs[i],p=l.a;
       if(p[0]<-.045||p[0]>1.05)continue;
       const low=l.row==='eaves'||l.row==='porch',near=!low;
       const w=clamp(l.w/(p[2]*1.34),.0011,.011);
       const cyc=fract(.118*q.swing+(l.row==='stage left'?-.043:.053)*l.n+(low ? .321 : 0));
       const head=pow(.5+.5*cos(TAU*cyc),6.);
       const track=lerp(q.fft[(i*3+q.from)%32],q.fft[(i*3+q.scene)%32],q.cut);
       const glow=lightAt(crowd,p[0],low ? .17+.39*clamp(p[0]) : .1);
       const gain=.093+.18*q.cool+(low ? .38 : .25)*voice+.61*track+.73*music*head+.16*q.gift;
       const pos=pt(p,p[2]*.96);
       const glass=dye(crowd,p[0],l.n%3?light:cream);
       point(pos,w*(6.6+1.5*music+4.2*glow),glass,gain*.63+.74*glow);
       if(near||head>.81)point(pos,w*1.52,ivory,gain*.54+.26*glow,5);
       else if(glow>.01)point(pos,w*1.52,glass,.38*glow,5);
       if(head>.17&&music>.1)point(pos,w*.69,cream,head*music*.73,0,5.8);
       if(l.row==='stage'&&p[0]<.34){
         const drift=.063*sin(t*.69+l.n*2.08);
         wash(pos,[.162+drift,.706,6.62],.09,dye(crowd,p[0],light),.11+track*.23+music*.08+.25*glow,l.n,.0025);
       }
     }
     // Chaff with a shallow-focus foreground layer; avoid filling the host.
     for(let i=0;i<(compact()?36:69);i++){
       const [a,b,c,r,v]=motes[i],sgn=i%2?1:-1;
       let f=fract(r+.043*t*(.5+c));
       const x=.5+sgn*(.279+.264*a)+.079*sin(1.1*t+b*29)*sin(pi*f);
       const y=1.04-f*(.35+.39*v);
       let bright=(.045+music*.27+q.peak*.32)*sin(pi*f)*(.37+.63*v);
       const size=.0012+.0016*c;
       beam([x,y,1.24],[x+.005*sin(t*.86+i),y-.0029,1.24],size*.61,size,cream,bright,3);
       if(i%5===0)point([x,y,1.24],size*4,light,bright*.58,4,1,r);
     }
     for(const [i,l] of flies.entries()){
       const f=l.phase*TAU,a=l.a;
       const p=[a[0]+.023*sin(f+t*.78)+.017*cos(t*.42+f*1.5),a[1]+.025*cos(f+t*.61)-.072*q.rise,
           max(.6,a[2]-.46)];
       const pulse=pow(.5+.5*sin(f+t*1.87+i*.68),2.);
       const gain=(.26+.62*q.cool+.42*music)*pulse+.49*lightAt(crowd,a[0],.38);
       point(p,.012+.004*q.fft[i%17],dye(crowd,a[0],[1,.825,.27]),gain);
       point(p,.0017,ivory,gain,5);
     }
     const flight=crowd?.rank>=3&&!crowd.still ? crowd.rise : 0;
     const spin=clamp(q.rise*.87+q.release*.57+q.peak*.42+.55*q.hero+.26*q.gift+.36*q.light+flight*.25);
     // On the chorus the individual lights join in two rising currents
     // that curl into a double turn above the host's shoulders.
     if(spin>.014)for(let i=0;i<(compact()?74:167);i++){
       const [r,v,h,j,k]=motes[i],s=i%2?1:-1;
       const f=fract(q.rolling*.16+r+.025*sin(t*.69+i));
       const angle=2.6*f+1.91*f*f;
       const x=.5+s*(.329+.139*sin(angle*2.16+j*.615+q.rolling*.17)-pow(f,4)*.39)+.086*(v-.5)*f;
       const y=.82-.77*f+.048*(h-.5)+.053*sin(i*.92+q.rolling);
       const lift=flight>0?flight*front(f,crowd.phase,.32):0;
       const level=min(1.23,spin+.92*lift)*(.48+.62*k)*sin(f*pi);
       const p=[x,y,3.4+f*3.6];
       point(p,.009+.011*h+.008*lift,dye(crowd,x,gold),level*.63);
       point(p,.0011+.0015*v,ivory,level,5);
       if(v>.81)beam(p,[x-.015*cos(angle),y+.02,p[2]],.0011,.0003,dye(crowd,x,light),.51*level,3);
     }
     // A flock advances only in sections that earned a crossing.
     const across=fract(q.rolling/28+.51);
     for(let i=0;i<4;i++){
       const f=across-.022*i;
       const pos=[(f-.5)*43,33+1.43*i,10.62+1.93*sin(4.5*f+i*.71)+.631*i];
       const beat=.24+.485*cos(t*9.6+i)*(.3+.7*pow(.5+.5*sin(t*2.14+i),2));
       const width=.001+.99*at(f,0,.08)*(1-at(f,.89,.99))*(1-at(q.cool,.71,.85));
       for(let s=0;s<2;s++){
         const U=mul(rot(Y,Z,beat*(s===1?1:-1)),(s===1?1:-1)*width);
         birds[i][s].put(pos,U,[-width,0,0],mul(Z,width),q);
       }
     }
     if(q.cool>.38)for(let i=0;i<56;i++){
       const [r,v,h,j,s]=lantern[i];
       const power=at(q.cool,.38,.87)*(.19+.23*sin(.58*t+v*TAU)+.24*s);
       point([.12+.76*r,.023+.31*v,80],.0022+.0016*s,ivory,power);
     }
     for(const side of [-1,1]){
       dotLight(.5+side*.43,.701,.211,.14,light,.049+.13*q.bass+.042*q.release,4,1.4,side*7);
     }
   };
 }
 function amphitheatre(){
   const seats=d.seats, lamps=d.lamps, sparks=d.sparks.map(e=>({p:project(e.p),q:project(e.q)}));
   // The light writer copies components into the batch immediately. Even
   // the 1,375-seat Mythic gradient needs just one scratch colour and point.
   const wrist=[0,0,2.4],colour=[0,0,0];
   // Each physical wrist stays in front of its spectator, distributed
   // across the real rows, with a different time and trajectory per seat.
   const audience=seats.map((u,i)=>{
     const dx=u[0]-.5,dy=u[1]-.36;
     // The Blender survey supplies a radius in widths, plus the wrist
     // and elbow. Project the forearm into square pixels just once.
     const angle=Math.atan2(u[3]-u[1],(u[2]-u[0])*aspect);
     const cuff=max(.00113,1.48*aspect*u[6]);
     const route=.13+.42*clamp((.62-u[1])/.343)+.13*u[5]+.31*dx*dx;
     return {u,v:hash(i*2+2),k:hash(i*2+19),age:hash(i*13+4),tint:prism[Math.round(clamp(u[0])*32)],
       angle,cuff,route,
       waves:[u[4],dx*.83+dy*.91,sqrt(dx*dx*.44+dy*dy)*2.71]};
   });
   return (q,crowd)=>{
     const t=q.t;
     const lit=rgb([1,.324,.058],[.173,.669,1],q.cool);
     const fill=rgb([1,.621,.213],[.288,.958,1],q.cool);
     const pale=rgb([.641,.767,1],[1,.511,.203],q.cool);
     const warm=rgb(ivory,[.811,.93,1],q.cool);
     const show=q.intensity;
     const rising=crowd?.rise||0,burst=crowd?.wave||0;
     const detail=clamp(1.4*rising+.94*burst+.21*(crowd?.power||0));
     // Actual wristband positions, electrical rows chasing clockwise,
     // then a cascade through the audience from the top to the front.
     for(let i=0;i<audience.length;i+=compact()?2:1) {
       const {u,v,k,age,waves,tint,angle,cuff,route}=audience[i];
       const x=u[0],y=u[1],depth=u[5];
       const swish=TAU*(q.swing*.101+v*.095);
       const row=u[4];
       const off=-.066*q.swing+age*.034;
       const target=cos(TAU*(waves[q.scene%3]+off));
       const phase=q.cut<1?lerp(cos(TAU*(waves[q.from%3]+off)),target,q.cut):target;
       const wave=pow(.51+.49*phase,6);
       const group=pow(.5+.5*cos(2.62*swish+row*24+v*.628),5);
       const sway=(.002+.014*(1-depth))*(show+q.release*.22);
       const bend=cos(swish+age*1.6+row*13.)*sway;
       const motion=q.accent*.31+group*.64;
       const h=y-sway*(.16+motion+q.peak*.31);
       const ambient=pow(.5+.5*sin(.64*t+age*21.03),4)*.14;
       // First the closest listeners, then the back of the bowl. Boost
       // existing wristbands without adding an extra quad per spectator.
       const crest=rising>0?(crowd.still ? .18 : front(route,crowd.phase,.103)):0;
       const lift=burst>0?burst*front(x,crowd.wavePhase,.148):0;
       const cheer=.026*(crowd?.power||0)+.55*lift+rising*(.042+.98*crest);
       const music=(.097+.82*wave+.17*group+.20*q.accent*k+.245*q.release+.19*q.light*wave)*show;
       const value=ambient+music*(1-.39*rising)+cheer*(.52+.39*k);
       if(value<.049)continue;
       const w=u[6]*(1.31+.66*k+.29*q.release);
       wrist[0]=x+bend*(1-.93*detail);wrist[1]=lerp(h,y,.93*detail);
       const paleBand=u[7]%4===0,key=paleBand?pale:row<.46?fill:lit;
       const blend=paleBand?0:at(wave,.53,.97);
       const hue=(crowd?.prism||0)*(.15+.79*crest);
       for(let j=0;j<3;j++)colour[j]=lerp(lerp(key[j],warm[j],blend),lerp(tint[j],warm[j],.17*k),hue);
       point(wrist,lerp(w*1.65,cuff,detail),colour,value*(.45+.53*v),detail>0?9+detail:5,1,angle);
       if(v>.76&&value>.18)point(wrist,lerp(w*5.75,cuff*3.4,detail),colour,(.43-.22*detail)*value*at(value,.18,.37));
     }
     for(const [idx,l] of lamps.entries()){
       const p=[...l.u,max(.36,project(l.p)[2]-.51)];
       const side=p[0]>.5?1:-1;
       const col=dye(crowd,p[0],l.color==='platinum'?pale:l.color==='ember'?lit:fill);
       const cheer=lightAt(crowd,p[0],l.kind==='deck' ? .08 : l.kind==='bowl' ? .56 : l.kind==='hang' ? .81 : .68);
       const phase=q.swing*.171+l.phase;const listen=q.fft[(idx*5)%32];
       if(l.kind==='bowl') {
         const pulse=pow(.5+.5*cos(TAU*(p[0]-.073*q.swing)+p[1]*8),4);
         const power=(show*(.17+.55*pulse+.22*listen)+q.peak*.43)+.78*cheer;
         emitter(pt(p,3.07),.0025,col,power*.78,false);
         if((idx%5)===0){
           const h=.51+.19*Math.cos(t*.68+idx*.57);
           dotLight(p[0],p[1],.126,.069,col,power*.14,4,3.1,l.phase*56);
           if(power>.01)beam(pt(p,3.17),[h,.008,6.7],.0017,.041,col,power*.14,1,idx);
         }
         continue;
       }
       const delta=moving(q,side,idx%4,l.phase);
       const deck=l.kind==='deck',top=l.kind==='hang';
       const bright=(.11+.22*listen+.32*q.accent+.45*pow(.5+.5*sin(phase*2.23),2)+q.peak*.35)*show;
       const gain=(deck ? .08+bright : bright)+.75*cheer;
       const p0=pt(p,deck?3.2:p[2]*.89);
       if(deck) {
         const a=[.5+delta*1.14+side*.225,.067+.058*sin(phase),17.3];
         wash(p0,a,.081+.047*q.peak,col,.32+gain*.65,idx,.0063);
         if(q.release>.015)wash(p0,[.5-side*.414,.08,9.68],.17,warm,q.release*.42,idx+1,.0063);
         point(p0,.067,col,.33+gain*.38);
       } else if(top){
         const a=[.5+delta*.89,.521+.157*cos(phase),9.12];
         wash(p0,a,.156,dye(crowd,p[0],pale),gain*.74,idx,.0047);
         dotLight(a[0],a[1],.14,.064,col,gain*.229,4,a[2],l.phase);
       }else{
         const a=[.5+side*.2+delta*1.17,-.23,20.3];
         wash(p0,a,.089,dye(crowd,p[0],warm),.24+.77*gain,idx,.0032);
       }
       emitter(p0,deck ? .0092 : .0051,col,.28+gain*.9);
     }
     // Stage fountains: accelerating gravity, drag and cooling. An event
     // produces one overlapping sequence, never a per-beat white screen.
     if(q.age<4.88&&q.live>.09)for(let f=0;f<sparks.length;f++){
       const {p,q:apex}=sparks[f],mirror=p[0]<.5?-1:1;
       const start=q.age-(f%2)*.134-(q.special===1 ? .082*f : 0);
       // Allow the first sparks to complete their arcs after the second
       // volley begins. Their age must never jump back to zero mid-air.
       for(let volley=0;volley<=(q.special===2?1:0);volley++){
         const time=start-volley*1.18;
         if(time<=0||time>2.28)continue;
         const span=q.special ? .87 : .49;
         const plume=at(time,0,.09)*(1-at(time,span,span+.4))*q.live;
         const origin=pt(p,p[2]-.32);
         if(plume>0){
           point(origin,.126,amber,plume*.65);point(origin,.042,ivory,plume*.76);
           const height=.32*(p[1]-apex[1]);
           dotLight(p[0],p[1]-.061,.119,.153,amber,.65*plume,4,2.84,2+f);
           const flare=pt(p,2.81);
           for(let streak=-1;streak<=1;streak++){
             const offset=streak*.033+.009*sin(5*q.t+.83*f+streak);
             const aim=[p[0]+offset-.027*mirror,p[1]-height*(1.14+.17*cos(6*q.t+f+streak*1.5)),2.81];
             const main=streak===0;
             beam(flare,aim,.0028,main?.051:.029,main?amber:gold,plume*(main?1.32:.64),7,f*13+streak);
           }
         }
         for(let j=0;j<(compact()?101:181);j++){
           const [a,b,c,k,v]=motes[(j+f*19+volley*67)%motes.length];
           const age=time-a*span;
           const end=.59+.71*b;
           if(age<=0||age>end)continue;
           const r=age/end;
           const lift=(p[1]-apex[1])*(.51+.68*b)*(1+.14*q.special);
           const speed=(.41+.55*c);
           const height=t=>4.*lift*t*(1.-t)*speed;
           const drift=(apex[0]-p[0])*.64+.28*(k-.5)-mirror*.072+.043*sin(5*c+a*3);
           const x=p[0]+r*drift,y=p[1]-height(r);
           const tail=min(r,.016+.013*v);
           const y2=p[1]-height(r-tail);
           const tint=rgb(whiteSpark,gold,at(r,.05,.61));
           const gain=q.live*(1-at(r,.44,.958))*(1.05+.58*b);
           beam([x-tail*drift,y2,2.91],[x,y,2.92],.00128+.00103*v,.0024+.0013*v,tint,gain,8);
           if(j%3===0)point([x,y,2.91],.0079,tint,.73*gain);
         }
       }
       if(start>0)dotLight(p[0]+.02*mirror*start,p[1]-.066-.068*start,
          .082+.025*start,.085+.037*start,fill,.18*q.live*exp(-.68*start),4,2.92,f);
     }
     // The finale is a fine shower of reflective foil, above the crowd.
     const encore=crowd?.rank>=5&&!crowd.still ? crowd.rise*at(crowd.phase,.27,.67) : 0;
     if(q.hero>.004||q.gift>.006||encore>.006){
       const layer=max(q.hero,.57*q.gift,.87*encore);
       for(let j=0;j<(compact()?65:144);j++){
         const [a,b,c,h,k]=motes[j];
         const f=fract(q.rolling*.086+h);
         const x=a+.061*sin(f*4.61+k*8.3),y=.012+f*.763;
         const roll=3.*t+c*9.;
         const s=abs(cos(roll));
         beam([x,y,4],[x+.007*sin(roll),y-.005*c,4],.0012,.0011,
           dye(crowd,x,k>.5?fill:warm),s*layer*(.38+.49*b),6);
       }
     }
   };
 }
 const whiteSpark=[1,.954,.812];
 return {draw:id==='foundry3d'?foundry():id==='willow3d'?countryside():amphitheatre()};
}
root.RVVenueDesign={create};
})(window);
