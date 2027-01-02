// Guided setup. Render only inside the Show board. The avatar receives no preview or guide graphics.
(function(root){
  'use strict';
  const tips={
    center:'Center your face in the frame.',lost:'Move back into view.',straight:'Look straight at the camera.',
    closer:'Move a little closer.',steady:'Stay at your usual distance.',relax:'Relax your mouth and cheeks.',
    eyes:'Open your eyes naturally.',both:'Raise both hands into view.',light:'Turn both palms toward the light.',
    inside:'Keep every fingertip inside the frame.',open:'Open your fingers and face your palms forward.',
    angle:'Face the lens straight on. Check the phone angle.',gaze:'Look at the phone lens for a moment.',brows:'Relax your eyebrows and lips.',source:'Camera changed. Settle in front of the selected camera.',timeout:'Hold a relaxed pose for a moment longer.',picture:'Waiting for new camera frames.',save:'Face measured. Couldn’t save it. Try again.',pose:'Level your phone and face the lens.',tilt:'Level your head. Check the phone’s rotation setting.',apart:'Move your hands farther apart.',hold:'Hold still…',done:'Measured'
  };
  const bones=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0,9]];
  const outline='M-49 72 C-58 43 -68 27 -85 10 C-94 0 -84 -13 -73 -5 L-46 14 L-58 -48 C-61 -67 -42 -70 -38 -52 L-28 -14 L-31 -75 C-32 -92 -12 -94 -11 -76 L-7 -19 L-2 -88 C-1 -103 18 -101 18 -86 L14 -17 L25 -70 C29 -86 47 -81 43 -65 L37 -8 L52 -40 C59 -53 74 -43 69 -29 L54 28 Q49 50 37 72 Z';
  const css=`
#rvFitGuide{width:min(850px,96vw);max-width:none;height:fit-content;max-height:95dvh;overflow:auto;border:1px solid #583b33;padding:0;background:#150f0d;color:#fcf6ef;font:15px/1.45 "Segoe UI",Arial,sans-serif;border-radius:19px;box-shadow:0 27px 95px #000d;letter-spacing:normal}
#rvFitGuide::backdrop{background:#080605da;backdrop-filter:blur(5px)}
#rvFitGuide *{box-sizing:border-box}
#rvFitGuide header,#rvFitGuide footer,#rvFitGuide .fitWide{display:flex;align-items:center;justify-content:space-between;gap:12px}
#rvFitGuide header{padding:16px 23px;background:linear-gradient(100deg,#301311,#17100e 60%);border-bottom:1px solid #49332d}
#rvFitGuide h2{margin:0;font:700 21px/1.25 "DK Chakra Petch","Segoe UI",sans-serif;color:#fff7ec;text-transform:none;letter-spacing:0}
#rvFitGuide header b{padding-right:15px;border-right:1px solid #63443c;margin-right:15px;letter-spacing:1.6px;font:700 13px "DK Chakra Petch","Segoe UI";color:#ffb681;text-transform:uppercase}
#rvFitGuide .fitBody{padding:22px;display:grid;grid-template-columns:1.05fr 1fr;gap:26px;align-items:stretch}
#rvFitGuide .fitView{position:relative;height:clamp(320px,50vh,460px);background:radial-gradient(ellipse at 50% 42%,#3a1e18,#1b100e 65%,#0f0b09);border:1px solid #56332c;overflow:hidden;border-radius:12px;isolation:isolate}
#rvFitGuide .fitView:before{content:"";inset:0;position:absolute;opacity:.32;background-size:30px 30px;background-image:linear-gradient(#e998711d 1px,transparent 1px),linear-gradient(90deg,#e998711d 1px,transparent 1px)}
#rvFitGuide .fitView canvas,#rvFitGuide iframe{position:absolute;inset:0;width:100%;height:100%;margin:0;border:none;pointer-events:none}
#rvFitGuide iframe{z-index:-1;visibility:hidden}
#rvFitGuide .fitTag{position:absolute;top:13px;left:14px;border:1px solid #ffe3bd38;background:#120c0ad9;border-radius:7px;padding:6px 10px;font:700 11px "Segoe UI";color:#f7ead9;letter-spacing:1px;display:flex;align-items:center;gap:7px;text-transform:uppercase}
#rvFitGuide .fitTag svg{width:13px;height:13px;fill:none;stroke:#ffc88f;stroke-width:1.7}
#rvFitGuide .fitSource{position:absolute;bottom:13px;left:50%;transform:translateX(-50%);padding:6px 12px;white-space:nowrap;background:#100b09db;color:#f4decb;border-radius:6px;font:600 12px "Segoe UI"}
#rvFitGuide .fitSide{display:flex;flex-direction:column;justify-content:center;min-width:0;padding:6px 6px 6px 0}
#rvFitGuide .fitSteps{display:flex;gap:16px;padding:0;margin:0 0 22px;list-style:none}
#rvFitGuide .fitSteps li{display:flex;align-items:center;gap:7px;color:#bca59b;font-weight:600;font-size:13px}
#rvFitGuide .fitSteps i{display:grid;place-items:center;font:700 13px "Segoe UI";height:25px;width:25px;border:1px solid #6d5146;border-radius:50%}
#rvFitGuide .fitSteps li[data-state=current]{color:#fff}
#rvFitGuide .fitSteps [data-state=current] i{background:#c91632;border-color:#ff5862;color:white}
#rvFitGuide .fitSteps [data-state=done] i{background:#f3bf7b;border-color:#f3bf7b;color:#301508}
#rvFitGuide h3{font:700 clamp(24px,3vw,32px)/1.1 "DK Chakra Petch","Segoe UI",sans-serif;color:#fff6ed;letter-spacing:-.5px;margin:0;text-transform:none}
#rvFitGuide p{font-size:15px;color:#e2d1c5;margin:10px 0 19px;max-width:39ch;line-height:1.5}
#rvFitGuide .fitMeter{height:8px;background:#49342d;border-radius:7px;overflow:hidden;margin:7px 0 18px}
#rvFitGuide .fitMeter div{background:linear-gradient(90deg,#e7203b,#ff8547,#ffcf78);height:100%;width:0}
#rvFitGuide #rvFitTip{font-size:14px;font-weight:650;color:#ffce8a}
#rvFitGuide #rvFitPct{font-size:14px;font-weight:600;color:#f3dec6}
#rvFitGuide .fitRule{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:#cdb5a8}
#rvFitGuide .fitRule svg{width:18px;height:18px;flex:none;margin-top:1px;fill:none;stroke:#fab466;stroke-width:1.5}
#rvFitGuide footer{border-top:1px solid #432c26;padding:14px 22px;background:#1c1411;flex-wrap:wrap}
#rvFitGuide button,#rvFitOffer button{border:1px solid #684b42;background:#2e201c;color:#ffefe3;padding:10px 17px;border-radius:8px;font:600 14px "Segoe UI";min-width:0;cursor:pointer}
#rvFitGuide button:hover,#rvFitOffer button:hover{border-color:#f7be80}
#rvFitGuide button:focus-visible,#rvFitOffer button:focus-visible{outline:2px solid #ffbd75;outline-offset:3px}
#rvFitGuide #rvFitNext,#rvFitOffer #rvFitFirst{background:linear-gradient(105deg,#c8152c,#a91022);border:1px solid #ed4852;color:#fff}
#rvFitGuide [hidden],#shTab #rvFitOffer[hidden]{display:none!important}
#rvFitGuide #rvFitExit{border:none;color:#ebd8cb;background:none;padding:6px 10px}
#rvFitGuide #rvFitPeek{display:flex;align-items:center;gap:9px;font-size:13px;color:#ecdbd0;cursor:pointer}
#rvFitGuide #rvFitVideo{margin:0;width:17px;height:17px;accent-color:#c8152c}
#rvFitGuide #rvFitStatus{font-weight:600;font-size:13px;color:#eab480}
#rvFitOffer{display:flex;align-items:center;gap:9px;padding:8px 12px;background:linear-gradient(105deg,#371410,#201410);border:1px solid #8a4838;border-radius:8px;flex-wrap:wrap}
#rvFitOffer span{font:500 14px "Segoe UI";color:#f4ded1;flex:1;min-width:220px}
#rvFitOffer button{padding:6px 13px}
#shTab #rvCalibrate{background:linear-gradient(110deg,#961529,#530d19);border:1px solid #ed634e;color:#fff4dd}
@media(max-width:690px){#rvFitGuide .fitBody{grid-template-columns:1fr;gap:15px;padding:15px}#rvFitGuide .fitView{height:32vh;min-height:170px}#rvFitGuide .fitSteps{margin-bottom:10px}#rvFitGuide header b{display:none}#rvFitGuide p{margin:7px 0 12px;max-width:100%}#rvFitGuide .fitSide{padding:0}#rvFitGuide header,#rvFitGuide footer{padding:12px 15px}}
/* Dec 24 evening: one size from the first moment to the last. Every text and key has its own reserved place. */
html dialog#rvFitGuide[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;height:min(760px,95dvh);max-height:none;overflow:hidden}
html dialog#rvFitGuide .fitBody{min-height:0;overflow:auto;scrollbar-gutter:stable;align-items:start}
html dialog#rvFitGuide .fitSide{justify-content:flex-start}
html dialog#rvFitGuide h3{min-height:2.12em}
html dialog#rvFitGuide #rvFitHow{min-height:6em}
html dialog#rvFitGuide #rvFitTip{min-height:2.7em;flex:1}
html dialog#rvFitGuide #rvFitPct{min-width:3.4em;text-align:right}
html dialog#rvFitGuide .fitRule{min-height:4.4em}
html dialog#rvFitGuide footer{min-height:73px;flex-wrap:nowrap}
html dialog#rvFitGuide #rvFitStatus{flex:1}
html dialog#rvFitGuide #rvFitPeek[hidden]{display:flex!important;visibility:hidden}
html dialog#rvFitGuide #rvFitNext[hidden]{display:inline-block!important;visibility:hidden}
@media(max-width:760px){html dialog#rvFitGuide footer{flex-wrap:wrap}html dialog#rvFitGuide h3,html dialog#rvFitGuide #rvFitHow{min-height:0}}
`;
  // True while an open guide needs floor / leg readings (from the Hands step on, so body tracking is warm by the Body step).
  let wantFloor=false;
  function mount(api){
    const el=document.createElement('dialog');
    el.id='rvFitGuide';el.setAttribute('aria-labelledby','rvFitTitle');
    const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
    el.innerHTML=`
<header><h2 id="rvFitTitle"><b id="rvFitSlot"></b><span id="rvFitName">Face &amp; hands</span></h2><button type="button" id="rvFitExit" aria-label="Close calibration">Close ✕</button></header>
<div class="fitBody">
  <div class="fitView">
    <canvas id="rvFitLive" width="720" height="840" aria-hidden="true"></canvas>
    <div class="fitTag"><svg viewBox="0 0 16 16"><rect x="2.5" y="6.5" width="11" height="8" rx="2"/><path d="M5 6V4.5a3 3 0 1 1 6 0V6"/></svg>Host only</div>
    <span class="fitSource" id="rvFitSource"></span>
  </div>
  <div class="fitSide">
    <ol class="fitSteps"><li><i>1</i>Face</li><li><i>2</i>Hands</li><li data-step="body" hidden><i>3</i>Body</li><li><i>3</i>Ready</li></ol>
    <div aria-live="polite"><h3 id="rvFitPrompt"></h3><p id="rvFitHow"></p></div>
    <div class="fitWide"><span id="rvFitTip" aria-live="polite"></span><span id="rvFitPct"></span></div>
    <div class="fitMeter" role="progressbar" aria-label="Calibration progress" aria-valuemin="0" aria-valuemax="100"><div id="rvFitBar"></div></div>
    <div id="rvFitFloor" hidden><b id="rvFitFloorLabel"></b><span id="rvFitFloorHint"></span></div>
    <div id="rvFitCard" class="fitCard" hidden aria-live="polite"><b>Scan complete</b><dl id="rvFitRows"></dl></div>
    <div class="fitRule"><svg viewBox="0 0 20 20"><path d="M10 2l7 3v5c0 4-4 7-7 8-3-1-7-4-7-8V5Z"/><path d="m6 10 3 3 5-6"/></svg><span id="rvFitPrivacy"></span></div>
  </div>
</div>
<footer><label id="rvFitPeek"><input id="rvFitVideo" type="checkbox" checked>Show my camera</label><span id="rvFitStatus"></span><button type="button" id="rvFitSkip" hidden>I’m seated: skip legs</button><button type="button" id="rvFitNext"></button></footer>`;
    document.body.appendChild(el);
    const $=id=>el.querySelector('#rvFit'+id),txt=(id,s)=>{const e=$(id);if(e.textContent!==s)e.textContent=s;};
    const cv=$('Live'),c=cv.getContext('2d');
    const facePath=new Path2D('M0 -87 C-49 -87 -69 -53 -65 -8 Q-60 46 -34 68 Q0 98 34 68 Q60 46 65 -8 C69 -53 49 -87 0 -87 Z');
    const palmPath=new Path2D(outline);
    // PLAYTEST 22: the premium scan art (js/host28/scan-look.js). Every shape fills only as far as the measurement got.
    const L=()=>root.RVScanLook?.ready?.()?root.RVScanLook:null;
    if(root.RVEmblem)cv.insertAdjacentHTML('afterend','<div class="fitWait">'+root.RVEmblem.html('',true)+'</div>');
    const sway=()=>root.matchMedia?.('(prefers-reduced-motion:reduce)').matches?0:.24*Math.sin(performance.now()/1500);
    let phase='',timer=0,src=null,frameAt=0,hands=null,tryAt=0,generation=0,selected=0,busy=false,frameDrawn=-1,lastPic=null,lastPicAt=0;
    // A phone or PC hiccup of a second or two drops the half scan at once, but the page keeps its words, keys and last picture
    // for HOLD ms. Before, every hiccup flashed through "Reconnect your camera" and back.
    const HOLD=2600;
    let shown='',heldUntil=0,gapAt=0,phoneAt=-Infinity,kept=null,keptAt=-Infinity,keptMirror=false;
    const holding=()=>performance.now()<heldUntil;
    function keep(pic,turned){
      kept=kept||document.createElement('canvas');
      const s=Math.min(1,480/Math.max(pic.width,pic.height)),kw=Math.round(pic.width*s),kh=Math.round(pic.height*s);
      if(kept.width!==kw)kept.width=kw;if(kept.height!==kh)kept.height=kh;
      kept.getContext('2d',{alpha:false}).drawImage(pic,0,0,kw,kh);keptAt=performance.now();keptMirror=turned;
    }
    function release(){
      root.RVPhoneFit?.stop('guide');
      if(src){src.remove();src=null;}
      generation++;busy=false;tryAt=0;frameDrawn=-1;lastPic=null;lastPicAt=0;phoneAt=keptAt=-Infinity;if(kept)kept.width=kept.height=1;
      c.clearRect(0,0,cv.width,cv.height);
    }
    let warmUntil=0,started=0,bodyHands=false;
    const privateFit=()=>root.__vt?.st?.srv?.delivery?.privatePreview===true;
    // SHOW 3.1 BODY STEP + SCAN (js/host28/calib-scan.js). Every number below is a measurement. Nothing is stored here.
    const S=()=>root.RVCalibScan;
    let scanner=null;
    const scanNow=()=>scanner||(scanner=S()?.tracker?.()||null);
    let view=null,bodyPlan=false,skipped=false,heldAt=0,bodyAt=0,legsAt=0,bodyNow=null,faceSize=0,legsEnd=null,fitted=null,fittedAt=0,fittedOver=false;
    const hostN=()=>{const a=root.__vt?.settings;return !a||a.mask?'':a.character==='cat07'?'07':a.character==='hatter15'?'15':'';};
    const seatedNow=()=>{const n=hostN();return !!n&&root.__vt.settings['fullBody'+n]===true&&root.VTShowTab?.posture?.(n)==='seated';};
    // Legs are measured only for a 3D host with Full body on and a posture that stands.
    const bodyStep=()=>{
      const n=hostN();
      return !!(n&&privateFit()&&api.native?.()&&root.__vt.settings['fullBody'+n]===true&&!seatedNow()&&root.RVHostCheck?.bodyGuide?.()?.on===true);
    };
    function sitDown(){
      // The existing Seated posture button owns the setting. This guide only presses it.
      const b=[...document.querySelectorAll('#rdPostures button,#rvPosture button')].find(x=>x.textContent.trim()==='Seated'&&!x.disabled);
      b?.click();
      return seatedNow();
    }
    function localSource(){
      if(!['warm','face','hands','faceRetry','handsRetry','body','bodyRetry'].includes(phase)&&!holding()||!$('Video').checked||document.hidden)return null;
      const tracker=api.tracker(),stats=tracker?.stats;
      const now=performance.now(),live=stats?.phone?.live===true;
      if(live)phoneAt=now;
      const isPhone=!bodyHands&&(live||privateFit()&&now-phoneAt<HOLD+400);      // a short gap never closes and reopens the phone picture
      if(isPhone){
        // Only this private board may receive a local monitor. No frame is relayed to Show.
        if(privateFit())return root.RVPhoneFit?.image('guide')||null;
        if(!src&&!busy&&now>=tryAt){
          tryAt=now+1800;busy=true;
          const run=generation;
          fetch('/api/vt/phone',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
            if(run!==generation||!j?.relay?.videoReady||!el.open||!$('Video').checked||document.hidden)return;
            src=document.createElement('iframe');src.setAttribute('aria-hidden','true');src.tabIndex=-1;src.title='Private phone picture';
            src.src='phone-cam.html?mirror=1';cv.parentNode.appendChild(src);
          }).catch(()=>{}).finally(()=>{if(run===generation)busy=false;});
        }
        const draws=src?.contentWindow?.__phoneCam?.state()?.drawn||0;
        if(draws>0&&draws!==frameDrawn){lastPicAt=now;frameDrawn=draws;}
        return draws>0&&now-lastPicAt<500?src.contentDocument.getElementById('c'):null;
      }
      root.RVPhoneFit?.stop('guide');
      if(src||busy)release();
      if(!stats||!(stats.lastFrameAgo>=0&&stats.lastFrameAgo<500)||tracker.settings?.pv==='off')return null;
      const pic=document.getElementById('trk')?.contentWindow?.__tracker?.picture?.();
      // A paired phone shows the face, but the OBS camera owns the palms.
      // Wait for a new thumbnail of that selected source before placing boxes.
      if(bodyHands&&(!root.RVHostCheck?.handCameraReady?.(tracker)||!lastPic)){
        lastPic=pic;lastPicAt=-Infinity;return null;
      }
      if(pic!==lastPic){lastPic=pic;lastPicAt=now;}
      return pic?.width&&now-lastPicAt<500?pic:null;
    }
    function draw(q){
      view=null;
      drawBase(q);
      const lib=S(),scan=scanNow();
      if(!lib||!scan||!view)return;
      // The line sits at this step's measured progress. It moves only when that number moves.
      const pos=lib.scanProgress({phase,face:q.progress,hands:q.progress,body:q.progress,bodyStep:bodyPlan,skipped});
      const now=performance.now(),t=scan.step(pos.y,now,pos.part);
      c.setTransform(2,0,0,2,0,0);
      lib.draw(c,{...view,...pos,moving:t.moving,stalledMs:t.stalledMs,body:bodyNow,turn:sway()});
    }
    function drawBase(q){
      const w=Math.round(cv.clientWidth*2),h=Math.round(cv.clientHeight*2);
      if(!w||!h)return;
      if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
      c.setTransform(2,0,0,2,0,0);
      const W=w/2,H=h/2,u=Math.min(W,H);
      c.clearRect(0,0,W,H);
      const mirror=!privateFit()||root.__vt?.settings?.mirror!==false;
      const look=L();if(look)look.cut=null;
      let video=null,stale=false;
      try{
        video=localSource();
        let turned=mirror&&video!==src?.contentDocument?.getElementById('c');
        if(video)keep(video,turned);
        else if(performance.now()-keptAt<HOLD+400&&$('Video').checked&&!document.hidden){video=kept;turned=keptMirror;stale=true;}
        if(video){
          const s=Math.min(W/video.width,H/video.height),x=(W-video.width*s)/2,y=(H-video.height*s)/2;
          if(look&&(x>1||y>1))look.fill(c,video,W,H,mirror,[x,y,video.width*s,video.height*s]);
          c.save();
          if(turned){c.translate(W,0);c.scale(-1,1);}
          c.drawImage(video,x,y,video.width*s,video.height*s);
          c.restore();
          if(stale){c.fillStyle='rgba(12,5,9,.45)';c.fillRect(x,y,video.width*s,video.height*s);}
        }
      }catch{c.setTransform(2,0,0,2,0,0);video=null;}
      if(!video&&look)look.room(c,W,H);
      const ready=phase==='done',face=phase==='warm'||phase.startsWith('face'),fail=phase.endsWith('Retry'),tracked=q.state==='measuring'||ready;
      const gold=tracked?'#ffcf7f':'#f69a75',warm='#ffebd3',stroke=tracked?'#ffcc86':'#b99881';
      const hm=hands&&performance.now()-frameAt<340?hands:null;
      const handsSeen=hm?.hands?.length||0;
      const usingPhone=privateFit()&&!bodyHands&&api.tracker()?.stats?.phone?.live;
      view={W,H,video:!!video,mirror,face:null,hands:[]};
      const legsPhase=phase.startsWith('body');
      const low=look&&!video&&H<300?(H-44)/H:1;            // a very low window: the drawing moves up, clear of the caption
      const name=stale?'Picture paused':legsPhase&&!video?(bodyNow?.conf>0?'Legs in view':'Looking for your legs'):video?(bodyHands?'OBS camera preview':src||usingPhone?'Phone preview':'Camera preview'):!ready&&usingPhone&&$('Video').checked?(root.RVPhoneFit?.reason()||'Phone tracking guide'):ready?'Setup complete':fail?'Waiting to retry':face?q.guide?'Face detected':'Looking for your face':phase==='hands'?handsSeen+' of 2 hands visible':'Waiting for your camera';
      txt('Source',name);
      c.lineCap='round';c.lineJoin='round';
      function line(points,color,size=1.6){
        c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
        c.strokeStyle=color;c.lineWidth=size;c.stroke();
      }
      const corners=(cx,cy,a,b)=>{
        for(const x of [-1,1])for(const y of [-1,1]){
          const xx=cx+x*a,yy=cy+y*b;
          line([[xx-15*x,yy],[xx,yy],[xx,yy-15*y]],gold,2);
        }
      };
      const ring=(x,y,r,p)=>{
        c.lineWidth=4;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle='#ecb98a22';c.stroke();
        if(p>0){c.beginPath();c.arc(x,y,r,-Math.PI*.5,Math.PI*(2*p/100-.5));c.strokeStyle=gold;c.stroke();}
      };
      if(ready&&look){look.face(c,{x:W/2,y:H*.47*low,a:u*.27*low,b:u*.36*low,p:1,turn:sway()});return;}
      if(ready){
        ring(W/2,H/2,u*.21,100);
        line([[W/2-u*.095,H/2],[W/2-u*.027,H/2+u*.064],[W/2+u*.103,H/2-u*.073]],warm,6);
        return;
      }
      if(face||phase==='connect'){
        const a=q.guide,g=a&&a.length===4?a:null;
        const dx=g?(mirror?1:-1)*(0.5-g[0]/100)*Math.min(W,H*g[3]/100):0;
        const dy=g?(g[1]/100-.5)*Math.min(H,W/Math.max(.15,g[3]/100)):0;
        // The drawn face is the size of the measured one. It eases, so a jumpy reading does not make it pump.
        const at=performance.now();
        if(!g)fitted=null;
        else{const next=video?faceFit(g,W,H,video.width/video.height,mirror):faceShape(g,W,H,false);fitted=ease(fittedOver===!!video&&at-fittedAt<600?fitted:null,next,at-fittedAt);fittedAt=at;fittedOver=!!video;}
        const fa=fitted?.a??u*.27,fb=fitted?.b??u*.36;
        const x=Math.max(fa,Math.min(W-fa,W*.5+dx)),y=Math.max(fb,Math.min(H-fb,H*.5+dy));
        // Eye and mouth checks are lit from the tracker's own verdict. The box is the measured face box.
        const checks={eyes:!!g&&!['eyes','gaze','lost','center'].includes(q.hint),mouth:!!g&&!['relax','brows','lost','center'].includes(q.hint)};
        if(fitted?.size>0)faceSize=fitted.size;
        if(video){
          if(g&&fitted){
            const v=fitted;
            if(look){look.face(c,{x:v.x,y:v.y,a:v.a,b:v.b,p:phase==='face'?q.progress/100:0,over:true,front:true});look.frame(c,v.x,v.y,v.a*1.2,v.b*1.12,tracked);}else corners(v.x,v.y,v.a*1.08,v.b*1.06);
            view.face={x:v.x,y:v.y,a:v.a*1.08,b:v.b*1.06,size:v.size,...checks};
          }
          return;
        }
        if(look){
          if(phase==='connect'||phase==='warm')return;   // the turning emblem is up until there is something to measure
          look.face(c,{x,y:y*low,a:fa*low,b:fb*low,p:phase==='face'?q.progress/100:0,turn:tracked?0:sway()});
          look.frame(c,x,y*low,fa*1.22*low,fb*1.17*low,tracked);
          if(g)view.face={x,y:y*low,a:fa*1.22*low,b:fb*1.17*low,size:fitted.size,...checks};
          return;
        }
        const s=fitted?fa/66:u/332;                        // the plain outline is 66 from its middle to its edge
        c.save();c.translate(x,y);c.scale(s,s);
        c.shadowBlur=tracked?20:0;c.shadowColor='#ffa65c60';c.lineWidth=2;c.strokeStyle=stroke;
        const grad=c.createLinearGradient(0,-87,0,87);grad.addColorStop(0,'#d787602c');grad.addColorStop(1,'#a528131f');
        c.fillStyle=grad;c.fill(facePath);c.stroke(facePath);c.shadowBlur=0;
        c.save();c.clip(facePath);
        for(let i=-5;i<=5;i++){
          const j=13*i;
          line([[-72,j-6],[-37,j+1],[0,j+6],[37,j+1],[72,j-6]],'#ffb98030',1);
          line([[j,-90],[j*1.18,-38],[j*.81,39],[j*.47,88]],'#ffb9802c',1);
        }
        c.restore();
        for(const z of [-1,1]){
          line([[13*z,-20],[25*z,-24],[43*z,-21]],warm,2);
          line([[15*z,-9],[26*z,-12],[40*z,-9],[27*z,-6],[15*z,-9]],stroke,1.5);
          c.fillStyle=gold;c.beginPath();c.arc(27*z,-9,2.3,0,7);c.fill();
          line([[z*28,69],[z*31,91],[z*76,105],[z*89,116]],'#e69d735e',1.6);
        }
        line([[0,-5],[-6,17],[0,21],[7,18]],stroke);
        line([[-20,39],[-6,37],[0,39],[6,37],[20,39]],warm,2);
        line([[-9,44],[0,45],[9,44]],stroke);
        c.restore();
        corners(x,y,79*s,98*s);
        if(g)view.face={x,y,a:79*s,b:98*s,size:fitted.size,...checks};
        return;
      }
      if(legsPhase)return;
      if(!video&&!handsSeen){
        for(const z of [-1,1]){
          const x=W/2+z*u*.25;
          if(look){look.hand(c,look.open(x,H*.53*low,u*.2*low,-z),{ghost:true});continue;}
          c.save();c.translate(x,H/2);c.scale(-z*u/405,u/405);
          c.lineWidth=2;c.setLineDash([6,5]);c.strokeStyle=stroke;c.fillStyle='#ffaf7521';c.fill(palmPath);c.stroke(palmPath);
          c.restore();
        }
      }
      if(!hm)return;
      const aspect=hm.w/hm.h;
      if(!Number.isFinite(aspect)||aspect<.15||aspect>5)return;
      const pair=hm.hands.slice(0,2).map(hand=>root.VTHandGestures.measure(hand,aspect)).filter(Boolean).sort((l,r)=>r.palm[0]-l.palm[0]);
      for(const [i,m] of pair.entries()){
        const points=m.P.map(([x,y])=>spot([x/aspect,y],W,H,aspect,video?video.width/video.height:0,mirror));
        const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
        const tx=(Math.max(...xs)+Math.min(...xs))/2,ty=(Math.max(...ys)+Math.min(...ys))/2;
        if(video){
          const a=10+(Math.max(...xs)-Math.min(...xs))/2,b=10+(Math.max(...ys)-Math.min(...ys))/2;
          // The guide lies on the host's own fingers, so they can see at once that it is their hand being read.
          for(const f of bones){line(f.map(i=>points[i]),'#2b0b12b0',5);line(f.map(i=>points[i]),gold,2.2);}
          for(const [px,py] of points){c.beginPath();c.arc(px,py,2.8,0,7);c.fillStyle=warm;c.fill();}
          if(look)look.frame(c,tx,ty,a,b,tracked);else corners(tx,ty,a,b);
          view.hands.push({x:tx,y:ty,a,b,size:m.size});continue;
        }
        // The outlines act as a magnifying glass when only the tracking feed is available.
        const scale=Math.min(5,.32*W/Math.max(1,Math.max(...xs)-Math.min(...xs)),.44*H/Math.max(1,Math.max(...ys)-Math.min(...ys)));
        const pos=pair.length===2?(i===0?.26:.74):.5;
        for(const pt of points){pt[0]=W*pos+(pt[0]-tx)*scale;pt[1]=H/2+(pt[1]-ty)*scale;}
        if(look)look.hand(c,points,{p:q.progress/100,line:H*(.24+.6*q.progress/100)});else corners(W*pos,H/2,.19*W,.25*H);
        view.hands.push({x:W*pos,y:H/2,a:.19*W,b:.25*H,size:m.size});
        if(look)continue;
        for(const b of bones)line(b.map(i=>points[i]),gold,2.2);
        for(const [x,y] of points){c.beginPath();c.arc(x,y,2.4,0,7);c.fillStyle=warm;c.fill();}
      }
    }
    const copy={
      warm:['Finding your face','Sit or stand where you’ll host. We’ll start once tracking is steady.',''],
      connect:['Turn on your mask','Use the mask and tracker at your usual show distance. Open setup again when you see your avatar.','Back to Show'],
      face:['Relax your face','Look straight ahead with your eyes open and mouth relaxed. Hold for 1½ seconds.',''],
      faceRetry:['Let’s try your face again','Keep your face in the light. If the picture stops, reconnect the tracker on the Show board.','Retry face'],
      hands:['Show both palms','Stay at your usual distance. Hold both hands open and apart for one second.',''],
      handsRetry:['Let’s try your hands again','Your face is set. Bring both wrists and all ten fingertips into the frame.','Retry hands'],
      body:['Stand back for your legs','Stand back until I can see your shoes. Feet flat. Hold still.',''],
      bodyRetry:['Let’s find your legs','Your face and hands are set. Put the phone where it sees you head to shoes, then try again. Seated works without legs.','Retry legs'],
      done:['You’re ready','Face and hands measured.','Back to Show']
    };
    function card(){
      const lib=S(),n=hostN(),box=$('Card');
      if(!lib){box.hidden=true;return;}
      const full=n&&root.__vt.settings['fullBody'+n]===true;
      const body=!n?{state:'none'}:legsEnd?{state:'measured',...legsEnd}:!full?{state:'off'}:seatedNow()?{state:'seated'}:{state:'skipped'};
      const rows=lib.summary({faceSize,span:api.handStatus?.()?.span,body});
      const list=$('Rows');list.textContent='';
      for(const r of rows){
        const dt=document.createElement('dt'),dd=document.createElement('dd'),small=document.createElement('small');
        const plain=L()&&r.ok?{Face:api.saved?.()?'Your resting face is saved':'Measured, for this session only',Hands:api.sessionOnly()?'Measured, for this session only':'Your hand size is saved',Legs:'Both feet found'}[r.k]:'';   // the exact numbers stay one hover away
        dt.textContent=r.k;dt.dataset.ok=String(r.ok);dd.textContent=plain||r.v;small.textContent=plain?'':r.n||'';if(plain)dd.title=[r.v,r.n].filter(Boolean).join(' ');dd.appendChild(small);
        list.append(dt,dd);
      }
      box.hidden=false;
    }
    function setPhase(next){
      if(holding()&&next==='connect'){phase=next;bodyHands=false;hands=null;return;}
      if(holding()&&next==='warm'&&shown==='face'){phase=next;legsEnd=null;skipped=false;bodyPlan=bodyStep();heldUntil=performance.now()+HOLD;return;}
      phase=shown=next;el.dataset.phase=next;heldUntil=0;
      let [title,how,cta]=copy[next];
      const local=privateFit(),stats=local?api.tracker()?.stats:null;
      const phone=local&&(stats?.phone?.live||root.__vt.st.srv.delivery.phoneOnly&&!root.__vt.st.srv.delivery.direct);
      if(next==='hands'){
        bodyHands=!!(local&&api.native?.()&&root.RVHostCheck?.desktopHands?.());
        if(bodyHands)release();
      }else if(next==='body'||next==='bodyRetry')bodyHands=!!(local&&api.native?.()&&root.RVHostCheck?.desktopHands?.());
      else if(next!=='handsRetry')bodyHands=false;
      // Face and hands are already measured: record them before the host walks away from the lens.
      if(next==='body'){heldAt=0;bodyAt=legsAt=performance.now();bodyNow=null;legsEnd=null;skipped=false;api.complete?.();}
      if(next==='face'||next==='warm'){legsEnd=null;skipped=false;bodyPlan=bodyStep();}
      const floorNow=bodyPlan&&(next.startsWith('hands')||next.startsWith('body'));
      if(floorNow!==wantFloor){wantFloor=floorNow;try{root.__vt?.sendAvatar?.();}catch{}}
      if(api.native?.()){
        if(next==='connect'){title='Check OBS & camera';how='Make sure OBS is open with your camera visible in the show scene.';cta='Back';}
        if(next==='face')how='Look straight ahead with your eyes open and mouth relaxed. Hold for two seconds.';
        if(next==='faceRetry')how='Keep your whole face in the light. Check that the camera picture is moving, then try again.';
        if(local&&next==='connect'){
          title='Reconnect your camera';
          how='Use a camera visible in your current OBS scene or reconnect RV Tracker in LIVE Link.';
        }
        if(phone){
          if(next==='warm')how='Frame your face on the phone. Sit or stand as you normally host.';
          if(next==='face')how='Look at your phone with your eyes open and mouth relaxed. Hold for two seconds.';
          if(next==='faceRetry')how='Check your picture and the tip below. Select Retry face when you’re comfortable.';
          if(next==='hands'||next==='handsRetry'){
            how=(bodyHands?'Keep looking at your phone. Show both palms to the selected OBS camera.':
              'Show both palms to your phone.')+' Keep all ten fingers visible and your hands apart for one second.';
          }
        }
      }
      if(next==='faceRetry'&&api.native?.()&&api.faceStatus().hint==='save'){title='Your scan was not saved';how='Your face was measured, but this computer could not save it. Press Retry face. If it stays, check that the disk is not full.';}
      if(next==='body'&&bodyHands)how='Stand back until the OBS camera sees your shoes. Feet flat. Hold still.';
      if(next==='done'){
        if(legsEnd)how='Face, hands and legs measured.';
        else if(skipped)how='Face and hands measured. '+(seatedNow()?'Seated: your legs are animated for you, not tracked.':'Legs were skipped.')+'';
        api.complete?.();
        if(api.preparing?.()){
          title=local&&root.RVHostCheck?.bodyGuide?.()?.on?'Face and hands ready':'Calibration complete';cta=local?'Open private Show':'Back to LIVE Link';
          how=local?
            'Your avatar can follow you. Audio starts off.':
            'Check your picture and the audio meters in OBS.';
        }
      }
      txt('Prompt',title);txt('How',how);txt('Next',cta);
      $('Next').hidden=!cta;
      $('Skip').hidden=!next.startsWith('body');
      if(next==='done')card();else $('Card').hidden=true;
      const finish=phase==='done',paused=next.endsWith('Retry')||next==='connect'||finish;
      $('Peek').hidden=finish||next==='connect';
      txt('Privacy',finish?(api.sessionOnly()?'Your profile could not be saved. Both measurements last for this session.':'Your resting face lasts for this session. Only hand size is saved for '+(api.name?.()||'Host '+selected)+'.'):'This guide stays on the host board. It saves no photos, video or audio.');
      if(api.native?.())txt('Privacy',finish?(api.sessionOnly()?'Face settings saved on this computer. Hand size lasts this session.':'Calibration numbers stay on this computer. No photos, video or audio saved by this guide.'):'Only measurements are saved on this computer. Your preview stays in this guide.');
      const mode=root.__vt?.resumeHands?.()||'off';
      txt('Status',finish?(mode==='off'?'Hand effects stay off':mode.toUpperCase()+' resumes in Show'):'Hand effects paused');
      const bodyItem=el.querySelector('li[data-step=body]');
      bodyItem.hidden=!(bodyPlan||phase.startsWith('body')||skipped||legsEnd);
      txt('Name',bodyItem.hidden?'Face & hands':'Face, hands & body scan');
      [...el.querySelectorAll('.fitSteps li')].filter(item=>!item.hidden).forEach((item,i,list)=>{
        const here=finish?list.length-1:phase.startsWith('body')?2:phase.startsWith('hands')?1:0;
        item.dataset.state=item===bodyItem&&skipped&&finish?'skipped':finish||i<here?'done':i===here?'current':'upcoming';
        item.firstChild.textContent=item.dataset.state==='skipped'?'–':item.dataset.state==='done'?'✓':String(i+1);
      });
      if(paused){if(!next.endsWith('Retry'))release();hands=null;}
      if(cta)$('Next').focus({preventScroll:true});
    }
    // The desk can open this dialog without Setup's slower source watcher.
    // Never finish a partially measured scan on the next camera.
    let measuringSource=null;
    const source=()=>api.native?.()&&root.RVHostCheck?.fitSource?root.RVHostCheck.fitSource():'local';
    // fitSource is [lens and picture, connection count, turn]. Only the connection count changes when the same phone drops out and returns.
    function sameLens(a,b){try{const p=JSON.parse(a),q=JSON.parse(b);return JSON.stringify(p[0])===JSON.stringify(q[0])&&p[2]===q[2];}catch{return false;}}
    function interrupted(){
      if(!el.open||phase==='connect')return false;
      if(api.slot()!==selected){close();return true;}
      const now=performance.now(),at=api.ready()?source():null;
      if(at!==null&&measuringSource===at){gapAt=0;return false;}
      if(phase==='done'){                               // measured and saved: a hiccup of the same phone does not undo it
        if(at!==null&&sameLens(at,measuringSource)){measuringSource=at;gapAt=0;return false;}
        if(at===null){gapAt=gapAt||now;if(now-gapAt<HOLD)return true;}
      }
      pause();return true;
    }
    function update(){
      if(!el.open)return;
      if(api.slot()!==selected)return close();
      const floor=privateFit()&&api.native?.()?root.RVHostCheck?.bodyGuide?.():null;
      $('Floor').hidden=!floor?.on;
      if(floor?.on){
        const state=String(floor.measured);
        if($('Floor').dataset.ok!==state)$('Floor').dataset.ok=state;
        txt('FloorLabel',floor.label);
        txt('FloorHint',floor.hint);
      }
      interrupted();
      if(phase==='connect'&&api.ready()&&source()!==null&&api.flowing())start('face');
      if(phase==='connect'&&heldUntil){
        if(holding()){txt('Tip','Your picture paused. One moment…');draw({});return;}
        heldUntil=0;setPhase('connect');
      }
      if(phase==='warm'){
        if(api.flowing()){
          if(!started)started=performance.now();
          if(performance.now()-started>540){setPhase('face');api.face();}
        }else started=0;
        if(phase==='warm'){
          if(performance.now()>warmUntil)setPhase('faceRetry');
          else {txt('Tip',shown==='face'?'Your picture is back. Look straight ahead.':'Waiting for the tracker…');txt('Pct','');$('Bar').style.width='0';$('Bar').parentElement.setAttribute('aria-valuenow','0');draw({});return;}
        }
      }
      const face=phase.startsWith('face');
      let q=face?api.faceStatus():api.handStatus();
      if(phase==='face'||phase==='hands'){
        if(q.state==='ready'){
          if(face){
            setPhase('hands');api.hands();q=api.handStatus();
          }else setPhase((bodyPlan=bodyStep())?'body':'done');
        }else if(q.state==='retry')setPhase(phase+'Retry');
      }
      let need='';
      if(phase==='body'){
        // Real readiness only: the pose worker's floor and per-leg numbers, read through the Setup check.
        const now=performance.now(),g=root.RVHostCheck?.bodyGuide?.(),lower=api.tracker()?.stats?.lowerBody;
        if(seatedNow()){skipped=true;setPhase('done');}
        else{
          heldAt=g?.measured===true?(heldAt||now):0;
          const b=S()?.bodyProgress(g,lower,heldAt?now-heldAt:0)||{p:0,state:'off',need:''};
          const legs=lower?.legs||null;
          bodyNow={p:b.p,conf:lower?.confidence>0?lower.confidence:0,l:legs?.l||null,r:legs?.r||null,measured:g?.measured===true};
          if(b.p>=60)legsAt=now;
          need=b.need;
          q={state:b.p>=60?'measuring':'waiting',progress:b.p,hint:''};
          if(b.state==='done'){
            legsEnd={l:legs?.l?.c,r:legs?.r?.c,hz:lower?.poseFps>0?lower.poseFps:api.tracker()?.stats?.bodyFps};
            setPhase('done');
          }else if(now-legsAt>45000)setPhase('bodyRetry');
        }
      }else if(phase==='bodyRetry')q={state:'retry',progress:0,hint:''};
      const p=phase==='done'?100:phase==='connect'?0:Math.max(0,Math.min(100,Number(q.progress)||0));
      const tip=phase==='done'?(legsEnd?'Face, hands and legs ready':'Face and hands ready'):phase==='connect'?'No camera picture yet':
        phase==='body'?need:phase==='bodyRetry'?'Legs not found yet':tips[q.hint]||tips[face?'center':'both'];
      const body=phase==='hands'&&privateFit()&&root.__vt.st.fitDesktopAt?api.tracker()?.stats:null;
      const waiting=body?.phone?.live&&(!body.lowerBody?.paired||!body.lowerBody.desktop)&&!p;
      txt('Tip',waiting?'Waiting for the selected OBS camera…':tip);txt('Pct',p+'%');
      $('Bar').style.width=p+'%';$('Bar').parentElement.setAttribute('aria-valuenow',String(p));
      draw(q);
    }
    function pause(){
      if(!el.open||broken||phase==='connect')return;
      api.cancel();hands=null;heldAt=0;gapAt=0;
      if(shown!=='connect')heldUntil=performance.now()+HOLD;
      setPhase('connect');
    }
    function start(phase){
      hands=null;frameAt=0;
      if(phase==='body'){scanNow()?.reset();return setPhase(bodyStep()?'body':'done');}
      if(phase==='face')api.disarm();
      if(phase==='face')measuringSource=source();
      if(!api.ready()||measuringSource===null)return setPhase('connect');
      if(phase==='face'){
        warmUntil=performance.now()+15000;started=0;setPhase('warm');
      }else{setPhase(phase);api.hands();}
    }
    function open(){
      if(el.open)return;
      const phonePreview=privateFit()&&root.RVPhoneFit?.using()&&document.getElementById('rvOwnPreview');
      if(phonePreview)$('Video').checked=phonePreview.checked;
      selected=api.slot();txt('Slot',api.name?.()||'Host '+selected);el.showModal();
      faults=[];
      safe(()=>{api.ack();start('face');update();});
      if(el.open&&!broken)timer=setInterval(()=>safe(update),65);
    }
    // SHOW 3.1 (perf2, Dec 19 playtest "crashes when trying to do the calibration"): a fault in a step can never take the
    // desk down or leave the guide spinning on an error 15 times a second. One fault is retried on the next tick; three
    // within 2 s stop the guide, say so in plain words and leave Close (or Retry) working. Logged once for the app log.
    let faults=[],broken=false;
    function safe(fn){
      if(broken)return;
      try{fn();}
      catch(e){
        const now=performance.now();faults=faults.filter(x=>now-x<2000);faults.push(now);
        if(faults.length===1)console.error('[calibration] step '+(phase||'-')+' failed: '+String(e&&e.message||e).slice(0,160));
        if(faults.length>=3)stopBroken();
      }
    }
    function stopBroken(){
      broken=true;clearInterval(timer);timer=0;
      try{release();}catch{}
      try{api.cancel();}catch{}
      hands=null;phase='faceRetry';
      for(const [id,s] of [['Prompt','Calibration paused'],['How','Something in this step stopped working. Your show is fine. Press Retry to start calibration again, or Close.'],['Tip',''],['Pct',''],['Next','Retry']]){try{const e=$(id);if(e)e.textContent=s;}catch{}}
      try{$('Next').hidden=false;$('Skip').hidden=true;$('Next').focus({preventScroll:true});}catch{}
    }
    function close(){
      if(!el.open)return;
      clearInterval(timer);timer=0;broken=false;faults=[];
      try{release();}catch{}
      hands=null;phase=shown='';heldUntil=gapAt=0;measuringSource=null;
      el.close();
      let safe=false;
      try{safe=api.slot()===selected&&api.ready()&&(api.flowing()||root.RVHostCheck?.canAnimate?.()===true);}catch{}
      try{api.cancel(safe);}catch{}
      if(wantFloor){wantFloor=false;try{root.__vt?.sendAvatar?.();}catch{}}
    }
    $('Video').onchange=()=>{
      const phonePreview=privateFit()&&root.RVPhoneFit?.using()&&document.getElementById('rvOwnPreview');
      if(phonePreview)phonePreview.checked=$('Video').checked;
      safe(()=>{release();update();});
    };
    $('Exit').onclick=close;
    $('Next').onclick=()=>{
      if(broken){broken=false;faults=[];clearInterval(timer);safe(()=>{start('face');update();});if(el.open&&!broken)timer=setInterval(()=>safe(update),65);return;}
      safe(()=>{
      if(interrupted()||holding())return;
      if(phase==='bodyRetry'){start('body');update();}
      else if(phase==='faceRetry'||phase==='handsRetry'){start(phase==='faceRetry'?'face':'hands');update();}
      else {const done=phase==='done';close();if(done)api.finish?.();}
      });
    };
    $('Skip').onclick=()=>{
      if(!phase.startsWith('body'))return;
      safe(()=>{if(interrupted()||holding())return;sitDown();skipped=true;setPhase('done');update();});
    };
    el.addEventListener('cancel',e=>{e.preventDefault();close();});
    root.addEventListener('keydown',e=>{
      if(!el.open)return;
      if(e.code==='Escape'||e.code==='F9'){
        e.preventDefault();if(!e.repeat)close();
      }
      e.stopImmediatePropagation();
    },true);
    root.addEventListener('keyup',e=>{if(el.open)e.stopImmediatePropagation();},true);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&el.open)close();});
    root.addEventListener('pagehide',close);
    return {open,close,pause:()=>safe(()=>{if(phase==='done')interrupted();else pause();}),active:()=>el.open,sample(m){
      if(phase!=='hands'||!Array.isArray(m?.hands))return;
      hands=m;frameAt=performance.now();
    }};
  }
  // The size of the drawn face, half width a and half height b, from the tracker's own reading.
  // guide = [nose across %, nose down %, outer eye corners apart in % of the picture's width, picture width / height %].
  // On the face art the outer eye corners sit .44 of the half width from the middle. size: the face's height in % of the picture's.
  function faceShape(g,W,H,video){
    const u=Math.min(W,H),shape=Math.max(.15,g[3]/100||.5625),picW=Math.min(W,H*shape),picH=picW/shape;
    const real=Math.max(0,Number(g[2])||0)/100*picW/.88;
    // Over the host's own picture it is their size. With no picture to compare it is drawn larger, to be read from a chair.
    const a=video?Math.max(u*.055,Math.min(u*.34,real)):Math.max(u*.17,Math.min(u*.27,real*1.8));
    return {a,b:a*1.32,size:Math.min(100,200*real*1.32/picH)};
  }
  // Where the tracker's picture lies in this window. track, video = width / height. video 0: no picture is drawn.
  // A phone tracks on a 4:3 picture and shows a 16:9 one from the middle of the same lens: they share the long side.
  function pictureBox(W,H,track,video){
    if(!(video>0)){const w=Math.min(W,H*track);return {w,h:w/track};}
    const w=Math.min(W,H*video),h=w/video;
    if(Math.abs(track/video-1)<.04||track<1!==video<1)return {w,h};
    return track<1?{w:h*track,h}:{w,h:w/track};
  }
  function spot(p,W,H,track,video,mirror){
    const b=pictureBox(W,H,track,video);
    return [W/2+(mirror?-1:1)*(p[0]-.5)*b.w,H/2+(p[1]-.5)*b.h];
  }
  // Over the host's own picture the guide is their real face. Proportions of the tracker's own head model, in cm: outer eye corners
  // 4.45 from the middle, cheeks 7.66, forehead to chin 17.67, nose tip .56 under the middle. The old guide took the flat, unrolled
  // face map for a front view and was a third too wide and half too tall.
  function faceFit(g,W,H,video,mirror){
    const u=Math.min(W,H),track=Math.max(.15,g[3]/100||.5625),box=pictureBox(W,H,track,video);
    const eye=Math.max(0,Number(g[2])||0)/200*box.w,a=Math.max(u*.03,Math.min(u*.6,eye*7.664/4.446)),b=a*8.833/7.664;
    const [x,y]=spot([g[0]/100,g[1]/100],W,H,track,video,mirror);
    return {x,y:y-b*.063,a,b,size:Math.min(100,200*b/box.h)};
  }
  function ease(from,to,ms){
    if(!from)return {...to};
    const k=1-Math.exp(-Math.max(0,ms)/160),m=1-Math.exp(-Math.max(0,ms)/45);
    const at=Number.isFinite(from.x)&&Number.isFinite(to.x)?{x:from.x+(to.x-from.x)*m,y:from.y+(to.y-from.y)*m}:{};
    return {...to,...at,a:from.a+(to.a-from.a)*k,b:from.b+(to.b-from.b)*k};
  }
  root.RVFitGuide={mount,floor:()=>wantFloor};
  Object.assign(root.RVFitGuide,{faceShape,faceFit,pictureBox,spot,ease});
})(globalThis);
