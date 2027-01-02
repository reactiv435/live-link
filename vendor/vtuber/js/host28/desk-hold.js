// The host's own monitor while no fresh picture is in (playtest22 items 16 to 18). It used to drop to an empty box that said
// "Waiting for picture". Now the last picture stays up, dimmed, behind the turning gear and atom, with words that say where
// the change is going, and after a few seconds what to do about it.
(function(root){
  'use strict';
  const LONG=6500;
  // The show refuses to start without a camera (one-click.js applyOn): a key that does nothing is never offered.
  const noCamera=v=>{const d=v?.st?.srv?.delivery;return !!(d&&!v.live?.on&&d.privatePreview===true&&d.sceneReady===false);};
  function words({on,cam,name,waited=0,obs,noCamera}){
    if(!on&&noCamera)return {title:'Pick your camera first',text:'In Setup, press Use a camera, or open RV Tracker on your phone.',fix:'camera',start:false};
    if(!on)return {title:'Ready when you are',text:obs?'Press Start portrait. OBS is linked, so OBS can show it.':'Press Start portrait to see yourself here.',fix:'',start:true};
    if(waited<LONG)return {title:'Switching to '+(name||'your look'),text:'Viewers see your last picture with our emblem until it is ready.',fix:'',start:false};
    if(cam)return {title:'No camera picture yet',text:'Open RV Tracker on your phone, or pick a camera in Setup. Viewers see our emblem.',fix:'camera',start:false};
    return {title:'Still loading '+(name||'your look'),text:'Viewers see our emblem. If this stays, press Restart picture in Troubleshoot.',fix:'repair',start:false};
  }
  // The look the host chose would not come up, and the show moved on with another picture (js/host28/stage-hold.js). The desk says so.
  const LOOKS={neoncat:'Neon Kitty',toxiccat:'Toxic Cat',conjure:'Conjure',hatter:'Hatter',classic:'the classic Mask'};
  function lateWords(late){
    if(!late?.look)return null;
    const mask=late.look.startsWith('mask:'),name=mask?LOOKS[late.look.slice(5)]||'Your Mask':'Your host';
    return {text:name+(late.why==='slow'?' is still loading':' did not load')+'. Viewers see '+(late.kind==='plain'||!mask?'the classic Mask':'Ryo')+' for now.',button:'Try again'};
  }
  function lateNote(stage,content){
    const doc=stage.ownerDocument,note=doc.createElement('div'),text=doc.createElement('span'),key=doc.createElement('button');
    note.className='rd-latelook';note.hidden=true;note.setAttribute('role','status');key.type='button';note.append(text,key);stage.append(note);
    let asked=0;
    key.onclick=()=>{asked=performance.now();root.__vt?.v8Cmd?.({action:'look-retry'});paint();};
    function paint(){
      const v=root.__vt,st=v?.st,t=performance.now();
      const ack=st&&v.live?.on?[[st.maskAck,st.maskAckAt],[st.heroAck,st.heroAckAt]].filter(a=>a[0]&&t-a[1]<2900).sort((a,b)=>b[1]-a[1])[0]?.[0]:null;
      const w=lateWords(ack?.late),busy=asked&&t-asked<3000;
      note.hidden=!w;if(!w)return;
      content(text,w.text);content(key,busy?'Trying…':w.button);key.disabled=!!busy;
    }
    setInterval(paint,500);
  }
  function mount({stage,photo,wait,content}){
    const doc=stage.ownerDocument,E=root.RVEmblem,hold=doc.createElement('canvas');
    hold.id='rdHold';hold.width=360;hold.height=640;hold.hidden=true;hold.setAttribute('aria-hidden','true');photo.after(hold);
    const art=wait.querySelector('.rd-atom');if(art&&E){art.insertAdjacentHTML('afterend',E.html('',true));art.remove();}
    const fix=doc.createElement('button');fix.type='button';fix.className='rd-holdfix';fix.hidden=true;wait.append(fix);
    let shown=false,since=0,was='';
    lateNote(stage,content);
    fix.onclick=()=>{const nav=stage.closest('#rdLive')?.querySelector(`nav button[data-do="${fix.dataset.to}"]`);nav?.click();};
    return {
      /** a picture is on the monitor */
      live(){if(!shown){shown=true;}since=0;if(!hold.hidden)hold.hidden=true;},
      /** none is. s = { on, cam, name, obs, key } */
      waiting(s){
        const t=performance.now();
        if(shown){
          shown=false;
          if(s.on)try{hold.width=photo.width;hold.height=photo.height;hold.getContext('2d').drawImage(photo,0,0);hold.hidden=false;}catch{hold.hidden=true;}
        }
        if(!s.on&&!hold.hidden){hold.width=hold.width;hold.hidden=true;}   // a paused portrait keeps nothing of the host
        if(!since||was!==s.key){since=t;was=s.key;}
        const w=words({...s,waited:t-since});
        content(wait.querySelector('b'),w.title);content(wait.querySelector('small'),w.text);
        fix.hidden=!w.fix;
        if(w.fix){fix.dataset.to=w.fix==='camera'?'setup':'repair';content(fix,w.fix==='camera'?'Open Setup':'Open Troubleshoot');}
        wait.dataset.held=hold.hidden?'no':'yes';
        return w;
      }
    };
  }
  const api={words,lateWords,noCamera,mount,LONG};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVDeskHold=api;
})(typeof window!=='undefined'?window:globalThis);
