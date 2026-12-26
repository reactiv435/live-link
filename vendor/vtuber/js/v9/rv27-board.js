// Segment controls live on F9. Only the public card leaves this page. Notes and thank-yous stay in memory.
(function(root){
  'use strict';
  const R=root.RV27Review;if(!R||!root.document)return;
  const r=R.create(),host=()=>root.__vt,$=id=>document.getElementById(id);
  const siteOnly=['127.0.0.1:18791','127.0.0.1:8797'].includes(root.location?.host)&&root.location.pathname==='/vtuber.html'&&
    /^\?private29=[a-f0-9]{64}$/.test(root.location.search);
  let selected=null;
  // A pre-show selection is a label only. It cannot write fields, start a
  // segment, produce a vote or authorize a reveal. Those use the desktop wire.
  if(siteOnly)root.addEventListener('rv-site-monitor',e=>{
    const info=e.detail;
    const song=info?.state==='ready'&&info.streamLive===false&&info.song;
    selected=song&&Number.isSafeInteger(info.at)?{at:info.at,artist:R.clean(song.artist,36),title:R.clean(song.title,60)}:null;
    paint();
  });
  const titles={call:'Call-up',listen:'Listen',vibe:'Vibe',grade:'Chat grade',review:'Review',reveal:'Reveal',boss:'Boss'};
  const marks=[];
  let votesDue=0,lastMark=0,seenFight=false,triedAt=0,privateBox=null,say=()=>{},mounted=false,lastVoteNote='';
  const CSS=`
#shTab #rvRun{flex:none;position:relative;overflow:visible;padding:8px 10px;background:linear-gradient(100deg,#200e10,#150e0c 36%,#110c0b);border:1px solid #5b3232;border-radius:9px}
#rvRun *{box-sizing:border-box}
#rvRun .rvTitle{display:flex;align-items:center;gap:10px;min-height:25px;white-space:nowrap;font-size:13px;color:#dbccc2;margin-bottom:6px}
#rvRun .rvTitle b{letter-spacing:1.4px;text-transform:uppercase;color:#fabe73;font-size:12px}
#rvRun #rvSong{flex:1;min-width:60px;overflow:hidden;text-overflow:ellipsis;font-size:15px;color:#fff}
#rvRun #rvPlayback{font:600 12px "Segoe UI",sans-serif;font-variant-numeric:tabular-nums;color:#ffce87}
#rvRun #rvProgress{width:54px;height:6px;margin-left:6px;vertical-align:middle;accent-color:#fabe73}
#rvRun .rvBar{display:grid;gap:6px;grid-template-columns:repeat(7,minmax(0,1fr)) 1.14fr 1.02fr}
#shTab #rvRun button{font:700 14px/1.1 "DK Chakra Petch",Bahnschrift,Arial,sans-serif;cursor:pointer;border:1px solid #564538;background:linear-gradient(#2c2420,#191412);color:#fff4ef;border-radius:6px;min-height:41px;letter-spacing:.1px;white-space:nowrap;padding:4px}
#shTab #rvRun button[aria-pressed=true]{background:linear-gradient(112deg,#b31028,#630b1a);border-color:#ff594d;box-shadow:inset 0 1px #ff777057}
#shTab #rvRun button:focus-visible{outline:2px solid #ffc67a;outline-offset:2px}
#shTab #rvRun button:hover{border-color:#f5b36b;color:#fff}
#shTab #rvRun button:disabled{opacity:.6;cursor:default}
#shTab #rvRun button small{display:block;color:#c7b4a8;font:600 11px/1.1 "Segoe UI";margin-top:3px;text-transform:none}
#shTab #rvRun button[aria-pressed=true] small{color:#ffe5cf}
#shTab #rvRun #rvMark{color:#ffd289;background:#321c12;border-color:#965d2b}
#shTab #rvRun #rvQuiet{border-color:#b73440;background:#381019}
#shTab #rvRun .rvMini{padding:4px 9px;font-size:12px;min-height:25px}
#rvRun .rvDrawer{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:9px 12px;margin-top:12px;padding-top:9px;border-top:1px solid #563a32}
#rvRun .rvDrawer[hidden]{display:none} #rvRun label{display:grid;gap:4px;min-width:0;color:#e9d6c4;font:600 12px/1.25 "Segoe UI"}
#rvRun input[type=checkbox]{accent-color:#c91b37} #rvRun .rvDouble{grid-column:span 2} #rvRun .rvAll{grid-column:1/-1}
#rvRun .rvFlex{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#rvRun .rvFlex>span{color:#c7a995;font:12px "Segoe UI";min-width:120px}
#rvRun .rvFlex>label{display:flex;align-items:center}
#rvRun input:not([type=checkbox]),#rvRun select{background:#160f0d;color:#fff;border:1px solid #684536;border-radius:5px;padding:7px 9px;font:14px "Segoe UI";min-width:0;width:100%;height:34px}
#rvRun #rvThanks{display:flex;gap:6px;flex-wrap:wrap;max-height:60px;overflow:auto}
#rvRun #rvThanks span{background:#382921;border-radius:5px;padding:4px 8px;color:#ffdd9c;font:600 13px "Segoe UI"}
#rvRun .rvDesk{color:#ecae76;font:700 11px "Segoe UI";letter-spacing:1.4px;text-transform:uppercase}
@media(max-width:1040px){
 #rvRun .rvTitle{flex-wrap:wrap}
 #rvRun .rvBar{grid-template-columns:repeat(5,minmax(0,1fr))}
 #rvRun .rvDrawer{grid-template-columns:repeat(2,minmax(0,1fr))}
 #rvRun .rvDrawer>*{min-width:0}
}
@media(max-width:620px){
 #rvRun .rvBar{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
 #rvRun .rvTitle{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px}
 #rvRun #rvNow{grid-column:1/-1}
 #rvRun #rvSong{grid-column:1/-1;white-space:normal;line-height:1.24;overflow-wrap:anywhere}
 #rvRun #rvPlayback{grid-column:1/-1}
 #rvRun #rvVotes{grid-column:span 2;white-space:normal}
 #rvRun #rvCount{text-align:right}
 #rvRun #rvSee{grid-column:1}
 #shTab #rvRun .rvMini{min-width:0;padding:5px 3px;min-height:34px;white-space:normal;line-height:1.12}
 #shTab #rvRun .rvBar button{min-width:0;padding:6px 2px;white-space:normal;font-size:13px;min-height:46px}
 #rvRun .rvDrawer{gap:10px 8px}
 #rvRun .rvDouble{grid-column:1/-1}
 #rvRun #rvThanks span{max-width:100%;overflow-wrap:anywhere}
}
@media(max-width:450px){
 #rvRun .rvDrawer{grid-template-columns:minmax(0,1fr)}
 #rvRun #rvNow{font-size:11px}
 #rvRun .rvTitle{font-size:12px}
 #rvRun #rvCount{white-space:normal}
 #shTab #rvRun .rvMini{font-size:11px}
 #shTab #rvRun button small{font-size:10.5px}
}
#shTab #rvRun.rvSiteOnly{border-color:#393b48;background:#17181f}
#rvRun.rvSiteOnly .rvTitle{flex-wrap:wrap}
#rvRun.rvSiteOnly #rvSong{min-width:120px}
#rvRun.rvSiteOnly #rvLinked{font-size:12px;color:#c5c8d9}
#rvRun.rvSiteOnly #rvLinked[data-verified=yes]{color:#ffcc76}
#rvRun.rvSiteOnly .rvBar{grid-template-columns:repeat(6,minmax(0,1fr))}
#shTab #rvRun.rvSiteOnly #rvReviewSite{border-color:#c5465e;background:#541b2b;color:#fff}
#shTab #rvRun.rvSiteOnly button:disabled{opacity:.53}
@media(max-width:900px){#rvRun.rvSiteOnly .rvBar{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:620px){#rvRun.rvSiteOnly #rvLinked{grid-column:1/-1}}
`;
  function mount(el,notify){
    if(mounted||!el)return;
    mounted=true;say=notify;
    const style=document.createElement('style');style.textContent=CSS;document.head.appendChild(style);
    if(siteOnly)el.classList.add('rvSiteOnly');
    el.innerHTML=siteOnly?`
<div class="rvTitle">
 <b id="rvNow">Review</b><span id="rvSong"></span>
 <span id="rvPlayback" hidden><span id="rvPlaying"></span><progress id="rvProgress" aria-label="Website playback" max="1" hidden></progress></span>
 <span id="rvLinked"></span>
 <button type="button" id="rvSee" aria-haspopup="dialog" class="rvMini" title="Check the avatar with private LIVE guides">TikTok view</button>
 <button type="button" id="rvClear" class="rvMini">Clear card</button>
 <button type="button" id="rvReviewSite" class="rvMini">Review board</button>
</div>
<div class="rvBar" id="rvSequence"></div>`:`
<div class="rvTitle">
 <b id="rvNow">Review</b><span id="rvSong"></span>
 <span id="rvPlayback" hidden><span id="rvPlaying"></span><progress id="rvProgress" aria-label="Website playback" max="1" hidden></progress></span>
 <span id="rvVotes"></span><span id="rvCount"></span>
 <button type="button" id="rvSee" aria-haspopup="dialog" class="rvMini" title="Check the avatar with private LIVE guides">TikTok view</button>
 <button type="button" id="rvDetails" class="rvMini" aria-expanded="false" aria-controls="rvPrivate">Artist & notes</button>
 <button type="button" id="rvNext" class="rvMini" title="Clear the current review on this board only">New review</button>
</div>
<div class="rvBar" id="rvSequence"></div>
<div class="rvDrawer" id="rvPrivate" hidden>
 <div class="rvAll rvDesk">On screen when you press Call-up or Reveal</div>
 <label>Artist<input id="rvArtist" autocomplete="off" maxlength="36" placeholder="Artist name"></label>
 <label>Song<input id="rvTitle" autocomplete="off" maxlength="60" placeholder="Title from LIVE Link"></label>
 <div class="rvFlex"><label><input type="checkbox" id="rvFirst">First time here</label><span id="rvSource"></span></div>
 <label class="rvDouble">Takeaway · shown for 5 seconds<input id="rvLine" autocomplete="off" maxlength="80" placeholder="A line the artist can take away"></label>
 <div class="rvFlex rvDouble"><button type="button" id="rvClear" class="rvMini">Clear card</button><span id="rvLinked"></span></div>
 <div class="rvAll rvDesk">Private notes · cleared when the song changes</div>
 <label class="rvDouble">Artist’s note<input autocomplete="off" id="rvNote" maxlength="240" placeholder="What the artist wants you to know"></label>
 <label>What landed<input autocomplete="off" id="rvLanded" maxlength="140" placeholder="What worked"></label>
 <label>One thing to try<input autocomplete="off" id="rvTry" maxlength="140" placeholder="One practical idea"></label>
 <div class="rvAll rvFlex"><b class="rvDesk">Thank between songs</b><button type="button" id="rvThanked" class="rvMini">Thanked</button><span id="rvWhy"></span></div>
 <div class="rvAll" id="rvThanks"></div>
</div>`;
    privateBox=$('rvPrivate');
    const button=(id,text,desc,action)=>{
      const b=document.createElement('button');b.id=id;b.type='button';
      const s=document.createElement('span');s.textContent=text;b.appendChild(s);
      const sub=document.createElement('small');sub.textContent=desc;b.appendChild(sub);
      b.onclick=()=>{action();b.blur();};
      $('rvSequence').appendChild(b);return b;
    };
    let index=0;
    for(const [k,text] of Object.entries(titles)){
      const sub=['Artist card','Hold world','Flow','Vote 1–10','Breakdown','Top 40 pick','Fire'][index++];
      if(siteOnly&&(k==='grade'||k==='review'))continue;
      button('rvGo-'+k,text,sub,()=>go(k));
    }
    if(!siteOnly)button('rvMark','MOMENT','Clip marker',mark);
    button('rvQuiet','Hand effects off','No gestures',()=>{host().chooseHandMode('off');paint();});
    $('rvSee').hidden=!root.RVMonitor||!!host()?.KILL?.place;
    $('rvSee').onclick=()=>root.RVMonitor?.open();
    $('rvClear').onclick=clear;
    $('rvClear').title='Hide this card and turn off hand effects';
    if(siteOnly){
      $('rvReviewSite').onclick=reviewSite;
      paint();
      return;
    }
    $('rvDetails').onclick=()=>open(privateBox.hidden);
    $('rvNext').onclick=()=>{r.next();clearInputs();clear();say('Ready for the next review. Your queue is unchanged.');};
    $('rvThanked').onclick=()=>{r.clearThanks();thank();};
    // Preserve a host's edit if the public artist credit arrives later.
    for(const [id,key] of [['rvTitle','title'],['rvArtist','artist']]){
      $(id).oninput=()=>r.fields({[key]:$(id).value});
    }
    privateBox.addEventListener('keydown',e=>e.stopPropagation());
    privateBox.addEventListener('keyup',e=>e.stopPropagation());
    sync();paint();
  }
  function reviewSite(){
    if(typeof root.RVLiveDesk?.review==='function')root.RVLiveDesk.review();
    else say('Return to the desk and open Review.');
  }
  function open(value){
    privateBox.hidden=!value;$('rvDetails').setAttribute('aria-expanded',String(value));
    if(value){sync();thank();}
  }
  function clearInputs(){
    if(!mounted||siteOnly)return;
    for(const id of ['rvNote','rvLanded','rvTry','rvLine','rvArtist','rvTitle'])$(id).value='';
    $('rvFirst').checked=false;lastVoteNote='';sync();
  }
  function sync(){
    if(!mounted||siteOnly)return;
    const s=r.snapshot();
    if(document.activeElement!==$('rvTitle')||!$('rvTitle').value)$('rvTitle').value=s.title;
    if(document.activeElement!==$('rvArtist')||!$('rvArtist').value)$('rvArtist').value=s.artist;
    $('rvLinked').textContent=s.fromLink?'Top 40 pick · '+R.GRADES[s.verdict]:'Waiting for the Top 40 host pick.';
  }
  function read(){
    if(siteOnly)return;
    r.fields({artist:$('rvArtist').value,title:$('rvTitle').value,line:$('rvLine').value,
      first:$('rvFirst').checked});
  }
  function thank(){
    if(!mounted||siteOnly||privateBox.hidden)return;
    const el=$('rvThanks');el.replaceChildren();
    for(const entry of r.thanks()){
      const b=document.createElement('span');b.textContent=entry.name+'  ×'+entry.n;el.appendChild(b);
    }
  }
  function go(step){
    if(siteOnly&&(step==='grade'||step==='review')){reviewSite();return;}
    if(r.expire()){clearInputs();clear();say('The website link expired. Check the current song before continuing.');return;}
    if(siteOnly&&(step==='call'||step==='reveal')&&!r.snapshot().live){
      say('Choose the current song on the website first.');return;
    }
    const v=host(),fight=v.v8Ack()?.fight;
    if(!v?.live.on){say('Turn on the avatar first.');return;}
    if(step==='boss'){
      // The fight runs on every look now (js/host28/host-boss.js), so only a build without it says no.
      if(v.KILL?.v8){say('The boss fight is switched off in this build.');return;}
      if(fight){if(fight.phase!=='ending')v.v8Fight();return;}
      if(triedAt&&Date.now()-triedAt<2000)return;
    }
    read();
    const mode=r.go(step);
    if(!mode){
      if(siteOnly){say(step==='call'?'Waiting for the website artist or title.':'Waiting for this song’s Top 40 pick.');return;}
      open(true);
      if(step==='call')$('rvArtist').focus();
      say(step==='call'?'Add the artist or title for the card.':'Waiting for the Top 40 pick for this song.');return;
    }
    // Send the held world, face framing and hand choice together. Never restart the chosen world.
    v.claim();
    v.settings.shuffle=false;v.settings.maskCam=false;
    if(v.settings.mask){v.live.mode='face';root.VTJourneyCard?.holdWorld?.();}
    if(step==='boss'){
      v.v8Set({on:true,fightSong:true,bossMusic:true});
      seenFight=false;triedAt=Date.now();
    }
    v.chooseHandMode(mode);v.sendAvatar();
    if(step==='boss')v.v8Fight();
    if(step==='review')open(true);
    if(step==='grade')lastVoteNote='';
    paint();
  }
  function clear(){
    clearTimeout(votesDue);votesDue=0;triedAt=0;seenFight=false;
    r.clear();
    const v=host();if(v){v.chooseHandMode('off');v.sendAvatar();}
    paint();
  }
  function mark(){
    const now=Date.now(),v=host();
    if(now-lastMark<1000)return;
    lastMark=now;
    const s=r.snapshot();
    marks.push({at:now,iso:new Date(now).toISOString(),play:s.play,segment:s.step||'free'});
    if(marks.length>2000)marks.shift();
    v.hostReq('clip-that');
    say('MOMENT marked at '+new Date(now).toLocaleTimeString()+'.');paint();
  }
  function paint(){
    if(!mounted)return;
    const prior=r.snapshot();
    if(r.expire()){
      clearInputs();
      if(prior.step&&host()?.panel.active){clear();return;}
    }
    const s=r.snapshot(),v=host();if(!v)return;
    const f=v.v8Ack()?.fight;
    if(s.step==='boss'&&triedAt){
      if(f)seenFight=true;
      else if((seenFight&&v.v8Ack())||(!seenFight&&Date.now()-triedAt>5500)){
        clear();say('Hands off. Choose the next segment.');return;
      }
    }
    const set=(id,val)=>{const el=$(id);if(el&&el.textContent!==val)el.textContent=val;};
    const waiting=({stale:'Waiting for a fresh website update',waiting:'Checking the current song',unavailable:'Website review unavailable'})[s.source]||'Waiting for a song';
    const pre=siteOnly&&!s.live&&selected&&Date.now()-selected.at>=-1500&&Date.now()-selected.at<15000?selected:null;
    const identity=pre||s;
    const credit=[identity.artist,identity.title].filter(Boolean).join('   /   ');
    set('rvSong',credit||waiting);
    $('rvSong').title=credit;
    const player=s.playback,progress=player?.progress;
    const percent=Number.isFinite(progress)&&progress>=0&&progress<=1;
    $('rvPlayback').hidden=!player;
    $('rvProgress').hidden=!percent;
    if(percent)$('rvProgress').value=progress;
    set('rvPlaying',player?(player.playing?'Playing':'Paused')+(percent?' · '+Math.round(progress*100)+'%':''):'');
    set('rvNow',s.step?titles[s.step]+'  ·  '+Math.floor((Date.now()-s.at)/1000)+'s':pre?'Selected':'Review');
    set('rvCount',s.gifts+' gift'+(s.gifts===1?'':'s'));
    set('rvSource',s.live?[s.playerOnly?'Website player':'In review',s.genre].filter(Boolean).join(' · '):s.linked?'Last linked song':'Manual card');
    set('rvVotes',s.votes?s.mean.toFixed(1)+' / 10  ·  '+s.votes+' vote'+(s.votes===1?'':'s'):s.step==='grade'?'Voting open':'');
    set('rvLinked',s.fromLink?'Top 40 pick · '+R.GRADES[s.verdict]:siteOnly?
      pre?'Before the show':s.live?'Waiting for a Top 40 pick':'Choose a song in Review':'Waiting for the Top 40 host pick.');
    set('rvWhy',lastVoteNote);
    for(const k of Object.keys(titles))$('rvGo-'+k)?.setAttribute('aria-pressed',String(k===s.step));
    $('rvGo-boss').disabled=f?.phase==='ending';
    $('rvGo-boss').firstChild.textContent=f?'End boss':'Boss';
    if(siteOnly){
      $('rvLinked').dataset.verified=s.live&&s.fromLink?'yes':'no';
      $('rvClear').disabled=!s.step;
      $('rvGo-call').disabled=!s.live||!credit||!v.live?.on;
      $('rvGo-reveal').disabled=!s.live||!s.fromLink||!v.live?.on;
      $('rvGo-boss').disabled=f?.phase==='ending'||!!v.KILL?.v8||!v.live?.on;
      $('rvGo-boss').title='';
    }else $('rvMark').lastChild.textContent=lastMark&&Date.now()-lastMark<3000?'Marked ✓':'Clip marker';
    $('rvQuiet').lastChild.textContent='Now: '+(({off:'Off',flow:'Flow',fire:'Fire',custom:'Custom'})[v.handMode()]||v.handMode());
  }
  function observe(m){
    if(m?.t==='v8-show'){
      const before=r.snapshot();
      if(!r.show(m)){if(siteOnly)paint();return;}
      const after=r.snapshot();
      const roomChanged=after.cardSerial!==before.cardSerial;
      if(roomChanged){
        clearTimeout(votesDue);votesDue=0;lastVoteNote='';
        if(mounted&&!siteOnly)$('rvThanks').replaceChildren();
      }
      if(after.round!==before.round){
        clearInputs();
        if(before.step&&host()?.panel.active)clear();
      }else{
        sync();
        if(before.step&&!after.step&&host()?.panel.active)clear();
      }
      // If the grade was already hidden, the avatar can still hold its aggregate.
      if(roomChanged&&before.votes&&(!before.step||after.step)&&host()?.panel.active)host().sendAvatar();
      if(after.gifts!==before.gifts)thank();
      paint();
    }else if(!siteOnly&&m?.t==='mask-event'){
      const e=m.e;
      const result=r.event(e,e?.type==='gift'?root.VTShow?.viewerOf?.(e)?.name:'');
      if(result==='vote'&&!votesDue)votesDue=setTimeout(()=>{
        votesDue=0;const v=host();
        if(r.snapshot().step==='grade'&&v?.panel.active)v.sendAvatar();
        paint();
      },350);
      if(result==='gift')thank();
      if(result==='unknown')lastVoteNote='A vote arrived without a viewer ID or handle.';
    }
  }
  // The practice gifts: a Rose, a Finger Heart or a Galaxy on the picture, by the way of a real gift (js/v9/test-gift.js).
  // In practice only; the app checks it again (one-click.js).
  root.RVTestGift=kind=>{
    const v=host(),doc=root.document;
    if(!['rose','heart','galaxy'].includes(kind)||!v?.live?.on||doc.getElementById('rdLink')?.dataset.hardware!=='yes'||doc.querySelector('.rv31-preview'))return false;
    v.v8Cmd({action:'review-card',kind:'gift-'+kind,practice:true,at:Date.now()});return true;
  };
  root.RVReviewBoard={mount,observe,paint,fields(m){
      if(!m.on)return;
      if(!siteOnly&&m.audienceCards?.enabled&&m.audienceCards.chat){const rating=r.rating();if(rating)m.audienceCards.rating=rating;}
      const card=r.screen();if(!card)return;
      m.rvReview=card;
      if(m.v8)m.v8.orbit=false;
    },
    log:()=>({moments:marks.slice()}),go};
})(globalThis);
