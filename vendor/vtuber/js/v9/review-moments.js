// One temporary public surface on the same portrait canvas as the
// gift effects. No host controls, wallet data or survey notes live here.
(function(root){
'use strict';
if(!root.RVReviewArt)return;
const now=()=>performance.now()*.001,wall=()=>Date.now(),wake=()=>root.RVStage?.redraw?.();
const fitting=root.location?.host==='127.0.0.1:18791'&&root.location?.pathname==='/avatar.html'&&
  /^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search);
const reduce=root.matchMedia?.('(prefers-reduced-motion: reduce)');
const names=['arrive','intro','award','badge','pass','gold','boost','placed'];
const clean=(s,n=80)=>root.RV27Review.clean(s,n);
const priority={arrive:0,placed:.3,boost:.6,intro:1,award:3,badge:2,pass:3,gold:4,wait:4};
const isBoost=u=>u?.event.kind==='boost'&&!u.demo;
// What the host gave a song. Such a card is never cut short: the next song's card waits behind it (Dec 25).
const given=u=>['award','badge','pass','gold'].includes(u?.event.kind);
// It waits for its turn as long as a boost does, in the order in which it was given (Dec 25, third visit).
const PATIENCE=600;
// How late the website may tell of it when the next song is already on. A silent website is asked again after 1.5, 3, 6, 12,
// 24 and 30 seconds, so a silence of a minute and a quarter is over within 90 seconds. It must be a song that was on air here.
// A silence of the whole website does not count: nobody could tell us anything in that time (Dec 31).
const LATE=90000,UNNAMED=8000,SILENT=15000;
// samples play in the order the host asked for; the yes to a pressed buzzer goes on from its drum roll at once
const rank=u=>u.demo?0:u.from?4.5:given(u)?3:priority[u.event.kind];
const before=(a,b)=>rank(a)>rank(b)||rank(a)===rank(b)&&given(a)&&!a.demo&&
  (a.event.at<b.event.at||a.event.at===b.event.at&&priority[a.event.kind]>priority[b.event.kind]);
// A boost shows words from a stranger. They were checked on the way in and are checked here once more.
// Without the word list nothing passes: then it is "A fan" and no title.
const polite=s=>{const rude=root.VTHatterCountdown?.isRude;return typeof rude==='function'&&rude(s)===false};
// One press of the Golden Buzzer writes a badge event as well. Within ten seconds they are one press, and gold wins.
const onePress=(a,b)=>Math.abs(a.at-b.at)<=10000&&(!!a.title&&a.title===b.title||a.artist===b.artist||
  a.artist==='An artist'||b.artist==='An artist');
const allowId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const queue=[],seen=new Set(),textures={};
let airId='',onAir=null,paper=null;
let on=false,options={},hostModel='',engine,hot=null,prior='',serial=null,cardSerial=0,clock=0,inputAt=0;
let playing=null,vote=null,paused=false,sound=null,box=null,deadline=0,lastGold=null,goldSong='',boostAt=-9,songAt=0;
let aired=[];            // the last songs that were on air here: what a late verdict may belong to
let answered=0,silences=[];   // when the website last said what is on stage, and the times without any answer
const silent=(from,to)=>silences.reduce((n,[a,b])=>n+Math.max(0,Math.min(b,to)-Math.max(a,from)),0);
// 19 Dec playtest "bring the song up": the song PRESENTATION (GPT's Studio-31 'intro' card: record jacket, cover, NOW
// PLAYING, title, artist) plays by itself when a new song goes on air, and on the desk's Present key. It does NOT need the
// Audience cards switch (that switch still owns the other cards). Real feed values only; the desk can turn auto off.
let want=null;            // a song the desk has just brought live; its card waits for Play
let autoPresent=true,liveAt=0,lastSong=null,presented='',playBase='',playNumber=0,playClock=0,replayAfter=0;
const receipts=[];
function recent(){const t=wall();return receipts.filter(r=>t>=r.at&&t-r.at<15000).map(r=>({...r}))}
// (GPT's fairness rule stands: award, pass, Golden Buzzer and submission cards come only from the paired site feed.)
function printer(){
 return root.RVReviewArt.create({atlas:textures.atlas,medal:textures.medal,jewel:textures.jewel,plaque:textures.plaque,jet:textures.jet,display:'RVNumber,Bahnschrift,sans-serif',
  cond:'RVLabel,Bahnschrift,sans-serif',face:'"Segoe UI",Arial,sans-serif'});
}
function getArt(key,target,src,local=false){
 if(!src||!root.Image)return;
 if(!local){
   const w=root.VTMaskWire;
   let safe=w?.picUrl(src,w.COVER_HOSTS);
   if(!safe||/[?#]/.test(safe)||/\/(?:sign|authenticated)\//i.test(safe))return;
   src='/api/pic?u='+encodeURIComponent(safe)
 }
 const im=new Image();im.decoding='async';im.referrerPolicy='no-referrer';
 im.onload=()=>{
   if(!im.naturalHeight||!im.naturalWidth||im.naturalWidth*im.naturalHeight>24000000)return;
   target[key]=im;if(target===textures)engine=printer();wake()
 };
 im.src=src
}
function prepare(){
 if(engine)return;
 engine=printer();
 getArt('atlas',textures,'/assets/host28/Golden-Buzzer.webp',true);
 getArt('medal',textures,'/assets/host28/Atom-Medal.webp',true);
 getArt('jewel',textures,'/assets/host28/Boost-Ruby.webp',true);
 getArt('plaque',textures,'/assets/host28/Boost-Plaque.webp',true);
 getArt('jet',textures,'/assets/host28/Placed-Plaque.webp',true)
}
function hush(){
 if(sound){sound.pause();sound.removeAttribute?.('src');sound=null;root.RVPictureSound?.stop('award');root.RVPictureSound?.stop('arrival')}
}
function music(kind){
 const k=kind==='arrive'?'arrival':kind;
 if(fitting||!['award','gold','arrival'].includes(k)||!options.sound||(k==='arrival'&&!options.landing)||!root.Audio)return;
 hush();
 try{const v=sound=new Audio('/assets/host28/'+k+'.mp3');v.volume=.62;v.play().catch(()=>{});
  // The Golden Buzzer has its own sound (golden-moment.js), whatever this switch says.
  if(k!=='gold')root.RVPictureSound?.play(k,{gain:.62})}catch{}
}
function release(){
 if(hot?.event.kind==='gold')root.RVGolden?.cleared?.();
 if(hot?.event.kind==='wait')root.RVGolden?.quiet?.();
 hot=null;box=null;paused=false;deadline=0;hush();wake();save()
}
function clear(){
 queue.length=0;release()
}
function setAuto(on){
 autoPresent=on;
 if(!on)retireAuto()
}
function retireAuto(){
 if(hot?.event.automatic)release();
 for(let i=queue.length-1;i>=0;i--)if(queue[i].event.automatic)queue.splice(i,1)
}
// The card of a song that is live and has not started. It stays while the host talks, at most a minute and a half, and
// makes room at once for anything else that waits (Dec 25, late: "once I bring it live, I gotta read it, introduce it").
const TALK=90;
function introduce(){
 if(!want)return;
 if(wall()-want.got>8000){want=null;return}
 if(!lastSong?.title||onAir?.id!==want.song)return;
 const req=want;want=null;
 if(!autoPresent||options.enabled&&options.intro===false||presented===lastSong.key||onAir.playback?.playing===true)return;
 presented=lastSong.key;
 add({id:'ready/'+lastSong.key,song:req.song,kind:'intro',title:lastSong.title,artist:lastSong.artist,cover:lastSong.cover,at:req.at,requestAt:req.at,manual:true,ready:true})
}
function talking(u,t){
 if(!u.event.ready)return false;
 if(onAir?.playback?.playing===true){u.event.ready=false;return false}
 if(u.age<2)return false;
 u.talk??=t;
 if(queue.length||t-u.talk>TALK){u.event.ready=false;return false}
 u.until=Math.max(u.until,t+3);return true
}
function retireIntro(keep){
 const old=u=>u.event.kind==='intro'&&!(keep&&u.held&&u.event.song===keep);
 if(hot&&old(hot))release();
 for(let i=queue.length-1;i>=0;i--)if(old(queue[i]))queue.splice(i,1)
}
function disconnect(){
 receipts.length=0;liveAt=0;
 if(hot||queue.length||sound)clear();playing=null;prior='';serial=null;inputAt=0;vote=null;lastSong=null;onAir=null;
}
// The feed stopped for a moment, in the same room. Everything goes, as before, except boosts: they were sent by a
// person, so they keep their place in line, and one that is on screen plays to its end. So does what the host gave.
// A practice song leaves by itself while its cards still wait (Dec 24 evening). They play on until another song is live.
// quiet = the website itself gives no answer: then the card of the song that the host is just introducing stays too. When the
// website is back, it stays only for that same song.
function pause(quiet){
 if(serial===null&&!inputAt&&!liveAt)return;
 if(quiet===true&&hot?.begun&&hot.event.ready===true&&hot.event.song)hot.held=true;
 const kept=[hot,...queue].filter(u=>isBoost(u)||given(u)&&!u.demo||u?.held||u?.demo&&u.event.practice===true),shown=kept[0]===hot&&hot?.begun?kept.shift():null;
 if(shown){hot=null;const at=box;disconnect();hot=shown;box=at}else disconnect();
 queue.push(...kept);save()
}
// Restart picture (Dec 25, third visit): the picture is a new page in the same private storage. What was on screen and what
// waited is written down there while it changes, and nothing else: a card that finished is only remembered by its number.
const NOTE='rv-cards',KEEP=['id','kind','at','title','artist','media','cover','face','remoteBadge','host','badge','replay','forSong','grade','grades',
  'word','quote','tier','chat','rang','landed','played'];
let loaded=false;
function save(){
 if(!loaded||fitting)return;
 const waiting=[hot,...queue].filter(u=>u&&!u.demo&&!waits(u)),t=now(),w=wall();
 try{root.localStorage?.setItem(NOTE,JSON.stringify({run:root.location?.search||'',room:cardSerial,at:w,airId,songAt,aired,goldSong,
   lastGold:lastGold&&{title:lastGold.title,artist:lastGold.artist,at:lastGold.at},presented:waiting.some(u=>u.event.kind==='intro')?'':presented,seen:[...seen].filter(allowId).slice(-120),
   cards:waiting.filter(u=>u.event.kind!=='intro').map(u=>({until:Math.round(w+(u.until-t)*1000),cheered:u.cheered,event:Object.fromEntries(KEEP.filter(k=>u.event[k]!=null).map(k=>[k,u.event[k]]))}))}))
 }catch{/* without storage a restart loses its cards, as before */}
}
function restore(){
 if(loaded)return;loaded=true;
 let k=null;try{k=JSON.parse(root.localStorage?.getItem(NOTE)||'null')}catch{}
 const w=wall(),text=x=>typeof x==='string'?x:'';
 // The same start of the app and the same LIVE only.
 if(!k||k.run!==(root.location?.search||'')||k.room!==cardSerial||!(k.at<=w+1500&&w-k.at<PATIENCE*1000)||!Array.isArray(k.cards)||!Array.isArray(k.seen)||!Array.isArray(k.aired))return;
 airId=text(k.airId);songAt=Number.isFinite(k.songAt)?k.songAt:0;goldSong=text(k.goldSong);presented=text(k.presented);
 if(k.lastGold&&Number.isFinite(k.lastGold.at))lastGold=k.lastGold;
 aired=k.aired.filter(x=>x&&typeof x.title==='string'&&typeof x.artist==='string').slice(-6);
 for(const id of k.seen)if(allowId(id))seen.add(id);
 for(const c of k.cards.slice(0,40)){
   const e=c?.event;
   if(!e||!allowId(e.id)||!names.includes(e.kind)||typeof e.title!=='string'||typeof e.artist!=='string'||!Number.isFinite(e.at)||!(c.until>w))continue;
   seen.add(e.id);
   queue.push({event:e,demo:false,track:null,scope:null,take:0,until:now()+Math.min(PATIENCE,(c.until-w)/1000),age:0,armed:false,cheered:c.cheered===true})
 }
 if(queue.length)prepare()
}
// Another song is live. What the host gave the one before still plays, and to its end; the new song's own card waits
// behind it, so the host never has to count. "Now on AI Radio" and an unanswered buzzer that have not begun are over.
function about(q,event){
 const title=clean(q.title),artist=clean(q.artist,36);
 // The app shortens long names with "…" and writes "An artist" when the website gave none.
 const like=(a,b)=>a===b||a.endsWith('…')&&b.startsWith(a.slice(0,-1));
 return !!artist&&(like(event.artist,artist)||event.artist==='An artist'&&!!event.title)&&(!event.title||like(event.title,title))
}
const known=e=>aired.some(q=>about(q,e)||!q.artist&&!!e.title&&e.title===q.title);
function nextSong(q){
 const old=u=>['award','badge','placed','pass','gold','wait'].includes(u.event.kind)&&(u.demo?u.event.practice===true:!about(q,u.event));
 songAt=wall();
 for(let i=queue.length-1;i>=0;i--)if(old(queue[i])){
   if(!given(queue[i])||queue[i].demo)queue.splice(i,1)
 }
 if(hot&&old(hot)&&(waits(hot)||!hot.begun&&(hot.demo||!given(hot)))){
   // Wipe its pixels now. On a busy computer the next frame can be a while.
   if(box&&paper?.clearRect)paper.clearRect(box.x-24,box.y-24,box.w+48,box.h+48);
   release()
 }
}
// The Golden Buzzer was pressed and the website has not answered yet (js/host28/buzzer-wait.js). The picture and a drum
// roll start at once and promise nothing: no word, picture or name of an award. Only the website's own card goes further.
// It leaves by itself after twelve seconds, whatever happens to the desk.
const waits=u=>u?.event.kind==='wait';
function startWait(at){
 if(!permitted('gold')||!inputAt||wall()-inputAt>=15000||[hot,...queue].some(u=>waits(u)||u?.event.kind==='gold'&&!u.demo))return;
 prepare();
 queue.push({event:{kind:'wait',manual:true,artist:'',title:'',host:hostModel==='cat07'?'Melanie':hostModel==='hatter15'?'The Hatter':'',at},demo:false,track:null,scope:null,take:0,
  until:now()+12,age:0,armed:true,cheered:true,received:true});
 wake()
}
function endWait(){
 for(let i=queue.length-1;i>=0;i--)if(waits(queue[i]))queue.splice(i,1);
 if(!waits(hot))return;
 if(!hot.begun){release();return}
 hot.event.secs=Math.min(hot.event.secs||99,hot.age+.4);root.RVGolden?.quiet?.();wake()
}
// The yes: the golden card takes the place of the waiting one, without its entrance, and the trumpets take over the roll.
function winWait(req){
 for(let i=queue.length-1;i>=0;i--)if(waits(queue[i]))queue.splice(i,1);
 if(!waits(hot))return;
 if(!hot.begun||hot.event.secs){release();return}
 req.from=.3;req.location=hot.location;hot=null
}
function permitted(kind){return names.includes(kind)&&options.enabled&&options[kind==='badge'?'award':kind]!==false}
const allowed=u=>u.demo||u.event.manual===true||permitted(u.event.kind);
function configure(m){
 on=m?.on===true;hostModel=m?.mask?'':m?.character||'';
 const next=m?.audienceCards||{},old=options;
 if(typeof next.auto==='boolean')setAuto(next.auto);
 options={...next,enabled:!fitting&&next.enabled===true,sound:!fitting&&next.sound===true,landing:!fitting&&next.landing===true};
 if(!on){disconnect();presented='';liveAt=0;return}
 if(!options.enabled&&old.enabled){disconnect();return}
 if(!options.sound||hot?.event.kind==='arrive'&&!options.landing){paused=false;hush()}
 if(options.enabled)prepare();
 if(hot&&!allowed(hot))release();
 for(let i=queue.length-1;i>=0;i--)if(!allowed(queue[i]))queue.splice(i,1);
 if(options.chat===false){
    if(hot)hot.event.chat=null;
    for(const u of queue)u.event.chat=null
 }
 if(!options.enabled||!options.chat){vote=null;return}
 const v=next.rating;
 // Every audience configuration is a complete snapshot. New review, a
 // source switch or a lost ballot must withdraw the cached aggregate.
 // Leave an already composed earlier result alone.
 vote=null;
 if(!v)return;
 if(typeof v.id!=='string'||v.id.length>64||!v.id||!Number.isSafeInteger(v.serial)||!Number.isFinite(v.mean)||
    v.mean<1||v.mean>10||!Number.isSafeInteger(v.votes)||v.votes<1||v.votes>10000000)return;
 if(playing?.id===v.id&&serial===v.serial&&(v.cardSerial??0)===cardSerial){
   vote={id:v.id,serial,cardSerial,mean:Math.round(v.mean*10)/10,at:now()};
   // The last vote can be on its way to the viewport when a review is
   // published. It can only update a matching take before chat appears.
   if(hot&&hot.age<5.6&&hot.track===v.id&&hot.take===playing.since)hot.event.chat=vote.mean;
   for(const u of queue)if(u.track===v.id&&u.take===playing.since)u.event.chat=vote.mean
 }
}
function add(event,demo=false){
 const t=now();
 if(!demo){
   if(event.manual!==true&&!permitted(event.kind)||seen.has(event.id))return;
   if(event.manual===true)prepare();
   seen.add(event.id);if(seen.size>500)seen.delete(seen.values().next().value);
 }
 // Dec 24 evening rule: a result that arrives when another artist's song is live never covers it. The desk has it.
 // One that was given before that song came, and only now is told by the website, was simply on its way (Dec 25).
 const told=wall()-event.at,late=told-silent(event.at,wall()),ours=told<=UNNAMED||late<=LATE&&known(event);
 const onWay=['award','badge','pass','gold'].includes(event.kind)&&event.at<songAt&&ours;
 if(!demo&&!onWay&&event.manual!==true&&event.forSong!==true&&onAir&&['award','badge','placed','pass','gold'].includes(event.kind)&&
   !about(onAir,event)&&(clean(onAir.artist)||event.title&&event.title!==clean(onAir.title)))return;
 const musicResult=event.kind==='award'||event.kind==='pass';
 // Matching text alone cannot distinguish two different submissions.
 const same=event.forSong===true&&playing&&event.at>=playing.since&&t-playing.at<=22;
 const track=musicResult&&!demo&&same?playing.id:null;
 if(track&&options.chat&&vote?.id===track&&vote.serial===serial&&vote.cardSerial===cardSerial&&t-vote.at<150)event.chat=vote.mean;
 const limit=event.ready?TALK:event.kind==='intro'?15:event.kind==='arrive'?55:event.kind==='boost'||given({event})?PATIENCE:118;
 const age=demo||!event.at?0:Math.max(0,(wall()-event.at)/1000);
 if(age>=limit)return;
 if(event.kind==='badge'&&!demo&&lastGold&&onePress(lastGold,event))return;
 // A slow yes still brings the gold, once for a song, and only while that song is the one on air (Dec 25).
 if(event.kind==='gold'&&!demo&&event.replay!==true&&(!onAir&&late>12000&&!ours||
   lastGold&&goldSong===airId&&lastGold.title===event.title&&lastGold.artist===event.artist))return;
 if(event.kind==='gold'&&!demo){
   lastGold=event;goldSong=airId;
   for(let i=queue.length-1;i>=0;i--)if(queue[i].event.kind==='badge'&&onePress(event,queue[i].event))queue.splice(i,1);
   if(hot?.event.kind==='badge'&&onePress(event,hot.event))release()
 }
 // A late result of the same artist may play, but cannot cancel this
 // artist's welcome. A stale row cannot cancel anything.
 if(event.kind==='intro'||track||event.kind==='gold'&&same)retireIntro();
 // The host changed the verdict and the first card has not begun: only the newest plays. One on screen is never cut.
 if(!demo&&event.instead){
   for(let i=queue.length-1;i>=0;i--)if(queue[i].event.id===event.instead&&!queue[i].begun)queue.splice(i,1);
   if(hot&&!hot.begun&&hot.event.id===event.instead)release()
 }
 const scope=track&&playNumber>0?{id:track,serial,cardSerial,playSerial:playNumber}:null;
 const req={event,demo,track,scope,take:track?playing.since:0,until:t+limit-age,age:0,armed:false,cheered:false};
 if(queue.length>=40){
   const kick=queue.findIndex(r=>rank(r)<rank(req));
   if(kick<0)return;queue.splice(kick,1)
 }
 if(event.kind==='gold'&&!demo)winWait(req);
 queue.push(req);save();wake()
}
// One automatic intro path. Confirmed play revisions can replay the same
// submission. An initial waiting -> open transition is still the first take.
function observe(s,rx){
 if(!on||fitting)return;
 const t=now(),w=wall(),ctx=s?.context;
 if(!Number.isSafeInteger(rx)||rx<liveAt)return;
 if(!ctx||ctx.state!=='ready'||rx>w+1500||w-rx>=15000||!Number.isSafeInteger(ctx.serial)||ctx.serial<0||
   (ctx.checkedAt!=null&&(!Number.isSafeInteger(ctx.checkedAt)||ctx.checkedAt>w+1500||w-ctx.checkedAt>=15000))){
   if(ctx&&(ctx.cardSerial||0)===cardSerial)pause(ctx.state==='stale');else disconnect();return
 }
 if(serial!==null&&ctx.serial!==serial||inputAt&&rx-inputAt>=15000)pause();
 if(ctx.checkedAt>0){
   if(answered&&ctx.checkedAt-answered>=SILENT)silences=[...silences,[answered,ctx.checkedAt]].slice(-20);
   answered=Math.max(answered,ctx.checkedAt)
 }
 const nextRoom=Number.isSafeInteger(ctx.cardSerial)?ctx.cardSerial:0;
 if((serial!==null||hot||queue.length)&&nextRoom!==cardSerial){disconnect();aired=[]}
 if(serial===null&&queue.length)wake();
 cardSerial=nextRoom;
 serial=ctx.serial;inputAt=liveAt=rx;
 restore();
 const q=s.song;
 if(q?.id&&s.onAir===true&&!q.playerOnly){
   if(airId&&airId!==q.id)nextSong(q);
   airId=q.id;onAir=q;
   const heard={id:q.id,title:clean(q.title),artist:clean(q.artist,36)};
   if(aired.at(-1)?.id===q.id)aired[aired.length-1]=heard;else aired=[...aired,heard].slice(-6);
   const base=serial+'/'+cardSerial+'/'+q.id;
   const rev=ctx.playState==='open'&&Number.isSafeInteger(ctx.playSerial)&&ctx.playSerial>0?ctx.playSerial:0;
   if(base!==playBase){playBase=base;playNumber=playClock=replayAfter=0}
   if(rev&&rev<playNumber)return; // late heartbeat for a retired play
   const replay=!!(rev&&playNumber&&rev!==playNumber);
   if(replay)replayAfter=playClock;
   if(rev)playNumber=rev;
   if(!playing||prior!==base||replay||playing.ended){
     retireIntro(replay?'':q.id);vote=null;playing={id:q.id,at:t,since:rx};
   }
   // The card of this song stood through the silence. It has been presented, and is an ordinary card again.
   const stood=[hot,...queue].filter(u=>u?.held);
   for(const u of stood)u.held=false;
   if(stood.length)presented=base+'/'+(playNumber||0);
   prior=base;
   playing={id:q.id,at:t,since:playing.since};
   // Active projects and open Hype ledgers can exist before Play. Keep a
   // manual introduction available during prep, but only announce starting
   // playback automatically from a fresh, advancing site observation.
   const key=base+'/'+(playNumber||0),p=q.playback;
   const retired=ctx.playState==='stale'||(ctx.playState==='closed'&&s.finish?.id===q.id);
   lastSong=!retired?{key,title:clean(q.title),artist:clean(q.artist,36),cover:q.cover}:null;
   const freshClock=Number.isSafeInteger(p?.at)&&p.at>=playClock&&p.at>replayAfter&&p.at<=w+1500&&w-p.at<15000;
   const playable=freshClock&&p.playing===true&&!p.observedOnly&&
     !['suspended','closed','stale'].includes(ctx.playState);
   if(freshClock)playClock=p.at;
   if(retired)retireIntro();else if(!playable)retireAuto();
   // A pause must not repeat an intro. If the first packet had no play
   // serial, carry its intro decision across the first resolved play.
   if(!replay&&rev&&presented===base+'/0')presented=key;
   // The artist name can come a moment after the title, or not at all. The card then shows the title alone.
   if(lastSong?.artist)for(const u of [hot,...queue])if(u?.event.kind==='intro')u.event.artist||=lastSong.artist;
   if(playable&&lastSong?.title&&presented!==key){
     presented=key;
     if(autoPresent&&(!options.enabled||options.intro!==false)&&!(q.playback?.progress>.25))
       add({id:'song/'+key,automatic:true,kind:'intro',title:lastSong.title,artist:lastSong.artist,cover:q.cover,at:rx,manual:!options.enabled});
   }
 introduce()
 }else{
   // An idle packet can precede its own verdict. Keep only a brief
   // association for matching that result, never a stale welcome.
   onAir=null;lastSong=null;retireIntro();
   if(q?.playerOnly){vote=null;playing=null;prior=''}
   else if(playing){
     playing.idleAt??=rx;
     if(q?.id===playing.id||s.finish?.id===playing.id)playing.ended=true
   }
 }
 if(playing&&t-playing.at>22){retireIntro();playing=null;vote=null}
 if(!options.enabled||!Array.isArray(s.moments))return;
 for(const e of s.moments.slice(0,30)){
   if(!allowId(e?.id)||e.draft===true||e.confirmed===false||e.preview===true||e.delivery_pending===true||!Number.isSafeInteger(e.at)||w-e.at>(e.kind==='boost'||given({event:e})?PATIENCE*1000:120000)||w-e.at< -1500||
     !names.includes(e.kind)||e.kind==='intro'||(!e.title&&e.kind!=='badge'&&e.kind!=='boost')||!e.artist)continue;
   // Transport fields are allowlisted upstream. Do not accept a second
   // source of scores or decoded bitmaps in a review payload.
   const target=q?.id||(!q&&s.onAir===false?s.finish?.id:null);
   const event={id:e.id,kind:e.kind,at:e.at,forSong:e.forSong===true&&!!playing&&target===playing.id,title:clean(e.title),artist:clean(e.artist,36),
     media:e.media,cover:e.cover,face:e.face,remoteBadge:e.badgeImage,host:clean(e.host,36),
     badge:clean(e.badge,48),replay:e.replay===true,instead:e.instead,grade:e.grade,grades:e.grades,
     word:e.word,quote:clean(e.quote,90)};
   if(event.kind==='boost'){
     event.tier=e.tier;if(!polite(event.artist))event.artist='A fan';if(!polite(event.title))event.title=''
   }
   if((event.title||event.kind==='boost'||event.kind==='badge'&&event.badge)&&event.artist)add(event)
 }
 save()
}
function command(m){
 // A picture that stood still reads the desk late. The card of a song that still waits for Play may come up to 30 s late.
 const calm=m?.kind==='present'&&m.ready===true;
 if(!on||!Number.isSafeInteger(m?.at)||wall()-m.at>(calm?30000:1500)||m.at-wall()>1500)return;
 if(m.kind==='clear'){clear();return}
 if(m.kind==='wait'){if(!fitting&&!('practice' in m)){if(m.on===true)startWait(m.at);else endWait()}return}
 if(m.kind==='auto'){setAuto(m.on!==false);return}
 if(m.kind==='present'&&m.ready===true){if(!fitting&&typeof m.song==='string'&&m.song){want={song:m.song.slice(0,80),at:m.at,got:wall()};introduce()}return}
 if(m.kind==='present'){
   // The desk's Present key: the song on air now, from the real feed. In the private fitting only, a labelled sample.
   if(!fitting){
     if(!lastSong?.title||wall()-liveAt>=15000)return;
     if(seen.has('present/'+lastSong.key+'/'+m.at))return;
     retireIntro();presented=lastSong.key;
     add({id:'present/'+lastSong.key+'/'+m.at,kind:'intro',title:lastSong.title,artist:lastSong.artist,cover:lastSong.cover,at:m.at,requestAt:m.at,manual:true});
     return
   }
   clear();prepare();
   add({kind:'intro',artist:'Nova June',title:'Silk Wave',cover:null,manual:true},true);
   return
 }
 // The desk's practice keys. The app lets them through in practice only (server.js), and every sample wears the
 // word PRACTICE. In a show there is no way to play a sample card.
 const practice=m.practice===true&&root.location?.host==='127.0.0.1:8797';
 if(!fitting&&!practice||!names.includes(m.kind))return;
 if(!practice||m.more!==true)clear();prepare();
 const pass=m.kind==='pass';
 // The practice review names one of the nine made-up songs by its number and sends the grades the host gave it.
 const own=practice&&root.RVPracticeSongs?.find(m.song);
 if(own){
   const letter=x=>typeof x==='string'&&/^[ABCDF]$/.test(x),result=pass||m.kind==='award';
   if(result&&(!letter(m.grade)||!Array.isArray(m.grades)||m.grades.length!==6||!m.grades.every((x,i)=>letter(x)||x==='N/A'&&(i===1||i===4))))return;
   const said=typeof m.quote==='string'?m.quote.replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,120):'';
   add({kind:m.kind,practice,artist:own.artist,title:own.title,media:m.media==='film'?'film':'song',badge:pass?'':'Your show badge',
     host:hostModel==='cat07'?'Melanie':hostModel==='hatter15'?'The Hatter':'Host',...(result?{grade:m.grade,grades:[...m.grades]}:{}),...(said?{quote:said}:{}),chat:null},true);
   return
 }
 add({kind:m.kind,practice,artist:m.kind==='boost'?'Max Rivers':'Nova June',title:'Silk Wave',tier:'moment',media:m.media==='film'?'film':'song',host:hostModel==='cat07'?'Melanie':hostModel==='hatter15'?'The Hatter':'Host',word:pass?'promising':'gem',
     badge:pass?'':'After Hours',grade:pass?'C':'B',grades:pass?['B','C','C','C','B','D']:['A','B','B','A','B','B'],chat:options.chat===false?null:8.3},true)
}
// Sign and companion overlay coordinates are 1080x1920. The HUD is drawn
// in 720x1280. Leave the right action rail and the crowd skyline free.
// 19 Dec lead review ("the card nearly touches her mouth and chin, cramped and amateur"): with a face in view the card sits
// at MID-CHEST with at least half a face height of clear air under the chin, scaled down before it ever crowds the face,
// and never into the waveform strip at the bottom of the picture (js/v9/stage-wave.js, y 1242). The hype bar steps aside
// while a card is up (song-hype.js `blocked`), so the band under the face holds the card OR the hype bar, never both.
// 19 Dec owner review (TikTok LIVE): nothing below CHAT_TOP 800 (TikTok's chat, gift bar and comment box from ~64%,
// GPT's audience monitor) and nothing above BAND 198 (TikTok's header + the waveform strip, js/v9/stage-wave.js).
// A close-framed host with no chest room: the card takes the TOP BAND (bandSlot), scaled down, never over the face.
const CHIN_GAP=.55,CHEST=1.75,FLOOR=800,BAND=198;      // CHEST: the card's centre, in face heights under the chin
function chestSlot(h,down,head,strips,last){
 const chin=head.eye+.68*head.faceH,top0=chin+CHIN_GAP*head.faceH+4,mid=chin+CHEST*head.faceH;
 const ok=(y,z)=>y-h*z>=top0&&y+down*z<=FLOOR&&strips.every(([a,b])=>y-h*z>=b||y+down*z<=a);
 if(last&&last.chest&&ok(last.y,last.z))return last;
 for(const z of [.814,.748,.676,.62,.58,.54,.5]){
  const centred=Math.round(mid+(h-down)*z/2),high=Math.ceil(top0+h*z);
  for(const y of [Math.max(centred,high),high,...strips.map(([,b])=>Math.ceil(b+h*z))])if(ok(y,z))return {x:338,y,z,chest:true}
 }
 return null
}
function bandSlot(h,down,head,strips,last){
 const faceTop=head.eye-.67*head.faceH-11;
 const ok=(y,z)=>y-h*z>=BAND&&y+down*z<=faceTop-8&&strips.every(([a,b])=>y-h*z>=b||y+down*z<=a);
 if(last&&last.band&&ok(last.y,last.z))return last;
 for(const z of [.814,.748,.676,.62,.58,.54,.5]){const y=Math.ceil(BAND+h*z);if(ok(y,z))return {x:338,y,z,band:true}}
 return null
}
// The two newest cards are lower than the rest, so beside a tall head they may be drawn larger.
const NEW=['boost','placed'],rise=k=>NEW.includes(k)?88:106;
// A new spot keeps room for a breathing head (air), so the card does not have to move again. Only a tight picture goes without.
function slot(e,head,sign,overlay,last,compact=false){
 const air=head?.eye&&head.faceH>0?.08*head.faceH:0;
 return place(e,head,sign,overlay,last,compact,air)||(air?place(e,head,sign,overlay,null,compact,0):null);
}
function place(e,head,sign,overlay,last,compact,air){
 const strips=[sign,overlay].filter(r=>r&&r.x<945&&r.x+r.w>46&&r.w>0&&r.h>0)
   .map(r=>[r.y/1.5-8,(r.y+r.h)/1.5+8]);
 // h / D: the plate as project() draws it (top y-159z or y-106z, bottom y+108z), so the TikTok floor holds to the pixel.
 const result=e.kind==='award'||e.kind==='pass',h=result&&!compact?159:rise(e.kind),D=rise(e.kind)===106?108:88;
 const face=head?.eye&&head.faceH>0;
 // When the camera crosses a placement boundary, keep the last safe card.
 // Never move it through the eyes or mouth just to follow a small head bob.
 // Dec 24: drawn characters breathe too, so this holds for every host, not only a measured face.
 if(face&&last){
   const top=last.y-h*last.z,bottom=last.y+D*last.z;
   if(top>=BAND && bottom<=FLOOR &&
     (bottom<=head.eye-.46*head.faceH-5 || top>=head.eye+.68*head.faceH+9) &&
     strips.every(([a,b])=>top>=b || bottom<=a))return last;
 }
 if(face){const c=chestSlot(h,D,head,strips,last)||bandSlot(h,D,head,strips,last);if(c)return c}
 if(face)strips.push([head.eye-.46*head.faceH-5-air,head.eye+.68*head.faceH+9+air]);
 const clear=(y,z)=>y-h*z>=BAND&&y+D*z<=FLOOR&&strips.every(([a,b])=>y-h*z>=b||y+D*z<=a);
 // Lock to the selected space rather than chase tiny changes of head pose.
 if(last&&!last.chest&&!last.band&&clear(last.y,last.z))return last;
 // 19 Dec (GPT Studio-31 frames 16-21): the card is a LOWER THIRD over the chest and the crowd. Try every size below the
 // face first; only when no size fits under the face does it go above (a close-framed host, a tall sign).
 const faceBottom=head?.eye&&head.faceH>0?head.eye+.68*head.faceH+9+air:0;
 // A close-framed host leaves less room under the chin, so the low pass may also shrink the card a little (.62/.58)
 // before it ever goes over the head.
 for(const pass of ['low','any'])for(const z of pass==='low'?[.814,.748,.676,.62,.58]:[.814,.748,.676]){
  const below=head?Math.ceil(head.eye+.68*head.faceH+10+air+h*z):705;
  for(const y of [720,694,662,below,308,347,278,740,600,500,...strips.flatMap(([a,b])=>[Math.floor(a-D*z),Math.ceil(b+h*z)])]){
   if(pass==='low'&&faceBottom&&y-h*z<faceBottom)continue;
   if(clear(y,z))return {x:338,y,z}
  }
 }
 // 19 Dec QA sweep (L1): the chibi hosts (Ryo, Melanie classic) report a head so tall (faceH ~265) that a RESULT card
 // (award / pass, 159 tall) fit neither the chest, the band above the hair nor any size tried above, so the site's
 // award waited forever and never drew. Last resort: the TOP BAND as on cat07 / hatter15 (y >= 198), over the hair but
 // never past the brow line (the face strip pushed above), shrinking to z .5 before giving up.
 if(face)for(const z of [.62,.58,.54,.5]){const y=Math.ceil(BAND+h*z);if(clear(y,z))return {x:338,y,z}}
 // Dec 25: and between a film and the small host under it.
 if(face)for(const z of [.62,.58,.54,.5])for(const [,b] of strips){const y=Math.ceil(b+h*z);if(clear(y,z))return {x:338,y,z}}
 // A few pixels of breathing room at the lower edge can avoid flickering
 // when the host holds still at the limit of the normal chest placement.
 if(face&&head.measured){
   const z=.54,y=Math.floor(FLOOR-D*z);
   if(clear(y,z))return {x:338,y,z};
 }
 return null
}
// "Lighter effects" from the speed keeper, when it is there: no moving light on the new cards.
function lighter(){const e=root.RVEase?.step;try{return Number(typeof e==='function'?root.RVEase.step():e)>0}catch{return false}}
function hold(){
 if(!paused&&sound&&!sound.paused){paused=true;sound.pause();root.RVPictureSound?.stop('award');root.RVPictureSound?.stop('arrival')}
 if(waits(hot))root.RVGolden?.quiet?.();
 box=null;
}
// A made-up song has its own cover on this PC. Only its practice number, or a practice card with its exact title, may use it.
function samplePic(d){
 const list=root.RVPracticeSongs,no=/(?:^|\/)practice-(s\d)(?:\/|$)/.exec(d?.id||'')?.[1],own=no?list?.find(no):d?.practice===true?list?.SONGS?.find(s=>s.title===d.title):null;
 return own?'/assets/host28/practice/'+own.id+'.webp':'';
}
function begin(u){
 const d=u.event;u.armed=true;
 const sample=samplePic(d);
 if(sample){getArt('coverImage',d,sample,true);if(d.kind==='gold')getArt('faceImage',d,sample,true);}
 if(!u.demo){
  getArt('coverImage',d,d.cover);
  getArt('faceImage',d,d.face);
  getArt('badgeImage',d,d.remoteBadge)
 }
}
function project(g,{head,sign,overlay,blocked,occupied,review}){
 const t=now(),dt=t-clock;clock=t;box=null;paper=g;
 if(!on||(!hot&&!queue.length))return false;
 if(!fitting&&wall()-playClock>=15000)retireAuto();
 const manual=hot?.event.manual===true&&!hot.held||queue.some(u=>u.event.manual===true),held=hot?.held===true;
 const fresh=liveAt&&wall()-liveAt<15000;
 const demo=hot?.demo||queue.some(u=>u.demo);
 if(!fitting&&!demo&&(manual?!fresh:!options.enabled&&!held||!inputAt||wall()-inputAt>=15000)){
   if(manual||!options.enabled&&!held)disconnect();else pause();
   if(!hot?.begun)return false
 }
 // The next song's own card waits for what the last one was given.
 if([hot,...queue].some(given))for(const u of queue)if(u.event.kind==='intro')u.until=Math.max(u.until,t+3);
 for(let i=queue.length-1;i>=0;i--){
   const u=queue[i];if(t>=u.until||!allowed(u))queue.splice(i,1)
 }
 if(hot&&t>=hot.until+(hot.begun?15:0))release();      // a begun one is never cut at the end of its patience
 if(hot&&!hot.begun&&queue.length&&queue.some(u=>rank(u)>rank(hot))){
   // A gift may have occupied the frame before a low-priority card
   // ever started. Reconsider it without replaying a visible cue.
   if(queue.length<40)queue.unshift(hot);
   release()
 }
 if(queue.some(u=>u.event.kind==='boost')){root.RVHostBoost?.prepare();if((root.RVHostBoost?.known()??'none')==='none')root.RVBoostFilm?.prepare()}
 if(!hot&&queue.length){
   let i=0;
   for(let j=1;j<queue.length;j++)if(before(queue[j],queue[i]))i=j;
   hot=queue.splice(i,1)[0];if(!hot.armed)begin(hot)
 }
 if(!hot)return false;
 const u=hot,d=u.event,k=d.kind,isReview=['award','pass','gold','badge','wait'].includes(k);
 if(options.chat===false)d.chat=null;
 const occupiedByHost=review==='call'||(review==='grade'||review==='reveal')&&!isReview;
 // Gifts, the timer's victory, opening, discussion questions and boss have
 // their own action. Keep the same playhead while they have the screen.
 // Only a six-grade rail needs the extra 53 units above the plate.
 // If a sign and the face leave no room for it, reveal the same six
 // grades in the plate after the headline instead of losing the award.
 const result=k==='award'||k==='pass';
 let compact=!!(head?.measured&&result&&(u.location?.compact||!Array.isArray(d.grades)||d.grades.length!==6));
 let pos=slot(d,head,sign,overlay,u.location,compact);
 if(!pos&&head?.measured&&result&&!compact){
   pos=slot(d,head,sign,overlay,null,true);compact=!!pos;
 }
 if(pos&&compact&&!pos.compact)pos={...pos,compact:true};
 if(blocked||occupied||occupiedByHost||!pos||root.RVSongHype?.isVoting?.()&&!u.begun){
   if(!deadline)deadline=t;
   hold();return false
 }
 if(!u.begun){
   u.begun=true;if(!d.played){d.played=true;music(k)}u.age=u.from||0
 }else if(!deadline&&dt>=0&&dt<.7&&!talking(u,t))u.age+=dt;
 if(paused&&sound&&options.sound){paused=false;sound.play().catch(()=>{})}
 // A safe row can switch sides on a fast lean. Bring the card back in
 // within its new row. Sliding through the host would cover the eyes.
 if(head?.measured && !reduce?.matches && u.location && Math.abs(u.location.y-pos.y)>100)u.movedAt=t;
 const settle=u.movedAt==null||reduce?.matches?1:Math.max(0,Math.min(1,(t-u.movedAt)/.11));
 const gain=.24+.76*settle*settle*(3-2*settle);
 deadline=0;u.location=pos;
 if(k==='boost'){
   // Alone, a thank-you stays six seconds. When more are waiting, or one was up a moment ago, each gets four.
   const more=queue.some(x=>x.event.kind==='boost');
   d.secs??=more||t-boostAt<2?4:6;
   if(more&&d.secs>4)d.secs=Math.min(d.secs,Math.max(4,u.age+.5));
   boostAt=t
 }
 if(u.age>=(d.secs||engine.duration(k))){
   // The host's own boost video plays to its end after the card has gone. An award or a Golden Buzzer does not wait for it.
   const own=root.RVHostBoost;
   if(k==='boost'&&own?.playing(u)){
     if(!queue.some(x=>rank(x)>rank(u))&&own.draw(g,u,head)){box=null;return true}
     if(!queue.some(x=>rank(x)>rank(u))&&own.playing(u))return false;
     own.finish(u)
   }
   release();return false
 }
 const tag=pos.z*(result&&!compact?159:rise(k));
 box={x:pos.x-346*pos.z,y:pos.y-tag,w:692*pos.z,h:tag+pos.z*(NEW.includes(k)?88:108)};
 const colour=root.RVColours?.paint?.(root.RVColours?.panels?.());
 // Use the visible room poll only when the website published this exact
 // result. Never merge it into the host grade or a separate grading ballot.
 const poll=options.chat===true&&u.scope&&d.chat==null?root.RVSongHype?.chatPoll?.(u.scope):null;
 const publicCard=poll?{...d,chat:poll.mean,chatPoll:true}:d;
 const previousAlpha=g.globalAlpha;
 if(gain<1 && Number.isFinite(previousAlpha))g.globalAlpha=previousAlpha*gain;
 // The host's own boost video runs under the card, for every boost and tip, as on the website.
 const own=k==='boost'?root.RVHostBoost:null;own?.prepare();own?.draw(g,u,head);
 // A host without one has the rocket. A small Spark tip has the card alone.
 if((own?.known()??'none')==='none'&&k==='boost'&&d.tier!=='spark'&&!reduce?.matches&&!lighter()){const film=root.RVBoostFilm;film?.prepare();film?.draw(g,u,u.age,head?.x)}
 let painted;
 try{painted=engine.draw(g,u.age,publicCard,{width:720,height:1280,x:pos.x,y:pos.y,scale:pos.z/.8333333,compactGrades:compact,
   accent:colour?.[1],edge:colour?.[2],reduced:!!reduce?.matches,calm:lighter()});
 }catch(e){
   // A mistake in one of the new drawings ends that card. The cards behind it play on.
   if(!NEW.includes(k))throw e;
   if(Number.isFinite(previousAlpha))g.globalAlpha=previousAlpha;release();return false
 }
 if(gain<1 && Number.isFinite(previousAlpha))g.globalAlpha=previousAlpha;
 // What has sounded is written down at once: a restart must not sound it again.
 const sounded=(d.rang?1:0)+(d.landed?2:0)+(d.played?4:0)+(u.cheered?8:0);if(!u.demo&&sounded!==u.noted){u.noted=sounded;save()}
 // The renderer's first call succeeds at zero opacity. A blocked, transparent,
 // failed or sample draw cannot count as a real portrait receipt.
 if(painted===false){box=null;return false}
 if(!u.demo&&!u.received&&painted===true&&gain>=.85&&u.age>=.25){
   u.received=true;receipts.push({kind:k,at:wall(),requestAt:d.requestAt||0});
   if(receipts.length>8)receipts.shift();
 }
 if(!u.cheered&&((k==='award'&&u.age>=1.5)||(k==='gold'&&u.age>=(root.RVReviewArt.GOLD_LANDS??1.6))||(k==='badge'&&u.age>=.28))){
   u.cheered=true;
   if(!u.demo)root.dispatchEvent?.(new Event('rv:host-award'))
 }
 if(!u.chatCheer&&k==='award'&&u.age>6.7&&publicCard.chat){
   u.chatCheer=true;
   if(!u.demo)root.dispatchEvent?.(new Event('rv:host-award'))
 }
 return true;
}
function status(){
 const history=recent();
 if(!on||!fitting&&!options.enabled&&!hot&&!queue.length&&!history.length)return null;
 const busy=!!box&&!!(hot?.demo||hot?.received);
 return {busy,waiting:queue.length+(hot&&!busy?1:0),kind:busy&&!waits(hot)?hot.event.kind:'',
   ...(history.length?{last:history[history.length-1],receipts:history}:{})}
}
// For js/host28/first-use.js, before the show: one strip of the boost card at one moment of its life, on a canvas nobody
// sees. false = not wanted here or its pictures are still loading, null = that was all of it. Nothing is queued or played.
const MOMENTS=[.3,.62,1.4],STRIPS=6;
function rehearse(g,step){
 if(!permitted('boost')||!engine||!textures.jewel||!textures.plaque)return false;
 const age=MOMENTS[Math.floor(step/STRIPS)];if(age===undefined)return null;
 g.clearRect(0,0,720,1280);g.beginPath();g.rect(0,520+step%STRIPS*40,720,40);g.clip();
 engine.draw(g,age,{kind:'boost',artist:'A fan',title:'A song',tier:'boost'},{width:720,height:1280,x:338,y:640,scale:1,reduced:!!reduce?.matches,calm:lighter()});
 return true
}
root.RVReviewMoments=Object.freeze({configure,observe,command,project,disconnect,rehearse,lost:pause,status,presenter:()=>({auto:autoPresent,song:lastSong?{title:lastSong.title,artist:lastSong.artist}:null,fresh:!!liveAt&&wall()-liveAt<15000}),active:()=>!!box,
 // A boost held through a pause of the feed asks for no room on the stage until the feed is back.
 pending:()=>!!hot||queue.some(u=>serial!==null||u.demo||!isBoost(u)&&!given(u)),rect:()=>box,playing:()=>!!sound&&!sound.paused&&!sound.ended&&sound.volume>0});
})(window);
