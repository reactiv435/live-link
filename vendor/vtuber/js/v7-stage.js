// avatar.html, V7 helpers shared by the heroes (js/avatar.js) and the Mask (js/mask-page.js):
//   * the URL kill switches of this round: ?place=0 (no move / size: everything sits at home), ?colour=0 (the Mask
//     stays on Auto), ?shuffle=0 (no shuffle to the beat, no beat light), ?pv=0 (no small picture is sent to the page);
//   * the small picture: what this page shows (background + character, or the Mask), as a tiny JPEG about six times a
//     second while the VTuber window asks for it (`pv: true` in the avatar message). It rides inside an `avatar-ack`
//     (the only thing an avatar page may say on the relay) and never leaves this PC;
//   * the heroes' background shuffle: the next painted place fades in over the old one (never a hard cut to nothing).
(function (root) {
  'use strict';
  const q = new URLSearchParams(root.location ? root.location.search : '');
  const KILL = { place: q.get('place') === '0', colour: q.get('colour') === '0', shuffle: q.get('shuffle') === '0', pv: q.get('pv') === '0', v8: q.get('v8') === '0' };
  const PV = { w: 270, h: 480, everyMs: 200, quality: 0.76 };
  let cv = null, cx = null, lastAt = -1e9;
  const images = {};
  /** a painted background as an image (loaded once; null until it is there) */
  function bgImage(bg) {
    if (typeof bg !== 'string' || !bg.startsWith('preset:')) return null;
    let im = images[bg];
    if (!im) { im = images[bg] = new Image(); im.src = 'assets/bg/' + bg.slice(7) + '.webp'; }
    return im.complete && im.naturalWidth ? im : null;
  }
  const preload = (list) => { for (const b of list || []) bgImage(b); };
  /**
   * The small picture, when one is due (else null). `layers`: what to draw, back to front:
   *   { color: '#000' } | { bg: 'preset:grove' | 'green' | 'black' | 'transparent' } | { canvas, mirror }
   * Call it right after the frame was drawn (a WebGL canvas can only be copied in the same turn it was drawn in).
   */
  let encoding=false;
  function compose(cx,PV,layers) {
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.filter = 'none';
      cx.fillStyle = '#000'; cx.fillRect(0, 0, PV.w, PV.h);
      // Dec 25: with a film up, the page's own layout (host small in the corner, the film screen) is copied here too.
      let film = null; try { film = root.RVWatchParty?.stage?.preview?.() || null; } catch { film = null; }
      const words = root.RVStage?.canvas, screen = () => { const f = film; film = null; try { f.paint(cx, PV.w, PV.h); } catch { /* the picture goes on without it */ } };
      let dark = !film;
      const place = film;
      for (const l of layers) {
        if (!l) continue;
        if (l.color) { cx.fillStyle = l.color; cx.fillRect(0, 0, PV.w, PV.h); }
        else if (l.bg) {
          if (l.bg === 'green') { cx.fillStyle = '#00c800'; cx.fillRect(0, 0, PV.w, PV.h); }
          else if (l.bg === 'transparent') {            // see-through: his camera shows there; drawn as a quiet pattern
            cx.fillStyle = '#1a1310'; cx.fillRect(0, 0, PV.w, PV.h); cx.fillStyle = '#241a16';
            for (let y = 0; y < PV.h; y += 12) for (let x = (y / 12) % 2 ? 12 : 0; x < PV.w; x += 24) cx.fillRect(x, y, 12, 12);
          } else {
            const im = bgImage(l.bg);
            if (im) { const k = Math.max(PV.w / im.naturalWidth, PV.h / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; cx.filter = 'blur(1px) brightness(0.82)'; cx.drawImage(im, (PV.w - w) / 2, (PV.h - h) / 2, w, h); cx.filter = 'none'; }
          }
        } else if (l.canvas && l.canvas.width > 1) {
          if (l.canvas === words) { if (words.style?.opacity === '0') continue; if (film && !film.front) screen(); }
          const host = place && place.hosts.includes(l.canvas.id);
          if (host) {
            if (!dark) { dark = true; cx.fillStyle = 'rgba(6,2,3,' + .5 * place.k + ')'; cx.fillRect(0, 0, PV.w, PV.h); }
            const z = 1 - .6 * place.k, x = .016 * PV.w * place.k, y = .37 * PV.h * place.k;
            cx.setTransform(l.mirror ? -z : z, 0, 0, z, l.mirror ? x + z * PV.w : x, y);
          } else if (l.mirror) { cx.setTransform(-1, 0, 0, 1, PV.w, 0); }
          cx.drawImage(l.canvas, 0, 0, PV.w, PV.h);
          cx.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
      if (film) screen();
  }
  // Dec 25: toBlob on this page waits for the graphics card, about five times a second, and the show stands still meanwhile.
  // The finished little picture is handed to a worker instead. The worker copies it back and packs it.
  let packer=null,waited=0,seenAt=0,packTo=null,off=null,offCx=null;
  const PACK="let c,x;onmessage=async e=>{const f=e.data.frame;let out='';try{if(!c){c=new OffscreenCanvas(f.width,f.height);x=c.getContext('2d',{alpha:false,willReadFrequently:true})}"+
    "x.drawImage(f,0,0);const b=await c.convertToBlob({type:'image/jpeg',quality:e.data.quality});if(b.size<=59000)out=new FileReaderSync().readAsDataURL(b)}catch(_){out=null}try{f.close()}catch(_){}postMessage(out)}";
  function noPacker(){try{packer?.terminate?.();}catch{/* gone */}packer=false;packTo=null;off=offCx=null;encoding=false;}
  function pack(layers,now,send){
    if(packer===false||typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return false;
    try{
      if(!packer){
        const url=URL.createObjectURL(new Blob([PACK],{type:'text/javascript'}));
        packer=new Worker(url);
        packer.onmessage=e=>{const to=packTo;packTo=null;encoding=false;if(e.data===null){noPacker();return;}if(e.data&&to)try{to(e.data);}catch{/* closed */}};
        packer.onerror=e=>{e?.preventDefault?.();noPacker();};
      }
      if(!off){off=new OffscreenCanvas(PV.w,PV.h);offCx=off.getContext('2d',{alpha:false});}
      compose(offCx,PV,layers);
      const frame=off.transferToImageBitmap();
      packTo=send;waited=0;encoding=true;
      packer.postMessage({frame,quality:PV.quality},[frame]);
      return true;
    }catch{noPacker();return false;}
  }
  function picture(layers, now, send, privateFrame) {
    if(!KILL.pv&&privateFrame&&root.RVPortraitMonitor)
      root.RVPortraitMonitor.paint(privateFrame.id,now,(ctx,size)=>compose(ctx,size,privateFrame.layers||layers),privateFrame.meters,privateFrame.fire);
    // Only time in which this page itself was running counts: after a long stop the answer is still on its way.
    if(packer&&encoding&&(waited+=Math.min(100,Math.max(0,now-seenAt)))>5000)noPacker();
    seenAt=now;
    if (KILL.pv || encoding || now - lastAt < PV.everyMs) return null;
    lastAt = now;
    if(send&&pack(layers,now,send))return null;
    try {
      if (!cv) { cv = document.createElement('canvas'); cv.width = PV.w; cv.height = PV.h; cx = cv.getContext('2d'); }
      compose(cx,PV,layers);
      // The old way, for a page without workers. At most one thumbnail is in flight.
      if(send&&typeof cv.toBlob==='function'&&typeof FileReader!=='undefined'){
        encoding=true;
        try{
          cv.toBlob(blob=>{
            if(!blob||blob.size>59000){encoding=false;return;}
            try{
              const f=new FileReader();
              f.onloadend=()=>{
                encoding=false;
                if(typeof f.result==='string')try{send(f.result);}catch{/* closed */}
              };
              f.readAsDataURL(blob);
            }catch{encoding=false;}
          },'image/jpeg',PV.quality);
        }catch{encoding=false;}
        return null;
      }
      return cv.toDataURL('image/jpeg', PV.quality);
    } catch (e) { return null; }
  }

  /**
   * STAGE (Dec 18 playtest: "showing the effects but not my actual camera"): the desk monitor's own layer list in camera
   * mode. `video` = the canvas this page already draws his phone camera on (mask-page.js #phonebg; no second stream is
   * opened). It goes right above the see-through pattern, under the effects, exactly as the page stacks them. Only the
   * local monitor port gets this list; the small picture that rides on the relay keeps `layers` (no camera pixels).
   * No live video = `layers` unchanged (the camera is then only in OBS, and the pattern stands for it).
   */
  function privateLayers(layers, video) {
    if (!Array.isArray(layers) || !video || !(video.width > 1) || !(video.height > 1)) return layers;
    const i = layers.findIndex(l => l && l.bg === 'transparent');
    if (i < 0) return layers;
    return [...layers.slice(0, i + 1), { canvas: video, mirror: false }, ...layers.slice(i + 1)];
  }

  // ---- the heroes' background: the next one fades in over the old one
  let fadeEl = null,transitionId=0,finishAt=0,timer=0;
  function cancelFade(){
    transitionId++;clearTimeout(timer);finishAt=0;
    if(fadeEl){fadeEl.style.transition='none';fadeEl.style.display='none';fadeEl.style.opacity='0';}
  }
  function fadeTo(bgEl,paint,id) {
    const run=++transitionId;
    const swap=()=>{
      if(run!==transitionId)return;
      const t=performance.now();
      if(t<finishAt){clearTimeout(timer);timer=setTimeout(swap,Math.ceil(finishAt-t));return;}
      try{
        if(!fadeEl)fadeEl=document.getElementById('bg2');
        if(fadeEl&&bgEl&&bgEl.style.display!=='none'){
          const gentle=root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          const ms=gentle?380:1080;
          fadeEl.className=bgEl.className;
          fadeEl.style.backgroundImage=bgEl.style.backgroundImage;
          fadeEl.style.backgroundPosition=bgEl.style.backgroundPosition;
          fadeEl.style.backgroundSize=bgEl.style.backgroundSize;
          fadeEl.style.transition='none';fadeEl.style.opacity='1';fadeEl.style.display='block';
          fadeEl.style.transform='scale(1)';
          void fadeEl.offsetWidth;
          paint();
          fadeEl.style.transition='opacity '+ms+'ms cubic-bezier(.42,0,.31,1),transform '+ms+'ms ease-out';
          fadeEl.style.opacity='0';fadeEl.style.transform=gentle?'none':'scale(1.034)';
          finishAt=t+ms;
          return;
        }
      }catch{}
      paint();
    };
    if(id?.startsWith('preset:')&&!bgImage(id)){
      const want=images[id];
      if(want?.decode){want.decode().then(swap,()=>{});return;}
      if(want?.addEventListener){want.addEventListener('load',swap,{once:true});return;}
    }
    swap();
  }
  root.VTStage = { KILL, PV, picture, compose: (cx, size, layers) => compose(cx, size, layers), privateLayers, bgImage, preload, fadeTo, cancelFade };
})(typeof globalThis !== 'undefined' ? globalThis : self);
