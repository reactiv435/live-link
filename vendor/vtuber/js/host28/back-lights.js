// BACK LIGHTS: the switch for the moving lamps, beams, lasers, sparks and fire drawn behind the host (js/v9/light-show.js).
// One setting (js/vtuber.js settings.backLights, saved on this computer, on from the start), shown wherever a host picks a world:
//   the Worlds box of the board (Venue in Simple and Split), the Worlds tab, the "All worlds" drawer. The Lights bank and the older
//   boards press the deck's own "Back lights" (js/v9-deck.js), which is the same setting.
// "Stage lights" is another thing: a short light cue of two private 3D hosts.
(function(root){
  'use strict';
  const PLAIN={green:'Green',black:'Black',transparent:'Clear'};
  /** what the switch says. It always works: a choice made where no lights are drawn counts from the next world on. */
  function state(s,bg){
    const on=s.backLights!==false;
    return {on,sub:s.mask&&s.camMode?'Not on Face Cam':PLAIN[bg]?'Not on '+PLAIN[bg]:on?'Behind you':'Just your world'};
  }
  if(typeof module==='object'&&module.exports){module.exports={state};return;}
  const doc=root.document,all=[];
  const SWITCH=id=>`<button type="button" class="s-switch" id="${id}" role="switch" aria-checked="true" data-name="Back lights" aria-label="Back lights"><i></i><b>On</b></button>`;
  const WORDS='<span><b>Back lights</b><small></small></span>';
  function make(id,cls){
    const row=doc.createElement('div');row.className=cls;row.innerHTML=WORDS+SWITCH(id);
    row.querySelector('button').addEventListener('click',()=>{
      const v=root.__vt;if(!v?.setBackLights)return;
      v.setBackLights(v.settings.backLights===false);paint();
      doc.getElementById('rdLive')?.__rvNotify?.(v.settings.backLights?'Back lights are on. They move to the music behind you.':'Back lights are off. Your world stays as it is.');
    });
    all.push(row);return row;
  }
  let board,tab,drawer;
  function mount(){
    const trio=doc.querySelector('#rdLive .rd-venue .rd-trio'),now=doc.querySelector('#wpRoot .wp-now'),head=doc.querySelector('#wpDrawer>header');
    if(trio){board??=make('rdBackLights','bl-cell');if(board.parentNode!==trio)trio.append(board);}
    if(now){tab??=make('wpBackLights','s-row bl-row');if(tab.previousElementSibling!==now)now.after(tab);}
    if(head){drawer??=make('wpBackLights2','s-row bl-row');if(drawer.parentNode!==head)head.querySelector('.wp-auto').before(drawer);}
  }
  const put=(e,k,x)=>{if(e[k]!==x)e[k]=x;};
  function paint(){
    const v=root.__vt;if(!v?.settings)return;
    mount();if(!all.length)return;
    const s=v.settings;let bg=s.mask?s.maskBg:s.hostWorld||s.bg;
    try{const sh=v.shown?.();if(sh)bg=s.mask?sh.maskBg||bg:s.hostWorld||sh.bg||bg;}catch{/* the saved one */}
    const q=state(s,bg);
    for(const row of all){
      const b=row.querySelector('button');
      if(b.getAttribute('aria-checked')!==String(q.on))b.setAttribute('aria-checked',String(q.on));
      put(b.lastElementChild,'textContent',q.on?'On':'Off');put(row.querySelector('small'),'textContent',q.sub);
    }
  }
  setInterval(paint,300);root.RVBackLights=Object.freeze({state,paint});
})(typeof window!=='undefined'?window:globalThis);
