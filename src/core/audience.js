'use strict';

// Local Visuals. Only the server's explicit "linked + visible" decision
// admits a guest. A HERE greeting is independently requested in public chat.
// Neither path touches the timer, voting, Sparks, song ordering or scores.
const { matchLinkCode } = require('./rollcall');
const { verifiedLooks, lookSummary } = require('./mochi-lookup');
const plain=(v,n=40)=>typeof v!=='string'?'':Array.from(v.normalize('NFKC')
  .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g,'').trim()).slice(0,n).join('');
// HERE the way people type it: hereeee, "here", H E R E, im here, hey yall I am here, @host here. A word before it that
// turns the meaning (nobody here, who is here?) is not a hello.
const HERE=/^h+e+r+e+$/, NOT_ME=/^(?:no|not|nobody|none|never|who|whos|where|wheres|when|what|why|wish|was|were|he|she|they|isnt|aint|wasnt|arent|dont|cant|anyone|anybody|someone|somebody)$/;
const greet=s=>{
  const t=plain(s,150).toLowerCase();
  if(/^(?:i['’]?m\s+)?here\b/.test(t)||/^[^\p{L}\p{N}]*h[\s._-]+e[\s._-]+r[\s._-]+e(?![\p{L}\p{N}])/u.test(t))return true;
  const words=t.replace(/@[\w.]+/g,' ').replace(/['’]/g,'').match(/[\p{L}\p{N}]+/gu)||[],at=words.findIndex(w=>HERE.test(w));
  return at===0||at>0&&at<=5&&!t.includes('?')&&!words.slice(0,at).some(w=>NOT_ME.test(w));
};
// WALK-IN (Dec 25 rule, Ryan): a linked viewer's own Mochi comes when they JOIN; anybody else's comes with the first thing
// they do: any words, emoji, sticker, like, follow, share or gift. greet/wave below only serve the HERE card and roll call.
// TikTok writes its own emojis as a word in brackets, like [laughcry].
const wave=s=>typeof s==='string'&&/\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\[(?=[^\]]*\p{L})[\p{L}\p{M}\p{N}_ -]{1,24}\]/iu.test(s.slice(0,500));
const leaving=s=>/^bye\b/i.test(plain(s,150));
const WALK_IDLE_MS=60000;
// A full stage: gifters first, then people doing something, then silent joiners. Everybody else waits in line and never
// has to ask twice. Only while someone waits, a seat is given up by: a silent joiner (at once to someone who talks, after
// a minute to another silent one), a walk-in quiet for a minute, a linked viewer quiet for five, or whoever has been up
// for five minutes. Never by a gifter. No sign of a viewer for LINE_MS: they are taken out of the line.
const LINE_MAX=600, LINE_MS=1200000, LINKED_IDLE_MS=300000, SILENT_TURN_MS=60000, TURN_MS=300000, ROTATE_MS=4000;
const EARLY_MS=120000, EARLY_MAX=300;
// Free pieces only, so nobody appears to own what they have not earned. One viewer always gets the same one.
const STARTER={coat:['moon','rose','frost'],eyes:['cocoa','ocean','grape'],mark:['none','star','heart','crescent'],
  head:['none','cyber','orchid','solar'],neck:['none','studs','berry','sky'],wrists:['none','kandi','lagoon','sherbet']};
function starter(uid){
  let h=2166136261;const next=()=>{h=Math.imul(h^(h>>>15),2246822519)>>>0;return (h^(h>>>13))>>>0;};
  for(const ch of uid)h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;
  const look={species:'rabbit'};for(const key of Object.keys(STARTER))look[key]=STARTER[key][next()%STARTER[key].length];
  return {...look,prop:'none',mask:'none'};
}
const idOf=v=>typeof v==='string'&&/^[1-9]\d{0,31}$/.test(v)?v:null;
const cap=(m,n)=>{while(m.size>n)m.delete(m.keys().next().value);};
const MAX_SEATS=30, BACKLOG=4096, WELCOME_LIMIT=256, WELCOME_AGE=60000;
const CHEER_MS=5000, RETRY_MS=1350, MAX_RETRY_MS=5400;
const REFRESH_MS=45000, CONSENT_MS=90000, HOLD_MS=20000;
const NEGATIVE_MS=15000, RECHECK_AGE_MS=30000, MAX_RECHECKS=300;
const publicHandle=value=>typeof value==='string'&&/^@?[A-Za-z0-9._]{1,40}$/.test(value)?value.replace(/^@/,''):'';
function label(row){
  const handle=plain(row?.handle).replace(/^@+/,'').trim();
  const nick=plain(row?.name).replace(/^@+/,'').trim();
  return {handle,name:nick&&nick!=='Someone'?nick:handle};
}
class Audience {
  constructor({now,later,cancel,post,lookup,appearance,permitted,log,walkIn}){
    this.now=now;this.later=later;this.cancel=cancel;this.post=post;
    this.lookup=typeof lookup==='function'?lookup:null;
    this.walkIn=walkIn===true;
    this.permitted=permitted||(()=>true);
    this.appearance=appearance||(()=>{});
    this.log=log||(()=>{});
    this.gone=new Set();this.hidden=new Set();this.goneRoom=null;   // BYE holds for the whole LIVE, also through a long drop
    this.epoch=0;this.throttle=0;this.clear(false);
  }
  // Internal host diagnostics only. A seat is not an acknowledgment of paint.
  snapshot(){
    let refreshing=0;
    for(const id of this.visitors.keys())if(this.check.has(id))refreshing++;
    return {enabled:!!this.lookup,paused:this.paused,seated:this.visitors.size,...(this.walkIn?{walkIns:this.walkers.size,line:this.line.size}:{}),
      waiting:this.check.size-refreshing+this.rechecks.size,refreshing,capacity:MAX_SEATS,
      issue:this.failure,retryInMs:Math.max(0,Math.ceil(this.retryAt-this.now())),
      lastBatch:this.lastBatch&&{...this.lastBatch}};
  }
  stopTimers(){
    for(const name of ['timer','poll','refresh','soon']){
      if(this[name]!=null)this.cancel(this[name]);
      this[name]=null;
    }
  }
  clear(tell=true){
    this.epoch++;this.stopTimers();
    this.paused=false;this.full=false;this.failedAt=null;this.nextRefresh=0;this.postDelay=0;this.postAfter=0;
    this.overflowUnits=0;this.overflowUntil=0;
    this.walkers=new Map();this.line=new Map();this.active=new Map();this.givers=new Set();
    this.since=new Map();this.life=new Map();this.handles=new Map();this.early=new Map();this.lastTurn=-Infinity;
    this.arrivals=new Map();this.records=new Map();this.visitors=new Map();this.consent=new Map();
    this.pending=new Map();this.welcomes=new Map();this.taps=new Map();this.check=new Map();
    this.rechecks=new Map();this.pollAt=0;
    this.busy=false;this.retryAt=0;this.comments=0;this.seen=0;this.beyond=0;
    this.lastLog=null;this.lastBatch=null;this.lateBeats=0;this.failure='';this.tries=0;this.fullWarned=false;this.held=new Set();this.heldUntil=0;
    this.resetOwed=!!tell;
    if(tell)this.flushReset();
  }
  // No previous-room seat may coexist with a new-room delta. Use the
  // existing pulse/retry schedule, never a second polling loop.
  flushReset(){
    if(!this.resetOwed)return true;
    try{if(this.post({v:2,type:'audience',reset:true})!==false)this.resetOwed=false;}catch{}
    return !this.resetOwed;
  }
  suspend(){
    if(this.paused)return;
    this.arrivals.clear();this.paused=true;this.epoch++;this.busy=false;
    this.stopTimers();
    // Outstanding lookups remain queued. Recheck consent before showing
    // even a previously admitted viewer in the same room after reconnect.
    const backlog=new Map(),seated=new Set(this.visitors.keys());
    for(const [id,row] of this.visitors)backlog.set(id,{name:row.name});
    for(const [id,row] of this.check)if(!backlog.has(id))backlog.set(id,{name:row.name});
    // Retain the earlier sighting for a late confirmed link in this same
    // room, but do not use a cached negative to refuse a new event.
    for(const row of this.records.values())row.until=0;
    for(const row of this.rechecks.values()){row.after=0;delete row.cheer;delete row.sending;delete row.again;}
    this.check=backlog;this.visitors.clear();this.consent.clear();
    this.pending.clear();this.taps.clear();this.overflowUnits=0;
    this.full=true;this.nextRefresh=0;this.postDelay=0;this.postAfter=0;
    // ROLLCALL-MOCHI 12-18 (owner: "reconnect must not re-spawn everyone"): a blip in the SAME room no longer wipes the
    // stage. The renderer is told to hold the seated crowd frozen (stale: no new guest, no hand cue, its own 28 s roster
    // grace still ends it) and the first full roster after the reconnect waits until those guests' consent is re-checked
    // (one batched lookup) or HOLD_MS passes. A re-confirmed guest keeps their seat with no second entrance; anyone the
    // site no longer confirms is removed by that full roster. A room change, Test mode or the LIVE ending still resets.
    this.held=seated;this.heldUntil=this.now()+HOLD_MS;
    let held=false;
    try{held=(this.held.size>0||this.walkers.size>0)&&this.post({v:2,type:'audience',hold:true,lookup:!!this.lookup||this.walkIn,stale:true,roster:false,viewers:[],taps:[],welcomes:[]})!==false;}catch{}
    if(!held){this.held.clear();this.resetOwed=true;this.flushReset();}
  }
  /** the first full roster after a reconnect waits for the held crowd's re-check (ROLLCALL-MOCHI 12-18) */
  holding(now){
    if(!this.held?.size)return false;
    if(now>=this.heldUntil){
      const late=[...this.held];this.held.clear();
      for(const uid of late)if(!this.visitors.has(uid))this.demote(uid,this.check.get(uid)?.name,true);
      return false;
    }
    return true;
  }
  resume(){
    if(!this.paused)return;
    this.paused=false;this.replayEarly();this.planLookup();this.planRoster();this.schedule();
  }
  verify(uid){
    const id=idOf(uid);
    if(!id||!this.lookup||(!this.paused&&!this.permitted()))return;
    // A successful RV code can overtake a pending negative lookup. Change
    // the ticket in place. The code itself never creates a public entrance.
    const previous=this.check.get(id)||this.rechecks.get(id)||this.records.get(id)||this.visitors.get(id);
    this.records.delete(id);this.rechecks.delete(id);
    if(previous){
      // A previous account's opt-in or cheer cannot cross a relink.
      // A held roster is already outside visitors. Never send private IDs
      // for withdrawal. Remove that hold until a fresh full check succeeds.
      if(this.held.has(id)){
        this.held.clear();this.full=true;this.resetOwed=true;this.flushReset();
      }
      if(this.removeVisitor(id))this.schedule(0);
      this.check.set(id,{name:previous.name});
      this.planLookup();
    }
  }
  comment(c,sent){
    if(!c?.text||matchLinkCode(c.text))return;
    const uid=idOf(c.userId),{name}=label(c),handle=publicHandle(c.handle);
    this.comments++;
    if(greet(c.text)){
      this.seen++;
      if(!sent&&name){
        const key=uid||(handle?'h:'+handle.toLowerCase():'n:'+name.toLowerCase());
        if(this.welcomes.size<WELCOME_LIMIT||this.welcomes.has(key)){
          this.welcomes.set(key,{uid,name:handle&&handle===name?'@'+handle:name,
            ...(!uid&&handle?{handle}:{}),at:this.now()});
        }else this.beyond++;
      }else if(!name)this.beyond++;
    }
    this.schedule();
    this.sight(c,'comment');
  }
  // Every sign of a viewer comes through here. false = nothing more to do with it (gone, or the room is not open yet).
  come(c,kind){
    const uid=idOf(c?.userId);
    if(!uid)return true;
    const room=this.permitted();
    if(this.paused||!room){this.remember(uid,c,kind);return false;}
    if(room!==this.goneRoom){this.gone.clear();this.hidden.clear();this.goneRoom=room;}
    if(kind==='comment'){
      if(leaving(c.text)){this.bye(uid);return false;}
      if(greet(c.text)&&!this.hidden.has(uid))this.gone.delete(uid);
    }
    if(this.gone.has(uid))return false;
    const now=this.now(),handle=publicHandle(c.handle);
    this.life.set(uid,now);cap(this.life,5000);
    if(handle){this.handles.set(uid,handle);cap(this.handles,5000);}
    if(kind&&kind!=='join')this.enter(uid,label(c).name,now);
    return true;
  }
  // Somebody seen in the first moments, before this LIVE is confirmed: kept two minutes, then handled as if just seen.
  remember(uid,c,kind){
    const old=this.early.get(uid),strong=kind&&kind!=='join';
    if(!old&&this.early.size>=EARLY_MAX)return;
    if(!old||strong||old.kind==='join'||!old.kind)
      this.early.set(uid,{kind,at:this.now(),c:{userId:uid,name:c.name,handle:c.handle,...(kind==='comment'?{text:c.text}:{})}});
    this.waitEarly();
  }
  waitEarly(){
    if(this.paused||this.soon!=null||!this.early.size)return;
    this.soon=this.later(()=>{this.soon=null;this.replayEarly();},1000);
  }
  replayEarly(){
    const now=this.now();
    for(const [uid,e] of this.early)if(now-e.at>EARLY_MS)this.early.delete(uid);
    if(!this.early.size||this.paused)return;
    if(!this.permitted()){this.waitEarly();return;}
    const rows=[...this.early.values()];this.early.clear();
    for(const e of rows)this.sight(e.c,e.kind);
  }
  bye(uid){
    this.gone.add(uid);cap(this.gone,5000);
    for(const m of [this.walkers,this.line,this.pending,this.taps,this.check,this.rechecks,this.records,this.active,this.since,this.held])m.delete(uid);
    this.removeVisitor(uid);this.full=true;this.schedule(0);
  }
  // The host's own key: this viewer's Mochi is off for the rest of the LIVE, whatever they type, until the host undoes it.
  hide(uid){
    const id=idOf(uid),room=this.permitted();
    if(!id||!this.walkIn||!room)return false;
    if(room!==this.goneRoom){this.gone.clear();this.hidden.clear();this.goneRoom=room;}
    this.hidden.add(id);this.bye(id);return true;
  }
  unhide(uid){const id=idOf(uid);if(!id||!this.hidden.delete(id))return false;this.gone.delete(id);return true;}
  // Something a viewer did (never a mere join). The seat asks the website nothing. The same viewer is also looked up, and
  // a linked viewer's own look takes this seat over. No XP, no check-in and no vote comes from it.
  enter(uid,name,now){
    this.active.set(uid,now);cap(this.active,5000);
    if(this.visitors.has(uid)||this.held.has(uid))return;
    const row=this.walkers.get(uid);
    if(row){
      this.walkers.delete(uid);row.at=now;this.walkers.set(uid,row);
      if(name&&row.name==='Guest'){row.name=name;this.pending.set(uid,this.walkRow(uid));this.schedule();}
      return;
    }
    this.queue(uid,name,now,this.givers.has(uid)?2:1);this.seatLine(now);
    if(this.line.has(uid))this.schedule();
  }
  seat(uid,name,now){
    this.walkers.set(uid,{at:this.active.get(uid)??now,name:name||'Guest',look:starter(uid)});this.since.set(uid,now);
    this.pending.set(uid,this.walkRow(uid));this.planRoster();this.schedule();
  }
  queue(uid,name,at,r,look,until){
    const row=this.line.get(uid);
    if(row){row.at=at;row.r=Math.max(row.r,r);if(name&&name!=='Guest')row.name=name;if(look){row.look=look;row.until=until;}return;}
    if(this.line.size>=LINE_MAX){
      const spare=r>0&&[...this.line].find(([,x])=>x.r===0);
      if(!spare)return;
      this.line.delete(spare[0]);
    }
    this.line.set(uid,{name,at,r,look,until});
  }
  seatLine(now){
    if(!this.walkIn||this.paused||!this.line.size||!this.permitted())return;
    let asked=0;
    for(const [uid,row] of this.line)if(this.visitors.has(uid)||this.walkers.has(uid)||now-(this.life.get(uid)??row.at)>LINE_MS)this.line.delete(uid);
    for(const r of [2,1,0])for(const [uid,row] of [...this.line]){
      if(row.r!==r||row.after>now)continue;
      const place=this.place(r,now);
      if(!place)break;
      const own=row.look&&row.until>now;
      if(!own&&!this.active.has(uid)){      // a silent one: their own look is confirmed again before they are shown
        if(this.lookup&&!this.check.has(uid)&&!this.rechecks.has(uid)&&asked++<30)this.check.set(uid,{name:row.name});
        continue;
      }
      if(place.uid)this.giveUp(place,now);
      this.line.delete(uid);
      if(own)this.include(uid,row.name||'Guest',row.look,row.until,true);
      else{this.seat(uid,row.name,now);if(this.lookup&&row.look&&!this.check.has(uid))this.check.set(uid,{name:row.name});}
    }
    if(asked)this.planLookup();
  }
  // Who is up, for the roll call board.
  who(){
    return [...this.visitors,...this.walkers].filter(([,r])=>r.name&&r.name!=='Guest').map(([uid,r])=>({uid,name:r.name,handle:this.handles.get(uid)||''}));
  }
  // A viewer who sent a gift keeps their seat until this LIVE ends, however quiet they are.
  gifted(uid){
    const id=idOf(uid);
    if(!id)return;
    this.givers.add(id);if(this.givers.size>5000)this.givers.delete(this.givers.values().next().value);
    const row=this.line.get(id);if(row){row.r=2;this.schedule(0);}
  }
  walkRow(uid){const w=this.walkers.get(uid);return {uid,name:w.name,look:w.look,visible:true,linked:false,guest:true};}
  // Seats a reconnect is keeping for the held crowd count as taken.
  taken(){let n=this.visitors.size+this.walkers.size;for(const id of this.held)if(!this.visitors.has(id)&&!this.walkers.has(id))n++;return n;}
  // A place for somebody of rank r (2 gifter, 1 did something, 0 silent): {} is a free seat, {uid} the one who gives way.
  place(r,now){
    if(this.taken()<MAX_SEATS)return {};
    if(!r&&now-this.lastTurn<ROTATE_MS)return null;
    const old=uid=>now-(this.since.get(uid)??0),pick=(rows,ok,at)=>{
      let uid=null,low=Infinity;
      for(const id of rows.keys())if(!this.givers.has(id)&&ok(id)){const t=at(id);if(t<low){low=t;uid=id;}}
      return uid;
    };
    const since=id=>this.since.get(id)??0,spoke=id=>this.active.get(id)??0;
    let uid=pick(this.visitors,id=>!this.active.has(id)&&(r>0||old(id)>=SILENT_TURN_MS),since);
    if(!uid)uid=pick(this.walkers,id=>r===2||now-this.walkers.get(id).at>=WALK_IDLE_MS&&(r>0||old(id)>=SILENT_TURN_MS),id=>this.walkers.get(id).at);
    if(!uid)uid=pick(this.visitors,id=>r===2||now-spoke(id)>=LINKED_IDLE_MS&&(r>0||old(id)>=SILENT_TURN_MS),spoke);
    if(uid)return {uid,slow:r===0};
    if(r===1&&now-this.lastTurn>=ROTATE_MS)uid=pick(new Map([...this.visitors,...this.walkers]),id=>old(id)>=TURN_MS,since);
    return uid?{uid,slow:true}:null;
  }
  giveUp({uid,slow},now){
    const v=this.visitors.get(uid),w=this.walkers.get(uid),until=this.consent.get(uid),acted=this.active.get(uid)??-Infinity;
    if(slow)this.lastTurn=now;
    this.walkers.delete(uid);this.pending.delete(uid);this.taps.delete(uid);this.since.delete(uid);this.removeVisitor(uid);
    this.check.delete(uid);this.rechecks.delete(uid);this.full=true;
    this.queue(uid,(v||w).name,now,now-acted<WALK_IDLE_MS?1:0,v?.look,until);
    const row=this.line.get(uid);if(row&&!row.r)row.after=now+SILENT_TURN_MS;     // no swapping back and forth
  }
  // The website can no longer confirm a look. Somebody who has done something here stays, in a starter look.
  // `anyway`: the website is in trouble, nobody said no. Then a silent linked viewer keeps a Mochi too, in a starter look.
  demote(uid,name,anyway=false){
    if(!this.walkIn||this.gone.has(uid)||!anyway&&!this.active.has(uid)||this.walkers.has(uid)||this.visitors.has(uid))return;
    const since=this.since.get(uid);
    this.walkers.set(uid,{at:this.active.get(uid)??since??this.now(),name:name||'Guest',look:starter(uid)});
    if(since==null)this.since.set(uid,this.now());
    this.pending.set(uid,this.walkRow(uid));this.planRoster();
  }
  sight(c,kind){
    if(this.walkIn&&!this.come(c,kind))return;
    if(!this.lookup||this.paused||!this.permitted())return;
    const id=idOf(c?.userId);
    if(!id)return;
    if(!this.walkIn&&this.visitors.has(id))this.active.set(id,this.now());
    const prior=this.check.get(id)||this.rechecks.get(id)||this.visitors.get(id)||this.records.get(id);
    const name=label(c).name||prior?.name||'Guest';
    const now=this.now(),queued=this.check.get(id)||this.rechecks.get(id);
    // A consent refresh can still be in flight for a currently seated guest.
    // Only a negative reply will use this later action for a new check.
    if(queued?.sending===this.epoch)queued.again=now;
    if(this.visitors.has(id)){
      const row=this.visitors.get(id);
      if(row.name!==name&&row.name==='Guest'){
        if(queued)queued.name=name;
        this.include(id,name,row.look);
      }
      return;
    }
    if(queued){
      if(name!=='Guest')queued.name=name;
      if(queued.until!=null)queued.until=Math.max(queued.until,this.retryAt+RECHECK_AGE_MS,now+RECHECK_AGE_MS);
      if(this.poll==null&&!this.busy)this.planLookup();
      return;
    }
    // A real action during a negative cache interval can be the only
    // signal after linking on the website. Retry once when the cache cools.
    const stored=this.records.get(id);
    if(stored&&stored.until>now){
      stored.name=name;this.recheck(id,name,now,stored.until);this.planLookup();return;
    }
    if(this.check.size>=BACKLOG){
      if(!this.fullWarned){this.fullWarned=true;this.log('warn','Guest appearance wait list full. Private check-in continues.');}
      return;
    }
    this.check.set(id,{name});this.planLookup();
  }
  recheck(id,name,at,after){
    const now=this.now();
    if(at==null||at+RECHECK_AGE_MS<=Math.max(now,after))return;
    if(this.rechecks.size>=MAX_RECHECKS)this.pruneRechecks(now);
    if(this.rechecks.size<MAX_RECHECKS)this.rechecks.set(id,{name,after,until:Math.max(at,this.retryAt)+RECHECK_AGE_MS});
  }
  pruneRechecks(now){
    for(const [id,row] of this.rechecks)if(row.until<=now)this.rechecks.delete(id);
  }
  wardrobeReady(room,uid){
    if(!this.lookup||this.paused||!idOf(room)||this.permitted()!==room||!idOf(uid)||this.visitors.has(uid)||this.gone.has(uid))return false;
    const previous=this.check.get(uid)||this.rechecks.get(uid)||this.records.get(uid);
    if(!previous||(!this.check.has(uid)&&this.check.size>=BACKLOG))return false;
    this.rechecks.delete(uid);this.records.delete(uid);
    // Replace the ticket so a late negative from before the insert cannot
    // override the new result. Keep a pending tap, never manufacture one.
    this.check.set(uid,{name:previous.name,...(previous.cheer?{cheer:previous.cheer}:{})});
    this.planLookup();return true;
  }
  queueArrival(room,uid,songs){
    if(!this.lookup||this.paused||!idOf(room)||this.permitted()!==room||!idOf(uid)||
       !Array.isArray(songs)||!songs.length||songs.length>30||this.arrivals.has(uid))return false;
    const before=new Set(),after=new Set(),publicSongs=[];
    for(const s of songs){
      const title=plain(s?.title,100);
      if(!title||![s.from,s.to].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1000000)||
         before.has(s.from)||after.has(s.to)||s.to>s.from)return false;
      before.add(s.from);after.add(s.to);publicSongs.push({title,from:s.from,to:s.to});
    }
    const now=this.now();
    for(const [key,a] of this.arrivals)if(a.until<=now)this.arrivals.delete(key);
    const seated=this.visitors.get(uid);
    if(!(seated||this.check.has(uid)||this.rechecks.has(uid)))return false;
    this.arrivals.set(uid,{room,until:now+12000,songs:publicSongs.sort((a,b)=>a.to-b.to)});
    cap(this.arrivals,60);
    if(seated&&this.consent.get(uid)>now){this.pending.set(uid,seated);this.schedule(0);}
    return true;
  }
  include(uid,name,look,until,keep){
    if(!this.visitors.has(uid)&&!this.walkers.has(uid)){
      if(!this.walkIn){if(this.visitors.size>=MAX_SEATS)return;}
      else if(this.gone.has(uid))return;
      else if(!keep){
        // By the line, so that nobody who waits already is passed over. A free seat is taken in this same moment.
        const now=this.now();
        this.queue(uid,name,now,this.givers.has(uid)?2:this.active.has(uid)&&now-this.active.get(uid)<WALK_IDLE_MS?1:0,look,until);
        this.seatLine(now);this.schedule();return;
      }
      this.since.set(uid,this.now());
    }
    this.walkers.delete(uid);this.line.delete(uid);
    if(until!=null)this.consent.set(uid,until);
    if(!this.walkIn&&!this.visitors.has(uid)&&!this.active.has(uid))this.active.set(uid,this.now());
    const row={uid,name,look,visible:true,linked:true};
    this.visitors.set(uid,row);this.pending.set(uid,row);
    this.planRoster();this.schedule();
  }
  removeVisitor(uid){
    this.arrivals.delete(uid);
    if(!this.visitors.delete(uid))return false;
    this.consent.delete(uid);this.pending.delete(uid);this.taps.delete(uid);this.full=true;
    return true;
  }
  expireConsent(now){
    // A chat, a tap or a successful check for somebody else cannot renew
    // a guest. Only that guest's own positive website result can do so.
    const expired=new Map();
    for(const [uid,row] of this.visitors){
      if(this.consent.get(uid)>now)continue;
      expired.set(uid,this.check.get(uid)||{name:row.name});
      this.removeVisitor(uid);this.demote(uid,row.name,true);
    }
    if(expired.size)this.check=new Map([...expired,...this.check]);
  }
  overflow(count){
    if(!Number.isSafeInteger(count)||count<1)return;
    this.overflowUnits=Math.min(10000000,this.overflowUnits+count);
    this.overflowUntil=this.now()+3500;this.schedule();
  }
  like(l,count){
    const id=idOf(l?.userId);
    if(!id||this.paused||!this.permitted()||!Number.isSafeInteger(count)||count<1||this.gone.has(id)||this.self?.(l))return;
    if(this.walkIn)this.enter(id,label(l).name,this.now());
    const visible=this.visitors.has(id)||this.walkers.has(id),ticket=this.check.get(id)||this.rechecks.get(id);
    if(!visible&&!ticket)return;
    const now=this.now(),prior=visible?this.taps.get(id):ticket.cheer;
    const cheer={count:Math.min(99,(prior?.until>now?prior.count:0)+count),until:now+CHEER_MS};
    // sight() already queued this exact ID. Keep just one bounded counter on
    // its existing ticket. No unverified tap gets a place in an outgoing list.
    if(!visible){ticket.cheer=cheer;return;}
    // Tapping hearts is being here: it keeps a seat as a comment does.
    const walker=this.walkers.get(id);
    if(walker){walker.at=now;this.walkers.delete(id);this.walkers.set(id,walker);}else this.active.set(id,now);
    this.taps.set(id,cheer);this.schedule();
  }
  planRoster(){
    if(this.paused||this.refresh!=null||!this.visitors.size&&!this.walkers.size)return;
    const now=this.now();
    if(!this.nextRefresh)this.nextRefresh=now+REFRESH_MS;
    const due=Math.min(now+8000,this.lookup?this.nextRefresh:Infinity,...this.consent.values());
    this.refresh=this.later(()=>{
      this.refresh=null;
      if(!this.visitors.size&&!this.walkers.size)return;
      this.full=true;
      this.expireConsent(this.now());
      if(this.lookup&&this.now()>=this.nextRefresh){
        this.nextRefresh=this.now()+REFRESH_MS;
        for(const [uid,row] of this.visitors)if(!this.check.has(uid))this.check.set(uid,{name:row.name});
      }
      this.planLookup();this.schedule();this.planRoster();
    },Math.max(1,Math.ceil(due-now)));
  }
  withdraw(stay=true){
    // Preserve the original crowd's order while hiding it. A retry still
    // needs a new positive result before anyone can return to the screen.
    const returning=new Map(),held=new Map(Array.from(this.held,uid=>[uid,this.check.get(uid)]));
    for(const [uid,row] of this.visitors)returning.set(uid,{name:row.name});
    for(const row of this.line.values())row.look=null;
    if(returning.size)this.check=new Map([...returning,...this.check]);
    for(const row of this.check.values())delete row.cheer;
    for(const row of this.rechecks.values())delete row.cheer;
    this.visitors.clear();this.consent.clear();this.pending.clear();this.records.clear();this.taps.clear();this.full=true;
    this.held?.clear();
    if(stay)for(const [uid,row] of [...returning,...held])this.demote(uid,row?.name,true);
  }
  schedule(delay=255){
    if(this.paused)return;
    // A reconnect schedules an expiry for the held roster. The real lookup
    // can finish seconds before that timer. Never block a fresh admission,
    // withdrawal, welcome or cheer on the later hold expiry.
    const now=this.now(),due=Math.max(now+delay,this.postAfter);
    if(this.timer!=null){
      if(this.timerAt<=due)return;
      this.cancel(this.timer);
    }
    this.timerAt=due;
    this.timer=this.later(()=>{
      this.timer=null;
      const now=this.now();
      if((this.walkers.size||this.line.size)&&!this.permitted()){this.walkers.clear();this.line.clear();this.withdraw(false);}
      if(this.visitors.size&&!this.permitted())this.withdraw(false);
      this.expireConsent(now);
      this.seatLine(now);
      this.planLookup();
      for(const [key,row] of this.welcomes)if(now-row.at>WELCOME_AGE){this.welcomes.delete(key);this.beyond++;}
      const welcomes=Array.from(this.welcomes.entries()).slice(0,30);
      for(const [id,tap] of this.taps)if(tap.until<=now||!this.visitors.has(id)&&!this.walkers.has(id))this.taps.delete(id);
      if(now>this.overflowUntil)this.overflowUnits=0;
      // (ROLLCALL-MOCHI 12-18) while a reconnect's held crowd is being re-checked, only deltas go: no full roster yet
      const hold=this.holding(now),roster=this.full&&!hold;
      const msg={v:2,type:'audience',overGift:this.overflowUnits,comments:this.comments,seen:this.seen,beyond:this.beyond,
        welcomes:welcomes.map(([,row])=>({uid:row.uid,name:row.name,...(row.handle?{handle:row.handle}:{})})),roster,
        // The website not answering is no reason to take the crowd out of the host's hands: who is seated stays pickable.
        // Each guest's own consent still runs out by itself (expireConsent).
        stale:this.walkIn?hold&&this.failedAt==null:hold||this.failedAt!=null,
        viewers:roster?[...this.visitors.values(),...Array.from(this.walkers.keys(),uid=>this.walkRow(uid))]:[...this.pending.values()],
        taps:Array.from(this.taps,([uid,tap])=>({uid,count:tap.count})),...(this.walkIn?{line:this.line.size}:{}),lookup:!!this.lookup||this.walkIn,...(this.walkIn&&!this.lookup?{looks:false}:{})};
      // One delivery only, including if the attendance reply beat the look.
      // Never cache song details on the standing roster.
      const delivered=[];
      for(const [uid,a] of this.arrivals)if(a.until<=now||this.permitted()!==a.room)this.arrivals.delete(uid);
      if(!msg.stale&&!hold&&this.failedAt==null&&this.arrivals.size)msg.viewers=msg.viewers.map(row=>{
        const a=this.arrivals.get(row.uid);
        if(!a||!(this.consent.get(row.uid)>now)||!row.visible||!row.linked)return row;
        delivered.push(row.uid);return {...row,songs:a.songs};
      });
      // A closed/loading overlay does not consume a welcome, roster or
      // pending appearance. Avoid replaying old cheers or expired gifts.
      let sent=false;
      try{sent=this.flushReset()&&this.post(msg)!==false;}catch{/* the socket closed during handoff */}
      if(sent){
        for(const uid of delivered)this.arrivals.delete(uid);
        for(const [key] of welcomes)this.welcomes.delete(key);
        this.taps.clear();this.pending.clear();if(!hold)this.full=false;this.overflowUnits=0;this.postDelay=0;this.postAfter=0;
      }else{
        this.postDelay=Math.min(MAX_RETRY_MS,this.postDelay*2||RETRY_MS);
        this.postAfter=now+this.postDelay;
      }
      // An empty full roster removes the last public guest. There will be
      // no later roster refresh to repair a missed withdrawal.
      if(this.welcomes.size||this.overflowUnits||this.pending.size||this.taps.size||this.full&&!hold)
        this.schedule();
      else if(this.full&&hold)this.schedule(Math.max(255,this.heldUntil-now));
      if(this.line.size)this.schedule(ROTATE_MS);     // somebody waits: look again for a seat
    },Math.ceil(due-now));
  }
  planLookup(){
    if(!this.lookup||this.paused||this.busy||(!this.check.size&&!this.rechecks.size)||!this.permitted())return;
    // Overflow names wait for a seat. Visibility checks for the current
    // crowd always take precedence, so opt-outs cannot wait behind them.
    if(!this.walkIn&&this.visitors.size===MAX_SEATS&&![...this.visitors.keys()].some(id=>this.check.has(id)))return;
    const now=this.now();
    let due=Math.max(now+325,this.retryAt,this.throttle);
    if(!this.check.size){
      this.pruneRechecks(now);
      if(!this.rechecks.size)return;
      let first=Infinity;
      for(const row of this.rechecks.values())first=Math.min(first,row.after);
      due=Math.max(due,first);
    }
    // A deferred recheck must never postpone a new viewer or consent check.
    if(this.poll!=null){
      if(this.pollAt<=due)return;
      this.cancel(this.poll);
    }
    this.pollAt=due;
    this.poll=this.later(()=>{this.poll=null;void this.resolve();},Math.min(2147483000,Math.ceil(due-now)));
  }
  async resolve(){
    if(this.paused||!this.permitted()||this.busy)return;
    if(this.now()<Math.max(this.retryAt,this.throttle)){this.planLookup();return;}
    const epoch=this.epoch,batch=new Map();
    for(const id of this.visitors.keys())if(this.check.has(id))batch.set(id,this.check.get(id));
    // Even with one seat free, read a whole batch rather than making one
    // request per private account. Leave additional opt-ins in arrival order.
    // Whoever did something comes before those who only joined.
    if(this.walkIn)for(const [id,row] of this.check){
      if(batch.size>=30)break;
      if(!batch.has(id)&&(this.held.has(id)||this.active.has(id)))batch.set(id,row);
    }
    if(this.walkIn||this.visitors.size<MAX_SEATS)for(const [id,row] of this.check){
      if(batch.size>=30)break;
      if(!batch.has(id))batch.set(id,row);
    }
    const requestedAt=this.now();
    this.pruneRechecks(requestedAt);
    if(this.walkIn||this.visitors.size<MAX_SEATS)for(const [id,row] of this.rechecks){
      if(batch.size>=30)break;
      if(row.after<=requestedAt&&!batch.has(id))batch.set(id,row);
    }
    if(!batch.size){this.planLookup();return;}
    for(const row of batch.values()){row.sending=epoch;row.again=null;}
    // Batch at most 45 lookups/minute, leaving margin for consent retries
    // and other site activity. A server retry-after still takes precedence.
    this.busy=true;this.throttle=requestedAt+1350;
    try{
      const result=await this.lookup([...batch.keys()]);
      if(epoch!==this.epoch||!this.permitted())return;
      if(!Array.isArray(result))throw new Error('No verified list');
      if(this.failedAt!=null){this.log('info','Guest lookups restored.');this.schedule();}
      this.failedAt=null;this.retryAt=0;this.failure='';this.tries=0;this.lateBeats=0;
      const summary={};
      const verified=verifiedLooks(result,batch,summary);
      this.lastBatch=lookSummary(result)||summary;
      const {requested,eligible,unavailable,invalid,ambiguous}=this.lastBatch;
      if((this.lastLog==null||this.now()-this.lastLog>=60000)&&(unavailable||invalid||ambiguous)){
        this.lastLog=this.now();
        this.log('info',`Guest looks batch: ${requested} checked, ${eligible} public, ${unavailable} unavailable, ${invalid} unsupported, ${ambiguous} ambiguous.`);
      }
      for(const [id,row] of batch){
        const queue=this.check.get(id)===row?this.check:this.rechecks;
        if(queue.get(id)!==row)continue;
        const kept=this.held?.delete(id);
        if(kept&&!this.held.size)this.schedule(0);   // (ROLLCALL-MOCHI 12-18) the held crowd is re-checked
        if(verified.has(id))this.appearance(id,this.records.has(id));
        if(!this.walkIn&&verified.has(id)&&!this.visitors.has(id)&&this.visitors.size>=MAX_SEATS)continue;
        queue.delete(id);
        if(verified.has(id)){
          this.records.delete(id);
          // The exact ticket, active room, explicit visibility and seat have
          // all been checked. The renderer admits the guest before cheering.
          if(row.cheer?.until>this.now())this.taps.set(id,row.cheer);
          this.include(id,row.name,verified.get(id),requestedAt+CONSENT_MS,kept);
        }else{
          const waits=this.line.get(id);
          if(waits){waits.look=null;if(!this.active.has(id))this.line.delete(id);}
          if(kept)this.demote(id,row.name);
          if(this.removeVisitor(id))this.schedule(0);
          const until=this.now()+NEGATIVE_MS;
          this.records.set(id,{name:row.name,until});cap(this.records,BACKLOG);
          this.recheck(id,row.name,row.again,until);
        }
      }
    }catch(err){
      if(epoch===this.epoch){
        const http=Number(err?.http)||0;
        const issue=http===429?'rate limited':http===409&&err?.code==='not_live'?'waiting for LIVE heartbeat':
          http===404||err?.code==='not_configured'?'endpoint unavailable':http===401||http===403?'account refused':
          http===200?'unexpected response':'unreachable';
        const permanent=http===401||http===403||http===404||http===400||http===200||err?.code==='not_configured';
        const fallback=http===429||permanent?60000:http===409&&err?.code==='not_live'&&this.tries?5100:[2300,5100,11000,22000,40000][this.tries]||60000;
        const waitNumber=Number(err?.retryAfterMs);
        const wait=Number.isFinite(waitNumber)&&waitNumber>0?waitNumber:fallback;
        this.tries++;
        if(this.failure!==issue)this.log('warn','Guest looks '+issue+'. Private attendance is separate. Will retry.');
        this.failure=issue;
        this.failedAt??=this.now();
        // 3.1: a single 409 (the LIVE heartbeat was a moment late) keeps the crowd. Consent still expires by
        // itself (CONSENT_MS), and a second 409 in a row, or any refusal, hides everyone as before.
        const lateBeat=http===409&&err?.code==='not_live';
        this.lateBeats=lateBeat?(this.lateBeats||0)+1:0;
        if(permanent||(http===409&&(!lateBeat||this.lateBeats>1))){
          this.withdraw();this.schedule(0);
        }
        this.retryAt=this.now()+wait;
        // A real follow-up after linking can be the only new signal. Don't
        // let a failed lookup consume its 30-second recheck while backlogged.
        // Only preserve tickets we actually attempted, never poll old misses.
        if(!permanent)for(const [id,row] of batch){
          if(this.rechecks.get(id)===row){
            row.until=Math.max(row.until,this.retryAt+RECHECK_AGE_MS);
          }
        }
        if(http===429)this.throttle=Math.max(this.throttle,this.retryAt);
        this.schedule();
      }
    }finally{
      if(epoch===this.epoch){
        for(const row of batch.values()){delete row.sending;delete row.again;}
        this.busy=false;this.planLookup();
      }
    }
  }
}
module.exports={Audience,greet,wave};
