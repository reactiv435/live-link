'use strict';
// THE CAMERA UNDER THE SHOW (playtest item 93: "It broke. It looks horrible. And he's having troubles reconnecting it.")
// In OBS the host's own camera lies under LIVE Link's picture, hidden by it all evening. When the picture stops, its window
// is minimised: OBS then draws nothing for it and viewers see the camera. No OBS command is needed for that, and LIVE Link
// is repaired out of sight. It never comes back without the host's press.
// This file is the plain rules on an injected clock. It touches no window, OBS or file; main.js does that through `act`.
//   beat(b)          the picture page, five times a second (js/host28/picture-beat.js): {frames, looks, mode, why, camAge}
//   engine(vt)       what the show engine last said: on, setup, and rescue = the layer below, as OBS reported it
//   picture(win,up)  the Picture window now (null = gone); up = false when the show itself was closed
//   tick()           every EVERY milliseconds
//   press(key)       a real press of a real key: 'camera' | 'back' | 'again'

// The four parts. false switches a part off: here for everyone, or on one PC with "pictureRescue":{"drop":false} in its
// settings file (read each time the show engine starts).
const SWITCHES=Object.freeze({
  guard:true,      // watch the picture at all
  layers:true,     // the Camera backup card and its two layers in OBS
  drop:true,       // step aside, and both keys. false = watch only: it writes down what it would have done, nothing more
  desk:true,       // a desk that closes by itself is loaded again while the show goes on
});
const RULES=Object.freeze({
  EVERY:100,
  STUCK:1500,BEATS:5,          // the page answers but draws nothing new
  SILENT:1900,                 // the page says nothing (a 1.7 s hitch between two messages is up to 1.9 s of silence)
  LIMP:2600,NEWS:2,            // long blocks in a row: fewer than two messages with a new picture in all this time
  CAMERA:1700,                 // Face Cam has no new camera picture
  LOOK:6000,                   // the brand cover for a new look, or the pause a new world may take
  LATE:750,GRACE:1000,WAKE:5000,
  STEADY:3000,FRAMES:24,SLOW:6,FRESH:600,LIVE:1000,
  RECOVER:3000,LOAD:20000,BUILD:45000,TRIES:Object.freeze([0,2000,5000]),MINUTE:60000,
  STAND:10000,                 // stopped this long with nothing below it: the desk may restart the picture by hand
});
const MODES=new Set(['idle','cover','wait','freeze','clear']),WHYS=new Set(['','look','stall','camera','link']);
const WHY={stuck:'The picture froze',silent:'The picture stopped answering',limp:'The picture kept freezing',gone:'The picture closed',
  look:'The new look did not appear',link:'The picture lost its link',camera:'Face Cam lost its camera',desk:'The desk closed',engine:'LIVE Link stopped',host:'You switched to it'};

/** Five plain values, or null. Anything extra makes the whole message worthless. */
function cleanBeat(b){
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==5)return null;
  const {frames,looks,mode,why,camAge}=b,count=n=>Number.isSafeInteger(n)&&n>=0;
  if(!count(frames)||!count(looks)||!MODES.has(mode)||!WHYS.has(why))return null;
  if(camAge!==null&&!(Number.isFinite(camAge)&&camAge>=0))return null;
  return {frames,looks,mode,why,camAge:camAge===null?null:Math.round(camAge)};
}
/** Only the live Picture window's own main page may speak for the picture. */
function fromPicture(event,win,url){
  try{
    if(!win||win.isDestroyed())return false;
    const page=win.webContents;
    return event.sender===page&&!!event.senderFrame&&event.senderFrame===page.mainFrame&&event.senderFrame.url===url;
  }catch{return false;}
}

