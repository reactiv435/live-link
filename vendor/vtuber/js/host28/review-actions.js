// REVIEW ACTIONS (18 Dec playtest fix). The ONE adapter between the native Review board and the website.
// One entry per host action. The board (live-desk.js) only calls RVReviewActions.run(id,arg) and reads
// RVReviewActions.list(): when the site's LIVE Link endpoints land, ONLY this file changes.
//
// Rules that bind every entry:
//  * wired:true  = the app ALREADY had an authenticated, tested path for it before tonight. Nothing new is invented.
//  * wired:false = "Needs site link". run() makes NO call and answers {ok:false, needs:true}. Never a pretend
//    success, never a made-up verdict, never a Sparks spend. The host does that action in the console beside it.
//  * In the preview (sample data) nothing is ever sent.
// The request for each missing endpoint is in review\playtest-fix\review\SITE-ENDPOINTS-BRIEF.md (same ids).
window.RVReviewActions=(function(){
  'use strict';
  const NEED='Needs site link';
  const link=()=>window.RVReviewLink;
  const preview=()=>!!document.querySelector('.rv31-preview');
  const sample={ok:false,note:'Preview: sample data. Nothing is sent.'};
  // Existing path 1: the site's own player inside the signed-in console pane (private-review-pane.js transport).
  let playerPending=false;
  const player=command=>async arg=>{
    if(preview())return sample;
    const api=link();
    if(!api?.transport)return {ok:false,note:'Update LIVE Link to use these keys.'};
    const scalar=command==='seek'||command==='volume',value=arg?.value;
    if(scalar && (typeof arg?.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(arg.id)||
       !Number.isFinite(value)||value<0||value>1))return {ok:false,note:'Pick the song on stage first.'};
    if(playerPending)return {ok:false,note:'One moment. The player is still busy.'};
    playerPending=true;
    try{
      const playOnly=command==='toggle'&&arg?.playOnly===true,pauseOnly=command==='toggle'&&arg?.pauseOnly===true;
      const v=await api.transport(playOnly?'play':pauseOnly?'pause':command,arg?.id,...(scalar?[value]:[]));
      // The receipt brings the player's new state: the desk and the show hear it now, not with the next reading.
      if(v?.reading&&window.CustomEvent)window.dispatchEvent(new window.CustomEvent('rv-site-monitor',{detail:v.reading}));
      if(v?.ok&&v.confirmed===true&&(!playOnly||v.result==='playing')&&(!pauseOnly||v.result==='paused')&&(!scalar||v.value===value&&v.result===(command==='volume'?'volume':'seeked')))
        return {ok:true,confirmed:true,result:v.result,note:v.note,...(scalar?{value}:{})};
      return {ok:false,handoff:!['busy','limit','others'].includes(v?.result),note:(!v?.ok&&v?.note)||'Not sure that worked. Look at the website.'};
    }catch{return {ok:false,note:'Not sure that worked. Look at the website.'};}
    finally{playerPending=false;}
  };
  // Existing path 2: the timed roll call LIVE Link already runs with the paired device (core/rollcall.js). The board
  // presses the SAME deck key the host had before (v9-deck.js #dkRollcall), so every existing check still applies.
  const rollcall=async()=>{
    if(preview())return sample;
    const key=document.getElementById('dkRollcall');
    if(!key||key.disabled)return {ok:false,note:window.__vt?.settings?.rollcall===false?'Names and roll call are off. Turn them on under Setup, What is on my show.':'Roll call is not ready yet. Check the LIVE Link pairing.'};
    key.click();
    return {ok:true,note:'Roll call requested from LIVE Link.'};
  };
  const needs=endpoint=>({wired:false,endpoint});
  // ---- SITE LINK: Lovable's device endpoints (live-link-review-action / -submit / -verdict / -queue), written 18 Dec
  // and NOT deployed. ONE capability flag, OFF by default. It turns on only after the app itself has seen the queue
  // endpoint answer {ok:true} through the paired-device bridge (RVReviewLink.device, main process, same device auth as
  // roll call). No bridge, a 404 from an undeployed function, or any other answer = the flag stays off and every site
  // key stays locked. This file never fetches: it only builds the request and reads the answer.
  const SITE={on:false,checked:0,why:'not checked'};
  const LIMITED='review_only_v1';
  const restrictedScopes=new Set();
  const blockedInTrial=new Set(['queue.skip','queue.spot','queue.stage','hype.target','buzzer.press','review.award','review.verdict',
    'review.top40','rollcall.start','rollcall.stop','crate.open','crate.pull','console.open','show.start']);
  const limited=id=>SITE.rehearsal===true && blockedInTrial.has(id);
  const trialNote='Review rehearsal only. Choose Review & save or Pass. Awards and live controls are off.';
  const bridge=()=>{const f=link()?.device;return typeof f==='function'?f:null;};
  const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const rid=()=>{const c=window.crypto||globalThis.crypto;return c?.randomUUID?c.randomUUID():null;};
  const GRADE_KEYS=['beat','lyrics','mix','authenticity','vocals','appeal'], GRADES=['A','B','C','D','F','N/A'];
  // Pure: adapter id + argument -> the exact request Lovable documented, or {error}. A fresh request_id per key press.
  function build(id,arg,request_id){
    const a=arg&&typeof arg==='object'?arg:{}, sub=typeof a.id==='string'&&UUID.test(a.id)?a.id:null;
    const action=(name,needSub=true)=>needSub&&!sub?{error:'Pick a song first.'}:{fn:'live-link-review-action',method:'POST',body:{request_id,action:name,...(sub?{submission_id:sub}:{})}};
    // One appearance of one song. The website compares it with the live stage.
    const bind=(q,sameSong)=>{
      if(q.error||a.turn==null)return q;
      const {projectId,songId}=a.turn;
      if(typeof projectId!=='string' || typeof songId!=='string' ||
         !UUID.test(projectId)||!UUID.test(songId)||(sameSong && sub!==songId))
        return {error:'Check the current track in the Site console. Nothing was changed.'};
      q.body.args={expected_project_id:projectId,expected_submission_id:songId};
      return q;
    };
    const onStage=name=>bind(action(name),name!=='play_now');
    const submit=decision=>{
      if(!sub)return {error:'Pick a song first.'};
      const body={request_id,submission_id:sub,decision};
      if(a.grades&&typeof a.grades==='object'){
        const g={};for(const k of GRADE_KEYS){const v=a.grades[k];if(!GRADES.includes(v)||(v==='N/A'&&k!=='lyrics'&&k!=='vocals'))return {error:'Grade all six categories first.'};g[k]=v;}
        body.grades=g;
      }else return {error:'Grade all six categories first.'};
      if(typeof a.notes==='string'&&a.notes.trim())body.notes=a.notes.trim().slice(0,1000);
      if(typeof a.public_verdict==='string'&&a.public_verdict.trim())body.public_verdict=a.public_verdict.trim().slice(0,240);
      if(typeof a.attempt==='string'&&UUID.test(a.attempt))body.attempt=a.attempt;
      if(Number.isSafeInteger(a.revision)&&a.revision>=0)body.revision=a.revision;
      // A late grade must not land on the next appearance of the same song.
      return bind({fn:'live-link-review-submit',method:'POST',body},true);
    };
    switch(id){
      case 'queue.play':return onStage('play_now');
      case 'queue.skip':return action('skip');
      case 'song.done':return onStage('done');
      case 'song.clear':return onStage('clear'); // An omitted target would clear every song on stage.
      case 'buzzer.press':return onStage('golden_buzzer');
      case 'hype.target':{
        if(!UUID.test(a.active_project_id)||!sub)return {error:'Choose an active stage project for Hype.'};
        const q=action('hype_target');q.body.args={active_project_id:a.active_project_id};return q;
      }
      case 'review.save':return submit('reviewed');
      case 'review.award':return submit('awarded');
      case 'review.pass':return submit('passed');
      case 'review.verdict':{
        const text=typeof a.verdict_text==='string'?a.verdict_text.trim():'';
        if(!sub)return {error:'Pick a song first.'};
        if(typeof a.is_public!=='boolean')return {error:'Choose who can see this verdict.'};
        if(!text||text.length>200)return {error:'The verdict line needs 1 to 200 characters.'};
        return {fn:'live-link-review-verdict',method:'POST',body:{request_id,submission_id:sub,verdict_text:text,is_public:a.is_public}};
      }
    }
    return {error:'Unknown control.'};
  }
  // Pure: one endpoint answer -> what the desk may say. ok:true ONLY for http 200 with body.ok === true.
  function read(r){
    const http=Number(r?.http)||0, b=r?.body&&typeof r.body==='object'?r.body:null;
    if(http===200&&b&&b.ok===true)return {ok:true,confirmed:true,replayed:b.replayed===true,result:b.result??null,note:b.replayed===true?'Already confirmed by the site (same press).':'Confirmed by the site.'};
    if(!http||!b)return {ok:false,unknown:true,note:'No answer from the site. Nothing is confirmed: check the Site console before pressing again.'};
    const code=typeof b.code==='string'?b.code:'';
    if(http===404&&code!=='not_found')return {ok:false,needs:true,off:true,note:NEED+': the site endpoints are not live yet. Use the Site console.'};
    switch(code){
      case 'not_paired':return {ok:false,code,note:({device_revoked:'This PC was unpaired on the site.',pending_approval:'This PC is waiting for approval on the site.',host_suspended:'The host account is suspended.',live_link_disabled:'LIVE Link is off for this host on the site.',tiktok_unverified:'TikTok is not verified for this host on the site.'})[b.reason]||'This PC is not paired with the host account.'};
      case 'not_found':return {ok:false,code,note:'The site does not have that song for this host. Nothing was changed.'};
      case 'conflict':return {ok:false,code,note:b.reason==='stage_changed'?'The stage changed. Check the current artist and choose again.':b.reason==='partial_tier'?'Reorder needs every waiting song of that tier. Nothing was changed.':'The site has a newer version of this. Refresh, then try again. Nothing was changed.'};
      case 'not_allowed':return {ok:false,code,result:b.result??null,note:b.result?.status==='already_used_today'||http===409?'The Golden Buzzer was already used today. A new one comes at '+new Date(Math.ceil(Date.now()/864e5)*864e5).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.':'The site does not allow that for this host.'};
      case 'rate_limited':return {ok:false,code,retryAfterMs:Number(b.retry_after_ms)||0,note:'Too fast. Wait a second, then press once.'};
      case 'invalid':return {ok:false,code,field:typeof b.field==='string'?b.field:'',note:'The site refused the '+(typeof b.field==='string'&&b.field?b.field.replace(/[^a-z_ ]/gi,''):'request')+'. Nothing was saved.'};
      case 'server_error':return {ok:false,code,unknown:true,note:'The site had a problem. Nothing is confirmed: check the Site console.'};
    }
    return {ok:false,unknown:true,note:'Unexpected answer from the site. Nothing is confirmed.'};
  }
  let paired=null, sequence=0, retryRead=false;
  // Local, finite copy only. Server replies can contain private errors.
  function readIssue(http){
    if(http===401||http===403)return 'Check the host link';
    if(http===404||http>=500)return 'Review service unavailable';
    if(http===429)return 'Too many queue checks';
    return 'Queue not confirmed';
  }
  const fresh=()=>paired && Date.now()>=paired.at && Date.now()-paired.at<15000;
  function resetQueue(){
    ++sequence;SITE.checked=0;retryRead=false;SITE.issue='';
    // Older bridges return a capability bit only. It contains no host data.
    // Invalidate any revision carrying paired rows or an in-flight request.
    if(paired){SITE.on=false;SITE.why='Check paired queue';}
    paired=null;
  }
  // Only substitute waiting songs. Stage, grade and playback still require
  // independent active-project reads, even on a valid paired response.
  function pairedQueue(snapshot,showStatus=false){
    if(preview() || !snapshot || !['ready','waiting'].includes(snapshot.state) || snapshot.queue?.length)return null;
    if(!paired || !SITE.on || paired.scope!==snapshot.draftScope){
      // No rows or rights survive a failed read. A public empty response alone
      // cannot confirm that this host has no waiting submissions.
      if(!showStatus || !/^[0-9a-f]{64}$/.test(snapshot.draftScope))return null;
      if(retryRead)return {refresh:true,failed:true,issue:SITE.issue};
      return {queueReady:false,total:null,...(SITE.issue?{issue:SITE.issue}:{})};
    }
    if(!fresh())return {refresh:true};
    const current=snapshot.song?.id,stage=paired.stage;
    if(stage.length>1 || (stage[0]?.id||null)!==(current||null))return {conflict:true};
    return {state:'ready',queueReady:true,total:paired.total,queue:paired.rows,
      signedAt:paired.at,truncated:paired.truncated};
  }
  async function probe(force,needsList){
    if(preview())return false;
    const send=bridge();
    if(!send){SITE.on=false;retryRead=false;SITE.issue='Review controls unavailable';SITE.why='no device bridge in this app build';return false;}
    if(!force && SITE.checked>0 && Date.now()>=SITE.checked && Date.now()-SITE.checked<(paired?15000:30000))return SITE.on;
    const run=++sequence;
    SITE.checked=Date.now();
    let started=SITE.checked;
    let r;
    const readQueue=async()=>{
      try{return await send({fn:'live-link-review-queue',method:'GET'});}catch{return null;}
    };
    r=await readQueue();
    if(run!==sequence)return false;
    // A cold response can arrive after the list has aged out. Never date
    // old rows as new. Recheck a valid, visible, paired read just once.
    if(Date.now()-started>=15000 && r?.http===200 && r.body?.ok===true &&
       /^[0-9a-f]{64}$/.test(r.draftScope) && Array.isArray(r.body.result?.stage) &&
       Array.isArray(r.body.result?.queue) && !document.hidden && !preview() && bridge()===send &&
       typeof needsList==='function' && needsList(r.draftScope)===true){
      const firstScope=r.draftScope;
      if(Object.hasOwn(r.body.result,'review_scope')){restrictedScopes.add(firstScope);SITE.rehearsal=true;}
      started=SITE.checked=Date.now();
      r=await readQueue();
      if(run!==sequence)return false;
      if(preview() || bridge()!==send || (r?.http===200 && r.draftScope!==firstScope))r=null;
    }
    const b=r?.body;
    const http=Number(r?.http)||0;
    SITE.on=http===200&&b?.ok===true&&Array.isArray(b.result?.queue);
    if(SITE.on){
      const signed=typeof r.draftScope==='string'&&/^[0-9a-f]{64}$/.test(r.draftScope);
      const marked=Object.hasOwn(b.result,'review_scope');
      if(marked&&signed)restrictedScopes.add(r.draftScope);
      SITE.rehearsal=marked||restrictedScopes.has(r.draftScope)||(!signed&&SITE.rehearsal===true);
      if(SITE.rehearsal&&(!signed||b.result.review_scope!==LIMITED||!Array.isArray(b.result.stage)))SITE.on=false;
    }
    if(!SITE.on&&r?.review_scope===LIMITED)SITE.rehearsal=true;
    SITE.issue=SITE.on?'':readIssue(http);
    retryRead=!http||http===429||http>=500;
    // Only capability backoff counts from a failed reply. Never lengthen
    // a song's 15-second freshness window because the network was slow.
    if(!SITE.on)SITE.checked=Date.now();
    paired=null;
    if(SITE.on && /^[0-9a-f]{64}$/.test(r.draftScope) && Array.isArray(b.result.stage)){
      const result=b.result;
      paired={scope:r.draftScope,at:started,stage:result.stage,total:result.queue_count,truncated:result.truncated,
        rows:result.queue.map(row=>({id:row.id,title:row.title,artist:row.artist,type:row.type,status:row.status,
          priority:!row.priority_label||/^free$/i.test(row.priority_label)?'':row.priority_label}))};
    }
    // The stage settles older slow answers: a song that is on it did go live, one that is not did leave.
    if(paired)for(const key of [...uncertain.keys()]){
      const [scope,id,,action]=key.split('|'),here=paired.stage.some(row=>String(row?.submission_id||row?.id||'').toLowerCase()===id.toLowerCase());
      if(scope===paired.scope&&(action==='play_now'?here:['done','clear'].includes(action)&&!here))uncertain.delete(key);
    }
    SITE.why=SITE.on?'queue endpoint answered':'queue endpoint did not answer ok (http '+(Number(r?.http)||0)+')';
    return SITE.on;
  }
  const unconfirmed=()=>({ok:false,unknown:true,note:'No matching receipt. Check this track in the Site console before trying again.'});
  // Ordinary edits can retain a previous award, but a limited website
  // cannot vouch for one on either the initial card or a save receipt.
  const acceptedDecision=(asked,actual)=>!(SITE.rehearsal&&actual==='awarded')&&
    (asked===actual||(asked==='reviewed'&&['awarded','passed'].includes(actual)));
  // A queue read is not a receipt. Match the exact action, submission and,
  // for grades, the newly saved revision. Never copy private review text to stage.
  // The confirmed award and the catalog result are two different facts.
  // Use the selected submission type only for checking the answer. No new
  // request fields, second endpoint, retry or publication on report edits.
  const catalogFor=type=>type==='song'?'radio':['ai_film','music_video'].includes(type)?'aiflix':null;
  const catalogName=type=>({radio:'AI Radio',aiflix:'AIflix'})[catalogFor(type)]||'';
  function remedy(reason,type){
    // Only local text may be displayed. Keep arbitrary server messages and
    // private media details out of the desk, including tooltips.
    const labels={
      missing_media:[type==='song'?'Missing audio':'Missing video','Check site'],
      video_processing:['Video processing','Retry later on site'],
      invalid_media:['Invalid media','Check file on site'],
      moderation_hold:['Moderation hold','Check site'],
      wrong_catalog:['Wrong catalog','Check site'],
      catalog_conflict:['Catalog conflict','Check site'],
      catalog_error:['Catalog error','Retry on site'],
      not_published:['Unpublished','Check site'],
      missing_title:['Missing title','Check site']
    };
    if(typeof reason!=='string'||!Object.hasOwn(labels,reason)||(reason==='video_processing'&&type==='song'))return {};
    const [issue,next]=labels[reason];return {issue,next};
  }
  function placement(r,award,id,type,verified=true){
    const platform=catalogFor(type);
    const fallback={platform,status:'unverified'};
    if(!verified||!platform||[award,r].some(x=>
       (Object.hasOwn(x,'submission_id')&&x.submission_id!==id)||
       (Object.hasOwn(x,'submission_type')&&x.submission_type!==type)))return fallback;
    // Accept a nested or top-level receipt. If both are present, they must agree.
    const parts=[award,r].filter(x=>Object.hasOwn(x,'publication')).map(x=>x.publication);
    const first=parts[0];
    if(!first||parts.some(x=>!x||typeof x!=='object'||Array.isArray(x)||
       x.platform!==platform||x.submission_id!==id||x.status!==first.status||x.track_id!==first.track_id))return fallback;
    if(first.status==='needs_attention'){
      const detail=parts.every(x=>x.reason===first.reason)?remedy(first.reason,type):{};
      return {platform,status:'needs_attention',...detail};
    }
    if(!['published','already_published'].includes(first.status)||
       typeof first.track_id!=='string'||!UUID.test(first.track_id))return fallback;
    return {platform,status:first.status};
  }
  function awardNote(kind,type,publication){
    if(publication.issue)return kind+' saved. '+publication.issue+'. '+publication.next+'.';
    const target=catalogName(type)||'site';
    const verb=publication.status==='published'?'In ':publication.status==='already_published'?'Already in ':'Check ';
    return kind+' saved. '+verb+target+'.';
  }
  function receipt(q,v,prior,type){
    if(!v?.ok||!v.confirmed)return v;
    const b=q.body,r=v.result;
    if(!r||!b?.submission_id)return unconfirmed();
    if(q.fn==='live-link-review-submit'){
      const review=r.review;
      if(r.saved!==true||!review||review.submission_id!==b.submission_id||
        !UUID.test(review.id)||(prior&&review.id!==prior)||!UUID.test(review.host_id)||
        (review.notes??'')!==(b.notes??'')||(review.public_verdict??'')!==(b.public_verdict??'')||!acceptedDecision(b.decision,review.decision)||
        !Number.isSafeInteger(review.revision)||review.revision<1||review.revision!==(b.revision??0)+1||
        !GRADE_KEYS.every(k=>review.grades?.[k]===b.grades[k])||
        (b.decision==='awarded'&&r.approval?.badge_awarded!==true))return unconfirmed();
      const delivery=r.alert_delivery_ok===true?'issued':r.alert_delivery_ok===false?'pending':'unverified';
      const result={decision:review.decision,revision:review.revision,reviewId:review.id,delivery};
      if(b.decision==='awarded')result.publication=placement(r,r.approval,b.submission_id,type,
        !Object.hasOwn(r.approval,'approved')||r.approval.approved===true);
      return {...v,result,note:delivery==='pending'?'Review saved. Alert still pending. Do not submit again.':
        result.publication?awardNote('Badge',type,result.publication):'Review saved on site. Tags are separate.'};
    }
    if(r.submission_id!==b.submission_id)return unconfirmed();
    if(q.fn==='live-link-review-verdict'){
      if(r.verdict_text!==b.verdict_text||r.verdict_is_public!==b.is_public||
         !UUID.test(r.verdict_host_id)||!Number.isFinite(Date.parse(r.updated_at)))return unconfirmed();
      return {...v,result:{submission_id:b.submission_id}};
    }
    const rows=r.state?.stage;
    if(b.action!==r.action||!Array.isArray(rows)||rows.some(x=>!UUID.test(x?.submission_id)))return unconfirmed();
    const here=rows.filter(row=>row.submission_id===b.submission_id);
    if(b.action==='play_now'&&(r.state.current_submission_id!==b.submission_id||here.length!==1||rows.length!==1))return unconfirmed();
    if(['clear','done','skip'].includes(b.action)&&here.length)return unconfirmed();
    if(b.action==='golden_buzzer'){
      const award=r.golden_buzzer;
      if(award?.status!=='awarded')return unconfirmed();
      // A newer reply names the awarded submission even when the stage has
      // advanced. A legacy current-stage match confirms only the award.
      const named=Object.hasOwn(award,'submission_id');
      if((named?award.submission_id:r.state.current_submission_id)!==b.submission_id)return unconfirmed();
      const publication=placement(r,award,b.submission_id,type,named);
      return {...v,result:{action:b.action,submission_id:b.submission_id,
        golden_buzzer:{status:'awarded'},publication},note:awardNote('Buzzer',type,publication)};
    }
    if(b.action==='hype_target'&&!here.some(row=>row.active_project_id===b.args.active_project_id&&row.is_hype_target===true))
      return unconfirmed();
    return v;
  }
  // Called only from an explicit grading action. No refresh loop. Loading
  // a previous review never overwrites a local draft by itself.
  async function inspectReview(id){
    const send=bridge();
    if(preview()||!SITE.on||!send||!UUID.test(id))return {ok:false,needs:true,note:'Check the report card in Site console.'};
    try{
      const v=read(await send({fn:'live-link-review-submit',method:'GET',body:{submission_id:id}}));
      if(!v?.ok)return v;
      const r=v.result;
      if(!r||r.submission_id!==id||r.on_stage!==true||!Object.hasOwn(r,'review'))
        return {ok:false,note:'Check the artist on stage in the Site console. No grade was sent.'};
      if(r.review===null)return {ok:true,revision:0,card:null};
      const c=r.review;
      if(!c||c.submission_id!==id||!UUID.test(c.id)||!UUID.test(c.host_id)||
        !Number.isSafeInteger(c.revision)||c.revision<1||!acceptedDecision('reviewed',c.decision)||
        !GRADE_KEYS.every(k=>GRADES.includes(c.grades?.[k])&&(c.grades[k]!=='N/A'||['lyrics','vocals'].includes(k)))||
        typeof c.notes!=='string'||typeof c.public_verdict!=='string'||c.notes.length>1000||c.public_verdict.length>240)
        return {ok:false,note:'The saved report needs the Site console. No grade was sent.'};
      return {ok:true,revision:c.revision,card:{id:c.id,grades:Object.fromEntries(GRADE_KEYS.map(k=>[k,c.grades[k]])),
        notes:c.notes,public_verdict:c.public_verdict,decision:c.decision,deliveryPending:!!c.delivery_pending}};
    }catch{return {ok:false,note:'Could not check the current report. No grade was sent.'};}
  }
  let writing=false;
  // Hold unresolved operations in this window only. A second explicit, identical
  // grade press follows a fresh inspection and reuses its original request ID.
  // A changed grade must never borrow the previous receipt.
  const uncertain=new Map();
  function payload(q){const {request_id,...body}=q.body;return JSON.stringify(body);}
  // After a slow answer: one fresh look at the stage, which shows whether Bring it live, Done or Remove happened. The queue
  // names no award, so a Golden Buzzer can never be proven from here and is never sent again.
  async function lookUp(send,q,scope,saved){
    const action=q.body.action;
    if(!['play_now','done','clear'].includes(action))return 'unknown';
    const r=await Promise.resolve().then(()=>send({fn:'live-link-review-queue',method:'GET'})).catch(()=>null);
    const stage=r?.http===200&&r.body?.ok===true?r.body.result?.stage:null;
    if(!Array.isArray(stage)||r.draftScope&&r.draftScope!==scope)return 'unknown';
    const idOf=row=>String(row?.submission_id||row?.id||'').toLowerCase(),here=stage.filter(row=>idOf(row)===q.body.submission_id.toLowerCase());
    if(stage.some(row=>!UUID.test(idOf(row))))return 'unknown';
    if(action==='play_now')return here.length&&stage.length===1?'happened':'not yet';
    if(!here.length)return 'happened';
    // Still on stage as another appearance: that one was never asked about.
    const first=JSON.parse(saved.body).args?.expected_project_id,now=here[0].active_project_id||here[0].project_id;
    return first&&now&&first!==now?'unknown':'not yet';
  }
  const site=id=>async arg=>{
    if(preview())return sample;
    if(!SITE.on)return {ok:false,needs:true,note:NEED+'.'};
    const send=bridge(), request_id=rid();
    if(!send||!request_id)return {ok:false,needs:true,note:NEED+'.'};
    const q=build(id,arg,request_id);
    if(q.error)return {ok:false,note:q.error};
    if(SITE.rehearsal){
      if(!paired||arg?.scope!==paired.scope)return {ok:false,note:'Check the rehearsal host before continuing.'};
      if((id==='song.done'||id==='song.clear')&&!q.body.args?.expected_project_id)
        return {ok:false,note:'Refresh the current stage before finishing. The player was left alone.'};
      if((id==='review.save'||id==='review.pass')&&!q.body.args?.expected_project_id)
        return {ok:false,note:'Refresh the current stage before grading. Nothing was sent.'};
    }
    if(writing)return {ok:false,note:'Waiting for the current site confirmation.'};
    const scope=arg?.scope,tracked=typeof scope==='string'&&/^[0-9a-f]{64}$/.test(scope);
    if(tracked && paired && paired.scope!==scope)return {ok:false,needs:true,note:'Pairing changed. Check the Site console.'};
    if((id==='queue.play'||id==='queue.skip') && paired?.rows.some(row=>!row.title&&row.id.toLowerCase()===q.body.submission_id.toLowerCase()))
      return {ok:false,note:'Title missing. Check this row in the Site console.'};
    if(id==='queue.play' && arg?.signedAt!=null &&
        (!tracked||!fresh()||paired.at!==arg.signedAt||!paired.rows.some(row=>row.id===q.body.submission_id)))
      return {ok:false,note:'Refresh the queue before staging this song.'};
    // Per action: an unanswered Play must not lock Golden Buzzer and Done. The same action is still never sent twice.
    const key=tracked?scope+'|'+q.body.submission_id+'|'+q.fn+'|'+(q.body.action||''):'';
    const saved=tracked?uncertain.get(key):null,mustLook=!!saved&&q.fn!=='live-link-review-submit';
    // The desk looks by itself after a slow answer. Such a look never sends anything.
    if(arg?.lookOnly&&!mustLook)return {ok:false,unknown:true,note:''};
    if(saved&&!mustLook){
      if(saved.rev===(q.body.revision??0)){
        if(payload(q)!==saved.body)return {ok:false,needs:true,unknown:true,note:'A previous save is unresolved. Check the report on site first.'};
        q.body.request_id=saved.request;
      }
    }
    // Done/Clear in the native desk bypass the site's card button. Pause
    // the exact player first, while the original approval is still current.
    // A toggle would start a paused track. Never forward local guards to the site.
    const ending=(id==='song.done'||id==='song.clear') && (tracked||!!paired||arg?.finishCheck!==undefined);
    let holdPlayer=false;
    writing=true;
    try{
      if(mustLook){
        const seen=await lookUp(send,q,scope,saved);
        if(seen==='happened'){
          uncertain.delete(key);
          if(paired){++sequence;paired.at=-1;SITE.checked=0;}
          return {ok:true,confirmed:true,looked:true,note:'The website had done it already. Nothing was sent again.',
            result:{action:q.body.action,submission_id:q.body.submission_id,...(q.body.action==='play_now'?{state:{current_submission_id:q.body.submission_id}}:{})}};
        }
        if(arg?.lookOnly)return {ok:false,unknown:true,...(seen==='not yet'?{looked:seen}:{}),note:''};
        if(seen!=='not yet')return {ok:false,needs:true,unknown:true,note:'Check the previous action in Site console. No repeat sent.'};
        // The same press again, under its first request id: the website answers a repeat of it without doing it twice.
        if(payload(q)!==saved.body)return {ok:false,needs:true,unknown:true,note:'Check the previous action in Site console. No repeat sent.'};
        q.body.request_id=saved.request;
      }
      let stillCurrent, requireIdle=false;
      if(ending){
        const check=arg?.finishCheck, review=link();
        stillCurrent=()=>tracked && typeof check==='function' && check(requireIdle)===true &&
          !preview() && SITE.on && review===link() && (!paired||paired.scope===scope);
        const changed={ok:false,note:'The review changed. Check the current song before finishing.'};
        if(!stillCurrent())return changed;
        if(playerPending)return {ok:false,note:'Wait for the current player action before finishing.'};
        playerPending=holdPlayer=true;
        const result=await Promise.resolve().then(()=>stillCurrent()?review?.transport?.('pause',q.body.submission_id):null).catch(()=>null);
        if(!stillCurrent())return changed;
        const stopped=result?.ok===true&&result.confirmed===true&&result.result==='paused';
        // A staged item can be cleared without ever opening a local player.
        // A playing or uncertain signal always requires a verified pause.
        const inactive=arg.playing===false&&result?.ok===false&&['unavailable','missing'].includes(result.result);
        requireIdle=inactive;
        if(!stopped&&!inactive)return {ok:false,needs:true,pause:true,note:'Check the selected song and pause it in Site console before finishing. Nothing was sent.'};
      }
      let changed=false;
      const reply=await Promise.resolve().then(()=>{
        if(limited(id)||ending&&!stillCurrent()){changed=true;return null;}
        return send(q);
      }).catch(()=>null);
      if(changed)return {ok:false,note:'The review changed. Check the title and try again.'};
      const v=read(reply);
      if(v.off){SITE.on=false;SITE.issue=readIssue(404);SITE.why='endpoint answered 404';}
      const result=receipt(q,v,arg?.prior,arg?.mediaType);
      if(['queue.play','song.done','song.clear','queue.skip'].includes(id) && paired){
        ++sequence;paired.at=-1;SITE.checked=0;
      }
      if(tracked){
        if(result.unknown)uncertain.set(key,{body:payload(q),request:q.body.request_id,rev:q.body.revision??0});
        else if(result.confirmed||result.code==='not_found')uncertain.delete(key);
        if(uncertain.size>128)uncertain.delete(uncertain.keys().next().value);
      }
      return result;
    }finally{if(holdPlayer)playerPending=false;writing=false;}
  };
  const viaSite=(endpoint,id)=>({site:true,wired:false,endpoint,via:'site link',run:site(id)});
  // App-only helpers for the Review board v2. None of them reaches the website.
  const local=async()=>({ok:true,note:''});
  const find=sel=>{try{return document.querySelector(sel);}catch{return null;}};
  const deskKey=(sel,said)=>async()=>{
    if(preview())return sample;
    const key=find(sel);
    if(!key||key.disabled)return {ok:false,note:'That desk key is not ready yet. Open Performance once, then try again.'};
    key.click();
    return {ok:true,note:said};
  };
  const pad=async id=>{
    if(preview())return sample;
    if(typeof id!=='string'||!/^[a-z0-9-]{1,40}$/.test(id))return {ok:false,note:'Unknown sound.'};
    const key=find('.mx-audio .mx-cart [data-play="'+id+'"]');
    if(!key||key.disabled)return {ok:false,note:'That sound is not on the current bank.'};
    const mixer=find('.mx-audio')?.rvPadMixer;
    if(!mixer)return {ok:false,note:'The performance mixer is not ready.'};
    return mixer.play(id);
  };
  const stopPad=async()=>{
    if(preview())return sample;
    const mixer=find('.mx-audio')?.rvPadMixer;
    if(!mixer)return {ok:false,note:'The performance mixer is not ready.'};
    return mixer.stop();
  };
  const nextBank=async()=>{
    if(preview())return sample;
    const keys=[...(document.querySelectorAll?.('.mx-audio [data-fx]')||[])];
    if(!keys.length)return {ok:false,note:'The sound pads load with the Performance desk.'};
    const at=keys.findIndex(k=>k.getAttribute('aria-pressed')==='true');
    keys[(at+1)%keys.length].click();
    return {ok:true,note:''};
  };
  const padVolume=async v=>{
    if(preview())return sample;
    const slider=find('[data-volume="sfx"]');
    if(!slider||!Number.isFinite(v))return {ok:false,note:'The sound volume lives on the Performance desk.'};
    slider.value=String(Math.max(0,Math.min(100,v)));
    slider.dispatchEvent(new Event('input',{bubbles:true}));
    return {ok:true,note:''};
  };
  const tray=name=>async()=>{
    const go=find('#rdLive nav [data-do=perform]');
    if(!go)return {ok:false,note:'The Performance desk is not ready yet.'};
    go.click();
    if(name)find('[data-shelf="'+name+'"]')?.click();
    return {ok:true,note:name?'Performance desk: '+name+'. Review keeps your song, clock and draft.':'Performance desk. Review keeps your song, clock and draft.'};
  };
  const ACTIONS={
    'player.seek':{label:'Seek',wired:true,via:'console player',run:player('seek')},
    'player.volume':{label:'Player volume',wired:true,via:'console player',run:player('volume')},
    'player.toggle':{label:'Play / Pause',wired:true,via:'console player',run:player('toggle')},
    'player.back10':{label:'Back 10 s',wired:true,via:'console player',run:player('back10')},
    'player.fwd10':{label:'Forward 10 s',wired:true,via:'console player',run:player('fwd10')},
    'rollcall.start':{label:'Roll call',wired:true,via:'live-link-rollcall-start',run:rollcall},
    // ---- Needs site link (labels are the website console's own) ----
    'queue.play':{label:'Play',...viaSite('live-link-review-action play_now','queue.play')},
    'queue.skip':{label:'Skip',...viaSite('live-link-review-action skip','queue.skip')},
    'song.done':{label:'Done',...viaSite('live-link-review-action done','song.done')},
    'song.clear':{label:'Clear',...viaSite('live-link-review-action clear','song.clear')},
    'review.save':{label:'Save report card',...viaSite('live-link-review-submit reviewed','review.save')},
    'review.award':{label:'Award badge & show verdict',...viaSite('live-link-review-submit awarded','review.award')},
    'review.pass':{label:'Pass & show verdict',...viaSite('live-link-review-submit passed','review.pass')},
    'review.verdict':{label:'Verdict',...viaSite('live-link-review-verdict','review.verdict')},
    'buzzer.press':{label:'Golden Buzzer',...viaSite('live-link-review-action golden_buzzer','buzzer.press')},
    'hype.target':{label:'Route hype here',...viaSite('live-link-review-action hype_target','hype.target')},
    'rollcall.stop':{label:'End roll call',...needs('live-link-rollcall-end (host stop)')},
    // ---- Review board v2 (GPT's Studio-31 concept). Owner of each operation: see CONTROL-MAP.md ----
    // App-only, on this PC: the draft report card. Nothing leaves the app; the board keeps the draft itself.
    'draft.grade':{label:'Grade (draft)',wired:true,via:'this PC only',run:local},
    'draft.setAll':{label:'Set all (draft)',wired:true,via:'this PC only',run:local},
    'draft.tag':{label:'Song tag (draft)',wired:true,via:'this PC only',run:local},
    'draft.feedback':{label:'Artist feedback (draft)',wired:true,via:'this PC only',run:local},
    'draft.verdict':{label:'Verdict pick (draft)',wired:true,via:'this PC only',run:local},
    'draft.mark':{label:'Mark',wired:true,via:'this PC only',run:local},
    'draft.log':{label:'Review log (drafts)',wired:true,via:'this PC only',run:local},
    // The desk's own sound pads (desk-instruments.js): the board presses the SAME pad, stop key and volume the host has.
    'sfx.play':{label:'Sound pad',wired:true,via:'desk sound pads',run:pad},
    'sfx.stop':{label:'Stop sounds',wired:true,via:'desk sound pads',run:stopPad},
    'sfx.bank':{label:'Next sound bank',wired:true,via:'desk sound pads',run:nextBank},
    'sfx.volume':{label:'Sound volume',wired:true,via:'desk sound pads',run:padVolume},
    // The existing stage keys and trays of the Performance desk.
    'stage.mochi':{label:'Mochi',wired:true,via:'desk key',run:deskKey('#rdTestMochi,[data-testmochi=add]','Practice Mochi requested.')},
    'stage.worlds':{label:'Worlds',wired:true,via:'desk tray',run:tray('worlds')},
    'stage.effects':{label:'Effects',wired:true,via:'desk tray',run:tray('')},
    // The one labelled route to the official console (private-review-pane.js, his own sign-in).
    'console.open':{label:'Site console',wired:true,via:'in-app console',run:async()=>({ok:true,note:'Site console: the official host console, inside LIVE Link.'})},
    // 19 Dec playtest: Bring live while the play_now endpoint is not live. Opens the console and lights THAT song's own
    // Play key there (private-media-edge.js, read-only ring). The host presses it: the site's own write. Never a click here.
    'queue.spot':{label:'Bring live in the Site console',wired:true,via:'in-app console',run:async arg=>{
      if(preview())return sample;
      const title=typeof arg?.title==='string'?arg.title.trim().slice(0,140):'';
      if(!title)return {ok:false,note:'Pick a song first.'};
      const api=link();
      if(!api?.spot)return {ok:true,handoff:true,note:'In the Site console, press Play on "'+title+'". (This app build cannot light the key for you.)'};
      const v=await Promise.resolve(api.spot(title,arg?.id)).catch(()=>null);
      return {ok:true,handoff:true,lit:!!v?.ok,note:v?.ok?'Site console: check the title and press Play on "'+title+'". The site plays it.':'In the Site console, press Play on "'+title+'". '+(v?.note||'')};
    }},
    // Dec 26: Bring it live, all from the desk. The site's own Play key of this exact song is pressed once.
    'queue.stage':{label:'Bring live',wired:true,via:'in-app console',run:async arg=>{
      const api=link();
      if(preview()||!api?.stage)return {ok:false,result:'none'};
      return await Promise.resolve(api.stage(arg?.id)).catch(()=>null)||{ok:false,result:'silent'};
    }},
    // 19 Dec playtest: the song PRESENTATION on stage (GPT Studio-31 'intro' card, js/v9/review-moments.js). Present = the
    // song on air now, from the real feed; the stage refuses it when no fresh song is on air. Auto = one per new song.
    'stage.present':{label:'Present song',wired:true,via:'desk key',run:async()=>{
      if(preview())return sample;
      const v=window.__vt;
      if(!v?.v8Cmd||!v.live?.on)return {ok:false,note:'Start the portrait first. The song banner plays on the portrait.'};
      const requestAt=Date.now();
      if(v.v8Cmd({action:'review-card',kind:'present',at:requestAt})===false)return {ok:false,note:'Could not reach the portrait.'};
      return {ok:true,requestAt,note:'Banner requested. Waiting for the portrait to show the current website song.'};
    }},
    'stage.presentAuto':{label:'Auto song banner',wired:true,via:'desk key',run:async on=>{
      if(preview())return sample;
      const v=window.__vt;
      if(!v?.v8Cmd||!v.live?.on)return {ok:false,note:''};
      v.v8Cmd({action:'review-card',kind:'auto',on:on!==false,at:Date.now()});
      v.sendAvatar?.(); // Sticky state for portrait reloads.
      return {ok:true,note:''};
    }},
    // 19 Dec playtest "where do I start the show": the desk's real countdown key (#showStart, vtuber.js wireShow): the card
    // covers the host, at zero the opening plays. Pressed again while it runs = stop. Works over every host (v9-show-any).
    'show.start':{label:'Start show',wired:true,via:'desk key',run:async()=>{
      if(preview())return sample;
      const key=find('#showStart');
      const needsPicture=typeof location!=='undefined'&&location.host==='127.0.0.1:8797';
      if(!key||key.disabled||(needsPicture&&!window.__vt?.live?.on))return {ok:false,note:'Start the portrait first, then press Opening.'};
      const stop=/stop/i.test(key.textContent||'');key.click();
      return {ok:true,note:stop?'Countdown stopped.':needsPicture?'Countdown requested. Check the audience picture. Streaming stays under your control.':'Countdown on stage. The opening plays at zero. Streaming stays under your control.'};
    }},
    // Needs site link: owner = the website console until these endpoints exist (SITE-ENDPOINTS-BRIEF + ADDENDUM).
    'queue.cue':{label:'Cue (private listen)',...needs('live-link-review-cue (addendum 1)')},
    'crate.open':{label:'Spotlight Crate',...needs('live-link-review-crate list (addendum 3)')},
    'crate.pull':{label:'Pull from the Crate',...needs('live-link-review-crate pull (addendum 3)')},
    'song.info':{label:'Song info',...needs('live-link-review-queue detail (addendum 5)')},
    'song.video':{label:'Video player',...needs('live-link-review-queue media (addendum 10)')},
    'artist.greet':{label:'Greet artist',wired:true,via:'desk key',run:()=>ACTIONS['stage.present'].run()},
    // The paired website result owns the reveal. Never echo a private
    // draft or send a second role-play grade from the legacy review strip.
    'stage.reveal':{label:'Check last grade card',wired:true,via:'desk key',run:async()=>{
      if(preview())return sample;
      const receipt=window.RVCardDesk?.view?.()?.receipt;
      if(receipt&&['award','pass'].includes(receipt.kind))
        return {ok:true,note:'The portrait recently drew a website result. No second reveal sent.'};
      return {ok:false,note:'No recent result on the portrait. Confirm the review on the site and check Audience cards.'};
    }},
    'stage.voices':{label:'Mochi voices',wired:true,via:'desk key',run:deskKey('#mxStartVoicesCrowd','Mochi voices toggled.')},
    'review.top40':{label:'Top 40 + host grade',...needs('site console only: Lovable left rank out (admin-only notification path)')},
  };
  const live=a=>a.site?SITE.on:a.wired;
  const list=()=>Object.entries(ACTIONS).map(([id,a])=>({id,label:a.label,wired:!limited(id)&&live(a),...(limited(id)?{restricted:true}:{}),site:!!a.site,via:a.via||'',endpoint:a.endpoint||''}));
  async function run(id,arg){
    const a=Object.hasOwn(ACTIONS,id)?ACTIONS[id]:null;
    if(!a)return {ok:false,note:'Unknown control.'};
    if(limited(id))return {ok:false,restricted:true,note:trialNote};
    if(SITE.rehearsal&&a.site&&!SITE.on)return {ok:false,restricted:true,note:'Rehearsal paused. Refresh the paired queue.'};
    if(!live(a))return {ok:false,needs:true,note:NEED+': "'+a.label+'" is done in the console beside this board tonight.'};
    try{return await a.run(arg);}catch{return {ok:false,note:'That did not go through. Nothing was changed.'};}
  }
  return Object.freeze({list,run,NEED,build,read,probe,catalogName,inspectReview,pairedQueue,resetQueue,site:()=>({on:SITE.on,why:SITE.why,...(SITE.rehearsal?{review_scope:LIMITED}:{}),...(SITE.issue?{issue:SITE.issue}:{})})});
})();
