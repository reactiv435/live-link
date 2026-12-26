'use strict';

// Attendance belongs to a single verified LIVE, independent of the animation,
// its 30 seats, the ordinary event rate and whether OBS is open. Only the
// website decides who has a linked account and inserts (account, room) once.
// The aggregate count never proves membership. Public arrival hints require a separate verified look.
const { matchLinkCode } = require('./rollcall');
const { cleanUid } = require('./pictures');
const BATCH = 30, JOIN_MS = 440, MIN_GAP_MS = 1505, COUNT_MS = 30000;
const MAX_UNIQUE = 65536, MAX_BACKOFF = 60000;
// The legacy response has only the room total. A later real action can
// repair a link made elsewhere. Never poll a list of previously seen IDs.
const RECHECK_MS = 15000, RECHECK_GAP_MS = 3000, RECHECK_AGE_MS = 30000, MAX_RECHECKS = 300;
const clock = () => performance.now();
const exact = x => typeof x === 'string' && cleanUid(x) === x;
const origins = new Set(['join','comment','like','gift','follow','share','appearance']);
const synthetic = e => !!(e?.synthetic || e?.test || e?.demo || e?.preview || e?.simulated || e?.dryRun || e?.dry_run);
const pending = r => r.waiting.size + r.rechecks.size;

