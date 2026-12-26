(function(w){
  'use strict';
  const unit=x=>Math.min(1,Math.max(0,x));
  const ease=x=>{x=unit(x);return x*x*(3-2*x)};
  function create(){
    // One private tab. The transport cannot deliver microphone samples or
    // frames, only the integer mouth alphabet and two quantized strengths.
    let signal=null,lastSignal=-Infinity,lastCharacter='',at=-Infinity;
    let lastSample=-Infinity,moved=-Infinity,prior=0,priorWidth=0,priorRing=0,closing=0;
    const smoothed=new Float32Array(14);
    function forget(){
      lastCharacter='';at=lastSample=moved=-Infinity;closing=0;smoothed.fill(0);
    }
    function receive(x,time){
      if(!x||!Number.isFinite(time)||!Number.isInteger(x.shape)||x.shape<0||x.shape>14||
         !Number.isInteger(x.weight)||x.weight<0||x.weight>255||
         !Number.isInteger(x.power)||x.power<0||x.power>255){
        signal=null;forget();return;
      }
      signal={shape:x.shape,w:x.weight/255,p:x.power/255};lastSignal=time;
    }
    function apply(id,v,I,{live,stamp,now,mode}){
      if(!signal)return;
      const age=now-lastSignal;
      if(!live||!['cat07','hatter15'].includes(id)||!Number.isFinite(stamp)||!Number.isFinite(now)||
         now-stamp>155||stamp-now>28||age>137||age<0){
        forget();return;
      }
      if(id!==lastCharacter||stamp<lastSample||now-at>180){forget();lastCharacter=id}
      const dt=Number.isFinite(at)?Math.max(0,Math.min(65,now-at)):16;at=now;
      const v2=(a,b)=>(v[a]+v[b])*.5;
      const round=v[I.mouthPucker]+v[I.mouthFunnel];
      const smile=v2(I.mouthSmileLeft,I.mouthSmileRight);
      const stretch=v2(I.mouthStretchLeft,I.mouthStretchRight);
      const width=stretch+smile*.56;
      const closed=v[I.mouthClose],gap=unit(v[I.jawOpen]-closed);
      const pressure=Math.max(v[I.mouthPressLeft],v[I.mouthPressRight]);
      if(stamp!==lastSample){
        const elapsed=stamp-lastSample;
        closing=elapsed<155?prior-gap:0;
        const threshold=Math.max(.026,elapsed*.00061);
        if(elapsed<155&&(Math.abs(gap-prior)>threshold||
          gap>.055&&(Math.abs(width-priorWidth)>.085||Math.abs(round-priorRing)>.075)))moved=now;
        lastSample=stamp;prior=gap;priorWidth=width;priorRing=round;
      }
      // Keep natural seals and smiles. A musician on the speakers, a song
      // playing on the site, a lost face or a static avatar gets no movement.
      const recent=now-moved;
      if(recent>=185||gap<=.016||pressure>.60){smoothed.fill(0);return}
      const gain=ease((185-recent)/92)*ease((137-age)/69)*ease((.6-pressure)/.36)*
        ease((gap-.016)/.075)*(mode==='natural'?.6:mode==='bold'?1.08:1);
      // A spoken transition can occupy only one or two tracker frames.
      // A clear consonant should change the lip contour before the next
      // vowel, while weak guesses and quiet room noise should taper away.
      const confidence=unit(signal.w*(1+.42*(1-signal.w)))*(.21+.79*ease(signal.p*2.1));
      // Two overlapping sound shapes can contribute during a consonant
      // transition. Blend smoothly with the already measured mouth geometry.
      for(let n=0;n<14;n++){
        const goal=signal.shape===n?confidence:0;
        const ms=goal>smoothed[n]?(n===5?10:18):(n===5?17:35);
        smoothed[n]+=(goal-smoothed[n])*(1-Math.exp(-dt/ms));
      }
      const [ah,eh,ee,oh,oo,lip,ss,th,dd,ff,kk,nn,rr,ch]=smoothed;
      // Never fight a clearly rounded or clearly spread mouth. In the
      // ambiguous interval between vowels, use the sound to separate
      // a narrower OO from a wider E, and a lifted lip from a bitten one.
      const wide=unit((eh*.82+ee+ss*.43+ff*.19)*gain)*(1-ease((round-.23)/.42));
      const purse=unit((oo+.76*oh+.54*rr+.52*ch)*gain)*(1-ease((width-.13)/.34))*
        (.42+.58*ease((round-.025)/.22));
      // The camera divides a vowel between a jaw and two independently
      // moving rims. A lifted lip can leave very little jaw travel. Gate
      // consonants on the total opening or a guessed TH will erase EE.
      const aperture=gap+.32*v2(I.mouthUpperUpLeft,I.mouthUpperUpRight)+
        .38*v2(I.mouthLowerDownLeft,I.mouthLowerDownRight)+.31*v[I.mouthFunnel];
      const contact=1-ease((aperture-.19)/.26);
      const bite=unit((ss+.65*th+.62*dd+.44*nn+ff+.48*ch)*gain)*contact;
      const tuck=unit(ff*gain)*contact*(1-ease((round-.2)/.46));
      const open=unit((ah+.45*kk+.21*oh+.16*eh)*gain)*(1-ease((round-.3)/.47));
      const zip=unit(lip*gain)*ease((.31-aperture)/.2)*ease((closing+.008)/.056);
      const add=(k,x)=>{v[k]=unit(v[k]+x*(1-v[k]))};
      const scale=(k,x)=>{v[k]=unit(v[k]*x)};
      // All added movement is bounded in rig space. Do not average away
      // unilateral lip corners, the actor's brow motion, blinks or eye aim.
      const change=.16*open*(1-gap)-gap*(.49*bite+.22*wide+.115*purse);
      const jaw=unit(gap+Math.min(.11,Math.max(-.11,change)));
      v[I.jawOpen]=unit(closed+jaw);
      v[I.mouthClose]=Math.min(v[I.jawOpen],closed+zip*.87*jaw);
      const room=Math.max(0,1.40-round);
      const added=Math.min(room,.65*purse);
      const puck=.35+.41*oo;
      add(I.mouthPucker,added*puck);add(I.mouthFunnel,added*(1-puck));
      for(const side of ['Left','Right']){
        const k=s=>I[s+side];
        add(k('mouthStretch'),.43*wide);
        scale(k('mouthLowerDown'),1-.35*bite-.17*purse-.57*zip);
        add(k('mouthLowerDown'),.145*open+.06*wide);
        scale(k('mouthUpperUp'),1-.29*purse-.3*bite-.63*zip);
        add(k('mouthUpperUp'),.057*wide+.27*tuck);
        add(k('mouthPress'),.38*zip);
        add(k('mouthDimple'),.125*wide);
        // Couple articulation to genuine cheek lift, with the same left/
        // right bias as the smile. Voice never invents an emotion.
        const lift=ease((v[k('mouthSmile')]-.09)/.4);
        add(k('cheekSquint'),lift*(.065*wide+.041*open));
      }
      add(I.mouthRollLower,.52*tuck+.09*ss*gain*contact);
      return true;
    }
    return Object.freeze({receive,apply,clear:()=>receive(null,0)});
  }
  // Speech size. On a phone the whole picture is a third of its size and
  // quiet talk opens the mouth by two or three pixels. Clear and Big widen
  // only an opening that is moving as speech moves: small openings most,
  // large ones little, never past the widest opening the rig already
  // shows. A sealed or pressed mouth, a held smile and a held gape stay as
  // measured, as does every shape other than the jaw. Natural does nothing.
  const SIZE={clear:.55,big:1};
  function createSize(){
    let who='',prior=0,sample=-Infinity,moved=-Infinity,at=-Infinity,talk=0;
    function forget(){who='';prior=0;sample=moved=at=-Infinity;talk=0}
    function apply(id,v,I,{size,live,stamp,now}){
      const step=SIZE[size]||0;
      if(!step||!live||!Number.isFinite(stamp)||!Number.isFinite(now)||now-stamp>180||stamp-now>28){
        forget();return 0;
      }
      if(id!==who||stamp<sample||now-at>180){forget();who=id}
      const closed=v[I.mouthClose],gap=unit(v[I.jawOpen]-closed);
      if(stamp!==sample){
        const elapsed=stamp-sample;
        if(elapsed<155&&Math.abs(gap-prior)>Math.max(.018,elapsed*.00087))moved=now;
        sample=stamp;prior=gap;
      }
      const dt=Number.isFinite(at)?Math.max(0,Math.min(65,now-at)):16;at=now;
      // A held vowel keeps its size for about half a second, then eases
      // back over the next second. A resting smile is never left enlarged.
      const moving=now-moved<450;
      talk+=((moving?1:0)-talk)*(1-Math.exp(-dt/(moving?45:350)));
      if(talk<.004){if(!moving)talk=0;return 0}
      const press=Math.max(v[I.mouthPressLeft],v[I.mouthPressRight]);
      // Closure wins. Lips drawn shut over an open jaw (an M, B or P after
      // LiveSpeech's zip) leave only a sliver of the jaw's opening: at or
      // under 35% of it nothing is added, so the weights stay as measured.
      // With no lip closure the share is 1 and this factor is exactly 1.
      const jaw=unit(v[I.jawOpen]),share=closed>0&&jaw>0?gap/jaw:1;
      const lift=1.4*step*talk*ease((gap-.014)/.06)*ease((.6-press)/.36)*ease((share-.35)/.3);
      const wider=unit(gap*(1+lift*Math.pow(1-gap,1.5)));
      if(!(wider>gap))return 0;
      v[I.jawOpen]=unit(closed+wider);
      return wider-gap;
    }
    return Object.freeze({apply,clear:forget});
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={create,createSize};
  else{
    w.RVSpeechSize=createSize();
    if(w.RVPortraitMonitor)w.RVLiveSpeech=create();
  }
})(globalThis);
