// Private Android AVC decoder. The same authenticated board owns the
// calibration view and its dedicated local Pose worker. No public route.
// Same relay envelope, AVC parameter sets and Annex B keyframes as phone-cam.js.
// The caller owns the authenticated socket, consent, source checks and canvas.
// Frames are borrowed for one synchronous callback. No transport or persistence.
(function (w) {
  'use strict';
  const worker = typeof document === 'undefined';
  if (!['http://127.0.0.1:18791','http://127.0.0.1:8797'].includes(location.origin) ||
      (worker ? location.pathname !== '/tracking/worker-hub.js' :
        w !== w.top || location.pathname !== '/vtuber.html')) return;
  const HEAD = 9, MAX = 4 * 1024 * 1024 + 64, FRESH = 700;
  const size = (a, b) => Number.isInteger(a) && Number.isInteger(b) &&
    a >= 16 && b >= 16 && a <= 4096 && b <= 4096 && a * b <= 4096 * 2160;

  // NAL type 7 describes the AVC profile, constraint flags and level.
  function codecOf(csd) {
    for (let i = 0; i + 6 < csd.length; ++i) {
      if (!csd[i] && !csd[i + 1] && csd[i + 2] === 1 && (csd[i + 3] & 31) === 7)
        return 'avc1.' + Array.from(csd.subarray(i + 4, i + 7), b => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  // info.width and height are the full upright picture. Rotation in clockwise
  // degrees is applied here, before an optional horizontal selfie reflection.
  function paint(ctx, frame, info, mirror = false, width = 360) {
    const canvas = ctx.canvas, height = Math.max(1, Math.round(width * info.height / info.width));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.save();
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2, height / 2);
      ctx.scale((mirror ? -1 : 1) * width / info.width, height / info.height);
      ctx.rotate(info.rotation * Math.PI / 180);
      ctx.drawImage(frame, -frame.displayWidth / 2, -frame.displayHeight / 2);
    } finally { ctx.restore(); }
  }

  function create({active, requestKey, onFrame, onClear, onError}) {
    let cfg = null, csd = null, decoder = null, closed = false, needKey = true;
    let asked = -Infinity, drawn = -Infinity, seen = performance.now(), failures = 0;
    const arrival = new Map();
    const usable = () => {
      try { return !closed && (worker || !document.hidden) && !!active(); } catch { return false; }
    };
    function reset() {
      const d = decoder;
      decoder = null;
      needKey = true;
      arrival.clear();
      if (d) try { d.close(); } catch {}
      drawn = -Infinity;
      seen = performance.now();
      try { onClear?.(); } catch {}
    }
    function stop() {
      if (closed) return;
      closed = true;
      clearInterval(watch);
      if (!worker) document.removeEventListener('visibilitychange', visibility);
      w.removeEventListener('pagehide', stop);
      cfg = csd = null;
      reset();
    }
    function fail(reason) {
      if (closed) return;
      stop();
      try { onError?.(reason); } catch {}
    }
    function ask() {
      if (!usable() || performance.now() - asked < 410) return;
      asked = performance.now();
      try { requestKey?.(); } catch {}
    }
    function visibility() { if (!usable()) stop(); }
    const watch = setInterval(() => {
      if (!usable()) return stop();
      const now = performance.now();
      if (Number.isFinite(drawn) && now - drawn > FRESH) return fail('stalled');
      if (!Number.isFinite(drawn) && now - seen > 3400) return fail('stalled');
      if (needKey && decoder?.state === 'configured') ask();
    }, 100);
    if (!worker) document.addEventListener('visibilitychange', visibility);
    w.addEventListener('pagehide', stop);

    function recover(d) {
      if (decoder !== d || closed) return;
      if (++failures > 2) return fail('decode');
      reset();
      configure();
    }
    async function configure() {
      if (!usable()) return stop();
      if (!cfg || !csd) return;
      if (typeof VideoDecoder !== 'function' || typeof EncodedVideoChunk !== 'function') return fail('unavailable');
      const codec = codecOf(csd);
      if (!codec) return fail('invalid');
      let d;
      try {
        d = new VideoDecoder({
          output(frame) {
            try {
              if (d !== decoder) return;
              if (!usable()) return stop();
              const now = performance.now(), at = arrival.get(frame.timestamp);
              arrival.delete(frame.timestamp);
              if (at === undefined || now - at > FRESH || now - drawn < (worker ? 27 : 33)) return;
              const rotation = cfg.rotation, side = rotation === 90 || rotation === 270;
              const width = side ? frame.displayHeight : frame.displayWidth;
              const height = side ? frame.displayWidth : frame.displayHeight;
              if (!size(width, height) || height / width > 4 || width / height > 4) return fail('invalid');
              drawn = now;
              failures = 0;
              onFrame(frame, {rotation, width, height, at});
            } catch { fail('decode'); } finally { frame.close(); }
          },
          error() { recover(d); },
        });
      } catch { return fail('unavailable'); }
      decoder = d;
      const base = {codec, codedWidth: cfg.w, codedHeight: cfg.h, optimizeForLatency: true};
      for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
        const params = {...base, hardwareAcceleration};
        try {
          const supported = (await VideoDecoder.isConfigSupported(params)).supported;
          if (d !== decoder) return;
          if (!usable()) return stop();
          if (!supported) continue;
          d.configure(params);
          ask();
          return;
        } catch { if (d !== decoder) return; }
      }
      fail('unavailable');
    }

    function push(buffer) {
      if (!usable()) return stop();
      if (!(buffer instanceof ArrayBuffer) || buffer.byteLength <= HEAD || buffer.byteLength > MAX) return;
      const u = new Uint8Array(buffer), type = u[0];
      if (type === 0x20) {
        cfg = csd = null;
        reset();
        if (u.length > 8192) return fail('invalid');
        try {
          const v = JSON.parse(new TextDecoder().decode(u.subarray(HEAD)));
          const rotation = ((Number(v.rotation ?? 0) % 360) + 360) % 360;
          if (v.codec !== 'h264' || !size(+v.w, +v.h) || rotation % 90 !== 0) return fail('invalid');
          cfg = {w: +v.w, h: +v.h, rotation};
        } catch { return fail('invalid'); }
      } else if (type === 0x21) {
        if (!cfg || u.length > 65536) return fail('invalid');
        reset();
        csd = u.slice(HEAD);
        configure();
      } else if (type === 0x22 && u.length > HEAD + 9) {
        const d = decoder, key = !!(u[HEAD + 8] & 1);
        if (d?.state !== 'configured' || (needKey && !key)) return;
        if (d.decodeQueueSize > 4) return recover(d);
        const view = new DataView(buffer), timestamp = Number(view.getBigInt64(HEAD, true) / 1000n);
        const capture = view.getFloat64(1, true), elapsed = capture ? Date.now() - capture : 0;
        // Phone Link can be acquiring the encoder clock. Keep a local freshness
        // bound even when capture time is zero or on the other Android clock.
        if (elapsed > FRESH && elapsed < 10000) { needKey = true; ask(); return; }
        const data = u.subarray(HEAD + 9);
        let packet = data;
        if (key) {
          packet = new Uint8Array(csd.length + data.length);
          packet.set(csd);
          packet.set(data, csd.length);
        }
        arrival.set(timestamp, performance.now() - (elapsed > 0 && elapsed <= FRESH ? elapsed : 0));
        if (arrival.size > 24) arrival.delete(arrival.keys().next().value);
        try {
          d.decode(new EncodedVideoChunk({type: key ? 'key' : 'delta', timestamp, data: packet}));
          needKey = false;
        } catch { recover(d); }
      }
    }
    return {push, stop};
  }
  w.RVPhoneMonitor = Object.freeze({create, paint});
})(typeof window === 'undefined' ? self : window);