function mochiAttendance(api, enabled, currentRoom, options = {}) {
  if (enabled !== true || typeof api?.device !== 'function' || typeof currentRoom !== 'function') return null;
  const retain = options.retainedRoom || currentRoom;
  const post = options.post || (()=>{}), log = options.log || (()=>{});
  let room = null, busy = false, stopped = false, timer = null, deadline = Infinity;
  let nextSend = 0, slowUntil = 0;

  function snapshot() {
    const r = room;
    return r ? { state:r.live ? r.phase : 'reconnecting', count:r.count,
      identified:r.seen.size, pending:pending(r), overflow:r.overflow, missing:r.missing } :
      { state:'idle', count:null, identified:0, pending:0, overflow:0, missing:0 };
  }
  function publish() {
    try { post(snapshot()); } catch {} // The host board can reopen independently.
  }
  function cancel() {
    if (timer != null) clearTimeout(timer);
    timer=null;deadline=Infinity;
  }
  function leave() {
    cancel();
    if (!room) return;
    const r=room;
    if (pending(r) || r.overflow || r.missing)
      log('info','Check-in ended with '+pending(r)+' pending, '+r.overflow+' over capacity, '+r.missing+' signals without an exact ID.');
    r.waiting.clear();r.rechecks.clear();r.seen.clear();room=null;publish();
  }
  function roomChanged(id) {
    if (room && room.id !== id) leave();
  }
  function state(st) {
    if (stopped) return;
    const id = st?.roomId;
    if (!exact(id) || st.wrongOwner || st.errorKind==='wrong_room') {leave();return;}
    if (st.status!=='live' || currentRoom()!==id) {
      // Pausing keeps same-host, same-device in-memory work. It never
      // authorizes a write. Switching rooms or entering Test mode cancels it.
      if (room?.id===id && ['connecting','reconnecting','error'].includes(st.status) && retain()===id) {
        if(room.live){room.live=false;room.turn++;pruneRechecks(room,clock());cancel();publish();}
      } else leave();
      return;
    }
    if (room?.id===id && room.live) return;
    roomChanged(id);
    if(!room)room={id,turn:0,waiting:new Map(),seen:new Map(),count:null,missing:0,overflow:0,
      rechecks:new Map(),recheckDue:0,attempts:0,retryAt:0,firstDue:0,warned:'',phase:'checking'};
    if (room.phase==='heartbeat'||room.phase==='retrying') {room.attempts=0;room.retryAt=0;}
    // Give the first real events a chance to share the opening count read.
    pruneRechecks(room,clock());
    room.live=true;room.turn++;room.refresh=clock()+JOIN_MS;room.phase='checking';
    publish();schedule();
  }
  function active(r) {
    return !stopped && !!r && r===room && r.live && currentRoom()===r.id;
  }
  function stop() { stopped=true;leave(); }

  function enqueue(r,uid) {
    r.rechecks.delete(uid);
    if (!r.waiting.size) r.firstDue=clock()+JOIN_MS;
    // A fresh link can cross an in-flight request. Replacing the ticket
    // prevents an older successful response from swallowing this submission.
    r.waiting.set(uid,{});
    schedule();
  }
  function pruneRechecks(r,now) {
    // A retained ticket can have a newer sighting than its neighbours.
    // Keep the original deadline through backoff or a same-room reconnect.
    for (const [uid,ticket] of r.rechecks) {
      if (now-ticket.at>=RECHECK_AGE_MS) r.rechecks.delete(uid);
    }
  }
  function revisit(r,uid,viewer,at=clock()) {
    const now=clock();
    if (viewer.nextCheck===Infinity || now-at>=RECHECK_AGE_MS) return;
    const ticket=r.waiting.get(uid)||r.rechecks.get(uid);
    if (ticket) {
      // An ordinary repeat before dispatch is already covered. A sighting
      // after dispatch can follow a new link that this request never saw.
      // Hold at most one such action until the aggregate reply arrives.
      if (ticket.sending===r.turn && !viewer.proof) ticket.again=at;
      if (r.rechecks.has(uid)) ticket.at=at;
      return;
    }
    pruneRechecks(r,now);
    if (r.rechecks.size>=MAX_RECHECKS) return;
    if (!r.rechecks.size) r.recheckDue=Math.max(r.recheckDue,now+JOIN_MS);
    // Retain a single real action through the viewer cooldown. No further
    // comment is required, and a quiet viewer never schedules a recheck.
    r.rechecks.set(uid,{at,after:viewer.nextCheck});
    schedule();
  }
  function sight(data) {
    const r=room;
    if (!active(r) || synthetic(data) || !origins.has(data?.kind))return;
    const uid=data.userId;
    if (!exact(uid)) {
      if (!r.missing++) {log('info','Some viewer signals lacked a precise TikTok ID. No names or totals were substituted.');publish();}
      return;
    }
    const known=r.seen.get(uid);
    if (known) {
      if (data.kind!=='appearance') revisit(r,uid,known);
      return;
    }
    // First sightings survive backoff. A full pool is reported to the host.
    if (r.seen.size>=MAX_UNIQUE) {
      if (!r.overflow++) {log('warn','Check-in memory limit reached. New sightings cannot be submitted this show.');publish();}
      return;
    }
    r.seen.set(uid,{proof:false,dispatched:false,nextCheck:0});
    enqueue(r,uid);
  }
  function comment(c) {
    if (synthetic(c) || typeof c?.text!=='string' || matchLinkCode(c.text)) return;
    const line=c.text.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').trim();
    if (line) sight({userId:c.userId,kind:'comment'});
  }
  function linked(uid) {
    // A verified link is allowed to repair an earlier ordinary sighting.
    // The private RV code alone never establishes attendance.
    const r=room;
    if (stopped||!r||retain()!==r.id||!exact(uid)||!r.seen.has(uid)) return;
    // A private link response can land during a socket retry. Keep its
    // repair ticket, but schedule() cannot send until LIVE is confirmed.
    r.seen.get(uid).proof=true;
    enqueue(r,uid);
  }
  function appearance(proof) {
    const r=room;
    const uid=typeof proof==='string'?proof:proof?.uid;
    if (!active(r)||synthetic(proof)||!exact(uid)||r.seen.get(uid)?.proof) return;
    if (!r.seen.has(uid)) sight({kind:'appearance',userId:uid});
    // A first positive look can follow an already-sent unproven batch,
    // even without a previous negative lookup. Supersede that submission
    // once. A normal roster refresh cannot manufacture another repair.
    else if (proof?.previouslyAbsent || r.seen.get(uid).dispatched) enqueue(r,uid);
    const viewer=r.seen.get(uid);
    if (viewer) {viewer.proof=true;viewer.nextCheck=0;}
  }

  function dueAt(r) {
    let repeat=Infinity;
    if (r.waiting.size<BATCH) for (const ticket of r.rechecks.values()) {
      repeat=Math.min(repeat,ticket.after);
      if (repeat<=r.recheckDue) break;
    }
    return Math.max(nextSend,slowUntil,r.retryAt,Math.min(r.refresh,
      r.waiting.size?r.firstDue:Infinity,Math.max(repeat,r.recheckDue)));
  }
  function schedule() {
    const r=room;
    if (busy || !active(r)) return;
    const due=dueAt(r);
    if(timer!==null&&deadline<=due)return;
    cancel();deadline=due;
    timer=setTimeout(()=>{
      timer=null;deadline=Infinity;
      if(busy||!active(r))return;
      if(clock()<dueAt(r)){schedule();return;}
      void send(r);
    }, Math.min(2147483000,Math.max(1,Math.ceil(due-clock()))));
    timer.unref?.();
  }
  function failure(res) {
    const http=res?.http||0,code=res?.body?.error;
    if(http===409&&code==='not_live')return 'heartbeat';
    if(http===429)return 'limited';
    if(http===401||http===403)return 'account';
    if(http===404||code==='not_configured')return 'unavailable';
    if(http===200||http===400||http===422)return 'contract';
    return 'retrying';
  }
  async function send(r) {
    const turn=r.turn,stamp=clock(),batch=[];
    // New viewers and explicit link repairs take the first seats. Their
    // responses already refresh the total. Only spare space goes to repeats.
    pruneRechecks(r,stamp);
    const take=queue=>{
      for(const [uid,ticket] of queue){
        if(batch.length===BATCH)break;
        if(queue===r.rechecks && ticket.after>stamp)continue;
        batch.push({queue,uid,ticket,proof:r.seen.get(uid).proof});
      }
    };
    take(r.waiting);
    if(batch.length<BATCH && r.rechecks.size && stamp>=r.recheckDue){
      const first=batch.length;
      take(r.rechecks);
      if(batch.length>first)r.recheckDue=stamp+RECHECK_GAP_MS;
    }
    if(!batch.length && stamp<r.refresh){schedule();return;}
    busy=true;nextSend=stamp+MIN_GAP_MS;
    try{
      if(batch.length)publish();
      if(!active(r)||turn!==r.turn)return;
      for (const {uid,ticket} of batch) {
        r.seen.get(uid).dispatched=true;
        ticket.sending=turn;ticket.again=null;
      }
      let res;
      try{res=await api.device('live-link-mochi-attendance',{roomId:r.id,uids:batch.map(x=>x.uid)});}
      catch{res=null;}
      if(r!==room)return;
      const now=clock();
      if(res?.http===429){
        const wait=Number(res.body?.retry_after_ms);
        slowUntil=Math.max(slowUntil,now+(Number.isFinite(wait)&&wait>0?Math.ceil(wait):MAX_BACKOFF));
      }
      if(!active(r)||turn!==r.turn)return;
      const b=res?.body;
      if(res?.http===200&&b?.ok===true&&b.room_id===r.id&&Number.isSafeInteger(b.present_count)&&b.present_count>=0){
        // Optional site receipt. Identity and room are checked before the
        // desktop attempts to join this to an independent public look.
        const fresh=new Set(Array.isArray(b.fresh_visible)&&b.fresh_visible.length<=batch.length&&now-stamp<=12000?b.fresh_visible:[]);
        const arrivals=new Map();
        if(Array.isArray(b.arrivals)&&b.arrivals.length<=batch.length&&now-stamp<=12000){
          for(const a of b.arrivals){
            if(typeof a?.uid!=='string')continue;
            arrivals.set(a.uid,arrivals.has(a.uid)?null:a.songs);
          }
        }
        for(const {queue,uid,ticket,proof} of batch){
          if(queue.get(uid)!==ticket)continue;
          queue.delete(uid);
          // The first appearance read can beat wardrobe creation. A public
          // hint only requests another look, never authorizes an appearance.
          if(fresh.has(uid))try{options.created?.(r.id,uid);}catch{}
          const songs=arrivals.get(uid);
          if(Array.isArray(songs)&&songs.length&&songs.length<=30){
            try{options.arrival?.(r.id,uid,songs);}catch{/* optional overlay does not block attendance */}
          }
          // Stop ordinary retries only after a submission made with prior
          // link proof. Neither a count change nor an ACK proves membership.
          const viewer=r.seen.get(uid);
          if(proof)viewer.nextCheck=Infinity;
          else if(queue===r.rechecks && !viewer.proof)viewer.nextCheck=now+RECHECK_MS;
          if(!viewer.proof&&ticket.again!=null)revisit(r,uid,viewer,ticket.again);
        }
        if(r.waiting.size)r.firstDue=now;
        r.refresh=stamp+COUNT_MS;r.count=b.present_count;
        if(r.warned)log('info','Check-in connection restored. '+pending(r)+' pending.');
        r.attempts=0;r.retryAt=0;r.phase='ready';r.warned='';
      }else{
        const kind=failure(res);
        const grace=kind==='heartbeat'?[1800,3900,8200,13500]:[2400,5200,10500,21000,42000];
        const permanent=['contract','account','unavailable'].includes(kind);
        r.retryAt=now+(permanent?MAX_BACKOFF:grace[r.attempts]||(kind==='heartbeat'?13500:MAX_BACKOFF));
        r.attempts++;r.phase=kind;
        // A failed count refresh must not starve waiting real submissions.
        if(!batch.length)r.refresh=now+COUNT_MS;
        if(r.warned!==kind){
          r.warned=kind;
          log('warn','Check-in '+kind+'. '+pending(r)+' pending. Will retry in this LIVE.');
        }
      }
      publish();
    }finally{
      for(const {ticket} of batch){delete ticket.sending;delete ticket.again;}
      busy=false;schedule();
    }
  }
  return {state,roomChanged,comment,sight,appearance,linked,stop,snapshot,publish};
}
module.exports={mochiAttendance,isPreviewSignal:synthetic};
