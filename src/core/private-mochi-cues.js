'use strict';

const {createHmac,randomBytes}=require('node:crypto');
const {createMediaEnd}=require('./private-media-end');
const LIVE_AGE=14500, EVENT_AGE=8000, MAX_GAP=6200;
const uuid=v=>typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const none=()=>({mochi:[],betweenSongs:null});
const stamp=value=>typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value)
  ? Date.parse(value) : NaN;
const iso=t=>encodeURIComponent(new Date(Math.floor(t)).toISOString());

// Independent of public OBS cards. Reads only for the exact host and the
// current opt-in. Never acknowledge or consume an alert, request a full payload,
// or turn player time, empty state, radio, grades or a local preview into DONE.
function createMochiCues({now,session}) {
  const mediaEnd=createMediaEnd({now,session});
  let run=null;
  function reset(){run=null;mediaEnd.reset();}
  function current(s){return !!s && run===s && s.lease===session();}
  function view(value){
    if (!value || !current(run)) return none();
    if (now()-run.local>MAX_GAP) return none();
    return {betweenSongs:value.betweenSongs,mochi:value.mochi.filter(e=>now()-e.at<EVENT_AGE)};
  }

  async function observe({host,live,active,projects,prior,offset,read,decodedDuration}) {
    const lease=session(), local=now(), time=local+offset, updated=stamp(live?.updated_at);
    if (!lease || !uuid(host) || live?.host_id!==host || live.is_live!==true || !Number.isFinite(updated) ||
        !Number.isFinite(time) || time-updated< -1000 || time-updated>=LIVE_AGE) {
      reset();
      return none();
    }
    const pos=live.playback_position, duration=live.playback_duration;
    const stopped=pos===null || pos===0 || Number.isFinite(pos) && Number.isFinite(duration) &&
      duration>0 && pos>=duration-.2 && pos<=duration+.2;
    const empty=active.length===0 && live.active_submission_id===null && live.is_playing===false && stopped;
    const present=projects.length>0 || live.is_playing===true || !!live.active_submission_id;
    const previous=run;
    // Any gap, offset jump, reconnect, host change or new authorization starts
    // from a clean reference point. There is no catch-up of prior celebrations.
    const fresh=!previous || previous.lease!==lease || previous.host!==host ||
      local-previous.local>MAX_GAP || local<=previous.local || updated<previous.updated ||
      Math.abs(offset-previous.offset)>500 || time<=previous.time;
    if (fresh) {
      mediaEnd.reset();
      run={lease,host,local,time,updated,offset,empty,first:time,after:time,retryAt:0,
        secret:randomBytes(32),seen:new Map(),pending:null};
      return {betweenSongs:present?false:null,mochi:[]};
    }
    const s=run;
    const natural=mediaEnd.observe({host,live,active,projects,prior,offset,decodedDuration});
    const betweenSongs=present ? false :
      empty && s.empty && time-updated<8000 && local-s.local>=250 ? true : null;
    // Failure on the optional endpoint must not produce a noisy polling
    // loop or trigger old rows when the host later gets permission.
    const probe=s.retryAt>0 && time>=s.retryAt;
    if (probe) s.after=time;
    const since=Math.max(s.first,s.after,time-EVENT_AGE);
    // Only an actual project in the preceding site snapshot qualifies. Standalone
    // player clocks have no activation timestamp. A replay cancels the old check.
    if (['song','music_video'].includes(prior?.type) && uuid(prior.id) && Number.isFinite(prior.started) && prior.started>0 &&
        prior.started<=s.time && !projects.some(row=>row.submission_id===prior.id)) {
      s.pending={id:prior.id,started:prior.started,until:time+EVENT_AGE};
    }
    // A delayed Done can only belong to the gap after its own performance.
    // A paused or preselected next project is just as conclusive as Play.
    const playerId=live.active_submission_id;
    if (s.pending && (time>s.pending.until || active.length ||
        (playerId!==null && playerId!==s.pending.id) ||
        (live.is_playing===true && !playerId))) s.pending=null;
    const selected=projects.find(row=>row.is_hype_target===true) || projects[0];
    // Gold can follow Done. Retain the same short grace window even
    // after the Done receipt has consumed its pending check.
    if(s.pending)s.lastTake=s.pending;
    else if(active.length || playerId || live.is_playing || time>s.lastTake?.until)s.lastTake=null;
    const currentTake=selected?{id:selected.submission_id,started:stamp(selected.activated_at)}:s.lastTake;
    const aligned=currentTake && (!playerId || playerId===currentTake.id) &&
      (!selected || projects.length===1 || projects.filter(row=>row.is_hype_target===true).length===1);
    Object.assign(s,{local,time,updated,offset,empty});
    const pending=live.is_playing===true && live.active_submission_id===s.pending?.id ? null : s.pending;
    const query='&host_id=eq.'+host;
    const [awards,finished]=await Promise.all([
      // Read the same award ledger as the website's useGoldenBuzzer.
      // OBS consumes the *alert*, which may no longer be visible. Replaying
      // that banner never inserts a second award. No alert payload is read.
      time<s.retryAt ? undefined : read('golden_buzzer_awards?select=id,host_id,submission_id,awarded_at'+query+
        '&awarded_at=gt.'+iso(since)+'&awarded_at=lte.'+iso(time)+
        '&order=awarded_at.asc,id.asc&limit=12').catch(()=>null),
      pending ? read('submissions?select=id,host_id,status,played_at'+query+'&id=eq.'+pending.id+
        '&status=eq.played&played_at=gt.'+iso(Math.max(s.first,pending.started,time-EVENT_AGE))+
        '&played_at=lte.'+iso(time)+'&limit=1').catch(()=>null) : [],
    ]);
    if (!current(s) || now()-local>MAX_GAP) return none();
    const mochi=[];
    function accept(kind,raw,at) {
      if (!raw || !(at>s.first && at<=time && now()+offset-at<EVENT_AGE)) return;
      const id=createHmac('sha256',s.secret).update(kind+'\0'+raw).digest('hex').slice(0,32);
      if (s.seen.has(id)) return;
      s.seen.set(id,at);
      if (s.seen.size>256) s.seen.delete(s.seen.keys().next().value);
      mochi.push({id,kind,at:Math.trunc(at-offset)});
    }
    if (Array.isArray(awards) && awards.length<=12) {
      s.retryAt=0;
      for (const row of awards) {
        const at=stamp(row?.awarded_at);
        if (row?.host_id!==host || !uuid(row.id) || !(at>since && at<=time)) continue;
        if(!aligned || !(at>=currentTake.started) ||
           row.submission_id!==currentTake.id)continue;
        accept('gold',row.id,at);
      }
    } else if (awards!==undefined) s.retryAt=now()+offset+30000;
    // Same key for an observed end and for the host clicking Done later.
    // This cue is local. Only the website can update the review or queue.
    if (natural?.current()) accept('played',natural.id+'\0'+natural.started,natural.at);
    if (pending && finished===null) s.pending=null;
    if (pending && Array.isArray(finished) && finished.length===1) {
      const row=finished[0], at=stamp(row?.played_at);
      if (row?.host_id===host && row.id===pending.id && row.status==='played' && at>pending.started &&
          at>s.first && at<=time && time-at<EVENT_AGE) {
        s.pending=null;
        accept('played',row.id+'\0'+pending.started,at);
      }
    }
    return {betweenSongs,mochi:mochi.sort((a,b)=>a.at-b.at)};
  }
  return {observe,view,reset,mediaEnd};
}
module.exports={createMochiCues};