function createPictureGuard({now,act,switches=()=>null}){
  const R=RULES;
  let sw={},win=null,p=null,down=null,over='',armed=false,told=false,meant=false,last=0,shown='';
  let show={on:false,launched:false},backup={ready:false,kind:'camera',other:false,face:''};
  const desk={down:false,next:0,tries:[],again:false,cam:0};   // cam: a PC camera closes with the desk. 1 = it will, 2 = it did
  function readSwitches(){let s=null;try{s=switches();}catch{}for(const k of Object.keys(SWITCHES))sw[k]=SWITCHES[k]&&s?.[k]!==false;}
  readSwitches();
  const below=()=>sw.layers&&backup.ready;
  const thing=()=>backup.kind==='card'?'brand card':'camera';
  const note=(level,text)=>act.log?.(level,'Picture watch: '+text);
  const fresh=t=>({born:t,from:t,beatAt:0,frameAt:0,frames:0,looks:0,beats:0,mode:'idle',why:'',camAge:null,lookAt:0,shownAt:0,goodAt:0,news:[],marks:[],paged:''});

  // ---------------------------------------------------------------- what the page says
  function beat(raw){
    const b=cleanBeat(raw);if(!b||!p||!sw.guard)return false;
    const t=now(),more=b.frames>p.frames,quiet=t-p.beatAt>R.FRESH;
    if(b.why==='look'&&(p.why!=='look'||b.looks!==p.looks))p.lookAt=t;   // the host picked again: the new choice gets its own time
    if(b.why!=='look'&&p.why==='look')rest(0);                    // the new look is in: every clock starts here
    p.beatAt=t;p.beats=more?0:p.beats+1;
    if(more){p.frameAt=t;p.news.push(t);if(b.mode==='clear')p.shownAt=t;}
    Object.assign(p,b);
    if(desk.cam)desk.cam=lost()?2:desk.cam===2?0:1;
    const good=b.mode==='clear'&&(b.camAge===null||b.camAge<R.LIVE)&&t-p.frameAt<=R.FRESH;
    if(!good){p.goodAt=0;p.marks=[];}
    else if(!p.goodAt||quiet){p.goodAt=t;p.marks=[];}
    if(good){p.marks.push([t,b.frames]);while(p.marks.length>1&&p.marks[1][0]<=t-R.STEADY)p.marks.shift();}
    if(b.mode==='idle'&&b.why!=='link'&&!desk.down&&!down)armed=false;      // the host pressed OFF or paused
    return true;
  }
  /** Every clock starts again, `ms` from now. */
  function rest(ms){
    const t=now();
    if(p){p.from=Math.max(p.from,t+ms);p.beats=0;p.news=[];if(ms){p.goodAt=0;p.marks=[];p.born=Math.max(p.born,t);if(p.lookAt)p.lookAt=Math.max(p.lookAt,t);}}
    if(down&&ms)down.at=Math.max(down.at,t);
  }
  /** Three seconds in a row of new pictures, with no cover over them and a live camera if the look needs one. */
  function steady(t,need=R.FRAMES){
    if(!p?.goodAt||t-p.beatAt>R.FRESH||t-p.frameAt>R.FRESH||p.frameAt-p.goodAt<R.STEADY)return false;
    return p.frames-p.marks[0][1]>=need;
  }
  const ready=t=>!!down&&steady(t,down.slow?R.SLOW:R.FRAMES);

  // ---------------------------------------------------------------- has it stopped?
  function stopped(t){
    const since=x=>t-Math.max(x,p.from);
    if(p.why==='look')return since(Math.max(p.lookAt,p.shownAt))>=R.LOOK?'look':'';      // a new look, mask or world: only this rule
    if(p.mode==='idle'&&p.why!=='link')return desk.down?'desk':'';                       // OFF is the host's own choice
    if(p.beats>=R.BEATS&&since(p.frameAt)>=R.STUCK)return p.why==='link'?'link':'stuck';
    if(since(p.beatAt)>=R.SILENT)return 'silent';
    if(since(p.from)>=R.LIMP&&p.news.filter(x=>x>t-R.LIMP).length<R.NEWS)return 'limp';
    if(p.camAge!==null&&backup.other&&t-p.from>=R.CAMERA&&p.camAge+t-p.beatAt>=R.CAMERA)return 'camera';
    return '';
  }
  /** The page keeps its own cover back while something better is ready below: viewers see one change, not two. */
  function cover(){
    const on=!!(sw.drop&&below()),cam=on&&backup.other,want=on+' '+cam;
    if(!p.beatAt||p.paged===want||!p.paged&&!on)return;
    p.paged=want;act.page(on,cam);
  }
  function stop(cause,t){
    down={cause,at:t,aside:false,parkedAt:t,pressed:0,slow:false,again:false,tries:[]};
    const how=WHY[cause]+(p?` (${p.mode}${p.why?', '+p.why:''}, last new picture ${((t-Math.max(p.frameAt,p.born))/1000).toFixed(1)} s ago)`:'');
    if(!sw.drop||!below()){note('warn',`would have shown the camera${sw.drop?', but none is set up':''}. ${how}.`);return;}
    note('warn',`the ${thing()} is on screen. ${how}.`);
    aside(t);
    if(cause!=='host')act.notify?.(title(),WHY[cause]+'. LIVE Link is getting it ready.');
  }
  function aside(t){down.aside=true;down.parkedAt=t;if(win)act.park();}
  function gone(t){
    if(down)return;                                            // the repair below opens the next one
    if(armed)stop('gone',t);
  }

  // ---------------------------------------------------------------- the repair, out of sight
  /** true = this page will not get there by itself */
  function hopeless(t){
    if(!win)return true;
    if(!p.beatAt)return t-p.born>R.LOAD;                       // still loading its files
    if(p.why==='look')return t-p.lookAt>R.BUILD;               // building a look: a new page would have to start all over
    if(p.why==='link')return false;                            // it looks for the engine every second by itself
    if(p.mode==='idle')return show.on&&t-Math.max(p.born,show.since)>R.LOAD;
    return t-Math.max(p.frameAt,p.from,down.at)>=R.RECOVER;
  }
  function repair(t){
    if(!hopeless(t)||win&&!down.aside)return;                  // nothing below: never close a picture that is still up
    down.tries=down.tries.filter(x=>t-x<R.MINUTE);
    const n=down.tries.length;
    if(n>=R.TRIES.length||n&&t-down.tries[0]<R.TRIES[n])return;
    down.tries.push(t);
    note('info',`opening a new picture, try ${n+1}${down.aside?', out of sight':''}.`);
    if(win){meant=true;act.close();meant=false;}
    act.open();
  }
  function back(why){
    const s=((now()-down.at)/1000).toFixed(0);
    down=null;rest(R.GRACE);act.show();
    note('info',`LIVE Link is back on screen after ${s} s (${why}).`);
  }

  // ---------------------------------------------------------------- the clock
  function tick(){
    const t=now(),late=last&&t-last>R.EVERY+R.LATE;last=t;
    if(!sw.guard)return;
    if(late)rest(R.GRACE);
    if(desk.down&&desk.next&&t>=desk.next){desk.next=0;act.desk();}
    if(p){cover();p.news=p.news.filter(x=>x>t-R.LIMP);}
    if(!down&&byHand(t))stop('host',t);
    if(!down){
      if(!armed&&show.on&&show.launched&&steady(t)){armed=true;note('info','watching.');}
      const cause=armed&&p?stopped(t):'';if(cause)stop(cause,t);
    }
    if(down)tend(t);
    tell();
  }
  function tend(t){
    if(down.aside&&!below()){                                  // OBS says the layer below is gone: never leave an empty scene
      down.aside=false;if(win)act.show();note('warn','nothing is left below, so the picture is shown again.');
    }
    if(!down.aside){
      if(steady(t)){note('info',`moving again after ${((t-down.at)/1000).toFixed(1)} s.`);down=null;return;}
      if(sw.drop)repair(t);
      return;
    }
    if(ready(t)){if(down.pressed){back('steady again');return;}}
    else repair(t);
    if(down.pressed&&t-down.pressed>=R.MINUTE){down.pressed=0;down.again=true;}
    if(win&&t-down.parkedAt>300&&!act.aside())restored(t);
  }
  /** The host minimised the Picture window himself: with a camera below, that is the same as "Show my camera". */
  const byHand=t=>armed&&sw.drop&&below()&&!!win&&t>=p.from&&act.aside();
  /** Someone brought the window back from the taskbar. Ready: that was a press. Not ready: away again. */
  function restored(t){if(ready(t))back('from the taskbar');else{down.parkedAt=t;act.park();}}

  // ---------------------------------------------------------------- the app around it
  function engine(vt){
    if(!vt)return;
    if(!told){readSwitches();told=act.engine({layers:sw.layers,desk:sw.guard&&sw.desk})!==false;}
    over='';
    const on=vt.on===true;show={on,launched:vt.setup==='launched',since:on&&show.on?show.since:now()};
    const q=vt.rescue;
    backup=q?{ready:q.state==='ready',kind:q.kind==='card'?'card':'camera',other:q.other===true,face:q.face||''}:{ready:false,kind:'camera',other:false,face:''};
    if(!(show.on&&show.launched)&&!down&&!desk.down)armed=false;
    tell();
  }
  function picture(next,up=true){
    const t=now();next=next||null;
    if(next!==win){
      const had=win;win=next;p=win?fresh(t):null;
      if(!win&&had&&!meant&&sw.guard){if(up)gone(t);else{down=null;armed=false;}}
      tell();
    }else if(win&&down?.aside&&t-down.parkedAt>300&&!act.aside()){restored(t);tell();}
    else if(win&&!down&&byHand(t)){stop('host',t);tell();}
  }
  function press(key){
    const t=now();
    if(!sw.guard||!sw.drop)return false;
    if(key==='camera'){
      if(down||!win||!below()||!show.on||!show.launched)return false;
      stop('host',t);
    }else if(key==='back'||key==='again'){
      if(!down?.aside)return false;
      if(key==='again'){down.tries=[];down.slow=true;}
      down.again=false;
      if(ready(t))back('pressed');else down.pressed=t;
    }else return false;
    tell();return true;
  }
  /** The desk page closed by itself. true = it is loaded again and the show goes on; false = close everything, as before. */
  function deskGone(){
    if(!sw.guard||!sw.desk||!show.launched)return false;
    const t=now();desk.tries=desk.tries.filter(x=>t-x<R.MINUTE);
    if(desk.tries.length>=R.TRIES.length)return false;
    desk.tries.push(t);desk.down=desk.again=true;desk.cam=backup.face==='camera'?1:0;desk.next=desk.tries[0]+R.TRIES[desk.tries.length-1];
    act.engine({hold:true});                                   // or the engine would switch the picture off after 2 s
    note('warn','the desk closed by itself. It is loaded again and the picture stays on.');tell();
    return true;
  }
  function deskBack(){if(!desk.down)return;desk.down=false;desk.next=0;note('info','the desk is back.');tell();}
  function engineGone(){
    const was=sw.guard&&armed&&below();
    if(was){
      note('warn',(sw.drop?'':'would have shown the camera. ')+WHY.engine+'.');
      if(sw.drop){over=WHY.engine;act.notify?.(title(),'LIVE Link stopped. Open your show again.');}
    }
    down=null;armed=told=false;desk.down=desk.again=false;desk.next=0;show={on:false,launched:false,since:0};tell();
  }

  // ---------------------------------------------------------------- what both keys say
  const title=()=>`Your ${thing()} is on screen`;
  const lost=()=>p&&p.camAge!==null&&(p.mode==='freeze'||p.why==='camera'||p.camAge>=R.LIVE);
  function waiting(){
    if(!p?.beatAt)return 'The picture is opening';
    if(p.why==='look')return 'Your look is loading';
    if(p.why==='link')return 'The picture is reconnecting';
    if(p.mode==='idle')return show.on?'The picture is opening':'Press ON first';
    if(lost())return desk.cam===2?'Press Use a camera in Setup':backup.face==='phone'?'Waiting for your phone':'Waiting for your camera';
    return now()-p.frameAt>R.FRESH?'The picture is restarting':'Almost there';
  }
  function remedy(){
    if(p&&!show.on)return 'Press ON on the desk';
    if(lost())return desk.cam===2?'Press Use a camera in Setup':backup.face==='phone'?'Plug the phone back in':'Check your camera and its cable';
    return 'Close LIVE Link and open it again';
  }
  /** `reopened`: the desk page was loaded again after it closed by itself, so it opens the show page on its own. */
  const view=()=>desk.again?{...words(),reopened:true}:words();
  function words(){
    if(!sw.guard||!sw.drop)return {state:'off'};
    if(over)return {state:'over',title:title(),why:over,key:'',line:'Open your show again'};
    const back='Bring LIVE Link back';
    if(down?.aside){
      const v={title:title(),why:WHY[down.cause]};
      if(ready(now()))return {state:'ready',...v,key:back,line:'Ready',lit:true};
      if(down.pressed)return {state:'coming',...v,key:'Coming back…',line:'It returns by itself as soon as it is steady'};
      if(down.again)return {state:'again',...v,key:'Try again',line:remedy()};
      return {state:'camera',...v,key:back,line:'Getting it ready. '+waiting()};
    }
    if(!sw.layers)return {state:'off'};
    if(!below())return {state:'none',...(down?{title:'The picture stopped',why:WHY[down.cause]}:{}),key:'Set up camera backup',line:down?'Viewers see the brand cover':'Viewers would see the brand cover'};
    return show.on&&show.launched?{state:'live',key:`Show my ${thing()}`,line:''}:{state:'off'};
  }
  function tell(){const v=view(),s=JSON.stringify(v);if(s!==shown){shown=s;act.changed?.(v);}}

  return {beat,engine,picture,tick,press,deskGone,deskBack,engineGone,woke:()=>rest(R.WAKE),view,
    holding:()=>!!down?.aside,
    /** Still up, stopped for good, and no camera below it to step aside for: only the host's own Restart can help. */
    stuck:()=>{const t=now();return !!down&&!down.aside&&!!win&&t-down.at>=R.STAND&&hopeless(t);},
    status:()=>({armed,aside:!!down?.aside,cause:down?.cause||'',beats:p?.beats??0,switches:{...sw}})};
}

module.exports={createPictureGuard,cleanBeat,fromPicture,RULES,SWITCHES};
