'use strict';

// Private integration proposal. This class has no transport, credentials,
// persistent store or acknowledgements of its own. It can only read the
// public projection through the paired ShowFeed instance.
const {createHash}=require('node:crypto');
const {ShowNames,SAFE_NAMES,NAME_LOOKUP,ARTIST,FAN,HOST,rude}=require('./show-names');
const EVERY=3000, AGE=120000, LIMIT=30, MAX_SEEN=500, WIRE=2048;
const BOOST_CARDS=true;             // false = boosts and tips are thrown away again, as before
const BOOST_AGE=600000;             // a boost, and what the host gave an artist, may wait this long for its turn. A boost is still only read in its first two minutes
const AFTER_SILENCE=true;           // false = after a silence of the website only its last two minutes are read, as before
const SILENCE=8000;                 // the list is read every three seconds. Without an answer for this long the website was silent
const OVERLAP=15000;                // read once more from a little before the last answer: a row can be written a moment late
const verdict=m=>m.kind==='pass'||m.kind==='award';   // a grade of the host. The newest one for a song counts
const given=m=>['badge','award','pass','gold'].includes(m.kind),patience=m=>m.kind==='boost'||given(m)?BOOST_AGE:AGE;
const ONE_PRESS=10000;              // the Golden Buzzer writes a badge event too: inside ten seconds they are one press
const KEEP_ON_DROP=true;            // false = a TikTok drop empties the waiting cards and the list of shown ones, as before
const TYPES=['submission_arrived','host_badge_awarded','host_review_passed','golden_buzzer',
  ...(BOOST_CARDS?['skip_the_line','donation','spark_tip']:[])];
const TIERS={play_now:'moment',next_up:'next',priority:'serious'};
const KEYS=['beat','lyrics','mix','authenticity','vocals','appeal'];
const letter=s=>typeof s==='string'&&/^[ABCDF]$/.test(s);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const size=v=>Buffer.byteLength(JSON.stringify(v),'utf8');
const when=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;
const keyOf=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)?v:
  Number.isSafeInteger(v)&&v>=0?String(v):'';
const iso=t=>encodeURIComponent(new Date(t).toISOString());
function result(payload){
  const g=payload.grades;
  if(!letter(payload.overall_grade)||!record(g))return null;
  const grades=KEYS.map(k=>Object.hasOwn(g,k)?g[k]:null);
  if(!grades.every((v,i)=>letter(v)||v==='N/A'&&(i===1||i===4)))return null;
  return {grade:payload.overall_grade,grades};
}

