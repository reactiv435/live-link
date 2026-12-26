// 360 x 640 portrait coordinates. The eye line is the transform origin.
// No frame history, model access, timers or layout reads.
(function(root,make){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=make();
  else if(typeof define==='function'&&define.amd)define([],make);
  else root.RVSpellFace=make();
})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const unit=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=unit(x);return x*x*(3-2*x);};
  function stops(g,a){
    for(let i=0;i<a.length;i+=2)g.addColorStop(a[i],a[i+1]);
    return g;
  }
  const line=(c,x,y,u,v,a)=>stops(c.createLinearGradient(x,y,u,v),a);
  function light(c,x,y,r,a){
    const g=stops(c.createRadialGradient(x,y,0,x,y,r),a);
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function fill(c,color){c.fillStyle=color;c.fill();}
  function stroke(c,color,width){c.lineWidth=width;c.strokeStyle=color;c.stroke();}
  function path(c,pts){
    c.beginPath();c.moveTo(pts[0],pts[1]);
    for(let k=2;k<pts.length;k+=2)c.lineTo(pts[k],pts[k+1]);
  }
  function cut(c,pts,color,width){path(c,pts);stroke(c,color,width);}
  function facet(c,pts,color){path(c,pts);c.closePath();fill(c,color);}

  // A glint is the sole mark inside the eye openings. One soft catchlight
  // at ignition, with a strictly limited opacity even on a full beat.
  const coalEye=[0,'#fff8c6',.28,'#ffca58',1,'#ff672000'];
  const iceEye=[0,'#ffffff',.28,'#8af9ff',1,'#3b96ff00'];
  function glint(c,age,fire){
    const k=1-Math.abs(age-(fire ? .37:.61))/.16;
    if(k<=0)return;
    const base=c.globalAlpha;
    c.globalAlpha=base*.235*smooth(k);
    for(const x of [-39,39])light(c,x-1,-1,4.9,fire?coalEye:iceEye);
    c.globalAlpha=base;
  }

  // Cache only fixed artwork, never a frame, a position or a user's pixels.
  // The direct vector path is also used by older Canvas implementations.
  const tiles=new Map();
  function tile(c,key,x,y,w,h,paint){
    if(typeof OffscreenCanvas!=='function'||typeof c.drawImage!=='function'){
      paint(c);return;
    }
    if(!tiles.has(key)){
      let image=null;
      try{
        const target=new OffscreenCanvas(w*2,h*2),ink=target.getContext('2d');
        if(ink){
          ink.scale(2,2);ink.translate(-x,-y);ink.lineJoin=ink.lineCap='round';
          paint(ink);image=target;
        }
      }catch(_){/* use the vector path if offscreen storage is unavailable */}
      tiles.set(key,image);
    }
    const image=tiles.get(key);
    if(image)c.drawImage(image,x,y,w,h);else paint(c);
  }
  // Reflections interrupt and rejoin along individual locks. There is no
  // continuous band between the temples. The crown sits near y = -105.
  const corona=[0,'#ffd978c9',.18,'#ff9228a0',.54,'#ff561951',1,'#eb271000'];
  const heat=[0,'#fe321000',.12,'#ff451fa0',.46,'#ff6222ea',.75,'#ff9c30',1,'#ff460c00'];
  const inner=[0,'#ff7b1500',.24,'#ff9a16c4',.55,'#ffdf61',.77,'#fff4af',1,'#ff750900'];
  const streak=[0,'#ff5a0f00',.15,'#ffae4c70',.44,'#ffdc869d',.71,'#fc72205c',1,'#ff4f1400'];
  function reflected(c){
    light(c,46,-89,45,corona);light(c,79,-63,33,corona);
    const ribbon=line(c,14,-97,95,-48,streak);
    c.beginPath();c.moveTo(14,-84);
    c.bezierCurveTo(55,-105,86,-90,98,-43);
    c.bezierCurveTo(76,-87,56,-93,14,-84);
    fill(c,ribbon);
    c.beginPath();c.moveTo(48,-83);c.quadraticCurveTo(84,-78,96,-36);
    stroke(c,ribbon,1.7);
    c.beginPath();c.moveTo(40,-103);c.quadraticCurveTo(85,-106,107,-55);
    stroke(c,ribbon,1.25);
  }
  function plume(c){
    light(c,0,-10,22,corona);
    const edge=line(c,0,-42,0,4,heat),hot=line(c,0,-29,0,5,inner);
    c.beginPath();c.moveTo(-8,4);
    c.bezierCurveTo(-13,-17,5,-21,-1,-43);
    c.bezierCurveTo(11,-27,-3,-24,5,-15);
    c.quadraticCurveTo(8,-14,10,-24);
    c.bezierCurveTo(13,-15,9,-7,5,4);
    fill(c,edge);
    c.beginPath();c.moveTo(-7,5);
    c.bezierCurveTo(-6,-14,-1,-12,1,-31);
    c.bezierCurveTo(6,-19,-1,-13,5,-10);
    c.quadraticCurveTo(8,-7,2,5);fill(c,hot);
    c.beginPath();c.moveTo(-4,2);c.quadraticCurveTo(-3,-2,1,-13);
    c.quadraticCurveTo(1,-8,4,2);fill(c,hot);
  }
  // x, y, lift, lateral reach. Higher strands and temple sparks crest at
  // different times while the hottest reflection travels through the hair.
  const locks=[[-100,-41,40,-19],[-89,-65,36,-13],[-74,-76,30,-12],[-63,-94,51,-7],
    [-43,-90,29,13],[-26,-105,43,-9],[-13,-88,30,13],[6,-98,58,7],
    [24,-90,34,-10],[43,-103,41,11],[59,-83,36,-14],[79,-77,46,10],
    [86,-56,26,10],[99,-43,47,18]];
  function fireline(c,t,age,beat,still,small){
    const a=c.globalAlpha,pulse=still?0:1-smooth(Math.abs(age-.34)/.29);
    const focus=83*Math.sin(t*1.83-.9),phase=t*4.6,travel=still?0:Math.sin(t*1.83);
    c.save();
    try{
      c.beginPath();c.rect(-158,-194,316,163);c.clip();
      for(const side of [-1,1]){
        c.globalAlpha=a*(still ? .60:.64+.17*side*travel+.13*beat);
        c.scale(side,1);tile(c,'hair',0,-136,114,106,reflected);c.scale(side,1);
      }
      for(let i=0;i<locks.length;i++){
        if(still&&i%2===0)continue;
        const [u,v,lift,reach]=locks[i],z=i*2.39996;
        const wind=Math.sin(phase+z),wave=.5+.5*Math.sin(phase*.78+z);
        const energy=still ? .48:unit(.14+.57*wave*wave+.59*Math.exp(-((u-focus)**2)/1120)+.16*beat+.28*pulse);
        const x=u+(still?0:4.7*wind),y=v-(still?0:3.3*Math.sin(phase*.7-z));
        const width=(.49+.53*energy)*(i%3===0?1.14:.92);
        const height=lift*(still ? .43:.29+energy*.88+.10*Math.sin(t*6.8+z));
        const drift=reach*(.28+.8*energy)+(still?0:5*wind);
        c.save();
        try{
          c.globalAlpha=a*(still ? .73:.46+.54*energy);
          c.translate(x,y);
          c.transform(i%2?-width:width,0,-drift/42,height/42,0,0);
          tile(c,'plume',-23,-45,46,58,plume);
        }finally{c.restore();}
      }
      if(still)return;
      for(let i=0;i<(small?7:13);i++){
        const z=2.39996*i,life=(t*(.59+.12*Math.cos(z))+.618034*i)%1;
        const [u,v]=locks[(i*3+2)%locks.length];
        const x=u*(1+.135*life)+4.8*Math.sin(7*life+z);
        const y=v-14-life*(31+12*Math.sin(z+.8));
        const k=Math.sin(life*Math.PI);
        c.globalAlpha=a*k*(.72+.28*beat);
        cut(c,[x,y,x+.86*Math.sin(5*life+z),y-1.1-1.95*k],i%3?'#fff0aa':'#ff9544',small?1.9:1.32);
      }
    }finally{c.restore();}
  }

  // Both shells have an undercut, sky reflection, black horizon, polished
  // bevels and a recessed sapphire channel. They never bridge the eyes.
  const steel=[0,'#1a2c4b',.1,'#adcae4',.19,'#f5ffff',.255,'#8eaacb',.39,'#324668',
    .45,'#101d37',.49,'#060d20',.54,'#5c7598',.72,'#dcebf4',.8,'#7d94af',.94,'#25344c',1,'#7daaca'];
  const enamel=[0,'#010c25',.32,'#10326e',.53,'#1358bd',.7,'#082658',1,'#000c21'];
  const sapphire=[0,'#fbffff',.16,'#b7fbff',.28,'#44cfff',.52,'#004ef5',.66,'#020d37',.84,'#021532',1,'#a1d9ee'];
  const charge=[0,'#f8ffffee',.12,'#95f4ffb0',.39,'#139aff69',1,'#164dff00'];
  const vein=[0,'#b3fcff00',.16,'#26b3ff',.48,'#d1ffff',.62,'#66eaff',.9,'#207af8',1,'#3191ff00'];
  function trace(c,p,g,k,small){
    cut(c,p,'#03132e',small?6:4.8);
    cut(c,p,'#064edd',small?4.3:3.4);
    cut(c,p,g,(small?2.6:1.65)+k*.55);
  }
  function crown(c,k,side,small){
    const chrome=line(c,91+side*7,-56,101-side*4,23,steel);
    const blue=line(c,72,-28,115,-2,enamel);
    // Temple shell and overhanging outer lip.
    c.beginPath();c.moveTo(72,-44);
    c.quadraticCurveTo(80,-53,95,-58);
    c.lineTo(106,-47);c.quadraticCurveTo(116,-23,115,5);
    c.lineTo(106,23);c.lineTo(91,29);c.lineTo(78,18);
    c.quadraticCurveTo(83,-4,79,-15);
    c.lineTo(69,-37);c.closePath();
    stroke(c,'#07142c8f',4);fill(c,chrome);stroke(c,'#c3e4fc',.85);
    facet(c,[69,-37,72,-44,94,-57,89,-45,76,-30],'#cde7f59c');
    facet(c,[94,-57,106,-47,112,-24,102,-33,92,-39],'#475f79');
    facet(c,[99,-47,105,-43,111,-23,107,-28],'#eeffff');
    facet(c,[114,-1,114,6,106,22,95,26,106,12],'#213348');
    facet(c,[76,-30,88,-43,100,-30,106,4,95,21,83,15,85,-5],blue);
    cut(c,[75,-31,88,-45,101,-31,106,-10],'#f1fdffbe',1.45);
    cut(c,[82,15,94,22,105,8],'#0d1931',2);
    cut(c,[82,17,95,24,105,11],'#ecffffc0',1.1);
    trace(c,[78,-32,86,-38,95,-27,94,-15],line(c,90,-41,97,-13,vein),k,small);
    if(!small)for(let i=0;i<3;i++){
      const y=-24+4.7*i;
      cut(c,[104+.9*i,y,109+.8*i,y-3],'#152944',2.3);
      cut(c,[104+.9*i,y+1,109+.8*i,y-2],'#e3fcffbd',.85);
    }
    // A glass induction coil and its small reflected highlight.
    const eye=stops(c.createRadialGradient(94,-3,0,95,-2,12),sapphire);
    c.beginPath();c.ellipse(95,-2,11,12.5,-.1,0,Math.PI*2);
    fill(c,eye);stroke(c,'#112445',1.3);
    c.beginPath();c.ellipse(95,-2,8.9,10,-.1,-2.61,.72);stroke(c,'#cdfaff',1.4);
    cut(c,[89,-2,92,-6,95,-6],'#f7ffff',1.6);
  }
  function cheek(c,k,side,small){
    const chrome=line(c,77-side*8,15,107,84,steel);
    c.beginPath();c.moveTo(79,14);c.lineTo(91,22);
    c.lineTo(105,17);c.lineTo(109,27);
    c.quadraticCurveTo(98,68,68,89);
    c.lineTo(64,79);c.lineTo(76,55);c.lineTo(78,39);c.lineTo(73,32);
    c.closePath();stroke(c,'#03152bbb',3.4);fill(c,chrome);stroke(c,'#ddfaffce',.9);
    facet(c,[79,15,92,23,105,18,103,27,91,30,76,25],'#546987');
    cut(c,[79,16,91,23,104,19],'#efffff',1.6);
    facet(c,[77,32,88,35,102,26,96,47,70,81,73,68,82,48],line(c,76,34,94,49,enamel));
    facet(c,[108,26,98,52,84,70,68,88,84,65,97,44],'#35567b');
    cut(c,[104,39,96,54,87,65,69,86],'#dff8ff',1.35);
    cut(c,[75,33,80,40,78,55,67,77],'#eefaffbd',1.2);
    trace(c,[100,28,92,39,86,40,89,46,72,73],line(c,95,25,72,75,vein),k,small);
    if(!small)cut(c,[104,30,99,43,92,53],'#000f27',1.5);
  }
  function plate(c,lower,side,age,remain,k,still,small){
    // Slide the cheeks home after the temples. Peel them off first.
    const entry=smooth((age-(lower ? .125:0))/(lower ? .445:.435));
    const exit=smooth((remain-(lower ? .105:0))/(lower ? .495:.47));
    const lock=Math.min(entry,exit);
    if(!still&&lock<=0)return;
    c.save();
    try{
      if(!still&&lock<1){
        const d=1-lock;
        c.globalAlpha*=smooth(3.3*lock);
        c.translate((lower?134:157)*d,(lower?28:-29)*d);
        c.rotate((lower ? .22:-.19)*d);
      }
      const key=(lower?'jaw':'temple')+side+(small?'s':'l');
      if(lower)tile(c,key,60,9,53,84,g=>cheek(g,.30,side,small));
      else tile(c,key,65,-62,54,96,g=>crown(g,.30,side,small));
      const r=lower?6+6*k:11+7*k;
      c.translate(lower?88:94,lower?42:-2);c.scale(r/16,r/16);
      tile(c,'spark',-16,-16,32,32,g=>light(g,0,0,16,charge));
    }finally{c.restore();}
  }
  function lightning(c,t,age,remain,beat,still,small){
    const k=still ? .26:unit(.26+.11*Math.sin(4.2*t)+.6*beat+.38*(1-smooth(Math.abs(age-.59)/.26)));
    for(const side of [-1,1]){
      c.save();
      try{
        c.scale(side,1);
        plate(c,false,side,age,remain,k,still,small);
        plate(c,true,side,age,remain,k,still,small);
        if(!still&&age>=.57&&remain>=.6){
          const b=c.globalAlpha;
          c.globalAlpha=b*(.51+.45*k);
          const w=1.8*Math.sin(18*t+side);
          const wire=[94,8,92+w,14,96+w,15,92,23,96-w,24,93,36];
          cut(c,wire,'#286cffca',3.6);cut(c,wire,'#b9ffff',1.15+1.1*k);
        }
      }finally{c.restore();}
    }
  }
  function draw(c,f){
    if(!c||!f)return false;
    const {x,eye,faceW,faceH,tilt=0,age,remain,t=age,element,alpha=1}=f;
    const fire=element==='fire';
    if((!fire&&element!=='lightning')||![x,eye,faceW,faceH,tilt,age,remain,t,alpha].every(Number.isFinite)||
      faceW<=0||faceH<=0||age<=0||remain<=0||alpha<=0)return false;
    const still=!!f.reduced,beat=still||!Number.isFinite(f.beat)?0:unit(f.beat);
    const fade=smooth(age/(still ? .26:.14))*smooth(remain/(still ? .32:fire ? .48:.16));
    c.save();
    try{
      c.globalAlpha*=unit(alpha)*fade;
      c.globalCompositeOperation='source-over';
      if(c.filter!==undefined)c.filter='none';
      c.shadowColor='rgba(0,0,0,0)';c.lineCap='round';c.lineJoin='round';c.setLineDash([]);
      c.translate(x,eye);c.rotate(tilt);c.scale(faceW/200,faceH/250);
      const small=faceW<78;
      if(fire)fireline(c,still?0:t,age,beat,still,small);
      else lightning(c,t,age,remain,beat,still,small);
      if(!still)glint(c,age,fire);
    }finally{c.restore();}
    return true;
  }
  return Object.freeze({draw});
});
