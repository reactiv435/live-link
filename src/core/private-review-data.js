'use strict';

// Read-only projection of the site's public OBS data. The isolated review
// browser does not contribute cookies, web storage or authorization. Calls
// take no free-form host, query, credential, media URL or verdict input.
const {coverOf, gradeWord, playbackOf, stageSelection, createStampClock, rehearsing} = require('./show-feed');
const {coverHosts} = require('./pictures');
const audio = require('./private-review-wave');
// Off switch: false = the song leaves the desk as soon as the website does not answer, as before.
const KEEP_LAST = true;
const {createMochiCues} = require('./private-mochi-cues');
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const label = (value, limit) => {
  if (typeof value !== 'string') return '';
  const s = value.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g,' ').replace(/\s+/g,' ').trim();
  return /(?:https?:\/\/|www\.|\S+@\S+\.\S+|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b)/i.test(s) ? '' : Array.from(s).slice(0,limit).join('');
};
function empty(state = 'unavailable', note = 'Pair this computer with a host account.') {
  return {state, note, song:null, queue:[], total:null, queueReady:false, at:Date.now(), streamLive:null,
    mochi:[],betweenSongs:null,playerPlaying:null,pairedHost:null};
}

// Mirrors src/lib/liveQueueOrdering.ts (sortQueueByBoostPriority). The website
// performs all paid ordering, edits and activation. Never return a money amount.
function tier(row) {
  return row.skip_tier === 'play_now' ? 0 : row.skip_tier === 'next_up' ? 1 :
    row.skip_tier === 'priority' ? 2 : row.queue_position != null ? 3 :
    row.is_priority ? 4 : row.donation_amount > 0 ? 5 : 6;
}
// A manual position affects ordering. It doesn't document any purchase.
// Preserve the original tier spelling for old desks. The visible priority
// uses the website's SubmissionQueueManager labels.
function queueLabels(row) {
  const boost=row.skip_tier==='play_now'?'Play now':row.skip_tier==='next_up'?'Next up':
    row.skip_tier==='priority'||row.is_priority===true?'Priority':'';
  const priority=boost==='Play now'?'My Moment':boost==='Next up'?'Next Up':boost;
  return {boost,priority,status:row.status};
}
const order = n => Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
const QUEUE_SHOWN = 60, DETAIL_CHUNK = 20;
const compare = (a,b) => tier(a)-tier(b) || order(a.queue_position)-order(b.queue_position) ||
  order(a.host_order)-order(b.host_order) || (b.donation_amount || 0)-(a.donation_amount || 0) ||
  Date.parse(a.created_at)-Date.parse(b.created_at);

