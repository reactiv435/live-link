// LOOK AT CAMERA (playtest22 item 24). One clear switch beside the picture. On: the character's eyes stay on the viewers while
// the host reads the screen. Only the eyes: the head keeps following the host exactly as before. It presses the page's own
// #eyes control, so the choice is saved with the host's profile (js/vtuber.js, settings.eyeChoice) and comes back next session.
(function(root){
  'use strict';
  function state({cam,eyes,group}){return cam?{on:true,can:false,why:(group?'Group camera':'Face Cam')+' shows your own eyes. Choose a character or a mask to use this.'}:{on:!!eyes,can:true,why:''};}
  if(typeof module==='object'&&module.exports){module.exports={state};return;}
  const doc=root.document;let row=null;
  function mount(){
    const stage=doc.querySelector('#rdLive .rd-monitor .rd-stage'),v=root.__vt;if(!stage||!v)return;
    if(!row){
      row=doc.createElement('div');row.className='s-row';row.innerHTML='<span><b>Look at camera</b><small></small></span><button type="button" class="s-switch" id="rdLook" role="switch" data-name="Look at camera" aria-label="Look at camera"><i></i><b>Off</b></button>';
      row.querySelector('button').addEventListener('click',()=>{
        doc.getElementById('eyes')?.click();paint();
        doc.getElementById('rdLive')?.__rvNotify?.(root.__vt.settings.eyes?'Your character looks at the viewers now. Your head still moves with you.':'Your character’s eyes follow yours now.');
      });
    }
    if(row.previousElementSibling!==stage)stage.after(row);
  }
  function paint(){
    mount();if(!row)return;const s=root.__vt.settings,q=state({cam:!!(s.mask&&s.camMode),eyes:s.eyes,group:s.groupCam===true}),b=row.querySelector('button');
    const set=(e,k,x)=>{if(e[k]!==x)e[k]=x;};
    if(b.getAttribute('aria-checked')!==String(q.on))b.setAttribute('aria-checked',String(q.on));
    set(b,'disabled',!q.can);if(q.why){if(b.dataset.why!==q.why)b.dataset.why=q.why;}else if('why' in b.dataset)delete b.dataset.why;
    set(b.lastElementChild,'textContent',q.on?'On':'Off');
    set(row.querySelector('small'),'textContent',!q.can?'Your own eyes':q.on?'Eyes on viewers':'Eyes follow yours');
  }
  setInterval(paint,300);root.RVLookCamera=Object.freeze({state,paint});
})(typeof window!=='undefined'?window:globalThis);
