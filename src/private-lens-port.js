'use strict';
// Both pages run in isolated sessions. Pass only typed, host-scoped commands
// and the lens port. Never Electron objects, cookies, frame URLs or keys.
const { ipcRenderer, contextBridge } = require('electron');
if (process.isMainFrame && ['http://127.0.0.1:18791','http://127.0.0.1:8797'].includes(location.origin)) {
  if (location.pathname === '/vtuber.html' && /^\?private29=[a-f0-9]{64}$/.test(location.search)) {
    // Face point repair is a single fixed host action, never a settings
    // bridge. Both the live USB connection and the current frame are
    // checked again by the receiver. No page command can synthesize it.
    if(location.origin==='http://127.0.0.1:8797')window.addEventListener('click',async e=>{
      if(!e.isTrusted||e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const b=e.target?.closest?.('button[data-care="first"][data-face-points="yes"]');
      if(!b||b.hidden||b.disabled||!b.getClientRects().length||!b.closest('[data-care-page="repair"]:not([hidden])'))return;
      b.dataset.faceRequest=String(Date.now());
      b.dataset.pointReply='waiting';
      try {
        b.dataset.pointReply=(await ipcRenderer.invoke('private-board-phone','enable-points'))===true?'sent':'missed';
      } catch { b.dataset.pointReply='missed'; }
    },true);
    // No arbitrary command or page-load action. Only the visible Troubleshoot control.
    window.addEventListener('click',e=>{
      if(!e.isTrusted || e.button!==0)return;
      const b=e.target?.closest?.('button[data-restore-picture="yes"]');
      if(!b||b.hidden||b.disabled||!b.getClientRects().length||!b.closest('[data-care-page="repair"]'))return;
      ipcRenderer.send('restore-audience-picture',b.dataset.restartPicture==='yes'?'restart':'restore');
    },true);
    const request = action => ipcRenderer.invoke('private-board-phone', action).catch(() => ({
      on:false, connected:false, faceHz:0, videoHz:0, handsHz:0, model:'',
      note:'Reopen the private controls to use Android tracking.'
    }));
    contextBridge.exposeInMainWorld('RVPhoneLink', {
      status: () => request('status'),
      connect: () => request('connect'),
      disconnect: () => request('disconnect'),
    });
    if (location.origin === 'http://127.0.0.1:8797') {
      // Only a direct click on this exact key may start the fixed opening
      // music. Review controls are inside the desk's open shadow root.
      let openingPress=null;
      window.addEventListener('click',e=>{
        const key=document.getElementById('rvBoard3')?.shadowRoot?.getElementById('rdOpeningAudio');
        if(!e.isTrusted||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||!key||key.disabled||key.hidden||
           !key.getClientRects().length||!e.composedPath().includes(key))return;
        openingPress=e;
        setTimeout(()=>{if(openingPress===e)openingPress=null;},0);
      },true);
      const opening=(op,left,gain)=>ipcRenderer.invoke('private-opening-audio',op,left,gain).catch(()=>({eligible:false}));
      contextBridge.exposeInMainWorld('RVOpeningAudio',{
        start:(left,gain)=>{
          if(!openingPress)return Promise.resolve({eligible:false});
          openingPress=null;return opening('start',left,gain);
        },
        status:(left,gain)=>opening('status',left,gain),
        stop:()=>{openingPress=null;return opening('stop');}
      });
      window.addEventListener('pagehide',()=>opening('stop'),{once:true});
      let condition='unknown';
      // The host's own countdown song. Choosing a file and every start need a real press on this desk: a press lives a
      // moment, and a start that waits for the picture's answer may use it once within ten seconds.
      let pressed=-1e9,ticket=-1e9;
      for(const kind of ['click','keydown'])window.addEventListener(kind,e=>{if(e.isTrusted&&!e.repeat)pressed=Date.now();},true);
      const song=(op,...a)=>ipcRenderer.invoke('private-opening-song',op,...a).catch(()=>({allowed:false}));
      const real=()=>Date.now()-pressed<1500;
      contextBridge.exposeInMainWorld('RVOpeningSong',{
        state:()=>song('state'),
        choose:()=>real()?song('choose'):song('state'),
        clear:()=>real()?song('clear'):song('state'),
        off:()=>real()?song('off'):song('state'),
        drop:at=>song('drop',at),
        arm:()=>{if(real())ticket=Date.now();return real();},
        start:(left,gain)=>{
          if(Date.now()-ticket>10000)return song('state');
          ticket=-1e9;return song('start',left,gain);
        },
        status:(left,gain)=>song('status',left,gain),
        listen:gain=>real()?song('listen',null,gain):song('state'),
        stop:()=>{ticket=-1e9;return song('stop');}
      });
      window.addEventListener('pagehide',()=>song('stop'),{once:true});
      ipcRenderer.on('private-picture-condition',(_e,value)=>{
        if(['closed','hung','loading','hidden','minimized','visible','unknown','aside'].includes(value))condition=value;
      });
      contextBridge.exposeInMainWorld('RVPictureCondition',()=>condition);
      // The camera under the show (playtest item 93). The words come from the app (core/picture-guard.js). Only a real press
      // on the visible key goes back, and the app checks again that it came from this desk.
      let rescue=null;
      ipcRenderer.on('private-picture-rescue',(_e,view)=>{rescue=view&&typeof view==='object'?view:null;});
      contextBridge.exposeInMainWorld('RVPictureRescue',()=>rescue);
      window.addEventListener('click',e=>{
        if(!e.isTrusted||e.button!==0)return;
        const b=e.target?.closest?.('#rdLive button[data-picture-key]');
        if(!b||b.hidden||b.disabled||!b.getClientRects().length||!['camera','back','again'].includes(b.dataset.pictureKey))return;
        ipcRenderer.send('private-picture-key',b.dataset.pictureKey);
      },true);
      contextBridge.exposeInMainWorld('RVGuestStatus', () =>
        ipcRenderer.invoke('private-board-guests').catch(() => null));
      contextBridge.exposeInMainWorld('RVRecorderStatus', () =>
        ipcRenderer.invoke('private-board-recorder').catch(() => null));
      contextBridge.exposeInMainWorld('RVPcCheck', () =>
        ipcRenderer.invoke('private-board-pc').catch(() => null));
      contextBridge.exposeInMainWorld('RVOpenLiveLink', () => ipcRenderer.send('private-board-app'));
      // Practice songs: the app answers yes only in the private hardware check.
      const practice=on=>ipcRenderer.invoke('private-practice-sound',on).then(v=>v===true,()=>false);
      contextBridge.exposeInMainWorld('RVPracticeOutput',{can:()=>practice(null),hear:()=>practice(true),quiet:()=>practice(false)});
      window.addEventListener('pagehide',()=>practice(false),{once:true});
      contextBridge.exposeInMainWorld('RVPracticeViewers',{press:kind=>ipcRenderer.invoke('private-practice-viewer',String(kind)).catch(()=>({ok:false,text:''}))});
    }
    // Explicit setup press only. No permission or capture request on load.
    // The host page owns the stream and its local speech processor.
    let micPress=null;
    window.addEventListener('click',e=>{
      const button=e.target?.closest?.('button#rdMicArm');
      if (!e.isTrusted || e.button!==0 || !button || button.disabled || button.hidden ||
          button!==document.getElementById('rdMicArm') || !button.getClientRects().length) return;
      micPress=e;
      setTimeout(()=>{if(micPress===e)micPress=null;},0);
    },true);
    const voice=action=>ipcRenderer.invoke('private-board-voice',action)
      .catch(()=>({ok:false,note:'Open Setup to start lip sync.'}));
    const stopVoice=()=>voice('stop');
    contextBridge.exposeInMainWorld('RVVoiceLink',{
      arm:()=>{
        if (!micPress) return Promise.resolve({ok:false,note:'Press Start in Setup to enable your microphone.'});
        micPress=null;
        return voice('arm');
      },
      started:()=>voice('started'),
      stop:stopVoice,
      onStop:callback=>{
        if (typeof callback!=='function') return ()=>{};
        const notify=(_e,reason)=>{if(typeof reason==='string')callback(reason);};
        ipcRenderer.on('private-voice-stop',notify);
        return ()=>ipcRenderer.removeListener('private-voice-stop',notify);
      },
    });
    window.addEventListener('pagehide',stopVoice,{once:true});
    // A camera on this PC, for this desk and its Picture only: one real press on Use a camera.
    if (location.origin === 'http://127.0.0.1:8797') {
      let camPress=null;
      window.addEventListener('click',e=>{
        const button=e.target?.closest?.('button#rdCamUse');
        if (!e.isTrusted || e.button!==0 || !button || button.disabled || button.hidden ||
            button!==document.getElementById('rdCamUse') || !button.getClientRects().length) return;
        camPress=e;
        setTimeout(()=>{if(camPress===e)camPress=null;},0);
      },true);
      const camera=action=>ipcRenderer.invoke('private-board-camera',action)
        .catch(()=>({ok:false,note:'Open the desk to choose a camera.'}));
      contextBridge.exposeInMainWorld('RVCameraLink',{
        arm:()=>{
          if (!camPress) return Promise.resolve({ok:false,note:'Press Use a camera.'});
          camPress=null;
          return camera('arm');
        },
        stop:()=>camera('stop'),
        onStop:callback=>{
          if (typeof callback!=='function') return ()=>{};
          const notify=()=>callback();
          ipcRenderer.on('private-camera-stop',notify);
          return ()=>ipcRenderer.removeListener('private-camera-stop',notify);
        },
      });
    }
    const fail = () => ({ok:false, state:'unavailable', visible:false, tab:'live', note:'The review board needs LIVE Link paired and ready on this PC. Check the pairing card in the LIVE Link window (pairing takes about 2 minutes).'});
    const review = (action, value, tab) => ipcRenderer.invoke('private-board-review', action, value, tab)
      .catch(() => ['artwork','waveform'].includes(action) ? null : action === 'snapshot' ?
          {state:'unavailable', note:fail().note, at:Date.now(), song:null, queue:[], queueReady:false, total:null, streamLive:null,
            mochi:[],betweenSongs:null,playerPlaying:null,pairedHost:null} : fail());
    const bounds = r => ({x:r?.x, y:r?.y, width:r?.width, height:r?.height});
    const hide = () => review('hide');
    // Bring it live needs a real press on this desk. The console may still be opening, so one press lives twelve seconds.
    let bringPress=-1e9;
    for(const kind of ['click','keydown'])window.addEventListener(kind,e=>{if(e.isTrusted&&!e.repeat)bringPress=Date.now();},true);
    const modal = () => document.querySelector('dialog[open]');
    // Native child views sit above the DOM. Do not let the site cover a host
    // confirmation. Only an explicit show() may restore a hidden view.
    document.addEventListener('beforetoggle', event => {
      if (event.newState === 'open' && event.target?.localName === 'dialog') hide();
    }, true);
    new MutationObserver(() => { if (modal()) hide(); })
      .observe(document, {subtree:true, attributes:true, attributeFilter:['open']});
    window.addEventListener('pagehide', hide, {once:true});
    contextBridge.exposeInMainWorld('RVReviewLink', {
      show:(rect, tab) => modal() ? hide() : review('show',bounds(rect),tab),
      place:rect => modal() ? hide() : review('place',bounds(rect)),
      hide,
      close:() => review('close'),
      status:() => review('status'),
      open:(tab = 'live') => review('open',tab),
      transport:(command,id,value) => typeof id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ?
        (command==='seek'||command==='volume' ?
          Number.isFinite(value)&&value>=0&&value<=1 ? review('transport',{command,value},id) : Promise.resolve(fail()) :
          typeof command==='string' && value===undefined ? review('transport',command,id) : Promise.resolve(fail())) : Promise.resolve(fail()),
      // Bring live (19 Dec): light this title's own Play key in the Site console for the host to press. One string in.
      spot:(title,id) => review('spot',typeof title === 'string' ? title.slice(0,140) : '',typeof id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)?id:undefined),
      stage:async id => {
        if(typeof id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || !(Date.now()-bringPress<12000))return {...fail(),result:'press'};
        const r=await review('stage',id);
        if(['pressed','silent'].includes(r?.result))bringPress=-1e9;      // used up: never a second press by itself
        return r;
      },
      // Watch party "Show video on stream" (default OFF): one boolean; OFF = the site video's picture is never captured.
      stream:on => review('stream',on === true),
      snapshot:() => review('snapshot'),
      artwork:id => review('artwork',id),
      waveform:id => review('waveform',id),
      // Site device endpoints for the Review desk (main: core/review-device-link.js allow-lists and authenticates).
      // Only {fn, method, body} goes in and {http, body} comes back: no credential, header or URL ever reaches this page.
      device:q => ipcRenderer.invoke('private-board-review-device','call',q).catch(() => ({http:0, body:null})),
      probe:() => ipcRenderer.invoke('private-board-review-device','probe').catch(() => ({on:false, http:0, at:0})),
    });
    // Sound is deliberately independent of both muted surfaces. Only a real
    // primary click or key press in this frame can request one sound.
    let press = null;
    const arm = event=>{
      if (!event.isTrusted || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.type==='click' && event.button!==0) return;
      if (event.type==='keydown' && (event.target?.closest?.('input,textarea,select,[contenteditable=true]') ||
          !/^(?:Digit[0-9]|Numpad[0-9]|Enter|NumpadEnter|Space)$/.test(event.code))) return;
      press = event;
      setTimeout(()=>{ if (press===event) press=null; },0);
    };
    window.addEventListener('click',arm,true);
    window.addEventListener('keydown',arm,true);
    const output = (op,id,gain)=>ipcRenderer.invoke('private-stage-audio',op,id,gain)
      .catch(()=>({ok:false,note:'Reopen the private controls to play sounds.'}));
    // A direct press authorizes this board's local, fixed set of Mochi
    // voices only. An ordinary sound pad cannot enable automatic playback.
    let mochiPress=null;
    window.addEventListener('click',e=>{
      // Two keys start the same channel: the one under the MOCHI fader and its twin in the Crowd bank header.
      // SHOW 3.1 (owner, 12-19): the desk's one-click "Sound on" arms Mochi too, from the same real press.
      const button=e.target?.closest?.('button#mxStartVoices,button#mxStartVoicesCrowd')||e.target?.closest?.('button#rdSoundOn');
      if (!e.isTrusted || e.button!==0 || e.ctrlKey || e.altKey || e.metaKey || !button ||
          button.disabled || button.hidden || button!==document.getElementById(button.id) ||
          !button.getClientRects().length) return;
      mochiPress=e;
      setTimeout(()=>{if(mochiPress===e)mochiPress=null;},0);
    },true);
    const mochi=(op,id,gain,cueId)=>ipcRenderer.invoke('private-mochi-audio',op,id,gain,cueId)
      .catch(()=>({ok:false,note:'Open the private controls to use Mochi voices.'}));
    const mochiOff=()=>{mochiPress=null;return mochi('off');};
    window.addEventListener('pagehide',mochiOff,{once:true});
    let popPress=null;
    window.addEventListener('click',e=>{
      // Two keys arm the same burst: Burst sound itself and the desk's one-click "Sound on" (SHOW 3.1, 12-19).
      const button=e.target?.closest?.('button#mxStartPop,button#rdSoundOn');
      // Keyboard Enter/Space emits a trusted click with detail zero. Require
      // focus on the exact key and retain the existing visible-button checks.
      if (!e.isTrusted || (e.detail<1 && (e.detail!==0 || document.activeElement!==button)) ||
          e.button!==0 || e.ctrlKey || e.altKey || e.metaKey ||
          !button || button.disabled || button.hidden || button!==document.getElementById(button.id) ||
          !button.getClientRects().length)return;
      popPress=e;
      setTimeout(()=>{if(popPress===e)popPress=null;},0);
    },true);
    const pop=(op,id,gain)=>ipcRenderer.invoke('private-pop-audio',op,id,gain)
      .catch(()=>({ok:false,note:'Reopen the private controls to use Burst sound.'}));
    const popOff=()=>{popPress=null;return pop('off');};
    window.addEventListener('pagehide',popOff,{once:true});
    // The picture's own sounds: Golden Buzzer, cards, boss music, gifts. Sound on arms them, from the same real press.
    // Its twin appears under the Golden Buzzer while the show sounds are off (js/host28/buzzer-sound.js, inside the shadow
    // root of the review board or of its practice desk) and counts as the same press for all three. Nothing else on the page may stand in for them.
    let picturePress=null;
    window.addEventListener('click',e=>{
      if (!e.isTrusted || e.button!==0 || e.ctrlKey || e.altKey || e.metaKey)return;
      const board=globalThis.document?.getElementById('rvBoard3')?.shadowRoot;
      const twins=[board,board?.getElementById('practiceDesk')?.shadowRoot].map(b=>b?.getElementById('rvBuzzSound')).filter(Boolean);
      const main=e.target?.closest?.('button#rdSoundOn'), path=twins.length?e.composedPath():[], key=main || twins.find(k=>path.includes(k));
      if (!key || key.disabled || key.hidden || !key.getClientRects().length ||
          main && main!==document.getElementById('rdSoundOn'))return;
      picturePress=e;
      if (!main)popPress=mochiPress=e;
      setTimeout(()=>{
        if(picturePress===e)picturePress=null;
        if(popPress===e)popPress=null;
        if(mochiPress===e)mochiPress=null;
      },0);
    },true);
    const picture=(op,gain)=>ipcRenderer.invoke('private-picture-audio',op,gain)
      .catch(()=>({ok:false,note:'Reopen the private controls to hear the show sounds.'}));
    window.addEventListener('pagehide',()=>{picturePress=null;picture('off');},{once:true});
    contextBridge.exposeInMainWorld('RVStageAudio',{
      armPicture:()=>{
        if (!picturePress)return Promise.resolve({ok:false,note:'Press Sound on to hear the show sounds.'});
        picturePress=null;
        return picture('arm');
      },
      pictureLevel:gain=>picture('level',gain),
      onPictureOff:callback=>{
        if(typeof callback!=='function')return ()=>{};
        const notify=()=>callback();
        ipcRenderer.on('private-picture-sound-off',notify);
        return ()=>ipcRenderer.removeListener('private-picture-sound-off',notify);
      },
      onPictureDuck:callback=>{
        if(typeof callback!=='function')return ()=>{};
        const notify=(_event,level,ms)=>callback(level,ms);
        ipcRenderer.on('private-picture-sound-duck',notify);
        return ()=>ipcRenderer.removeListener('private-picture-sound-duck',notify);
      },
      play:(id,gain=.75)=>{
        if (!press) return Promise.resolve({ok:false,note:'Press a sound pad to play it.'});
        press=null;
        return output('play',id,gain);
      },
      stop:()=>output('stop'),
      level:gain=>output('level',null,gain),
      armPop:()=>{
        if (!popPress)return Promise.resolve({ok:false,note:'Press Burst sound to enable it.'});
        popPress=null;
        return pop('arm');
      },
      popPlay:(id,gain=.48)=>pop('play',id,gain),
      popLevel:gain=>pop('level',null,gain),
      popQuiet:()=>pop('quiet'),
      popOff,
      onPopOff:callback=>{
        if(typeof callback!=='function')return ()=>{};
        const notify=()=>callback();
        ipcRenderer.on('private-pop-off',notify);
        return ()=>ipcRenderer.removeListener('private-pop-off',notify);
      },
      armMochi:()=>{
        if (!mochiPress) return Promise.resolve({ok:false,note:'Press the Mochi voices button to enable them.'});
        mochiPress=null;
        return mochi('arm');
      },
      mochiOff,
      mochiPlay:(id,gain,cueId)=>mochi('play',id,gain,cueId),
      mochiQuiet:()=>mochi('quiet'),
      mochiLevel:gain=>mochi('level',null,gain),
      onMochiOff:callback=>{
        if(typeof callback!=='function')return ()=>{};
        const notify=()=>callback();
        ipcRenderer.on('private-mochi-off',notify);
        return ()=>ipcRenderer.removeListener('private-mochi-off',notify);
      },
      onEnded:callback=>{
        if (typeof callback!=='function') return ()=>{};
        const notify=(_event,id)=>{if(typeof id==='string') callback(id);};
        ipcRenderer.on('private-stage-ended',notify);
        return ()=>ipcRenderer.removeListener('private-stage-ended',notify);
      },
    });
  } else if (location.pathname === '/avatar.html' && /^\?oneclick=1&run=[a-f0-9]{64}$/.test(location.search)) {
    // The picture watch (js/host28/picture-beat.js): five plain values out, and whether a camera lies ready below it back.
    let below=[false,false];
    ipcRenderer.on('private-picture-backup',(_e,on,camera)=>{below=[on===true,camera===true];});
    contextBridge.exposeInMainWorld('RVPictureBeat',beat=>{ipcRenderer.send('private-picture-beat',beat);return below;});
    // The picture is muted. It may name one of the app's own show sounds and nothing else; the app checks the name, the
    // moment and the rate, and its main window plays it (core/private-picture-audio.js).
    contextBridge.exposeInMainWorld('RVPictureCue',cue=>{ipcRenderer.send('private-picture-sound',cue);});
    // A picture can request the cached current song by ID only. It has no
    // website panel, navigation, URL fetch, queue or host control operations.
    contextBridge.exposeInMainWorld('RVPrivateSongArt', id =>
      ipcRenderer.invoke('private-song-cover',id).catch(()=>null));
    // WATCH PARTY VIDEO (19 Dec): the picture of the video playing in the host's site console, as JPEG frames from the
    // app (main only: core/private-review-link.js). Bytes + numbers in, nothing out: no URL, page or reply.
    const watchers=new Set();
    ipcRenderer.on('private-watch-frame',(_event,f)=>{
      let out=null;
      if (f && typeof f==='object' && Number.isSafeInteger(f.seq) && typeof f.paused==='boolean' && Number.isSafeInteger(f.t)) {
        if (f.jpeg instanceof Uint8Array && Number.isInteger(f.w) && Number.isInteger(f.h) && f.w>=2 && f.h>=2 && f.w<=1280 && f.h<=720)
          out={seq:f.seq,w:f.w,h:f.h,jpeg:f.jpeg,t:f.t,paused:f.paused};
        else if (f.jpeg===null && f.w===0 && f.h===0) out={seq:f.seq,w:0,h:0,jpeg:null,t:0,paused:false};
        else return;
      } else if (f!==null) return;
      for (const cb of watchers) { try { cb(out); } catch {} }
    });
    contextBridge.exposeInMainWorld('RVPrivateWatch',{
      onFrame:cb=>{ if (typeof cb!=='function') return ()=>{}; watchers.add(cb); return ()=>watchers.delete(cb); },
    });
  }
  const sendPort = type=>(event,role)=>{
    const valid = role === 'board' ? location.pathname === '/vtuber.html' &&
      /^\?private29=[a-f0-9]{64}$/.test(location.search) :
      role === 'picture' && location.pathname === '/avatar.html' &&
      /^\?oneclick=1&run=[a-f0-9]{64}$/.test(location.search);
    if (!valid || event.ports.length !== 1) {
      for(const port of event.ports) port.close();
      return;
    }
    window.postMessage({type,role}, location.origin, event.ports);
  };
  ipcRenderer.on('private-lens-port',sendPort('rv-private-lens'));
  ipcRenderer.on('private-monitor-port',sendPort('rv-private-monitor'));
}
