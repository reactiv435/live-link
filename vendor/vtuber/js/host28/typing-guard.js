// The Review page lives in a shadow root. A listener on the window is told "a key on #rvBoard3" and never learns that it
// was typed into a text box, so every show key fired while a host wrote feedback. This listener comes first and names the
// real box. The show's own rule "never while typing" then holds for every key, old and new.
(()=>{
  'use strict';
  const NOT_TYPING=new Set(['range','checkbox','radio','button','submit','reset','color','file','image']);
  const typed=n=>!!n&&(n.tagName==='TEXTAREA'||n.tagName==='SELECT'||n.isContentEditable===true||n.tagName==='INPUT'&&!NOT_TYPING.has(String(n.type||'').toLowerCase()));
  const inside=e=>e.composedPath?.()[0]||e.target;
  const name=e=>{const inner=inside(e);if(inner!==e.target&&typed(inner))Object.defineProperty(e,'target',{configurable:true,value:inner});};
  // A box can lock or close under his fingers, for example when the website drops. The rest of that sentence is still
  // typing: it goes nowhere until he pauses, clicks, or had left the box himself.
  const PAUSE=1500;let box=null,at=0;
  const gone=n=>n.disabled===true||n.isConnected===false||n.offsetParent===null;
  window.addEventListener('pointerdown',()=>{box=null;},true);
  window.addEventListener('keydown',e=>{
    const inner=inside(e);
    if(typed(inner)){box=['Escape','Enter','Tab'].includes(e.key)?null:inner;at=e.timeStamp;return;}
    if(!box)return;
    if(e.timeStamp-at>PAUSE||!gone(box)){box=null;return;}
    at=e.timeStamp;e.preventDefault();e.stopImmediatePropagation();
  },true);
  for(const kind of ['keydown','keyup','keypress'])window.addEventListener(kind,name,true);
})();