async function limited(res, max) {
  if (!res.ok || res.redirected || Number(res.headers.get('content-length')) > max) {
    await res.body?.cancel();
    throw new Error('unavailable');
  }
  const chunks = [];
  let length = 0;
  for await (const bytes of res.body) {
    length += bytes.length;
    if (length > max) throw new Error('response too large');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, length);
}
const MATCHERS = {
  'image/png': b => b.subarray(0,8).toString('hex') === '89504e470d0a1a0a',
  'image/jpeg': b => b.subarray(0,3).toString('hex') === 'ffd8ff',
  'image/webp': b => b.subarray(0,4).toString() === 'RIFF' && b.subarray(8,12).toString() === 'WEBP',
};
// The address the website's own song card plays (NowLivePanel): the first sound attachment, else a link that is not a
// film. Here it is only compared with the player on that page. What this app fetches itself keeps the stricter rule of audio.source.
function playerFile(row) {
  if (row?.type !== 'song') return;
  const files = Array.isArray(row.attachment_urls) ? row.attachment_urls : [];
  const address = files.find(a => typeof a === 'string' && /\.(mp3|wav|ogg|m4a|flac|aac)(\?|$)/i.test(a)) ??
    (/\.(mp4|mov|webm|avi|mkv)(\?|$)/i.test(row.media_url) ? null : row.media_url);
  try { const u = new URL(address); return u.protocol==='https:' && u.href.length<2048 ? u.href : undefined; } catch { return; }
}
function createReviewData({hostId, apiBase, apiKey, siteOffset = () => 0, now = Date.now, fetch = globalThis.fetch, decodeWaveform, mochiSession=()=>null}) {
  const cues=createMochiCues({now,session:mochiSession});
  const origin = new URL(apiBase).origin;
  const hosts = coverHosts(apiBase);
  const disabled = !hosts.length || !apiKey || !fetch;
  const headers = {accept:'application/json', apikey:apiKey};
  if (!apiKey?.startsWith('sb_publishable_')) headers.authorization = 'Bearer ' + apiKey;
  let scope, epoch = 0, inFlight, cached, queueRevision = 0, nextRead = 0, readQueueAt = 0;
  let pending = null, details = new Map(), images = new Map(), thumbs = new Map();
  let lifetime = new AbortController();
  let wave = null, clockProbe = null, playerNote = null, last = null;
  const links = new Map();
  const stampClock = createStampClock();
  let liveSeenAt = NaN;

  function stopWave() {
    wave?.controller.abort();
    wave = null;
  }

  function reset() {
    cues.reset();
    stampClock.reset();
    liveSeenAt = NaN;
    stopWave();
    clockProbe=playerNote=last=null;links.clear();
    lifetime.abort();
    lifetime = new AbortController();
    epoch++;
    scope = cached = inFlight = pending = null;
    queueRevision = nextRead = readQueueAt = 0;
    details.clear(); images.clear(); thumbs.clear();
  }
  function current(id, generation) {
    return generation === epoch && id === hostId() && id === scope;
  }
  // NowLivePanel updates the public OBS clock every two seconds. Some hosts
  // get a null active_submission_id. Never invent an identity for that row.
  // The desk may show its clock only after two fresh, coherent positions and
  // an independently decoded match against the one current song. This result
  // must never be forwarded to the portrait, votes, grades or awards.
  function observeClock(key,started,live,offset) {
    const prior=clockProbe;
    clockProbe=null;
    if (!key || !Number.isFinite(started) || live?.active_submission_id!==null ||
        live.is_live!==true || live.is_playing!==true) return null;
    const pos=live.playback_position,dur=live.playback_duration,stamp=Date.parse(live.updated_at);
    const local=now(),age=local+offset-stamp;
    if (![pos,dur,stamp,age].every(Number.isFinite) || age < -500 || age>=5000 ||
        stamp<=started || pos<0 || pos>=dur || dur>600 || pos>(stamp-started)/1000+.6) return null;
    const same=prior?.key===key && prior.started===started && Math.abs(prior.dur-dur)<=.05;
    const old=cached?.song;
    const changed=old && (old.id!==key || old.started!==started);
    // Two equally long mixes can overlap during a handoff. Demand a reset
    // (or a clear rewind from the old play) before trusting that clock again.
    let barrier=same ? prior.barrier : null;
    if (changed && Math.abs((old.playback?.duration ?? wave?.duration ?? prior?.dur)-dur)<=.35)
      barrier=old.playback?.position ?? prior?.pos ?? 0;
    if (barrier!==null && (pos<=2.25 || pos+.2<barrier)) barrier=null;
    clockProbe={key,started,stamp,pos,dur,barrier};
    if (!same || barrier!==null || wave?.key!==key || wave.started!==started ||
        !Number.isFinite(wave.duration) || Math.abs(wave.duration-dur)>.35) return null;
    if (stamp===prior.stamp && pos===prior.pos) return old?.playback?.observedOnly ? old.playback : null;
    const dt=(stamp-prior.stamp)/1000,dp=pos-prior.pos;
    if (dt<.25 || dt>6 || dp<=0 || Math.abs(dp-dt)>1.1) return null;
    return {observedOnly:true,playing:true,position:pos,duration:dur,progress:pos/dur,at:Math.floor(local-Math.max(0,age))};
  }
  async function read(id, generation) {
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(6500)]);
    const host = 'host_id=eq.'+id;
    const get = async (path,cue=false) => {
      if (!current(id,generation)) throw new Error('closed');
      const response = await fetch(origin + '/rest/v1/' + path, {
        method:'GET', credentials:'omit', redirect:'error', headers,
        signal:cue?AbortSignal.any([signal,AbortSignal.timeout(1400)]):signal
      });
      const rows = JSON.parse((await limited(response, cue?16384:1024*1024)).toString('utf8'));
      if (!Array.isArray(rows) || !rows.every(row => row && typeof row === 'object')) throw new Error('bad response');
      return rows;
    };
    // Never reuse a previous host, or confuse an unavailable queue with zero.
    const [active, status] = await Promise.all([
      get('active_projects?select=submission_id,host_id,activated_at,is_hype_target,id&'+host+
        '&order=is_hype_target.desc,activated_at.asc&limit=100'),
      get('stream_status?select=host_id,is_live,active_submission_id,is_playing,playback_position,playback_duration,updated_at&'+host+'&limit=1').catch(()=>[]),
    ]);
    if (!current(id,generation)) return empty();
    const projects = active.filter(row => row.host_id === id && uuid(row.submission_id));
    const at = now(), offset = Number(siteOffset()) || 0;
    // said = the website's own word. live = what the desk shows: a song started before Go live is on stage too. Viewers'
    // cheers, attendance and awards keep to said, so nothing is credited outside a live show.
    const said = stampClock.read(status.find(row => row.host_id === id), at + offset, id);
    if (said?.is_live === true) liveSeenAt = at + offset;
    const rehearsal = rehearsing(projects, said, at + offset, liveSeenAt);
    const live = rehearsal ? {...said, is_live:true} : said;
    const streamLive = typeof live?.is_live === 'boolean' ? live.is_live : null;
    playerNote = {playing:live?.is_playing===true, at:Date.parse(live?.updated_at)-offset, position:live?.playback_position, duration:live?.playback_duration};
    const player = uuid(live?.active_submission_id) && playbackOf(live,live.active_submission_id,at,offset);
    const stage = stageSelection(projects,live,at,offset);
    if (stage.conflict) {
      // Keep the verified player ID as a diagnostic only. No desk writes,
      // transport, artwork, applause or portrait events derive from this.
      cues.reset(); pending=null; readQueueAt=0; images.clear(); thumbs.clear();
      return {...empty('conflict','Check the active tracks in the Site console.'), at, streamLive,
        song:{id:stage.row?.submission_id || null,started:null,stage:'conflict',playback:null,grade:null}};
    }
    const chosen = stage.row;
    // A fresh, exact player may lead the active-project update by a poll.
    const target = chosen?.submission_id || (player?.playing ? live.active_submission_id : null);
    const activeIds = new Set(projects.map(row=>row.submission_id));
    if (target) activeIds.add(target);
    const changed = cached?.song?.id !== (target || undefined);
    const refreshQueue = changed || at >= readQueueAt;
    const decodedDuration=wave && wave.key===target && wave.started===Date.parse(chosen?.activated_at) ?
      wave.duration:null;
    const crowd = cues.observe({host:id,live:said,active,projects,prior:cached?.song,offset,decodedDuration,read:path=>get(path,true)})
      .catch(()=>null);
    const [entries, grades] = await Promise.all([
      refreshQueue ? get('submissions?select=id,host_id,status,skip_tier,queue_position,host_order,is_priority,donation_amount,created_at&'+host+
        '&status=in.(pending,accepted)&order=queue_position.asc.nullslast,is_priority.desc,donation_amount.desc.nullslast,created_at.asc&limit=1000')
        .catch(()=>null) : pending,
      chosen ? get('ranking_board?select=host_id,submission_id,host_grade,reviewed_at&'+host+
        '&submission_id=eq.'+target+'&order=reviewed_at.desc.nullslast&limit=5').catch(()=>[]) : [],
    ]);
    if (!current(id,generation)) return empty();
    if (refreshQueue) {
      // A full PostgREST page may be truncated. Don't display a false count
      // or a misleading paid order when only part of the queue is available.
      pending = entries && entries.length < 1000 ? entries.filter(row =>
        row.host_id === id && uuid(row.id) && ['pending','accepted'].includes(row.status)).sort(compare) : null;
      if (pending && new Set(pending.map(row=>row.id.toLowerCase())).size!==pending.length) pending=null;
      readQueueAt = at + (pending ? 10000 : 30000);
    }
    const waiting = (pending || []).filter(row=>!activeIds.has(row.id));
    // 19 Dec playtest: the desk shows the WHOLE waiting queue (was the first 3 only). Same public read, paged in
    // chunks of DETAIL_CHUNK ids, capped at QUEUE_SHOWN rows; total still counts every waiting song.
    const next = waiting.slice(0,QUEUE_SHOWN);
    const ids = new Set([target,...next.map(row => row.id)].filter(Boolean));
    const missing = [...ids].filter(key => !details.has(key) || details.get(key).until < at);
    for (let from = 0; from < missing.length; from += DETAIL_CHUNK) {
      const part = missing.slice(from, from + DETAIL_CHUNK);
      const records = await get('submissions_public?select=id,title,artist_name_override,album_artwork_url,attachment_urls,type,user_id&id=in.('+
        part.join(',')+')&limit='+part.length).catch(()=>[]);
      const selected = records.filter(row => part.includes(row.id));
      const users = [...new Set(selected.filter(row => !label(row.artist_name_override,72) && uuid(row.user_id)).map(row=>row.user_id))];
      const profiles = users.length ? await get('profiles?select=user_id,artist_name,display_name&user_id=in.('+users.join(',')+')&limit='+users.length).catch(()=>[]) : [];
      if (!current(id,generation)) return empty();
      for (const row of selected) {
        const profile = users.includes(row.user_id) && profiles.find(u=>u.user_id===row.user_id);
        const cover = coverOf(row,hosts);
        const data = {id:row.id, title:label(row.title,140), type:label(row.type,24),
          artist:label(row.artist_name_override,72) || label(profile?.artist_name,72) || label(profile?.display_name,72),
          // The name the picture may show. Never the account name: that can be a person's full name. Empty = none.
          stageArtist:label(row.artist_name_override,72) || label(profile?.artist_name,72),
          cover:cover && new URL(cover).origin === origin &&
            /^\/storage\/v1\/(?:object|render\/image)\/public\//i.test(new URL(cover).pathname) ? cover : null};
        // The song's file stays beside the row, never in it: a reading goes to the desk.
        details.set(row.id,{data, until:at+45000, file:playerFile(row)});
      }
    }
    if (!current(id,generation)) return empty();
    for (const key of details.keys()) if (!ids.has(key)) details.delete(key);
    images = new Map([...details].filter(([,r])=>r.data.cover).map(([key,r])=>[key,r.data.cover]));
    for (const url of thumbs.keys()) if (![...images.values()].includes(url)) thumbs.delete(url);
    const started = Date.parse(chosen?.activated_at);
    // The most recent same-host, same-submission record wins, including a
    // cleared verdict. Never resurrect a previous airing or a retired word.
    const verdict = grades.filter(row => row.host_id === id && row.submission_id === target &&
      Date.parse(row.reviewed_at) >= started && Date.parse(row.reviewed_at) <= at + offset + 1500)
      .sort((a,b)=>Date.parse(b.reviewed_at)-Date.parse(a.reviewed_at))[0];
    let song = null;
    const candidate=projects.length===1 && details.get(target)?.data.type==='song' ? target : null;
    const observed=observeClock(candidate,started,live,offset);
    if (target && details.has(target)) {
      const playback = playbackOf(live,target,now(),offset,started) || observed;
      if (playback) {
        playback.position = playback.progress == null ? null : live.playback_position;
        playback.duration = playback.progress == null ? null : live.playback_duration;
      }
      song = {...details.get(target).data,
        ...(uuid(chosen?.id) ? {projectId:chosen.id} : {}), grade:gradeWord(verdict?.host_grade), playback,
        stage:playback && !playback.observedOnly ? (playback.playing?'playing':'paused') : 'selected',
        started:Number.isFinite(started) ? started : null,
        reviewedAt:gradeWord(verdict?.host_grade) ? Date.parse(verdict.reviewed_at) : null};
    }
    // Reserve every waiting position, including failed or expired detail reads.
    // A fully unreadable list can still fall back to the paired site response.
    const readyDetail=row=>details.get(row.id)?.until>=at;
    const queueReady = Boolean(pending && (!next.length || next.some(readyDetail)));
    const queue = queueReady ? next.map(row=>({
      ...(readyDetail(row)?details.get(row.id).data:{id:row.id,title:'',artist:'',type:'',cover:null}),
      ...queueLabels(row)
    })) : [];
    const signals = cues.view(await crowd);
    // The player may explicitly say music is still running even when no
    // submission has been selected for the desk. Don't infer a song ID or
    // a time from this. Allow for the 2.5 s snapshot cache before expiry.
    const playerAge=now()+offset-Date.parse(live?.updated_at);
    const playerPlaying=streamLive===true && typeof live?.is_playing==='boolean' &&
      playerAge>=-1000 && playerAge<12000 ? live.is_playing : null;
    return {state:target && !song ? 'offline' : song || queueReady ? 'ready' : 'waiting',
      at:now(), streamLive, song, queue, total:queueReady ? waiting.length : null, queueReady,playerPlaying,...(rehearsal?{rehearsal:true}:{}),...signals,
      note:target && !song ? 'See Live for the current track.' : !queueReady ? 'See the site for the full queue.' : ''};
  }
  // Coalesce movement hints until the next ordinary snapshot. Never
  // replace the player, artwork, drafts or an active transport operation.
  function queueChanged() {
    ++queueRevision;
    readQueueAt = 0;
  }
  async function snapshot() {
    const id = hostId();
    if (scope !== id) { reset(); scope = id; }
    if (disabled || !uuid(id)) return empty();
    if (inFlight) return inFlight;
    if (cached && now() < nextRead) return {...cached,...cues.view(cached)};
    const generation = epoch;
    const waiting = async () => {
      const revision = queueRevision;
      let value = await read(id,generation);
      // A read that began before the move may have overwritten the expiry.
      // Recheck only once even while viewer batches continue to arrive.
      if (current(id,generation) && revision !== queueRevision) {
        readQueueAt = 0;
        const retry = queueRevision;
        value = await read(id,generation);
        if (current(id,generation) && retry !== queueRevision) {
          readQueueAt = 0;
          return {...value,queueReady:false,queue:[],total:null,queueRevision};
        }
      }
      return queueRevision ? {...value,queueRevision} : value;
    };
    let silent = false;
    inFlight = waiting().catch(() => { silent = true; return empty('offline','Could not refresh the site.'); }).then(value => {
      if (!current(id,generation)) return empty();
      // The website is silent, the song in its panel is not. The last song it named stays known for ten minutes, for the
      // desk's Pause and volume. It is no song on stage: state and song stay as they were. Any answer replaces it.
      if (!silent) last = value.state==='ready' && value.song ? {song:value.song, at:value.at} : null;
      else {
        playerNote = null;
        if (KEEP_LAST && last && now()-last.at<600000) value.kept = last.song;
      }
      nextRead = now() + (value.state === 'offline' ? 10000 : 2500);
      // A waveform already measured stays with the song. One still loading, or failed, is asked for again later.
      const same = value.state==='ready' ? value.song : wave?.duration && value.kept;
      if (wave && (!same || same.id !== wave.key || same.started !== wave.started)) stopWave();
      if (value.state!=='ready' || !value.song) clockProbe=null;
      if (value.state==='offline' || value.state==='unavailable') {
        cues.reset();
        value.mochi=[]; value.betweenSongs=null; value.playerPlaying=null;
      }
      cached = value;
      return value;
    }).finally(() => { if (generation === epoch) inFlight = null; });
    return inFlight;
  }
  async function artwork(key) {
    const id = scope, generation = epoch;
    const url = images.get(key);
    if (!url || !current(id,generation)) return null;
    if (!thumbs.has(url)) {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(5000)]);
      thumbs.set(url, Promise.resolve().then(async () => {
        const response = await fetch(url, {method:'GET',redirect:'error',credentials:'omit',signal});
        const type = response.headers.get('content-type')?.toLowerCase().split(';')[0];
        if (!Object.hasOwn(MATCHERS,type)) { await response.body?.cancel(); return null; }
        const bytes = await limited(response, 3 * 1024 * 1024);
        return MATCHERS[type](bytes) ? 'data:' + type + ';base64,' + bytes.toString('base64') : null;
      }).catch(()=>null));
    }
    const result = await thumbs.get(url);
    return current(id,generation) && images.get(key) === url ? result : null;
  }
  async function analyze(job,accepted) {
    const {key,controller} = job;
    const signal = AbortSignal.any([controller.signal,lifetime.signal,AbortSignal.timeout(18000)]);
    // Request media metadata only for the selected, paired host's current
    // song and only when the local desk wants its waveform. Never forward
    // credentials to storage or return the link/bytes across the UI bridge.
    const response = await fetch(origin+'/rest/v1/submissions_public?select=id,type,attachment_urls,media_url&id=eq.'+key+'&limit=1',
      {method:'GET',credentials:'omit',redirect:'error',signal,headers});
    const rows = JSON.parse((await limited(response,256*1024)).toString('utf8'));
    const track = Array.isArray(rows) && rows.find(row=>row?.id===key);
    const src = audio.source(track,origin);
    if (!src || !accepted() || signal.aborted) return null;
    const file = await fetch(src.address,{method:'GET',credentials:'omit',redirect:'error',signal});
    const type = file.headers.get('content-type')?.toLowerCase().split(';')[0].trim();
    if (!accepted() || (type!=='application/octet-stream' && !audio.formats[src.ext].includes(type))) {
      await file.body?.cancel();
      return null;
    }
    const bytes = await limited(file,40*1024*1024);
    if (!accepted() || signal.aborted || !audio.checkAudio(src.ext,type,bytes)) return null;
    const result = await decodeWaveform({bytes,mime:audio.formats[src.ext][0],signal});
    const measured=accepted() && !signal.aborted ? audio.project(key,result,cached.song.playback?.duration) : null;
    if (measured) job.duration=measured.duration;
    return measured;
  }
  async function waveform(key) {
    const id = scope, generation = epoch, started = cached?.song?.started;
    const valid = ()=>current(id,generation) && cached?.state==='ready' && now()-cached.at<15000 &&
      cached.song?.id===key && cached.song?.started===started && cached.song?.type==='song';
    if (!decodeWaveform || !uuid(key) || !valid()) return null;
    if (!wave) {
      const job = wave = {key,started,controller:new AbortController()};
      job.promise = analyze(job,()=>wave===job && valid()).catch(()=>null);
    }
    const job = wave;
    const result = await job.promise;
    return wave===job && valid() && result ? audio.project(key,result,cached.song.playback?.duration) : null;
  }
  // A song without a sound attachment keeps its file in the other field. That one is asked for the song on stage alone,
  // never for the whole queue, and only once.
  async function findFile(key) {
    const row = details.get(key), id = scope;
    if (!row || row.data.type!=='song' || row.file || links.has(key)) return;
    links.set(key,undefined);
    try {
      const response = await fetch(origin+'/rest/v1/submissions_public?select=id,type,attachment_urls,media_url&id=eq.'+key+'&limit=1',
        {method:'GET',credentials:'omit',redirect:'error',headers,signal:AbortSignal.any([lifetime.signal,AbortSignal.timeout(2500)])});
      const rows = JSON.parse((await limited(response,256*1024)).toString('utf8'));
      if (scope===id) links.set(key,playerFile(rows.find(r=>r?.id===key)));
    } catch { if (scope===id) links.delete(key); }
  }
  // For the helper inside the website panel only: the file of the one song on stage, to find its player.
  function songFile(key) {
    const song = cached?.state==='ready' ? cached.song : cached?.kept;
    return scope===hostId() && song?.id===key && song.type==='song' ? details.get(key)?.file || links.get(key) : undefined;
  }
  return {snapshot,artwork,waveform,queueChanged,reset,songFile,findFile,playerNote:()=>scope===hostId()?playerNote:null,mediaEnd:cues.mediaEnd};
}

module.exports = {createReviewData, empty, QUEUE_SHOWN, DETAIL_CHUNK};
