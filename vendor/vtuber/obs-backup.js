'use strict';
// THE CAMERA UNDER THE SHOW, the OBS half (playtest item 93). In LIVE Link's own scene, from the bottom up:
//   LIVE Link · Backup card     a finished brand still, kept beside the records so that a newer LIVE Link folder cannot empty it
//   the host's camera           his own OBS source once more, or "LIVE Link · Backup camera" when OBS has none
//   LIVE Link · Picture 3.1     as obs-picture.js makes it. It is solid: nothing below shows until its window steps aside
// OBS is written to from a press in Setup only, with every output off, asked again before each single command, and only to
// these two layers. Whatever the host made stays as it is. During a show this file only reads.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const Scene=require('./obs-scene.js');
const CARD='LIVE Link · Backup card',CAMERA='LIVE Link · Backup camera';
const KINDS=[...Scene.CAMERA_KINDS,...Scene.OTHER_CAMERA_KINDS],kindOf=i=>i.unversionedInputKind||i.inputKind;
const LOOP=/obs[\s-]*(virtual[\s-]*)?cam|tiktok live studio/i;             // these would show the show inside itself
const LOOK=30000;                                                          // during a show: one tiny test picture this often
const fail=(reason,more)=>{throw Object.assign(new Error(reason),{backup:{reason,...more}});};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const idle=v=>v?.outputActive===false&&!v.outputPaused&&!v.outputReconnecting;
const size=v=>Number.isInteger(v)&&v>=128&&v<=16384;
/** a camera's own name, from OBS's device id or from the label a browser gives it */
const deviceOf=id=>String(id||'').split(':')[0].replace(/#3A/g,':').replace(/#22/g,'#').trim();
const plain=label=>String(label||'').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,'').trim();

/** the largest 9:16 box of the canvas, in its middle: the shape of LIVE Link's picture */
const boxOf=(W,H)=>({w:Math.min(W,H*9/16),h:Math.min(H,W*16/9)});
/** How a picture of sw x sh fills that box without bars or stretching. `at` (0 to 1) slides the cut from the left edge to the
    right one, or from the top to the bottom, as viewers see it. OBS turns the bounds box with the item, so a sideways camera
    gets it with width and height swapped. */
function fit(W,H,sw,sh,{turn=0,at=.5,flip='none'}={}){
  const {w,h}=boxOf(W,H),side=turn%180!==0,dw=side?sh:sw,dh=side?sw:sh;
  const x=Math.round(Math.max(0,dw-dh*9/16))||0,y=Math.round(Math.max(0,dh-dw*16/9))||0,l0=Math.round(x*at),t0=Math.round(y*at);
  const cut=[l0,t0,x-l0,y-t0];                                              // left, top, right, bottom on screen
  let [l,t,r,b]=[0,1,2,3].map(i=>cut[(i+turn/90)%4]);                       // the same edges before OBS turned it
  if(flip==='h')[l,r]=[r,l];if(flip==='v')[t,b]=[b,t];
  return {positionX:W/2,positionY:H/2,alignment:0,rotation:turn,cropLeft:l,cropTop:t,cropRight:r,cropBottom:b,scaleX:flip==='h'?-1:1,scaleY:flip==='v'?-1:1,
    boundsType:'OBS_BOUNDS_SCALE_OUTER',boundsAlignment:0,boundsWidth:side?h:w,boundsHeight:side?w:h};
}
const like=(x,want)=>!!x&&Object.entries(want).every(([k,v])=>k.startsWith('scale')?Math.sign(x[k])===v:typeof v==='number'?Math.abs((x[k]??NaN)-v)<1:x[k]===v);
const uncut=({cropLeft,cropTop,cropRight,cropBottom,...rest})=>rest;
/** '' = LIVE Link's picture hides that box completely; else what has to happen first */
function covered(x,W,H){
  if(!like(x,{positionX:W/2,positionY:H/2,alignment:0,rotation:0,cropLeft:0,cropTop:0,cropRight:0,cropBottom:0,boundsType:'OBS_BOUNDS_SCALE_INNER',boundsAlignment:0,boundsWidth:W,boundsHeight:H}))return 'connect';
  if(!(x.sourceWidth>0&&x.sourceHeight>0))return 'picture';
  const {w,h}=boxOf(W,H),k=Math.min(W/x.sourceWidth,H/x.sourceHeight);
  return x.sourceWidth*k>=w-2&&x.sourceHeight*k>=h-2?'':'shape';
}
/** Is this small test picture black? 24-bit pictures are looked at; for any other kind a black one is only a few bytes long. */
function dark(b){
  if(!b?.length)return true;
  if(b.toString('latin1',0,2)!=='BM')return b.length<300;
  const step=b.readUInt16LE(28)/8;let lit=0,n=0;
  for(let i=b.readUInt32LE(10);i+2<b.length;i+=step,n++)if(Math.max(b[i],b[i+1],b[i+2])>=24)lit++;
  return lit<n*.02;
}

