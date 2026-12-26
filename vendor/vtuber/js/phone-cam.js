// PHONE LINK: phone-cam.html, the phone camera's picture for OBS. Messages come in the relay form (phone-relay.js):
//   u8 type, f64 capture time on this PC (ms epoch, wall clock; 0 = none), then the phone's payload
//   0x20 VIDEO_CONFIG  JSON { codec, w, h, fps, rotation }
//   0x21 VIDEO_CSD     the SPS + PPS, Annex-B
//   0x22 VIDEO_FRAME   i64 captureNs, u8 flags (1 = key frame), one access unit, Annex-B
// WebCodecs takes Annex-B when no `description` is given, but then every KEY frame must carry its SPS + PPS: the phone
// sends them once, apart, so they are put in front of each key frame here. The newest decoded picture is drawn on the
// next screen refresh, turned by `rotation`; an older one still waiting is dropped (a late picture is worse than a
// skipped one). After a decode error the phone is asked for a key frame ("k") and decoding starts again there.
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const T = { CONFIG: 0x20, CSD: 0x21, FRAME: 0x22 }, HEAD = 9;
  // DEC 12: hosted by another page (avatar.html: camera mode with the phone as the camera): window.__phoneCamHost = { canvas }
  const HOST = window.__phoneCamHost || null;
  const portrait=!!HOST&&['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host)&&location.pathname==='/avatar.html'&&Q.get('oneclick')==='1';
  let correction=0;
  const canvas = HOST ? HOST.canvas : document.getElementById('c'), ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const note = HOST ? null : document.getElementById('note'), statsBox = HOST ? null : document.getElementById('stats');
  const SHOW_STATS = !HOST && Q.get('stats') === '1', COVER = !!HOST || Q.get('fit') === 'cover';
  const TURN = Q.get('turn') !== null ? Number(Q.get('turn')) || 0 : null, MIRROR = Q.get('mirror') === '1';
  const DRAW = Q.get('draw') !== '0';        // ?draw=0: decode and count only, never draw (the real-phone test: numbers, no picture)
  if (SHOW_STATS) statsBox.style.display = 'block';

  const S = {
    ws: null, open: false, cfg: null, csd: null, decoder: null, codec: '', needKey: true, pending: null,
    stopped: !!(HOST?.active && !HOST.active()), lastDrawAt: 0, aspect: 0,
    frames: 0, keys: 0, decoded: 0, drawn: 0, dropped: 0, errors: 0, resets: 0, bytes: 0, lastFrameAt: 0, hw: '',
    at: new Map(), // chunk timestamp -> capture time, local queue time and canvas generation
    lost: false, surface: 0,
    dDecode: [], dDraw: [], rIn: [], rDraw: [],
  };
  const say = (t) => { if (!note) return; note.textContent = t || ''; note.classList.toggle('show', !!t); };
  const push = (a, v, n) => { a.push(v); if (a.length > n) a.shift(); };
  const pct = (a, q) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const rate = (a, now) => { while (a.length && a[0] < now - 1000) a.shift(); return a.length; };

  /** avc1.PPCCLL from the SPS (profile, constraint flags, level): the three bytes after the NAL header */
  function codecOf(csd) {
    for (let i = 0; i + 4 < csd.length; i++) {
      if (csd[i] === 0 && csd[i + 1] === 0 && csd[i + 2] === 1 && (csd[i + 3] & 0x1f) === 7 && i + 6 < csd.length) {
        return 'avc1.' + [csd[i + 4], csd[i + 5], csd[i + 6]].map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    }
    return 'avc1.640032';
  }

  function clearPicture() {
    // The overlay can cover the picture in the same paint, before the
    // decoder clears its canvas. Standalone camera pages have no host.
    if (S.lastDrawAt && HOST) { try { HOST.beforeClear?.(); } catch {} }
    const hadPicture = S.lastDrawAt;
    S.lastDrawAt = S.drawn = S.aspect = S.shotAt = 0;
    if (hadPicture) {
      // A failed canvas must not leave an old frame marked live.
      try { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); } catch {}
    }
  }
  function closeDecoder() {
    if (S.decoder) { try { S.decoder.close(); } catch (e) { /* closed */ } }
    S.decoder = null; S.needKey = true; S.at.clear();
    if (S.pending) { try { S.pending.frame.close(); } catch (e) { /* closed */ } S.pending = null; }
    if (HOST) clearPicture();
  }
  // A healthy decoder does not prove a healthy drawing surface. Cover the
  // picture until a new frame actually draws after either canvas event.
  function surfaceChanged(lost) {
    S.lost = lost;
    S.surface++;
    if (S.pending) {
      try { S.pending.frame.close(); } catch {}
      S.pending = null;
      S.dropped++;
    }
    clearPicture();
  }
  if (portrait) {
    canvas.addEventListener?.('contextlost', () => surfaceChanged(true));
    canvas.addEventListener?.('contextrestored', () => surfaceChanged(false));
  }
  function askKey() { if (S.ws && S.open) { try { S.ws.send('k'); } catch (e) { /* closing */ } } }

  function buildDecoder() {
    closeDecoder();
    if (S.stopped || !S.cfg || !S.csd) return;
    if (typeof VideoDecoder !== 'function') { say('This browser cannot decode the phone camera (no WebCodecs).'); return; }
    S.codec = codecOf(S.csd);
    const d = new VideoDecoder({
      output: (frame) => {
        if (S.decoder !== d || S.stopped) { frame.close(); return; }
        const now = Date.now(), stamp = S.at.get(frame.timestamp), at = stamp?.at;
        S.at.delete(frame.timestamp);
        S.decoded++;
        if (at) push(S.dDecode, now - at, 600);
        if (portrait && (S.lost || !stamp || stamp.surface !== S.surface)) {
          frame.close(); S.dropped++; return;
        }
        if (S.pending) { try { S.pending.frame.close(); } catch (e) { /* closed */ } S.dropped++; }
        S.pending = { frame, at: at || 0, queued: stamp?.queued ?? now };
      },
      error: () => {
        if (S.decoder !== d || S.stopped) return;
        S.errors++; S.resets++; closeDecoder(); askKey();
        setTimeout(() => { if (!S.stopped && !S.decoder) buildDecoder(); }, 50);
      },
    });
    const base = { codec: S.codec, codedWidth: S.cfg.w, codedHeight: S.cfg.h, optimizeForLatency: true };
    const tryCfg = async () => {
      for (const hw of ['prefer-hardware', 'no-preference']) {
        const c = { ...base, hardwareAcceleration: hw };
        let ok = false;
        try { ok = (await VideoDecoder.isConfigSupported(c)).supported === true; } catch (e) { ok = false; }
        if (ok && d.state === 'unconfigured') { d.configure(c); S.hw = hw === 'prefer-hardware' ? 'graphics card' : 'any'; return true; }
      }
      return false;
    };
    S.decoder = d;
    tryCfg().catch(() => false).then((ok) => {
      if (S.decoder !== d || S.stopped) return;
      if (!ok) { say('This browser cannot decode the phone camera (' + S.codec + ').'); closeDecoder(); }
      else askKey();
    });
  }

  function onFrame(u8, dv) {
    const key = (u8[HEAD + 8] & 1) === 1, now = Date.now();
    S.frames++; S.bytes += u8.length; S.lastFrameAt = now; push(S.rIn, now, 400);
    const d = S.decoder;
    if (!d || d.state !== 'configured') return;
    if (S.needKey && !key) return;
    if (d.decodeQueueSize > 4) { S.needKey = true; S.dropped += d.decodeQueueSize; try { d.reset(); d.configure({ codec: S.codec, codedWidth: S.cfg.w, codedHeight: S.cfg.h, optimizeForLatency: true }); } catch (e) { buildDecoder(); } askKey(); return; }
    const ts = Number(dv.getBigInt64(HEAD, true) / 1000n);     // us: unique per frame, rising
    let data = u8.subarray(HEAD + 9);
    if (key) { const j = new Uint8Array(S.csd.length + data.length); j.set(S.csd, 0); j.set(data, S.csd.length); data = j; S.keys++; }
    S.at.set(ts, {at:dv.getFloat64(1,true), queued:now, surface:S.surface});
    if (S.at.size > 240) S.at.delete(S.at.keys().next().value);
    try { d.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ts, data })); S.needKey = false; }
    catch (e) { S.errors++; S.needKey = true; askKey(); }
  }

  function onMessage(ev) {
    if (typeof ev.data === 'string') {
      if(portrait && /^upright:(0|90|180|270)$/.test(ev.data)){
        correction=Number(ev.data.slice(8));clearPicture();
      }
      return;
    }
    const u8 = new Uint8Array(ev.data);
    if (u8.length < HEAD) return;
    const type = u8[0];
    if (type === T.FRAME) { if (u8.length > HEAD + 9 && S.csd) onFrame(u8, new DataView(ev.data)); }
    else if (type === T.CONFIG) {
      try { const c = JSON.parse(new TextDecoder().decode(u8.subarray(HEAD))); S.cfg = { w: Number(c.w) || 1920, h: Number(c.h) || 1080, fps: Number(c.fps) || 60, rotation: ((Number(c.rotation) || 0) % 360 + 360) % 360 }; } catch (e) { S.cfg = null; }
      S.csd = null; closeDecoder();
    } else if (type === T.CSD) { S.csd = u8.slice(HEAD); buildDecoder(); }
  }

  function connect() {
    if (S.stopped || S.ws) return;
    const s = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + (portrait?'/phone-video?portrait=1':'/phone-video'));
    s.binaryType = 'arraybuffer';
    S.ws = s;
    s.onopen = () => { if (S.ws === s) S.open = true; };
    s.onmessage = ev => { if (S.ws === s && !S.stopped) onMessage(ev); };
    s.onerror = () => {};
    s.onclose = () => {
      if (S.ws !== s) return;
      S.open = false; S.ws = null; closeDecoder(); S.cfg = null; S.csd = null;
      if (!S.stopped) setTimeout(connect, 1000);
    };
  }

  // ---------------------------------------------------------------- drawing: the newest picture, turned upright, fitted
  function draw() { requestAnimationFrame(draw); refresh(); }
  // The overlay asks for this first, so its pieces and the picture always show the same frame.
  function refresh() {
    const now = Date.now();
    const p = S.pending;
    if (p && !DRAW) { S.pending = null; try { p.frame.close(); } catch (e) { /* closed */ } S.drawn++; push(S.rDraw, now, 400); if (p.at) push(S.dDraw, Date.now() - p.at, 600); }
    else if (p) {
      S.pending = null;
      const f = p.frame;
      try {
        // Use time on this PC. The phone's clock is not the visibility clock.
        if (portrait && (S.lost || !ctx || ctx.isContextLost?.() || now < p.queued || now - p.queued >= 1500)) {
          S.dropped++; clearPicture(); return;
        }
        const rot = TURN !== null ? TURN : ((S.cfg?.rotation||0)+correction)%360, side = rot === 90 || rot === 270;
        const fw = f.displayWidth, fh = f.displayHeight, pw = side ? fh : fw, ph = side ? fw : fh;
        const cw = canvas.clientWidth || 1080, ch = canvas.clientHeight || 1920, dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        // The shot follows the host, fills 9:16 and can show more of the room (js/v9/camera-view.js). Without it: the centred crop.
        let shot = null;
        if (HOST && window.RVCameraView) { try { shot = window.RVCameraView.paint(ctx, f, fw, fh, rot, W, H); } catch { ctx.reset?.(); } }
        if (!shot) {
        const k = COVER ? Math.max(W / pw, H / ph) : Math.min(W / pw, H / ph);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.translate(W / 2, H / 2);
        if (MIRROR) ctx.scale(-1, 1);
        ctx.rotate(rot * Math.PI / 180);
        ctx.scale(k, k);
        ctx.drawImage(f, -fw / 2, -fh / 2);
        }
        if(HOST){try{window.RVRealCamera?.warp(ctx,W,H,{width:pw,height:ph,mirror:shot?shot.sx<0:MIRROR,...(shot?{map:shot}:null)});}catch(_){/* always show the original phone frame */}}
        if (portrait && (S.lost || ctx.isContextLost?.())) {
          S.dropped++; clearPicture(); return;
        }
        S.lastDrawAt = now; S.aspect = pw / ph; S.shotAt = p.at; S.drawn++; push(S.rDraw, now, 400);
        if (p.at) push(S.dDraw, Date.now() - p.at, 600);
      } catch {
        S.errors++; S.dropped++; clearPicture(); return;
      } finally {
        try { f.close(); } catch {}
      }
      say('');
    } else if (S.drawn && now - (DRAW ? S.lastDrawAt : S.lastFrameAt) > 1500) {
      // A decoder can stall even while encoded frames continue to arrive.
      clearPicture();
    }
    if (SHOW_STATS && now - (S.statsAt || 0) > 250) {
      S.statsAt = now;
      const st = state();
      statsBox.innerHTML = 'PHONE CAMERA  ' + (st.size || 'waiting') + '\nin <b>' + st.inFps + '</b> / s   drawn <b>' + st.drawFps + '</b> / s\ncamera to decoded  <b>' + st.decode.med.toFixed(0) + '</b> ms  (19 of 20 under ' + st.decode.p95.toFixed(0) + ')\ncamera to drawn    <b>' + st.draw.med.toFixed(0) + '</b> ms  (19 of 20 under ' + st.draw.p95.toFixed(0) + ')\nskipped ' + st.dropped + '   errors ' + st.errors + '   ' + st.codec + ' ' + st.hw;
    }
  }
  function state() {
    const now = Date.now();
    return {
      open: S.open, size: S.cfg ? S.cfg.w + ' x ' + S.cfg.h + ' @ ' + S.cfg.fps + ', turned ' + S.cfg.rotation : '', codec: S.codec, hw: S.hw, decoder: S.decoder ? S.decoder.state : 'none',
      frames: S.frames, keys: S.keys, decoded: S.decoded, drawn: S.drawn, dropped: S.dropped, errors: S.errors, resets: S.resets, bytes: S.bytes,
      inFps: rate(S.rIn, now), drawFps: rate(S.rDraw, now),
      decode: { med: pct(S.dDecode, 0.5), p95: pct(S.dDecode, 0.95), n: S.dDecode.length }, draw: { med: pct(S.dDraw, 0.5), p95: pct(S.dDraw, 0.95), n: S.dDraw.length },
    };
  }
  // The hosted layer only needs the actual picture state, not sorted latency samples.
  function picture() {
    return { drawn: S.drawn, aspect: S.aspect, at: S.shotAt || 0, live: !!(!S.stopped && S.open && S.lastDrawAt && Date.now() - S.lastDrawAt < 1500) };
  }
  function stop() {
    const s = S.ws;
    S.stopped = true; S.ws = null; S.open = false; S.cfg = S.csd = null;
    closeDecoder(); clearPicture();
    if (s) { try { s.close(); } catch (e) { /* closing */ } }
  }
  window.__phoneCam = { state, picture, refresh, stop, start() { if (!S.stopped) return; S.stopped = false; connect(); } };
  connect();
  requestAnimationFrame(draw);
})();
