// OPENING (playtest22 item 23). One meaning everywhere: the countdown card, then the opening.
// It used to look dead for three reasons: with the portrait paused its key was grey and silent; the desk monitor never showed
// the countdown viewers were seeing; and the "Opener" cue (Home key) played a 12 second title that exists on masks only while
// saying "OPENER is running" on every look. Now each of those presses comes here, and the answer is checked against the picture.
(function(root){
  'use strict';
  function rule({on,up,scope,missing}){
    if(up)return {can:true,up:true,why:''};
    if(missing)return {can:false,up:false,why:'The countdown is not in this build.',fix:''};
    if(scope==='review_only_v1')return {can:false,up:false,why:'Opening is off in a review rehearsal, so nothing reaches viewers by accident. Close this and open the full Show to use it.',fix:''};
    if(!on)return {can:false,up:false,why:'Press Start portrait first. The countdown plays over your picture.',fix:'resume'};
    return {can:true,up:false,why:''};
  }
  function verdict({want,up,age}){
    if(want==='off')return up&&age<4500?'wait':up?'failed':'stopped';
    return up?'started':age<4500?'wait':'failed';
  }
  // a slow computer can start the countdown after the desk has given up on it: then say so, and do not leave the old message standing
  const late=({failedAt,now,up})=>!!failedAt&&up&&now-failedAt<60000;
  const api={rule,verdict,late};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const doc=root.document,$=id=>doc.getElementById(id);
  const mmss=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  const say=m=>{const d=$('rdLive');if(d?.__rvNotify)d.__rvNotify(m);const h=$('rdHelp');if(h)h.textContent=m;};
  function ack(){
    const v=root.__vt;if(!v)return null;const t=performance.now(),s=v.settings,page=s.mask?v.st.maskAck:v.st.heroAck,at=s.mask?v.st.maskAckAt:v.st.heroAckAt;
    if(!page||t-at>3500)return null;
    const list=[page.showAny,s.mask?page.show:null].filter(Boolean);
    return list.find(q=>q.state==='card')||list[0]||null;
  }
  function state(){
    const v=root.__vt,b=$('showStart'),a=ack();
    return {...rule({on:!!v?.live?.on,up:a?.state==='card',scope:root.document.querySelector('#rdLink')?.dataset.hardware==='yes'?'':root.RVReviewActions?.site?.()?.review_scope,missing:!b}),left:a?.left||0};
  }
  let ask=null,chip=null,failedAt=0;
  function pulse(k){const b=k&&doc.querySelector(`#rdLive button[data-do="${k}"]`);if(!b||b.hidden)return;b.classList.remove('rd-lookhere');void b.offsetWidth;b.classList.add('rd-lookhere');setTimeout(()=>b.classList.remove('rd-lookhere'),2600);}
  function press(){
    const s=state();
    if(!s.can){say(s.why);pulse(s.fix);return false;}
    $('showStart').click();return true;
  }
  function paint(){
    const s=state(),stage=doc.querySelector('#rdLive .rd-stage');
    if(ask){
      const r=verdict({want:ask.want,up:s.up,age:performance.now()-ask.at});
      if(r!=='wait'){
        const want=ask;ask=null;
        failedAt=r==='failed'&&want.want==='card'?performance.now():0;
        if(r==='started')say('Opening is on screen. Viewers see the countdown now.');
        if(r==='stopped'&&want.want==='off')say('Opening cancelled.');
        if(r==='failed')say(want.want==='off'?'The countdown is still up. Press Opening again to cancel it.':'The countdown did not reach the audience picture. Open Troubleshoot, press Restart picture, then try again.');
      }
    }
    if(late({failedAt,now:performance.now(),up:s.up})){failedAt=0;say('Opening is on screen now. It took a moment. Viewers see the countdown.');}
    if(!stage)return;
    if(!chip){
      chip=doc.createElement('button');chip.type='button';chip.id='rdOpening';chip.hidden=true;chip.innerHTML='<i></i><span>Opening</span><b></b><em>Cancel</em>';
      chip.title='The countdown viewers see right now. Press to cancel it.';chip.onclick=press;stage.append(chip);
    }
    const waiting=ask?.want==='card',show=s.up||waiting;
    if(chip.hidden===show)chip.hidden=!show;
    if(show){const t=s.up?mmss(s.left):'starting…';if(chip.children[2].textContent!==t)chip.children[2].textContent=t;}
  }
  doc.addEventListener('click',e=>{
    if(e.target?.id!=='showStart'||e.target.disabled)return;
    const up=state().up;ask={want:up?'off':'card',at:performance.now()};setTimeout(paint,0);
  },true);
  setInterval(paint,250);
  root.RVOpening=Object.freeze({...api,state,press});
})(typeof window!=='undefined'?window:globalThis);
