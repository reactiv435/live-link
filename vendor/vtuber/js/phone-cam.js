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
  const canvas = HOST ? HOST.canvas : document.getElementById('c'), ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const note = HOST ? null : document.getElementById('note'), statsBox = HOST ? null : document.getElementById('stats');
  const SHOW_STATS = !HOST && Q.get('stats') === '1', COVER = !!HOST || Q.get('fit') === 'cover';
  const TURN = Q.get('turn') !== null ? Number(Q.get('turn')) || 0 : null, MIRROR = Q.get('mirror') === '1';
  const DRAW = Q.get('draw') !== '0';        // ?draw=0: decode and count only, never draw (the real-phone test: numbers, no picture)
  if (SHOW_STATS) statsBox.style.display = 'block';

  const S = {
    ws: null, open: false, cfg: null, csd: null, decoder: null, codec: '', needKey: true, pending: null,
    frames: 0, keys: 0, decoded: 0, drawn: 0, dropped: 0, errors: 0, resets: 0, bytes: 0, lastFrameAt: 0, hw: '',
    at: new Map(),                                  // chunk timestamp (us) -> capture time on this PC (ms, wall clock)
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

  function closeDecoder() {
    if (S.decoder) { try { S.decoder.close(); } catch (e) { /* closed */ } }
    S.decoder = null; S.needKey = true; S.at.clear();
    if (S.pending) { try { S.pending.frame.close(); } catch (e) { /* closed */ } S.pending = null; }
  }
  function askKey() { if (S.ws && S.open) { try { S.ws.send('k'); } catch (e) { /* closing */ } } }

  function buildDecoder() {
    closeDecoder();
    if (!S.cfg || !S.csd) return;
    if (typeof VideoDecoder !== 'function') { say('This browser cannot decode the phone camera (no WebCodecs).'); return; }
    S.codec = codecOf(S.csd);
    const d = new VideoDecoder({
      output: (frame) => {
        const now = Date.now(), at = S.at.get(frame.timestamp);
        S.at.delete(frame.timestamp);
        S.decoded++;
        if (at) push(S.dDecode, now - at, 600);
        if (S.pending) { try { S.pending.frame.close(); } catch (e) { /* closed */ } S.dropped++; }
        S.pending = { frame, at: at || 0 };
      },
      error: () => { S.errors++; S.resets++; S.decoder = null; S.needKey = true; askKey(); setTimeout(() => { if (!S.decoder) buildDecoder(); }, 50); },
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
    tryCfg().then((ok) => { if (!ok && S.decoder === d) { say('This browser cannot decode the phone camera (' + S.codec + ').'); closeDecoder(); } else askKey(); });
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
    S.at.set(ts, dv.getFloat64(1, true));
    if (S.at.size > 240) S.at.delete(S.at.keys().next().value);
    try { d.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ts, data })); S.needKey = false; }
    catch (e) { S.errors++; S.needKey = true; askKey(); }
  }

  function onMessage(ev) {
    if (typeof ev.data === 'string') return;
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
    const s = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/phone-video');
    s.binaryType = 'arraybuffer';
    S.ws = s;
    s.onopen = () => { S.open = true; };
    s.onmessage = onMessage;
    s.onerror = () => {};
    s.onclose = () => { S.open = false; if (S.ws === s) S.ws = null; closeDecoder(); S.cfg = null; S.csd = null; if (!S.stopped) setTimeout(connect, 1000); };
  }

  // ---------------------------------------------------------------- drawing: the newest picture, turned upright, fitted
  function draw() {
    requestAnimationFrame(draw);
    const now = Date.now();
    const p = S.pending;
    if (p && !DRAW) { S.pending = null; try { p.frame.close(); } catch (e) { /* closed */ } S.drawn++; push(S.rDraw, now, 400); if (p.at) push(S.dDraw, Date.now() - p.at, 600); }
    else if (p) {
      S.pending = null;
      const f = p.frame, rot = TURN !== null ? TURN : S.cfg ? S.cfg.rotation : 0, side = rot === 90 || rot === 270;
      const fw = f.displayWidth, fh = f.displayHeight, pw = side ? fh : fw, ph = side ? fw : fh;
      const cw = canvas.clientWidth || 1080, ch = canvas.clientHeight || 1920, dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const k = COVER ? Math.max(W / pw, H / ph) : Math.min(W / pw, H / ph);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.translate(W / 2, H / 2);
      if (MIRROR) ctx.scale(-1, 1);
      ctx.rotate(rot * Math.PI / 180);
      ctx.scale(k, k);
      ctx.drawImage(f, -fw / 2, -fh / 2);
      f.close();
      S.drawn++; push(S.rDraw, now, 400);
      if (p.at) push(S.dDraw, Date.now() - p.at, 600);
      say('');
    } else if (S.drawn && now - S.lastFrameAt > 1500) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);      // the phone stopped: nothing stale stays on stream
      S.drawn = 0;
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
  window.__phoneCam = { state, stop() { S.stopped = true; if (S.ws) { try { S.ws.close(); } catch (e) { /* closing */ } } }, start() { if (!S.stopped) return; S.stopped = false; if (!S.ws) connect(); } };
  connect();
  requestAnimationFrame(draw);
})();