// Never copy a whole payload, use the ranking board's grade or substitute
// the current track for a different artist's event between songs.
// `ask` stays in this file: the numbers to find the safe names with, and the
// names inside the event, which are only ever compared with each other.
function project(row,owner,id,at,tools,ask){
  const p=row.payload;
  // Only published stream_alerts qualify. A review action, pending delivery,
  // draft or rehearsal must never synthesize an audience announcement.
  const pending=x=>x.draft===true||x.is_draft===true||x.delivery_pending===true||
    x.confirmed===false||x.published===false||x.preview===true||x.test===true||
    /^(draft|pending|retry|failed|rejected|unconfirmed)$/i.test(x.status||'');
  if(!record(p)||pending(row)||pending(p))return null;
  const containsHost=s=>s===owner||owner.length>=12&&s.toLowerCase().includes(owner.toLowerCase());
  function clean(s,max){
    if(typeof s!=='string'||s.length>2048)return '';
    const x=tools.label(s,2048);
    if(!x||containsHost(x)||/[<>]|(?:[a-z][a-z+.-]+:\/\/)|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i.test(x))return '';
    return Array.from(x).slice(0,max).join('');
  }
  function art(value){
    if(typeof value!=='string')return '';
    const url=tools.cover(value);
    if(!url)return '';
    try{
      const path=decodeURIComponent(new URL(url).pathname);
      if(containsHost(path)||/[%?#\\\u0000-\u001f]|(?:^|\/)\.\.(?:\/|$)/.test(path))return '';
      if(/\/storage\/v1\//i.test(path)&&!/^\/storage\/v1\/(?:object|render\/image)\/public\//i.test(path))return '';
      return url;
    }catch{return '';}
  }
  const out={id:createHash('sha256').update('rv-show-v1\0'+owner+'\0'+id).digest('hex').slice(0,32),at};
  const add=(k,v)=>{if(v)out[k]=v;};
  const named=(v,word)=>SAFE_NAMES?word:clean(v,36);
  ask.at=at;ask.made=row.created_at;ask.song=keyOf(p.submission_id);ask.raw=clean(p.artist_name,80);
  switch(row.alert_type){
    case 'submission_arrived':{
      out.kind='arrive';out.title=clean(p.title,80);out.artist=named(p.username,ARTIST);
      const media={music_video:'video',ai_film:'film'}[p.type]||p.type;
      if(['song','video','film'].includes(media))out.media=media;
      add('cover',art(p.cover_url));
      break;
    }
    case 'host_badge_awarded':
    case 'host_review_passed':{
      const pass=row.alert_type==='host_review_passed',review=result(p);
      if(!review&&(pass||p.review_id!=null||p.grades!=null||p.overall_grade!=null))return null;
      // Retried delivery of one confirmed review may have a new alert ID.
      // Keep the review ID private. The audience gets only an opaque key.
      if(review&&keyOf(p.review_id)){
        // A later Pass -> award upgrade is a separate, confirmed outcome.
        out.id=createHash('sha256').update('rv-review-v1\0'+owner+'\0'+p.review_id+'\0'+row.alert_type).digest('hex').slice(0,32);
      }
      out.kind=pass?'pass':review?'award':'badge';
      out.title=clean(p.song_title,80);out.artist=named(p.artist_name,ARTIST);ask.page=keyOf(p.artist_slug);
      add('host',clean(p.host_name,36));
      if(review)Object.assign(out,review);
      if(!pass){
        add('badge',clean(p.badge_name,48));
        if(!out.badge&&!review)return null;
        add('badgeImage',art(p.badge_image_url));
      }
      const verdict=clean(p.public_verdict,120),word=tools.word(verdict);
      if(word)out.word=word;else add('quote',verdict);
      add('cover',art(p.artwork_url));add('face',art(p.artist_avatar_url));
      break;
    }
    case 'golden_buzzer':
      out.kind='gold';out.title=clean(p.submission_title,80);out.artist=named(p.artist_name,ARTIST);
      add('host',named(p.awarded_by_name,HOST));add('face',art(p.avatar_url));
      if(typeof p.replay==='boolean')out.replay=p.replay;
      break;
    case 'skip_the_line':case 'donation':case 'spark_tip':
      // The website's own test keys mark their rows. The database writes a second copy of every tip, without the
      // song field. The name in the event can be the account name, so it is never used. No amount, no shout text.
      if(!BOOST_CARDS||p.method==='test'||row.alert_type==='donation'&&!Object.hasOwn(p,'submission_id'))return null;
      out.kind='boost';out.title='';out.artist=FAN;
      out.tier=row.alert_type==='donation'?'tip':row.alert_type==='spark_tip'?'spark':
        Object.hasOwn(TIERS,p.tier)?TIERS[p.tier]:/^prod_/.test(p.tier)?'production':'boost';
      ask.fan=keyOf(p.booster_user_id);
      ask.raw=[p.booster_name,p.donor_name,p.sender_name,p.username,p.display_name].map(v=>clean(v,80)).find(Boolean)||'';
      break;
    default:return null;
  }
  // A host can grant a standalone artist badge between songs. A boost gets its title later, by its song number.
  return (out.title||out.kind==='badge'||out.kind==='boost')&&out.artist?out:null;
}

class ShowMoments{
  constructor(feed,session,tools){
    this.feed=feed;this.session=session;this.tools=tools;this.revision=0;
    this.names=feed.names||new ShowNames({get:q=>feed._get(q),mono:()=>feed.mono()});
    this.last=null;                   // the newest card the picture took: its kind and time, for the private desk's line
    this.reset();
  }
  reset(){
    if(this.room||this.left)this.revision++;
    this.room=null;this.left=null;this.source=false;this.busy=null;this.after=null;
    this.seen=new Set();this.queue=[];this.next=0;this.failures=0;
    this.boosts=[];this.golds=[];
    this.answered=null;               // when the website last gave its whole list (our own clock)
    this.graded=new Map();            // song -> the newest verdict card that the picture took
    this.heard=false;                 // the website has answered with its list of cards since the last change
  }
  // The session object is minted by syncViewerSession. Its identity
  // changes on owner, room, device, username and dry-run changes.
  sync(){
    const f=this.feed,here=f.started&&!f.stopped&&f.available&&f.owner&&f.owner===f._hostId()&&f._want();
    let room=null;
    if(here&&f.connected){
      try{
        const r=this.session();
        if(record(r)&&r.host===f.owner&&typeof r.room==='string'&&/^[1-9][0-9]{0,31}$/.test(r.room))room=r;
      }catch{/* suspend */}
    }
    const was=this.room||this.left;
    if(!room&&was){
      // TikTok is away. The same host may come back into the same room: then nothing is lost and nothing comes twice.
      if(!KEEP_ON_DROP||!here||f.testMode||was.host!==f.owner)this.reset();
      else if(this.room){this.left={host:was.host,room:was.room};this.room=null;this.busy=null;this.heard=false;}
    }else if(room&&this.left&&room.host===was.host&&room.room===was.room){
      this.room=room;this.left=null;this.next=this.failures=0;
      this.queue=this.queue.filter(x=>f.now()-x.item.at<(given(x.item)?BOOST_AGE:AGE));
    }else if(room!==this.room){
      this.reset();this.room=room;this.start=this.answered=f.mono();
    }
    return !!(room&&this.source&&f.awaiting==='ready');
  }
  clock(){
    try{
      const offset=Number(this.feed.siteOffset());
      return Math.trunc(this.feed.now()+(Number.isFinite(offset)?offset:0));
    }catch{return NaN;}
  }
  observe(live){
    if(!live){this.reset();return;}
    this.sync();this.source=!!(this.room||this.left);
    this.poll();
  }
  // A separate cadence and backoff keep a missing projection, slow read
  // or HTTP 429 from delaying song, grade and hype updates.
  async poll(){
    const f=this.feed;
    if(!this.sync()||this.busy||f.mono()<this.next)return;
    const ticket=this.busy={},owner=f.owner,room=this.room,seen=this.seen,begin=this.clock();
    this.next=f.mono()+EVERY;
    // The site can correct our wall-clock offset after a host pairs.
    // Reconstruct the boundary using elapsed time in this exact session.
    // Behind a silence of the website the list is read from its last answer on: what the host gave as the silence began
    // is still news. Never from before this LIVE, and never longer ago than such a card may wait.
    const asked=f.mono(),gap=AFTER_SILENCE?Math.min(BOOST_AGE,asked-this.answered+OVERLAP):0;
    const since=begin-Math.min(Math.max(AGE,gap),Math.max(0,Math.floor(asked-this.start)));
    const boundary=this.after&&this.after.at>since?this.after:null;
    try{
      const cursor=boundary?'&or=(created_at.gt.'+encodeURIComponent(boundary.date)+
        ',and(created_at.eq.'+encodeURIComponent(boundary.date)+',id.gt.'+encodeURIComponent(boundary.id)+'))':'';
      const rows=await f._get('stream_alerts?select=id,host_id,created_at,consumed,alert_type,payload'+
        '&host_id=eq.'+encodeURIComponent(owner)+'&alert_type=in.('+TYPES.join(',')+')&consumed=eq.false&created_at=gt.'+iso(since)+
        '&created_at=lte.'+iso(begin)+cursor+'&order=created_at.asc,id.asc&limit='+LIMIT);
      f._expire();
      if(!this.sync()||ticket!==this.busy||owner!==f.owner)return;
      if(!Array.isArray(rows)||rows.length>LIMIT)throw Error('Bad page');
      this.heard=true;
      const now=this.clock(),offset=now-f.now(),fresh=[];
      let last=null;
      for(const row of rows){
        if(!record(row)||row.host_id!==owner||row.consumed!==false)continue;
        const id=keyOf(row.id),at=when(row.created_at);
        if(!id||!(at>since&&at<=begin&&at>now-BOOST_AGE&&at<=now))continue;
        last={at,date:row.created_at,id};
        const ask={},item=project(row,owner,id,Math.trunc(at-offset),this.tools,ask);
        if(!item||now-at>=AGE&&!given(item))continue;             // only what the host gave is worth more than two minutes
        if(this.seen.has(item.id)){
          // The same report card, saved again before the picture had it: the newest grades count.
          const old=x=>verdict(item)&&x.item.id===item.id&&x.item.at<item.at;
          if(!this.queue.some(old)&&!fresh.some(old))continue;
          this.queue=this.queue.filter(x=>!old(x));
          const i=fresh.findIndex(old);if(i>=0)fresh.splice(i,1);
        }
        this.seen.add(item.id);
        if(this.seen.size>MAX_SEEN)this.seen.delete(this.seen.values().next().value);
        fresh.push({item,ask,late:AFTER_SILENCE&&asked-this.answered>=SILENCE,submission:ask.song,until:f.mono()+patience(item)-(now-at)});
      }
      this.failures=0;
      const ready=SAFE_NAMES&&fresh.length?await this.name(fresh,owner):fresh;
      // The names take a moment. In that time the room can change, but a pause of the feed loses nothing.
      if(ticket!==this.busy||room!==this.room||owner!==f.owner){
        for(const x of fresh)seen.delete(x.item.id);      // TikTok left in that moment: the next read brings them again
        return;
      }
      // Unconsumed records stay in the website queue. Seek past a full
      // page, including ties, without writing to it or using a moving offset.
      if(rows.length===LIMIT&&last)this.after=last;
      if(rows.length<LIMIT)this.answered=asked;
      for(const x of ready)this.take(x);
      if(this.queue.length)f._emit(false);
    }catch(e){
      if(ticket===this.busy){
        // One lost answer can hold an artist's award: ask again after a second and a half, then less and less.
        // A website that says "too many" is left alone for six seconds at once.
        const first=e?.status===429?2*EVERY:EVERY/2,pause=Math.min(30000,first*2**Math.min(5,this.failures++));
        this.next=f.mono()+Math.max(pause,Number(e?.retryAfterMs)||0);
      }
    }finally{if(ticket===this.busy)this.busy=null;}
  }
  // The safe name for each new card, from the public tables. The names in the events go no further than this file.
  async name(list,owner){
    const n=this.names,on=this.feed.song;
    if(NAME_LOOKUP)await Promise.all(list.filter(x=>x.item.kind==='arrive').map(async x=>{x.ask.song=await n.arrival(owner,x.ask.made);}));
    for(const x of list)if(x.item.kind==='badge'&&!x.ask.song&&x.item.title&&on?.title===x.item.title)x.ask.song=on.id;
    const got=await n.look({songs:list.map(x=>x.ask.song),people:list.map(x=>x.ask.fan),pages:list.map(x=>x.ask.song?'':x.ask.page)});
    return list.filter(x=>{
      const m=x.item,song=got.song(x.ask.song);
      if(m.kind==='boost'){
        const fan=got.person(x.ask.fan),title=song?.title;
        if(fan&&!rude(fan))m.artist=fan;
        if(title&&!rude(title))m.title=title;
        return true;
      }
      // Two songs in the same moment, or a song the host already refused or hid, is not a new submission.
      if(m.kind==='arrive'&&NAME_LOOKUP&&(!x.ask.song||song?.found===false))return false;
      if(m.kind==='arrive'&&song?.title)m.title=song.title;
      m.artist=song?.artist||got.page(x.ask.page)||m.artist;
      return true;
    });
  }
  // One press can write several events. Decide here which one is the card.
  take(x){
    const {item:m,ask}=x,near=(a,ms)=>Math.abs(a.ask.at-ask.at)<=ms;
    if(m.kind==='boost'){
      // The same song, boost and sender counts once in a show. Two parts of the website can write one boost, and the
      // older part leaves the sender's number out: then the names in the two events tell, or that they came together.
      const twin=this.boosts.find(b=>b.item.tier===m.tier&&b.ask.song===ask.song&&(b.ask.fan&&ask.fan?b.ask.fan===ask.fan:
        b.ask.raw&&b.ask.raw===ask.raw||near(b,60000)&&(!!b.ask.fan!==!!ask.fan||!b.ask.raw||!ask.raw)));
      if(twin){
        if(ask.fan&&!twin.ask.fan){twin.ask.fan=ask.fan;twin.item.artist=m.artist;}   // the copy that knows the sender
        return;
      }
      this.boosts.push(x);if(this.boosts.length>MAX_SEEN)this.boosts.shift();
    }
    // The Golden Buzzer wins over the plain badge of the same press.
    const same=b=>near(b,ONE_PRESS)&&(b.ask.made===ask.made||b.item.title&&b.item.title===m.title||!b.ask.raw||!ask.raw||b.ask.raw===ask.raw);
    if(m.kind==='badge'&&this.golds.some(same))return;
    if(m.kind==='gold'){this.golds=[x];this.queue=this.queue.filter(b=>b.item.kind!=='badge'||!same(b));}
    // The host changed the verdict while the website was silent: only the newest plays. Without a silence both do, as each
    // is said in its time. The song's own number decides, never its title. A card that the picture has is named to it.
    if(x.late&&verdict(m)&&ask.song){
      const old=b=>verdict(b.item)&&b.ask.song===ask.song;
      if(this.queue.some(b=>old(b)&&b.item.at>m.at))return;
      this.queue=this.queue.filter(b=>!old(b));
      const was=this.graded.get(ask.song);if(was&&was!==m.id)m.instead=was;
    }
    if(this.queue.length>=MAX_SEEN)this.queue.shift();
    this.queue.push(x);
  }
  // A song that the feed has just seen on the public list of AI Radio or AIflix (never a text in an event). One card for
  // a song in a show, and none when the same artist placed it there before. The list holds account names, so title and
  // artist come from the safe names. False or an error = no clear answer, ask again.
  async placed(song,film){
    const f=this.feed,owner=f.owner,room=()=>{this.sync();const r=this.room||this.left;return r?r.host+' '+r.room:'';},here=room();
    const id=createHash('sha256').update('rv-placed-v1\0'+owner+'\0'+song.id).digest('hex').slice(0,32);
    if(!here||!this.source)return false;
    const it=(await this.names.look({songs:[song.id]})).song(song.id),title=it?.title||song.title;
    if(!it?.found||!title)return false;
    if(this.seen.has(id)||it.by&&await this.copied(song.id,it.by,title))return true;
    if(room()!==here)return false;
    this.seen.add(id);
    const at=Math.trunc(f.now()),item={id,kind:'placed',at,title,artist:it.artist||ARTIST,media:film?'film':'song'};
    if(song.cover)item.cover=song.cover;                      // checked by the feed when the song came on stage
    this.take({item,ask:{at},until:f.mono()+AGE});f._emit(false);
    return true;
  }
  // Is another song of this artist with the same title already public there? Then this one is no news.
  async copied(id,by,title){
    const f=this.feed,same=s=>(this.tools.label(s,80)||'').toLowerCase(),name=same(title);
    const songs=(await f._get(`submissions_public?select=id,title&user_id=eq.${encodeURIComponent(by)}&limit=500`))
      .filter(r=>r&&r.id!==id&&/^[\w-]{1,128}$/.test(r.id)&&same(r.title)===name).slice(0,40).map(r=>r.id);
    return !!songs.length&&(await f._get(`radio_tracks?select=submission_id,preview_only&submission_id=in.(${songs.join(',')})&limit=${songs.length}`))
      .some(r=>r&&songs.includes(r.submission_id)&&r.preview_only!==true);
  }
  // The HTTP show bridge rejects the entire message above 2 KiB. Keep
  // review grades intact, trim optional art first and defer the rest of
  // a burst to the next tick. A refused transport never drains the queue.
  attach(show){
    const ready=this.sync();
    // Invalidate the old portrait queue even if its audience reset packet
    // was dropped. The counter conveys no room, owner or device identity.
    if(show.context&&this.revision)show.context.cardSerial=this.revision;
    if(!ready||!this.queue.length)return show;
    const f=this.feed,mono=f.mono(),now=f.now();
    this.queue=this.queue.filter(x=>x.until>mono&&now>=x.item.at&&now-x.item.at<patience(x.item));
    let left=WIRE-size({...show,moments:[]});
    const moments=[];
    for(const {item,submission} of this.queue){
      const m={...item};
      // A title and artist cannot distinguish two submissions of a song.
      // Bind only to this message's exact submission, never leak review IDs.
      const target=show.song?.id||(!show.song&&show.onAir===false?show.finish?.id:null);
      if(submission&&submission===target&&['pass','award','gold'].includes(m.kind))m.forSong=true;
      if(m.grades)m.grades=m.grades.slice();
      if(moments.length)left--;
      if(!moments.length&&size(m)>left){
        for(const k of ['face','badgeImage','cover','quote','host']){
          delete m[k];if(size(m)<=left)break;
        }
        // The wire limit is bytes, not characters. A long title and
        // full-size cover on the current track can leave very little
        // room. Shorten labels by code point only on this one card.
        for(const length of [32,20,12,8,4]){
          if(size(m)<=left)break;
          for(const k of ['title','artist','badge']){
            const value=m[k]&&Array.from(item[k]);
            if(value?.length>length)m[k]=value.slice(0,length-1).join('')+'…';
          }
        }
      }
      const n=size(m);if(n>left)break;
      moments.push(m);left-=n;
      if(moments.length===LIMIT)break;
    }
    return moments.length?{...show,moments}:show;
  }
  accepted(items){
    if(!Array.isArray(items))return;
    for(const x of items)if(this.queue[0]?.item.id===x.id){
      const {submission,item}=this.queue.shift();
      if(submission&&verdict(item)){
        this.graded.delete(submission);this.graded.set(submission,item.id);
        if(this.graded.size>MAX_SEEN)this.graded.delete(this.graded.keys().next().value);
      }
      // The recorder keeps a song's verdict cards in its clip. The song stays inside this app.
      if(submission&&['pass','award','gold','badge'].includes(x.kind))try{this.feed.onCard?.({kind:x.kind,song:submission});}catch{}
      this.last={kind:x.kind==='placed'&&x.media==='film'?'film':x.kind,at:Math.trunc(this.feed.now()),owner:this.feed.owner};
    }
  }
}
module.exports={ShowMoments};

