// Fitted 07 / 15 recordings. The take contains only local joint orientations,
// a travelling pelvis and two support measurements. No scene or clock here:
// the portrait author and the live pads sample the same fractional beat.
(function(G){
  'use strict';
  const names=new Set(['Hips','Spine','Chest','Neck','Head']);
  for(const side of ['Right','Left']){
    for(const n of ['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot'])names.add(side+n);
    for(const finger of ['Thumb','Index','Middle','Ring','Pinky'])
      for(let i=1;i<=3;i++)names.add(side+'Hand'+finger+i);
  }
  const tail=3+4*names.size,stride=tail+2,cache=new WeakMap();
  const hook=cue=>cue==='mamushi'||cue==='sugar';
  const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const digit=new Int16Array(128).fill(-1);
  for(let i=0;i<letters.length;i++)digit[letters.charCodeAt(i)]=i;

  function unpack(text,length){
    // Decode directly into signed words, also in a bare offline JS context.
    // Explicit little endian and canonical padding avoid truncated frames.
    const bytes=2*length,bits=Math.ceil(bytes*8/6);
    if(typeof text!=='string'||text.length!==4*Math.ceil(bytes/3)||
       text.slice(bits)!=='='.repeat(text.length-bits))return null;
    const out=new Int16Array(length);
    let carry=0,n=0,written=0;
    for(let i=0;i<bits;i++){
      const c=text.charCodeAt(i);
      if(c>=128||digit[c]<0)return null;
      carry=(carry<<6)|digit[c];n+=6;
      if(n>=8){
        n-=8;
        out[written>>1]|=(carry>>n)<<((written&1)*8);
        written++;carry&=(1<<n)-1;
      }
    }
    return written===bytes&&!carry?out:null;
  }
  // Within a clip take the shortest arc. Only a crossfade between moving
  // targets needs a history reference. Translation and heights are linear.
  function interpolate(a,i,b,j,f,out,scale,remap,previous){
    const l=1-f;
    for(const k of [0,1,2,tail,tail+1])out[k]=(a[i+k]*l+b[j+k]*f)*scale;
    for(let k=3;k<tail;k+=4){
      const x=i+(remap?remap[(k-3)>>2]:k),y=j+k;
      const ax=a[x],ay=a[x+1],az=a[x+2],aw=a[x+3];
      const bx=b[y],by=b[y+1],bz=b[y+2],bw=b[y+3];
      const ia=1/Math.sqrt(ax*ax+ay*ay+az*az+aw*aw);
      const ib=1/Math.sqrt(bx*bx+by*by+bz*bz+bw*bw);
      let dot=(ax*bx+ay*by+az*bz+aw*bw)*ia*ib;
      const sign=dot<0?-1:1;
      dot*=sign;
      let u=l,v=f;
      if(dot<.9995){
        const arc=Math.acos(dot),inv=1/Math.sin(arc);
        u=Math.sin(l*arc)*inv;v=Math.sin(f*arc)*inv;
      }
      u*=ia;v*=ib*sign;
      if(previous&&dot<.995){
        // At a half turn the two admissible arcs switch which is shorter.
        // Choose the one continuous with the previous mixed pad frame.
        const arc=Math.acos(-dot),inv=1/Math.sin(arc);
        const s=Math.sin(l*arc)*inv*ia,t=-sign*Math.sin(f*arc)*inv*ib;
        const pa=previous[k]*ax+previous[k+1]*ay+previous[k+2]*az+previous[k+3]*aw;
        const pb=previous[k]*bx+previous[k+1]*by+previous[k+2]*bz+previous[k+3]*bw;
        if(Math.abs(s*pa+t*pb)>Math.abs(u*pa+v*pb)+1e-7){u=s;v=t;}
      }
      const qx=ax*u+bx*v,qy=ay*u+by*v,qz=az*u+bz*v,qw=aw*u+bw*v;
      const r=1/Math.sqrt(qx*qx+qy*qy+qz*qz+qw*qw);
      out[k]=qx*r;out[k+1]=qy*r;out[k+2]=qz*r;out[k+3]=qw*r;
    }
  }
  function decode(heroId,cue,track){
    const {bpm,beats,count,scale,source}=track;
    if(typeof source!=='string'||!source.trim()||!Number.isFinite(bpm)||bpm<60||bpm>180||
       !Number.isFinite(beats)||!Number.isInteger(count)||count<2||scale!==10000||
       !Array.isArray(track.bones)||track.bones.length!==names.size||
       new Set(track.bones).size!==names.size||track.bones.some(n=>!names.has(n)))return null;
    if(hook(cue)){
      // A hook may finish partway through the last count. Native captures
      // and fitted curves include their last sample, even at 120 fps.
      const duration=60*beats/bpm;
      if(beats<16||beats>40||count>4801||count<Math.floor(30*duration)||
         count>1+Math.ceil(120*duration))return null;
    }else if((beats!==8&&beats!==16)||count>4096)return null;
    const bones=Object.freeze(track.bones.slice()),data=unpack(track.frames,count*stride);
    if(!data)return null;
    // Admit a whole take before a pad can start. Bad data in a late frame
    // cannot suddenly take a dancer away from the host in the middle of a song.
    let excursion=0;
    for(let i=0;i<data.length;i+=stride){
      if(Math.abs(data[i])>scale||Math.abs(data[i+2])>scale||
          data[i+1]<-.5*scale||data[i+1]>3*scale)return null;
      excursion=Math.max(excursion,Math.abs(data[i])/scale);
      for(let k=i+3;k<i+tail;k+=4){
        const magnitude=data[k]**2+data[k+1]**2+data[k+2]**2+data[k+3]**2;
        if(Math.abs(magnitude-scale*scale)>.0005*scale*scale)return null;
      }
      for(let k=i+tail;k<i+stride;k++)if(data[k]<-.5*scale||data[k]>3*scale)return null;
    }
    let bounds=null;
    if(track.bounds!=null){
      const {x,top,bottom}=track.bounds;
      if(![x,top,bottom].every(Number.isFinite)||x<=0||x>3||bottom<-.6||top>3.5||top<=bottom)return null;
      bounds=Object.freeze({x,top,bottom});
    }
    function sample(at){
      if(!Number.isFinite(at))return null;
      const countAt=Math.max(0,Math.min(beats,at)),index=countAt*(count-1)/beats;
      const first=Math.min(count-2,Math.floor(index)),offset=first*stride;
      const values=new Float64Array(stride);
      interpolate(data,offset,data,offset+stride,index-first,values,1/scale);
      return {recorded:true,heroId,cue,bpm,beats,count:countAt,bones,values};
    }
    return Object.freeze({heroId,cue,bpm,beats,bones,bounds,excursion,sample});
  }
  function prepare(heroId,cue){
    if(!['cat07','hatter15'].includes(heroId))return null;
    const pack=hook(cue)?G.RVHookDances:
      ['pop','groove','wave','shuffle'].includes(cue)?G.RVRecordedDances:null;
    const track=pack?.[heroId]?.[cue];
    if(!track||typeof track!=='object')return null;
    const entry=cache.get(track);
    if(entry&&entry.heroId===heroId&&entry.cue===cue&&entry.frames===track.frames)return entry.clip;
    const clip=decode(heroId,cue,track);
    cache.set(track,{heroId,cue,frames:track.frames,clip});
    return clip;
  }
  function sample(heroId,cue,count){
    return prepare(heroId,cue)?.sample(count)??null;
  }
  function blend(a,b,t,previous=null){
    if(!a?.recorded||!b?.recorded||a.heroId!==b.heroId||!Number.isFinite(t))return null;
    if(t<=0)return a;
    if(t>=1)return b;
    const values=new Float64Array(stride);
    const order=b.bones.map(n=>3+4*a.bones.indexOf(n));
    const reference=previous?.bones===b.bones?previous.values:null;
    interpolate(a.values,0,b.values,0,t,values,1,order,reference);
    return {...b,values};
  }
  G.RVRecordingPlayer=Object.freeze({sample,prepare,blend});
})(window);
