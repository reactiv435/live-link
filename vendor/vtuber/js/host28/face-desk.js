// Face Cam desk extras: the Eye color switch with its colors and, in the panel heading, the real
// face that sets off the pad under the pointer. It keeps one saved choice and
// sends it with the ordinary picture message. No camera, network or storage.
(function(root){
'use strict';
// id, name, outer ring, middle, near the pupil
const COLORS=[
 ['natural','Natural','#4a3020','#8a5a34','#b98550'],['blue','Blue','#1c3b66','#4c80bd','#9cc3e4'],['ice','Ice','#4d6e84','#9fc6dc','#e2f1f7'],
 ['green','Green','#25412a','#5d8a52','#b0bf78'],['hazel','Hazel','#3f3a1f','#8a6b35','#c79a4c'],['honey','Honey','#6b3a0e','#c98327','#f3c566'],
 ['violet','Violet','#382763','#7a5bb8','#bda4e6'],['grey','Grey','#3c444b','#87929b','#cbd3d8'],['ruby','Ruby','#4a0610','#b01c2b','#ee6a5c'],
 ['static','Static','#3a3d42','#c9ccd1','#f4f4f2'],['spiral','Spiral','#5a0713','#f3d9a4','#c2182b']];
const HOW={peek:'Eyes up, brows up',tears:'Hold a sad face',sly:'Smirk, one brow up',heat:'Scowl, tight lips',huh:'Squint, one brow up',
 glee:'Big squinty smile',laugh:'Laugh, teeth out',shock:'Gasp, brows up'};
// What the picker says about the picture that is on now.
const NOTE={
 off:'Nothing colors your eyes. They stay the way your camera sees them, in every effect.',
 plain:'Tints your own eyes on the show picture. It follows your gaze and hides when you blink.',
 obs:'Through an OBS webcam the color shows while you hold still, and hides while you move or blink.',
 none:'Eye color needs the graphics card, and OBS is drawing this picture without it. In OBS open Settings, then Advanced, and turn on Browser Source Hardware Acceleration. Then restart OBS.'};
const noteFor=c=>c?.on&&c.eyes==='none'?'none':c?.on&&c.source==='obs'?'obs':'plain';
const known=id=>COLORS.some(c=>c[0]===id)?id:'natural';
// Off is the start for everyone and is saved as 'natural'. Anything else was pressed by the host.
const FIRST='blue';
const iris=([,,a,b,d])=>'--eye-a:'+a+';--eye-b:'+b+';--eye-d:'+d;
function mount(face,v){
 const doc=face?.ownerDocument,head=face?.querySelector?.('h3');if(!doc||!head||!v?.settings)return null;
 // The pads have no room for a second line at any window size, so the heading
 // tells one pad's face at a time: the one under the pointer or the keyboard.
 const pads=face.querySelector('.pp-grid'),name=head.firstChild,tip=doc.createElement('span'),word=doc.createElement('span');
 if(name?.nodeType===3){const t=doc.createElement('span');t.className='fd-title';name.before(t);t.append(name);}
 tip.className='fd-how';tip.setAttribute('aria-hidden','true');tip.append('Do this: ',word);head.prepend(tip);
 for(const b of face.querySelectorAll('[data-pp]'))b.setAttribute('aria-description',HOW[b.dataset.pp.slice(5)]||'');
 const tell=b=>{const how=b?HOW[b.dataset.pp.slice(5)]:'';if(how&&word.textContent!==how)word.textContent=how;face.toggleAttribute('data-how',!!how);};
 pads?.addEventListener('pointerover',e=>{const b=e.target.closest?.('[data-pp]');if(b)tell(b);});
 pads?.addEventListener('pointerleave',()=>tell(null));
 pads?.addEventListener('focusin',e=>{const b=e.target.closest?.('[data-pp]');if(b?.matches(':focus-visible'))tell(b);});
 pads?.addEventListener('focusout',()=>tell(null));
 const key=doc.createElement('button');key.type='button';key.className='pp-eye';key.setAttribute('aria-haspopup','true');key.setAttribute('aria-expanded','false');
 key.innerHTML='<i class="fd-iris" aria-hidden="true"></i><span>Eye color</span><b></b>';
 head.querySelector('.pp-enable')?.before(key);
 const box=doc.createElement('div');box.className='fd-eyes';box.hidden=true;box.setAttribute('role','group');box.setAttribute('aria-label','Eye color');
 box.innerHTML='<button type="button" class="fd-switch" data-eye-switch role="switch" aria-checked="false"><span>Color on my eyes</span><i aria-hidden="true"></i><b>Off</b></button>'+
  '<div class="fd-row" hidden>'+COLORS.filter(c=>c[0]!=='natural').map(c=>'<button type="button" data-eye="'+c[0]+'" style="'+iris(c)+'" aria-pressed="false"><i class="fd-iris" aria-hidden="true"></i><span>'+c[1]+'</span></button>').join('')+
  '</div><p></p>';
 face.append(box);
 const words=box.querySelector('p'),flip=box.querySelector('[data-eye-switch]'),row=box.querySelector('.fd-row'),state=key.querySelector('b');let note='',eleven='',seen=null;
 // While the picker is open the pads are out of sight, so nothing half cut shows around it.
 const open=on=>{on=!!on;box.hidden=!on;face.toggleAttribute('data-picking',on);if(on&&pads?.offsetTop)box.style.top=pads.offsetTop+'px';
  key.setAttribute('aria-expanded',String(on));if(on)flip.focus?.();};
 // cam: what the picture says about Face Cam now (cameraFx)
 function sync(cam=seen){
  seen=cam;
  // The desk is drawn at one size and zoomed to fit the window. --fd-11 is 11 px on the real screen.
  const px=Math.min(18,Math.ceil(110/(face.currentCSSZoom||1))/10)+'px';
  if(px!==eleven){eleven=px;face.style?.setProperty?.('--fd-11',px);}
  const id=known(v.settings.eyeColor),c=COLORS.find(q=>q[0]===id),on=id!=='natural',n=on?noteFor(cam):'off';
  if(n!==note){note=n;box.dataset.note=n;words.textContent=NOTE[n];key.toggleAttribute('data-blocked',n==='none');key.dataset.eye='';}
  if(key.dataset.eye!==id){key.dataset.eye=id;key.setAttribute('style',iris(c));key.toggleAttribute('data-off',!on);state.textContent=on?'On':'Off';
   flip.setAttribute('aria-checked',String(on));flip.querySelector('b').textContent=on?'On':'Off';row.hidden=!on;const say='Eye color: '+(on?c[1]:'Off');
   key.title=note==='none'?'Eye color is not showing. Press to see why.':say;key.setAttribute('aria-label',note==='none'?'Eye color is not showing':say);
   for(const b of box.querySelectorAll('[data-eye]'))b.setAttribute('aria-pressed',String(b.dataset.eye===id));}
 }
 function pick(id){if(known(id)!==id)return false;v.settings.eyeColor=id;if(id!=='natural')v.settings.eyeColorLast=id;v.claim?.();v.save?.();v.sendAvatar?.();sync();return true;}
 // On brings back the color they had. Off means nothing in the show touches their eyes (js/v9/rv28-camera.js).
 const last=()=>{const id=known(v.settings.eyeColorLast);return id==='natural'?FIRST:id;};
 const turn=()=>{const id=known(v.settings.eyeColor);if(id!=='natural')v.settings.eyeColorLast=id;return pick(id==='natural'?last():'natural');};
 key.addEventListener('click',()=>open(box.hidden));
 box.addEventListener('click',e=>{if(e.target.closest?.('[data-eye-switch]')){turn();return;}const b=e.target.closest?.('[data-eye]');if(b)pick(b.dataset.eye);});
 face.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){open(false);key.focus?.();}});
 doc.addEventListener?.('pointerdown',e=>{if(!box.hidden&&!box.contains(e.target)&&!key.contains(e.target))open(false);});
 sync();return {sync,pick,open,key,box};
}
root.RVFaceDesk=Object.freeze({mount,noteFor,COLORS,HOW,NOTE});
if(typeof module==='object'&&module.exports)module.exports=root.RVFaceDesk;
})(typeof window==='object'?window:globalThis);
