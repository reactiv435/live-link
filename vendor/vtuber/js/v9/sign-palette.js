// Operator only. A button can ask for suggestions from the original local
// artwork. Never sample the live canvas (which may already be tinted).
(function(root){
  'use strict';
  const doc=root.document;
  const changed='Your sign changed. Read its colors again.';
  const hidden='Keep this window visible while reading your sign.';
  const failed='Couldn’t read this sign. Check its preview or choose a look by hand.';
  const blank='No clear color match. Check the background key or open All themes.';
  const none=reason=>({ids:[],reason});
  let previous='',revision=0,active=null;

  function selection(){
    try{
      const card=root.VTSignCard,s=root.VTSign.cleanSign(card.placement.current().sign);
      if(!s)return null;
      const entry=card.debug?.list?.find(v=>v.name===s.file);
      // Position, visibility and screen size do not change the artwork.
      const mark=JSON.stringify([card.debug?.ctx?.st?.srv?.lookScope,s.file,card.debug?.mediaRevision,entry?.at,entry?.size,s.crop,s.key,s.strength,s.soft,s.spill]);
      if(mark!==previous){previous=mark;revision++;}
      return {s,token:String(revision)};
    }catch(_){return null;} // Card not mounted yet.
  }
  function key(){const q=selection();if(!q)previous='';return q?.token||'';}

  function hue(r,g,b){
    const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
    return d?(360+60*(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d))%360:0;
  }
  const distance=(a,b)=>180-Math.abs(Math.abs(a-b)-180);
  function swatch(hex){
    const n=parseInt(hex.slice(1),16);
    return hue(n>>16,n>>8&255,n&255);
  }
  function sampler(s,layer,palettes){
    // Accent and selected state identify the family. The secondary edge
    // can be complementary, so matching it alone would mislabel a sign.
    const colors=Object.entries(palettes).filter(([id])=>!['granite','ember','broadcast','crown'].includes(id))
      .map(([id,p])=>({id,h:swatch(p[1]),deep:swatch(p[7]),weight:0}));
    const keyHue=swatch(s.key),greenKey=distance(keyHue,120)<38;
    let neutral=0,gold=0,ivory=0,purple=0;
    function add(data){
      for(let i=0;i<data.length;i+=4){
        if(data[i+3]<155)continue;
        const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
        if(Math.max(r,g,b)<.15||Math.min(r,g,b)>.91)continue;
        // Reject green fringes before de-spill can turn them into silver.
        if(greenKey&&g>Math.max(r,b)+.035&&distance(hue(r,g,b),keyHue)<20)continue;
        const {a,rgb}=layer.keyPixel([r,g,b],s);
        const opacity=a*data[i+3]/255;
        if(opacity<.60)continue;
        const hi=Math.max(...rgb)/a,lo=Math.min(...rgb)/a,d=hi-lo;
        if(hi<.16)continue;
        const h=hue(...rgb),sat=d/hi;
        // Warm ivory can identify the lettering alongside red. It must
        // never make a white background vote for a golden theme.
        if(h>=24&&h<=58&&hi>.82&&d>.085&&sat<.29){ivory+=opacity*.5;continue;}
        if(lo>.83)continue;
        if(d<.065||sat<.14){
          if(hi>.22&&hi<.82&&opacity>.85)neutral++;
          continue;
        }
        const amount=opacity*d;
        if(h>=29&&h<64&&sat>.41)gold+=amount;
        if(h>=244&&h<316&&sat>.25)purple+=amount;
        let closest=null,cost=49;
        for(const c of colors){
          let gap=Math.min(distance(h,c.h),distance(h,c.deep)+4);
          // A saturated royal blue is deeper than the panel highlight.
          if(c.id==='blue'&&sat>.6)gap=Math.min(gap,distance(h,234)+4);
          if(c.id==='sepia'||c.id==='field')gap+=Math.max(0,sat-(c.id==='field' ? .58 : .36))*36;
          else if(c.id==='gold'||c.id==='lime')gap+=Math.max(0,.64-sat)*32;
          if(gap<cost){closest=c;cost=gap;}
        }
        if(closest)closest.weight+=amount*(1-cost/64);
      }
    }
    function result(){
      // Resolve families with similar reds or golds by the second ink.
      // A few edge pixels may never change the winning look.
      const threshold=Math.max(2,...colors.map(c=>c.weight*.12));
      const picks=[],ranked=colors.filter(c=>c.weight>=threshold)
        .map(c=>{
          const enough=Math.max(2,c.weight*.11);
          let id=c.id,boost=0;
          if(id==='crimson'&&Math.max(gold,ivory,purple)>=enough){
            boost=Math.max(gold,ivory,purple);
            if(boost===ivory&&palettes.broadcast)id='broadcast';
            else if(boost===purple&&palettes.ember)id='ember';
          }else if(id==='gold'&&purple>=enough&&palettes.crown){
            id='crown';boost=purple*.65;
          }
          return {...c,id,weight:c.weight+boost};
        }).sort((a,b)=>b.weight-a.weight);
      for(const c of ranked){
        if(picks.length===3)break;
        if(!picks.some(p=>distance(p.h,c.h)<14))picks.push(c);
      }
      const ids=picks.map(p=>p.id);
      if(!ids.length&&neutral>=14&&palettes.granite)ids.push('granite');
      return ids.length?{ids,reason:''}:none(blank);
    }
    return {add,result};
  }

  // Reuse the same paused decoder for a small, desk-only preview of the crop.
  // No media, thumb or file URL belongs in the appearance record or public feed.
  function thumbnail(el,box,layer,s){
    const [x,y,sw,sh]=box,k=Math.min(232/sw,92/sh,1),c=doc.createElement('canvas');
    c.width=Math.max(1,Math.round(k*sw));c.height=Math.max(1,Math.round(k*sh));
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(el,x,y,sw,sh,0,0,c.width,c.height);
    const im=ctx.getImageData(0,0,c.width,c.height),p=im.data;
    for(let i=0;i<p.length;i+=4){
      if(!p[i+3])continue;
      const {a,rgb}=layer.keyPixel([p[i]/255,p[i+1]/255,p[i+2]/255],s);
      p[i+3]*=a;
      if(a>.01){
        p[i]=rgb[0]*255/a;p[i+1]=rgb[1]*255/a;p[i+2]=rgb[2]*255/a;
      }else p[i+3]=0;
    }
    ctx.putImageData(im,0,0);
    return c;
  }
  function read(withPreview=false){
    const source=selection(),layer=root.VTSignLayer,palettes=root.RVColours?.palettes;
    if(active&&active.token!==source?.token)active.cancel();
    if(!source)return Promise.resolve(none('Choose a video or picture in Show Sign first.'));
    if(doc.hidden)return Promise.resolve(none(hidden));
    if(!layer?.keyPixel||!layer.fileUrl||!palettes)return Promise.resolve(none(failed));
    if(active){if(withPreview===true)active.preview=true;return active.promise;}
    const {s,token}=source,video=root.VTSign.signIsVideo(s.file);
    const job=active={token,preview:withPreview===true};
    job.promise=new Promise(resolve=>{
      let el,canvas,timer,frames=0,closed=false,scan;
      const start=performance.now();
      function finish(result){
        if(closed)return;
        closed=true;clearInterval(timer);
        doc.removeEventListener('visibilitychange',check);
        root.removeEventListener('pagehide',leave);
        if(el){
          el.onload=el.onerror=el.onloadeddata=el.onseeked=null;
          try{el.removeAttribute('src');if(video)el.load();}catch(_){}
        }
        if(canvas)canvas.width=canvas.height=0;
        if(active===job)active=null;
        resolve(result);
      }
      const leave=()=>finish(none(hidden));
      job.cancel=()=>finish(none(changed));
      function check(){
        if(closed)return false;
        if(doc.hidden)leave();
        else if(token!==key())job.cancel();
        else if(performance.now()-start>4200)finish(frames?scan.result():none(failed));
        return !closed;
      }
      try{
        scan=sampler(s,layer,palettes);
        canvas=doc.createElement('canvas');
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        if(!ctx)return finish(none(failed));
        el=doc.createElement(video?'video':'img');
        el.onerror=()=>{if(check())finish(none(failed));};
        const [x,y,x1,y1]=s.crop||[0,0,1,1];
        // openSource normally loops a video. Use only the layer's validated
        // local path and key math, seeking a detached, paused element.
        function sample(){
          if(!check())return;
          try{
            const w=video?el.videoWidth:el.naturalWidth,h=video?el.videoHeight:el.naturalHeight;
            if(!w||!h||root.VTSign.pixelProblem(w,h))return finish(none(failed));
            const sw=w*(x1-x),sh=h*(y1-y),scale=Math.min(88/sw,48/sh,1);
            canvas.width=Math.max(1,Math.round(sw*scale));
            canvas.height=Math.max(1,Math.round(sh*scale));
            ctx.drawImage(el,w*x,h*y,sw,sh,0,0,canvas.width,canvas.height);
            scan.add(ctx.getImageData(0,0,canvas.width,canvas.height).data);
            frames++;
            if(video&&frames<3&&Number.isFinite(el.duration)&&el.duration>.22){
              el.currentTime=el.duration*(frames===1 ? .39 : .74);
            }else{
              const result=scan.result();
              if(job.preview)try{result.still=thumbnail(el,[w*x,h*y,sw,sh],layer,s);}catch{}
              finish(result);
            }
          }catch(_){finish(none(failed));}
        }
        if(video){
          el.muted=el.defaultMuted=true;el.playsInline=true;el.preload='auto';
          el.onloadeddata=()=>{el.onloadeddata=null;el.onseeked=sample;sample();};
        }else el.onload=sample;
        doc.addEventListener('visibilitychange',check);
        root.addEventListener('pagehide',leave);
        timer=setInterval(check,220);
        el.src=layer.fileUrl(s.file);
      }catch(_){finish(none(failed));}
    });
    return job.promise;
  }
  root.RVSignPalette=Object.freeze({read,key});
})(window);
