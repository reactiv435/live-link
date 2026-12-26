// Native 07 / 15. A pad plays a fitted capture on the actual skinned joints.
// Tracking, lips, expressions, wardrobe and the existing secondary chains continue.
// Pose coordinates are in hero.root space (+X picture right, +Y up, +Z forward).
(function (G) {
  'use strict';
  const PI=Math.PI, TAU=2*PI, RAD=PI/180, TOTAL=16;
  const cues=['mamushi','sugar','pop','groove','wave','shuffle'];
  const clip=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ramp=x=>{x=clip(x);return x*x*(3-2*x);};
  const silky=x=>{x=clip(x);return x*x*x*(10+x*(-15+6*x));};
  const coastTime=dt=>-.089*Math.expm1(-Math.max(0,dt)/.089);
  const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
  const turn=x=>x-Math.round(x);
  const peak=(x,at,width)=>1-ramp(Math.abs(x-at)/width);
  const nod=x=>.5+.5*Math.cos(TAU*x);
  const box=(b,start,end,fade)=>ramp((b-start)/fade)*ramp((end-b)/fade);

  // The original phrase author remains available to older offline plates.
  // Runtime pad commands below accept only a complete fitted recording.
  // Authored wrist targets in fractions of the shoulder-to-wrist reach.
  // Lateral (mirrored), height, depth, outside-elbow bias, wrist lift,
  // palm roll, curl, fan, index extension. Hands arrive AFTER the elbows.
  const shapes={
    low:    [.29,-.75,.36, .58,-.10, 30,.30,.32,0],
    ready:  [.08,-.41,.53, .63, .15, 34,.55,.22,0],
    pocket: [-.04,-.58,.49,.72,-.12, 21,.42,.30,0],
    push:   [.34,-.10,.76, .60, .37, 53,.10,.85,0],
    snap:   [.61, .55,.40, .53, .10, 18,.62,.54,1],
    flash:  [.60, .56,.40, .48, .32, 38,.05,.96,0],
    halo:   [.36, .78,.35, .66, .20, 24,.14,.58,0],
    cheek:  [.15, .24,.48, .60, .68, 10,.09,.84,0],
    wink:   [.18, .30,.46, .54, .60, 20,.54,.52,1],
    tap:    [-.14,.02,.61, .87, .50, 16,.74,.28,0],
    close:  [-.22,-.26,.67,.68, .28, 49,.29,.30,0],
    scoop:  [.39,-.54,.58, .61,-.28,  9,.19,.56,0],
    flick:  [.68,-.35,.50, .44,-.32, 62,.09,.84,0],
    out:    [.78, .02,.39, .48,-.08, 48,.13,.48,0],
    pump:   [.13,-.21,.62, .51, .32, 20,.71,.20,0],
    pull:   [.31,-.67,.19, .41,-.20, 12,.57,.26,0],
    finish: [.37, .78,.32, .48, .32, 23,.62,.53,1]
  };
  // Beat, picture-left and picture-right shapes, arrival time in beats.
  // Negative space before the next attack is part of each held accent.
  const pop=[
    [0,'low','ready'],[.52,'tap','tap',.46],[1,'pocket','snap',.36],
    [1.52,'close','tap',.32],[2,'snap','pocket',.39],[2.60,'ready','close',.41],
    [3,'flash','flash',.34],[3.69,'ready','ready',.41],
    [4,'push','tap',.28],[4.48,'tap','push',.29],[5,'out','wink',.40],
    [5.62,'tap','pocket',.40],[6,'wink','out',.33],[6.56,'cheek','cheek',.39],
    [7,'snap','flash',.37],[7.72,'scoop','low',.54],
    [8,'cheek','ready',.27],[8.49,'cheek','cheek',.27],[9,'wink','cheek',.27],
    [9.7,'cheek','wink',.34],[10.15,'cheek','cheek',.31],[10.53,'tap','tap',.29],
    [11,'flick','flick',.38],[11.72,'pocket','close',.60],
    [12,'flash','pump',.27],[12.57,'tap','tap',.33],[13,'pump','flash',.32],
    [13.59,'flick','low',.40],[14,'push','push',.34],[14.55,'tap','tap',.31],
    [15,'wink','finish',.34],[16,'wink','finish',.4]
  ];
  const groove=[
    [0,'pocket','low'],[1,'pump','pull'],[1.68,'ready','pocket'],[2,'tap','scoop'],
    [2.7,'pull','ready'],[3.12,'pull','pump'],[4,'scoop','tap'],
    [4.7,'ready','tap'],[5,'pocket','push'],[5.55,'tap','ready'],
    [6,'push','pocket'],[6.72,'pocket','tap'],[7,'out','scoop'],[8,'low','close'],
    [8.48,'ready','pump'],[9,'scoop','tap'],[10,'close','scoop'],[10.52,'pump','ready'],
    [11,'tap','flick'],[12,'low','pocket'],[12.68,'pull','ready'],
    [13,'scoop','out'],[13.68,'tap','close'],[14,'out','scoop'],[15,'pump','flick'],[16,'ready','low']
  ];
  function key(track,b,s,sharp){
    const side=s<0?1:2;
    let i=1;
    while(i<track.length-1&&track[i][0]<b)i++;
    const lo=track[i-1],hi=track[i],width=hi[3]||hi[0]-lo[0];
    const f=clip(1+(b-hi[0])/width);
    return blend(shapes[lo[side]],shapes[hi[side]],sharp?silky(f):ramp(f));
  }
  function arms(cue,b,s,kick){
    if(cue==='pop'){
      const hand=key(pop,b-.025,s,true),lead=key(pop,b+.065,s,true),delay=key(pop,b-.115,s,true);
      hand[3]=lead[3]+.11*(lead[1]-hand[1]);
      for(let i=4;i<hand.length;i++)hand[i]=delay[i];
      hand[1]+=.025*kick+.013*Math.sin(PI*b-.33*s);
      hand[4]+=.13*(hand[1]-delay[1]);hand[5]+=4*Math.sin(b*PI*1.05+.33*s);
      return hand;
    }
    if(cue==='groove'){
      const h=key(groove,b-.08*s,s,false),p=PI*(b-.14*s);
      h[0]+=.061*Math.sin(p);h[1]+=.044*Math.sin(p*2-.63)+.025*kick;
      h[2]+=.036*Math.cos(p);h[3]+=.13*Math.sin(p-.45);
      h[4]+=.14*Math.sin(p-.85);h[5]+=12*Math.sin(p-.65);
      h[6]+=.08*Math.cos(p-.96);
      return h;
    }
    if(cue==='wave'){
      // A travelling wave resolves into mirrored wheels, then a low scoop and
      // a long finish. Draw with elbows following the arc, wrists laid back
      // against the tangent, fingers coming through a little later.
      const pair=ramp((b-6.24)/1.55),end=ramp((b-11.58)/1.16);
      const roll=PI*(b-.73-.39*s*(1-pair)-.29*s*end);
      const f=roll-.122*Math.sin(roll*2-.37),height=Math.sin(f);
      const open=Math.cos(f),inner=(1-open)*.5;
      const scoop=box(b,11.5,14.35,.98);
      const y=-.038+(.669+.078*pair)*height-.106*scoop;
      // Keep the inside pass out from the cheek and join to the low
      // stroke over half an arm. A soft reach limit keeps a bend in the
      // elbow through the leading edge, even at the top of both circles.
      let x=.308+.378*open+.103*height-.18*scoop*inner;
      x=mix(x,Math.max(.171,x),ramp((y+.55)/.58));
      const z=.39+.223*inner+.128*scoop*inner;
      const d=Math.hypot(x,y,z),k=d>.768?(.768+.168*Math.tanh((d-.768)/.168))/d:1;
      const h=[x*k,y*k,z*k,
        .666+.254*Math.cos(f+.33),.392*Math.cos(f-.44)-.037,
        18+31*Math.sin(f-.56),.18+.12*Math.sin(f-.93),.66+.21*Math.cos(f-.56),0];
      return blend(h,s<0?shapes.cheek:shapes.halo,silky((b-13.68)/1.4));
    }
    const phase=PI*(b-.075),run=.5+.5*s*Math.cos(phase);
    const h=blend(shapes.pull,shapes.pump,run);
    const skate=box(b,7.13,11.86,.74);
    h[0]+=.09*(1-run)+.025*kick;
    h[1]+=.07*Math.sin(phase*2-.5);h[2]+=.058*run;
    h[3]+=.12*(1-run);h[4]+=.13*s*Math.cos(phase-.65);
    const wing=blend(shapes.flick,shapes.out,.5+.5*s*Math.sin(.5*phase));
    const end=s<0?shapes.tap:shapes.flick;
    return blend(blend(h,wing,skate),end,ramp((b-14.38)/.64));
  }

  // Lift-off count, time in air, landing displacement (out and toward
  // camera), knee lift, toe-out. A long gap is a true contact hold, not
  // a stationary ankle moving with the pelvis.
  const steps={
    pop:[
      [[.95,.72,-.083,.044,.092,1],[2.15,.72,.127,.011,.078,14],
       [4.29,.57,.055,.14,.104,4],[6.24,.59,.013,-.058,.081,4],
       [8.23,.47,-.04,.066,.048,5],[10.43,.53,.16,.002,.073,15],
       [12.75,.52,.026,.08,.073,6],[14.39,.52,.059,-.048,.107,10]],
      [[.13,.69,.146,.004,.091,14],[3.02,.58,-.074,.06,.085,4],
       [3.67,.47,.115,.026,.103,9],[5.39,.49,.035,-.07,.065,4],
       [7.44,.51,.05,.072,.087,9],[8.93,.64,-.044,-.059,.088,3],
       [10.14,.46,.10,.003,.059,14],[11.47,.50,-.017,-.027,.096,4],
       [12.11,.69,.12,.081,.096,14],[13.56,.43,.035,.005,.061,8],
       [14.13,.41,.109,.116,.06,13]]
    ],
    groove:[
      [[1.14,.59,-.08,.043,.06,3],[2.2,.61,.117,-.05,.087,15],
       [5.15,.66,.009,.068,.086,2],[6.18,.70,.105,.116,.052,8],
       [8.12,.62,-.077,.069,.087,5],[10.23,.66,.109,-.026,.076,13],
       [12.34,.45,.069,.086,.042,7],[14.47,.49,.084,-.024,.078,12]],
      [[.23,.58,.118,.034,.079,13],[3.15,.65,-.066,.081,.069,3],
       [4.18,.64,.112,-.058,.076,14],[7.15,.66,.054,.015,.075,9],
       [8.81,.67,.1,-.08,.067,12],[11.22,.63,-.05,.045,.073,5],
       [12.71,.69,.091,.027,.078,6],[13.52,.45,.119,.11,.048,15]]
    ],
    wave:[
      [[1.60,1.23,.10,.035,.062,11],[5.52,1.1,-.059,.094,.089,2],
       [7.48,1.04,.15,-.028,.086,16],[12.55,1.07,.024,.064,.082,5]],
      [[.27,1.04,.095,-.028,.067,7],[3.55,1.12,-.045,.086,.096,4],
       [6.38,1.08,.14,.107,.073,14],[10.51,1.06,.018,-.066,.089,4],
       [13.75,1.09,.131,.015,.081,12]]
    ]
  };
  function contacts(plan,b){
    let x=0,z=0,yaw=0;
    for(const [at,time,end,depth,height,angle] of plan){
      if(b<=at)break;
      if(b>=at+time){x=end;z=depth;yaw=angle;continue;}
      const u=(b-at)/time,f=silky(u),lift=Math.sin(PI*u)**2;
      return [mix(x,end,f),mix(z,depth,f),height*lift,13*lift*Math.sin(TAU*u+.3),mix(yaw,angle,f)];
    }
    return [x,z,0,0,yaw];
  }
  function shuffleFeet(b,s){
    // Alternating running-man slides. Transfer weight to the straight
    // supporting leg before collecting the opposite knee under the body.
    const n=b+(s>0?0:1),u=n-2*Math.floor(n/2);
    const flight=clip((u-.97)/1.03),lift=Math.sin(PI*flight)**2;
    const rise=ramp(flight*1.85),fall=ramp((flight-.52)/.48);
    const drag=silky((u-.17)/.57);
    const z=.16-.32*drag+.095*rise+.225*fall;
    const angle=7+6*lift,swivel=11*peak(u,.54,.30);
    const high=.14+.063*box(b,3.52,6.81,.74)+.035*box(b,12,14.5,.62);
    const run=[.053-.065*lift,z,high*lift,11*lift+swivel-7*peak(u,1.82,.17)*lift,angle+swivel];
    const skate=box(b,7.13,11.86,.74);
    const out=.5+.5*s*Math.sin(PI*.5*(b-.03));
    const toe=[.192*out-.014,.075*s*Math.cos(PI*.5*b),.048*(1-out)**2,
      14*(1-out)-6*out,17*out+3];
    const move=blend(run,toe,skate);
    return blend(move,[.096,s*.095,0,0,10],silky((b-14.35)/.65));
  }
  // Pelvis translation is relative to measured leg length. Torso and
  // head rotations are ABSOLUTE variations from bind in degrees. A late
  // recoil through the chest gives the hits weight without camera shake.
  function phrase(cue,b,energy){
    b=clip(b,0,TOTAL);
    const a=PI*b,side=Math.sin(.5*a),beat=nod(b-.075),back=nod(b-.24);
    const kick=(.79+.26*energy)*peak(turn(b-.048),0,.26);
    const settle=silky((b-14.54)/.51);
    const down=clip(.47*beat+.31*back+.22*kick);
    let body;
    if(cue==='pop'){
      const pair=box(b,7.74,10.62,.69),hit=Math.sin(a*.5+.21),dip=peak(b,10.6,.53)+peak(b,14.55,.51);
      const turnTo=hit*(1-pair)+Math.cos(a+.12)*pair;
      body=[.118*side-.025*Math.sin(a),-.062-.058*down-.057*dip,.032*Math.cos(a*.5)-.024*down,
        -10*side,4.5+3.6*dip,5.4*side,
        13*turnTo,4.6*back-3*kick+7*dip,-6.3*turnTo+2.6*Math.sin(a-.55),
        7*Math.sin(a*.5+.57),2.1*back-2.9*kick,-5*turnTo+7.3*pair*Math.cos(a-.38),
        4.8*kick,4.3*turnTo, .083*side];
      body=blend(body,[.059,-.058,.015,-9,2.4,5,12,-3.4,5,-6,-3.2,-9,4,4,-.13],settle);
    }else if(cue==='groove'){
      const swing=Math.sin(.5*a+.36),roll=Math.cos(.5*a-.29),double=box(b,8,12,.56);
      body=[.132*swing+.024*double*Math.sin(a),-.07-.072*down-.021*double*nod(2*b-.18),
        .047*roll-.047*down,-12*roll,6.2+3.2*beat,6.8*swing,
        15*roll,6.7*back-2.5*Math.cos(a),-8*Math.sin(.5*a-.15),6*roll,4*back-1.8,-4.4*swing,
        2.4*back,6.6*Math.sin(a-.4),.074*roll];
    }else if(cue==='wave'){
      const sway=Math.sin(.5*a+.37),lean=Math.sin(.5*a-.15);
      body=[.119*sway,-.09+.032*Math.cos(.5*a-.14)-.021*down,.033*Math.cos(.5*a),
        -9*lean,3.1,6.2*lean,
        12*sway,3.6*Math.cos(.5*a-.67),-8.1*lean,10*Math.sin(.5*a+.84),-3.7*Math.cos(.5*a),-4.8*lean,
        2+1.3*back,5.4*Math.sin(.5*a-.85),.13*sway];
    }else{
      const skate=box(b,7.13,11.86,.74),step=Math.cos(a-.22);
      body=[mix(.071*step,.119*side,skate),-.069-.061*down-.014*skate,.019-.034*down,
        -10*step,3.8*back,3.8*step,12*step,5.1+6*back,-5*step,4*step,3*back-1.2,-2.8*step,
        3.6*kick,3.6*step,.047*step];
      body=blend(body,[.068,-.082,-.028,6,4,3,-12,1.7,4,4,-2,5,2,3,.11],settle);
    }
    const out=[body];
    for(const s of [-1,1]){
      out.push(cue==='shuffle'?shuffleFeet(b,s):contacts(steps[cue][s<0?0:1],b));
      out.push(arms(cue,b,s,kick));
    }
    return out;
  }

  function rigFor(hero,B){
    const V=B.Vector3,Q=B.Quaternion,X=B.Axis.X,Y=B.Axis.Y,Z=B.Axis.Z;
    const v=(x,y,z)=>new V(x,y,z),rot=(q,x)=>x.rotateByQuaternionToRef(q,new V());
    const aim=(from,to)=>Q.FromUnitVectorsToRef(from,to,new Q());
    const turn=(axis,deg)=>Q.RotationAxis(axis,deg*RAD);
    const euler=(yaw,pitch,roll)=>turn(Y,yaw).multiply(turn(X,pitch)).multiply(turn(Z,roll));
    const direction=(a,b)=>b.subtract(a).normalize();
    const unit=x=>{if(x.lengthSquared()<1e-11)throw Error('degenerate axis');return x.normalize();};
    const valid=x=>x&&Number.isFinite(x.x+x.y+x.z);
    const list=[],nodes=new Map();
    function include(n){
      if(n===hero.root)return null;
      if(nodes.has(n))return nodes.get(n);
      if(!n?.rotationQuaternion||!valid(n.position)||!valid(n.scaling))throw Error('dance joint');
      const parent=include(n.parent),s=n.scaling;
      if(Math.min(s.x,s.y,s.z)<=0||Math.max(s.x,s.y,s.z)>1.03*Math.min(s.x,s.y,s.z))throw Error('dance scale');
      const q=n.rotationQuaternion.clone(),p=n.position.clone();
      const mq=parent?parent.bind.multiply(q):q.clone();
      const mp=parent?parent.origin.add(rot(parent.bind,p.scale(parent.size))):p.clone();
      const j={n,parent,q,p,bind:mq,origin:mp,size:(parent?.size||1)*s.x,
        seen:q.clone(),goal:q.clone(),world:mq.clone(),at:mp.clone()};
      nodes.set(n,j);return j;
    }
    function get(name){
      const j=include(hero.node(name));
      if(!j)throw Error('dance root');
      list.push(j);return j;
    }
    // World goals are relative to the unreflected, calibrated armature.
    // Never use the on-air pose as the bind or add last frame's rotation.
    function place(j,target){
      const parent=j.parent;
      if(parent)j.at=parent.at.add(rot(parent.world,j.p.scale(parent.size)));
      j.world=target;
      j.goal=parent?parent.world.conjugate().multiply(target).normalize():target;
    }
    const hips=get('Hips'),chest=get('Chest'),neck=get('Neck'),head=get('Head');
    const spine=[];
    for(let j=chest.parent;j!==hips;j=j.parent){
      if(!j)throw Error('dance spine');
      spine.unshift(j);list.push(j);
    }
    const hipBefore=hips.p.clone();
    let goalHip=hips.p,have=false,legLength=0,width=0;
    const floor=hero.lowerBody.floorY,limbs=[];
    function chain(a,b,c){
      if(b.parent!==a||c.parent!==b)throw Error('dance limb');
      const one=b.origin.subtract(a.origin),two=c.origin.subtract(b.origin);
      const A=one.length(),D=two.length();
      if(!(A>.018&&D>.018&&A/D>.4&&A/D<2.6))throw Error('dance length');
      return {a,b,c,A,D,length:A+D,u:one.normalize(),l:two.normalize()};
    }
    for(const s of [-1,1]){
      const side=s<0?'Right':'Left',source=hero.body.hands[s<0?'l':'r'];
      const shoulder=get(side+'Shoulder'),arm=chain(get(side+'Arm'),get(side+'ForeArm'),get(side+'Hand'));
      const leg=chain(get(side+'UpLeg'),get(side+'Leg'),get(side+'Foot'));
      if(leg.a.parent!==hips||shoulder.parent!==chest||arm.a.parent!==shoulder||
          arm.c.n!==source.node||s*arm.a.origin.x<0)throw Error('dance side');
      const wrist=arm.c.n.name;
      const forward=unit(V.FromArray(source.fLocal)),palm=unit(V.FromArray(source.nLocal));
      const thumb=unit(V.Cross(palm,forward));
      const index=hero.node(wrist+'Index1'),pinky=hero.node(wrist+'Pinky1');
      const sign=V.Dot(thumb,index.position.subtract(pinky.position))<0?-1:1;
      const digits=[];
      ['Thumb','Index','Middle','Ring','Pinky'].forEach((name,i)=>{
        let orientation=Q.Identity();
        const fingers=[];
        for(let k=0;k<3;k++){
          const j=get(wrist+name+(k+1));
          if(j.parent!==(k?fingers[k-1].j:arm.c))throw Error('dance finger');
          orientation=orientation.multiply(j.q);
          const sense=V.Dot(rot(orientation,Z),palm)<0?-1:1;
          fingers.push({j,max:sense*(i?[66,81,54]:[23,39,36])[k]});
        }
        const axis=rot(fingers[0].j.q,fingers[1].j.p);
        const yaw=Math.atan2(sign*V.Dot(axis,thumb),V.Dot(axis,forward))/RAD;
        digits.push({i,fingers,yaw});
      });
      const shoe=leg.c,footH=shoe.origin.y-floor;
      const toe=hero.node(side+'ToeBase');
      const toeReach=toe?.parent===shoe.n?rot(shoe.bind,toe.position.scale(shoe.size)).z:.13*leg.length;
      // Scaled offsets in each joint's own frame. The fitted sole is not
      // directly under the ankle, especially in 15's long shoes.
      const pad=hero.node('RV_Sole.'+(s<0?'R':'L'));
      if(pad?.parent===shoe.n&&valid(pad.position)){
        const sole=pad.position.scale(shoe.size);
        if(sole.length()<.42*leg.length)leg.contact={
          sole,ankle:shoe.p.scale(leg.b.size),knee:leg.b.p.scale(leg.a.size),
          socket:leg.a.p.scale(hips.size),live:0
        };
      }
      const axis=unit(V.Cross(arm.u,Z));
      const flex=unit(V.Cross(arm.l,Z));
      legLength+=leg.length*.5;
      const handLength=clip(index.position.length()*arm.c.size*2.24,.19*arm.length,.43*arm.length);
      width=Math.max(width,Math.abs(arm.a.origin.x)+arm.length*.81+handLength+.125*leg.length);
      limbs.push({s,leg,arm,shoulder,forward,palm,axis,flex,sign,digits,footH,
        shoulderBefore:shoulder.p.clone(),
        toeReach:clip(toeReach,.094*leg.length,.215*leg.length)});
    }
    if(!Number.isFinite(floor+width+legLength)||legLength<.25||legLength>2)throw Error('dance bounds');

    // During a handover the pelvis follows a line but the leg follows an
    // arc. Even two planted endpoints can interpolate through the floor.
    // Measure that difference locally, without walking Babylon's scene.
    const parentUp=hips.parent?rot(hips.parent.bind.conjugate(),Y):Y;
    const parentSize=hips.parent?.size||1,parentY=hips.parent?.origin.y||0;
    const e0=new V(),e1=new V();
    function soleHeight(leg,live){
      const {a,b,c,contact:p}=leg;
      p.sole.rotateByQuaternionToRef(live?c.seen:c.n.rotationQuaternion,e0);
      e0.addInPlace(p.ankle).rotateByQuaternionToRef(live?b.seen:b.n.rotationQuaternion,e1);
      e1.addInPlace(p.knee).rotateByQuaternionToRef(live?a.seen:a.n.rotationQuaternion,e0);
      e0.addInPlace(p.socket).rotateByQuaternionToRef(live?hips.seen:hips.n.rotationQuaternion,e1);
      return parentY+parentSize*V.Dot(live?hipBefore:hips.n.position,parentUp)+V.Dot(e1,parentUp);
    }
    function supportFeet(weight,lFoot,rFoot){
      // The live solver subtracts the camera's vertical head offset at the
      // pelvis. Allow that common shift, but not one raised foot, as a datum.
      let ground=floor+.05*legLength;
      for(const {leg} of limbs)if(leg.contact){
        leg.contact.live=soleHeight(leg,true);
        ground=Math.min(ground,leg.contact.live);
      }
      let lift=0;
      for(const {leg,s} of limbs){
        const p=leg.contact;
        if(!p)continue;
        p.sole.rotateByQuaternionToRef(leg.c.world,e0);
        const posed=leg.c.at.y+e0.y;
        const rise=Math.max((p.live-ground)/legLength,(posed-floor)/legLength,(s<0?lFoot:rFoot)[2]);
        const contact=1-ramp((rise-.009)/.04);
        if(!contact)continue;
        const expected=mix(p.live,posed,weight);
        const plane=mix(ground,floor,weight);
        const sink=Math.min(expected,plane+.0015*legLength)-soleHeight(leg,false);
        lift=Math.max(lift,sink*contact);
      }
      // Only lift a sinking support. Never lower the actor to chase a
      // swinging foot, and vanish continuously at both exact endpoints.
      lift=Math.min(lift,.056*legLength*4*weight*(1-weight));
      if(lift>0){
        parentUp.scaleToRef(lift/parentSize,e0);
        hips.n.position.addInPlace(e0);
      }
    }

    // Analytic two-link IK. A projected pole defines the knee/elbow plane,
    // with a small amount of flex left even at maximum extension.
    function solve(chain,goal,pole,isArm){
      const {a,A,D,length}=chain;
      const ray=goal.subtract(a.at),d=clip(ray.length(),Math.abs(A-D)+length*(isArm ? .245 : .073),length*(isArm ? .979 : .9987));
      unit(ray);
      const along=(A*A-D*D+d*d)/(2*d),off=Math.sqrt(Math.max(0,A*A-along*along));
      const bend=unit(pole.subtract(ray.scale(V.Dot(pole,ray))));
      const first=unit(ray.scale(along).add(bend.scale(off)));
      const last=unit(ray.scale(d-along).subtract(bend.scale(off)));
      return {first,last,axis:unit(V.Cross(bend,ray))};
    }
    function legTarget(L,foot){
      const {leg,s,footH,toeReach}=L;
      const [x,z,h,pitch,yaw]=foot;
      const turnOut=turn(Y,s*yaw);
      const orientation=turnOut.multiply(turn(X,pitch));
      // While the heel lifts, rotate the boot about the planted toe.
      // Reverse the pivot when rocking onto the heel.
      const pivot=v(0,-footH,pitch>=0?toeReach:-.067*leg.length);
      const adjust=rot(turnOut,pivot).subtract(rot(orientation,pivot));
      const goal=leg.c.origin.add(v(s*x,h,z).scale(legLength)).add(adjust);
      goal.x=s*Math.max(.063*leg.length,s*goal.x);
      return {goal,orientation,turnOut};
    }
    function legs(L,target,heading){
      const {leg,s}=L,{goal,orientation,turnOut}=target;
      const {first,last}=solve(leg,goal,v(.23*s+.57*Math.sin(heading*RAD),0,1),false);
      const q1=aim(rot(turnOut,leg.u),first).multiply(turnOut);
      const q2=aim(rot(turnOut,leg.l),last).multiply(turnOut);
      place(leg.a,q1.multiply(leg.a.bind));place(leg.b,q2.multiply(leg.b.bind));
      place(leg.c,orientation.multiply(leg.c.bind));
    }
    function hinge(from,to,axis,bend){
      const swing=aim(from,to),a=rot(swing,axis);
      const twist=Math.atan2(V.Dot(to,V.Cross(a,bend)),V.Dot(a,bend));
      return Q.RotationAxis(to,twist).multiply(swing);
    }
    function reach(L,hand,body,chestDelta){
      const {s,arm,shoulder,forward,palm,axis,flex,sign,digits}=L;
      const [x,y,z,out,lift,roll,curl,spread,pointer]=hand;
      const shrug=clip(body[12]+s*body[13]+Math.max(0,y)*13,-7.5,18);
      const clavicle=chestDelta.multiply(euler(-s*(3+5*z),0,s*shrug));
      place(shoulder,clavicle.multiply(shoulder.bind));
      place(arm.a,arm.a.bind);
      const offset=v(s*x,y,z);
      // Ease a reaching arm slightly forward of the jacket and route
      // cheek frames alongside the face, away from the ears and the hat.
      offset.x=mix(offset.x,s*Math.max(.145,s*offset.x),ramp((y-.032)/.176));
      if(y<-.28)offset.z=Math.max(offset.z,.24);
      const wrist=arm.a.at.add(offset.scale(arm.length));
      const {first,last,axis:bend}=solve(arm,wrist,v(s*out,-.97,-.62),true);
      const upper=hinge(arm.u,first,axis,bend);
      const lower=hinge(arm.l,last,flex,bend);
      place(arm.a,upper.multiply(arm.a.bind));
      place(arm.b,turn(last,s*roll*.41).multiply(lower).multiply(arm.b.bind));
      const base=turn(last,s*roll).multiply(lower).multiply(arm.c.bind);
      const dir=unit(last.add(v(.063*s,lift,.08)));
      const align=aim(unit(rot(base,forward)),dir);
      place(arm.c,align.multiply(base));
      for(const {i,fingers,yaw} of digits){
        const k=clip((curl*(.82+.084*i)+.018*i)*(i===1?1-pointer*.93:1));
        const fan=i===0?mix(28+27*spread,-11,k):yaw*(.28+.72*spread)*(1-k);
        for(let n=0;n<3;n++){
          const {j,max}=fingers[n];
          const q=j.q.multiply(turn(X,k*max));
          j.goal=n?q:turn(palm,sign*(fan-yaw)).multiply(q);
        }
      }
    }

    // A captured pose is already fitted to this skeleton. Do not run the
    // stylised arm or leg solver again, especially for crossover steps.
    const byName=new Map(list.map(j=>[j.n.name,j])),layouts=new WeakMap();
    const recordedHip=new V(),sampleQ=new Q(),adjust=new V();
    function layout(bones){
      let m=layouts.get(bones);
      if(m)return m;
      if(!Array.isArray(bones)||bones.length!==list.length||byName.size!==list.length||
         new Set(bones).size!==list.length||!limbs.every(l=>l.leg.contact))return null;
      const offsets=new Map(),ordered=[];
      for(let i=0;i<bones.length;i++){
        const j=byName.get(bones[i]);
        if(!j)return null;
        offsets.set(j,3+4*i);ordered.push(j);
      }
      m={ordered,offsets};layouts.set(bones,m);return m;
    }
    function recordedGoals(raw){
      const m=layout(raw.bones),row=raw.values;
      if(raw.heroId!==hero.id||!m||row?.length!==5+4*list.length)throw Error('recorded rig mismatch');
      recordedHip.copyFromFloats(row[0],row[1],row[2]);goalHip=recordedHip;
      let k=3;
      for(const j of m.ordered){
        j.goal.copyFromFloats(row[k],row[k+1],row[k+2],row[k+3]);
        k+=4;
      }
    }
    // Evaluate the fitted sole in unreflected stage space. During a blend
    // there can be three distinct leg poses: tracker, last pad and new pad.
    // Use the actual shoe offsets, including the forward sole on 15.
    for(const {leg} of limbs)if(leg.contact){
      Object.assign(leg.contact,{start:new V(),target:new V(),drawn:new V(),prior:new V()});
    }
    function solePoint(leg,raw,live,out){
      const p=leg.contact,row=raw?.values,offsets=raw&&layout(raw.bones).offsets;
      function q(j){
        if(!raw)return live?j.seen:j.n.rotationQuaternion;
        const k=offsets.get(j);
        sampleQ.copyFromFloats(row[k],row[k+1],row[k+2],row[k+3]);
        return sampleQ;
      }
      p.sole.rotateByQuaternionToRef(q(leg.c),e0);
      e0.addInPlace(p.ankle).rotateByQuaternionToRef(q(leg.b),e1);
      e1.addInPlace(p.knee).rotateByQuaternionToRef(q(leg.a),e0);
      e0.addInPlace(p.socket).rotateByQuaternionToRef(q(hips),e1);
      if(raw)e0.copyFromFloats(row[0],row[1],row[2]);
      else e0.copyFrom(live?hipBefore:hips.n.position);
      e1.addInPlace(e0.scaleInPlace(parentSize));
      if(hips.parent){
        e1.rotateByQuaternionToRef(hips.parent.bind,out);
        out.addInPlace(hips.parent.origin);
      }else out.copyFrom(e1);
    }
    function recordedSupport(weight,target,prior,f){
      const padMix=prior?f*(1-f):0;
      const transition=4*Math.max(weight*(1-weight),weight*padMix);
      if(!(transition>0))return;
      let ground=floor+.05*legLength;
      for(const {leg} of limbs){
        const p=leg.contact;
        solePoint(leg,null,true,p.start);
        solePoint(leg,null,false,p.drawn);
        solePoint(leg,target,false,p.target);
        if(prior){
          solePoint(leg,prior,false,p.prior);
          V.LerpToRef(p.prior,p.target,f,p.target);
        }
        ground=Math.min(ground,p.start.y);
      }
      // Quaternions sweep an arc even between two perfectly planted poses.
      // Preserve the linear path of the supporting foot in XYZ. If both
      // shoes carry weight, use their mean correction without stretching a
      // shin. A free leg must never pull the body down during a jump.
      const plane=mix(ground,floor,weight);
      let support=0,sink=-Infinity;
      adjust.copyFromFloats(0,0,0);
      for(let i=0;i<2;i++){
        const p=limbs[i].leg.contact;
        // A fading-out foot should lose its vote gradually, even when the
        // host lifts one leg in the last few frames of a pad switch.
        const contact=h=>1-ramp((h-.012)/.038);
        const live=contact((p.start.y-ground)/legLength);
        const next=contact(target.values[target.values.length-2+i]);
        const old=prior?contact(prior.values[prior.values.length-2+i]):next;
        const k=mix(live,mix(old,next,f),weight);
        V.LerpToRef(p.start,p.target,weight,p.target);
        sink=Math.max(sink,Math.min(plane,p.target.y)-p.drawn.y);
        p.target.subtractToRef(p.drawn,e0);
        adjust.addInPlace(e0.scaleInPlace(k));support+=k;
      }
      adjust.scaleInPlace(1/Math.max(1,support));
      const limit=.083*legLength*transition,drift=Math.hypot(adjust.x,adjust.z);
      if(drift>limit){adjust.x*=limit/drift;adjust.z*=limit/drift;}
      adjust.y=clip(Math.max(sink,adjust.y),-limit,limit);
      if(hips.parent){
        adjust.rotateByQuaternionToRef(hips.parent.bind.conjugate(),e0);
        hips.n.position.addInPlace(e0.scaleInPlace(1/parentSize));
      }else hips.n.position.addInPlace(adjust);
    }
    function authoredGoals(raw){
      const [body,lFoot,lArm,rFoot,rArm]=raw;
      const pelvis=euler(...body.slice(3,6)),rib=euler(...body.slice(6,9)),look=euler(...body.slice(9,12));
      const feet=[legTarget(limbs[0],lFoot),legTarget(limbs[1],rFoot)];
      const target=hips.origin.add(V.FromArray(body).scale(legLength));
      // Preserve sole contact even when the pelvic roll lifts the outer
      // thigh. Lower both sides together instead of stretching one shin.
      for(let i=0;i<2;i++){
        const leg=limbs[i].leg;
        const offset=rot(pelvis,leg.a.origin.subtract(hips.origin));
        const d=target.add(offset).subtract(feet[i].goal);
        const allowed=Math.sqrt(Math.max(0,(leg.length*.997)**2-d.x*d.x-d.z*d.z));
        target.y-=Math.max(0,d.y-allowed);
      }
      target.y=Math.max(hips.origin.y-.256*legLength,target.y);
      const parent=hips.parent;
      goalHip=parent?rot(parent.world.conjugate(),target.subtract(parent.at)).scale(1/parent.size):target;
      place(hips,pelvis.multiply(hips.bind));hips.at=target;
      for(let i=0;i<spine.length;i++){
        const j=spine[i],q=Q.Slerp(pelvis,rib,.22+.69*(i+1)/(spine.length+1));
        place(j,q.multiply(j.bind));
      }
      place(chest,rib.multiply(chest.bind));
      place(neck,Q.Slerp(rib,look,.58).multiply(neck.bind));
      place(head,look.multiply(head.bind));
      for(let i=0;i<2;i++){
        const L=limbs[i];
        place(L.leg.a,L.leg.a.bind);
        legs(L,feet[i],body[3]);reach(L,i?rArm:lArm,body,rib);
      }
    }
    const dotQ=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w;
    const outgoingHip=new V(),outgoingJoint=new Q();
    let returning=false;
    // Capture the *drawn* skeleton after sole support, before live head,
    // gifts and springs are layered on top. Only these two rows survive
    // between frames, regardless of how often the host changes pads.
    const bones=Object.freeze(list.map(j=>j.n.name)),tail=3+4*list.length;
    list.forEach((j,i)=>{j.offset=3+4*i;});
    const row=()=>({recorded:true,heroId:hero.id,bones,values:new Float64Array(tail+2),
      shoulders:limbs.map(l=>l.shoulder.p.clone()),at:-Infinity});
    let older=row(),shown=row();
    function remember(t){
      if(!Number.isFinite(t))return; // offline plates drive the pose without a clock
      if(t>shown.at){const swap=older;older=shown;shown=swap;}
      const values=shown.values,hip=hips.n.position;
      shown.at=t;values[0]=hip.x;values[1]=hip.y;values[2]=hip.z;
      let i=3;
      for(const j of list){
        const q=j.n.rotationQuaternion;
        const norm=1/Math.sqrt(dotQ(q,q));
        values[i++]=q.x*norm;values[i++]=q.y*norm;values[i++]=q.z*norm;values[i++]=q.w*norm;
      }
      for(let k=0;k<2;k++)shown.shoulders[k].copyFrom(limbs[k].shoulder.n.position);
    }
    function forget(){older.at=shown.at=-Infinity;returning=false;}
    function carry(t,next){
      returning=false;
      if(!Number.isFinite(shown.at))return null;
      const origin=row(),out=row(),a=older.values,b=origin.values,q=out.values;
      b.set(shown.values);
      for(let k=0;k<2;k++){
        const leg=limbs[k].leg;
        solePoint(leg,origin,false,leg.contact.prior);
        b[tail+k]=(leg.contact.prior.y-floor)/legLength;
        origin.shoulders[k].copyFrom(shown.shoulders[k]);
      }
      q.set(b);
      const dt=shown.at-older.at;
      const speed=dt>=.003&&dt<.11&&t-shown.at<.135?1/dt:0;
      const velocity=new Float64Array(tail),rate=new Float64Array(list.length);
      const maxHip=1.85*legLength/parentSize;
      for(let k=0;k<3;k++)velocity[k]=clip((b[k]-a[k])*speed,-maxHip,maxHip);
      const shoulderV=origin.shoulders.map((v,i)=>{
        const d=v.subtract(older.shoulders[i]).scaleInPlace(speed),n=d.length();
        return n>.28?d.scaleInPlace(.28/n):d;
      });
      const map=next&&layout(next.bones);
      let range=0;
      for(let n=0,i=3;n<list.length;n++,i+=4){
        const j=list[n],k=map?.offsets.get(j);
        // A reversed pelvis or overhead reach needs longer than a nod.
        if(!/Hand|Foot/.test(bones[n])){
          const v=map?next.values:null,r=j.seen;
          const d=v?b[i]*v[k]+b[i+1]*v[k+1]+b[i+2]*v[k+2]+b[i+3]*v[k+3]:
            b[i]*r.x+b[i+1]*r.y+b[i+2]*r.z+b[i+3]*r.w;
          range=Math.max(range,Math.acos(clip(Math.abs(d)))*2/PI);
        }
        if(!speed)continue;
        // Unit tangent of the shorter great-circle arc at the latest
        // orientation. A change of quaternion sign has zero velocity.
        const dot=b[i]*a[i]+b[i+1]*a[i+1]+b[i+2]*a[i+2]+b[i+3]*a[i+3];
        const sign=dot<0?-1:1,d=clip(Math.abs(dot)),angle=Math.acos(d);
        if(angle<1e-5)continue;
        const inv=1/Math.sin(angle);
        for(let h=0;h<4;h++)velocity[i+h]=(d*b[i+h]-sign*a[i+h])*inv;
        rate[n]=Math.min(angle*speed,j===hips?3.75:5.6);
      }
      function coast(now){
        // Saturate the lead after a few frames. Never retain a chain of
        // clips, replay a late event or request an unrecorded future key.
        const step=coastTime(Math.max(0,now-t+clip(t-shownAt,0,.04)));
        for(let k=0;k<3;k++)q[k]=b[k]+velocity[k]*step;
        for(let n=0,i=3;n<list.length;n++,i+=4){
          if(!rate[n])continue;
          const theta=step*rate[n],x=Math.cos(theta),y=Math.sin(theta);
          let norm=0;
          for(let k=i;k<i+4;k++){q[k]=b[k]*x+velocity[k]*y;norm+=q[k]*q[k];}
          const inv=1/Math.sqrt(norm);
          for(let k=i;k<i+4;k++)q[k]*=inv;
        }
        for(let k=0;k<2;k++){
          shoulderV[k].scaleToRef(step,out.shoulders[k]);
          out.shoulders[k].addInPlace(origin.shoulders[k]);
        }
        return out;
      }
      const shownAt=shown.at;
      return {origin,coast,duration:(next ? .36 : .35)+.23*ramp((range-.25)/.75)};
    }
    function transitionJoint(j,a,weight,stopping=false){
      const b=j.goal,out=j.n.rotationQuaternion;
      // Choose the short rotation once at the cut. Keep each endpoint in
      // its own continuous hemisphere as both move. Searching for whichever
      // arc is nearest last frame can put a nearly straight knee onto a
      // whole-turn arc, then snap it back as the two poses approach.
      if(!j.from){j.from=new Q();j.to=new Q();}
      const sa=returning&&dotQ(a,j.from)<0?-1:1;
      const sb=(returning?dotQ(b,j.to):dotQ(a,b))<0?-1:1;
      j.from.copyFromFloats(sa*a.x,sa*a.y,sa*a.z,sa*a.w).normalize();
      j.to.copyFromFloats(sb*b.x,sb*b.y,sb*b.z,sb*b.w).normalize();
      const d=clip(dotQ(j.from,j.to),-1,1),prev=j.progress;
      j.progress=weight;
      if(!returning)j.nearTurn=false;
      // A moving palm can cross 180 degrees just after Stop. While the
      // outgoing take still owns over 96%, ease from what was drawn
      // instead of forcing the entire long arc before tracking resumes.
      const wristTurn=stopping&&returning&&weight>.96&&weight<prev&&d<-.04&&/^(Left|Right)Hand$/.test(j.n.name);
      if(d<-.996||j.nearTurn||wristTurn){
        // After a whole relative turn the axis is ambiguous. Ease the
        // remaining distance from the last visible orientation, and stay
        // on this branch to the end of the cut instead of jumping back.
        j.nearTurn=true;
        const k=j.offset,toLive=weight<prev;
        const step=toLive?(prev-weight)/prev:(weight-prev)/Math.max(1e-8,1-prev);
        outgoingJoint.copyFromFloats(shown.values[k],shown.values[k+1],shown.values[k+2],shown.values[k+3]);
        Q.SlerpToRef(outgoingJoint,toLive?j.from:j.to,clip(step),out);out.normalize();return;
      }
      if(d>=0){Q.SlerpToRef(j.from,j.to,weight,out);out.normalize();return;}
      const angle=Math.acos(d),inv=1/Math.sin(angle);
      const u=Math.sin((1-weight)*angle)*inv,v=Math.sin(weight*angle)*inv;
      const lo=j.from,hi=j.to;
      out.copyFromFloats(lo.x*u+hi.x*v,lo.y*u+hi.y*v,lo.z*u+hi.z*v,lo.w*u+hi.w*v).normalize();
    }
    function pose(raw,weight,prior=null,target=raw,f=1,stamp,carried=null){
      if(raw?.recorded)recordedGoals(raw);
      else authoredGoals(raw);
      if(!valid(goalHip)||list.some(j=>!valid(j.goal)||!Number.isFinite(j.goal.w)))
        throw Error('dance pose');
      // One reversible write. Never edit the contents of the live tracker,
      // its lower-body mix, or the morph target and secondary-spring nodes.
      hipBefore.copyFrom(hips.n.position);
      for(const {shoulder,shoulderBefore} of limbs)shoulderBefore.copyFrom(shoulder.n.position);
      for(const j of list)j.seen.copyFrom(j.n.rotationQuaternion);
      have=true;
      const mixed=prior&&carried?.values;
      if(mixed){
        outgoingHip.copyFromFloats(mixed[0],mixed[1],mixed[2]);
        V.LerpToRef(outgoingHip,goalHip,f,hips.n.position);
      }else V.LerpToRef(hipBefore,goalHip,weight,hips.n.position);
      // VTBody translates the clavicles for shrugs and breathing. The
      // authored arm solve uses their bind offsets throughout the phrase.
      for(let i=0;i<limbs.length;i++){
        const {shoulder,shoulderBefore}=limbs[i],offset=carried?.shoulders[i];
        if(prior&&offset)V.LerpToRef(offset,shoulder.p,f,shoulder.n.position);
        else V.LerpToRef(shoulderBefore,offset||shoulder.p,weight,shoulder.n.position);
      }
      const handingOver=!!mixed||raw?.recorded&&weight>0&&weight<1;
      for(let i=0;i<list.length;i++){
        const j=list[i],k=j.offset;
        if(mixed){
          outgoingJoint.copyFromFloats(mixed[k],mixed[k+1],mixed[k+2],mixed[k+3]);
          transitionJoint(j,outgoingJoint,f);
        }else if(handingOver)transitionJoint(j,j.seen,weight,!!carried);
        else Q.SlerpToRef(j.seen,j.goal,weight,j.n.rotationQuaternion);
      }
      returning=handingOver;
      if(raw?.recorded)recordedSupport(weight,target,prior,f);
      else if(weight>0&&weight<1)supportFeet(weight,raw[1],raw[3]);
      if(raw?.recorded)remember(stamp);
    }
    function begin(){
      if(!have){returning=false;return;}
      have=false;
      hips.n.position.copyFrom(hipBefore);
      for(const {shoulder,shoulderBefore} of limbs)shoulder.n.position.copyFrom(shoulderBefore);
      for(const j of list)j.n.rotationQuaternion.copyFrom(j.seen);
    }
    return {pose,begin,carry,forget,width:2*width,accepts:bones=>!!layout(bones)};
  }

  // Feed the existing detector even when background shuffle is disabled.
  // A pause or a new source cannot reset an already running phrase.
  function scoreClock(){
    const tracker=G.VTBeat?.createClock?.({spread:6});
    let at=-Infinity,lock=-Infinity,pulse=0,tempo=120,src='',energy=0;
    function audio(f,t,source,k){
      if(!f||!Number.isFinite(t)||!['pc','obs'].includes(source))return;
      if(![f.bass,f.beat,f.kick,f.level].every(Number.isFinite))return;
      if(source!==src||t-at>.8||t<at){tracker?.reset();src=source;lock=-Infinity;energy=0;}
      const dt=clip(t-at,.002,.12);
      at=t;
      energy=mix(energy,clip(.54*f.bass+.20*f.level+.26*Math.max(f.kick,f.beat)),1-Math.exp(-17*dt));
      const a=k||tracker?.push(f,t);
      if(a?.silent){lock=-Infinity;return;}
      if(!a?.locked||!Number.isFinite(a.conf)||a.conf<.36||!Number.isFinite(a.bpm+a.pulse)||a.bpm<70||a.bpm>186)return;
      lock=t;pulse=t-(1-clip(a.pulse))*60/a.bpm;tempo=a.bpm;
    }
    function read(t){
      const good=t>=lock&&t-lock<.62;
      return {tempo:good?tempo:null,phase:good?turn((t-pulse)*tempo/60):null,
        energy:energy*Math.exp(-7*Math.max(0,t-at-.15))};
    }
    return {audio,read};
  }
  // Keep each take close to the dancer's recorded speed. A 165 BPM kick
  // fits the 82.5 BPM pirouette in half time. A slow groove can carry two
  // quick steps per beat. Leave space around each crossover so a wobbling
  // detector cannot keep changing the interpretation of the same song.
  function pulseRate(songBpm,nativeBpm,last=0){
    if(!songBpm)return 0;
    const ratio=songBpm/nativeBpm;
    if(last===.5&&ratio>1.37)return .5;
    if(last===2&&ratio<.73)return 2;
    if(ratio>(last?1.44:Math.SQRT2))return .5;
    if(ratio<(last?1/1.44:Math.SQRT1_2))return 2;
    return 1;
  }

  const seen=new Map();
  let current=null,play=null,latest=-Infinity,suppressUntil=-Infinity,post=null;
  function bind(hero,B,onChange){
    release();
    if(!hero?.spec?.faceit||!hero.lowerBody||!hero.body||!['cat07','hatter15'].includes(hero.id))return;
    const rig=rigFor(hero,B),player=G.RVRecordingPlayer,clips=new Map();
    for(const cue of cues){
      const clip=player?.prepare(hero.id,cue);
      if(clip&&rig.accepts(clip.bones))clips.set(cue,clip);
    }
    // Still acknowledge a working actor when all takes are missing.
    // The board can then distinguish an incomplete install from a lost OBS
    // connection and leave the host's tracking untouched.
    current={hero,rig,clips,clock:scoreClock(),
      unavailable:cues.filter(cue=>!clips.has(cue))};post=onChange;
  }
  function release(){
    current?.rig.begin();
    play=current=post=null;suppressUntil=-Infinity;
  }
  // The strip has sixteen lights independent of the length of the phrase.
  // A final partial beat is a count, but the motion ends at the exact cut.
  function segment(p){return clip(1+Math.floor(p.count*TOTAL/p.clip.beats),1,TOTAL);}
  function ordinal(p){return clip(1+Math.floor(p.count),1,Math.ceil(p.clip.beats));}
  function status(){
    const p=play;
    return p?{cue:p.cue,nonce:p.nonce,state:p.ending?'ending':'playing',handsBlocked:true,
      beat:segment(p),total:TOTAL,progress:clip(p.count/p.clip.beats,0,1),bpm:Math.round(p.bpm),beats:p.clip.beats,
      count:ordinal(p),hooks:true,unavailable:current.unavailable}:
      {cue:'',state:'idle',beat:0,total:TOTAL,bpm:0,hooks:true,handsBlocked:Number.isFinite(suppressUntil),
       unavailable:current?.unavailable||cues};
  }
  function change(){
    if(!play)return;
    // Long phrases can pass multiple count boundaries within a single lamp.
    const n=segment(play)+TOTAL*(ordinal(play)+(play.ending?41:0));
    if(play.report===n)return;
    play.report=n;post?.();
  }
  function finish(t){
    current?.rig.forget();
    play=null;
    // Hold the gesture gate through the longest accepted optical sample.
    // The first real capture after a return cannot bridge an old pinch.
    suppressUntil=t+.235;
    post?.();
  }
  const lensKeys=['width','top','bottom'];
  function handover(p,old,t,next){
    const carry=old?current.rig.carry(t,next):null;
    p.carry=carry;p.prior=carry?.origin||null;
    p.duration=carry?.duration||.435;
    p.entry=old?.weight||0;
    p.previous={...(old?.box||p.envelope)};
    p.entryVelocity=old&&t-old.last<.135?{...old.velocity}:null;
    p.lensLead=p.entryVelocity?clip(t-old.last,0,.04):0;
    p.velocity={width:0,top:0,bottom:0,weight:0};
    p.weight=p.entry;p.box={...p.previous};
    p.poseWeight=p.entry;p.carried=null;p.fade=0;
  }
  function lens(p,elapsed,dt,f,retreat){
    const u=coastTime(elapsed+p.lensLead),v=p.entryVelocity;
    const limit=(v?.weight||0)>0?1-p.entry:p.entry;
    const from=p.entry+(limit>0?limit*Math.tanh((v?.weight||0)*u/limit):0);
    const weight=clip(p.stopAt===null?mix(from,1,f)*retreat:from*(1-f));
    dt+=p.lensLead&&elapsed===dt?p.lensLead:0;
    const gain=dt>=.003&&dt<.11?1/dt:0;
    p.velocity.weight=clip((weight-p.weight)*gain,-4,4);
    p.weight=weight;
    for(const key of lensKeys){
      const base=p.previous[key],drift=.1*Math.tanh((v?.[key]||0)*u/.1);
      const y=mix(base+drift,p.stopAt===null?p.envelope[key]:base,f);
      p.velocity[key]=clip((y-p.box[key])*gain,-1.5,1.5);
      p.box[key]=y;
    }
  }
  function stop(p,t){
    if(!p||p.stopAt!==null)return;
    handover(p,p,t,null);
    if(!p.carry){finish(t);return;}
    p.stopAt=t;p.ending=true;p.last=t;
  }
  function command(hero,m,ms){
    const wall=Date.now(),t=ms*.001;
    if(!m||m.t!=='host-dance'||(!cues.includes(m.cue)&&m.cue!=='stop')||
       !['cat07','hatter15'].includes(m.character)||!Number.isSafeInteger(m.at)||
       wall-m.at>2400||m.at-wall>450||m.at<latest||!Number.isFinite(t)||
       typeof m.nonce!=='string'||!/^[a-zA-Z0-9_.:-]{1,96}$/.test(m.nonce))return false;
    for(const [n,stamp] of seen)if(wall-stamp>3100)seen.delete(n);
    if(seen.has(m.nonce))return false;
    if(seen.size>=160)seen.delete(seen.keys().next().value);
    latest=m.at;seen.set(m.nonce,wall);
    // Consume even a pad arriving while an asset is loading. No queue,
    // sticky state, replay after a reconnect, or automatic cue on music.
    if(!current||current.hero!==hero||!hero.presented||m.character!==hero.id)return false;
    if(m.cue==='stop'||(play?.cue===m.cue&&!play.ending)){
      if(!play){post?.();return true;}
      play.nonce=m.nonce;play.report=0;
      stop(play,t);change();return true;
    }
    const clip=current.clips.get(m.cue);
    if(!clip||G.RVHostGuests?.busy?.()||G.RVMochiLive?.hostBusy?.(hero.id)||G.RVMochiLive?.holding?.()){
      post?.();return false;
    }
    G.RVMochiLive?.disarm?.();
    const a=current.clock.read(t),rate=pulseRate(a.tempo,clip.bpm);
    const initial=clip.sample(0),b=clip.bounds;
    // One fixed envelope per take, including hands, shoes and the travelling
    // root. Blend the old camera too if a new pad interrupts another fade.
    const box={width:b?2*b.x:current.rig.width+2*clip.excursion,
      top:Math.max(hero.anchor.top,b?.top??0),bottom:Math.min(hero.lowerBody.floorY,b?.bottom??0)};
    const next={cue:m.cue,clip,nonce:m.nonce,start:t,last:t,rate,bpm:rate?a.tempo*rate:clip.bpm,count:0,
      raw:initial,target:initial,envelope:box,stopAt:null,ending:false,report:0};
    handover(next,play,t,initial);
    play=next;
    change();return true;
  }
  function begin(hero,ms){
    if(!current||current.hero!==hero)return;
    current.rig.begin();
    if(!play){
      if(Number.isFinite(suppressUntil)&&ms*.001>=suppressUntil){
        suppressUntil=-Infinity;
        // Publish after this frame has projected the live hands. The last
        // count and the first recovered hand can be different pictures.
        const owner=current;
        queueMicrotask(()=>{if(current===owner&&!play)post?.();});
      }
      return;
    }
    const p=play,t=ms*.001,dt=t-p.last;
    if(!Number.isFinite(dt)||dt<0){finish(t);return;}
    if(dt>.82||p.stopAt===null&&t-p.start>p.clip.beats*105/p.clip.bpm+1){
      // After a stalled render, settle from the last visible pose. Never
      // catch up by presenting a stale phrase at a new point in its arc.
      p.stopAt=null;stop(p,t);
      if(!play)return;
    }
    p.last=t;
    if(p.stopAt!==null){
      const elapsed=t-p.stopAt;
      if(elapsed>=p.duration){finish(t);return;}
      const f=silky(elapsed/p.duration);
      lens(p,elapsed,dt,f,1);
      // Cancel the incoming take immediately. The visible pose carries its
      // momentum back to the continually updating live tracker instead.
      p.carried=p.carry.coast(t);p.raw=p.carried;
      p.target=p.carry.origin;p.prior=null;p.fade=1;p.poseWeight=1-f;
      change();return;
    }
    const song=current.clock.read(t);
    // Modest phase correction, never jump to a new count or react to
    // every transient as a step. Ease back to recorded speed without music.
    p.rate=pulseRate(song.tempo,p.clip.bpm,p.rate);
    const desired=p.rate?song.tempo*p.rate:p.clip.bpm,previous=p.bpm;
    p.bpm+=clip(desired-previous,-dt*15,dt*15);
    const advance=dt*(previous+p.bpm)/120;
    p.count+=advance;
    if(song.phase!==null&&Math.abs(desired-p.bpm)<desired*.065){
      // The beat clock reports phase modulo one. Compare in song beats
      // for half time so every second kick cannot pull us a count ahead.
      const error=p.rate===.5 ? .5*turn(song.phase-2*p.count) : turn(song.phase*p.rate-p.count);
      p.count+=clip(error*dt*1.35,-.084*advance,.084*advance);
    }
    const left=p.clip.beats-p.count;
    if(left<=0){finish(t);return;}
    const elapsed=t-p.start,f=silky(elapsed/p.duration);
    const exit=Math.max(.88,.425*p.bpm/60);
    if(left<=exit)p.ending=true;
    lens(p,elapsed,dt,f,silky(left/exit));
    p.target=p.clip.sample(p.count);p.fade=f;
    if(f>=1){p.prior=p.carry=null;}
    p.carried=p.carry?.coast(t)||null;
    // A captured source already includes the old live/clip fraction and
    // the pelvis correction. Applying that fraction a second time snaps
    // through tracking on an interrupted entry or return.
    p.poseWeight=p.carried?1:p.weight;
    p.raw=p.target;
    if(!p.raw?.recorded){finish(t);return;}
    change();
  }
  function apply(hero){
    if(!play?.raw||current?.hero!==hero||play.poseWeight<=0)return 0;
    current.rig.pose(play.raw,play.poseWeight,play.prior,play.target,play.fade,play.last,play.carried);
    return play.weight;
  }
  // Faceit retains the live look, blinks, speech and gift reactions.
  function look(hero,P){return P;}
  function frame(hero,fit,aspect,pullback=1){
    if(!play||play.weight<=0||current?.hero!==hero)return fit;
    const an=hero.anchor,{top,bottom,width}=play.box;
    const h1=Math.max((top-bottom)/.805,1.095*width/Math.max(.30,aspect));
    // A private Talk take can stay close, even in a running capture.
    // Its view weight changes independently of the skeleton handover.
    const shot=play.weight*pullback;
    // Scale the private lens in equal ratios. Ease along the same
    // line of centres so a close-up never snaps on the last few frames.
    const zoom=arguments.length>3 && Math.abs(h1-fit.h)>.01 ?
      (fit.h*Math.pow(h1/fit.h,shot)-fit.h)/(h1-fit.h) : shot;
    const h=mix(fit.h,h1,zoom);
    const y=mix(fit.y,(top+bottom)*.5-.01*h1,zoom);
    // Motion takes the hips away from a chair and restores them on exit.
    // Match its exact weight for the eye limiter and the gift squash pivot.
    const eyeDrop=(fit.eyeDrop||0)*(1-play.weight),bodyMix=mix(fit.bodyMix||0,1,shot);
    // As the hips rise from a chair, the close camera rises with them.
    const centre=y+(fit.eyeDrop||0)*(play.weight-zoom);
    return {h,y:centre,x:fit.x*fit.h*(1-zoom)/h,eye:.5-(an.eye-eyeDrop-centre)/h,eyeDrop,bodyMix,full:bodyMix>0};
  }
  G.RVHostDance=Object.freeze({bind,release,command,begin,apply,look,frame,status,
    audio:(f,ms,source,k)=>{if(current?.clips.size)current.clock.audio(f,ms*.001,source,k);},
    active:()=>!!play,
    // Only the purposefully selected wave may paint the posed wrists.
    // Wait until the large camera move is over. Ending the pad drops the
    // feed immediately and lets the existing cloth fall away naturally.
    silkCue:hero=>current?.hero===hero&&play?.cue==='wave'&&play.raw&&
      !play.ending&&play.weight>.94&&!play.prior ? play.nonce : null,
    ready:hero=>!!current&&current.hero===hero,
    blocksHands:(hero,t)=>current?.hero===hero&&(!!play||t*.001<suppressUntil)
  });
})(window);