function createBackup({call,dir,names,permitted=()=>true,card=path.join(__dirname,'assets/ui/backup-card.png'),pause=ms=>new Promise(r=>setTimeout(r,ms)),clock=Date.now}){
  const file=path.join(dir,'portrait-backup.v1.json');
  let row=load(),on=true,busy=0,wrote=false,chain=Promise.resolve(),cameras=[],seen={state:'checking',why:'',kind:'',names:[],linked:true},shotAt=-LOOK,lastShot=null,stuck='';
  function load(){
    try{
      const r=JSON.parse(fs.readFileSync(file,'utf8')),ok=l=>l===null||uuid(l?.input)&&Number.isSafeInteger(l.item);
      return r?.v===1&&uuid(r.scene)&&ok(r.card)&&ok(r.cam)?r:null;
    }catch{return null;}
  }
  function save(){const tmp=file+'.'+randomUUID()+'.tmp';fs.writeFileSync(tmp,JSON.stringify(row),{flag:'wx'});fs.renameSync(tmp,file);}
  function forget(){row=null;try{fs.unlinkSync(file);}catch{}}
  /** LIVE Link's own scene and picture, as Connect OBS saved them. Only read here. */
  function home(){
    try{const r=JSON.parse(fs.readFileSync(path.join(dir,'portrait-scene.v1.json'),'utf8'));return r?.v===1&&uuid(r.scene)&&uuid(r.input)&&Number.isSafeInteger(r.item)?r:null;}catch{return null;}
  }
  const is=(l,x)=>!!l&&x.sceneItemId===l.item&&x.sourceUuid===l.input;
  /** exactly one of our two layers: the saved item of the saved source in the saved scene */
  const ours=(x,scene)=>!!row&&row.scene===scene&&(is(row.card,x)||is(row.cam,x));

  // ---------------------------------------------------------------- may we write?
  function authorized(){const p=permitted();if(p!==true)fail(p||'changed');}
  async function safe(){
    authorized();
    const [s,r,v,o]=await Promise.all(['GetStreamStatus','GetRecordStatus','GetVirtualCamStatus','GetOutputList'].map(k=>call(k,{})));
    if(![s,r,v].every(idle)||!Array.isArray(o?.outputs)||!o.outputs.every(idle))fail('active');
    authorized();
  }
  /** OBS as it is now, and a `write` that asks everything again before each command */
  async function open(){
    await safe();
    const [v,l,all,studio]=await Promise.all(['GetVideoSettings','GetSceneList','GetInputList','GetStudioModeEnabled'].map(k=>call(k,{})));
    const W=v.baseWidth,H=v.baseHeight,main=home(),there=x=>!!main&&x.scenes.some(s=>s.sceneUuid===main.scene&&s.sceneName===names.scene);
    if(![W,H].every(size))fail('size');
    const items=async()=>there(l)?(await call('GetSceneItemList',{sceneUuid:main.scene})).sceneItems:[];
    /** nobody else's item in the scene, and LIVE Link's picture shown */
    function only(rows){
      const rest=rows.filter(x=>!ours(x,main.scene)),pic=rest.find(x=>is(main,x));
      if(rest.some(x=>x!==pic))fail('custom');
      if(pic?.sceneItemEnabled!==true)fail('connect');
      return pic;
    }
    async function write(kind,d,shared=false){
      const rows=await items();if(!shared)only(rows);
      const [v2,l2,s2]=await Promise.all(['GetVideoSettings','GetSceneList','GetStudioModeEnabled'].map(k=>call(k,{})));
      if(v2.baseWidth!==W||v2.baseHeight!==H||s2.studioModeEnabled!==studio.studioModeEnabled||l2.currentProgramSceneUuid!==l.currentProgramSceneUuid||!there(l2))fail('changed');
      await safe();                                                         // the outputs are always the last thing asked
      wrote=true;return call(kind,d);
    }
    /** takes one of our layers out again. A camera source of the host's own only loses this one item. */
    async function drop(which){
      const x=row?.[which];if(!x)return;
      if((await items()).some(i=>is(x,i))){
        if(x.own)await write('RemoveInput',{inputUuid:x.input},true);
        else{
          const name=all.inputs.find(i=>i.inputUuid===x.input)?.inputName,col=await collection();
          if(!Scene.placementsOf(col,name).some(p=>p.scene!==names.scene))fail('last');      // OBS forgets a source that is used nowhere
          await write('RemoveSceneItem',{sceneUuid:main.scene,sceneItemId:x.item},true);
        }
      }
      row[which]=null;save();
    }
    return {W,H,main,linked:there(l),studio:studio.studioModeEnabled,inputs:all.inputs,items,only,write,drop};
  }
  const collection=()=>Scene.readCollection({call:(k,d)=>call(k,d||{})},'');

  // ---------------------------------------------------------------- the press: Add my camera under the show
  const valid=x=>!!x&&Object.keys(x).every(k=>['camera','device','show','turn','at'].includes(k))&&['camera','device'].every(k=>x[k]===undefined||typeof x[k]==='string'&&x[k].length<=300)&&
    ['camera','card'].includes(x.show)&&(x.turn===undefined||[0,90,180,270].includes(x.turn))&&(x.at===undefined||x.at>=0&&x.at<=1);
  async function run({camera='',device='',show='camera',turn,at=.5}){
    if(!on)fail('off');
    if(!valid({camera,device,show,turn,at}))fail('action');
    const o=await open(),{W,H,main,write}=o;
    if(o.studio!==false)fail('studio');                                     // on air would be OBS's own copy of the scene, without our layers
    if(!o.linked)fail('connect');
    const why=covered(o.only(await o.items()).sceneItemTransform,W,H);if(why)fail(why);
    const kept=path.join(dir,'backup-card.png');                            // before OBS is touched: a card that cannot be saved changes nothing
    if(!fs.existsSync(kept)||fs.statSync(kept).size!==fs.statSync(card).size)fs.copyFileSync(card,kept);
    if(row?.scene!==main.scene)row={v:1,scene:main.scene,card:null,cam:null};
    const spot=l=>({sceneUuid:main.scene,sceneItemId:l.item});
    async function make(which,kind,d,more={}){
      const r=await write(kind,{sceneUuid:main.scene,...d,sceneItemEnabled:false}),input=r.inputUuid||d.sourceUuid;
      if(!uuid(input)||!Number.isSafeInteger(r.sceneItemId))fail('version');
      row[which]={input,item:r.sceneItemId,...more};save();
    }
    const shape=async l=>(await call('GetSceneItemTransform',spot(l))).sceneItemTransform;
    async function place(l,how){
      const x=await shape(l),want=fit(W,H,x.sourceWidth,x.sourceHeight,how);
      if('cropToBounds' in x)want.cropToBounds=true;                        // a camera that changes its size later still stays in the box
      if(!like(x,want))await write('SetSceneItemTransform',{...spot(l),sceneItemTransform:want});
    }
    async function lower(l){if((await o.items()).find(x=>is(l,x))?.sceneItemIndex!==0)await write('SetSceneItemIndex',{...spot(l),sceneItemIndex:0});}
    /** switches one layer on, but only when it really lies under the picture */
    async function reveal(l,want=true){
      const rows=await o.items(),x=rows.find(x=>is(l,x)),pic=rows.find(x=>is(main,x));
      if(!x||want&&!(x.sceneItemIndex<pic?.sceneItemIndex))fail('changed');
      if(x.sceneItemEnabled===want)return false;
      await write('SetSceneItemEnabled',{...spot(l),sceneItemEnabled:want});return true;
    }
    if(show==='camera'){
      const how={turn,at,flip:'none'};
      if(camera){
        const src=o.inputs.find(i=>i.inputName===camera&&KINDS.includes(kindOf(i)));if(!src)fail('gone');
        const {inputSettings:set={}}=await call('GetInputSettings',{inputUuid:src.inputUuid}),id=set.video_device_id||'';
        if(LOOP.test(id))fail('loop');
        learn(await collection());
        const his=cameras.find(c=>c.name===camera);how.flip=his?.flip||'none';how.turn??=his?.turn;
        if(row.cam&&row.cam.input!==src.inputUuid)await o.drop('cam');
        if(!row.cam)await make('cam','CreateSceneItem',{sourceUuid:src.inputUuid},{name:camera,device:deviceOf(id),
          sound:Object.entries(set).some(([k,v])=>/audio/i.test(k)&&v===true)||/capture|hdmi|cam\s*link/i.test(id)});
      }else await own(o,make,device,async()=>(await shape(row.cam)).sourceWidth>0);
      how.turn??=0;
      Object.assign(row,{show,at,turn:how.turn,flip:how.flip});
      try{
        await place(row.cam,how);
        if((await o.items()).find(x=>is(row.cam,x))?.sceneItemIndex>1||!row.card)await lower(row.cam);
        if(await reveal(row.cam)){
          const bad=await moving(row.cam.input);if(bad)fail(bad);
          await place(row.cam,how);                                         // a camera that was asleep only now knows its size
        }
      }catch(e){if(['dark','still'].includes(e.backup?.reason))await o.drop('cam');throw e;}
    }else{
      Object.assign(row,{show,at:row.at??at,turn:row.turn??0,flip:row.flip||'none'});
      if(row.cam&&(await o.items()).some(x=>is(row.cam,x)))await reveal(row.cam,false);
    }
    if(row.card&&!(await o.items()).some(x=>is(row.card,x)))row.card=null;  // he took it out by hand
    if(!row.card){
      if(o.inputs.some(i=>i.inputName===CARD))fail('occupied');
      await make('card','CreateInput',{inputName:CARD,inputKind:'image_source',inputSettings:{file:kept.replaceAll('\\','/'),unload:false}},{own:true});
    }
    await place(row.card,{});await lower(row.card);await reveal(row.card);
    for(let i=0;i<10;i++){
      if(i)await pause(300);
      const now=judge(await o.items(),main,W,H);
      if(now.state==='ready'){save();stuck='';lastShot=null;shotAt=clock();seen={...now,sound:await heard(call),names:[],linked:true};return {ok:true};}
    }
    fail('waiting');
  }
  /** OBS has no camera: a source of our own, muted, 1080p at 30 or else the camera's own size */
  async function own(o,make,device,sized){
    if(row.cam&&!row.cam.own)await o.drop('cam');
    if(!row.cam){
      if(o.inputs.some(i=>i.inputName===CAMERA))fail('occupied');
      await make('cam','CreateInput',{inputName:CAMERA,inputKind:'dshow_input',inputSettings:{}},{own:true,name:''});
      await o.write('SetInputMute',{inputUuid:row.cam.input,inputMuted:true});
    }
    if(row.cam.name&&(!device||device===row.cam.name))return;
    const input={inputUuid:row.cam.input};
    const real=(await call('GetInputPropertiesListPropertyItems',{...input,propertyName:'video_device_id'})).propertyItems.filter(p=>p.itemValue&&p.itemEnabled!==false&&!LOOP.test(p.itemName));
    const pick=device?real.find(p=>p.itemName===device):real.length===1?real[0]:null;
    if(!pick){await o.drop('cam');fail(real.length?'choose':'nocam',real.length?{devices:real.map(p=>p.itemName)}:{});}
    const awake=async()=>{for(let i=0;i<9;i++){if(await sized())return true;await pause(400);}return false;};
    await o.write('SetInputSettings',{...input,inputSettings:{video_device_id:pick.itemValue,res_type:1,resolution:'1920x1080',frame_interval:333333},overlay:true});
    if(!await awake()){await o.write('SetInputSettings',{...input,inputSettings:{res_type:0},overlay:true});await awake();}
    Object.assign(row.cam,{name:pick.itemName,device:deviceOf(pick.itemName)});save();
  }
  /** a camera source of the host's own that would bring its microphone along */
  const heard=async get=>!!row.cam?.sound&&(await get('GetInputMute',{inputUuid:row.cam.input})).inputMuted===false;
  /** a 64 x 36 test picture, compared in memory and never saved */
  async function shot(inputUuid,get=call){
    let error=null;
    for(const imageFormat of ['bmp','png'])try{
      const r=await get('GetSourceScreenshot',{sourceUuid:inputUuid,imageFormat,imageWidth:64,imageHeight:36});
      return Buffer.from(String(r.imageData||'').split(',')[1]||'','base64');
    }catch(e){error=e;}
    throw error;
  }
  /** '' = a live picture: two in a row that are not black and not the same */
  async function moving(input){
    let last=null,why='dark';
    for(let i=0;i<5;i++){
      if(i)await pause(1000);
      const now=await shot(input).catch(()=>null);
      if(dark(now)){last=null;why='dark';continue;}
      if(last&&!last.equals(now))return '';
      if(last)why='still';last=now;
    }
    return why;
  }
  async function clear(){
    const o=await open();
    if(row?.scene===o.main?.scene)for(const which of ['cam','card'])await o.drop(which);
    forget();seen={...seen,state:'missing',why:'',kind:''};return {ok:true};
  }
  const queue=job=>{
    busy++;
    return chain=chain.then(async()=>{
      wrote=false;
      try{return await job();}catch(e){return {ok:false,...(e.backup||{reason:e.path?'files':'connection'})};}
      finally{if(wrote)await pause(400);busy--;}                            // OBS is still telling everyone about our last change
    });
  };

  // ---------------------------------------------------------------- the check, read only: what would viewers see?
  /** state: ready (as he set it up) | care (`why`) | missing.  kind: what shows when the picture steps aside: camera | card | '' */
  function judge(rows,main,W,H){
    const find=l=>rows.find(x=>is(l,x)),pic=find(main),still=find(row.card),cam=find(row.cam),care=(why,kind='')=>({state:'care',why,kind});
    if(!still&&!cam)return {state:'missing',why:'',kind:''};
    if(rows.some(x=>x!==pic&&x!==still&&x!==cam))return care('extra');
    if(!pic)return care('connect');
    const shows=x=>x?.sceneItemEnabled===true,index=x=>x.sceneItemIndex;
    if([still,cam].some(x=>shows(x)&&index(x)>index(pic)))return care('order');               // it lies over the show
    const sits=(x,how)=>like(x.sceneItemTransform,uncut(fit(W,H,1,1,how))),lit=x=>x.sceneItemTransform.sourceWidth>0;
    const cardOk=shows(still)&&sits(still,{})&&lit(still),card=cardOk?'card':'',peek=covered(pic.sceneItemTransform,W,H);
    if(row.show==='card'){
      if(shows(cam))return care('order');
      return cardOk?peek==='shape'?care(peek,card):{state:'ready',why:'',kind:'card'}:care('card');
    }
    if(!cam)return care('gone',card);
    if(!shows(cam))return care('hidden',card);
    if(shows(still)&&index(still)>index(cam))return care('order',card);
    if(!sits(cam,row))return care('moved');
    const x=cam.sceneItemTransform;
    if(!lit(cam))return care('dark',card);
    if(!cardOk)return care('card','camera');
    if(peek==='shape')return care(peek,'camera');
    if(!like(x,fit(W,H,x.sourceWidth,x.sourceHeight,row)))return care('size','camera');       // it still fills the box
    return {state:'ready',why:'',kind:'camera'};
  }
  /** Called by portrait-health.js with every item of the LIVE Link scene. Gives back the rest, without our two layers. */
  async function look(rows,scene,get){
    const rest=rows.filter(x=>!ours(x,scene));
    try{
      const main=home(),others=rest.filter(x=>!is(main,x)).map(x=>x.sourceName);
      let now={state:'missing',why:'',kind:''},sound=false;
      if(rest.length!==rows.length||row?.scene===scene&&(row.card||row.cam)){
        const v=await get('GetVideoSettings',{});now=judge(rows,main,v.baseWidth,v.baseHeight);
        sound=await heard(get);
        if(now.kind==='camera'){
          if(clock()-shotAt>=LOOK){
            shotAt=clock();const s=await shot(row.cam.input,get).catch(()=>null);
            if(s){stuck=dark(s)?'dark':lastShot?.equals(s)?'still':'';lastShot=s;}
          }
          if(stuck)now={state:'care',why:stuck,kind:''};                    // viewers would get a black or frozen camera instead
        }
      }
      seen={...now,sound,names:others,linked:main?.scene===scene&&rest.some(x=>is(main,x)&&x.sceneItemEnabled===true)};
    }catch{/* OBS did not answer: what was known stays */}
    return rest;
  }
  function learn(col){
    cameras=Scene.cameraList(col).filter(c=>KINDS.includes(c.kind)&&c.name!==CAMERA).map(c=>{
      const at=c.placements.filter(p=>p.scene!==names.scene),p=at.find(p=>p.visible)||at[0];
      return {name:c.name,turn:p?.view.turn||0,flip:p?.view.flip||'none'};
    });
  }

  return {
    apply:x=>queue(()=>run(x||{})),
    remove:()=>queue(clear),
    find:()=>queue(async()=>{learn(await collection());return {ok:true};}),
    ours,look,valid,
    item:id=>id!==undefined&&!!row&&[row.card?.item,row.cam?.item].includes(id),
    /** The engine's own scan of OBS: our layers are taken out, or they would be taken for the camera that follows his body. */
    scan(col){
      const sc=col.scenes.find(s=>s.name===names.scene),mine=[row?.card?.item,row?.cam?.item];
      if(sc)sc.items=sc.items.filter(i=>!mine.includes(i.id));
      col.inputs=col.inputs.filter(i=>i.name!==CARD&&i.name!==CAMERA);
      learn(col);
    },
    allow({layers}){on=layers!==false;},
    /** our own camera source, which the engine's list of cameras does not have */
    owns:name=>name===CAMERA&&!!row?.cam?.own,
    /** for the card in Setup. `names` (what else lies in the scene) goes to the host's own desk only, never to a log. */
    state(capture=''){
      if(!on)return {state:'off'};
      const cam=row?.cam,has=!!(cam||row?.card),v={show:row?.show||'camera',turn:row?.turn??null,at:row?.at??.5,camera:cam&&!cam.own?cam.name:'',device:cam?.own?cam.name:'',sound:!!(has&&seen.sound),cameras};
      if(busy)return {state:'busy',...v};
      if(capture==='missing')return {state:'connect',...v};
      if(seen.names.length)return {state:'extra',names:seen.names.slice(0,4),...v};
      if(seen.state==='checking')return {state:'checking',...v};
      if(!seen.linked&&!has)return {state:'connect',...v};
      return {state:has&&seen.state!=='missing'?seen.state:'empty',why:seen.why,kind:seen.kind,...v};
    },
    /** for the watch in the main app: is something finished lying below, and is it another camera than the one Face Cam uses? */
    rescue(face,label){
      const kind=on?seen.kind:'';
      return {state:kind?'ready':'missing',kind:kind||'camera',face,
        other:kind==='camera'&&(face==='phone'||face==='camera'&&!!row?.cam?.device&&row.cam.device!==plain(label))};
    },
  };
}
module.exports={createBackup,boxOf,fit,CARD,CAMERA};
