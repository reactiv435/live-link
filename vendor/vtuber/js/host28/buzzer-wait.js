// The Golden Buzzer in the real show: the website has to say yes first, and that takes a moment (Dec 25, "It's delayed").
// From the press that sends it, the picture and the speaker wait with the host: a drum roll and a card that promises
// nothing (js/v9/review-moments.js). The website's own award then brings the trumpets and the gold. When it says no, or
// nothing, the wait ends quietly and the host reads so at the buzzer.
// The review board marks its buzzer: pending (sent), looking (only asks whether it was given), unknown (no answer yet),
// confirmed. data-answer="no" stands there when the website itself refused. Silence is never called a no: the award may have
// been given, and then the website's own card still brings the gold. This file only reads those marks.
(function(root){
'use strict';
const LATE=7000;                 // a yes whose card never reaches the picture
let key=null,watch=null,was='',told=false,open=false,timer=0,note=null;
const send=on=>{const v=root.__vt;if(!v?.v8Cmd||!v.live?.on)return false;v.v8Cmd({action:'review-card',kind:'wait',on,at:Date.now()});return true};
function say(text){
  if(!text){if(note)note.hidden=true;return}
  if(!note||note.parentNode!==key.parentNode){
    note?.remove();note=root.document.createElement('div');note.id='rvBuzzWait';note.setAttribute('role','status');
    note.style.cssText='position:absolute;z-index:6;box-sizing:border-box;padding:6px 12px;border:1px solid #f0b45a;border-radius:8px;background:#2b1f12;color:#ffe9c4;font:600 15px/1.3 inherit;pointer-events:none';
    key.parentNode.appendChild(note);
  }
  note.hidden=false;note.textContent=text;
  note.style.left=key.offsetLeft+'px';note.style.width=key.offsetWidth+'px';note.style.top=key.offsetTop-note.offsetHeight-4+'px';
  root.clearTimeout(timer);timer=root.setTimeout(()=>say(''),9000);
}
function read(){
  const now=key?.dataset.state||'';
  if(now===was)return;
  was=now;
  if(now==='pending'){root.clearTimeout(timer);say('');open=told=send(true);return}
  if(now==='looking'||!open)return;
  const rolling=told;told=false;
  if(now==='confirmed'){open=false;say('');root.clearTimeout(timer);if(rolling)timer=root.setTimeout(()=>send(false),LATE);return}
  if(rolling)send(false);
  if(now==='unknown')return say('No answer yet. Viewers see the gold only if the website confirms it.');
  open=false;say(key.dataset.answer==='no'?'Not confirmed. Viewers saw no award.':'');
}
function find(){
  const next=root.document.getElementById('rvBoard3')?.shadowRoot?.querySelector('.buzzer[data-action="gold"]')||null;
  if(next===key&&next)return;
  watch?.disconnect();watch=null;key=next;
  if(!key){if(told){told=false;send(false)}was='';return}
  watch=new root.MutationObserver(()=>{try{read()}catch{/* the board's own words are there */}});
  watch.observe(key,{attributes:true,attributeFilter:['data-state']});read();
}
root.setInterval(()=>{try{find()}catch{/* looks again */}},500);
root.RVBuzzerWait=Object.freeze({find});
})(typeof window!=='undefined'?window:globalThis);
