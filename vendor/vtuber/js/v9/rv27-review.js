// Host verdicts come only from the linked show. Gifts and grades use separate inputs. No event payload is persisted.
(function(root){
  'use strict';
  // Design coordinates for a 9:16 LIVE. Conservative clearances for the
  // creator header, right rail, floating gift notices and comment stack.
  const LIVE=Object.freeze({left:40,right:620,top:185,bottom:600,width:720,height:1280});
  const MODES={call:'off',listen:'off',vibe:'flow',grade:'off',review:'off',reveal:'off',boss:'fire'};
  const GRADES={promising:'Promising',solid:'Solid',gem:'Hidden Gem',fire:'Fire'};
  const owns=(o,key)=>typeof key==='string' && Object.prototype.hasOwnProperty.call(o,key);
  const clean=(v,len)=>Array.from(typeof v==='string' ? v.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/https?:\/\/\S+|www\.\S+|\S+\.com\b\S*/ig,'')
    .replace(/\s+/g,' ').trim() : '').slice(0,len).join('');
  const count=n=>Number.isSafeInteger(n)&&n>0 ? Math.min(n,9999) : 1;
  const number=n=>Number.isSafeInteger(n)&&n>0 ? Math.min(n,10000000) : 0;
  const grade=k=>owns(GRADES,k)?k:'';
  function keys(e){
    const uid=/^[1-9]\d{0,24}$/.test(String(e.uid||''))?'u'+e.uid:'';
    const handle=typeof e.handle==='string'&&/^@?[\w.]{1,24}$/.test(e.handle)?'h'+e.handle.replace(/^@/,'').toLowerCase():'';
    return [uid,handle].filter(Boolean);
  }
  // Only the public projection can reach the renderer. No uids, viewer names, comments or private notes.
  function screen(r){
    if(!r||!owns(MODES,r.step)||!Number.isSafeInteger(r.at)||r.at<=0)return null;
    const o={step:r.step,at:r.at};
    if(o.step==='call'||o.step==='reveal'){
      o.artist=clean(r.artist,36);o.title=clean(r.title,60);
      if(o.step==='call')o.first=r.first===true;
    }
    if(o.step==='grade'||o.step==='reveal'){
      o.votes=number(r.votes);
      o.mean=o.votes&&Number.isFinite(r.mean)&&r.mean>=1&&r.mean<=10?Math.round(10*r.mean)/10:null;
    }
    if(o.step==='reveal'){o.verdict=grade(r.verdict);o.line=clean(r.line,80);}
    return o;
  }
  function create(clock=Date.now){
    const seen=new Set(), thanks=new Map();
    let total=0,votes=0,step='',at=0,current='',play=clock(),linkedGrade='',values={},frozen=null;
    let gifts=0,rx=0,connected=false,ended=false,emptySince=null,round=0;
    let serial=null,cardSerial=0,source='',genre='',playback=null,playerOnly=false;
    const edited=new Set();
    function clearBallots(){seen.clear();total=0;votes=0;}
    function reset(id='',title=''){
      clearBallots();step='';at=0;current=id;play=clock();linkedGrade='';
      genre='';playback=null;playerOnly=false;edited.clear();
      values={title,artist:'',first:false,line:''};frozen=null;ended=false;emptySince=null;round++;
    }
    reset();
    // A local socket can disappear with no final empty packet. Expire only
    // the linked review. A host's independent manual card stays usable.
    function expire(){
      if(!current||clock()-rx<15000)return false;
      connected=false;source='stale';reset();return true;
    }
    function show(m){
      if(m?.t!=='v8-show'||!m.s||!Number.isSafeInteger(m.rx)||m.rx<rx||m.rx>clock()+1500||clock()-m.rx>=15000)return false;
      const s=m.s,id=clean(s.song?.id,96);
      const switched=s.context&&serial!==null&&s.context.serial!==serial;
      // A new audience can hear the same website play. Retire its predecessor's
      // ballots, frozen results and thank-yous without discarding the host's work.
      const nextRoom=Number.isSafeInteger(s.context?.cardSerial)&&s.context.cardSerial>0?s.context.cardSerial:0;
      const roomChanged=nextRoom!==cardSerial;
      if(roomChanged){
        cardSerial=nextRoom;
        clearBallots();thanks.clear();gifts=0;linkedGrade='';
        if(step==='grade'||step==='reveal'){step='';at=0;frozen=null;}
      }
      const gap=!!current&&m.rx-rx>=15000;
      rx=m.rx;
      if(s.context)serial=s.context.serial;
      source=s.context?.state||'';
      if(source&&source!=='ready'){
        connected=false;
        if(source==='unavailable'&&switched){thanks.clear();gifts=0;}
        if(current)reset();
        return true;
      }
      // LIVE Link can emit an empty state during a connection hand-off.
      // A short gap is not a new play of the same song. Never carry a vote
      // into a different song, a confirmed replay or a stale reconnect.
      const finish=clean(s.finish?.id,96);
      const stale=switched||gap||(emptySince!==null && rx-emptySince>=15000);
      const wasConnected=connected;
      connected=!!(id&&s.onAir===true);
      let change=connected!==wasConnected||roomChanged;
      if(connected){
        if(current!==id||ended||stale){
          reset(id,clean(s.song.title,60));change=true;
        }
        const p=s.song.playback;
        playerOnly=s.song.playerOnly===true;
        playback=p&&typeof p.playing==='boolean'&&Number.isSafeInteger(p.at)?p:null;
        genre=clean(s.song.genre,40);
        emptySince=null;
      }else if(current){
        playback=null;
        if(switched||gap||roomChanged){reset();return true;}
        if((id&&id===current)||finish===current)ended=true;
        if(emptySince===null)emptySince=rx;
        // Allow the site's delayed finish and verdict to arrive first.
        if(!id&&!finish&&rx-emptySince>=20000){reset();return true;}
      }
      if(id&&id===current){
        for(const [key,n] of [['title',60],['artist',36]]){
          const next=clean(s.song[key],n);
          if(next&&!edited.has(key)&&values[key]!==next){values[key]=next;change=true;}
        }
      }
      // A late verdict is usable only for this artist. The previous
      // finish can still be in the packet when a new song starts.
      const direct=id&&id===current&&!playerOnly?grade(s.grade):'';
      const late=(!connected&&current&&finish===current&&(!id||id===current))?grade(s.finish.grade):'';
      const g=direct||late;
      if((g||connected&&s.context)&&g!==linkedGrade){
        if(step==='reveal'){step='';at=0;frozen=null;}
        linkedGrade=g;change=true;
      }
      return change;
    }
    function fields(v){
      if(!v)return;
      for(const [key,n] of [['title',60],['artist',36],['line',80]])if(typeof v[key]==='string'){
        const next=clean(v[key],n);
        if(next!==values[key])edited.add(key);
        values[key]=next;
      }
      if(typeof v.first==='boolean')values.first=v.first;
    }
    function snapshot(){
      const fresh=connected&&clock()-rx<15000;
      const player=fresh&&playback&&playback.at<=clock()+1500&&clock()-playback.at<15000?playback:null;
      return {...values,step,at,play,round,cardSerial,votes,mean:votes?Math.round(10*total/votes)/10:null,verdict:linkedGrade,
        fromLink:!!linkedGrade,live:fresh,linked:!!current,gifts,source,genre,playerOnly,playback:player};
    }
    function go(next){
      if(!owns(MODES,next))return false;
      if(next==='reveal'&&!(linkedGrade))return false;
      if(next==='call'&&!values.artist&&!values.title)return false;
      step=next;at=clock();frozen=screen(snapshot());
      return MODES[next];
    }
    function event(e,label){
      if(e?.type==='gift'){
        const n=count(e.count);gifts+=n;
        const k=keys(e)[0]||clean(label,24)||'viewer';
        const name=clean(label,24)||'viewer';
        const old=thanks.get(k);
        thanks.delete(k);thanks.set(k,{name,n:n+(old?.n||0)});
        if(thanks.size>60)thanks.delete(thanks.keys().next().value);
        return 'gift';
      }
      if(step!=='grade'||e?.type!=='comment')return '';
      const v=typeof e.text==='string'?e.text.trim():'';
      if(!/^(10|[1-9])$/.test(v))return '';
      const ids=keys(e);
      if(!ids.length)return 'unknown';
      if(ids.some(id=>seen.has(id)))return 'repeat';
      ids.forEach(id=>seen.add(id));total+=Number(v);votes++;
      return 'vote';
    }
    return {go,fields,show,event,snapshot,expire,
      next(){reset();connected=false;},
      clear(){step='';at=0;frozen=null;},
      clearThanks(){thanks.clear();},
      thanks:()=>Array.from(thanks.values(),x=>({...x})).reverse(),
      screen:()=>step==='grade'?screen(snapshot()):screen(frozen),
      // The public projection contains only a linked vote aggregate. Keep
      // IDs scoped to the current play and omit all individual ballots.
      rating:()=>current&&!playerOnly&&Number.isSafeInteger(serial)&&clock()-rx<15000&&votes>0?
        {id:current,serial,cardSerial,mean:Math.round(total*10/votes)/10,votes}:null,
      verdict:()=>step==='reveal'?{play,...screen(frozen)}:null};
  }
  // A stable key is the hand-off to the future crowd actor. No spend thresholds or dice rolls.
  const CUES=Object.freeze({
    rose:{name:'Rose',action:'Missile',sprite:0},
    heart:{name:'Finger Heart',action:'Shower',sprite:1},
    galaxy:{name:'Galaxy',action:'Comet',sprite:2},
    missile:{name:'Other gifts',action:'Missile',sprite:-1}
  });
  function cue(gift){
    const name=clean(gift,40).toLowerCase().replace(/[\s_-]+/g,'');
    if(name==='rose')return 'rose';
    if(name==='fingerheart')return 'heart';
    if(name==='galaxy')return 'galaxy';
    return 'missile';
  }
  // quiet controls ambient accents only. The original cannon always plays.
  function policy(step,fighting){
    // Keep the artist's spoken breakdown as clean as the introduction
    // and verdict. The private thanks list and the full gift action stay.
    const cleanCard=step==='call'||step==='review'||step==='reveal';
    return {quiet:!fighting && (cleanCard||step==='listen'||step==='grade'),
      named:!cleanCard, full:true};
  }
  // A streak is one gift event with a count. Distinct sends never evict one another.
  // Pause the presentation clock while the opening owns the screen.
  function arrivals(){
    const line=[];
    let playing=null,paused=null,start=0;
    function add(o){line.push(o);}
    function pause(t){if(paused===null)paused=t;}
    function resume(t){if(paused!==null){if(playing)start+=Math.max(0,t-paused);paused=null;}}
    function take(t){
      if(paused!==null)return null;
      if(playing&&t-start>=8200)playing=null;
      if(!playing&&line.length){playing=line.shift();start=t;}
      if(!playing)return null;
      const ms=Math.max(0,t-start);
      return {item:playing,waiting:line.length,age:ms/1000,impact:ms>=5000};
    }
    function clear(){playing=null;line.length=0;start=0;paused=null;}
    return {add,take,pause,resume,clear,length:()=>line.length+(playing?1:0)};
  }
  // Sign coordinates are 1080 x 1920. The reaction canvas is 720 x 1280.
  // Pick the first clear row. The guide can rest if there is no room.
  function guideRow(sign,overlay,head,start=LIVE.top){
    let y=start;
    const bottom=head?Math.min(LIVE.bottom,head.eye-.78*head.faceH):LIVE.bottom;
    const bars=[sign,overlay].filter(r=>r&&r.x<936&&r.x+r.w>54).sort((a,b)=>a.y-b.y);
    for(const r of bars){
      if(y+48+8<=r.y/1.5)break;
      if((r.y+r.h)/1.5+8>y)y=Math.ceil((r.y+r.h)/1.5+8);
    }
    return y+48<=bottom?y:null;
  }
  // A gift combo is one card for as long as it runs: found again by its number, its count only ever grows, one finish.
  function grow(list,item,c,now,max){
    const old=list.find(x=>x.combo===c.id);
    if(old){
      if(c.total>old.count){old.count=c.total;old.grew=now;if(!c.end)old.done=0;}
      if(c.end&&!old.done)old.done=now;
      old.t=now-250;return old;
    }
    Object.assign(item,{combo:c.id,count:c.total,grew:now,done:c.end?now:0});
    list.push(item);if(list.length>max)list.shift();
    return item;
  }
  // Seconds on screen. A combo with more than one gift waits through a pause between taps for its finish.
  const shownFor=it=>it.key==='heart'?Math.max(3.95,it.combo&&!it.done&&it.count>1?6.3:0):it.combo&&!it.done&&it.count>1?6.3:2.8;
  const api={grow,shownFor,LIVE,guideRow,create,arrivals,screen,clean,policy,count,MODES,GRADES,cue,CUES};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RV27Review=api;
})(globalThis);
