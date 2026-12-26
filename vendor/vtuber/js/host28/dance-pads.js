// 2.9 · The pad is an edge, never a saved value. Only the renderer owns playback.
// A late ack, failing import or lost command cannot replay a performance on reconnect.
(function (root) {
  'use strict';
  const privateFit = ['127.0.0.1:18791','127.0.0.1:8797'].includes(root.location?.host) &&
    /^\?private29=[a-f0-9]{64}$/.test(root.location.search);
  const hookHint = privateFit ? 'Dance only. This fitting is silent.' : 'Dance only. Your audio stays live.';
  const clips = [
    ['mamushi', 'Mamushi', hookHint, 'M1 19 C6 19 6 6 12 6 S17 21 23 21 S28 5 35 5 M29 3 35 5 32 11'],
    ['sugar', 'Sugar dance', hookHint, 'M2 21 10 13 C15 8 19 17 14 20 S6 15 11 10 C19 1 23 25 31 16 S26 1 23 7 C20 12 29 16 36 5'],
    ['pop', 'Street hit', 'A dancer’s upright steps and reaching arm hit · 16 counts', 'M1 17 6 17 11 8 15 23 19 2 23 15 27 11 31 17 36 17'],
    ['groove', 'Patch', 'Cabbage Patch circles and a rocking finish · 16 counts', 'M1 7 C8 6 9 24 17 21 S22 0 28 5 Q32 7 36 17'],
    ['wave', 'Silk turn', 'A sweeping pirouette · 8 counts', 'M1 15 C4 2 13 2 18 13 S32 23 36 11 M2 20 Q6 10 12 13 M26 10 Q32 13 35 5'],
    ['shuffle', 'Two turns', 'Fast upright footwork and a counterturn · 16 counts', 'M1 6 H8 C15 6 20 20 28 20 H35 M29 15 L35 20 29 25 M1 20 H7 C16 20 20 6 28 6 H35 M29 1 L35 6 29 11']
  ];
  const nameOf = cue => clips.find(c => c[0] === cue)?.[1];
  const isHook = cue => cue==='mamushi'||cue==='sugar';
  // A board may reconnect to a renderer opened before the hooks shipped.
  const missing = (d,cue) => (isHook(cue)&&d?.hooks!==true) ||
    (Array.isArray(d?.unavailable)&&d.unavailable.includes(cue));
  const strip = Array.from({length:16}, (_,i)=>'<i'+(i%4===0?' class="bar"':'')+'></i>').join('');
  const panel = '<div class="rvd-row"><div><span class="rvd-sign" aria-hidden="true">✦</span> Dance</div>' +
    '<div class="rvd-info"><span data-rvd="tempo"></span><b data-rvd="count">Motion only</b></div></div>' +
    '<div class="rvd-steps" aria-hidden="true">'+strip+'</div><div class="rvd-grid">'+clips.map(([id,name,title,path],i)=>
      '<button type="button" data-cue="'+id+'"'+(isHook(id)?' class="rvd-hook"':'')+' title="'+title+'" aria-pressed="false" aria-label="'+name+' · '+title+'">'+
      '<span class="rvd-index">0'+(i+1)+'</span><svg viewBox="-1 -2 39 30" aria-hidden="true"><path d="'+path+'"/></svg>'+
      '<span class="rvd-name">'+name+'</span></button>').join('')+
      '</div><div class="rvd-foot"><span data-rvd="hint" role="status"></span>'+
      '<button type="button" data-cue="stop" aria-label="End dance and return to tracking"><i></i>Stop</button></div>';
  let target, pads, steps, holder, last, requested=null, missUntil=0, stamp=0, lastEdge='';
  function connect(el) {
    target=el; last=null; target.innerHTML=panel;
    pads=Array.from(el.querySelectorAll('button[data-cue]'));
    steps=Array.from(el.querySelectorAll('.rvd-steps i'));
    for(const b of pads) {
      b.addEventListener('keydown',event=>{ if(event.repeat&&(event.key==='Enter'||event.key===' '))event.preventDefault(); });
      b.addEventListener('click',()=>press(b.dataset.cue));
    }
  }
  function label(key,text){
    const el=target.querySelector('[data-rvd="'+key+'"]');
    if (el.textContent!==text) el.textContent=text;
  }
  function current(v) {
    const id=v.settings.character, ack=v.st.heroAck;
    if(v.settings.mask || !v.live.on || !['cat07','hatter15'].includes(id) ||
       performance.now()-v.st.heroAckAt>3300 || !ack?.on || !ack.ready ||
       ack.character!==id || ack.hostModel!=='ready' || !ack.dance) return null;
    return ack;
  }
  function press(id) {
    const v=root.__vt, ack=v && current(v);
    if(!ack || v.settings.character!==holder || (id!=='stop'&&!nameOf(id))) return;
    const d=ack.dance, now=performance.now();
    const active=requested ? requested.cue : d.state==='playing'?d.cue:null;
    const cue=active===id?'stop':id;
    if(cue!=='stop'&&missing(d,cue))return;
    if((requested && now-requested.sent<90) || active==='stop' ||
       (cue==='stop'?!active:ack.hostGuests?.busy))return;
    const at=Date.now(), nonce=at.toString(36)+'-'+(++stamp).toString(36)+'-'+Math.random().toString(36).slice(2,9);
    if(v.cueDance?.(cue,nonce,at)) {
      requested={cue,nonce,sent:now};missUntil=0;
    } else { requested=null;missUntil=now+2800; }
    paint(v);
  }
  function paint(v) {
    const el=document.getElementById('rvDancePads');
    if(!el)return;
    const id=v.settings.mask?'':v.settings.character;
    if(holder!==id || !v.live.on){ holder=id; requested=null;last=null;missUntil=0; }
    el.hidden=!['cat07','hatter15'].includes(id);
    if(el.hidden)return;
    if(target!==el)connect(el);
    const ack=current(v), d=ack?.dance, now=performance.now();
    if(requested) {
      if (d?.nonce===requested.nonce ||
          (requested.cue==='stop'&&d?.state==='idle'&&v.st.heroAckAt>requested.sent)) requested=null;
      else if (!ack || now-requested.sent>2450) { requested=null;missUntil=now+2500; }
    }
    const playing=d?.state==='playing' && !!nameOf(d.cue), ending=d?.state==='ending';
    const cue=requested ? requested.cue : playing?d.cue:null;
    const active=cue && cue!=='stop', busy=!!ack?.hostGuests?.busy;
    // The natural return starts just before the last beat ends. Keep that
    // beat and the final lamp visible through the blend back to the host.
    const showing=playing||ending&&!!nameOf(d.cue);
    const n=showing ? Math.min(16,Math.max(1,Math.round(d.beat)||1)) : 0;
    const bpm=showing && Number.isFinite(d.bpm) ? Math.round(d.bpm) : 0;
    const unavailable=clips.filter(([k])=>missing(d,k)).map(([k])=>k);
    const msg=!v.live.on?'Turn on your avatar to dance.':
      !ack?privateFit?'Waiting for your portrait.':'Waiting for the dancer in OBS.':
      unavailable.length===clips.length?'No dance recordings available for this avatar.':
      now<missUntil?privateFit?'No reply. Check the portrait in LIVE Link.':'No reply from OBS. Check the picture.':
      requested?cue==='stop'?'Ending the dance…':'Calling '+nameOf(cue)+'…':
      ending?'Returning to your movement…':
      busy?'Finish playing with Mochi first.':
      playing?nameOf(cue)+' · Tap again to stop.':
      privateFit?'Tap to dance. Face tracking stays on. Audio is off.':'Tap to dance. Your face and audio stay live.';
    const key=[id,msg,cue,n,d?.beats,d?.count,bpm,!!requested,!!ack,busy,unavailable.join(',')].join('|');
    if(last===key)return;
    last=key;
    label('tempo',bpm?bpm+' BPM':'');
    const beats=Number.isFinite(d?.beats)&&d.beats>0&&d.beats<=40?Math.ceil(d.beats):16;
    const count=Number.isInteger(d?.count)?Math.min(beats,Math.max(1,d.count)):Math.ceil(n*beats/16);
    label('count',n?String(count).padStart(2,'0')+' / '+beats:'Motion only');
    label('hint',msg);
    for(const [i,s] of steps.entries()){
      s.classList.toggle('past',i<n-1);s.classList.toggle('now',n===i+1);
    }
    for(const b of pads) {
      const k=b.dataset.cue, on=k===cue;
      b.disabled=!ack || unavailable.includes(k) || (k==='stop'?!active:(cue==='stop'||(busy&&!on)));
      if(k!=='stop')b.setAttribute('aria-pressed',String(!!on));
      b.classList.toggle('sent',on&&!!requested);
    }
    // Update the performance desk on a confirmed change, not on every beat.
    const edge=[id,d?.state,d?.nonce,d?.cue,requested?.nonce].join('|');
    if(edge!==lastEdge){lastEdge=edge;root.RVLiveDesk?.danceChanged?.();}
  }
  root.RVDancePads=Object.freeze({paint});
})(window);
