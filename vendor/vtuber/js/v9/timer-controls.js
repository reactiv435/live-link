// The host controls share a presentation with the offline color book.
// The view has no network, account, storage or permission to run the clock.
(function(root){
  'use strict';
  const T=root.RVStreamTime,A=root.RVTimerArt;
  if(!A||!T)return;
  const units=[['HH','Hours',99],['MM','Minutes',59],['SS','Seconds',59]];
  const buttons=[['24h',86400],['1h',3600],['15m',900],['5m',300]];
  function mount(el,io){
    if(!el)return;
    const q=s=>el.querySelector(s);
    el.innerHTML=`<details class="rvt-wrap">
      <summary><svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="14" r="8.8"/><path d="M9 1.6h6M12 1.6v3.5M18 7l2.6-2.7M12 8v6l4 2"/></svg>
      <b>Stream timer</b><span class="rvt-badge" data-state></span><span data-digit class="rvt-num"></span><span data-live></span><i></i></summary>
      <div class="rvt-inner">
        <div class="rvt-rail">
          <div class="rvt-time">
            <div class="rvt-label"><strong>Countdown</strong><span data-info></span></div>
            <div class="rvt-set"><div class="rvt-entry" role="group" aria-label="Countdown duration">${units.map(([u,label,m])=>'<label><span>'+u+'</span><input type="text" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="'+label+'" title="'+label+', 0 to '+m+'" data-field></label>').join('<b aria-hidden="true">:</b>')}</div>
            <output role="timer" aria-live="off" class="rvt-num rvt-running" hidden></output>
            <div class="rvt-presets" role="group" aria-label="Quick durations">${buttons.map(([n,num])=>'<button type="button" data-sec="'+num+'">'+n+'</button>').join('')}</div></div>
            <div class="rvt-command"><button type="button" data-action="go" class="rvt-go">Start timer</button>
            <button type="button" data-action="stop" hidden>Reset timer</button>
            <button type="button" data-action="keep" hidden>Keep timer</button></div>
            <small data-warning role="status"></small>
          </div>
          <div class="rvt-finish">
            <div class="rvt-label"><strong>On stream</strong><label><input type="checkbox" data-show>Show timer</label></div>
            <label class="rvt-pair">Position<select data-position aria-label="Timer position">
              <option value="auto">Auto · Near sign</option><option value="left">Left of sign</option><option value="right">Right of sign</option><option value="below">Below sign</option><option value="custom">Move by hand</option>
            </select></label>
            <label class="rvt-pair">Finish<select data-cue aria-label="Finish sound">
              <option value="bell">B · Victory bells · 5s</option><option value="brass">A · Synth brass · 7s</option>
            </select></label>
            <label class="rvt-mute"><input type="checkbox" data-mute>Mute finish sound</label>
            <small data-effect></small>
          </div>
          <div class="rvt-place" hidden>
            <canvas width="360" height="640" tabindex="0" role="group" aria-label="Timer location on the private 9 by 16 preview. Drag to move or use arrow keys."></canvas>
            <div><b>Move timer</b><p>Drag or use the arrow keys. Hold Shift for larger steps.</p>
            <p data-location></p><p data-risk></p>
            <button type="button" data-action="auto">Fit near sign</button></div>
          </div>
        </div>
        <div class="rvt-foot"><span data-storage role="status"></span><span>Disconnect pauses the timer. Press Resume when you’re back.</span></div>
      </div>
    </details>`;
    const fields=Array.from(el.querySelectorAll('[data-field]'));
    const edit=q('.rvt-entry'),face=q('output'),place=q('.rvt-place'),screen=q('canvas');
    const go=q('[data-action="go"]'),stop=q('[data-action="stop"]'),keep=q('[data-action="keep"]');
    const bad=q('[data-warning]'),presets=q('.rvt-presets');
    let state=T.clean(),lastMs=state.duration,confirm=false,pointer=null,drag=null,lastWhy='',locked=false,lastSec=null;
    const set=(node,txt)=>{if(node.textContent!==txt)node.textContent=txt};
    function duration(){
      const d=fields.map(f=>/^\d{1,2}$/.test(f.value.trim())?Number(f.value):NaN);
      const v=d[0]*3600+d[1]*60+d[2];
      return Number.isInteger(v)&&d[0]<=99&&d[1]<60&&d[2]<60&&v>=1?v*1000:null;
    }
    function fill(ms){T.label(ms).split(':').forEach((v,i)=>{fields[i].value=v});}
    function setWhy(why){set(bad,why||'');bad.hidden=!why}
    function check(){
      const d=duration();
      go.disabled=state.state==='idle'?!d||locked:state.state==='paused'&&locked;
      if(!d&&state.state==='idle')setWhy('Use 01 second to 99 hours, with minutes and seconds below 60.');
      else setWhy(lastWhy);
      for(const b of presets.querySelectorAll('button'))b.setAttribute('aria-pressed',String(d===Number(b.dataset.sec)*1000));
      if(state.state==='idle'&&d)set(q('[data-digit]'),T.label(d));
      return d;
    }
    function move(){
      if(place.hidden||!q('details').open)return;
      const v=drag||state,b=A.manual(v.x??.26,v.y??.177),g=screen.getContext('2d');
      g.setTransform(.5,0,0,.5,0,0);
      g.fillStyle='#0c101c';g.fillRect(0,0,720,1280);
      const img=io.thumb?.();
      if(img?.naturalWidth){
        g.save();g.globalAlpha=.68;
        try{g.drawImage(img,0,0,720,1280)}catch{}
        g.restore();
      }
      g.fillStyle='#4b213aa3';g.fillRect(0,0,720,146);g.fillRect(617,146,103,616);g.fillRect(0,762,720,518);
      g.strokeStyle='#f2f3ff7a';g.lineWidth=3;g.setLineDash([10,9]);g.strokeRect(23,146,594,616);g.setLineDash([]);
      g.textAlign='center';g.fillStyle='#f6f1ff';g.font='700 34px Bahnschrift, sans-serif';
      g.fillText('TikTok controls',355,84);g.fillText('Chat',336,1030);
      A.plate(g,state,b,lastMs,-1,root.RVColours.paint(io.accent?.()));
      set(q('[data-location]'),Math.round((b.x+b.w/2)/7.2)+'% across · '+Math.round((b.y+b.h/2)/12.8)+'% down');
      const hazard=A.risky(b);
      q('[data-risk]').dataset.warn=String(hazard);
      set(q('[data-risk]'),hazard?'TikTok may cover the clock here.':'The clock moves aside for faces, signs and votes.');
    }
    function draw(s,ms,info={},replace=false){
      const prior=state;state=s;lastMs=ms;
      const idle=s.state==='idle',running=s.state==='running',status=info.done?'Finished':idle?'Off':running?'Running':'Paused';
      if(prior.id!==s.id||prior.state!==s.state||replace){confirm=false;pointer=null;drag=null}
      const sig=q('[data-state]');
      set(sig,status);sig.dataset.kind=info.done?'finished':s.state;
      const stamp=T.label(info.done?0:ms);
      set(q('[data-digit]'),stamp);set(face,stamp);
      set(q('[data-info]'),idle?'Hours · Minutes · Seconds':'Started at '+T.label(s.duration));
      set(q('[data-live]'),!s.show?'Private':s.sound?'Sound on':'Muted');
      if(replace||s.duration!==prior.duration||prior.state!==s.state)fill(s.duration);
      face.hidden=idle;edit.hidden=presets.hidden=!idle;stop.hidden=idle;keep.hidden=!confirm;
      set(go,running?'Pause':idle?'Start timer':'Resume');set(stop,confirm?'Confirm reset':'Reset timer');
      stop.classList.toggle('is-confirm',confirm);
      q('[data-show]').checked=s.show;q('[data-mute]').checked=!s.sound;
      q('[data-position]').value=s.position;q('[data-cue]').value=s.cue;
      q('[data-position]').disabled=!s.show;q('[data-cue]').disabled=!s.show||!s.sound;
      q('[data-mute]').disabled=!s.show;
      place.hidden=s.position!=='custom'||!s.show;
      set(q('[data-effect]'),s.show?'At zero, gold confetti and a Mochi cheer.':'Private countdown. No picture or celebration on stream.');
      set(q('[data-storage]'),info.storage||'');
      lastWhy=running?'':info.why||'';locked=!!info.locked;
      check();
      if(info.done)set(q('[data-digit]'),T.label(0));
      if(!place.hidden&&(replace||s!==prior||Math.ceil(ms/1000)!==lastSec))move();
      lastSec=Math.ceil(ms/1000);
    }
    function act(k,data){confirm=false;io.act(k,data)}
    fields.forEach((f,i)=>{
      f.onfocus=()=>f.select();
      f.oninput=()=>{f.value=f.value.replace(/[^0-9]/g,'').slice(0,2);check()};
      f.onchange=()=>{
        f.value=(f.value||'0').padStart(2,'0');const val=check();
        if(val&&state.state==='idle'&&val!==state.duration)act('duration',val);
      };
      f.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();f.blur();go.focus()}};
    });
    el.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled||!el.contains(b))return;
      const a=b.dataset.action;
      if(b.dataset.sec){const val=Number(b.dataset.sec)*1000;fill(val);act('duration',val)}
      if(a==='go'){
        if(state.state==='idle'){const val=check();if(val)act('start',val)}
        else act(state.state==='running'?'pause':'resume');
      }
      if(a==='stop'&&!confirm){confirm=true;keep.hidden=false;stop.classList.add('is-confirm');set(stop,'Confirm reset');keep.focus()}
      else if(a==='stop')act('reset');
      if(a==='keep'){confirm=false;keep.hidden=true;stop.classList.remove('is-confirm');set(stop,'Reset timer');stop.focus()}
      if(a==='auto')act('options',{position:'auto'});
    });
    q('[data-show]').onchange=e=>act('options',{show:e.target.checked});
    q('[data-mute]').onchange=e=>act('options',{sound:!e.target.checked});
    q('[data-position]').onchange=e=>{
      const position=e.target.value;
      act('options',position==='custom'?{position,x:.22,y:.153}:{position});
      if(position==='custom'){io.refresh?.();screen.focus();move()}
    };
    q('[data-cue]').onchange=e=>act('options',{cue:e.target.value});
    q('details').ontoggle=e=>{if(e.target.open&&!place.hidden){io.refresh?.();move()}};
    function point(x,y){
      const b=A.manual(x,y);
      return {position:'custom',x:(b.x+b.w/2)/720,y:(b.y+b.h/2)/1280};
    }
    function locate(e){
      const b=screen.getBoundingClientRect();
      drag=point((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
      move();
    }
    screen.onpointerdown=e=>{
      if(pointer!==null||e.button!==0)return;
      pointer=e.pointerId;screen.setPointerCapture(pointer);locate(e);
    };
    screen.onpointermove=e=>{if(e.pointerId===pointer)locate(e)};
    screen.onpointerup=e=>{
      if(e.pointerId!==pointer)return;
      locate(e);const v=drag;pointer=null;drag=null;act('options',v);
    };
    screen.onpointercancel=screen.onlostpointercapture=e=>{
      if(e.pointerId===pointer){pointer=null;drag=null;move()}
    };
    screen.onkeydown=e=>{
      const k=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key);
      if(k<0)return;
      e.preventDefault();e.stopPropagation();
      const d=e.shiftKey?24:4;
      act('options',point(state.x+(k<2?(k===0?-d:d)/720:0),state.y+(k>1?(k===2?-d:d)/1280:0)));
    };
    fill(T.DAY);
    return {draw,move};
  }
  root.RVTimerControls=Object.freeze({mount});
})(globalThis);
