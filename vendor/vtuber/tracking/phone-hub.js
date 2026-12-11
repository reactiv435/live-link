// PHONE LINK, the tracker's source switch. Loaded by worker-hub.js as its LAST line (importScripts), so it sees the
// hub's own names. Kept apart from the hub on purpose: the whole switch is this file plus that one line.
//
// What it does: it joins the relay's `/phone` WebSocket (phone-relay.js). While the host's phone (the RV Tracker app)
// is sending, the PHONE is the tracker's source and the PC's model workers get no pictures at all:
//   * FACE  -> the face worker as { t: 'result' } (worker-face.js skips its model and runs the same face-signal.js, the
//             same raw result for the Mask, the same neutral capture) -> the hub's own onFace -> `perf`, as always;
//   * HANDS -> body-signal.js (no pose: the phone runs none), the v1 hands message, and `v8-hands` through the same
//             SMOOTH HANDS filter as the PC's hands, on every message (up to 60 a second);
//   * the numbers on the page come from the phone (camera rate, model times, true capture-to-here delay).
// The moment the phone stops (unplugged, the app closed, LIVE Link's card switched off: no FACE for 700 ms, or its BYE),
// camera pictures flow to the model workers again exactly as before: the webcam / OBS-window path is untouched.
// cfg.phone === false (the page's ?phone=0) switches all of this off: nothing is joined, nothing is wrapped in.
'use strict';
(function () {
  const PS = self.VTPhoneSource;
  if (!PS) return;
  const LIVE_MS = 700;                               // no FACE from the phone for this long: back to the PC camera
  const P = {
    ws: null, open: false, everOpen: false, retryMs: 1500, timer: null,
    faceAt: -1e12, handsAt: -1e12, wasLive: false, switches: 0,
    hello: null, status: null, w: 0, h: 0,
    faces: 0, hands: 0, bad: 0, dropped: 0, lastSeq: -1, missed: 0,
    rFace: new Rate(), rHands: new Rate(), inferF: new Window(300), inferH: new Window(300), delay: new Window(600), latency: new Window(300),
    wallMinusEpoch: null, wallSamples: [],
  };
  const live = () => cfg.phone !== false && epoch() - P.faceAt < LIVE_MS;

  // capture time: the relay stamps it on the wall clock (Date.now()), which this page shares with LIVE Link; the hub
  // works on its own epoch() (performance.timeOrigin + performance.now()). Date.now() rounds down to a whole ms, so the
  // largest difference seen in the last 10 s is the true one.
  function toHubClock(atWall, now) {
    const d = Date.now() - now;
    const s = P.wallSamples;
    s.push(now, d);
    while (s.length > 2 && s[0] < now - 10000) s.splice(0, 2);
    let best = -Infinity;
    for (let i = 1; i < s.length; i += 2) if (s[i] > best) best = s[i];
    P.wallMinusEpoch = best;
    return atWall - best;
  }

  function goLive(now) {
    P.wasLive = true; P.switches++;
    disp.clear();                                    // pictures waiting for a model worker are dropped: the phone is the source now
    cur = null;
    S.startedAt = now;
    post({ t: 'phone', live: true, hello: P.hello });
  }
  function goDark(why) {
    if (!P.wasLive) return;
    P.wasLive = false; P.switches++; P.faceAt = -1e12;
    lastBody = null;
    S.startedAt = epoch();                           // the load ladder judges the PC's models afresh
    post({ t: 'phone', live: false, why });
  }

  function onFaceMsg(u8, buf, now) {
    const h = PS.head(u8);
    if (!h) { P.bad++; return; }
    const at = toHubClock(h.at, now);
    if (!live() && !P.wasLive) { P.faceAt = now; goLive(now); } else P.faceAt = now;
    if (P.lastSeq >= 0 && h.seq > P.lastSeq + 1 && h.seq - P.lastSeq < 600) P.missed += h.seq - P.lastSeq - 1;
    P.lastSeq = h.seq;
    P.faces++; P.w = h.w; P.h = h.h;
    P.rFace.hit(now); R.in.hit(now);
    S.framesIn++; S.lastFrameAt = now; S.w = h.w; S.h = h.h; S.srcW = h.w; S.srcH = h.h; S.seq = h.seq;
    if (!ports.F) { P.dropped++; return; }
    // the face worker decodes it (one transfer, no copy of 478 points between workers)
    try { ports.F.postMessage({ t: 'result', seq: h.seq, at, w: h.w, h: h.h, buf }, [buf]); } catch (e) { P.dropped++; }
  }

  function onHandsMsg(u8, now) {
    const m = PS.decodeHands(u8);
    if (!m) { P.bad++; return; }
    if (!live()) return;                             // hands never switch the source by themselves
    const at = toHubClock(m.at, now);
    P.hands++; P.handsAt = now; P.rHands.hit(now); P.inferH.add(m.inferMs);
    const a = performance.now();
    const hres = handsShape(m.hands);
    let out = null;
    if (cfg.bodyOn) {
      try { out = bodySignal.process({ pose: { landmarks: [], worldLandmarks: [] }, hands: hres }, at, { width: m.w, height: m.h }) || null; }
      catch (e) { S.bodySignalErrors++; S.lastBodySignalError = String(e && e.message ? e.message : e); }
    }
    const v1 = handsV1.process(hres ? hres.landmarks : [], at, m.w, m.h, mirrorOn(), lineOn());
    if (m.hands.length) { handSeenAt = now; S.bodiesHand++; }
    wristSeen = false;
    S.bodiesDone++; S.lastBodyRan = now; R.body.hit(now);
    lastBody = cfg.bodyOn && out ? { at, body: out.body || null, hands: out.hands || null } : null;
    send(JSON.stringify(v1));
    if (ctl.puppets && ws && wsOpen && ws.readyState === 1) sendHands(at, m.w, m.h, smooth.active() ? smoothStep(m.hands, at, m.w, m.h) : m.hands);
    else if (smooth.active()) smoothStep(m.hands, at, m.w, m.h);
    W.handsMs.add(m.inferMs); W.sigB.add(performance.now() - a); W.bodyDelay.add(now - at);
    if (dbg) { dbg.poseMs.push(-1); dbg.handsMs.push(m.inferMs); dbg.sigB.push(performance.now() - a); dbg.bodyDelay.push(now - at); }
    if (cfg.preview && now - (P.pvAt || 0) > 90) {
      P.pvAt = now;
      post({ t: 'pv', who: 'B', pose: null, hands: m.hands.map((x) => { const o = new Float32Array(42); for (let i = 0; i < 21; i++) { o[i * 2] = x.lm[i * 3]; o[i * 2 + 1] = x.lm[i * 3 + 1]; } return o; }), at });
    }
  }

  function onMessage(ev) {
    if (typeof ev.data === 'string' || cfg.phone === false) return;
    const buf = ev.data, u8 = new Uint8Array(buf), now = epoch();
    const type = u8[0];
    if (type === PS.T.FACE) onFaceMsg(u8, buf, now);
    else if (type === PS.T.HANDS) onHandsMsg(u8, now);
    else if (type === PS.T.STATUS) P.status = PS.json(u8);
    else if (type === PS.T.HELLO) { P.hello = PS.json(u8); P.lastSeq = -1; }
    else if (type === PS.T.BYE) goDark('the phone link closed');
  }

  function connect() {
    P.timer = null;
    if (cfg.phone === false || !cfg.relayUrl) { P.timer = setTimeout(connect, 3000); return; }
    let url;
    try { const u = new URL(cfg.relayUrl); u.pathname = '/phone'; u.search = ''; url = u.href; } catch (e) { return; }
    let s;
    try { s = new WebSocket(url); } catch (e) { P.timer = setTimeout(connect, 5000); return; }
    s.binaryType = 'arraybuffer';
    P.ws = s;
    s.onopen = () => { P.open = true; P.everOpen = true; P.retryMs = 1500; };
    s.onmessage = onMessage;
    s.onerror = () => {};
    s.onclose = () => {
      P.open = false; if (P.ws === s) P.ws = null;
      goDark('the relay closed');
      // a server from before the phone link refuses this address: ask again, but rarely
      if (!P.everOpen) P.retryMs = Math.min(60000, P.retryMs * 2);
      P.timer = setTimeout(connect, P.retryMs);
    };
  }

  // ---------------------------------------------------------------- wrapped into the hub (three names, nothing else)
  // 1. camera pictures: while the phone is the source they stop at the door (no model worker sees one)
  const sourceFrame = onSourceFrame;
  onSourceFrame = function (frame, at, arrive) {
    if (live()) { try { frame.close(); } catch (e) { /* already closed */ } P.shut = (P.shut || 0) + 1; return; }
    if (P.wasLive) goDark('no face message for ' + LIVE_MS + ' ms');
    return sourceFrame(frame, at, arrive);
  };
  // 2. the face worker's answer to a phone result carries the phone's own model time
  const faceDone = onFace;
  onFace = function (m) {
    if (m && m.phone) { P.inferF.add(m.ms[0]); if (m.latency) P.latency.add(m.latency); P.delay.add(epoch() - m.at); }
    return faceDone(m);
  };
  // 3. the numbers
  const baseStats = stats;
  stats = function () {
    const s = baseStats(), now = epoch(), on = live();
    if (!on && P.wasLive) goDark('no face message for ' + LIVE_MS + ' ms');
    if (!P.hello && !P.faces && !P.status) return s;      // no phone was ever heard: the numbers are the tracker's own, to the letter
    const st = P.status || {};
    s.phone = {
      on: cfg.phone !== false, relay: P.open, live: on, device: P.hello ? String(P.hello.device || '').slice(0, 40) : '', app: P.hello ? String(P.hello.version || '').slice(0, 20) : '',
      camFps: typeof st.camFps === 'number' ? st.camFps : null, faceFps: P.rFace.get(now), handFps: P.rHands.get(now),
      faceMs: P.inferF.median, handMs: P.inferH.median, latencyMs: P.latency.median, delay: { med: P.delay.median, p95: P.delay.p95 },
      thermal: typeof st.thermal === 'number' ? st.thermal : null, batteryC: typeof st.batteryC === 'number' ? st.batteryC : null, plugged: typeof st.plugged === 'boolean' ? st.plugged : null,
      delegate: typeof st.delegate === 'string' ? st.delegate.slice(0, 12) : '', pic: [P.w, P.h], faces: P.faces, hands: P.hands, missed: P.missed, dropped: P.dropped, bad: P.bad, shut: P.shut || 0, switches: P.switches,
    };
    if (on) { s.source = 'phone'; s.cropped = false; s.shed = 'off'; s.shedLevel = 0; }
    return s;
  };
  // the ladder lightens the PC's models; while the phone is the source there is nothing to lighten
  const ladderUpdate = ladder.update.bind(ladder);
  ladder.update = function (x) { return live() ? false : ladderUpdate(x); };

  connect();
  self.VTPhoneHub = { live, state: () => ({ ...P, ws: null, wallSamples: null }) };
})();
