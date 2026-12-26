// At the Golden Buzzer: when the show sounds are off, the desk says so there and one press puts them on (Dec 25,
// "Golden buzzer ... I didn't hear any word or trumpets"). In practice and on the real desk. It is gone while they are on.
// LIVE Link takes a press of this exact key as a press of Sound on (src/private-lens-port.js); it never presses itself.
(function(root){
'use strict';
const CSS='#rvBuzzSound{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;min-height:34px;margin:-7px 8px 0;'+
  'padding:2px 5px 2px 12px;border:1px solid #f0b45a;border-radius:8px;background:#2b1f12;color:#ffe9c4;font:600 15px/1.25 inherit;text-align:left;cursor:pointer}'+
  '#rvBuzzSound.row{margin:0 11px 2px;min-height:27px;padding-top:0;padding-bottom:0}#rvBuzzSound.row b{padding:1px 12px}.vol:has(+#rvBuzzSound.row:not([hidden])){display:none}'+
  '#rvBuzzSound[hidden]{display:none}#rvBuzzSound b{flex:none;padding:3px 12px;border-radius:6px;background:#f5bc6d;color:#1c1206;font-size:15px}'+
  '#rvBuzzSound:focus-visible{outline:3px solid #fff;outline-offset:2px}';
const put=(n,v)=>{if(n.textContent!==v)n.textContent=v};
const keys=new WeakMap();
function make(doc){
  const key=doc.createElement('button');key.type='button';key.id='rvBuzzSound';
  key.appendChild(doc.createElement('span'));key.appendChild(doc.createElement('b'));
  key.title='Golden Buzzer, boss music, gift and card sounds are off on this PC. Press to hear them.';
  key.addEventListener('click',e=>root.RVDeskSound?.press(e));
  return key;
}
function paint(){
  // The real desk, and the practice desk inside it, which is a sealed board of its own with its own buzzer.
  const real=root.document.getElementById('rvBoard3')?.shadowRoot;
  for(const board of [real,real?.getElementById('practiceDesk')?.shadowRoot])if(board)under(board);
}
function under(board){
  const buzzer=board.querySelector('.buzzer'),desk=root.RVDeskSound;
  if(!buzzer||!desk)return;
  let key=keys.get(board);
  if(!key)keys.set(board,key=make(root.document));
  if(!board.getElementById('rvBuzzSoundCss')){const s=root.document.createElement('style');s.id='rvBuzzSoundCss';s.textContent=CSS;board.appendChild(s)}
  // The real desk has no room under the buzzer. There the key takes the volume row above it, which does nothing while the
  // sound is off, and gives it back. Sound on also raises a fader that stands at 0. Practice has no such row.
  const row=buzzer.previousElementSibling,inRow=row===key?key.classList.contains('row'):!!row?.classList.contains('vol');
  if(inRow){if(row!==key)buzzer.before(key)}else if(buzzer.nextElementSibling!==key)buzzer.after(key);
  key.classList.toggle('row',inRow);
  const busy=desk.busy(),off=!desk.on();
  if(key.hidden===off)key.hidden=!off;
  put(key.firstChild,busy?'Loading the show sounds':'The buzzer is silent now');put(key.lastChild,busy?'Wait':'Sound on');
}
root.setInterval(()=>{try{paint()}catch{/* the buzzer itself still works */}},400);
root.RVBuzzerSound=Object.freeze({paint});
})(typeof window!=='undefined'?window:globalThis);
