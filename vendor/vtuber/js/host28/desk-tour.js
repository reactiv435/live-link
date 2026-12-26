// FIRST-RUN TOUR (playtest22 item 64). Six short stops on the real desk. Skip it at any time; replay it from the ? button.
// It only points. Nothing it does presses a control, and it never opens over a live room, a dialog or a face scan.
(function(root){
  'use strict';
  const STEPS=[
    {title:'Welcome to LIVE Link',text:'Six quick stops and you know your way around. Skip any time. You can replay this from the ? button at the top.'},
    {at:'.rd-monitor .rd-stage',title:'Your picture',text:'This is what viewers see. Press Start portrait to show your character or your camera.'},
    {at:'#rdLook',row:true,title:'Look at camera',text:'Keep it on and your character looks at the viewers, even while you read the screen.'},
    {at:'.pp-switch',title:'Hand effects',text:'One switch turns on everything your hands can do. Then pick Fire or Space, or open the Spellbook.'},
    {at:'[data-cue="opener"]',title:'Start the show',text:'Press Opening. Viewers see a countdown, then your entrance. Press it again to cancel.'},
    {at:'[data-bk="help"]',title:'Not sure what something does?',text:'Hold the mouse over any control and it tells you. If one is grey, press it and it says why.'}];
  const KEY='rv-tour-seen';
  const due=({seen,desk,page,live,dialog})=>!seen&&!!desk&&page==='perform'&&!live&&!dialog;
  function step(i,by,n,has){for(let k=i+by;k>=0&&k<n;k+=by)if(has(k))return k;return by>0?-1:i;}
  const api={STEPS,due,step};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const doc=root.document,desk=()=>doc.getElementById('rdLive');let box=null,at=0,raf=0,back=null;
  const seen=v=>{try{if(v)localStorage.setItem(KEY,'1');return localStorage.getItem(KEY)==='1';}catch{return true;}};
  const target=i=>{const s=STEPS[i];if(!s.at)return null;for(const e of desk()?.querySelectorAll(s.at)||[])if(e.getClientRects().length)return s.row?e.parentElement:e;return null;};
  const has=i=>!STEPS[i].at||!!target(i);
  function place(){
    if(!box)return;const t=target(at),r=t?.getBoundingClientRect(),W=innerWidth,H=innerHeight,ring=box.querySelector('.tour-ring'),card=box.querySelector('.tour-card'),w=card.offsetWidth,h=card.offsetHeight;
    ring.hidden=!r;let x=(W-w)/2,y=(H-h)/2;
    if(r){
      const p=7;ring.style.cssText=`left:${r.left-p}px;top:${r.top-p}px;width:${r.width+2*p}px;height:${r.height+2*p}px`;
      if(r.left-w-26>8&&r.height>200){x=r.left-w-26;y=r.top+r.height/2-h/2;}
      else{x=r.left+r.width/2-w/2;y=r.bottom+24+h<H-8?r.bottom+24:r.top-24-h;}
      x=Math.max(12,Math.min(W-w-12,x));y=Math.max(12,Math.min(H-h-12,y));
    }
    card.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;raf=setTimeout(place,250);
  }
  function show(){
    const s=STEPS[at],real=STEPS.map((_,i)=>i).filter(has),last=step(at,1,STEPS.length,has)<0;
    box.dataset.first=at?'no':'yes';target(at)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    box.querySelector('h2').textContent=s.title;box.querySelector('p').textContent=s.text;
    box.querySelector('.tour-dots').innerHTML=real.map(i=>`<i${i===at?' data-on':''}></i>`).join('');
    box.querySelector('.tour-dots').setAttribute('aria-label',`Stop ${real.indexOf(at)+1} of ${real.length}`);
    box.querySelector('[data-tour=back]').hidden=!at;box.querySelector('[data-tour=skip]').hidden=last;
    const n=box.querySelector('[data-tour=next]');n.textContent=last?'Done':at?'Next':'Show me around';clearTimeout(raf);place();n.focus({preventScroll:true});
  }
  function stop(){clearTimeout(raf);seen(true);box?.remove();box=null;back?.focus?.({preventScroll:true});back=null;}
  function start(){
    if(box||!desk())return;root.RVDeskHelp?.hide?.();back=doc.activeElement;desk().querySelector('nav button[data-do="perform"]')?.click();at=0;
    box=doc.createElement('div');box.id='rvTour';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Show me around');
    box.innerHTML=`<div class="tour-ring" hidden></div><section class="tour-card"><div class="tour-mark">${root.RVEmblem?.html?.('112px',true)||''}</div><h2></h2><p></p><footer><button type="button" data-tour="skip">Skip</button><span class="tour-dots" role="img"></span><button type="button" data-tour="back">Back</button><button type="button" data-tour="next">Next</button></footer></section>`;
    root.RVEmblem?.style?.(doc);doc.body.append(box);
    box.addEventListener('click',e=>{const k=e.target.closest('[data-tour]')?.dataset.tour;if(!k)return;
      if(k==='skip')return stop();const n=step(at,k==='back'?-1:1,STEPS.length,has);if(n<0)return stop();at=n;show();});
    box.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')stop();
      if(e.key==='Tab'){const b=[...box.querySelectorAll('button')].filter(x=>!x.hidden),i=b.indexOf(doc.activeElement);e.preventDefault();b[(i+(e.shiftKey?-1:1)+b.length)%b.length].focus();}});
    show();
  }
  doc.addEventListener('click',e=>{if(!e.target.closest?.('[data-bk="tour"]'))return;e.preventDefault();doc.querySelector('[data-bk="helpclose"]')?.click();setTimeout(start,60);},true);
  const wait=setInterval(()=>{
    if(seen()){clearInterval(wait);return;}
    const d=desk(),v=root.__vt;if(!d||!v)return;
    const dialog=!!doc.querySelector('dialog[open],[role=dialog]:not([hidden]):not(#rvTour):not(#rvSoundSheet)')&&[...doc.querySelectorAll('dialog[open],[role=dialog]:not([hidden])')].some(e=>e.getClientRects().length);
    if(due({seen:false,desk:!d.hidden&&d.getClientRects().length,page:d.dataset.page,live:v.st?.srv?.roomLive===true,dialog})){clearInterval(wait);start();}
  },1200);
  root.RVDeskTour=Object.freeze({...api,start,stop,open:()=>!!box});
})(typeof window!=='undefined'?window:globalThis);
