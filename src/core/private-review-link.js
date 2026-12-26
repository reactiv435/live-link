'use strict';
const {createReviewPane,partitionFor,unavailable} = require('./private-review-pane');
const {createReviewData,empty} = require('./private-review-data');
// Off switch: false = the desk's keys work only on a website that marks its player with the song's id.
const OWN_FILE = true;
const operations = new Set(['show','place','hide','close','open','status','snapshot','artwork','waveform','transport','stream','spot','stage']);

// A label for the trusted local pairing, never an assertion of which
// account is signed into the isolated website. No browser inspection.
function pairedHost(board) {
  const text=typeof board.hostName==='string'?board.hostName.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g,' ').trim():'';
  const name=text && text.length<=80 && !/[<>@]|:\/\/|www\.|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-f]{28,}/i.test(text)?text:'';
  const user=typeof board.hostHandle==='string'?board.hostHandle.trim().replace(/^@/,''):'';
  const handle=/^[a-zA-Z0-9_][a-zA-Z0-9_.]{0,23}$/.test(user) && !user.endsWith('.') ? '@'+user : '';
  return name||handle ? {name,handle} : null;
}

// The portrait, OBS, embedded site, other frames and a second host can never
// operate the board bridge. No browser object, account data or URL input crosses
// IPC. The paired desktop is the only source for the private song observation.
function createPrivateReviewLink({context, platform, site, fetch, publish, decodeWaveform,mochiSession,observeMochi}) {
  let active = null, serial = 0;
  function reset(window) {
    if (!active || (window && window !== active.window)) return;
    const retiring = active;
    active = null;
    retiring.data.reset();
    retiring.pane.dispose();
  }
  function trusted(event,picture = false) {
    const board = context();
    if (!board?.owner || board.window?.isDestroyed() !== false) return null;
    const target = picture ? board.picture : board;
    if (!target?.session || !target.url || target.window?.isDestroyed() !== false) return null;
    const page = target.window.webContents, frame = event.senderFrame;
    if (!page || page.isDestroyed() || event.sender !== page || page.session !== target.session ||
        !frame || frame !== page.mainFrame || frame.url.split('#')[0] !== target.url ||
        page.getURL().split('#')[0] !== target.url) return null;
    return board;
  }
  function matches(request,event,picture = false) {
    if (!request || active !== request) return false;
    const board = trusted(event,picture);
    return board?.window === request.window && board.owner === request.owner && board.hostId===request.hostId;
  }
  // Selecting a track does not prove that its media clock moved. The site can
  // publish Play before the browser has buffered a single frame. Hold that
  // announcement at the bridge, for the deck and the portrait together.
  const turn=s=>s?.id?JSON.stringify([s.id,s.projectId,s.started,s.attempt]):null;
  function watchStart(p,operation,command){
    if(operation!=='transport'||!p.turn||command!=='play'&&command!=='toggle'||
        command==='toggle'&&p.playing||p.start?.pending)return null;
    return p.start={turn:p.turn,pending:true,prior:null,at:Date.now()};
  }
  function confirmClock(p,r){
    const song=r.state==='ready'?r.song:null, key=turn(song);
    p.turn=key;p.activatedAt=song?.started;
    const x=song?.playback, raw=x?.playing===true&&!x.observedOnly;
    p.playing=raw;
    const q=p.start;
    if(!q)return r;
    if(!key||key!==q.turn){p.start=null;return r;}
    if(raw&&Number.isFinite(x.position)&&Number.isFinite(x.at)&&x.position>=0&&
       Number.isFinite(x.duration)&&x.position<=x.duration){
      const old=q.prior, dt=(x.at-old?.at)/1000, dp=x.position-old?.position;
      // A retried view of the same sample, a seek or an advancing wall
      // clock alone is never proof. A later matching site player can recover.
      if(old&&x.duration===old.duration&&dt>=.04&&dt<=10&&dp>.025&&
          dp<=dt*1.6+.15&&dp>=dt*.25){
        p.start=null;return r;
      }
      if(!old||x.at>old.at)q.prior={at:x.at,position:x.position,duration:x.duration};
    }else if(!raw)q.prior=null;
    if(!q.pending&&!raw)return r;
    p.playing=false;
    return {...r,song:{...song,stage:'selected',playback:null,
      playbackCheck:q.pending?'starting':'unconfirmed'}};
  }
  // What the song's own player said wins over the website's note. That note is written every two seconds, can come from
  // another window, and on today's website it does not even name the song. x = one answer of the player, or null.
  function hear(p,r,x,song){
    p.elsewhere=false;
    if(!song||!x)return r;
    let h=p.heard;
    if(h?.turn!==p.turn)h=p.heard={turn:p.turn,on:false,moving:false,ran:false,at:0,when:0,silent:0,stuck:0,note:null,other:false};
    const on=!x.paused&&!x.ended;
    // Running is not enough, the position must move. Two answers in one breath say nothing about that.
    if(x.when>h.when&&!(on&&h.on&&x.when-h.when<250)){
      const moving=on&&(h.on?Math.abs(x.at-h.at)>.025:x.moving);
      Object.assign(h,{on,moving,ran:h.ran||moving,at:x.at,when:x.when,silent:on?0:h.silent||x.when,stuck:on&&!moving?h.stuck||x.when:0});
    }
    const named=!!song.playback&&!song.playback.observedOnly;
    // asked: only the player's own answer names this song, the website does not. press: what the desk's Play key means now.
    const clock=playing=>({playing,position:x.at,duration:x.of,progress:Math.min(1,x.at/x.of),at:x.when,...(named?{}:{asked:true})});
    const say=(more,playing)=>({...r,playerState:'ready',playerVolume:x.volume,
      playerPlaying:r.streamLive===true&&playing!==undefined?playing:r.playerPlaying,song:{...song,...more}});
    if(h.moving){p.start=null;p.playing=true;return say({stage:'playing',press:'pause',playback:clock(true)},true);}
    if(on){p.playing=true;return say({stage:'selected',playback:null,playbackCheck:x.when-h.stuck<6000?'starting':'unconfirmed'});}
    if(p.start?.pending)return {...r,playerState:'ready',playerVolume:x.volume};
    p.start=null;p.playing=false;
    // Silent here while the website's clock runs on, at the pace of time: another window plays it. A "playing" left over
    // from before a reload stands still, and moving through a paused song makes a jump.
    const note=p.data.playerNote?.(), old=h.note;
    if(note&&note.at!==old?.at){
      const dt=(note.at-old?.at)/1000, dp=note.position-old?.position;
      h.other=note.playing&&old?.playing===true&&old.at>h.silent+1000&&dt>.25&&dt<=6&&dp>0&&Math.abs(dp-dt)<=1.1;
      h.note=note;
    }
    if(h.other&&Date.now()-note?.at<12000){
      p.elsewhere=true;
      const known=Number.isFinite(note.position)&&note.duration>0&&note.position>=0&&note.position<=note.duration;
      return say({stage:'selected',playback:{observedOnly:true,playing:true,position:known?note.position:null,duration:known?note.duration:null,
        progress:known?note.position/note.duration:null,at:note.at}},true);
    }
    return say(x.ended||x.at>0||h.ran?{stage:'paused',press:'play',...(x.ended?{ended:true}:{}),playback:clock(false)}:
      {stage:'selected',press:'play',playback:null},note?.playing&&note.at>h.silent+1000?undefined:false);
  }
  // One reading for the desk: the website's note, and over it what the player said.
  function reading(p,board,r,x){
    p.note=r;
    // The website is silent. Of its last song only the name still counts. What it does now, only its player can say.
    const kept=r.kept&&{...r.kept,stage:'selected',playback:null};
    const note=kept?{...r,state:'ready',song:kept}:r;
    const heard=hear(p,confirmClock(p,note),x,note.state==='ready'?note.song:null);
    const v=kept?{...r,kept:heard.song,playerVolume:heard.playerVolume,playerState:heard.playerState}:heard;
    p.quiet=kept?{id:kept.id,at:Date.now()}:null;
    p.transportId=v.state==='ready'?v.song?.id:null;
    p.transportAt=v.at;
    forward(p,v);
    const playerState=v.playerState||p.pane.playerState?.();
    return {...v,...(playerState?{playerState}:{}),pairedHost:pairedHost(board),draftScope:/^[0-9a-f]{64}$/.test(board.draftScope)?board.draftScope:null};
  }
  function forward(request,value) {
    const ready = value.state === 'ready';
    const heard = ready && value.song?.playback && !value.song.playback.observedOnly ? value.song.playback.playing : null;
    if (!publish || request.checkedAt === value.at && request.told === heard || !Number.isSafeInteger(value.at)) return;
    request.checkedAt = value.at;
    request.told = heard;
    // An explicitly offline stream cannot drive an avatar. A pending selection
    // can still be reviewed on the private desk without appearing on stage.
    const song = ready && value.streamLive !== false ? value.song : null;
    const key = song ? song.id + ':' + song.started : '';
    if (request.play !== key) {
      // Wake the existing review board's handoff logic immediately when the
      // site clears, changes or replays a song. No synthetic finish/grade.
      request.play = key;
      serial = Math.max(serial+1,Date.now());
    }
    request.songId = song?.id || null;
    const observation = {serial, at:value.at, ready,
      verdict:song?.grade ? {id:song.id,started:song.started,reviewedAt:song.reviewedAt,word:song.grade} : null,
      song:song ? {
      id:song.id, title:song.title, artist:song.artist, cover:song.cover,
      playback:song.playback && !song.playback.observedOnly ?
        {playing:song.playback.playing, at:song.playback.at, progress:song.playback.progress} : null,
    } : null};
    try { publish(observation); } catch { /* the private child is closing */ }
  }
  async function request(event,operation,argument,tab) {
    const fallback = () => operation === 'snapshot' ? empty() : ['artwork','waveform'].includes(operation) ? null : unavailable();
    try {
      const board = trusted(event);
      if (!board || !operations.has(operation)) return fallback();
      const {window,owner,hostId} = board;
      if (active && (active.window !== window || active.owner !== owner || active.hostId!==hostId)) reset();
      if (!active) {
        const session=typeof mochiSession==='function'?()=>{
          const b=context();
          return b?.window===window && b?.owner===owner && b?.hostId===hostId?mochiSession():null;
        }:undefined;
        const data = createReviewData({hostId:()=>active?.owner === owner ? hostId : null,mochiSession:session,
          siteOffset:()=>context()?.siteOffset,apiBase:site.apiBase,apiKey:site.publishableKey,fetch,decodeWaveform});
        // WATCH PARTY VIDEO: the playing video's own picture goes to this board's stage picture window only (the
        // window OBS captures), never to the board, a phone, OBS or a socket. frame = {seq,w,h,jpeg,t,paused} | null.
        const watchFrames=frame=>{
          const b=context(), pic=b?.picture?.window;
          if (b?.window!==window || b?.owner!==owner || b?.hostId!==hostId || !pic || pic.isDestroyed() ||
              pic.webContents.isDestroyed() || pic.webContents.session!==b.picture.session ||
              pic.webContents.getURL().split('#')[0]!==b.picture.url) return;
          pic.webContents.send('private-watch-frame',frame);
        };
        const pane = createReviewPane({window,...platform,profile:partitionFor(hostId),mediaEnd:session?data.mediaEnd:null,watchFrames});
        active = {window,owner,hostId,pane,data};
      }
      const pending = active;
      // The website is silent: Pause and volume still reach its last song, and a toggle can only stop it. No request goes out.
      const quiet=operation==='transport'&&!!tab&&tab===pending.quiet?.id&&Date.now()-pending.quiet.at<15000;
      if(quiet&&argument==='toggle')argument='pause';
      const gentle=argument==='pause'||argument?.command==='volume';   // starts nothing: stays open while the next reading is on its way
      if(quiet&&!gentle)
        return {...fallback(),ok:false,result:'busy',note:argument==='play'?'Wait for the website. Then press Play.':'Wait for the website. Pause still works.'};
      // Only the freshest paired host snapshot can authorize this submission.
      if(operation==='transport' && !quiet && (typeof tab!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tab)||
          tab!==pending.transportId||!(Date.now()-pending.transportAt>=0&&Date.now()-pending.transportAt<(gentle?11500:10000))))
        return {...fallback(),ok:false,result:'changed',note:'The song changed. Look at the website.'};
      // Bring it live: only a song of the freshest queue, and only onto an empty stage.
      if(operation==='stage'){
        const r=pending.note,fresh=Date.now()-r?.at;
        if(r?.state!=='ready'||r.song||r.kept||!(fresh>=0&&fresh<15000)||!r.queue?.some(x=>x?.id===argument))
          return {...fallback(),ok:false,result:r?.song||r?.kept?'busy':'changed'};
      }
      const scalar=operation==='transport' && argument!==null && typeof argument==='object';
      if(scalar && (Array.isArray(argument)||Object.keys(argument).length!==2||
          !['seek','volume'].includes(argument.command)||!Number.isFinite(argument.value)||argument.value<0||argument.value>1))
        return {...fallback(),ok:false,result:'changed',note:'Choose a position or volume on the player.'};
      // Two readings disagree: this song's player is silent here, and the website says it runs. Never a second copy on top.
      if(operation==='transport'&&pending.elsewhere&&(argument==='play'||argument==='toggle'))
        return {...fallback(),ok:false,result:'busy',note:'Is it playing in another window?'};
      const fileOf=id=>OWN_FILE?pending.data.songFile?.(id):undefined;
      const file=operation==='transport'?fileOf(tab):undefined;
      const intent=watchStart(pending,operation,argument);
      const before=pending.turn;
      let reply;
      try{
        reply = operation === 'snapshot' ? await pending.data.snapshot() :
        operation === 'artwork' ? await pending.data.artwork(argument) :
        operation === 'waveform' ? await pending.data.waveform(argument) :
        scalar ? await pending.pane.transport(argument.command,tab,argument.value,...(file?[file]:[])) :
        await pending.pane[operation](argument,tab,...(file?[undefined,file]:[]));
      }finally{if(intent)intent.pending=false;}
      if (!matches(pending,event)) return fallback();
      if(operation==='transport' && (pending.transportId!==tab&&pending.quiet?.id!==tab||before!==pending.turn))
        return {...fallback(),ok:false,result:'changed',note:'The song changed. Look at the website.'};
      if(operation==='transport'&&reply?.ok===true&&reply.confirmed===true&&
          (reply.result==='paused'||reply.result==='playing'))pending.start=null;
      if (operation === 'snapshot') {
        const id=reply.state==='ready'?reply.song?.id:reply.kept?.id;
        if(id&&OWN_FILE)await pending.data.findFile?.(id);
        const x=id&&pending.pane.look?await pending.pane.look(id,fileOf(id)):null;
        if (!matches(pending,event)) return fallback();
        reply=reading(pending,board,reply,x);
        if (reply.state==='ready' && reply.mochi?.length) observeMochi?.(reply.mochi);
        return reply;
      }
      // The receipt of a press brings the player's new state along. The desk and the show need not wait for the next reading.
      if(operation!=='transport'||!reply?.player)return reply;
      const {player,...receipt}=reply;
      return pending.note?.state==='ready'||pending.note?.kept?{...receipt,reading:reading(pending,board,pending.note,player)}:receipt;
    } catch { return fallback(); }
  }
  async function cover(event,id) {
    try {
      const pending = active;
      const current = () => !!id && matches(pending,event,true) && id === pending.songId &&
        Date.now() - pending.checkedAt < 15000;
      if (!current()) return null;
      const image = await pending.data.artwork(id);
      return current() ? image : null;
    } catch { return null; }
  }
  // trusted: the same board-frame check, for the review desk's device bridge (core/review-device-link.js). Read-only.
  function queueChanged() {
    const b=context();
    if(active && b?.owner===active.owner && b.window===active.window && b.hostId===active.hostId)
      active.data.queueChanged();
  }
  // The connected portrait receives its own website poll. Suppress only a
  // provisional start on this exact pairing, submission and activation.
  function playbackPending(hostId,id,activatedAt){
    const p=active,q=p?.start,age=Date.now()-q?.at;
    if(!q||p.hostId!==hostId||p.transportId!==id||q.turn!==p.turn||
       !Number.isFinite(activatedAt)||p.activatedAt!==activatedAt||!(age>=0&&age<12000))return false;
    const b=context();
    return b?.owner===p.owner&&b?.window===p.window&&b?.hostId===hostId;
  }
  const duck=(level,ms)=>active?.pane.duck?.(level,ms)===true;
  return {request,cover,reset,duck,queueChanged,playbackPending,trusted:event=>trusted(event)};
}
module.exports = {createPrivateReviewLink,pairedHost};
