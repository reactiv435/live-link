// CAMERA SOURCE: a camera plugged into this PC (webcam, capture card, virtual camera) as the picture of Face Cam.
// The desk (js/host28/camera-desk.js) names it; the app allows it only after the host pressed Use a camera there.
// camera-open.js keeps it open; camera-view.js frames it to 9:16. No picture ever leaves this page.
(function(root,factory){
  const make=factory();
  if(typeof module==='object'&&module.exports)module.exports=make;
  else root.RVCameraSource=make(root);
})(typeof self!=='undefined'?self:globalThis,()=>function(root,opener){
  'use strict';
  const LIVE=1500,FROZEN=2600;
  let want=null,host=null,ctx=null,video=null,turnOf=0,run=0;
  let fresh=false,frameAt=-1e9,openedAt=0,drawn=0,aspect=0,size=[0,0],shown=false,looping=false,rate=[];
  const now=()=>root.performance.now();
  const camera=(opener||root.RVCameraOpen)(root,{
    open(s){
      const me=++run;openedAt=now();rate=[];
      if(!video){video=root.document.createElement('video');video.muted=true;video.playsInline=true;}
      video.srcObject=s;
      const onFrame=()=>{
        if(me!==run)return;
        fresh=true;frameAt=now();rate.push(frameAt);if(rate.length>90)rate.shift();
        video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
      return video.play().catch(()=>{});
    },
    close(){run++;fresh=false;if(video){try{video.pause();video.srcObject=null;}catch{}}},
  });
  function gone(){if(!shown)return;shown=false;try{host?.lost?.();}catch{}}
  function draw(){
    if(!want||!host){looping=false;return;}
    root.requestAnimationFrame(draw);
    if(!camera.track()||!(video?.videoWidth>1))return;
    const V=root.RVCameraView,moving=shown&&V?.moving?.()&&now()-frameAt<LIVE;
    if(!fresh&&!moving)return;
    const isNew=fresh;fresh=false;
    const c=host.canvas,dpr=Math.min(2,root.devicePixelRatio||1),W=Math.round((c.clientWidth||720)*dpr),H=Math.round((c.clientHeight||1280)*dpr);
    try{
      if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
      if(!ctx)ctx=c.getContext('2d',{alpha:true,desynchronized:true});
      if(!ctx||ctx.isContextLost?.())return gone();
      const w=video.videoWidth,h=video.videoHeight,rot=want.turn,side=rot===90||rot===270;
      const map=V.paint(ctx,video,w,h,rot,W,H,{direct:true,looking:want.look,name:want.name});
      try{root.RVRealCamera?.warp?.(ctx,W,H,{width:side?h:w,height:side?w:h,mirror:map?.sx<0,map,direct:true});}catch{}
      size=[w,h];aspect=side?h/w:w/h;if(isNew)drawn++;
      shown=true;camera.good();
    }catch{gone();}
  }
  // The waiting screen stays while a new camera is looked at for the first time: which way up it is (the desk knows), and
  // whether its picture has black bars in it. Drawing goes on underneath, so the first picture viewers see is the finished one.
  const checking=()=>want?.wait===true||root.RVCameraView?.holding?.()===true;
  const live=()=>!!want&&shown&&now()-frameAt<LIVE&&!checking();
  return {
    attach(h){host=h;ctx=null;},
    /** {name, turn, look, wait} from the desk, or null = camera off */
    want(o){
      const next=o&&host&&root.navigator?.mediaDevices?o:null;
      if(!next){if(want){want=null;camera.want('');gone();drawn=0;aspect=0;}return;}
      const same=want?.name===next.name;
      want={name:next.name,turn:next.turn||0,look:next.look??next.turn??0,wait:next.wait===true};
      if(!same){gone();drawn=0;aspect=0;frameAt=-1e9;}
      if(!looping){looping=true;root.requestAnimationFrame(draw);}
      camera.want(want.name);
    },
    tick(){
      if(!want)return;
      const t=now();
      if(shown&&t-frameAt>LIVE)gone();
      if(camera.track()&&t-Math.max(frameAt,openedAt)>FROZEN)camera.again();
      camera.tick();
    },
    on:()=>!!want,
    picture:()=>({drawn,aspect,live:live()}),
    status(){
      const ok=live(),n=rate.length;
      return {name:want?want.name:'',live:ok,wait:!ok&&shown&&checking(),problem:ok||!want?'':camera.problem(),w:size[0],h:size[1],fps:n>8?Math.round(10*(n-1)*1000/(rate[n-1]-rate[0]))/10:0};
    },
  };
});
