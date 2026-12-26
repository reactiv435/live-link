'use strict';

// A natural end can qualify for an audible cue only. It never marks an item
// played, changes a grade or grants authority to the embedded website.
function createMediaEnd({session,now=Date.now}) {
  let send=null, watch=null, sequence=0, rejected=null;
  function reset() {
    if (watch) { try { send?.(0); } catch {} }
    watch=null;
  }
  function attach(push) {
    reset();
    send=push;
    rejected=null;
  }
  function reject() {
    if (watch) rejected={key:watch.key,lease:watch.lease};
    reset();
  }
  function current(w) {
    return w===watch && !!send && w?.lease===session() && now()-w.readAt<=5300;
  }
  function edge(ticket,kind,ms,duration) {
    const w=watch;
    if (!w || ticket!==w.ticket) return;
    const time=now();
    if (!current(w) || w.finished || (kind!=='clock' && kind!=='ended') ||
        !Number.isSafeInteger(ms) || !Number.isSafeInteger(duration) ||
        ms<0 || ms>duration || duration<20000 || duration>600000 ||
        Math.abs(duration-w.duration)>400) {reject();return;}
    // The site position and native event must describe the same running
    // clock. A loaded trailer or a playing clip of similar length is insufficient.
    const expected=w.position+(time-w.updated);
    if (Math.abs(ms-expected)>1500) {reject();return;}
    if (w.last) {
      const elapsed=time-w.last.time, advance=ms-w.last.ms;
      if (elapsed<0 || elapsed>2000 || advance<0 || Math.abs(advance-elapsed)>450 ||
          kind==='clock' && (elapsed<350 || advance<300) || Math.abs(duration-w.last.duration)>50) {
        reject();return;
      }
    }
    if (kind==='ended') {
      if (duration-ms>125 || !w.last || w.ticks<5 || time-w.first<4000 ||
          w.updates<2 || time-w.updated>5500 || w.last.ms<duration-2000) {reject();return;}
      w.finished=time;
      return;
    }
    if (!w.last)w.first=time;
    w.last={time,ms,duration};w.ticks++;
  }
  // Require one active project, two distinct host clock samples, continuity
  // in the native element, then a fresh stop on that same activation.
  function observe({host,live,active,projects,prior,offset,decodedDuration}) {
    const lease=session(), time=now(), project=projects[0], started=Date.parse(project?.activated_at);
    const updated=Date.parse(live?.updated_at)-offset, id=project?.submission_id;
    if (!send || !lease || live?.host_id!==host || !live.is_live || active.length!==1 || projects.length!==1 ||
        project.host_id!==host || !id || prior?.id!==id || !['song','video','music_video'].includes(prior.type) ||
        !Number.isFinite(started) || started!==prior.started || !Number.isFinite(updated) ||
        updated+offset<started || time-updated< -500 || time-updated>5000) {
      reset();return null;
    }
    const key=host+'/'+id+'/'+started;
    if (watch && (watch.key!==key || !current(watch))) reset();
    if (rejected?.key===key && rejected.lease===lease) return null;
    const w=watch, p=live.playback_position, d=live.playback_duration;
    if (live.is_playing===false) {
      // Pause, disappearance and a jump to the next submission are silent.
      // Allow the site's onEnded handler to clear the active player ID.
      const finished=w?.finished;
      const accepted=!!finished && (live.active_submission_id===id || live.active_submission_id===null) &&
        time>=finished && time-finished<=4900 && updated>=finished-1250 && updated>w.updated &&
        (p===null || p===0 || Number.isFinite(p) && Math.abs(p*1000-w.duration)<250) &&
        (d===null || d===0 || Number.isFinite(d) && Math.abs(d*1000-w.duration)<400);
      if (!accepted || !w) {reset();return null;}
      const attachment=send;
      reject();
      return {id,started,at:finished+offset,current:()=>send===attachment && lease===session()};
    }
    // Hosts whose website does not populate the player ID need two extra
    // proofs. The preceding clock already passed the anti-handoff checks,
    // and an actual local decode for that activation measured the same length.
    const correlated=live.active_submission_id===null && prior.type==='song' &&
      prior.playback?.observedOnly===true && prior.playback.playing===true &&
      Number.isFinite(decodedDuration) && Number.isFinite(prior.playback.duration) &&
      Math.abs(decodedDuration-d)<=.35 && Math.abs(decodedDuration-prior.playback.duration)<=.35;
    if (live.is_playing!==true || (live.active_submission_id!==id && !correlated) || !Number.isFinite(p) || !Number.isFinite(d) ||
        d<20 || d>600 || p<0 || p>d || p*1000>updated+offset-started+1500) {
      reset();return null;
    }
    if (!w) {
      if (d-p<5) return null;
      const ticket=++sequence;
      watch={ticket,key,lease,readAt:time,updated,position:p*1000,duration:d*1000,ticks:0,updates:1};
      try {send(ticket);} catch {reset();}
      return null;
    }
    if (updated<w.updated || Math.abs(w.duration-d*1000)>400 ||
        Math.abs(p*1000-w.position-(updated-w.updated))>1400) {reject();return null;}
    if (updated>w.updated) w.updates++;
    Object.assign(w,{position:p*1000,updated,readAt:time});
    return null;
  }
  return {attach,edge,reset,observe};
}
module.exports={createMediaEnd};
