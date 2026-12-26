'use strict';
// Only LIVE Link's own private picture scene and exact window. No desktop,
// microphone, display, URL or credentials. This never starts an OBS output.
const fs=require('node:fs');
const path=require('node:path');
let SCENE='LIVE Link · Private 2.9', INPUT='LIVE Link · Picture 2.9';
let WINDOW='Private 2.9 · Picture:Chrome_WidgetWin_1:electron.exe';
const capture={window:WINDOW,method:2,priority:1,client_area:true,cursor:false,
  capture_audio:false,force_sdr:true,compatibility:false};
function fail(reason){throw Object.assign(new Error(reason),{pictureReason:reason})}
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const noOutput=v=>v?.outputActive===false&&!v.outputPaused&&!v.outputReconnecting;
const validSize=v=>Number.isInteger(v)&&v>=128&&v<=16384;
const validOwner=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Show 3.1 names its own scene, input and exact picture window (still one Electron window, never a display).
function useNames(n){
  if(!n)return;
  for(const v of [n.scene,n.input,n.window])if(typeof v!=='string'||v.length<4||v.length>90||/[\x00-\x1f]/.test(v))fail('names');
  if(!/:Chrome_WidgetWin_1:electron\.exe$/.test(n.window))fail('names');
  SCENE=n.scene;INPUT=n.input;WINDOW=n.window;capture.window=WINDOW;
}
function createPictureLink({call,dir,permitted=()=>true,names,below}){   // below: the camera and card LIVE Link itself put under the picture (obs-backup.js)
  useNames(names);
  let inFlight=null;
  const filename=path.join(dir,'portrait-scene.v1.json');
  function receipt(){
    try{
      const row=JSON.parse(fs.readFileSync(filename,'utf8'));
      return row?.v===1&&uuid(row.scene)&&(row.input===null||
        (uuid(row.input)&&Number.isSafeInteger(row.item)&&row.item>=0))?row:null;
    }catch{return null}
  }
  function save(row){
    const tmp=filename+'.'+require('node:crypto').randomUUID()+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(row),{flag:'wx'});fs.renameSync(tmp,filename);
  }
  function authorized(){if(permitted()!==true)fail('picture')}
  async function safe(){
    authorized();
    const [s,r,v,o]=await Promise.all(['GetStreamStatus','GetRecordStatus','GetVirtualCamStatus','GetOutputList'].map(k=>call(k,{})));
    if (![s,r,v].every(noOutput)||!Array.isArray(o?.outputs)||!o.outputs.every(noOutput))fail('active');
    authorized();
  }
  async function run({scope,restore=false,previewOnly=false}={}){
    await safe();
    const [v,list,inputs,studio]=await Promise.all(['GetVideoSettings','GetSceneList','GetInputList','GetStudioModeEnabled'].map(k=>call(k,{})));
    const w=v.baseWidth,h=v.baseHeight,preview=studio.studioModeEnabled;
    if(![w,h].every(validSize))fail('size');
    const start=list.currentProgramSceneUuid,priorPreview=list.currentPreviewSceneUuid;
    if(typeof preview!=='boolean'||!uuid(start)||(preview&&!uuid(priorPreview)))fail('version');
    if(previewOnly&&!preview)fail('studio');
    let row=receipt(),scene=list.scenes.find(s=>s.sceneName===SCENE),src=inputs.inputs.find(s=>s.inputName===INPUT);
    const selected=(preview?priorPreview:start)===row?.scene;
    // Only the last successful, explicit link may be reused. A different
    // scene (including a different Studio preview) always wins on return.
    if(restore&&(!validOwner(scope)||row?.owner!==scope||!row.input||row.preview!==preview||
      !selected||!scene||!src))fail('select');
    if(scene&&(!row||scene.sceneUuid!==row.scene))fail('occupied');
    if(src&&(!scene||src.inputUuid!==row?.input||src.inputKind!=='window_capture'))fail('occupied');
    // The user may choose another scene, change the collection or switch
    // Studio mode while OBS is responding. Never replace a later choice.
    async function destination(selected=false){
      authorized();
      const current=await call('GetCurrentProgramScene',{});
      const [now,mode,size]=await Promise.all(['GetSceneList','GetStudioModeEnabled','GetVideoSettings'].map(k=>call(k,{})));
      const program=selected&&!preview?row.scene:start;
      if(current.currentProgramSceneUuid!==program||now.currentProgramSceneUuid!==program||
        mode.studioModeEnabled!==preview||(preview&&now.currentPreviewSceneUuid!==(selected?row.scene:priorPreview)))fail('changed');
      if(size.baseWidth!==w||size.baseHeight!==h)fail('size');
      const actual=now.scenes.find(s=>s.sceneName===SCENE);
      if(scene?actual?.sceneUuid!==row.scene:!!actual)fail('changed');
    }
    const items=async()=>(await call('GetSceneItemList',{sceneUuid:row.scene})).sceneItems.filter(s=>!below?.ours(s,row.scene));
    if(!scene){
      await destination();
      await safe();
      scene=await call('CreateScene',{sceneName:SCENE});
      if(!uuid(scene.sceneUuid))fail('version');
      row={v:1,scene:scene.sceneUuid,input:null};save(row);
    }
    const previous=await items();
    if(previous.some(s=>!src||s.sourceUuid!==row.input)||previous.length>1)fail('custom');
    if(!src){
      await destination();
      if((await items()).length)fail('changed');
      await safe();
      const r=await call('CreateInput',{sceneUuid:row.scene,inputName:INPUT,inputKind:'window_capture',inputSettings:capture,sceneItemEnabled:false});
      if(!uuid(r.inputUuid)||!Number.isSafeInteger(r.sceneItemId)||r.sceneItemId<0)fail('version');
      row.input=r.inputUuid;row.item=r.sceneItemId;save(row);
    }else if(previous.length!==1||previous[0].sceneItemId!==row.item)fail('custom');
    const input={inputUuid:row.input},item={sceneUuid:row.scene,sceneItemId:row.item};
    async function exactSource(enabled){
      const [rows,settings,windows,sources]=await Promise.all([items(),call('GetInputSettings',input),
        call('GetInputPropertiesListPropertyItems',{...input,propertyName:'window'}),call('GetInputList',{})]);
      if(rows.length!==1||rows[0].sceneItemId!==row.item||rows[0].sourceUuid!==row.input||
        (enabled&&rows[0].sceneItemEnabled!==true))fail('changed');
      const cur=settings.inputSettings;
      if(!sources.inputs.some(s=>s.inputUuid===row.input&&s.inputName===INPUT&&s.inputKind==='window_capture')||
        settings.inputKind!=='window_capture'||!cur||cur.window!==WINDOW||cur.priority!==1||cur.method!==2||
        cur.cursor!==false||cur.capture_audio===true||cur.client_area===false)fail('custom');
      if(windows.propertyItems.filter(q=>q.itemValue===WINDOW&&q.itemEnabled===true).length!==1)fail('picture');
    }
    async function write(k,d,enabled=false){
      await exactSource(enabled);
      await destination();
      // Output status must be the last asynchronous observation before
      // each write. The caller can also invalidate permission via events.
      await safe();
      authorized();
      return call(k,d);
    }
    const transform={positionX:w/2,positionY:h/2,alignment:0,rotation:0,
      cropTop:0,cropBottom:0,cropLeft:0,cropRight:0,scaleX:1,scaleY:1,
      boundsType:'OBS_BOUNDS_SCALE_INNER',boundsAlignment:0,boundsWidth:w,boundsHeight:h};
    const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1;
    const matches=(x,width=w,height=h)=>x&&near(x.positionX,width/2)&&near(x.positionY,height/2)&&
      near(x.boundsWidth,width)&&near(x.boundsHeight,height)&&
      ['boundsType','alignment','rotation','cropTop','cropBottom','cropLeft','cropRight','boundsAlignment'].every(k=>x[k]===transform[k]);
    if(restore){
      // Never re-enable a source the host hid, or undo a deliberate move.
      // Fit a resized canvas only when the old fit is intact.
      await exactSource(true);
      const x=(await call('GetSceneItemTransform',item)).sceneItemTransform;
      if(!matches(x)){
        if(!validSize(row.width)||!validSize(row.height)||!matches(x,row.width,row.height))fail('custom');
        await write('SetSceneItemTransform',{...item,sceneItemTransform:transform},true);
      }
    }else{
      await write('SetSceneItemTransform',{...item,sceneItemTransform:transform});
      await write('SetSceneItemEnabled',{...item,sceneItemEnabled:true});
      if(!selected)await write(preview?'SetCurrentPreviewScene':'SetCurrentProgramScene',{sceneUuid:row.scene},true);
    }
    // Window capture can report a nonzero texture even when the window
    // has disappeared. Require the enabled source, matching transform,
    // active destination and a visible video signal on the same readback.
    for(let i=0;i<16;i++){
      await wait(i===0?400:230);
      authorized();
      const [frame,signal]=await Promise.all([call('GetSceneItemTransform',item),
        call('GetSourceActive',{sourceName:INPUT,sourceUuid:row.input})]);
      const x=frame.sceneItemTransform;
      if(!matches(x))fail('size');
      if(!validSize(x.sourceWidth)||!validSize(x.sourceHeight)||signal?.videoShowing!==true||
        (!preview&&signal.videoActive!==true))continue;
      await exactSource(true);
      await destination(true);
      await safe();
      authorized();
      if(validOwner(scope))save({v:1,scene:row.scene,input:row.input,item:row.item,owner:scope,preview,width:w,height:h});
      return {ok:true,scene:SCENE,preview,width:w,height:h,sourceWidth:x.sourceWidth,sourceHeight:x.sourceHeight,
        pixelsVerified:false};
    }
    fail('waiting');
  }
  return {saved:(scope)=>{const row=receipt();return !!row?.input&&(scope===undefined||validOwner(scope)&&row.owner===scope);},connect(options){
    if(!inFlight)inFlight=run(options).catch(e=>({ok:false,reason:e.pictureReason||'connection',code:Number(e.code)||undefined})).finally(()=>{inFlight=null});
    return inFlight;
  }};
}
module.exports={createPictureLink};
