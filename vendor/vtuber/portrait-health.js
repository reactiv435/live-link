'use strict';
// Inspect only our named scene. Never capture pixels, return source names,
// or modify a collection, even if an old source points at the control desk.
// Transform metadata can rule out a picture, never prove its pixels move.
// OBS uses two anchors. Alignment pins the outer box to position, while
// boundsAlignment places the scaled, cropped image inside that box.
const alignments=new Set([0,1,2,4,5,6,8,9,10]);
const anchor=bits=>bits&1?0:bits&2?1:0.5;
// Clip the rotated image to the four canvas edges. The image and
// canvas share a centre-based coordinate system here. A bounding box
// alone can count a large empty corner of a tilted portrait.
function clippedArea(W,H,x,y,w,h,c,s){
  let points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[
    x+(i*w*c-j*h*s)/2,y+(i*w*s+j*h*c)/2
  ]);
  for(const [axis,sign,limit] of [[0,-1,W/2],[0,1,W/2],[1,-1,H/2],[1,1,H/2]]){
    const next=[];
    let a=points[points.length-1];
    for(const b of points){
      const da=limit-sign*a[axis],db=limit-sign*b[axis];
      if((da>=0)!==(db>=0)){
        const t=da/(da-db);
        next.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
      if(db>=0)next.push(b);
      a=b;
    }
    if(next.length<3)return 0;
    points=next;
  }
  let twice=0,a=points[points.length-1];
  for(const b of points){twice+=a[0]*b[1]-b[0]*a[1];a=b;}
  return Math.abs(twice)/2;
}
function onCanvas(x,{baseWidth:W,baseHeight:H},minimum=0) {
  const {positionX:px,positionY:py,alignment:a,rotation=0,boundsAlignment:b=0}=x;
  if(![W,H,px,py,rotation,x.sourceWidth,x.sourceHeight].every(Number.isFinite)||
      W<=0||H<=0||!alignments.has(a))return null;
  const {cropLeft:l=0,cropRight:r=0,cropTop:t=0,cropBottom:d=0}=x;
  if(![l,r,t,d].every(v=>Number.isFinite(v)&&v>=0))return null;
  const sx=x.scaleX??(x.width??x.sourceWidth)/x.sourceWidth;
  const sy=x.scaleY??(x.height??x.sourceHeight)/x.sourceHeight;
  const sourceW=x.sourceWidth-l-r,sourceH=x.sourceHeight-t-d;
  let w=sourceW*sx,h=sourceH*sy;
  if(!Number.isFinite(w)||!Number.isFinite(h))return null;
  let left=-anchor(a)*w,top=-anchor(a>>2)*h;
  if(x.boundsType!=='OBS_BOUNDS_NONE'){
    const {boundsWidth:bw,boundsHeight:bh}=x;
    if(!alignments.has(b)||![bw,bh].every(n=>Number.isFinite(n)&&n>0))return null;
    // Within a bounds box a mirror changes the image, not its footprint.
    w=Math.abs(w);h=Math.abs(h);
    const fitX=bw/w,fitY=bh/h;
    let scale;
    switch(x.boundsType){
      case 'OBS_BOUNDS_STRETCH': w=bw;h=bh;scale=1;break;
      case 'OBS_BOUNDS_SCALE_INNER': scale=Math.min(fitX,fitY);break;
      case 'OBS_BOUNDS_SCALE_OUTER': scale=Math.max(fitX,fitY);break;
      case 'OBS_BOUNDS_SCALE_TO_WIDTH': scale=fitX;break;
      case 'OBS_BOUNDS_SCALE_TO_HEIGHT': scale=fitY;break;
      case 'OBS_BOUNDS_MAX_ONLY': scale=Math.min(1,fitX,fitY);break;
      default:return null;
    }
    w*=scale;h*=scale;
    if(x.cropToBounds===true){w=Math.min(w,bw);h=Math.min(h,bh);}
    left=-anchor(a)*bw+anchor(b)*(bw-w);
    top=-anchor(a>>2)*bh+anchor(b>>2)*(bh-h);
  }
  // Separating axes of the OBS canvas and rotated image. Mere contact
  // on an edge has no visible area, including at quarter turns.
  const theta=rotation*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const cx=left+w/2,cy=top+h/2;
  const dx=px+c*cx-s*cy-W/2,dy=py+s*cx+c*cy-H/2;
  if(![dx,dy,w,h].every(Number.isFinite))return null;
  // The private Picture must have room for a small visible patch, even
  // across a rotated corner. Inset both rectangles by half the requested
  // diameter on each side. Their remaining overlap can hold that circle.
  // Also reject a sliver of source pixels stretched to fill the screen.
  const u=Math.abs(c),v=Math.abs(s),iw=Math.abs(w)-minimum,ih=Math.abs(h)-minimum;
  if(minimum&&(Math.min(sourceW,sourceH)<minimum||Math.min(iw,ih,W-minimum,H-minimum)<=0))return false;
  const cw=W-minimum,ch=H-minimum;
  const overlaps=(delta,span)=>2*Math.abs(delta)<span-1e-6;
  const visible=overlaps(dx,cw+u*iw+v*ih)&&overlaps(dy,ch+v*iw+u*ih)&&
    overlaps(dx*c+dy*s,iw+u*cw+v*ch)&&overlaps(-dx*s+dy*c,ih+v*cw+u*ch);
  if(!visible||!minimum)return visible;
  // Compare against the smaller area so a complete inset or a deliberate
  // full-canvas crop can qualify. Severe clipping calls for a manual check.
  const fraction=clippedArea(W,H,dx,dy,w,h,c,s)/Math.min(W*H,Math.abs(w*h));
  if(!Number.isFinite(fraction))return null;
  return fraction<.5-1e-9?'manual':true;
}
function createMonitor(call, target, clock=Date.now, below=null) {   // below: the camera and card under the picture (obs-backup.js)
  // Other capture adapters use geometric overlap only.
  const minimum=target.window==='Show 3.1 · Picture:Chrome_WidgetWin_1:electron.exe'?16:0;
  let pending=null, checked=null, key=null, next=0;
  async function inspect() {
    const list=await call('GetSceneList',{});
    const scene=list.scenes.find(s=>s.sceneName===target.scene);
    if(!scene?.sceneUuid){await below?.look([],'',call);return 'missing';}
    const sceneUuid=scene.sceneUuid;
    const program=sceneUuid===list.currentProgramSceneUuid;
    if(!program && sceneUuid!==list.currentPreviewSceneUuid)return 'elsewhere';
    let {sceneItems}=await call('GetSceneItemList',{sceneUuid});
    if(below)sceneItems=await below.look(sceneItems,sceneUuid,call);        // it judges its own two layers; all others are judged here, as ever
    const visible=sceneItems.filter(i=>i.sceneItemEnabled);
    if(!visible.length)return 'hidden';
    if(visible.length>1){
      // Only the dedicated, enabled portrait item is ours to inspect here.
      // Other layers may obscure it. Never look at their settings or try to repair them.
      const own=visible.find(x=>x.sourceName===target.input&&x.inputKind==='window_capture'&&x.sourceUuid);
      if(own){
        try{
          const reply=await call('GetInputSettings',{inputUuid:own.sourceUuid});
          const id=reply?.inputSettings?.window;
          if(reply?.inputKind==='window_capture'&&typeof id==='string'&&id&&id!==target.window)return 'wrong';
        }catch{/* Retain the warning if OBS no longer has this item. */}
      }
      return 'layers';
    }
    const item=visible[0];
    if(!item.sourceUuid || item.inputKind!=='window_capture')return 'custom';
    const inputUuid=item.sourceUuid;
    const settings=await call('GetInputSettings',{inputUuid});
    if(settings.inputKind!=='window_capture'||!settings.inputSettings)return 'unknown';
    if(settings.inputSettings.window!==target.window)return 'wrong';
    const active=await call('GetSourceActive',{sourceUuid:inputUuid});
    const {sceneItemTransform:x}=await call('GetSceneItemTransform',{sceneUuid,sceneItemId:item.sceneItemId});
    if(!active.videoShowing||(program&&!active.videoActive)||!(x?.sourceWidth>0&&x.sourceHeight>0))return 'inactive';
    // OBS may report an active source even if cropped away or moved
    // completely outside the frame. Never move or re-enable it here.
    if(x.width===0||x.height===0||x.scaleX===0||x.scaleY===0||
      (x.cropLeft||0)+(x.cropRight||0)>=x.sourceWidth||
      (x.cropTop||0)+(x.cropBottom||0)>=x.sourceHeight)return 'inactive';
    if(x.boundsType!==undefined){
      const visibleArea=onCanvas(x,await call('GetVideoSettings',{}),minimum);
      if(visibleArea===null)return 'unknown';
      if(!visibleArea)return 'inactive';
      if(visibleArea==='manual')return 'manual';
    }
    // Report explicit changes to the dedicated source after the initial link.
    const s=settings.inputSettings;
    if(item.sourceName===target.input&&(
      (s.method!==undefined&&s.method!==2)||s.priority!==1||
      s.client_area===false||s.cursor===true||s.capture_audio===true))return 'manual';
    if(!program)return 'preview';
    return item.sourceName===target.input&&settings.inputSettings.priority===1?'signal':'manual';
  }
  // Never block the stage or let a response from a former connection win.
  return function sample(identity) {
    const now=clock();
    if(identity!==key){key=identity;checked=null;next=0}
    if(!identity)return '';
    if(!pending && now>=next) {
      next=now+5000;
      pending=inspect().catch(()=>'unknown').then(code=>{
        if(identity===key)checked={code,at:clock()};
      }).finally(()=>{pending=null});
    }
    return checked&&now-checked.at<9000?checked.code:'checking';
  };
}
module.exports={createMonitor};
