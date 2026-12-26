// Phone-only 07/15 body lane. This runs inside the authenticated board's
// tracker worker. One borrowed AVC frame at a time goes to its existing
// PoseLandmarker worker. The relay never receives pixels or pose landmarks.
(function (w) {
  'use strict';
  if (!['http://127.0.0.1:18791/tracking/worker-hub.js','http://127.0.0.1:8797/tracking/worker-hub.js'].includes(w.location?.href)) return;
  if (!w.RVPhoneMonitor) importScripts('../js/v9/phone-monitor.js');
  const video = w.RVPhoneMonitor;
  if (!video) return;
  function create({active, turn, epoch, submit, clear, receive}) {
    let socket=null, decoder=null, ctx=null, version='', inflight=null;
    let sequence=0, retry=0, opened=0, frameAt=-Infinity, lastAt=-Infinity;
    let state='off', ticks=[];
    const ready = () => !!version && version===active();
    function invalidate() {
      inflight=null;
      lastAt=frameAt=-Infinity;
      ticks=[];
      clear();
    }
    function stop() {
      const ws=socket, old=decoder;
      socket=decoder=null;
      if (ws) {
        ws.onmessage=ws.onerror=ws.onclose=null;
        try {ws.close()} catch {}
      }
      old?.stop();
      if (!old) invalidate();
      ctx=null;
    }
    function fail(reason) {
      stop();
      state=reason==='unavailable'?'unavailable':'video';
      retry=reason==='unavailable'?Infinity:epoch()+1150;
    }
    function draw(frame,info) {
      const now=epoch(), at=performance.timeOrigin+info.at;
      if (!ready() || !(at>lastAt && at<=now+1 && now-at<265)) return;
      if (inflight) {
        if (now-inflight.started<660) return;
        inflight=null; // A worker reset dropped its reply.
      }
      const correction=turn(), side=correction%180;
      const width=side?info.height:info.width, height=side?info.width:info.height;
      const upright={width,height,rotation:(info.rotation+correction)%360};
      const size=Math.max(48,Math.min(width,Math.round(640*width/Math.max(width,height))));
      if (!ctx) ctx=new OffscreenCanvas(1,1).getContext('2d',{alpha:false,desynchronized:true});
      video.paint(ctx,frame,upright,false,size);
      const canvas=ctx.canvas, bitmap=canvas.transferToImageBitmap();
      const seq=--sequence;
      lastAt=frameAt=at;
      inflight={seq,started:now,at};
      try {
        submit({t:'frame',seq,at,frame:bitmap,w:canvas.width,h:canvas.height,runPose:true,runHands:false},[bitmap]);
      } catch {
        bitmap.close();inflight=null;
        fail('video');
      }
    }
    function accept(m) {
      if (!inflight || m.seq!==inflight.seq || m.at!==inflight.at || !ready()) return;
      inflight=null;
      if (!m.ok || !m.pose || epoch()-m.at>=300) {state='video';return;}
      ticks.push(m.at);
      while (ticks.length && m.at-ticks[0]>1000) ticks.shift();
      state=receive(m)?'seeing':'framing';
    }
    function sync() {
      const next=active();
      if (next!==version) {
        stop();
        version=next;
        retry=0;
        state=next?'starting':'off';
      }
      if (!next || socket || epoch()<retry) return;
      if (typeof VideoDecoder!=='function' || typeof OffscreenCanvas!=='function') return fail('unavailable');
      try {
        const ws=socket=new WebSocket('ws://'+w.location.host+'/phone-video?fit=1');
        ws.binaryType='arraybuffer';
        state='starting';opened=epoch();
        const valid=()=>ws===socket && ready();
        decoder=video.create({
          active:valid,
          requestKey(){if(valid() && ws.readyState===1)ws.send('k')},
          onFrame:draw,onClear:invalidate,
          onError(reason){if (socket===ws) fail(reason)}
        });
        ws.onmessage=e=>{if(valid())decoder?.push(e.data);else if(socket===ws)sync()};
        ws.onclose=ws.onerror=()=>{if(socket===ws)fail('video')};
      } catch {fail('video')}
    }
    function status() {
      const now=epoch(), fresh=now-frameAt<380;
      return {phonePose:ready() && fresh && ticks.length>0 && now-ticks.at(-1)<380,
        poseState:state==='off'||state==='unavailable'||!socket?state:
          !fresh && now-opened>1200?'video':state,
        poseFps: fresh ? ticks.filter(t=>now-t<1000).length : 0};
    }
    return {sync,accept,status,invalidate};
  }
  w.RVPhonePose=Object.freeze({create});
})(self);
