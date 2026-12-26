/* ReactivVibeAI • Mochi F2
 * Illustration only. One 360 × 640 portrait stage. No camera, identity, timer or transport.
 * Time is measured in seconds. Each action is relative to a guest's original place.
 */
(function(root){
'use strict';
const tau=2*Math.PI, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const mix=(a,b,k)=>a+(b-a)*k, ease=v=>{v=clamp(v);return v*v*(3-2*v);};
const bell=q=>4*clamp(q)*(1-clamp(q)), decay=u=>Math.exp(-u*u), frac=t=>t-Math.floor(t);
// The approved low, close C audience. Front-row depth and ear room are authored,
// not a rectangular grid. A growing room nudges its early guests, then leaves
// them in place. The last few seats can sit beneath the app's comment strip.
const shallow=[[231,491,50,-3,1.06],[185,501,44,6,1.01],[261,515,48,-5,0.825],[152,485,39,4,0.963],[217,541,51,-5,0.823],[303,517,43,3,0.797],[127,523,47,4,0.892],[159,562,56,6,0.779],[261,569,58,-6,0.713],[286,479,39,4,0.946],[71,527,43,-5,0.806],[111,569,53,0,0.69]];
const deep=[[231,511,49,-2,1.06],[110,523,48,-3,1.01],[83,481,39,-4,0.872],[280,471,37,4,0.985],[192,558,48,-5,0.785],[198,483,36,3,0.849],[249,557,45,3,0.823],[52,545,48,6,0.796],[231,610,57,-6,0.633],[305,518,46,4,0.885],[29,594,59,-5,0.71],[333,480,40,-3,0.834],[22,503,39,5,0.886],[116,574,55,-4,0.726],[257,477,37,4,0.974],[304,582,53,4,0.749],[169,514,43,-3,0.803],[154,475,38,-6,0.966],[47,483,37,-1,0.893],[342,616,65,9,0.637],[83,613,62,5,0.735],[183,623,63,4,0.662],[75,517,45,5,0.773],[329,539,43,-6,0.826],[115,480,37,-3,0.87],[151,577,51,3,0.811],[268,531,42,-7,0.825],[21,644,64,-6,0.596],[139,627,61,7,0.721],[280,630,65,7,0.666]];
const walkIn=[0,16,26,17,4,9,1,25,6,3,22,13,2,15,7,24,5,14,8,23,12,11,18,21,10,20,28,19,29,27];
// 19 Dec QA sweep (L2), TikTok LIVE portrait: the 'deep' room above stood in the lower-LEFT chat column (x < 65 %,
// y > 64 %), behind the comments. A room (n > 2: the live crowd asks seat(i, 30)) now gathers in the lower-RIGHT-CENTRE
// band: bodies inside x 46-87 % (166-313), tops from ~60 % down, feet <= 86 % (549 of 640), clear of the gift bar, the
// right-hand buttons and the cards (<= 62.5 %). Staggered rows, front row first and centre-out, so the first six
// arrivals make a 3 + 3 cluster; later rows step back and shrink. [x, feet y, h, tilt, lit], one per seat, 30 seats.
const tiktokRoom=(()=>{const out=[],cx=240,L=166,R=313;
  for(let r=0;r<7;r++){const h=46-2.7*r,y=549-23*r,dx=.8*h,lo=L+.6*h,hi=R-.6*h,xs=[];
    for(let k=-6;k<=6;k++){const x=cx+(k+(r%2?.5:0))*dx;if(x>=lo-.01&&x<=hi+.01)xs.push(x);}
    xs.sort((a,b)=>Math.abs(a-cx)-Math.abs(b-cx)||a-b);
    xs.forEach((x,j)=>out.push([x,y,h,(j%2?4:-4)+(r%3)-1,1.06-.06*r]));}
  // seats 25-30 (a full room only): the leftover gaps at the band's edges
  for(const [x,y,h] of [[188,457,35.2],[292,457,35.2],[194,526,43.3],[286,526,43.3],[226,389,28],[254,389,28]])out.push([x,y,h,3,.8]);
  return out;})();
// Fixed depth arcs, center-right opening. Slots never reflow on withdrawal.
// x, feet, height, bank (stage units). Keep the first six in the familiar reach zone.
const wideRoom=[
 [225,549,44,-3],[190,551,45,3],[260,546,43,-5],
 [242,504,39,4],[208,508,40,-2],[276,502,39,3],
 [155,549,43,-2],[293,541,41,4],[173,508,40,5],[138,505,39,-4],
 [224,468,36,3],[259,464,36,-3],[190,468,37,-4],[121,545,41,4],
 [104,501,38,-5],[293,459,35,5],[156,466,36,3],[121,462,35,-3],
 [86,540,40,-4],[86,457,35,4],[70,496,36,3],[52,453,33,-5],
 // Leave room for an open thumb beside the leftmost guest. Share the
 // inset along the back row so each guest still has a separate target.
 [216,428,33,2],[250,425,34,-5],[182,429,34,4],[284,423,33,3],
 [148,426,33,-3],[115,423,33,5],[82,418,32,-3],[50,415,31,4]
];
function seat(i,n,layout) {
  if(layout==='wide'&&n>2&&wideRoom[i]){
    const [x,y,h,tilt]=wideRoom[i];
    return {i:walkIn[i]??i,x,y,h,tilt,lit:.82+.24*(y-415)/136,top:y-h};
  }
  if(n>2){const s=tiktokRoom[i]||tiktokRoom[i%tiktokRoom.length];return {i:walkIn[i]??i,x:s[0],y:s[1],h:s[2],tilt:s[3],lit:s[4],top:s[1]-s[2]};}
  const slot=walkIn[i],d=deep[slot],a=shallow[i]||d,k=ease((n-12)/4);
  const [x,y,h,tilt,lit]=n===1?[210,479,48,-4,1.06]:
    n===2?(i===1?[179,502,45,3,1.01]:[223,494,51,-4,1.06]):
    a.map((v,j)=>mix(v,d[j],k));
  return {i:slot,x,y,h,tilt,lit,top:y-h};
}
function place(p,t){
  const x=p.seat,old=p.from;
  if(!old||t>=p.settle+.42)return x;
  const f=ease((t-p.settle)/.42);
  return {i:x.i,x:mix(old.x,x.x,f),y:mix(old.y,x.y,f),h:mix(old.h,x.h,f),
    tilt:mix(old.tilt,x.tilt,f),lit:mix(old.lit,x.lit,f),top:mix(old.top,x.top,f)};
}
// Values are in scaled portrait units. Screen Y increases downwards.
// Quick bite is three beats. Until chewIn the guest panics under the host's
// chin while the mouth opens wide, then two bites, then it is spat at the chat.
const chewIn=.62,spitAt=.96,chewEnd=spitAt+.10,grip=.68,dizzy=1.05,flyOut=.42,hopHome=.40;
function chewing(age){
  const t=age-chewIn,k=ease(t/.06)*ease((spitAt-age)/.07);
  const gape=ease((age-.30)/.16)*ease((chewIn+.07-age)/.10);
  const cycle=clamp(t/(spitAt-chewIn))*2;
  const chomp=(1-Math.cos(cycle*tau))*.5;
  const push=ease((age-spitAt+.06)/.06)*ease((chewEnd-age)/(chewEnd-spitAt));
  return {jaw:Math.max(k*(.10+.28*chomp),.44*gape)+.48*push,puff:k*(.86-.32*chomp)+.15*push,
    side:k*Math.sin(cycle*Math.PI),active:Math.max(k,gape),push};
}
// Where a spat out guest lands: big, low in the front, under the host's chin
// and clear of the buttons on the right.
function landing(a,s){
  const y=clamp(s.y+.10*s.h,562,616),h=Math.max(s.h,Math.min(clamp(2.8*s.h,118,164),(y-a.y-.95*(a.unit||40))/1.09));
  return {x:clamp(mix(a.x,s.x,.5),h*.55+8,322-h*.45),y,h};
}
// Room comedy uses the same temporary actors as the host monitor. Only guest
// objects carry their cue and a seat replacement can never inherit it. The
// shared clock contains no name, ID, slot list, or copy of the roster.
const paper=['#ff4c78','#48e6da','#ffc54f','#a98afa'];
// A timed curtain call is illustration only. Entries are the actual guest
// objects, so a replacement at the same spot never inherits the cheer.
function finishWave(people,at,reduced=false){
  if(!Array.isArray(people)||!Number.isFinite(at))return null;
  const cast=people.filter(p=>Number.isFinite(p?.seat?.x)&&!p.action&&!p.roomCue);
  if(!cast.length)return null;
  const xs=cast.map(p=>p.seat.x),left=Math.min(...xs),span=Math.max(...xs)-left;
  const sweep=Math.min(1.04,span*.0062),starts=new WeakMap();
  for(const p of cast)starts.set(p,at+sweep*(p.seat.x-left)/Math.max(span,1));
  return {at,until:at+2.56,duration:2.56-sweep,starts,reduced:!!reduced};
}
function finishPose(r,plan,t,calm){
  const start=plan.starts.get(r.p);
  if(start==null||t<=start||t>=start+plan.duration||r.p.action||r.p.roomCue||r.main||r.reply)return 0;
  const u=(t-start)/plan.duration,soft=calm||plan.reduced;
  const k=ease(u/.15)*ease((1-u)/.22),style=r.i%3;
  // Two staggered spring beats. The existing kinetic rig takes the impact
  // through the feet, ears and shoulders. Keep each tag in its home slot.
  const arc=bell((u-.057)/.405),echo=bell((u-.49)/.34);
  const lift=soft?0:k*(arc*arc+.66*echo*echo);
  r.finale=k;r.sway=soft?0:k*Math.sin(tau*(u*2.1-.22+style*.078));
  // Use the actual F2 laughing and open-eyed drawings. A quieter viewer
  // gets a single smile and a gentle salute, with both feet on the floor.
  const laugh=soft||style===0||(style===1&&u<.48)||(style===2&&u>.43);
  if(k>.56)r.finaleFace=laugh?5:0;
  return lift;
}
function finishPaws(r,rig){
  const k=r.finale,sway=r.sway;
  rig.lean+=.105*sway;
  for(let j=0;j<2;j++){
    const side=j?1:-1,paw=rig.arms[j];
    const lead=r.i%3===0||j===r.i%2;
    const reach=k*(lead ? .91 : .69),swing=side*sway;
    paw.x=mix(paw.x,side*(35.5+5*swing),reach);
    paw.y=mix(paw.y, (lead?-74:-59)-9*swing,reach);
    paw.a=mix(paw.a,-side*(.63+.33*swing),reach);
    rig.ears[j]-=side*.088*k+.087*sway;
  }
}
function roomTarget(plan,head,dt=1/60){
  if(!plan)return;
  // RVStage.focus() is already in screen space after the camera mirror.
  // Mochi uses half-resolution units. No second horizontal flip here.
  const x=Number.isFinite(head?.x)?clamp(head.x*.5,12,348):180;
  const y=Number.isFinite(head?.eye)?clamp(head.eye*.5,78,548):310;
  // These two values are radii already, just like the Galaxy face guard.
  const w=Number.isFinite(head?.faceW)?Math.max(head.faceW*.5,16):79;
  const h=Number.isFinite(head?.faceH)?Math.max(head.faceH*.5,17):84.5;
  // Hold the last target as a host eases through a shoulder roll. The
  // exclusion ellipse, however, follows the CURRENT face even on a cut.
  const k=plan.x==null||Math.abs(plan.x-x)>72||Math.abs(plan.y-y)>74?1:1-Math.exp(-dt/.068);
  plan.x=mix(plan.x??x,x,k);plan.y=mix(plan.y??y,y,k);
  plan.w=mix(plan.w??w,w,k);plan.h=mix(plan.h??h,h,k);
  // Never reduce the exclusion area for a tight close-up. If neither
  // shoulder fits, the planner below declines the action without a cue.
  plan.eyeX=x;plan.eyeY=y;plan.guardX=w+5;plan.guardY=h*1.05+4;
}
function roomFits(head){
  const frame={};
  roomTarget(frame,head,0);
  return Math.max(frame.x,360-frame.x)>=frame.w+44;
}
function roomPlan(kind,people,at,head,reduced=false){
  if((kind!=='pile'&&kind!=='pop')||!Number.isFinite(at)||!Array.isArray(people))return null;
  const plan={kind,at,until:at,reduced:!!reduced,n:0};
  roomTarget(plan,head,0);
  const pool=people.filter(p=>p?.seat&&!p.action&&(!p.roomCue||p.roomCue.end<=at));
  const pile=kind==='pile',columns=pile?3:2;
  const first=plan.x>204?-1:1;
  const used=[];
  for(let depth=0;depth<columns&&pool.length;depth++)for(let j=0;j<2&&pool.length;j++){
    const side=j?-first:first,space=side>0?360-plan.x:plan.x;
    // At high zoom make a smaller pile instead of tunnelling through the eyes.
    if(space<plan.w+(depth===0?44:depth===1?82:64))continue;
    const target=plan.x+side*(plan.w+(pile?[25,68,46][depth]:[42,100][depth]));
    let best=-1,cost=Infinity;
    for(let i=0;i<pool.length;i++){
      const p=pool[i],s=p.seat;
      if(!pile&&used.some(q=>Math.hypot(s.x-q.x,s.y-q.y)<51))continue;
      // Prioritize free paws and a clean shooting angle. Front-row toys
      // should peek through at different heights, not line up along a rail.
      const score=Math.abs(s.x-target)+.6*Math.abs(s.y-(pile?515:531))+
        (pile?0:(p.look?.prop&&p.look.prop!=='none'?50:0)+Math.max(0,44-s.h)*3);
      if(score<cost){cost=score;best=i;}
    }
    if(best<0)continue;
    const p=pool.splice(best,1)[0],s=p.seat,index=plan.n++;
    used.push(s);
    const start=at+(reduced?.054:pile?.101:.139)*index;
    const release=at+1.37+.124*index;
    const fire=start+.30,hit=fire+.405+.034*depth;
    const end=reduced?start+1.07:pile?release+.695:hit+.696;
    p.roomCue={plan,side,depth,index,start,release,fire,hit,end,ink:paper[index%4]};
    plan.until=Math.max(plan.until,end);
  }
  return plan.n?plan:null;
}
function roomPose(r,a,t){
  const {plan,side,depth,start,release,fire}=a,age=t-start;
  if(age<0||t>=a.end)return;
  const pile=plan.kind==='pile',still=plan.reduced;
  const pad=pile?(depth===0?9:depth===1?36:side<0?26:21):8+depth*15;
  const x=clamp(plan.x+side*(plan.w+pad),22,338);
  // Constrain the base before stacking so a close-up keeps two distinct
  // levels and the top guest still has a pair of shoulders to land on.
  const base=clamp(plan.y+1.23*plan.h+20,183,398);
  const y=base+(pile?(depth===2?(side<0?-28:-25):depth===1?(side<0?12:16):0)+side*1.8:-8+depth*9);
  r.room=a;r.goalX=x;r.goalY=y;r.age=age;
  const strength=ease(age/.14)*ease((a.end-t)/.21);
  r.roomAlpha=strength;
  if(still){r.wave=.14*strength;return;}
  if(!pile){
    // Step out in front of the tag line, shoulder the toy, then hop back.
    // Keep the bell in view through impact instead of hiding it at release.
    const up=clamp((age-.038)/.256),down=clamp((t-a.end+.364)/.296);
    const k=ease(up)*(1-ease(down)),kick=decay((t-fire-.052)/.061);
    const rack=depth===0?64:132;
    r.rackX=clamp(180+side*rack+(side<0?-3:1)+(plan.x-180)*.16,36,324);
    r.rackY=clamp(Math.max(390,base+25)+(depth===0?16:2)+side*(depth?4:-3),380,428);
    r.x=mix(r.x,r.rackX,k);r.y=mix(r.y,r.rackY,k)-13*bell(up)-9*bell(down)+3*k*kick;
    r.h=mix(r.h,depth===0?44:41,k);
    r.roomAim=ease((age-.055)/.186)*ease((a.end-t-.205)/.19);
    r.recoil=kick;r.weight=k;r.stage=k>.015?.68:0;
    r.squash=.10*decay((age-.052)/.038)+.107*kick+.10*decay((a.end-t-.067)/.045);
    r.wave=.36*r.roomAim;r.hot=r.roomAim>.08;
    if(k>.018)r.faceView=0;
    return;
  }
  const up=clamp((age-.088)/.451),down=clamp((t-release)/.493);
  const away=ease(up)*(1-ease(down));
  const spring=decay((age-.54)/.059),land=decay((t-release-.49)/.068);
  const arc=bell(up),slide=bell(down);
  // The horizontal takeoff leads the vertical one, bringing inside seats
  // around the host's chin. The return starts as a tiny sideways slide.
  const shoulder=ease(up*1.46)*(1-ease((down-.12)/.88));
  const rise=up*(2-up)*(1-down*down);
  // The inside guest catches the collar first. The partner slips down
  // the sleeve and its weight rocks the guest trying to balance on top.
  const settle=ease((age-.46)/.14)*(1-ease(down/.31));
  const wobble=Math.sin((age-.52)*15)*Math.exp(-Math.max(0,age-.52)*3.2);
  const slip=depth===1?ease((age-.53)/.38):0;
  const feet=y+3.8*spring-2.4*bell((age-.55)/.17)+4.1*ease(down/.31)-
    (depth===1?6.1*(1-slip):0)+settle*(1.25*wobble+(depth===2?1.7:0));
  r.x=clamp(mix(r.x,x,shoulder)+side*(7.5*arc+12.5*slide+settle*(1.9*wobble+3.8*slip)),13,347);
  r.y=mix(r.y,feet,rise)-22*arc-11*slide-7.5*bell((t-release-.499)/.19);
  r.h=mix(r.h,depth===2?32:depth===1?37:39,away);
  r.bank=side*(.19*arc-.04*away+.24*slide);
  r.roll=side*settle*(depth===1?.17+.16*slip:depth===2?(side<0?-.20:.11):-.12);
  r.roll+=side*settle*(.128*wobble+.025*Math.sin(age*10+r.i));
  r.squash=.125*decay((age-.066)/.046)-.068*(arc+slide)+.14*spring+.12*land;
  r.wave=(.45+.22*Math.sin(age*9.1))*away+.36*(arc+slide);
  r.hot=strength>.17;r.stage=away>.012?(depth===2?.25:depth===1?.43:.55):0;r.weight=away;
  if(away>.027)r.faceView=0;
  r.roomPerch=away*settle;r.wobble=wobble;
  r.lit=mix(r.lit,1.08,away);
}
function roomRig(rig,r){
  const a=r.room,side=a.side;
  if(a.plan.reduced)return;
  if(a.plan.kind==='pile'){
    const flight=bell(r.weight),anchor=r.roomPerch,breathe=anchor*Math.sin(r.age*6.3+r.i);
    rig.lean+=r.bank+.052*breathe;
    rig.rise*=1-.81*anchor;rig.lift=rig.rise*r.h*.01;
    for(let i=0;i<2;i++){
      const d=i?1:-1;
      const inside=d!==side,paw=rig.arms[i],foot=rig.feet[i];
      rig.ears[i]+=d*(.48*flight-.30*r.squash)+.10*breathe+
        anchor*(side*.19+r.wobble*d*.34+(inside?.11:-.14)*Math.sin(9*r.age+r.i));
      foot.y=mix(foot.y-flight*(6+d*3),inside?-5:-7+2.4*breathe,anchor);
      foot.a+=flight*d*.31+anchor*(inside?-.23:.34)*side;
      paw.x=mix(paw.x+d*10*flight,d*(inside?31:26)+2.2*breathe,anchor);
      paw.y=mix(paw.y-9*flight,inside?(a.depth===1?-39:-19):-24+3.6*breathe,anchor);
      paw.a=mix(paw.a,d*(inside?-.71:.28),anchor);
      paw.z+=.12*anchor;
    }
  }else{
    // Brace on one paw. The second paw stays free for its normal tap cheer.
    const arm=rig.arms[side>0?0:1],aim=r.roomAim;
    rig.lean+=side*(.15*r.recoil-.058*aim);
    arm.x=mix(arm.x,-side*(31-4*r.recoil),aim);
    arm.y=mix(arm.y,-36+4*r.recoil,aim);
    rig.ears[0]+=.19*r.recoil;rig.ears[1]-=.19*r.recoil;
  }
}
function shield(c,plan){
  // Only clip the gag being painted. Never punch a hole through a held
  // guest, another tag, or the host's animation underneath this canvas.
  c.beginPath();c.rect(-2,-2,364,644);
  c.moveTo(plan.eyeX+plan.guardX,plan.eyeY+plan.h*.10);
  c.ellipse(plan.eyeX,plan.eyeY+plan.h*.10,plan.guardX,plan.guardY,0,0,tau);
  c.clip('evenodd');
}

// A turned brass bell, striped paper sleeve and a small star on the cap.
// Paint directly onto the audience surface, in the firing paw's direction.
function toy(c,x,y,angle,side,ink,k,kick){
  if(k<.01)return;
  c.save();c.translate(x,y);c.rotate(angle);c.scale(k,side*k);c.translate(-kick*2.9,0);
  // Counterlight gives the little brass rim a distinct silhouette against
  // either a near-black club or a bright concert spotlight.
  light(c,9,-.1,21,14,'#240d20',.76);
  c.beginPath();c.moveTo(-4,0);c.lineTo(13,0);c.lineCap='round';
  c.strokeStyle='#170e21';c.lineWidth=13;c.stroke();
  c.strokeStyle='#fff1b0';c.lineWidth=11.2;c.stroke();
  c.lineWidth=1.05;c.strokeStyle='#40182b';
  c.fillStyle='#733049';c.beginPath();c.roundRect(-1.5,-6,4.4,9.5,1.5);c.fill();c.stroke();
  c.fillStyle='#f1b14c';c.fillRect(-.85,-5,1.3,4.8);
  c.fillStyle='#58233e';c.beginPath();c.roundRect(-3,-5.1,18,10.2,4);c.fill();c.stroke();
  c.fillStyle=ink;c.beginPath();c.roundRect(-2.8,-4.7,15.5,9,3.5);c.fill();
  c.save();c.clip();
  c.strokeStyle='#fff1ba';c.lineWidth=2.1;c.beginPath();
  for(let j=2;j<=12;j+=5){c.moveTo(j,-5);c.lineTo(j-4,4);}c.stroke();
  c.fillStyle='#3d112976';c.fillRect(-2.6,1.95,15.1,2.9);
  c.fillStyle='#fffcdae0';c.fillRect(-2.6,-3.45,15.1,1.08);
  c.restore();
  c.fillStyle='#b75a28';c.beginPath();c.moveTo(10,-4.9);c.lineTo(18,-7.6);
  c.lineTo(18,7.6);c.lineTo(10,4.9);c.closePath();c.fill();c.stroke();
  c.fillStyle='#ffd875';c.beginPath();c.moveTo(10,-4);c.lineTo(18,-6.4);
  c.lineTo(18,2.2);c.lineTo(10,1.3);c.closePath();c.fill();
  c.fillStyle='#fffacb';c.fillRect(10.1,-2.8,7.1,1.53);
  c.fillStyle='#ffc653';c.beginPath();c.roundRect(9,-5.7,2.6,11.4,1.3);c.fill();c.stroke();
  c.fillStyle='#fff1b2';c.beginPath();c.ellipse(18,0,4.2,7.9,0,0,tau);c.fill();c.stroke();
  c.fillStyle='#531333';c.beginPath();c.ellipse(18.45,0,2.74,6.1,0,0,tau);c.fill();
  c.fillStyle=ink;c.beginPath();c.ellipse(17.56,.64,1.32,4.3,0,0,tau);c.fill();
  c.fillStyle='#fff';c.beginPath();c.ellipse(17.1,-6.3,1.64,.79,-.4,0,tau);c.fill();
  orb(c,-2.7,0,5.4,'#41102e');orb(c,-2.7,-.2,4.64,ink);
  star(c,-2.7,0,4,.17,'#fff6bf');orb(c,-4.4,-3,.88,'#fff');
  c.restore();
}
function roomFire(c,r,t){
  const a=r.room,{plan,side,ink,hit,fire}=a;
  const x=r.goalX,y=r.goalY;
  const still=plan.reduced,alpha=r.roomAlpha;
  const bx=r.X-side*r.h*.39,by=r.Y-r.h*.355,dx=x-bx,dy=y-by;
  const rot=Math.atan2(dy-24,-side*Math.max(22,Math.abs(dx)*.94));
  const weight=still?alpha:r.roomAim;
  const scale=still?.99:1.67;
  if(weight>.01){
    toy(c,bx,by,rot+side*(r.recoil||0)*.126,-side,ink,weight*scale,r.recoil||0);
  }
  if(still){
    c.globalAlpha*=alpha;
    star(c,x,y,5.6,side*.3,ink,5);star(c,x+9*side,y-6,2.6,0,'#ffeca3',4);return;
  }
  if(t<fire)return;
  const q=clamp((t-fire)/(hit-fire));
  // The cork follows a shallow arc. Freeze the origin once the popper
  // retracts so a dancing paw can't pull a released streamer back.
  const baseX=r.rackX-side*r.h*.39,baseY=r.rackY-r.h*.355;
  const ox=mix(bx,baseX,ease(q/.36))+19*scale*Math.cos(rot);
  const oy=mix(by,baseY,ease(q/.36))+19*scale*Math.sin(rot);
  const travel=q*(1.24-.24*q);
  const arc=side*(9+4*a.depth);
  const px=mix(ox,x,travel)+arc*bell(travel),py=mix(oy,y,travel)-12*bell(travel);
  if(t<hit){
    const puff=ease((.24-q)/.24);
    if(puff>.01){
      light(c,ox,oy,23,22,'#ffac4a',.75*puff);
      star(c,ox,oy,11.6*puff,t,ink,6);star(c,ox,oy,7.5*puff,t,'#fff7c7',5);
    }
    const start=Math.max(0,travel-.23);
    c.beginPath();
    for(let j=0;j<=9;j++){
      const s=mix(start,travel,j/9),curl=Math.sin((s-travel)*31)*3.1*(1-j/9);
      c.lineTo(mix(ox,x,s)+arc*bell(s)+curl,mix(oy,y,s)-12*bell(s));
    }
    c.strokeStyle='#391229bf';c.lineWidth=4.5;c.stroke();
    c.strokeStyle=ink;c.lineWidth=3.1;c.stroke();c.strokeStyle='#fff1cf';c.lineWidth=1;c.stroke();
    light(c,px,py,14,14,ink,.68);
    c.save();c.translate(px,py);c.rotate(4*q*side);
    orb(c,0,0,7.2,'#48223a');orb(c,0,-.65,6.25,ink);
    star(c,0,-.4,5.1,0,'#fff5bd',5);orb(c,-3.53,-4.1,1.35,'#fff');c.restore();
    return;
  }
  const age=t-hit,smoke=ease((.435-age)/.31),spread=ease(age/.265);
  if(smoke>.003){
    c.save();c.globalAlpha*=smoke;
    light(c,x,y,36,32,ink,.89);
    for(let j=0;j<6;j++){
      const angle=tau*j/6+side*(.41+.22*spread),s=6+spread*(13+3*(j%2));
      const xx=x+Math.cos(angle)*s+side*spread*5,yy=y+Math.sin(angle)*s-age*14;
      const size=(7.85+1.15*(j%3))*(1-.445*spread);
      orb(c,xx,yy,size,'#411531');orb(c,xx,yy-.45,size*.88,ink);
      orb(c,xx-size*.07,yy-size*.21,size*.70,j%2?'#ffe2b1':'#fff8df');
      orb(c,xx-size*.28,yy-size*.46,size*.26,'#fff');
    }
    const burst=1-.78*spread;
    star(c,x,y,20*burst,.28*side,'#521133',7);star(c,x,y,17.9*burst,.28*side,ink,7);
    star(c,x,y,12.3*burst,.22*side,'#fffde5',5);c.restore();
  }
  spray(c,x,y,age*1.14,1.04,side*.68,false);
  // Two coils unspool outward as each puff hits, then fall under gravity.
  for(let j=0;j<2;j++){
    const u=clamp(age/(.53+.095*j));
    if(u>=1)continue;
    c.save();c.globalAlpha*=ease((1-u)/.41)*ease(u/.11);
    c.beginPath();
    for(let k=0;k<13;k++){
      const v=u*(.38+.62*k/12),w=1-(1-v)**2;
      c.lineTo(x+side*(w*(31+12*j)+Math.sin(v*37+j)*3.8),y-w*(36-23*j)+44*v*v+3*Math.cos(v*37+j));
    }
    c.strokeStyle='#420f2cb0';c.lineWidth=3.83;c.stroke();
    c.strokeStyle=j?'#ffce5d':ink;c.lineWidth=2.53;c.stroke();
    c.strokeStyle='#fff8cec9';c.lineWidth=.83;c.stroke();c.restore();
  }
}
function roomEffect(c,r,t){
  const a=r.room;
  if(!a||r.roomAlpha<.001)return;
  c.save();shield(c,a.plan);
  if(a.plan.kind==='pop')roomFire(c,r,t);
  else if(a.plan.reduced){
    c.globalAlpha*=r.roomAlpha;
    heart(c,r.X+a.side*14,r.Y-r.h*.74,5.5,'#ff5783',.85,a.side*.21);
  }else{
    const k=r.age-.521;
    if(k>=0&&k<.57){
      const v=k/.57,u=1-(1-v)**2,side=a.side;
      const x=r.goalX+side*(13+u*10),y=r.goalY-18-u*19;
      const glow=ease(v/.115)*ease((1-v)/.44);
      if(a.depth===2)heart(c,x,y,5.4,'#ff5d7e',glow,side*.26);
      else{
        c.globalAlpha*=glow;
        star(c,x,y,4.9+1.7*bell(v),side*(.19+v),a.ink,4);
        star(c,x,y,2.7+bell(v),side*(.19+v),'#fff7d4',4);
      }
    }
  }
  c.restore();
}
// Slapstick damage: one of three hearts pops, a plaster goes on, and the
// guest wears what hit it for a moment. All of it leaves with the action.
function damage(c,r){
  const {a,u}=r.retort,h=r.h,x=r.X,y=r.Y-.62*h,s=a.sign,out=ease((a.end-u)/.22);
  // At the feet, clear of the name tags, and steady while the guest hops.
  const el=a.element,row=r.seat.y+.15*h,mid=r.seat.x,still=a.calm;
  if(!still&&(el==='mech'||el==='fire')){
    c.save();c.globalAlpha*=.8*ease((u-.12)/.1)*ease((1.35-u)/.5);
    for(const [dx,dy,q] of [[-.25,-.24,.17],[.24,-.12,.20],[-.15,.16,.19],[.12,.25,.15],[.02,-.36,.18]]){
      const g=c.createRadialGradient(x+dx*h,y+dy*h,0,x+dx*h,y+dy*h,q*h);
      g.addColorStop(0,'rgba(28,20,26,.78)');g.addColorStop(.45,'rgba(34,24,30,.40)');g.addColorStop(1,'rgba(40,28,34,0)');
      c.fillStyle=g;c.fillRect(x+(dx-q)*h,y+(dy-q)*h,2*q*h,2*q*h);
    }
    c.restore();
    for(let i=0;i<4;i++){
      const v=clamp((u-.16-i*.13)/.8);if(v<=0||v>=1)continue;
      c.save();c.globalAlpha*=.5*bell(v);orb(c,x+(i%2?1:-1)*(3+9*v),y-.42*h-26*v,2.6+6*v,'#8f8a9c');c.restore();
    }
  }
  if(el==='star'){
    const k=still?1:ease((u-.17)/.12)*out,bx=x+s*.13*h,by=y-.36*h,z=.16*h*k;
    if(z>.4)for(const d of [-1,1]){
      c.beginPath();c.moveTo(bx,by);c.bezierCurveTo(bx+d*z*.7,by-z,bx+d*z*1.8,by-z*.8,bx+d*z*1.6,by);
      c.bezierCurveTo(bx+d*z*1.7,by+z*.8,bx+d*z*.7,by+z*.8,bx,by);c.closePath();
      c.fillStyle='#ff5fae';c.fill();c.strokeStyle='#7c124c';c.lineWidth=.9;c.stroke();
    }
    if(z>.4)orb(c,bx,by,z*.36,'#ffe27a');
  }
  if(el==='void'&&!still){
    const k=ease((u-.1)/.12)*ease((1.3-u)/.3);
    if(k>0)for(let i=0;i<4;i++){
      const z=u*8+i*tau/4,q=1+.35*Math.sin(z);
      orb(c,x+Math.cos(z)*.52*h,y-.48*h+Math.sin(z)*.11*h,2.5*q*k,i%2?'#0d0220':'#d9a6ff');
    }
  }
  const p=still?1:ease((u-.44)/.08)*out;
  if(p>.05){
    c.save();c.translate(x-s*.22*h,y-.24*h);c.rotate(-.5*s);c.scale(p,p);
    for(const q of [0,Math.PI/2]){
      c.save();c.rotate(q);const w=.16*h,b=.052*h;
      c.beginPath();c.moveTo(-w,-b);c.lineTo(w,-b);c.quadraticCurveTo(w+b*1.3,0,w,b);c.lineTo(-w,b);c.quadraticCurveTo(-w-b*1.3,0,-w,-b);c.closePath();
      c.fillStyle='#f3d3a4';c.fill();c.strokeStyle='#8a5a34';c.lineWidth=.7;c.stroke();c.restore();
    }
    c.restore();
  }
  const show=still?ease(u/.12)*out:ease(u/.07)*ease((1.42-u)/.25);
  if(show<=0)return;
  for(let i=0;i<3;i++){
    const hx=mid+(i-1)*12,beat=still?0:.7*Math.max(0,Math.sin(u*13+i));
    if(i<2){heart(c,hx,row,4.6+beat,'#ff4d78',show,0);continue;}
    // The lost one leaves a dark place and drops away spinning.
    heart(c,hx,row,4.2,'#3a1026',.72*show,0);
    const v=still?1:clamp((u-.13)/.62);
    if(v<1)heart(c,hx+s*17*v,row-30*v+44*v*v,4.6*(1+.5*bell(v/.35)),'#ff4d78',show*ease((1-v)/.4),s*v*4);
  }
}
// What comes back. The older spells keep the tomato.
function morsel(c,el,x,y,size,angle){
  if(!ODD[el]){tomato(c,x,y,size,angle);return;}
  c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);c.lineJoin='round';
  if(el==='void'){
    for(const [r1,r2,col,edge] of [[1.12,.36,'#d99a5b','#5e3312'],[.98,.45,'#b06cf0','#6b2fb0']]){
      c.beginPath();c.arc(0,0,r1,0,tau);c.moveTo(r2,0);c.arc(0,0,r2,0,tau,true);c.fillStyle=col;c.fill('evenodd');
      c.strokeStyle=edge;c.lineWidth=.1;c.stroke();
    }
    for(let i=0;i<9;i++){const z=i*2.4,d=.6+.18*(i%3)/2;orb(c,Math.cos(z)*d,Math.sin(z)*d,.085,['#ffe27a','#ff9a5c','#ff8fc8'][i%3]);}
  }else if(el==='star'){
    c.beginPath();c.moveTo(-.72,.05);c.lineTo(.72,.05);c.lineTo(.5,1.08);c.lineTo(-.5,1.08);c.closePath();
    c.fillStyle='#ff79b5';c.fill();c.strokeStyle='#7c124c';c.lineWidth=.1;c.stroke();
    for(const q of [-.34,0,.34]){c.beginPath();c.moveTo(q,.1);c.lineTo(q*.72,1.02);c.strokeStyle='#ffd2e8';c.lineWidth=.09;c.stroke();}
    for(const [px,py,q] of [[-.42,-.05,.44],[.42,-.05,.44],[0,-.2,.55],[0,-.58,.36]])orb(c,px,py,q,'#fff1d6');
    orb(c,.02,-.96,.2,'#e8324f');orb(c,-.05,-1.02,.06,'#ffffff');
  }else{
    c.beginPath();c.moveTo(-1.05,.05);c.quadraticCurveTo(-1.2,-.45,-.7,-.12);c.quadraticCurveTo(-.2,.0,.05,-.16);
    c.quadraticCurveTo(1.05,-.1,.88,.45);c.quadraticCurveTo(.6,.95,-.2,.9);c.quadraticCurveTo(-1.0,.85,-1.05,.05);c.closePath();
    c.fillStyle='#ffd22e';c.fill();c.strokeStyle='#8a5200';c.lineWidth=.1;c.stroke();
    c.beginPath();c.arc(.42,-.52,.47,0,tau);c.fillStyle='#ffd22e';c.fill();c.stroke();
    c.beginPath();c.moveTo(.82,-.62);c.lineTo(1.3,-.46);c.lineTo(.82,-.3);c.closePath();c.fillStyle='#ff8a1f';c.fill();c.stroke();
    orb(c,.54,-.62,.095,'#1c1020');orb(c,.57,-.65,.034,'#ffffff');
    c.beginPath();c.moveTo(-.45,.2);c.quadraticCurveTo(-.05,.75,.42,.22);c.strokeStyle='#d99400';c.lineWidth=.12;c.stroke();
  }
  c.restore();
}
// A hand spell can prompt one guest to answer. The helper gestures
// share this drawing pass and leave the seat, tag and hit target alone.
// How each newer power moves a guest, and what comes flying back for it.
// Pulled long by a black hole, twirled by a star, rattled by a blaster.
const ODD={
  void:{eyes:.9,jump:11,stretch:.27,shake:.30,rate:23,glow:'#8a3dff',calm:'#c58bff'},
  star:{eyes:.5,jump:31,stretch:.06,shake:.36,rate:17,glow:'#ff5fae',calm:'#ffc4e6'},
  mech:{eyes:.84,jump:23,stretch:.02,shake:.13,rate:71,glow:'#ff3a1c',calm:'#ffbe7a'}
};
const SPLAT={void:['#b06cf0','#f3c1ff','#d99a5b'],star:['#fff1d6','#ff79b5','#e8324f'],mech:['#ffd22e','#fff3b0','#ff8a1f']};
function retortPose(r,a,t,helper=false){
  const u=t-a.at;
  if(u<0)return;
  const fireAt=helper?.41:a.head?1.14:.56;
  const wind=ease((u-fireAt+.23)/.16)*ease((fireAt+.08-u)/.11);
  const snap=decay((u-fireAt-.042)/.086),zapped=a.element==='lightning';
  const k=a.calm?0:1;
  const sting=helper?0:ease(u/.045)*ease((.47-u)/.26);
  r.retort={a,u,helper,fireAt,sting,wind:wind*k,snap:snap*k,zapped};
  if(helper)return;
  r.hot=true;r.faceView=0;r.stage=1;
  if(!k)return;
  const hop=bell((u-.043)/.302),odd=ODD[a.element];
  r.eyes=sting*(zapped?.84:.35);
  r.jump=hop*(zapped?17:35);
  r.squash=.21*decay((u-.049)/.033)-.14*hop+.14*decay((u-.337)/.059);
  r.turn=a.sign*((zapped?.148*Math.sin(u*64):-.21*hop)*sting-.19*wind+.24*snap);
  if(odd){
    r.eyes=sting*odd.eyes;r.jump=hop*odd.jump;r.squash-=odd.stretch*sting;
    r.turn=a.sign*(odd.shake*Math.sin(u*odd.rate)*sting-.19*wind+.24*snap);
  }
  r.wave=.51*sting;r.weight=.67*sting+.32*wind;
  if(!a.head)return;
  // Move sideways below the chin before rising. The return reverses
  // that ordering. The seat never moves, even during a song transition.
  const h=a.head;
  const away=ease((u-.37)/.25)*(1-ease((u-1.84)/.256));
  const up=clamp((u-.62)/.39),down=clamp((u-1.49)/.35);
  const lift=ease(up)*(1-ease(down)),swing=bell(up)-bell(down);
  r.x=mix(r.seat.x,h.x,away);
  r.y=mix(r.seat.y,h.y,lift)-12*bell(up)-8*bell(down)+3*decay((u-1.025)/.056);
  r.h=mix(r.seat.h,h.h,away);
  r.weight=Math.max(r.weight,away);
  r.turn+=h.side*(.23*swing-.11*lift);
  r.squash+=.14*decay((u-1.02)/.059)+.17*decay((u-2.084)/.054);
}
function retortRig(r,rig){
  const q=r.retort;
  if(q.a.calm)return;
  const j=q.a.sign>0?1:0,side=q.a.sign,arm=rig.arms[j];
  const strain=q.sting*(q.zapped?.29*Math.sin(q.u*53):.21);
  rig.ears[0]+=strain-.32*q.wind+.23*q.snap;
  rig.ears[1]-=strain+.32*q.wind-.23*q.snap;
  arm.x=mix(arm.x,side*33,q.wind)+side*17*q.snap;
  arm.y=mix(arm.y,-57,q.wind)-8*q.snap;
  arm.a+=side*(.6*q.wind-.74*q.snap);
  rig.arms[1-j].y-=9*q.wind;
}
function guardRetort(c,g){
  if(!g)return;
  c.beginPath();c.rect(-2,-2,364,644);
  c.rect(g.l,g.top,g.r-g.l,g.bottom-g.top);c.clip('evenodd');
}
function tomato(c,x,y,size,angle){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
  c.beginPath();c.moveTo(0,-.68);
  c.bezierCurveTo(-1.16,-1.17,-1.53,.51,-.47,.91);
  c.bezierCurveTo(-.18,1.01,.08,.86,.27,.92);
  c.bezierCurveTo(1.24,.83,1.51,-.99,.43,-.86);
  c.closePath();
  const fruit=c.createRadialGradient(-.31,-.34,.04,0,0,1.13);
  fruit.addColorStop(0,'#ff9f52');fruit.addColorStop(.4,'#ff4929');
  fruit.addColorStop(.78,'#cf1435');fruit.addColorStop(1,'#7b0a27');
  c.fillStyle=fruit;c.fill();c.lineWidth=.14;c.strokeStyle='#641633';c.stroke();
  orb(c,-.43,-.18,.137,'#fff5b4');orb(c,-.55,.065,.066,'#ffcb69');
  c.beginPath();c.moveTo(-.74,-.77);c.lineTo(-.22,-.83);c.lineTo(-.34,-1.17);
  c.lineTo(.05,-.93);c.lineTo(.48,-1.04);c.lineTo(.37,-.81);
  c.lineTo(.77,-.57);c.lineTo(.21,-.6);c.lineTo(.09,-.31);
  c.lineTo(-.16,-.59);c.lineTo(-.58,-.4);c.lineTo(-.4,-.66);c.closePath();
  c.fillStyle='#97d843';c.fill();c.strokeStyle='#355e24';c.lineWidth=.114;c.stroke();
  c.beginPath();c.moveTo(0,-.76);c.quadraticCurveTo(.15,-1.08,.52,-1.23);c.lineWidth=.17;c.stroke();
  c.restore();
}
function retortEffect(c,r){
  const {a,u,helper,fireAt,zapped}=r.retort,odd=ODD[a.element];
  const age=u-fireAt,h=r.h,x=r.X,y=r.Y-.62*h,sign=a.sign;
  c.save();
  try{
    guardRetort(c,a.guard);
    if(a.calm){
      damage(c,r);
      c.globalAlpha*=ease(u/.12)*ease((a.end-u)/.28);
      star(c,x-sign*.41*h,y-.38*h,5.4,.16,odd?odd.calm:zapped?'#78edff':'#ffd352',4);
      morsel(c,a.element,x+sign*.39*h,y+.15*h,5.1,sign*.22);
      return;
    }
    if(!helper)damage(c,r);
    if(!helper&&u<.54){
      const flash=ease(u/.055)*ease((.54-u)/.25);
      light(c,x,y,h*.79,h*.85,odd?odd.glow:zapped?'#4c99ff':'#ff6c15',.39*flash);
      for(let i=0;i<6;i++){
        const ang=i*tau/6+u*.83,dx=Math.cos(ang),dy=Math.sin(ang);
        const d=h*(.38+.24*ease(u/.37));
        const px=x+dx*d,py=y+dy*d;
        c.save();c.globalAlpha*=flash;
        if(odd){
          c.translate(px,py);
          if(a.element==='star'){star(c,0,0,5.6,ang+u*6,'#ff5fae');star(c,0,0,3.7,ang+u*6,'#ffc4e6');}
          else if(a.element==='void'){
            // Pulled out of shape towards the middle.
            c.rotate(ang);const l=11*(1-.6*u);
            c.beginPath();c.moveTo(-l,0);c.quadraticCurveTo(0,-4.2,4.5,0);c.quadraticCurveTo(0,3.2,-l,0);c.closePath();
            c.fillStyle='#5a1fc4';c.fill();orb(c,2.2,0,2.1,'#c58bff');
          }else{
            c.rotate(ang);
            c.beginPath();c.moveTo(-1,-1.7);c.lineTo(10,-.7);c.lineTo(10,.7);c.lineTo(-1,1.7);c.closePath();
            c.fillStyle='#d3162f';c.fill();c.beginPath();c.moveTo(0,-.8);c.lineTo(9,-.2);c.lineTo(9,.2);c.lineTo(0,.8);c.closePath();c.fillStyle='#ff9a5c';c.fill();
          }
        }else if(zapped){
          c.translate(px,py);c.rotate(ang);
          const k=1.5*Math.sin(47*u+i);
          c.beginPath();c.moveTo(-4,0);c.lineTo(2,-2+k);c.lineTo(1,2);c.lineTo(9,k-1);
          c.lineWidth=2.4;c.strokeStyle='#376dff';c.stroke();
          c.lineWidth=1.12;c.strokeStyle='#acffff';c.stroke();
        }else{
          c.translate(px,py-13*u);c.rotate(dx*.44);
          c.beginPath();c.moveTo(-3,1);c.quadraticCurveTo(-2,-4,2,-8);
          c.quadraticCurveTo(.5,-3,3,0);c.quadraticCurveTo(1,5,-3,1);
          c.fillStyle='#f94612';c.fill();orb(c,0,.1,1.71,'#ffe563');
        }
        c.restore();
      }
    }
    if(age<-.18||age>.81)return;
    const start=a.head||r.seat,ox=start.x+sign*.37*start.h,oy=start.y-.53*start.h;
    const v=clamp(age/.43);
    if(age<.43){
      const d=ease((age+.18)/.14);
      const tx=mix(ox,a.targetX,v),ty=mix(oy,a.targetY,v)-(a.head?12:26)*bell(v);
      const radius=(helper?4.3:5.4)*d*(1+.62*v);
      if(radius>.05)morsel(c,a.element,tx,ty,radius,sign*(.2+v*5.2));
    }else{
      const k=clamp((age-.43)/.38),f=ease(k/.42),mess=SPLAT[a.element];
      c.globalAlpha*=ease((1-k)/.68);
      for(let i=0;i<7;i++){
        const dir=i*tau/7+sign*.34,dist=(6+(i%3)*4)*f;
        const px=a.targetX+Math.cos(dir)*dist,py=a.targetY+Math.sin(dir)*dist+8*k*k;
        orb(c,px,py,(1.6+i%3*.85)*(1-.48*k),mess?mess[i%3]:i%3?'#e13028':'#ff8d29');
      }
      star(c,a.targetX,a.targetY,12-5*k,sign*.29,mess?mess[0]:'#ea2d22',7);
      orb(c,a.targetX-1.2,a.targetY-1.6,2.55,mess?mess[1]:'#ffad4f');
    }
  }finally{c.restore();}
}
function cue(p,t,b){
  const s=place(p,t),a=p.action||{},u=t-a.at;
  const r={p,s,seat:s,age:u,kind:a.kind,view:undefined,x:s.x,y:s.y,h:s.h,i:s.i,tilt:s.tilt,lit:s.lit,
    squash:0,bank:0,turn:0,weight:0,wave:0,jump:0,vis:1,hot:false,carried:false,stage:0,clock:t,beat:b,look:p.look};
  const toHand=(x,y,w,from,amp,stretch)=>{
    // The first takeoff goes up. On touchdown the paws lead. A gentle
    // transport delay keeps a noisy hand from snapping a guest side to side.
    r.x=mix(from.x,x,w);
    r.y=mix(from.y,y,w)-amp*bell(w);
    r.h=mix(from.h||s.h,s.h,w);
    r.weight=w;
    r.bank=stretch||0;r.stage=1;
  };
  if(a.kind==='enter'){
    const mouth=a.emerge;
    if(a.awaitingFace){r.vis=0;return r;}
    if(a.big&&!mouth){
      // A new viewer: it bursts in big and in front with its name on, waves, then shrinks into its seat.
      const g=a.big,off=t-a.wave.end,rise=a.again?ease(u/.24):1,fall=1-ease((off-.10)/.35),w=rise*fall,pop=a.again?1:clamp(u/.26),over=1+.16*bell((pop-.45)/.55);
      const grown=ease((rise-.55)/.45)*(1-ease(off/.24));                // from its seat it travels small and grows where it lands
      r.vis=a.again?1:ease(u/.05);r.x=mix(s.x,g.x,w);r.y=mix(s.y,g.y,w)-.34*g.h*bell(u/.34)-.10*g.h*bell(off/.45)-(u>.42&&off<0?.09*g.h*Math.abs(Math.sin((u-.42)*10.1))*ease(-off/.12):0);
      r.h=mix(s.h,g.h,grown)*mix(.45,1,ease(pop))*over;r.squash=.18*decay((u-.36)/.06)+.12*decay((off-.46)/.05);
      r.wave=ease((u-.2)/.15)*ease((.35-off)/.3);r.lit=mix(s.lit,1.14,w);r.stage=w>.06?.9:0;r.faceView=0;r.hot=true;r.star=grown;return r;
    }
    if(mouth&&Number.isFinite(mouth.x+mouth.y+mouth.size)){
      // The face is sampled once on launch. Give the ears clearance
      // below the mouth, swing out into free space, then land feet first.
      const v=clamp(u/.71),v0=ease(v),out=bell(v),side=mouth.x<154?1:mouth.x>206?-1:s.x>=mouth.x?1:-1;
      const room=side>0?324-Math.max(mouth.x,s.x):Math.min(mouth.x,s.x)-36;
      const arc=clamp(room,0,54);
      const grow=ease(v/.56),spring=decay((u-.714)/.051);
      r.emerge=mouth;
      r.vis=ease(u/.08);
      r.h=mix(clamp(mouth.size,8,s.h*.58),s.h,grow)*(1+.18*out);
      r.x=mix(mouth.x,s.x,v0)+side*arc*out;
      const feet=mouth.y+.50*r.h;
      r.y=mix(feet,s.y,v*(.41+.59*v))+.27*r.h*bell(v/.40);
      r.jump=7.7*bell((u-.735)/.166);
      r.stage=u<.75?1:0;r.faceView=0;
      r.squash=-.118*decay((u-.11)/.087)+.173*spring-.056*decay((u-.81)/.062);
      r.turn=side*(.48*bell(v/.61)-.22*bell((v-.39)/.61));
      r.lit=mix(s.lit,1.19,out);
      r.wave=ease((u-.21)/.19)*ease((1.67-u)/.35);
    }else{
      const q=(u-.16)/.49;
      r.vis=ease(u/.23);
      r.jump=-73*(1-ease(u/.29))+30*bell(q)-4.6*decay((u-.703)/.079);
      r.wave=ease((u-.48)/.15)*ease((1.68-u)/.38);
      r.squash=.11*decay((u-.7)/.075)-.05*decay((u-.21)/.069);
    }
    r.hot=true;
  }else if(a.kind==='pinch'||a.kind==='palm'){
    const held=a.kind==='pinch',hop=held&&a.hop||0;
    const w=a.aligned?1:hop?ease((u-.042)/(hop-.042)):ease(u/(held?.115:.365));
    toHand(a.x,a.y,w,a.from,hop?18:held?2:27,w*clamp(-(a.vx||0)/1500,-.23,.23));
    if(hop)r.squash=.10*decay((u-.034)/.026)-.048*bell(w)+.045*decay((u-hop)/.045);
    r.carried=held;
    if(a.from.seated){
      r.seated=a.from.seated*(1-w);
      r.pocket=a.from.pocket*(1-w);r.roll=a.from.roll*(1-w);
    }
    if(held){r.squeeze=(a.squeeze||0)*w;r.eyes=(a.eyes||0)*w;}
    r.lit=mix(r.lit,1.15,w);
    r.echo=(a.echo||0)*w;
    r.reach=(a.reach||0)*w;
    r.wave=held?.26:.72*ease(u/.45);
    if(a.host){
      // The closer paw waves back. Keep the guest at crowd scale while
      // their ears and opposite paw repeat the host's previous beat.
      r.greet=ease((u-.09)/.21)*ease((1.39-u)/.31);
      r.toward=(a.turnTo||0)>0?-1:1;
      r.answer=ease(((a.smile||0)-.25)/.58);
      r.wave=Math.max(r.wave,.68*r.greet,.46*r.answer);
    }
    r.hot=true;
  }else if(a.kind==='perch'){
    const m=a.mount,w=a.aligned?1:ease(u/.205);
    const tuck=m.pocket ? .42*m.h:0;
    // The fabric lip is fixed to the chest. Feet on the brim are fixed to
    // the same pair of projected points as the rolled hat.
    r.x=mix(a.from.x,m.x,w);r.y=mix(a.from.y,m.y+tuck,w)-2.2*bell(w);
    r.h=mix(a.from.h,m.h,w);
    r.weight=(a.from.weight||0)*(1-w);r.bank=(a.from.bank||0)*(1-w);
    r.seated=w;r.roll=m.angle*w;r.pocket=m.pocket?w:0;
    r.lit=1.10;r.tilt=0;r.stage=1;r.faceView=0;r.hot=true;
    r.vis=ease((.215-(t-a.seen))/.078);
    if(a.backAt!=null)r.vis*=ease((t-a.backAt-.035)/.139);
  }else if(a.kind==='drop'){
    const w=ease(u/a.duration),spring=.65*decay((u-a.duration-.025)/.068);
    toHand(a.from.x,a.from.y,1-w,s,a.lob||0,(1-w)*a.bank);
    // An early open can happen mid-hop or while a tiny guest is still
    // partly tucked into the neckline. Unfold from that exact silhouette.
    r.h=mix(a.from.h||s.h,s.h,w);r.weight=(a.from.weight??1)*(1-w);
    if(a.from.seated){
      r.seated=a.from.seated*(1-w);
      r.pocket=a.from.pocket*(1-w);r.roll=a.from.roll*(1-w);
    }
    r.squash=.21*spring;
  }else if(a.kind==='retort'){
    retortPose(r,a,t);
  }else if(a.kind==='faint'){
    // Brief recoil, flop with a dazed pause, then spring back to the same spot.
    const down=ease((u-.12)/.25)*(1-ease((u-.87)/.18)),k=a.calm?.22:1;
    r.stage=1;r.hot=true;
    r.turn=a.sign*k*(1.32*down+.18*Math.sin(27*u)*decay((u-.36)/.18));
    r.jump=k*(hump(.01,.29)*.48+hump(.91,.44)*.84)*s.h;
    r.y+=.20*s.h*down*k;
    r.squash=k*(.31*decay((u-.06)/.055)+.21*decay((u-.41)/.086)+.3*decay((u-.92)/.07)-.1*decay((u-1.1)/.10)+.2*decay((u-1.34)/.053));
    r.eyes=.85*decay((u-.11)/.10);r.wave=hump(.99,.4);
    function hump(start,duration){return bell(clamp((u-start)/duration));}
  }else if(a.kind==='press'){
    // Compress into the floor, release, overshoot and settle.
    const down=ease(u/.093)*ease((.283-u)/.111);
    r.squash=.44*down-.14*decay((u-.30)/.072)+.12*decay((u-.726)/.057);
    r.y-=.18*r.h*down;
    r.stage=1;
    r.jump=50*bell((u-.252)/.46)+8*bell((u-.754)/.184);
    r.wave=bell((u-.27)/.5);r.hot=true;
  }else if(a.kind==='toss'||a.kind==='pop'||a.kind==='beam'||a.kind==='slap'){
    const v=clamp(u/a.duration),warm=ease(u/.09),land=ease((1-v)/.19);
    const spin=a.kind==='slap'?1.15:a.kind==='toss'?1:.7;
    r.x=a.from.x+a.vx*u;r.y=a.from.y+a.vy*u+a.gravity*.5*u*u;
    r.turn=(a.vx<0?-1:1)*tau*v*spin;
    r.weight=mix(a.from.weight||0,1,warm);r.wave=.89*warm;r.hot=true;r.stage=1;
    r.bank=mix(a.from.bank||0,.18*land*(a.vx>0?-1:1),warm);
    r.vis=land;
    if(a.kind==='slap'){
      r.squash=.24*decay((u-.029)/.051)-.11*decay((u-.115)/.066);
      r.eyes=.55*decay((u-.079)/.104);
    }
    if(a.float){
      const f=ease((v-.16)/.2)*ease((.9-v)/.21);
      r.glide=f;
      r.turn=.32*Math.sin(v*tau*1.05)*(a.vx>0?1:-1);
      r.x+=12*f*Math.sin(v*tau);
    }
  }else if(a.kind==='eat'){
    // One: it hangs just under the chin and panics, with the mouth in view.
    // Two: the host has it by the top of its head. The head is drawn out thin
    // between the lips, the scared face and the kicking legs stay in view.
    // Three: it comes flying out big, lands in the front, reels and goes home.
    const n=a.unit||40,scared=clamp(2.05*n,84,114),held=clamp(1.66*n,72,94),lip=a.y-.04*n,skip=a.skip||0;
    const up=ease((u-skip)/Math.min(.24,chewIn-skip-.07)),inn=ease((u-chewIn+.07)/.09),chew=chewing(u);
    r.own=1;r.stage=1;r.hot=true;r.weight=1;r.faceView=0;r.mug='wow';r.bank=(a.from.bank||0)*(1-up);
    if(u<spitAt){
      const shake=up*(1-inn),swing=inn*.32*chew.side;
      r.pinch=ease((u-chewIn+.05)/.07);r.pull=1+r.pinch*(.14+.60*chew.jaw);const drop=held*(.40*r.pull+.06);
      r.turn=swing+.09*Math.sin(u*39)*shake;r.flail=Math.max(up,inn);r.h=mix(mix(a.from.h||s.h,scared,up),held,inn);
      r.x=mix(a.from.x,a.x,up)+2.1*Math.sin(u*47)*shake-drop*Math.sin(swing)*inn;
      r.y=mix(mix(a.from.y,a.y+Math.max(.52*n,21)+1.05*scared,up)-(skip?0:16*bell(up)),lip+.51*held+drop*Math.cos(swing),inn)-2.2*Math.abs(Math.sin(u*31))*shake;
      r.squash=(.16*decay((u-skip-.24)/.05)-.05)*shake+inn*(.16*chew.jaw-.05);r.eyes=.34*shake+.22*inn;
      r.bitten=u>chewIn-.05?lip:null;r.cry=skip?0:ease((u-.16)/.08)*(1-inn);
    }else{
      const to=landing(a,s),dt=u-spitAt,v=clamp(dt/flyOut),left=a.travel+dizzy-dt,side=to.x<a.x?-1:1;
      if(v<1){
        // The body leaves first, the head stretches after it and snaps free of the lips.
        r.x=mix(a.x,to.x,v*v*(3-2*v));r.y=mix(lip+.97*held,to.y,v*(1.45-.45*v));
        r.h=mix(held,clamp((r.y-a.y-.14*n)/1.03,.6*held,to.h),ease(dt/.07));r.bitten=dt<.035?lip:null;if(r.bitten!=null){r.pinch=1;r.pull=Math.max(1,((r.y-lip)/r.h-.57)/.40);}
        r.turn=side*tau*ease((v-.18)/.82);r.squash=-.20*decay((dt-.07)/.06);r.eyes=.5*decay((dt-.10)/.12);r.flail=1;
      }else{
        const d=dt-flyOut,k=ease(left/hopHome),fade=ease((left-hopHome)/.3);
        r.h=mix(s.h,to.h,k);r.x=mix(s.x,to.x,k)+5.5*Math.sin(d*4.3)*fade;r.y=mix(s.y,to.y,k)-18*bell(clamp(1-left/hopHome));
        r.turn=.17*Math.sin(d*8.1)*fade;r.squash=.34*decay((d-.04)/.05)-.13*decay((d-.17)/.06)+.16*decay((left-.02)/.05);
        r.mug=left>.80?'silly':'mad';r.reel=ease(d/.12)*ease((left-hopHome+.10)/.16);r.wave=.45*fade;r.weight=k;
      }
    }
  }
  if(a.from?.squeeze&&(a.kind==='drop'||a.kind==='toss')){
    const rebound=1-ease(u/.135);
    r.squeeze=a.from.squeeze*rebound;
    r.eyes=(a.from.eyes||0)*rebound;
  }
  // Take up the grip gradually while hopping out of the audience or
  // climbing out of the pocket. Ease off it again through the release.
  if(a.host&&a.kind==='pinch')r.grip=r.weight;
  else if(a.from?.grip)r.grip=a.from.grip*(1-ease(u/.105));
  // The prop can't instantly go from a circle to a short pendulum.
  // Evaluate on the pose clock even when this hand has just let go.
  if(r.carried||a.from?.cord){
    const lift=r.carried;
    r.cord=lift?Math.min(r.weight,ease(u/.185)):a.from.cord*(1-ease(u/.232));
    r.cordAt=a.at+(lift?.0925:.116);
  }
  if(!p.action&&p.roomCue)roomPose(r,p.roomCue,t);
  else if(!p.action&&p.replyHelp)retortPose(r,p.replyHelp,t,true);
  if(!p.action&&!p.roomCue&&!p.replyHelp&&(p.antic||p.vibe))root.RVMochiMischief?.pose(r,p,t,b);
  if(r.squeeze)r.squash+=.352*r.squeeze;
  return r;
}
const glows=new Map();
function stamp(key,draw){
  let art=glows.get(key);
  if(!art){
    art=document.createElement('canvas');art.width=art.height=128;
    const g=art.getContext('2d');g.translate(64,64);g.scale(64,64);draw(g);
    glows.set(key,art);
  }
  return art;
}
function light(c,x,y,rx,ry,key,a){
  if(a<=.008)return;
  const img=stamp(key,g=>{
    const d=g.createRadialGradient(0,0,0,0,0,1);
    d.addColorStop(0,key);d.addColorStop(1,key+'00');g.fillStyle=d;g.fillRect(-1,-1,2,2);
  });
  const old=c.globalAlpha;c.globalAlpha=old*clamp(a);
  c.drawImage(img,x-rx,y-ry,rx*2,ry*2);c.globalAlpha=old;
}
function orb(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();}
function star(c,x,y,r,angle,color,points=5) {
  c.save();c.translate(x,y);c.rotate(angle);c.beginPath();
  for(let i=0;i<points*2;i++){
    const a=i*Math.PI/points-Math.PI/2,s=i%2?.39*r:r;
    c.lineTo(s*Math.cos(a),s*Math.sin(a));
  }
  c.closePath();c.fillStyle=color;c.fill();c.restore();
}
function heart(c,x,y,r,color,a,spin){
  c.save();c.translate(x,y);c.rotate(spin);c.scale(.1*r,.1*r);c.globalAlpha*=a;
  c.fillStyle=color;c.beginPath();c.moveTo(0,8);c.bezierCurveTo(-2,6,-11,1,-9,-5);
  c.bezierCurveTo(-8,-10,-3,-11,0,-6);c.bezierCurveTo(3,-11,8,-10,9,-5);
  c.bezierCurveTo(11,1,2,6,0,8);c.fill();c.strokeStyle='#ffcd83';c.lineWidth=.9;c.stroke();
  orb(c,-5,-4.5,1.3,'#fff7df');c.restore();
}
// Small, asymmetric bursts. A fixed seed keeps falling foil coherent across frames.
function spray(c,x,y,t,k=1,lean=0,quiet=false){
  if(t<0||t>.78)return;
  const palette=['#fc4158','#ffaf55','#ffe599','#90ffdb','#ffd7ed'];
  c.save();c.translate(x,y);c.scale(k,k);
  light(c,0,0,35+14*t,26+19*t,'#ffa53c',.53*ease((.34-t)/.32));
  const count=quiet?7:17;
  for(let j=0;j<count;j++){
    const f=frac(j*.61803398+.24),life=.41+.36*f,u=t/life;
    if(u>=1)continue;
    const a=j*2.39996-.34,spread=(1-(1-u)**2);
    const dx=spread*((28+14*f)*Math.cos(a)+lean*24),dy=spread*(23*Math.sin(a)-20-14*f)+u*u*48;
    c.save();c.globalAlpha*=ease((1-u)/.39)*ease(u/.078);
    c.translate(dx,dy);c.rotate(a+u*(2+13*f));c.scale(.64+.36*Math.cos(17*u+a),1);
    if(j%4===0)star(c,0,0,3.1+1.8*f,0,palette[j%5]);
    else{c.fillStyle=palette[j%5];c.fillRect(-.8,-1.85,1.6,4+f*2);}
    c.restore();
  }
  c.restore();
}
// An air puff made of tapered strokes. Always below the lip line.
// No extra names, tags or imitation receipts are drawn on arrival.
function airPuff(c,r,calm){
  const a=r.emerge;
  if(!a||calm||r.age<=0||r.age>.29)return;
  const q=clamp(r.age/.29),s=clamp(a.size,9,20);
  c.save();
  c.translate(a.x,a.y+1);c.globalAlpha=.79*bell(q);
  light(c,0,s*.44,s*.95,s*.64,'#ffae70',.51);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    for(let i=0;i<3;i++){
      const x=s*(.29+(1.12+i*.23)*q),y=s*(.07+.22*i+q*q*.61);
      c.fillStyle=i===1?'#ffb04d':'#fff0d5';c.beginPath();
      c.moveTo(x,y);
      c.quadraticCurveTo(x+s*.56,y+s*(i*.08-.09),x+s*(.79-.1*i),y+1+s*i*.16);
      c.quadraticCurveTo(x+s*.43,y+s*(.12+i*.12),x,y);
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
function cheek(c,a,t){
  const u=t-a.at,m=chewing(u),s=Math.min(a.unit,69);
  // 07 and 15 have a physical cheek volume. Reserve painted accents
  // for actors without that control.
  if(!a.sculpted&&(m.active>.01||m.push>.01)){
    c.save();c.globalAlpha=clamp(m.active+m.push);
    c.translate(a.x,a.y);c.rotate(a.roll||0);
    for(const j of [-1,1]){
      const side=1+j*.17*m.side;
      c.save();
      c.translate(s*j*(.49+.055*m.puff),-s*(.035+.024*m.side*j));
      c.rotate(.25*j);
      c.scale(s*.19*side*(.79+.4*m.puff),s*.135*side*(.88+.45*m.puff));
      light(c,0,0,1.36,1.31,'#fb2e61',.72);light(c,-.22,-.30,.52,.40,'#ffd9cb',.55);
      c.restore();
    }
    c.restore();
  }
}
// A short, friendly party wand with a chrome bell and a small enamel star.
function popper(c,t,f){
  if(!f)return;
  const dt=t-f.at,v=f.fired?clamp(dt/.2):0;
  const k=f.fired?ease((.38-dt)/.24):ease((.22-dt)/.13);
  if(k<.01)return;
  const angle=Math.atan2(f.dy,f.dx),kick=2.6*decay((dt-.08)/.045)*Number(!!f.fired);
  c.save();c.globalAlpha=k;c.translate(f.x,f.y);c.rotate(angle);c.translate(-kick,0);
  const bell=c.createLinearGradient(0,-8,0,8);
  for(const [s,col] of [[0,'#56182d'],[.17,'#ff829a'],[.4,'#e7265c'],[.68,'#ae132c'],[1,'#410f14']])bell.addColorStop(s,col);
  const chrome=c.createLinearGradient(0,-8,0,8);
  for(const [s,col] of [[0,'#6f481d'],[.19,'#fff9db'],[.5,'#f7bc53'],[.56,'#a45322'],[.87,'#ffdd93'],[1,'#693916']])chrome.addColorStop(s,col);
  c.lineWidth=1.1;c.strokeStyle='#2c0c16';
  c.fillStyle=chrome;c.beginPath();c.roundRect(-10,-2.85,18,5.7,2.4);c.fill();c.stroke();
  c.fillStyle=bell;c.beginPath();c.moveTo(3.8,-4);c.lineTo(19,-8);c.lineTo(19,8);c.lineTo(3.8,4);
  c.closePath();c.fill();c.stroke();
  c.fillStyle=chrome;c.beginPath();c.ellipse(19,0,3.3,8.55,0,0,tau);c.fill();c.stroke();
  c.fillStyle='#460b28';c.beginPath();c.ellipse(19.9,0,1.9,6.7,0,0,tau);c.fill();
  star(c,7,0,5.6,.3,'#fff1ad');
  light(c,21,0,14,13,'#ffb642',.6+.2*Math.sin(t*8));
  c.restore();
  if(f.fired&&v<1){
    const x=mix(f.x+f.dx*21,f.hitX,v),y=mix(f.y+f.dy*21,f.hitY,v);
    c.save();c.globalAlpha=ease((1-v)/.15);
    for(let j=0;j<4;j++){
      const d=6+j*4;
      star(c,x-f.dx*d,y-f.dy*d,4.3-j*.96,j+v*6,['#ffe5a3','#f84160','#fffacf','#f6b555'][j],4);
    }
    light(c,x,y,18,18,'#ffaf43',.76);
    star(c,x,y,10,dt*12,'#ffc043');star(c,x,y,6.8,dt*12,'#fff5b1');
    c.restore();
  }
}
// Retain the real ear, blink, paw and music motion, but settle the points of
// contact. A tap raises the outside paw without lifting the guest off the brim.
function settle(rig,r,t){
  const k=r.seated,tuck=r.pocket,beat=Math.sin(tau*r.beat+r.i*.62);
  const nod=1.52*decay((r.age-.205)/.076);
  rig.lean*=1-.66*k;
  rig.torsoSide*=1-.59*k;rig.dx=rig.torsoSide*r.h*.01;
  rig.rise=mix(rig.rise,rig.rise*.39-nod,k);
  rig.lift=rig.rise*r.h*.01;
  for(let j=0;j<2;j++){
    const side=j?1:-1,f=rig.feet[j],a=rig.arms[j];
    f.x=mix(f.x,side*14,k);f.y=mix(f.y,-6,k);f.a*=1-k;
    rig.ears[j]+=side*k*(.044*beat-.034*nod);
    if(tuck){
      const wave=j?r.tap*(.75+.25*Math.sin(t*12)):0;
      a.x=mix(a.x,side*(17.6+7*wave),tuck);
      a.y=mix(a.y,-41.4+rig.rise-10*wave,tuck);
      a.a=mix(a.a,-side*(.15+.45*wave),tuck);
      a.z=mix(a.z,1.07,tuck);
    }
  }
}
function seamGuide(c,m){
  if(!m||m.amount<.005)return;
  c.save();c.globalAlpha=m.amount*(.7+.26*m.ready);
  c.translate(m.x,m.y);c.rotate(m.angle);
  const w=m.h*.52+Math.min(3.5,m.h*.07),flourish=Math.min(2.6+1.1*m.ready,m.h*.13);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(w,0);
    c.beginPath();c.moveTo(-6,1.2);c.quadraticCurveTo(0,1.5,0,-5.5);
    c.strokeStyle='#43111d';c.lineWidth=3.2;c.stroke();
    c.strokeStyle=m.ready>.62?'#fff4bf':'#edb774';c.lineWidth=1.45;c.stroke();
    star(c,0,-7.7,flourish,.02,'#ffda8e',4);c.restore();
  }
  c.restore();
}
function adjust(rig,r,t){
  const a=r.p.action;
  root.MochiLook?.adjust?.(rig,r.look,t);
  if(r.room)roomRig(rig,r);
  if(r.retort)retortRig(r,rig);
  if(!a){if(r.own)root.RVMochiMischief?.rig(rig,r);return;}
  if(r.kind==='press'){
    for(let j=0;j<2;j++){
      const dir=j?1:-1;
      rig.ears[j]-=dir*(.43*r.squash+.18*r.wave);
      rig.arms[j].x+=dir*(13*r.squash+7*r.wave);
      rig.arms[j].y-=11*r.wave;
    }
  }
  if(r.flail)for(let j=0;j<2;j++){
    // Everything that can move is moving. Held by the head, the paws stay at its cheeks, well under the host's lip.
    const up=1-(r.pinch||0),side=j?1:-1,f=rig.feet[j],paw=rig.arms[j],w=r.flail,k=Math.max(0,Math.sin(r.age*24+j*Math.PI)),q=Math.sin(r.age*29+j*2.2);
    f.y-=13*k*w;f.x+=side*(3+7*k)*w;f.a+=side*.6*k*w;
    paw.x=mix(paw.x,side*(27+4*up+4*q),w);paw.y=mix(paw.y,-50-8*up-(8+3*up)*q,w);paw.a=mix(paw.a,side*(.5+.3*q),w);rig.ears[j]-=side*(.28+.16*q)*w;
  }
  if(!r.weight)return;
  const w=r.weight,echo=r.echo||0,dx=r.bank-.21*echo;
  const carried=r.kind==='pinch',onPalm=r.kind==='palm',glide=r.glide||0;
  rig.lean+=dx;
  const swing=Math.sin(r.age*7.19+r.i*.8);
  for(let j=0;j<2;j++){
    const side=j?1:-1,f=rig.feet[j],paw=rig.arms[j];
    rig.ears[j]+=.29*dx-side*(glide*.88+.12*w*(1+.3*side*swing)+.098*(r.reach||0));
    f.x+=side*glide*6-19*dx+(onPalm?0:3*w*swing);
    f.a+=.8*dx+side*.3*w*swing;
    if(!onPalm)f.y+=4*w*side*swing;
    if(carried||onPalm){
      paw.x+=side*(4.2+3.9*swing)*w+echo*10;
      paw.y-=(side*echo*12+(r.reach||0)*9)*w;
      if(r.squeeze){
        const squish=r.squeeze;
        rig.ears[j]-=side*(.46*squish-.15*(r.eyes||0));
        f.x+=side*7.3*squish;f.y-=4*squish;f.a+=side*.62*squish;
        paw.x+=side*4.7*squish;paw.y-=12*squish;paw.a+=side*.42*squish;
      }
      if(a.host&&carried){
        const hello=(r.greet||0)*w,joy=(r.answer||0)*w;
        rig.ears[j]-=side*(.15*joy+.07*hello*Math.sin(r.age*12));
        if(side===r.toward){
          paw.x+=side*hello*(6+5*Math.cos(r.age*16));
          paw.y-=hello*(14+3*Math.sin(r.age*16))+joy*4;
        }
      }
      if(carried&&Object.hasOwn(root.MochiLook?.pairs||{},r.look?.prop)){
        paw.y+=7*w;paw.x+=side*4.3*w;
      }
    }else{
      paw.x+=side*(10+9*glide)*w;
      paw.y-=w*(15+9*side*swing+8*glide);
    }
  }
}
function tagFont(pt){return '700 '+pt+'px "Segoe UI",Arial,sans-serif';}
const segment=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function fit(c,name,limit){
  if(c.measureText(name).width<=limit)return name;
  const split=segment?Array.from(segment.segment(name),a=>a.segment):Array.from(name);
  while(split.length>1&&c.measureText(split.join('')+'…').width>limit)split.pop();
  return split.join('')+'…';
}
let names=null;                                            // the one name sheet of this room, a row for each guest
function tags(c,people){
  // Compute once per roster change. Preserve every tag and keep the expensive
  // text measurements out of the dance loop. Full name returns on interaction.
  const sorted=people.slice().sort((a,b)=>a.seat.top-b.seat.top||a.i-b.i),boxes=[];
  const cap=people.length<=4?79:people.length<=12?66:64;
  // A name that is already up stays where it is. Only a new name, or one that a new head now covers, looks for a place,
  // so one more guest in a full room costs one name and not thirty.
  const key=p=>p.name+cap+'|'+p.seat.x+','+p.seat.y+','+p.seat.h+'|'+(p.look?.head||'')+(p.look?.species||''),fresh=sorted.filter(p=>p.tag?.key!==key(p)),keep=new Set();
  for(const p of sorted){
    const q=p.tag;if(!q||q.key!==key(p))continue;const y=p.seat.top+q.dy,x=p.seat.x+q.dx;
    if(fresh.some(o=>o!==p&&Math.abs(y-4-(o.seat.y-.66*o.seat.h))<o.seat.h*.135+4&&Math.abs(x-o.seat.x)<q.w*.5+o.seat.h*.21))continue;
    keep.add(p);boxes.push({x,y,w:q.w});
  }
  for(const p of sorted){
    if(keep.has(p))continue;
    const s=p.seat,pts=people.length<=4?10.8:10.1;
    // Reserve the actual crown/antenna height before routing names around
    // neighbors. The seat and hit target remain anchored to the rabbit.
    const top=s.top-s.h*(root.MochiLook?.hatRise?.(p.look?.head,p.look?.species)||0);
    // A name is measured once, not at every arrival.
    const old=p.tag?.of===p.name+cap?p.tag:null;let short=old?.short,w=old?.w;
    if(!old){c.font=tagFont(pts);short=fit(c,p.name,cap);w=c.measureText(short).width;}
    // Only what is close enough to touch this name at all.
    const byName=boxes.filter(b=>Math.abs(b.y-top)<32&&Math.abs(b.x-s.x)<(w+b.w)*.5+60),byHead=[];
    for(const q of sorted){const d=q.seat;if(q!==p&&Math.abs(top-4-(d.y-.66*d.h))<d.h*.135+26&&Math.abs(s.x-d.x)<w*.5+d.h*.21+60)byHead.push([d.x,d.y-.66*d.h,w*.5+d.h*.21,d.h*.135+4]);}
    const score=(x,y,most)=>{
      const cost=(x-s.x)**2*.7+(y-top+3.3)**2;if(cost>=most)return cost;   // already farther off than the best place
      let penalty=0;
      for(const b of byName){
        const overX=(w+b.w)*.5+2.5-Math.abs(x-b.x),overY=10.8-Math.abs(y-b.y);
        if(overX>0&&overY>0)penalty+=overX*overY*46;
      }
      for(const d of byHead)if(Math.abs(y-4-d[1])<d[3]&&Math.abs(x-d[0])<d[2])penalty+=285;
      return cost+penalty;
    };
    let best;
    for(const dx of [0,-3,3,-6,6,-10,10])for(const dy of [0,-3,-7,-11,2,-15]){
      const x=clamp(s.x+dx,w*.5+3,357-w*.5),y=top-3.3+dy,cost=score(x,y,best?best.cost:Infinity);
      if(!best||cost<best.cost)best={x,y,w,cost};
    }
    boxes.push(best);
    let {title,titleW,hello}=old||{};
    if(!old){c.font=tagFont(12.8);title=fit(c,p.name,170);const greeting='Hi, '+title+'!';titleW=c.measureText(title).width+26;hello={title:greeting,titleW:c.measureText(greeting).width+26};}
    p.tag={key:key(p),sheet:old&&p.tag.pts===pts?p.tag.sheet:null,atlas:p.tag?.atlas,row:p.tag?.row,of:p.name+cap,dx:best.x-s.x,dy:best.y-s.top,short,w,pts,on:p.tag?.on,at:p.tag?.at,act:p.tag?.act,title,titleW,hello};
  }
  // Stamp quiet labels once at the live surface's native resolution. One
  // room-local atlas is freed with the roster. Active, high-resolution and
  // editorial captions retain actual type at the current scale.
  if(!people.length)names=null;
  if(people.length&&c.canvas.width===720&&root.document){
    let whole=!names||names.height<36*people.length;
    if(whole){names=document.createElement('canvas');names.width=180;names.height=36*Math.max(30,people.length);}
    const atlas=names,g=atlas.getContext('2d');if(!g)return;
    // Rows of guests who are still here stay as they are.
    const used=new Set();for(const p of people)if(p.tag.sheet===atlas&&!used.has(p.tag.row))used.add(p.tag.row);else p.tag.sheet=null;
    let free=0;
    g.setTransform(2,0,0,2,0,0);g.lineJoin='round';g.lineWidth=2.9;
    g.strokeStyle='#160907';g.textBaseline='bottom';g.textAlign='center';
    for(let i=0;i<people.length;i++){
      const p=people[i],q=p.tag;if(q.sheet===atlas)continue;
      while(used.has(free))free+=36;used.add(free);q.atlas=q.sheet=atlas;q.row=free;g.clearRect(0,free/2,90,18);
      g.font=tagFont(q.pts);g.fillStyle=p.seat.i%5===0?'#ffdfa6':'#fff9f2';
      g.strokeText(q.short,45,q.row/2+14);g.fillText(q.short,45,q.row/2+14);
    }
  }
}
let covers=null;
const inHand=r=>r.kind==='pinch'||r.kind==='palm';
// Away from its seat in an act of its own, or in the host's mouth.
const busy=r=>!!r.antic||r.kind==='eat';
// In a full room only this many names are up: the newest, the ones in an act and the viewers who just wrote.
const NAMES=6;let round=-1;
// Which names fit into this frame. The one being touched comes first, then
// guests in an act from the front, then the seated ones. A name that would sit
// on a big guest or on another name fades out, and back in once there is room.
const unnamed=r=>busy(r)&&!r.p.tag.atlas||r.antic&&(r.antic.kind==='pop'||r.antic.kind==='spit'&&r.act<1.26)||r.bitten!=null;
// How far two names are apart in e seconds from now, below 0 when they touch.
const near=(a,b,e)=>Math.max(Math.abs(a.x-b.x+(a.vx-b.vx)*e)-(a.w+b.w)*.5,Math.abs(a.y-b.y+(a.vy-b.vy)*e)-9-(a.tall||0)-(b.tall||0));
function labels(states,t){
  const few=states.length>12;let up=null;
  if(few){
    for(const r of states)if(r.antic)r.p.nameAt=t;
    // First whoever just came in, wrote or acts. The other places go round the room, newest first, a new group every few seconds.
    const all=states.map(r=>r.p).sort((a,b)=>(b.cameAt??0)-(a.cameAt??0)||a.i-b.i),now=all.filter(p=>t-(p.nameAt??-1e9)<4).sort((a,b)=>b.nameAt-a.nameAt||a.i-b.i).slice(0,NAMES);
    // Whoever could not be read for the longest time is next. One that found no free spot this time does not block the others.
    const now4=Math.floor(t/4);if(now4!==round){round=now4;for(const p of all)p.due=Math.max(p.readAt??-1e9,(p.triedAt??-1e9)-12);}
    up=new Set(now);for(const p of all.slice().sort((a,b)=>(a.due??-1e9)-(b.due??-1e9))){if(up.size>=NAMES)break;up.add(p);p.triedAt=t;}
  }
  const any=few||states.some(r=>busy(r)||r.star||r.p.tag?.act),kept=[];
  // The big one in front wears a large name of its own. The others make room for it.
  for(const r of states)if(r.star>.04&&r.p.tag)kept.push({q:r.p.tag,x:r.X,y:r.Y+.02*r.h+5,w:r.p.tag.titleW-8,k:2,vx:0,vy:0,tall:7});
  const turn=states.map((_,i)=>i).reverse();if(few)turn.sort((a,b)=>(states[b].p.nameAt??-1e9)-(states[a].p.nameAt??-1e9)||(states[a].p.due??-1e9)-(states[b].p.due??-1e9)||b-a);   // full room: the newest name first
  if(any)for(let k=2;k>=0;k--)for(const i of turn){
    const r=states[i],q=r.p.tag;if(q&&r.star>.04){q.want=false;q.spot=null;continue;}if(!q||r.kind==='perch'||(r.main||r.tap>.11?2:q.act?1:0)!==k)continue;
    let y;const e=q.w*.5+5,x=clamp(q.act?r.X:r.seat.x+q.dx,e,360-e);y=q.act?r.y-.14*r.h+6:r.seat.top+q.dy;
    // Once gone it needs a little more room to come back, so it never flickers.
    // In full flight a name cannot be read. Seat names were laid out together and never hide each other.
    const more=q.on<.5?3:0,fast=q.act&&(q.v||0)>(q.on<.5?120:190);
    // From over the head to the belly and back: it fades out in one place and in at the other.
    // The same while the guest turns over in a jump.
    let ok=(!few||k===2||up.has(r.p))&&!unnamed(r)&&!fast&&q.act===busy(r)&&(k===2||!r.p.hit?.under||t-(r.p.waitAt??-9)<.15)&&!(q.act&&Math.abs(Math.sin((r.turn||0)*.5))>.33);
    // Still waiting for its turn at the door, and somebody big stands before it: its name goes up over that one's head.
    let up1=0;if(ok&&!q.act&&t-(r.p.waitAt??-9)<.15){
      const b=covers.find(b=>b!==r&&Math.abs(x-b.X)<.40*b.h+q.w*.5+3&&y>b.Y-1.06*b.h-3&&y-11<b.Y+3);
      if(b){up1=Math.max(0,y-(b.Y-1.12*b.h-4));for(let n=0;n<4&&kept.some(o=>Math.abs(o.x-x)<(o.w+q.w)*.5+3&&Math.abs(o.y-(y-up1))<12+(o.tall||0));n++)up1+=12.5;y-=up1;}
    }
    q.lift=up1;
    for(const b of covers)if(ok&&b!==r&&(!q.act||states.indexOf(b)>i)&&
      Math.abs(x-b.X)<.40*b.h+q.w*(q.act?.4:.5)+more&&y>b.Y-1.06*b.h-more&&y-11<b.Y+more)ok=k===2;
    // Two names on their way to each other: one gives way before they meet.
    const n={q,x,y,w:q.w,k,vx:q.act&&q.vx||0,vy:q.act&&q.vy||0};
    for(const o of kept)if(ok&&(few||k||o.k)&&(near(n,o,0)<2+more||near(n,o,.05)<2||near(n,o,.10)<2))ok=false;
    q.want=ok;q.spot=n;if(ok)kept.push(n);
  }
  for(const r of states){
    const q=r.p.tag;if(!q)continue;const d=clamp(t-(q.at??t),0,.1),on=q.on??1;
    if(d>0){const w=Math.min(1,d/.12),vx=(r.X-q.x)/d||0,vy=(r.y-q.y)/d||0;q.v=mix(q.v||0,Math.hypot(vx,vy),w);q.vx=mix(q.vx||0,vx,w);q.vy=mix(q.vy||0,vy,w);}
    if(q.on>.9&&!r.star)r.p.readAt=t;
    q.at=t;q.x=r.X;q.y=r.y;q.on=clamp(on+clamp((any&&!q.want?0:1)-on,-d/.06,d/.20));
    // On its way out, but already over a name that can be read: gone at once.
    if(any&&!q.want&&q.spot&&kept.some(o=>(q.act||o.k)&&o.q.on>.25&&near(q.spot,o,0)<0))q.on=0;
    if(q.act==null||q.on<.02)q.act=busy(r);
    if(r.star>.04)q.on=0;
    // It has left its seat for an act: the old name does not stay behind on somebody else.
    if(!q.act&&busy(r)&&Math.hypot(r.X-r.seat.x,r.y-r.seat.y)+Math.abs(r.h-r.seat.h)>10)q.on=0;
  }
}
// The host's real upper lip lies over a bitten head: the crowd is drawn only
// below this line, which sags a little in the middle and follows a tilted head.
let gum=null;
function hang(c,r,draw){
  // The guest is drawn upright on its own small canvas and laid down again in
  // thin slices, narrow at the lips and full width from the cheeks down.
  const h=r.h,k=clamp((c.canvas?.width||720)/360,1,3),w=2.3*h,up=1.44*h,tall=1.76*h,n=r.p.action?.unit||40;
  gum??=document.createElement('canvas');
  if(!(gum.width>=w*k&&gum.height>=tall*k)){gum.width=Math.ceil(w*k);gum.height=Math.ceil(tall*k);}
  const g=gum.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,gum.width,gum.height);
  g.setTransform(k,0,0,k,k*(.5*w-r.x),k*(up-r.y));g.imageSmoothingEnabled=true;draw(g);
  const drop=h*(.40*r.pull+.06),tip=mix(1,clamp(.40*n/(.5*h),.28,.62),r.pinch),N=18;
  c.translate(r.x+drop*Math.sin(r.turn),r.y-.51*h-drop*Math.cos(r.turn));c.rotate(r.turn);c.scale(1+.6*r.squash,1-r.squash);
  const slice=(v,len,y,tall,f)=>c.drawImage(gum,0,k*(up-v*h),k*w,k*len*h,-.5*w*f,y,w*f,tall);
  const step=.40/N,down=step*h*r.pull;
  for(let i=0;i<N;i++)slice(.97-i*step,step,i*down,down+.4,mix(tip,1,ease((i+.5)/N)));
  slice(.57,.57+.32,N*down,.89*h,1);
}
function underLip(c,a,y){
  const n=a.unit||40,w=.85*n;c.translate(a.x,y);c.rotate(a.roll||0);c.beginPath();
  c.moveTo(-400,-.10*n);c.lineTo(-w,-.10*n);c.quadraticCurveTo(0,.16*n,w,-.10*n);c.lineTo(400,-.10*n);c.lineTo(400,600);c.lineTo(-400,600);c.closePath();
  c.rotate(-(a.roll||0));c.translate(-a.x,-y);c.clip();
}
// The name on a big one: on its feet, in front of everybody.
function starName(c,r){
  const q=r.p.tag,k=ease((r.star||0)/.35)*r.vis;if(!q||k<.02||!Number.isFinite(r.X+r.Y))return;
  const w=q.titleW-8,x=clamp(r.X,w*.5+5,355-w*.5),y=Math.min(626,r.Y+.02*r.h);
  c.save();c.globalAlpha=k;c.beginPath();c.roundRect(x-w*.5,y-10.5,w,21,7);c.fillStyle='#210e13f5';c.strokeStyle='#ffd180';c.lineWidth=1.2;c.fill();c.stroke();
  c.font=tagFont(12.8);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff7e8';c.fillText(q.title,x,y+.4);c.restore();
}
function tag(c,r,perch){
  if(r.kind==='perch'||r.star>.04)return;
  const q=r.p.tag;if(!q||r.vis<.1||q.on<.02)return;
  const hot=r.tap>.11,bold=(r.main||r.near)&&!hot,large=hot||bold;
  const floor=r.seat.top+q.dy;
  // The name stays in its reserved seat while the guests stack up.
  // This also leaves space for cheering tags when the front row fires.
  // A guest in the middle of its own act wears its name low on its
  // belly, so the viewer can find it. No name ever sits on anybody's face.
  if(q.act){
    if(!Number.isFinite(r.X+r.Y)||!q.atlas||unnamed(r))return;
    const w=q.w*.5+5;c.save();c.globalAlpha=r.vis*(q.on??1);
    c.drawImage(q.atlas,0,q.row,180,36,Math.round(clamp(r.X,w,360-w)*2)/2-45,Math.round((r.y-(.14+(r.jump||0)*.01)*r.h)*2)/2-8,90,18);c.restore();return;
  }
  const flying=r.stage&&!r.room&&!r.panic&&r.kind!=='drop';
  if(flying&&(inHand(r)||r.kind==='slap'||r.y<r.seat.y-r.h*.47))return;
  // A guest that dances in its seat sways under a name that keeps its place, or neighbors' names would cross.
  const x=clamp(((r.room||r.panic||!r.kind)?r.seat.x:r.x)+q.dx,q.w*.5+4,356-q.w*.5);
  const lift=r.kind==='enter'?ease((1.32-r.age)/.38):r.tap;
  const y=floor-(q.lift||0)+(r.panicTag||0)-Math.max(0,r.lift)*lift-(hot&&r.look?.head&&r.look.head!=='none'?r.tap*3:0);
  // At close camera zoom the pocket can dip into the top row. Keep a
  // neighboring name out of the seated guest's eyes, without moving a seat.
  if(perch&&Math.abs(x-perch.x)<q.w*.5+perch.h*.47&&Math.abs(y-5-perch.y)<perch.h*.28+5)return;
  c.save();c.globalAlpha=r.vis*(q.on??1);
  c.textAlign='center';c.textBaseline='bottom';
  c.font=tagFont(bold?q.pts+.91:hot?q.pts+.43:q.pts);
  if(large){
    const w=Math.max(24,q.w+9);
    c.fillStyle=hot?'#b31431':'#ffd08a';c.strokeStyle=hot?'#ffd2a2':'#5d2b10';c.lineWidth=.93;
    c.beginPath();c.roundRect(x-w*.5,y-12.6,w,14.8,4);c.fill();c.stroke();
    c.fillStyle=hot?'#fff9ef':'#2b130b';c.fillText(q.short,x,y+.66);
  }else if(q.atlas){
    c.drawImage(q.atlas,0,q.row,180,36,Math.round(x*2)/2-45,Math.round(y*2)/2-14,90,18);
  }else{
    c.lineWidth=2.9;c.strokeStyle='#160907';c.strokeText(q.short,x,y);
    c.fillStyle=r.i%5===0?'#ffdfa6':'#fff9f2';c.fillText(q.short,x,y);
  }
  c.restore();
}
// The name of a Mochi in the hand stays beside it: over its head, or a little to the side, or under its feet. It never
// covers the host's eyes and mouth or the Mochi itself, and it never jumps to the far side of the picture.
function heldName(r,q,face,edge,right,t){
  const x=clamp(r.x,edge,right),top=r.y-r.h-22,over=clamp(top,115,390),under=r.y+27,half=q.titleW*.5;
  const chin=face?face.y+face.unit*.7+15:0,side=face?face.x+(r.x<face.x?-1:1)*(half+face.unit+2):x;
  const clear=(px,py,give)=>(py<r.y-r.h-9+give||py>r.y+12||Math.abs(px-r.x)>half+.5*r.h)&&
    !(face&&Math.abs(face.x-px)<half+face.unit-give&&py>face.y-face.unit*1.54-12+give&&py<chin-3-give);
  const near=side>=edge&&side<=right&&Math.abs(side-r.x)<half+.6*r.h;
  const places=[[x,over],[x,Math.min(top,Math.max(390,chin))],near&&[side,over],[x,under],near&&[side,under],[x,Math.max(chin,under)]];
  const m=r.p.tag,o=m.held&&t-m.held.t<.3&&t>=m.held.t?m.held:null;
  let i=o&&o.i<5&&places[o.i]&&clear(...places[o.i],7)?o.i:places.findIndex(s=>s&&clear(s[0],s[1],0));if(i<0)i=5;
  const dx=places[i][0]-r.x,dy=places[i][1]-r.y,k=o?1-Math.exp(-(t-o.t)/.055):1;
  const at=m.held={i,t,dx:o?o.dx+(dx-o.dx)*k:dx,dy:o?o.dy+(dy-o.dy)*k:dy};
  if(o&&!clear(r.x+at.dx,r.y+at.dy,7)){at.dx=dx;at.dy=dy;}               // it glides to its new place, but never across a face
  return {x:clamp(r.x+at.dx,edge,right),y:r.y+at.dy,over:i<3};
}
function nameplate(c,r,focus,t,face){
  const tag=r.p.tag;
  const q=focus.greeting&&t-focus.at<2.6?tag?.hello:tag;
  if(!q)return;
  const glow=ease((t-focus.at)/.12)*ease((focus.until-t)/.19);
  if(glow<.01)return;
  const stack=inHand(r)||r.y<r.seat.y-23,anchor=stack?r.y-r.h-3:r.seat.top-17;
  const edge=18+q.titleW*.5,right=303-q.titleW*.5;
  const follows=stack&&(r.kind==='pinch'||r.kind==='palm');
  const held=follows?heldName(r,q,face,edge,right,t):null;
  let tx=held?held.x:clamp(r.seat.x,edge,right);
  let ty=held?held.y:clamp(390,360,r.seat.top-25),lead=held?held.over:!stack&&r.kind!=='slap'&&r.vis>.78;   // no line to a place that is empty right now
  if(r.kind==='perch'){
    const m=r.p.action?.mount;
    if(!m||r.vis<.78||r.seated<.91||!Number.isFinite(m.titleFloor)||m.titleFloor>391)return;
    tx=clamp(m.x,edge,right);ty=Math.max(112,m.titleFloor);lead=false;
  }else if(!held&&face&&Math.abs(face.x-tx)<q.titleW*.5+face.unit&&ty>face.y-face.unit*1.54-12&&ty<face.y+face.unit*.7+12){
    const under=face.y+face.unit*.7+15;
    if(under<=r.seat.top-23)ty=under;
    else{
      // Preserve the host's mouth and eyes even if the head is unusually low.
      if(edge+q.titleW*.5<face.x-face.unit*.96)tx=edge;
      else if(right-q.titleW*.5>face.x+face.unit*.96)tx=right;
      else ty=clamp(face.y-face.unit*1.93-16,107,ty);
      lead=false;
    }
  }
  c.save();c.globalAlpha=glow;
  if(lead&&anchor>ty+13){
    const sx=clamp(r.x,tx-q.titleW*.36,tx+q.titleW*.36);
    c.strokeStyle='rgba(255,206,120,.72)';c.lineWidth=1.06;c.beginPath();c.moveTo(sx,ty+10);
    c.bezierCurveTo(sx,ty+27,r.x,anchor-18,r.x,anchor);c.stroke();orb(c,r.x,anchor,2,'#ffdb99');
  }
  c.fillStyle='#210e13f5';c.strokeStyle='#ffd180';c.lineWidth=1.05;
  c.beginPath();c.roundRect(tx-q.titleW*.5,ty-11.5,q.titleW,23,7);c.fill();c.stroke();
  heart(c,tx-q.titleW*.5+11.8,ty,5.4,'#fb3253',1,.05);
  c.font=tagFont(12.8);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff7e8';
  c.fillText(q.title,tx+7,ty+.25);c.restore();
}
// A single warm crescent sits under the chosen guest's feet. Its thin
// outline stays legible even where a nearer row covers the back row.
function invitationMark(c,r,aim){
  if(!aim||r.stage||r.p!==aim.p||r.vis<.78||aim.amount<.01)return;
  const x=r.x,y=Math.min(630,r.y-2),w=Math.min(24,.42*r.h)*(1-.11*aim.closing);
  c.save();
  c.globalAlpha=.92*aim.amount*r.vis;
  c.beginPath();c.ellipse(x,y,w,w*.247,0,.15,Math.PI-.15);
  c.strokeStyle='#361921';c.lineWidth=3.15;c.stroke();
  c.strokeStyle='#ffcf77';c.lineWidth=1.32+.36*aim.closing;c.stroke();
  star(c,x,y+w*.247,2.34+aim.closing*1.15,0,'#fff1c9',4);
  c.restore();
}
// Only the dedicated audience surface is composited here. A guest passing
// over the fitted host's eyes slips behind them without deflecting the
// hand target or the flight path. The shared mask has no fitted eye plane.
function clearEyes(c,face){
  const eyes=face?.eyes,s=face?.eyeScale;
  if(!eyes||!(s>0)||!Number.isFinite(s+eyes.x+eyes.y+face.roll))return;
  const img=stamp('fitted-eyes',g=>{
    const a=g.createRadialGradient(0,0,0,0,0,1);
    a.addColorStop(0,'#000');a.addColorStop(.73,'#000');a.addColorStop(1,'#0000');
    g.fillStyle=a;g.fillRect(-1,-1,2,2);
  });
  c.save();c.translate(eyes.x,eyes.y);c.rotate(face.roll);
  c.globalCompositeOperation='destination-out';
  const w=1.12*Math.max(s,face.eyeWide||0);c.drawImage(img,-w,-.43*s,2*w,.86*s);c.restore();
}
// Stained glass on 07, blue enamel and brass on 15. Draw in the plane
// of the passing light, behind the crowd. The landing uses the guest's
// own response, so release never leaves an extra flash over their face.
function indexLight(c,a,t,calm){
  if(!a)return;
  const age=t-a.at,flight=a.travel,end=flight+.157;
  if(age<0||age>=end||!(a.distance>0))return;
  const front=clamp(age/flight),out=clamp((age-flight)/(end-flight));
  const reach=a.distance*(front*(1.27-.27*front)),tail=reach*ease(out);
  const span=reach-tail,amp=(1-ease(out))*(calm?.82:1),s=a.rose?-1:1;
  if(span<.1||amp<.01)return;
  c.save();
  c.translate(a.x,a.y);c.rotate(Math.atan2(a.dy,a.dx));
  c.globalAlpha*=amp;
  const edge=a.rose?'#ff356f':'#20cfdd',rim=a.rose?'#ffacde':'#84faff';
  const gold=a.rose?'#ffdba6':'#ffad49';
  const flare=1-ease(age/.153);
  light(c,0,0,16,13,edge,.69*flare);
  if(flare>.02)star(c,0,0,6.4*flare,age*4*s,'#fff6cd',4);
  light(c,reach,0,Math.min(31,span*.7),14,edge,.72);
  light(c,tail+span*.55,0,span*.59,6.5,edge,.46);
  const row=c.createLinearGradient(tail,0,reach,0);
  row.addColorStop(0,edge+'00');row.addColorStop(.42,edge+'ad');
  row.addColorStop(.87,rim);row.addColorStop(1,'#fff5dd');
  const w=2.6+1.3*front;
  c.beginPath();c.moveTo(tail,0);
  c.quadraticCurveTo(tail+span*.72,-.86*w,reach-w,-w);
  c.lineTo(reach+1,0);c.lineTo(reach-w,w);
  c.quadraticCurveTo(tail+span*.77,.42*w,tail,0);
  c.fillStyle=row;c.fill();
  c.beginPath();c.moveTo(tail,0);c.lineTo(reach,-1.15);c.lineTo(reach,.86);
  c.fillStyle='#fff9ee';c.fill();
  // Thin crossing edges turn over the core, darkening on the far pass.
  for(let strand=0;strand<2;strand++){
    c.beginPath();
    for(let k=0;k<=24;k++){
      const u=k/24,angle=tau*(u*1.21-1.95*age)+Math.PI*strand;
      const y=s*Math.sin(angle)*bell(u)*Math.min(6.4,span*.069);
      c.lineTo(tail+span*u,y);
    }
    c.strokeStyle=strand?gold:rim;c.lineWidth=strand?.82:1.12;c.stroke();
  }
  star(c,reach,0,6.2+front,front*s*.7,'#fffddc',4);
  for(let k=0;k<4;k++){
    const v=clamp(.26+k*.169-.18*out),r=k%2?-1:1;
    const x=tail+span*v,y=r*(2.4+k)*(.81+2.2*front);
    star(c,x,y,1.05+k*.29,age*6.3*s,k%2?gold:rim,4);
  }
  c.restore();
}
function paint(c,art,state){
  const {t,beat,bounce,people,taps,focus,power,face}=state,calm=!!state.quiet;
  const cast=root.MochiDoll, isSong=bounce>.007;
  const phase=isSong?bounce*(.5+.5*Math.cos(tau*(beat-.125)))**3:0;
  c.save();
  try{
    c.lineJoin='round';c.lineCap='round';c.imageSmoothingEnabled=true;c.imageSmoothingQuality='low';
    if(isSong&&!calm)light(c,202,509,196,102,'#fb6923',.082*bounce+.065*phase);
    indexLight(c,state.streak,t,calm);
    const states=people.map(p=>cue(p,t,beat));
    state.panic?.prepare(c,states);
    try{state.mischief?.behind(c,t);}catch(_){}
    let perch;
    // Draw behind-to-front by actual depth. Carried and tossed figures sit in
    // front of the audience for a moment, without displacing another viewer.
    states.sort((a,b)=>a.stage-b.stage||a.seat.top-b.seat.top||a.i-b.i);
    for(const r of states){
      const p=r.p,reply=taps?.get(p.i);
      r.reply=reply;
      r.tap=reply?ease(reply.age/.114)*ease(reply.left/.27):0;
      r.main=!!(focus&&p.i===focus.i&&t<focus.until);r.near=state.touch?.p===p&&state.touch.amount>.3;
      if(r.kind==='eat')cheek(c,p.action,t);
      if(r.vis<.004){p.hit=null;continue;}
      const lamp=state.touch,ringed=root.RVMochiTouchArt;
      if(lamp?.p===p){const k=ease(lamp.amount);r.wave=Math.max(r.wave,.85*k);r.faceView=0;r.h*=1+.09*k;r.lit*=1+.10*k;}   // under a hand it turns to the front, stands tall and lifts its arms
      const {x,y,h}=r;
      const wave=r.wave,extra=reply?clamp(.48+.64*reply.energy):0;
      const group=state.finishWave?finishPose(r,state.finishWave,t,calm):0;
      const rig=cast.kinetic(r,t,isSong?beat:0,isSong,r.tap*extra,wave,group,r.jump,calm,bounce*(1-.59*r.weight));
      if(r.finale)finishPaws(r,rig);
      adjust(rig,r,t);
      state.panic?.pose(r,rig);
      if(r.seated)settle(rig,r,t);
      if(r.grip){
        // The doll rotates about 48% of its height. Counter only the
        // translation of its grip point so it can lean, cheer and dance
        // around the fingers without sliding away from them.
        const d=100*grip-48;
        rig.torsoSide=mix(rig.torsoSide,-d*Math.sin(rig.lean),r.grip);
        rig.rise=mix(rig.rise,d*(1-Math.cos(rig.lean)),r.grip);
        rig.dx=rig.torsoSide*h*.01;rig.lift=rig.rise*h*.01;
      }
      const X=x+rig.dx,Y=y-rig.lift;
      r.X=X;r.Y=Y;r.lift=rig.lift;
      if(lamp?.p===p)ringed?.back(c,r,lamp);
      const pivot=y-.42*h*(r.pocket||0);
      if(r.kind==='perch'){
        const ax=X-x,ay=Y-h*.63-pivot,co=Math.cos(r.roll),si=Math.sin(r.roll);
        p.hit={x:x+ax*co-ay*si,y:pivot+ax*si+ay*co,h,feet:y,visible:r.vis>.78&&r.seated>.91};
        if(p.hit.visible)perch=p.hit;
      }else p.hit={x:X,y:Y-h*.53,h,feet:y,visible:r.vis>.78};
      c.save();c.globalAlpha=r.vis;
      if(r.retort?.a.head)guardRetort(c,r.retort.a.guard);
      if(r.room&&!r.room.plan.reduced){
        shield(c,r.room.plan);
        // A warm footprint ties each moving guest to the original label.
        if(r.weight>.01){
          light(c,r.seat.x,r.seat.y-2,r.seat.h*.46,4.1,'#ffbc64',r.weight*.52);
          if(r.roomPerch>.01){
            const side=r.room.side,contact=r.roomPerch;
            c.save();c.translate(x,y+.58);c.rotate(side*(r.room.depth===1?.39:.22));
            light(c,-side*2,0,h*.66,6.8,'#14090f',.89*contact);
            light(c,-side*3,-.1,h*.42,2.75,'#090511',.96*contact);
            for(let f=-1;f<2;f+=2)light(c,f*h*.16,.1,h*.17,1.88,'#0b060d',.96*contact);
            c.restore();
          }
        }
      }
      if(!r.stage){
        const radius=h*.77*clamp(1-r.lift/h,.48,1);
        light(c,x,y-1.3,radius,4.3,'#0b0304',.84);
        if(state.aim?.p===p)light(c,x,Math.min(630,y-1),h*.61,h*.16,'#ffbd68',.44*state.aim.amount);
      }
      const shine=Math.min(.8,r.tap*(r.seated ? .21 : .7)+(r.main&&!busy(r)?.32:0));
      if(shine)light(c,X,Y-h*.49,h*.95,h*.9,'#ff9529',shine);
      if(r.emerge)airPuff(c,r,calm);
      if(r.kind==='enter'&&!r.emerge&&r.age<.27){
        c.beginPath();c.rect(x-h*.99,y-h*2.1,h*1.98,h*2.1+2.1);c.clip();
      }
      if(r.reel)root.RVMochiImpact?.dizzy(c,x,y-.95*h,h,r.age,r.reel,false);
      if(r.magic)try{root.RVMochiMagic?.under(c,r,t);}catch(_){}
      if(r.bitten!=null)underLip(c,p.action,r.bitten);
      const hung=r.bitten!=null&&r.pinch>0;
      if((r.turn||r.squash)&&!hung){
        const pivot=y-h*mix(r.squeeze ? .65 : r.turn ? .51 : 0,grip,r.grip||0);
        c.translate(x,pivot);c.rotate(r.turn);
        c.scale(1+r.squash*.6,1-r.squash);c.translate(-x,-pivot);
      }
      if(r.roll){c.translate(x,pivot);c.rotate(r.roll);c.translate(-x,-pivot);}
      // Put soft contact on the receiving surface in its own tilted
      // frame. Follow the paws, not the waving ears or the name tag.
      if(r.seated>.008){
        const k=r.seated;
        if(r.pocket){
          light(c,x,pivot+.017*h,h*.56,h*.143,'#190411',.50*k);
        }else{
          light(c,x,pivot+.010*h,h*.48,h*.088,'#100910',.77*k);
          for(const side of [-1,1])light(c,x+h*.14*side,pivot,h*.12,h*.045,'#0b0304',.83*k);
        }
      }
      if(r.grip>.008)light(c,x,y-h*(grip-.032),h*.46,h*.35,'#431c28',.36*r.grip);
      if(r.finaleFace!=null)r.faceView=r.finaleFace;
      else if(p.front&&!(r.own&&r.faceView!=null)&&(!r.panic||r.faceView==null))r.faceView=0;
      // SHOW 3.1 WATCH PARTY (js/host28/watch-party.js): null unless a video is on. Turn to the screen, then the popcorn.
      const watch=state.watch;
      if(watch)try{watch.before(c,r,t)}catch(_){}
      if(hung)hang(c,r,g=>cast.pose(g,art,r,rig,r.main||r.hot,r.vis,calm));
      else if(r.magic&&root.RVMochiMagic)root.RVMochiMagic.body(c,r,t,g=>cast.pose(g,art,r,rig,r.main||r.hot,r.vis,calm));
      else cast.pose(c,art,r,rig,r.main||r.hot,r.vis,calm);
      if(watch)try{watch.after(c,r,t)}catch(_){}
      c.restore();
      if(lamp?.p===p)ringed?.front(c,r,lamp);
      if(r.antic&&state.mischief)try{state.mischief.after(c,r,t);}catch(_){}
      if(r.bitten!=null){
        // The lip and the teeth press a soft shadow into the fur.
        const n=p.action.unit||40;c.save();underLip(c,p.action,r.bitten);light(c,p.action.x,r.bitten+.05*n,.34*n,.16*n,'#240208',.82);c.restore();
      }
    }
    for(const r of states){
      const {p,reply,tap,X,Y,h}=r;
      state.panic?.front(c,r);
      if(r.room)roomEffect(c,r,t);
      if(r.retort&&r.vis>.02)retortEffect(c,r);
      invitationMark(c,r,state.touch?.p&&!root.RVMochiTouchArt?.ready()?{p:state.touch.p,amount:state.touch.amount,closing:state.touch.hold}:state.aim);
      if(r.greet>.01&&!calm&&Number.isFinite(X+Y)){
        const side=r.toward,up=ease((r.age-.2)/1.16);
        const x=X+side*h*(.46+.08*up),y=Y-h*(.63+.56*up);
        if(!face||Math.abs(x-face.x)>face.unit||y>face.y+face.unit*.52){
          heart(c,x,y,h*.10,'#ff6476',r.greet*.93,-side*.16);
        }
      }
      if(r.kind==='perch'){
        if(tap>.015&&p.hit?.visible){
          const v=.5+.5*Math.sin(t*10+p.i);
          heart(c,p.hit.x+h*.385,p.hit.y-h*(.10+.045*v),Math.min(5,h*.146),'#ff4c71',tap,-.18);
        }
        continue;
      }
      if(r.vis>.02&&tap>.015&&reply){
        c.save();c.globalAlpha=tap;
        const n=reply.energy>.38?4:2;
        if(!calm)light(c,X,Y-h*.68,h*.58,h*.61,'#ffaa4c',.23);
        for(let j=0;j<n;j++){
          const q=reply.age*1.52-j*.154;if(q<0)continue;
          const v=frac(q),side=j%2?-1:1;
          const xx=X+side*(h*.39+4*v)+Math.sin(v*5+j)*2.4,yy=Y-h*(.67+.88*v);
          heart(c,xx,yy,(4.4+.96*ease(reply.age/.85))*(1-.24*v),j%2?'#ffc465':'#f82b49',Math.min(1,v*7,(1-v)*3.4),side*(.13+v*.28));
        }
        c.restore();
      }
      if(r.kind==='enter'&&!r.emerge)spray(c,r.x,r.seat.y-.51*h,r.age-.19,.76,0,calm);
      if(r.kind==='press')spray(c,r.x,r.seat.y-.45*h,r.age-.26,.72,0,calm);
      const reel=r.kind==='eat'?r.reel||0:r.kind==='faint'?ease(r.age/.14)*ease((1.14-r.age)/.22):0;
      if(reel)root.RVMochiImpact?.dizzy(c,X,Y-.95*h,h,calm?0:r.age,reel);
      if(r.cry&&!isSong){
        // Beside its head, but never on the host's lips.
        const q=p.action,cx=clamp(X+(X<180?1:-1)*(.52*h+27),42,318),lips=q?.unit&&Math.abs(cx-q.x)<.42*q.unit+38?q.y+.17*q.unit+14:0;
        root.RVMochiMischief?.shout?.(c,cx,Math.max(Y-.74*h,lips),'HELP!',1.1*r.cry,r.cry);
      }
    if(r.kind==='slap'&&r.age<.255){
      const a=p.action,d=a.vx<0?-1:1,k=ease(r.age/.255);
      c.save();c.translate(a.from.x,a.from.y-.51*h);c.scale(d,1);
      c.globalAlpha=(1-k)*(calm?.48:.91);
      for(let i=0;i<3;i++){
        const y=(i-1)*7,l=i===1?31:21;
        c.beginPath();c.moveTo(-l+30*k,y+4);
        c.quadraticCurveTo(-4+24*k,y,10+34*k,y-9*k);
        c.strokeStyle=i===1?'#fff3d4':'#fcb963';c.lineWidth=(2.2-.4*i)*(1-.64*k);c.stroke();
      }
      star(c,12+21*k,-7-11*k,7.3*(1-.43*k),k*1.8,'#ffda75',4);
      c.restore();
    }
      if(r.kind==='beam'||r.kind==='pop'){
        if(r.age<.5)light(c,p.action.from.x,p.action.from.y-.48*h,h*.69,h*.66,'#ffd789',.42*ease(1-r.age/.34));
        spray(c,p.action.from.x,p.action.from.y-.5*h,r.age,1.26,p.action.vx/400,calm);
      }
    }
    root.RVMochiTouchArt?.done(c,state.touch,t);
    if(!root.RVMochiTouchArt?.seat(c,state.guide))seamGuide(c,state.guide);
    popper(c,t,power);
    covers=states.filter(r=>(busy(r)||r.star)&&r.h>1.25*r.seat.h);
    // A guest right behind a big one cannot be seen, so no hand can mean it (movable in live.js).
    for(const b of covers)for(const r of states){
      if(r===b)break;const q=r.p.hit;
      if(q&&r.h<.8*b.h&&Math.hypot((q.x-b.X)/.34,(q.y-b.Y+.51*b.h)/.44)<b.h)q.under=true;
    }
    labels(states,t);
    let main;
    for(const r of states){
      if(r.main){main=r;continue;}
      if(!r.tap&&!r.near)tag(c,r,perch);
    }
    for(const r of states)if(!r.main&&(r.tap||r.near))tag(c,r,perch);
    if(main){
      // One name, not two: the plate replaces the label while it is up.
      const plate=focus.title&&!main.star&&(!main.emerge||main.age>.53);
      if(!plate||focus.until-t<.12)tag(c,main,perch);
      if(plate)nameplate(c,main,focus,t,face);
    }
    for(const r of states)if(r.star>.04)starName(c,r);
    try{state.mischief?.final(c,t);}catch(_){}
    clearEyes(c,face);
    return states;
  }finally{c.restore();}
}
root.MochiPerformance={seat,place,chewing,chewIn,spitAt,chewEnd,dizzy,flyOut,landing,grip,cue,tags,paint,clamp,ease,mix,roomPlan,roomTarget,roomFits,finishWave};
})(globalThis);
