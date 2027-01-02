// CAMERA FRAME: any camera shape becomes one well framed 9:16 shot. Sums only: no camera, canvas, clock or storage here.
// Hosts bring wide webcams, 4:3 and square cameras, tall phones, cameras on their side, capture cards and virtual cameras.
// One small map is worked out per drawn picture:
//     page x = view.x + u * view.sx      page y = view.y + v * view.sy      (u, v: 0..1 of the upright camera picture)
// The painter draws the camera with it and mask-cam.js places face pieces, hands, spells and Mochis with the same numbers,
// so a crop, turn or mirror can never pull them apart. u and v always count the WHOLE camera picture; black bars inside it
// are only kept off the page (createBars finds them).
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVCameraFrame=api;
})(typeof self!=='undefined'?self:globalThis,function(){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),num=(v,d,a,b)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,a,b):d;
  const TURNS=[0,90,180,270],BOOK=24;
  const HOME=Object.freeze({follow:true,room:false,mirror:false,turn:'auto',zoom:1,x:0,y:0}),ALL=Object.freeze({x:0,y:0,w:1,h:1});
  // x: + = the host moves right on the screen. y: + = the host moves up. up: the turn this camera was found at, once it is known.
  function clean(o){
    const a=o&&typeof o==='object'&&!Array.isArray(o)?o:{};
    return {follow:a.follow!==false,room:a.room===true,mirror:a.mirror===true,turn:TURNS.includes(a.turn)?a.turn:'auto',
      zoom:num(a.zoom,1,.5,2),x:num(a.x,0,-1,1),y:num(a.y,0,-1,1),...(TURNS.includes(a.up)?{up:a.up}:null)};
  }
  const label=s=>typeof s==='string'?s.replace(/[\u0000-\u001f]/g,'').trim().slice(0,120):'';
  // One saved framing per camera, by the name the computer gives it. The oldest leaves when the book is full.
  function keep(book,name,frame){
    const key=label(name),rows=Object.entries(book&&typeof book==='object'?book:{}).filter(([k])=>k&&k!==key&&k!=='__proto__');
    if(key&&key!=='__proto__')rows.push([key,clean(frame)]);
    return Object.fromEntries(rows.slice(-BOOK));
  }
  function pick(book,name){
    // The phone already sends a tall picture: it stays exactly as it is until he asks for something else.
    const key=label(name);
    return clean(book&&typeof book==='object'&&Object.prototype.hasOwnProperty.call(book,key)?book[key]:
      /^Group: /.test(key)?{follow:false,room:true}:/^Phone: /.test(key)?{follow:false}:null);      // (Group camera starts with everybody in the picture)
  }

  /** the host's head in one picture, from the face points: parts of the picture, hair included */
  function headOf(lm,w,h){
    if(!lm||lm.length<468*3||!(w>0&&h>0))return null;
    const p=i=>[lm[i*3]*w,lm[i*3+1]*h],a=p(10),b=p(152),l=p(234),r=p(454);
    const e=[33,133,362,263].map(p),eye=[(e[0][0]+e[1][0]+e[2][0]+e[3][0])/4,(e[0][1]+e[1][1]+e[2][1]+e[3][1])/4];
    const up=[a[0]-b[0],a[1]-b[1]],size=Math.hypot(...up),wide=Math.hypot(r[0]-l[0],r[1]-l[1]);
    if(!Number.isFinite(size+wide+eye[0]+eye[1])||size<4)return null;
    const pts=[[a[0]+up[0]*.3,a[1]+up[1]*.3],[b[0]-up[0]*.05,b[1]-up[1]*.05],
      [l[0]+(l[0]-r[0])*.12,l[1]+(l[1]-r[1])*.12],[r[0]+(r[0]-l[0])*.12,r[1]+(r[1]-l[1])*.12]];
    const xs=pts.map(q=>q[0]/w),ys=pts.map(q=>q[1]/h);
    // How far the top of the head leans clockwise from straight up, in degrees.
    return {u:eye[0]/w,v:eye[1]/h,size:Math.max(size,wide*1.15)/h,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys),
      roll:Math.atan2(up[0],-up[1])*180/Math.PI};
  }

  /** where the picture sits: the whole page, or the framed panel of "Show more of the room".
      100% is the whole camera picture. More zoom makes the frame taller, up to a square, and then comes closer inside it. */
  const narrowed=src=>1+.5*clamp(Math.log(Math.max(src,1))/Math.log(16/9),0,1);
  function panel(w,h,W,H,zoom){
    const src=w/h;
    if(src<=.62)return null;                              // already as tall as the screen: there is no more room to show
    const wide=src<=1?src:Math.pow(src,1-clamp((zoom-1)/(narrowed(src)-1),0,1));
    let pw=W*(1-100/720),ph=pw/wide;                      // 50 of 720 on each side: the gold rail, and air beside it
    if(ph>H*.74){ph=H*.74;pw=ph*wide;}
    const y=Math.max(H*.07,H*.44-ph/2);
    return {x:(W-pw)/2,y,w:pw,h:ph};
  }

  function create(){
    let set=clean(),pw=0,ph=0,w=0,h=0,cut=ALL,W=0,H=0,head=null,headAt=-1e9,born=0,last=-1,lost=0,seen=false,gone=false,blind=0,pace=0;     // pace: how fast he walks, in picture widths a second
    let ax=.5,ay=.5,az=0;                                 // the calm point the shot follows: it moves only when he really does
    let c=null,vx=0,vy=0,vz=0,lead=0,room=0,view=null,tiltFor=0,tilt=0,tiltAt=-1e9,guess=null;
    let path=[],flips=[],swing=null,restAt=-1e9,rest=0,walk=false,going=false,edge=9,leftAt=0,top=0,topAt=0,reach=0,reachAt=-1e9,readAt=-1e9,near1=0,low=0,high=0;
    const hold={x:[0,-1e9],up:[0,-1e9],down:[0,-1e9]};    // how far his tracked hands reached lately, from the point the shot follows
    const near=(a,b)=>Math.abs(a/b-1)<=.05;
    const inside=z=>w/h<=1?Math.max(1,z):Math.max(1,z/narrowed(w/h));
    function goal(box){
      const cover=Math.max(box.w/w,box.h/h),big=room>=.5,z=big?inside(set.zoom):Math.max(1,set.zoom),face=set.follow&&seen&&head,unit=face?head.size*h/w:0;
      let auto=1;
      if(face&&!big){
        const all=Math.max(reach,.42*unit),hands=Math.min(hold.x[0],box.w/(2*cover*w)),tall=Math.min(Math.max(hold.up[0]/.8,hold.down[0]/1.2),box.h/(2*cover*h));
        // Never so close that a sway or a tracked hand leaves the page.
        const most=Math.min(box.w/(2*w*Math.max(all,hands,.01)),box.h/(2*h*Math.max(tall,.01)))/cover;
        // Far from the lens: come a little closer, never into mush, and leave room for both arms beside him.
        const far=Math.min(.165/Math.max(az*h*cover/box.h,.02),Math.max(cover,2)/cover,box.w/(2*w*(all+1.28*unit))/cover);
        // The camera is aimed too high, so his face is low, behind the chat: a small zoom lifts it.
        const lift=Math.min(1.36,box.h*.44/(h*Math.max(.05,1-ay)*cover));
        auto=clamp(Math.max(clamp(far,1,1.7),lift),1,Math.max(1,most));
      }
      let s=cover*auto*z;
      const flip=set.mirror?-1:1,px=flip*set.x,mine=(k,dim)=>k/(2*s*dim);
      // Left, right, up and down ask for just enough zoom to have somewhere to go.
      if(px||set.y){
        let hw=mine(box.w,w),hh=mine(box.h,h);
        const u0=face?ax:.5,v0=face?ay:.5;
        // As far as his whole head still fits beside the edge, at the zoom that this place asks for.
        const free=(part,left,min,air)=>face?Math.max(min,(part/left+air)/(1+part/left)):min,m=face?head:{u:0,l:0,r:0,v:0,t:0,b:0};
        const p=clamp((u0-clamp(u0,hw,1-hw))/(2*hw)+.5+.3*px,free(m.u-m.l,1-u0,.12,.03),1-free(m.r-m.u,u0,.12,.03));
        const q=clamp((v0-clamp(v0+(face?.2*hh:0),hh,1-hh))/(2*hh)+.5-.22*set.y,free(m.v-m.t,1-v0,.1,.04),1-free(m.b-m.v,v0,.1,.04));
        if(px)hw=Math.min(hw,u0/(2*p),(1-u0)/(2*(1-p)));if(set.y)hh=Math.min(hh,v0/(2*q),(1-v0)/(2*(1-q)));
        s=Math.max(s,Math.min(cover*2.2,Math.max(box.w/(2*hw*w),box.h/(2*hh*h))));
      }
      if(face){                                           // the whole head has to fit
        const fit=Math.min(box.w*.94/Math.max(1,(head.r-head.l)*w),box.h*.86/Math.max(1,(head.b-head.t)*h));
        s=Math.max(cover,Math.min(s,fit));
      }
      const hw=mine(box.w,w),hh=mine(box.h,h);
      let u=.5,v=.5;
      if(face){u=ax;v=ay+(.5-.4)*2*hh;}
      u=clamp(u,hw,1-hw)-px*.3*2*hw;v=clamp(v,hh,1-hh)+set.y*.22*2*hh;
      if(face){
        const mx=.03*2*hw,my=.04*2*hh,dx=ax-head.u,dy=ay-head.v;
        const l=head.l+dx,r=head.r+dx,t=head.t+dy,b=head.b+dy;
        v=Math.max(v,b+my-hh);v=Math.min(v,t-my+hh);      // the chin first, then the top of the head wins
        if(r-l+2*mx<=2*hw)u=clamp(u,r+mx-hw,l-mx+hw);else u=(l+r)/2;
      }
      return {u:clamp(u,hw,1-hw),v:clamp(v,hh,1-hh),z:Math.log(s/cover)};
    }
    // Critically damped: no overshoot, the same at any frame rate.
    function ease(x,to,vel,rate,dt){
      const d=x-to,e=Math.exp(-rate*dt),k=(vel+rate*d)*dt;
      return [to+(d+k)*e,(vel-rate*k)*e];
    }
    // Where he has been. A swing ends when he comes back by an eighth of a face; standing still ends every swing.
    function been(q,t){
      const unit=q.size*h/w,far=swing?q.u-swing.u:0;path.push([t,q.u,q.v]);while(t-path[0][0]>2.4)path.shift();
      if(!swing)swing={u:q.u,t,dir:0};
      else if(swing.dir?far*swing.dir>0:Math.abs(far)>.12*unit)swing={u:q.u,t,dir:Math.sign(far)};
      else if(swing.dir&&Math.abs(far)>.12*unit){flips.push([swing.t,swing.u]);if(flips.length>2)flips.shift();swing={u:q.u,t,dir:-swing.dir};}
      let lo=1e9,hi=-1e9,from=t;for(let i=path.length-1;i>=0&&t-path[i][0]<=.8;i--){lo=Math.min(lo,path[i][1]);hi=Math.max(hi,path[i][1]);from=path[i][0];}
      if(t-from>.6&&hi-lo<.13*unit){restAt=t;rest=(lo+hi)/2;if(going||swing.dir){path=path.filter(p=>p[0]>=from);flips=[];swing.dir=0;swing.u=q.u;swing.t=t;}}      // he has arrived: what lies behind him no longer counts
    }
    /** A dancer sways around one spot: aim at the middle of it and stand still. If a sway is bigger than the page, move only
        as far as keeps his face in. Follow only a host who really leaves. */
    function aim(snap){
      if(!head||!path.length)return;
      if(restAt<-1e8){restAt=path[0][0];rest=path[0][1];}   // until he has stood still once: the place where he was first seen
      const box=view?.box||{w:W,h:H},s=view?Math.abs(view.sy)/ph:Math.max(W/w,H/h),t=headAt,u=path.at(-1)[1];
      const hw=Math.min(.5,box.w/(2*s*w)),dx=box.w*.07/(s*w),dy=box.h*.035/(s*h),unit=head.size*h/w,half=.4*unit;
      const [a,b]=flips,old=k=>k&&t-k[0]<4.5;
      let lo=u,hi=u,up=1e9,bot=-1e9;for(const [k,x,v] of path){lo=Math.min(lo,x);hi=Math.max(hi,x);if(t-k<=1.3){up=Math.min(up,v);bot=Math.max(bot,v);}}
      const beat=b?b[0]-a[0]:9,sways=beat<=1.7&&t-b[0]<=beat*1.4+.15;
      if(sways)for(const f of flips){lo=Math.min(lo,f[1]);hi=Math.max(hi,f[1]);}
      // The first swing of a dance: he will come back, so the place where he stood is still the middle.
      else if(!b&&t-restAt<3){const m=Math.max(hi-rest,rest-lo);if(m+half<=hw){lo=rest-m;hi=rest+m;}}
      az=snap?head.size:clamp(az,head.size*.88,head.size*1.12);
      const need=(hi-lo)/2+half;
      if(need>=reach*.98||t-reachAt>6){reach=need;reachAt=t;}
      if(snap){ax=head.u;ay=head.v;walk=going=false;return;}
      const mv=(up+bot)/2;ay=clamp(ay,mv-dy,mv+dy);
      const slack=hw-need,began=Math.max(restAt,path[0][0],old(b)?b[0]:-1e9,!b&&old(a)?a[0]:-1e9);let l=1e9,r=-1e9;
      for(const [k,x] of path)if(k<=began){l=Math.min(l,x);r=Math.max(r,x);}for(const f of flips)if(old(f)){l=Math.min(l,f[1]);r=Math.max(r,f[1]);}
      if(r<l)l=r=u;
      // One swing out and back is the start of a dance: expect as much to the other side.
      if(old(b||a)&&t-(b||a)[0]<1.6&&(b||a)[0]-restAt<1.8){const m=2*rest-(b||a)[1];l=Math.min(l,m);r=Math.max(r,m);}
      // Past the places where he has been: the longer that lasts, the more it counts as leaving.
      // A dancer slows down before he turns back, a host who walks away does not.
      const past=u>r+dx*.6||u<l-dx*.6,n=path.length,back=path[Math.max(0,n-3)],now=n>1?Math.abs(u-back[1])/Math.max(.02,t-back[0]):0;
      if(!past){leftAt=t;top=0;}top=Math.max(top*Math.exp(-.8*(t-topAt)),now);topAt=t;
      const turns=now<(going?.6:.9)*top;
      // More way than one page is a walk. It stays one until he stands still or starts to sway.
      walk=!sways&&(slack<(past?0:-.03*2*hw)||walk&&restAt<t);
      going=walk||past&&!turns&&t-leftAt>.26&&Math.abs(pace)>.2*hw;
      if(going){ax=clamp(ax,head.u-dx,head.u+dx);edge=9;return;}
      const fits=slack>=-.02*2*hw;let mid=(lo+hi)/2;if(!fits&&b)mid=(Math.min(a[1],b[1],u)+Math.max(a[1],b[1],u))/2;
      const free=Math.min(dx,Math.max(0,slack)*.5);ax=clamp(ax,mid-free,mid+free);
      const on=u+(past?turns?0:pace*clamp(t-leftAt-.14,0,.42):pace*.4),next=past?(u>r?Math.max(u,on):Math.min(u,on)):clamp(on,Math.min(l,u),Math.max(r,u));
      const keep=Math.max(hw-half-(past&&turns?0:.025)*2*hw,past?0:Math.min(hw-half,(hi-lo)/2));
      if(keep>0&&!(sways&&(beat<.65||fits&&!past)))ax=clamp(ax,next-keep,next+keep);   // a sway that fits, or one too quick for late numbers: stand still
      edge=c?(hw-Math.max(Math.abs(next-c.u),past||slack<0?0:Math.max(hi-c.u,c.u-lo))-half)/(2*hw):9;         // how much page is left beside his face, in page widths
    }
    function build(box){
      const cover=Math.max(box.w/w,box.h/h),s=cover*Math.exp(Math.max(0,c.z)),flip=set.mirror?-1:1;
      const hw=box.w/(2*s*w),hh=box.h/(2*s*h),u=clamp(c.u,hw,1-hw),v=clamp(c.v,hh,1-hh);
      return {x:box.x+box.w/2-flip*(u*w+cut.x*pw)*s,y:box.y+box.h/2-(v*h+cut.y*ph)*s,sx:flip*s*pw,sy:s*ph,box,w:pw,h:ph,W,H,mirror:set.mirror};
    }
    const forget=()=>{path=[];flips=[];swing=null;restAt=-1e9;walk=going=false;reach=0;reachAt=-1e9;guess=null;pace=0;for(const k in hold)hold[k]=[0,-1e9];};
    const within=(q,a)=>Object.assign(q,{u:(q.u-a.x)/a.w,l:(q.l-a.x)/a.w,r:(q.r-a.x)/a.w,v:(q.v-a.y)/a.h,t:(q.t-a.y)/a.h,b:(q.b-a.y)/a.h,size:q.size/a.h});
    return {
      /** one tracked face (478 points of the upright picture, w x h). A face from another picture shape is refused. */
      face(lm,fw,fh,t){
        if(!(fw>0&&fh>0)||pw&&!near(fw/fh,pw/ph)&&!(fw/fh>0&&t-last>.5))return false;
        const q=headOf(lm,fw,fh);if(!q)return false;
        q.shape=fw/fh;within(q,cut);
        const known=head&&near(head.shape,q.shape),old=t-headAt;if(!known||!w||!view)readAt=t;
        // One wrong reading can sit at the other side of the room. A jump has to repeat for half a second before it counts.
        if(known&&w&&view){
          const size=Math.max(head.size,q.size)*h,d=p=>Math.hypot((q.u-p.u)*w,(q.v-p.v)*h)/size,was=path.length?{u:path.at(-1)[1],v:path.at(-1)[2]}:head;
          const far=.55+5*clamp(t-readAt,0,.19),grown=q.size/head.size;readAt=t;
          if(d(was)>far||grown>1.75||grown<.57){
            if(!guess||t-guess.at>.4||d(guess)>far)guess={from:t};
            Object.assign(guess,{u:q.u,v:q.v,at:t});if(t-guess.from<.45)return false;
            forget();head=null;
          }else guess=null;
        }
        // A tilt of the head is not a camera on its side: it has to be far over and stay there.
        const side=Math.abs(q.roll)>=135?180:q.roll>=58?270:q.roll<=-58?90:0,gap=clamp(t-tiltAt,0,.25);tiltAt=t;
        tiltFor=side&&side===tilt?tiltFor+gap:0;tilt=side;
        const flow=head&&known&&old<.6;
        if(flow&&old>0)pace+=((q.u-head.u)/(old+.09)-pace)*(1-Math.exp(-old/.13));else pace=0;
        if(!known||old>1.5)forget();
        if(w)been(q,t);
        const k=flow?1-Math.exp(-Math.max(.001,old)/.09):1;
        head=k>=1?q:Object.assign(q,Object.fromEntries(['u','v','size','l','r','t','b'].map(n=>[n,head[n]+(q[n]-head[n])*k])));
        headAt=t;return true;
      },
      /** his tracked hands (21 points each of the same picture). Only the automatic zoom listens: it never cuts one. */
      hands(list,fw,fh,t){
        if(!head||!w||!(fw>0&&fh>0)||!near(fw/fh,pw/ph)||t-headAt>1)return;
        for(const q of Array.isArray(list)?list.slice(0,2):[]){
          const lm=q?.lm;if(!lm||lm.length<63||q.score<.5)continue;
          let l=9,r=-9,a=9,b=-9;for(let i=0;i<63;i+=3){l=Math.min(l,lm[i]);r=Math.max(r,lm[i]);a=Math.min(a,lm[i+1]);b=Math.max(b,lm[i+1]);}
          if(!Number.isFinite(l+r+a+b))continue;
          l=(l-cut.x)/cut.w;r=(r-cut.x)/cut.w;a=(a-cut.y)/cut.h;b=(b-cut.y)/cut.h;
          for(const [k,v] of [['x',Math.max(ax-l,r-ax)+.012],['up',ay-a+.012],['down',b-ay+.012]])if(v>=hold[k][0]*.97||t-hold[k][1]>20)hold[k]=[Math.max(0,v),t];
        }
      },
      set(o){set=clean(o);return {...set};},
      settings:()=>({...set}),
      /** once per drawn picture. sw x sh: the upright camera picture. PW x PH: the page. part: what is left without black bars. */
      step(sw,sh,PW,PH,t,part=ALL){
        const cutNew=part.x!==cut.x||part.y!==cut.y||part.w!==cut.w||part.h!==cut.h;
        const fresh=!(sw===pw&&sh===ph)||cutNew||!c||t-last>3||t<last,page=PW!==W||PH!==H;
        if(cutNew){if(head)within(head,{x:(part.x-cut.x)/cut.w,y:(part.y-cut.y)/cut.h,w:part.w/cut.w,h:part.h/cut.h});cut={...part};}
        pw=sw;ph=sh;w=pw*cut.w;h=ph*cut.h;W=PW;H=PH;
        const dt=clamp(t-last,0,.1);last=t;
        if(fresh){
          born=t;c=null;view=null;vx=vy=vz=lead=0;seen=false;gone=false;near1=low=high=0;forget();
          if(head&&(!near(head.shape,pw/ph)||t-headAt>.7))head=null;
          if(head)path=[[headAt,head.u,head.v]];
          room=set.room&&panel(w,h,W,H,set.zoom)?1:0;
        }
        const first=!!(head&&!seen&&t-headAt<.7),snap=fresh||first&&t-born<1.6;
        if(first)seen=true;
        blind=seen||!set.follow?0:fresh?0:blind+dt;
        if(head&&t-headAt<.7){lost=0;gone=false;aim(snap||first);}
        else if(head){
          lost+=dt;going=false;edge=9;
          // He has left. The shot stays where it was until the framed room is in; without one it eases back to the middle.
          if(lost>9)gone=true;
          if(gone&&(room>=1||lost>(panel(w,h,W,H,1)?20:12))){head=null;seen=false;blind=3;}
        }
        const p=panel(w,h,W,H,set.zoom),want=set.room&&p?1:0;
        room=snap?want:clamp(room+clamp(want-room,-dt/.55,dt/.55),0,1);
        const m=room*room*(3-2*room),q=p||{x:0,y:0,w:W,h:H};
        const to=view?.panel&&p&&!snap&&!page?Object.fromEntries(['x','y','w','h'].map(n=>[n,view.panel[n]+(p[n]-view.panel[n])*(1-Math.exp(-dt*7))])):q;
        const box={x:to.x*m,y:to.y*m,w:W+(to.w-W)*m,h:H+(to.h-H)*m,k:m};
        const g=goal(box);
        if(!c||snap){c=g;vx=vy=vz=0;}
        else{
          const shown=Math.exp(-c.z)*Math.min(1,(box.w/box.h)/(w/h)),far=Math.abs(g.u-c.u)/Math.max(.05,shown);
          // Walking: his face is already further on than the late numbers say, so the shot leads a little. Swaying or sitting: nothing.
          const quick=set.follow&&seen&&going&&t-headAt<.4?clamp((Math.abs(pace)/Math.max(.05,shown)-.12)/.3,0,1):0,hw=shown/2;
          const rate=2.6+Math.max(5.2*clamp((far-.03)/.2,0,1),7.4*quick,going?0:11*clamp((.04-edge)/.05,0,1));
          lead+=(pace*.44*quick-lead)*(1-Math.exp(-dt*10));
          [c.u,vx]=ease(c.u,clamp(g.u+lead,Math.min(hw,.5),Math.max(1-hw,.5)),vx,rate,dt);[c.v,vy]=ease(c.v,g.v,vy,2.6,dt);[c.z,vz]=ease(c.z,g.z,vz,g.z<c.z?4.5:2.4,dt);
        }
        view=build(box);view.panel=p?to:null;
        // What only the host can fix. Each has to last two seconds, so a lean toward the lens says nothing.
        const here=head&&t-headAt<.7&&m<.5,s=view.sy/ph,cover=Math.max(box.w/w,box.h/h),hh=box.h/(2*cover*h),tick=(x,on)=>clamp(x+(on?dt:-2*dt),0,2.5);
        const tight=here&&((head.r-head.l)*w*s>box.w*.95||(head.b-head.t)*h*s>box.h*.92);
        near1=tick(near1,tight);low=tick(low,here&&!tight&&(head.v-(1-2*hh))/(2*hh)>.6);high=tick(high,here&&!tight&&head.t<-.03);
        return view;
      },
      view:()=>view,
      reset(){pw=ph=w=h=0;cut=ALL;c=null;view=null;head=null;seen=false;gone=false;tiltFor=0;blind=0;near1=low=high=0;forget();},
      status:()=>({w:pw,h:ph,alone:blind>2.5||gone,face:!!head&&last-headAt<.7,turnBy:tiltFor>.8?tilt:0,room,roomy:!!(w&&panel(w,h,W||720,H||1280,1)),
        close:near1>=2,low:low>=2,high:high>=2,bars:cut.w<1||cut.h<1}),
    };
  }

  // Black bars that are already inside the camera picture (a phone in a capture card, 16:9 inside 4:3). A bar is one even black
  // from edge to edge that ends in a straight line where the picture begins, and stays so for a second. A dark room has noise in
  // it, a black wall has no straight line in front of a person, and a covered lens has nothing beyond it: none of them is a bar.
  // sample(x0,x1,y0,y1,n) gives n x n brightness values of one part of the upright picture, taken point by point.
  function createBars(){
    const N=96,DARK=26,LIT=38;
    let cut=ALL,lines=null,deep=[0,0,0,0],proof=[],from=0,looks=0,due=-1e9,start=null,wait=1.2,judged=false;
    const begin=t=>{deep=[N,N,N,N];proof=[0,1,2,3].map(()=>new Set());from=t;looks=0;};
    // side 0 left, 1 right, 2 top, 3 bottom. at(a,n,side,line,i): one value, lines counted from that edge.
    const at=(a,n,side,k,i)=>{const j=side%2?n-1-k:k;return side<2?a[i*n+j]:a[j*n+i];};
    const even=(a,side,k)=>{let lo=255,hi=0;for(let i=0;i<N;i++){const v=at(a,N,side,k,i);if(v<lo)lo=v;if(v>hi)hi=v;}return hi<=DARK&&hi-lo<=8;};
    /** the exact line, looked for in a thin slice around it, and two camera pixels further in */
    function line(sample,side,d,px){
      const a0=Math.max(0,(d-1.5)/N),a1=(d+2.5)/N,z=side%2?[1-a1,1-a0]:[a0,a1],a=side<2?sample(...z,0,1,N):sample(0,1,...z,N),n=[];
      for(let k=0;k<N;k++){let c=0;for(let i=0;i<N;i++)if(at(a,N,side,k,i)>LIT)c++;n.push(c);}
      const top=Math.max(...n);if(top<N*.12)return (d+1)/N;
      return a0+(a1-a0)*n.findIndex(c=>c>=top*.5)/N+2/px;
    }
    return {
      cut:()=>cut,
      due:t=>t>=due||t<due-2,
      reset(){cut=ALL;lines=null;start=null;due=-1e9;wait=1.2;judged=false;},
      /** a new camera that seems to have bars, and it is not sure yet */
      pending:t=>!judged&&start!==null&&t-start<2&&deep.some(d=>d>1),
      /** one look. w x h: the upright picture. Returns true when the cut has changed. */
      look(sample,w,h,t){
        if(start===null){start=t;begin(t);}
        due=t+(t-start<4?.1:.5);
        const a=sample(0,1,0,1,N);
        if(lines){                                        // picture where the bar was: he turned his phone, or it was no bar
          for(let side=0;side<4;side++){let lit=0;for(let k=0;k<lines[side]-1;k++)for(let i=0;i<N;i++)if(at(a,N,side,k,i)>LIT+4)lit++;
            if(lit>Math.max(3,(lines[side]-1)*N*.02)){cut=ALL;lines=null;wait=Math.min(30,wait*3);start=t;begin(t);return true;}}
        }
        for(let side=0;side<4;side++){
          let d=0;while(d<deep[side]&&even(a,side,d))d++;
          if(d<deep[side]){deep[side]=d;proof[side].clear();}
          if(d<N-1)for(let i=0;i<N;i++)if(at(a,N,side,d,i)>LIT||at(a,N,side,d+1,i)>LIT)proof[side].add(i);
        }
        looks++;
        if(t-from<wait-.001||looks<5)return false;
        const found=[0,0,0,0],sure=k=>proof[k].size/N;
        for(const k of [0,2]){
          const [p,q]=[deep[k],deep[k+1]];if(p+q>N*.86)continue;
          if(p>1&&q>1&&Math.abs(p-q)<=2&&Math.min(sure(k),sure(k+1))>=.4&&Math.max(sure(k),sure(k+1))>=.5){found[k]=p;found[k+1]=q;}
          else for(const [j,d] of [[k,p],[k+1,q]])if(d>2&&sure(j)>=.75)found[j]=d;
        }
        begin(t);judged=true;
        if(!found.some(Boolean)||lines&&found.every((d,k)=>d<=lines[k]+1))return false;
        const e=found.map((d,k)=>d?line(sample,k,d,k<2?w:h):0);
        cut={x:e[0],y:e[2],w:1-e[0]-e[1],h:1-e[2]-e[3]};lines=found;return true;
      },
    };
  }

  // A camera fixed on its side. Face models rarely see a face lying down, so the TRACKER looks at the four ways up, one
  // after another. The picture on the stream never spins: it turns once, when a face has been sure for half a second.
  // Once a camera has shown an upright face for two seconds it never turns by itself again: a lean, a lie down or an empty chair
  // changes nothing until he presses a button or picks another camera.
  function createTurn(){
    const ORDER=[0,90,270,180];
    let auto=true,turn=0,looking=0,locked=false,since=null,found=0,last=null,skip=0,known=false;
    return {
      choose(v){auto=v==='auto'||!TURNS.includes(v);locked=!auto;if(!auto){turn=looking=v;known=true;}else{looking=turn;since=null;found=0;}},
      /** v: the turn this camera was found at before, or nothing for a new camera. sure: the same camera, plugged in again. */
      start(v,sure=false){known=!auto&&TURNS.includes(v)||TURNS.includes(v);turn=looking=known?v:0;locked=!auto||sure&&known;since=null;found=0;last=null;skip=0;},
      look:()=>looking,
      /** false while a new camera is searched for the first time: the stream keeps the waiting screen, not a host on his side */
      known:()=>known,sure:()=>locked,
      /** s: what the tracker sees right now. Without it: only the answer, and no time goes by. */
      tick(t,s){
        const dt=!s||last===null?0:clamp(t-last,0,1);if(s)last=t;
        if(auto&&s?.flowing){
          if(since===null)since=t;
          if(s.turnBy&&t>skip&&!locked){looking=turn=(looking+s.turnBy)%360;found=0;since=t;skip=t+1.6;}
          else if(s.found){found+=dt;if(found>=.5){turn=looking;known=true;}if(found>=2&&!s.turnBy)locked=true;}
          else{
            found=0;
            if(!locked&&t-since>=(looking===turn?3.2:2.2)){looking=ORDER[(ORDER.indexOf(looking)+1)%4];since=t;if(looking===turn)known=true;}   // every way was tried: nobody is there
          }
          if(s.found)since=t;
        }
        return {turn,looking,auto,searching:auto&&!locked&&looking!==turn};
      },
    };
  }

  /** a plain warning for a camera that cannot make a good stream, with what to do. null = the camera is fine. */
  function advice(s){
    if(!s?.ready||!(s.w>0&&s.h>0))return null;
    const n=Math.round(s.fps||0),size=Math.round(s.w)+' × '+Math.round(s.h);
    // What counts is how many picture lines are left once the shot is cut to 9:16.
    const lines=Math.min(s.h,s.w*16/9);
    if(lines<640)return {id:'small',text:'This camera is sending a small picture ('+size+'), so you will look soft on TikTok.',
      fix:'In the camera’s own app, pick 1280 × 720 or 1920 × 1080. If it has no such choice, use another camera or your phone.'};
    if(n>0&&n<20)return {id:'slow',text:'This camera is only sending '+n+' pictures a second, so you will look jumpy.',
      fix:'Add more light, close other apps that use the camera, and plug it straight into the PC, not into a hub.'};
    return null;
  }
  /** what only the host can fix, from the shot on the page. null = nothing */
  function framing(s){
    if(s?.close)return {id:'close',text:'You are very close, so your head does not fit in the picture.',fix:'Sit back a little, or move the camera away.'};
    if(s?.low)return {id:'low',text:'Your face is low in the picture, where the chat covers it.',fix:'Tilt the camera down a little.'};
    if(s?.high)return {id:'high',text:'The top of your head is outside the camera picture.',fix:'Tilt the camera up a little.'};
    return null;
  }
  return {HOME,TURNS,clean,keep,pick,label,headOf,panel,create,createBars,createTurn,advice,framing};
});
