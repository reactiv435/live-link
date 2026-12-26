window.RVWaveDeck=function(api,root){
  'use strict';
  const track=document.getElementById('rdProgress');
  const cv=document.createElement('canvas');
  cv.id='rdRecordedWave'; cv.setAttribute('aria-hidden','true');track.append(cv);
  const playhead=document.createElement('b');
  playhead.className='rd-stylus';track.append(playhead);
  const status=document.createElement('span');status.className='rd-wave-caption';track.append(status);
  const scope=document.createElement('canvas'),buffer=scope.getContext('2d'),ctx=cv.getContext('2d');
  let key='',query=0,peaks=null,pending=false,scheduled=Infinity,attempt=0,dirty=true,printed=-5,lastSec=0;
  const clear=()=>{ctx.clearRect(0,0,cv.width,cv.height);printed=-5;dirty=true};
  const valid=a=>(Array.isArray(a)||ArrayBuffer.isView(a))&&a.length===384&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
  function request(id){
    if(pending||!api?.waveform)return;
    const token=++query; pending=true;attempt++;
    Promise.resolve(api.waveform(id)).then(result=>{
      if(key!==id||query!==token||!result||result.id!==id||!(result.duration>0)||
        !['peaks','low','mid','hi'].every(k=>valid(result[k])))return;
      peaks=result;dirty=true;
      // SHOW 3.1 WAVEFORM ON STREAM: the same decoded peaks for the stage strip (js/v9/stage-wave.js desk half reads this)
      if(window.RVWaveDeck)window.RVWaveDeck.last=Object.freeze({id,duration:result.duration,peaks:result.peaks});
    }).catch(()=>{}).finally(()=>{
      if(query===token){pending=false;scheduled=attempt<2?Date.now()+9000:Infinity}
    });
  }
  function render(w,h){
    const p=peaks,n=p.peaks.length;
    const space=w/n,mid=h*.5,dpr=Math.max(1,Math.min(2,devicePixelRatio));
    scope.width=w;scope.height=h;
    buffer.fillStyle='#08090e'; buffer.fillRect(0,0,w,h);
    // The length is the real peak. The bands share the same extent so no
    // color layer creates a peak where a recording is quiet.
    let peak=.02;
    for(const v of p.peaks)peak=Math.max(v,peak);
    function stick(x,width,amp,c){if(amp<.1)return;buffer.fillStyle=c;buffer.fillRect(x,mid-amp,width,amp*2)}
    const warm=!!root?.classList?.contains('rd-sections');   // Show 3.1 section colours: gold highs, ember mids, no blue
    for(let i=0;i<n;i++){
      const x=Math.floor(space*i),width=Math.max(1,Math.floor(space*(i+1))-x-(space>=3?Math.ceil(space*.13):0));
      const a=Math.pow(p.peaks[i]/peak,.73)*h*.48;
      const low=p.low[i],m=p.mid[i],b=p.hi[i],sum=Math.max(.025,low+m+b);
      const lh=low/sum,mh=m/sum,hh=b/sum;
      const top=lh>.52?'#ff587c':hh>.34?(warm?'#ffc64f':'#82e5ff'):(warm?'#ff8a3c':'#bb8bfa');
      stick(x,width,a,top);
      stick(x,width,a*Math.min(.91,(mh+hh)*1.25),mh>hh?(warm?'#ffb074':'#f499e5'):(warm?'#ffe08f':'#74dfff'));
      stick(x,width,a*Math.min(.78,hh*1.92),'#fff5d6');
    }
    buffer.fillStyle='#f3d9f166';buffer.fillRect(0,mid,w,Math.max(1,dpr*.55));
    // Divisions measure seconds, not an invented BPM or beat grid.
    const unit=p.duration>300?30:p.duration>50?10:5;
    for(let t=0;t<p.duration;t+=unit){
      const x=Math.round(t/p.duration*w),big=t%(unit*3)===0;
      buffer.fillStyle=warm?(big?'#f3ece68a':'#f3ece642'):(big?'#e6ecff8a':'#e6ecff42');buffer.fillRect(x,0,dpr,big?7*dpr:4*dpr);buffer.fillRect(x,h-3*dpr,dpr,3*dpr);
    }
  }
  function paint(song,sec,end){
    const id=song?.id||'';
    if(key!==id){
      query++;key=id;peaks=null;pending=false;attempt=0;scheduled=0;clear();
    }
    if(id&&!peaks&&!pending&&Date.now()>=scheduled&&song?.type!=='video')request(id);
    const actual=end&&sec!=null?Math.min(1,Math.max(0,sec/end)):null;
    const usable=peaks&&(!end||Math.abs(peaks.duration-end)<Math.max(1,end*.01));
    let note=!id?'NO TRACK':pending?'READING AUDIO':!usable?'POSITION':song?.playback?.observedOnly?'ESTIMATED TIME':'';
    if(!usable&&!end)note=!id?'AWAITING TRACK':pending?'READING AUDIO':'TIMING UNAVAILABLE';
    if(status.textContent!==note)status.textContent=note;
    track.dataset.shape=usable?'audio':'time';
    track.setAttribute('aria-label',(usable?'Audio waveform':'Playback position')+(actual===null?' · no timing available':' · '+Math.round(actual*100)+'%'));
    track.title=usable?'Full track · low, mid and high frequencies. Seek on the website player.':id?'Playback timing from the site. No audio waveform available for this source.':'Waiting for a song from the site.';
    playhead.hidden=actual===null;
    if(actual!==null)playhead.style.left=(actual*100)+'%';
    if(!usable||!track.clientWidth||!track.clientHeight)return;
    const scale=Math.max(1,Math.min(2,devicePixelRatio)),w=Math.round(track.clientWidth*scale),h=Math.round(track.clientHeight*scale);
    if(w!==cv.width||h!==cv.height){cv.width=w;cv.height=h;dirty=true}
    const at=actual===null?-1:Math.round(w*actual);
    if(dirty)render(w,h);else if(printed===at)return;
    ctx.drawImage(scope,0,0);
    if(at>0){
      ctx.fillStyle='#00000a8c';ctx.fillRect(0,0,at,h);
      ctx.fillStyle='#ffb456';ctx.fillRect(0,h-2*scale,at,2*scale);
    }
    dirty=false;printed=at;
  }
  return {paint};
};
