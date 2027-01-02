// PHONE LINK, the tracker's source switch. Loaded by worker-hub.js as its LAST line (importScripts), so it sees the
// hub's own names. Kept apart from the hub on purpose: the whole switch is this file plus that one line.
//
// What it does: it joins the relay's `/phone` WebSocket (phone-relay.js). While the host's phone (the RV Tracker app)
// is sending, the PHONE is the face source. In a paired native setup the chosen desktop camera still supplies pose
// and hands. Phone-only full body borrows the same device's video for Pose
// on the desktop. In portrait mode the PC's model workers get no pictures:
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
  // Reuse the transferred binary face in this worker. Do not request an
  // extra detector, picture or landmark message for mouth protection.
  try { if (!self.VTMaskWire) importScripts('../js/mask-wire.js'); } catch (_) { /* older tracker */ }
  const LIVE_MS = 700;                               // no FACE from the phone for this long: back to the PC camera
  const P = {
    ws: null, open: false, everOpen: false, retryMs: 1500, timer: null,
    faceAt: -1e12, handsAt: -1e12, handCount: null, handDetail: 'unknown',
    wasLive: false, switches: 0, generation: 0, revision: 0,
    hello: null, status: null, statusAt: -1e12, w: 0, h: 0,
    faces: 0, hands: 0, bad: 0, dropped: 0, lastSeq: -1, missed: 0,
    rFace: new Rate(), rHands: new Rate(), inferF: new Window(300), inferH: new Window(300), delay: new Window(600), latency: new Window(300),
    wallMinusEpoch: null, wallSamples: [],
  };
  // GROUP CAMERA: the phone is only the camera. Its points are not read at all: one glance at the kind of packet keeps
  // "the phone is there" true for the desk, and the next packet after it goes on as if the phone had just been plugged in.
  let heardAt = -1e12;
  const heard = (now) => cfg.rest === true && cfg.phone !== false && P.open && now - heardAt < 1100;
  const live = () => cfg.rest !== true && cfg.phone !== false && epoch() - P.faceAt < LIVE_MS;
  // Phone results go straight to F, outside the desktop frame dispatcher.
  // A restart requires sustained, fresh work with no matching completion.
  // Suppress retries across source changes and replacement attempts
  // until a worker has actually processed a fresh result again.
  let watch = null, awaitingRecovery = false, retryAfter = -Infinity;
  function resetFaceWatch() { watch = null; }
  const watching = () => P.open && wsOpen && phonePrimary && live() &&
    (ctl.maskScores || ctl.flowCam || nativeHost);
  function watchResult(at, now) {
    if (!watching() || !(P.faceDetail === 'points' ||
        (P.faceDetail === 'scores' && (nativeHost || ctl.maskScores)))) {
      resetFaceWatch();
      return false;
    }
    if (!watch) watch = { first:at, completed:-Infinity, since:null, count:0, warm:false };
    watch.latest = at;
    // Phone inference also runs without a desktop detector. Before the
    // first successful answer, require explicit worker readiness.
    if (watch.warm || ready.F) {
      if (watch.since === null) watch.since = now;
      watch.count++;
    }
    return true;
  }
  function faceCompleted(m) {
    if (!watch || m.generation !== P.generation || m.revision !== P.revision ||
        !Number.isFinite(m.at) || m.at < watch.first || m.at > watch.latest || m.at <= watch.completed) return;
    watch.completed = m.at;
    watch.since = null;
    watch.count = 0;
    // Finishing late proves the worker is responsive. Only a fresh
    // result can authorize another recovery after a failed replacement.
    if (m.t === 'face' && m.ok && currentFace(m, epoch())) {
      watch.warm = true;
      awaitingRecovery = false;
    }
  }
  function takeFaceStall(now) {
    if (!watch || awaitingRecovery || now < retryAfter || !watching() || now - watch.latest >= 340 ||
        watch.since === null || watch.count < 24 || (!watch.warm && !ready.F) ||
        now - watch.since < (watch.warm ? 12000 : 20000)) return false;
    awaitingRecovery = true;
    retryAfter = now + 60000;
    resetFaceWatch();
    return true;
  }
  // The hand detector can finish before the face detector for the same frame.
  // Keep its own watermark in both clocks. A fresh clock fit at the relay
  // can otherwise make a duplicate sensor exposure look a few ms newer.
  let lastHandAt = -Infinity, lastHandNs = 0n;
  let lastPhoneAt = -Infinity, lastPhoneNs = 0n, checkRestart = false;
  let waitingFace = null, handBudget = 0, latePair = false;
  // Mirror changes and frames share the face worker's ordered port. Keep a
  // boundary for named-only replies too: older workers omit faceMirror.
  let submittedMirror = null, mirrorSince = -Infinity;
  let cover = null, armFrame = null, armRest = null, scoreOnlyAt = -Infinity;
  // One camera owns the whole upper body. The companion always supplies
  // face + fingertip observations. Only a selected full-body phone can
  // lend *its own* video to the otherwise idle desktop pose worker.
  let poseBinding = '';
  let lane = null, poseLoadFailed = false, lastPose = null, phoneLegs = null;
  function poseSession() {
    if (!live() || !phonePrimary || phoneWithDesktop || !phoneFloor || !lowerSignal ||
        !cfg.bodyOn || !ready.P || !ports.P || !wsOpen || !P.w || !P.h ||
        !['http://127.0.0.1:18791/tracking/worker-hub.js','http://127.0.0.1:8797/tracking/worker-hub.js'].includes(self.location?.href)) return '';
    return [P.generation,P.revision,P.w,P.h].join('/');
  }
  function forgetPose() {
    lastPose = null;
    if (phoneLegs && phoneLegs === lowerSample) lowerSample = null;
    phoneLegs = null;
    if (phonePrimary && !phoneWithDesktop) lowerSignal?.reset();
  }
  function syncPose() {
    if (phoneWithDesktop) clearHandDetail();
    if (waitingFace && (!live() || phoneWithDesktop || !cfg.bodyOn || !nativeArms || fitWrists || fitDesktopAt ||
        nativeHost !== waitingFace.host || mirrorOn() !== waitingFace.mirror)) releaseFace(waitingFace, true);
    if (!lane && !poseLoadFailed && poseSession()) {
      try {
        if (!self.RVPhonePose) importScripts('./lib/phone-pose.js');
        lane = self.RVPhonePose.create({active:poseSession, epoch, turn:()=>P.turn||0,
          submit:(msg,list)=>ports.P.postMessage(msg,list), clear:forgetPose, receive:receivePose});
      } catch (_) { poseLoadFailed=true; lowerFaults++; }
    }
    // Host or mirror changes discard the previous landmarks and any
    // pending detector reply, but do not restart the same phone camera.
    const binding=legHost+'/'+mirrorOn();
    if (lane && poseBinding!==binding) lane.invalidate();
    poseBinding=binding;
    lane?.sync();
  }
  function receivePose(m) {
    // The video stream and CameraX analysis may use different resolutions.
    // Convert pixel scale without stretching a cropped or rotated view to
    // fit another. Only pair a wrist with a matching orientation and crop.
    const pose=poseShape(m.pose), at=m.at;
    const match=Math.abs(m.w*P.h/(m.h*P.w)-1)<.035;
    const w=match?P.w:m.w, h=match?P.h:m.h;
    phoneLegs = lowerSample = null;
    try { phoneLegs = lowerSample = lowerSignal.process(pose,at,w,h,mirrorOn()); }
    catch (_) { lowerFaults++; }
    const scale = phoneLegs ? lowerSignal.pixelsPerMetre : 0;
    const a = pose.landmarks?.[0];
    const torso = a?.length===33 && a[11].visibility>.56 && a[12].visibility>.56 &&
      a[11].x>a[12].x && Math.abs(a[11].y-a[12].y)*h < (a[11].x-a[12].x)*w;
    lastPose=torso ? {pose,at,scale,w,h} : null;
    // Phone hand detections normally drive the fast path below. Empty hand
    // checks also carry a timestamp. In battery saver a handset can skip
    // them entirely, so a reliable floor sample may still move the arms.
    if (nativeHost && torso && scale && at-lastHandAt>125 && (!lastBody||at>lastBody.at)) {
      try {
        const result=bodySignal.process({pose,hands:null,fullBodyScale:scale,poseAt:at},at,{width:w,height:h});
        if (result?.body) lastBody={at,body:result.body,hands:result.hands};
      } catch(e) { S.bodySignalErrors++; S.lastBodySignalError=String(e?.message||e); }
    }
    return !!phoneLegs;
  }
  function clearHandDetail() {
    armRest = null;
    P.handCount = null; P.handDetail = 'unknown';
    handBudget = 0; latePair = false;
  }
  function newHandStream(now) {
    clearHandDetail();
    cover = armFrame = null; scoreOnlyAt = -Infinity;
    forgetPose();
    lastHandAt = P.handsAt = -Infinity;
    lastHandNs = 0n;
    if (!phonePrimary || phoneWithDesktop) return;
    lastBody = null;
    bodySignal.reset?.();
    smooth.reset?.();
    handsV1.none(now, lineOn());
  }

  // capture time: the relay stamps it on the wall clock (Date.now()), which this page shares with LIVE Link; the hub
  // works on its own epoch() (performance.timeOrigin + performance.now()). Date.now() rounds down to a whole ms, so the
  // largest difference seen in the last 10 s is the true one.
  function toHubClock(atWall, now) {
    const d = Date.now() - now;
    const s = P.wallSamples;
    // A wall-clock correction must not make the old high-water mark
    // suppress ten seconds of otherwise current relay samples.
    if (P.wallMinusEpoch !== null && Math.abs(P.wallMinusEpoch - d) > 40) s.length = 0;
    s.push(now, d);
    while (s.length > 2 && s[0] < now - 10000) s.splice(0, 2);
    let best = -Infinity;
    for (let i = 1; i < s.length; i += 2) if (s[i] > best) best = s[i];
    P.wallMinusEpoch = best;
    return atWall - best;
  }

  function newRun(now) {
    resetFaceWatch();
    releaseFace(waitingFace, true);
    P.generation++; P.lastSeq = -1; P.faceDetail = 'unknown';
    lastPhoneAt = -Infinity; lastPhoneNs = 0n; checkRestart = false;
    submittedMirror = null; mirrorSince = -Infinity;
    newHandStream(now);
  }
  // A standby OBS source no longer delivers disposable pictures to wake
  // this check. Keep one deadline per live stream, not a timer per frame.
  let expiry = null;
  function checkExpiry() {
    expiry = null;
    if (!P.wasLive) return;
    if (!live()) return goDark('no face message for ' + LIVE_MS + ' ms');
    expiry = setTimeout(checkExpiry, Math.max(1, Math.ceil(P.faceAt + LIVE_MS - epoch())));
  }
  function goLive(now) {
    P.wasLive = true; P.faceAt = now; P.switches++;
    expiry = setTimeout(checkExpiry, LIVE_MS);
    applyPolicies(true);
    newRun(now);
    S.startedAt = now;
    post({ t: 'phone', live: true });
  }
  function goDark(why) {
    if (!P.wasLive) return;
    resetFaceWatch();
    releaseFace(waitingFace, true);
    clearTimeout(expiry); expiry = null;
    P.wasLive = false; P.switches++; P.faceAt = -1e12;
    cover = armFrame = armRest = null; scoreOnlyAt = -Infinity;
    applyPolicies(false);
    S.startedAt = epoch();                           // the load ladder judges the PC's models afresh
    post({ t: 'phone', live: false, why });
  }

  function onFaceMsg(u8, buf, now) {
    const h = PS.head(u8);
    if (!h) { P.bad++; return; }
    const at = toHubClock(h.at, now);
    if (!Number.isFinite(at) || now - at > 340 || at > now || !h.w || !h.h) { P.dropped++; return; }
    if (P.wasLive && !live()) goDark('face stream interrupted');
    const ns = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getBigInt64(PS.HEAD + 4, true);
    if (!P.wasLive) goLive(now);
    // A repeated sensor exposure is not a new face even if another clock
    // fit mapped it slightly later. It cannot keep the PC fallback asleep.
    if (at <= lastPhoneAt || (ns > 0n && ns <= lastPhoneNs)) { P.dropped++; return; }
    // A fast restart can send the same greeting without an intervening
    // BYE. Only reset on a sequence restart with a newer sensor exposure.
    if (checkRestart && h.seq < P.lastSeq && ns > lastPhoneNs) newRun(now);
    checkRestart = false;
    // A new exposure ends the previous wait. Never queue a second face.
    releaseFace(waitingFace);
    // Both detectors run independently on the same CameraX exposure.
    // Extend the usual 18 ms only after observing a matching pair. Keep
    // a little room for jitter and stop waiting after a miss or a run of
    // late pairs. A single outlier need not cost the next good sample.
    const skew = P.handsAt - P.faceAt;
    const pair = lastPhoneNs > 0n && lastHandNs === lastPhoneNs &&
      P.handCount > 0 && P.handDetail === 'world';
    if (!pair) handBudget = 0;
    else if (skew >= 35) handBudget = latePair ? 0 : Math.min(18, handBudget);
    else handBudget = Math.min(35, Math.max(18, Math.ceil(skew + 5), handBudget - 3));
    latePair = pair && skew >= 35;
    P.faceAt = now; lastPhoneAt = at;
    P.faceDetail = PS.faceDetail?.(u8) || 'unknown';
    if (ns > 0n) lastPhoneNs = ns;
    if (P.lastSeq >= 0 && h.seq > P.lastSeq + 1 && h.seq - P.lastSeq < 600) P.missed += h.seq - P.lastSeq - 1;
    P.lastSeq = h.seq;
    if (h.w !== P.w || h.h !== P.h) { clearHandDetail(); resetFaceWatch(); }
    P.faces++; P.w = h.w; P.h = h.h;
    syncPose();
    P.rFace.hit(now); R.in.hit(now);
    // Never overwrite the desktop capture's dimensions, cropping or sequence
    // with those of the portrait phone. Their clocks meet only at assembly.
    S.framesIn++; S.lastFrameAt = now;
    if (!ports.F) { P.dropped++; return; }
    const mirrored = mirrorOn();
    if (mirrored !== submittedMirror) { submittedMirror = mirrored; mirrorSince = at; resetFaceWatch(); }
    armFrame = (nativeHost || fitWrists) && !phoneWithDesktop && cfg.bodyOn ?
      PS.armFrame(u8,h,at,armFrame) : null;
    // Optional Android low-bandwidth mode can omit the mesh while
    // retaining a fresh affirmative face result and real hand landmarks.
    // Never invent an eye position or pass a missing face as a detection.
    scoreOnlyAt = (nativeHost || fitWrists) && !armFrame && (u8[PS.HEAD+16]&13)===9 &&
      PS.decodeFace(u8)?.scoreOnly ? at : -Infinity;
    // the face worker decodes it (one transfer, no copy of 478 points between workers)
    try { ports.F.postMessage({ t:'result', seq:h.seq, at, w:h.w, h:h.h, buf, generation:P.generation,
      revision:P.revision, armHost:nativeHost, watched:watchResult(at,now) }, [buf]); } catch (_) { resetFaceWatch(); P.dropped++; }
  }

  // No Pose landmarks are required on a phone-only portrait. Compare its
  // own hand observation to the mouth in a nearby face exposure. Both
  // models report normalised, unmirrored coordinates in the phone image.
  // Keep one candidate locally until the face arrives. No extra points go
  // onto the relay, into the monitor, or into a calibration.
  function rememberHands(packet, previous) {
    const stamp = lastBody?.hands?.observedAt;
    if (!nativeHost || !Number.isFinite(stamp) || stamp !== Math.round(lastBody.at * 10) / 10 ||
        !packet.hands.length || !self.VTMaskWire?.unpackFace) {
      cover = null; return;
    }
    const prior = !!cover && cover.part === previous && cover.hit && stamp > cover.at && stamp - cover.at <= 190;
    cover = { part:lastBody, at:stamp, w:packet.w, h:packet.h, points:packet.hands.map(h => h.lm),
      prior, hit:false, confirmed:false };
  }

  // 0 = clear, 1 = possible contact, 2 = a well-supported crossing.
  // Use the outer eye line for roll and the cheeks for face scale. The
  // centre follows the lips. A hand beside the face or under the chin
  // must not interrupt speech. A small detection on the lips themselves
  // needs a plausible palm and outside wrist before it can count.
  function crossing(face, hand) {
    if (!face?.lm || face.source !== 'phone' || !(face.w && face.h) ||
        Math.abs(face.w * hand.h / (face.h * hand.w) - 1) > .025) return 0;
    const p = face.lm, w = face.w, h = face.h;
    const dx = (p[263*3] - p[33*3]) * w, dy = (p[263*3+1] - p[33*3+1]) * h;
    const eyes = Math.hypot(dx, dy);
    if (!(eyes > 8)) return 0;
    const cheeks = Math.hypot((p[454*3]-p[234*3])*w, (p[454*3+1]-p[234*3+1])*h);
    const width = Math.max(1.22*eyes, Math.min(1.85*eyes, cheeks));
    const ux = dx / eyes, uy = dy / eyes;
    const cx = (p[13*3]+p[14*3])*.5, cy = (p[13*3+1]+p[14*3+1])*.5;
    if (!(cx > 0 && cx < 1 && cy > 0 && cy < 1 && width > 0)) return 0;
    let hit = 0;
    for (const lm of hand.points) {
      const palm = Math.hypot((lm[9*3]-lm[0])*w, (lm[9*3+1]-lm[1])*h) / width;
      const wrist = Math.hypot((lm[0]-cx)*w, (lm[1]-cy)*h) / width;
      if (!(palm > .16 && (wrist > .27 || palm > .33))) continue;
      let near = 0, inner = 0;
      for (let i = 0; i < 63; i += 3) {
        if (lm[i] < 0 || lm[i] > 1 || lm[i+1] < 0 || lm[i+1] > 1) continue;
        const x = (lm[i]-cx)*w, y = (lm[i+1]-cy)*h;
        const side = Math.abs(x*ux+y*uy)/width, vertical = Math.abs(y*ux-x*uy)/width;
        if (side < .34 && vertical < .20) near++;
        if (side < .22 && vertical < .12) inner++;
      }
      if (near >= 5 && inner >= 2 && palm > .22) return 2;
      if (near >= 3 && inner >= 1) hit = 1;
    }
    return hit;
  }
  function mouthCover(m, now) {
    const c = cover;
    if (!c) return null;
    if (!nativeHost || !cfg.bodyOn || phoneWithDesktop || c.part !== lastBody ||
        now - c.at > 295 || m.at - c.at > 150) {
      cover = null; return null;
    }
    if (c.at - m.at > 150) return null;
    if (c.points) {
      const face = m.found && m.face && m.raw && self.VTMaskWire.unpackFace(m.raw);
      const level = face && face.at === m.at ? crossing(face, c) : 0;
      c.points = null;
      c.hit = level > 0;
      // Repeated face ticks neither vote twice nor advance observedAt.
      c.confirmed = level === 2 || (c.hit && c.prior);
    }
    return c.confirmed ? c.at : null;
  }

  function onHandsMsg(u8, now) {
    if (phoneWithDesktop || !live()) return;
    const m = PS.decodeHands(u8);
    if (!m) { P.bad++; return; }
    const at = toHubClock(m.at, now);
    if (!Number.isFinite(at) || at > now || now - at >= 390 || at <= lastHandAt ||
        !m.w || !m.h || m.w !== P.w || m.h !== P.h) { P.dropped++; return; }
    // decodeHands already verified the full header. captureNs follows the
    // sequence field in the phone payload (older senders can leave it zero).
    const ns = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getBigInt64(PS.HEAD + 4, true);
    if (ns > 0n && ns <= lastHandNs) { P.dropped++; return; }
    const wait = waitingFace;
    const matchedFace = wait && ns === wait.ns && m.seq === wait.m.seq && now <= wait.until;
    // Do not put the next exposure's wrist on a face still waiting for
    // this one. An older or skipped detector run cannot renew its age.
    if (wait && !matchedFace && (ns >= wait.ns || now >= wait.until)) releaseFace(wait);
    if (ns > 0n) lastHandNs = ns;
    lastHandAt = at;
    // Packet rate includes successful empty checks. Report what the latest
    // matching phone exposure actually contained, without forwarding points.
    P.handCount = m.hands.length;
    P.handDetail = !P.handCount ? 'none' : m.hands[0].world ? 'world' : 'points';
    P.hands++; P.handsAt = now; P.rHands.hit(now); P.inferH.add(m.inferMs);
    const a = performance.now();
    const hres = handsShape(m.hands);
    let out = null;
    if (cfg.bodyOn) {
      try {
        // The current phone wrist and fingers belong to one exposure.
        // Never pair them with a shoulder from the other camera.
        const phone = !!(nativeHost || fitWrists) && m.w === P.w && m.h === P.h;
        // A fallback sensor crop may differ from the encoded AVC crop.
        // Never mix those coordinate systems. With zero fingers detected,
        // let the full-body video alone supply shoulders, arms and legs.
        const match=lastPose?.w===m.w && lastPose.h===m.h;
        const sample=phone && lastPose && (match || !m.hands.length) &&
          Math.abs(at-lastPose.at)<155 && now-lastPose.at<225 ? lastPose : null;
        out = bodySignal.process({ pose:sample?.pose, hands:hres,
          fullBodyScale:sample?.scale||0, poseAt:sample?.at,
          phone:phone&&(!sample||match), scoreOnlyAt,
          armRest:phone && armRest?.host === nativeHost && armRest?.mirror === mirrorOn() ? armRest : null,
          armFrame:phone ? armFrame : null }, at, { width:sample?.w||m.w, height:sample?.h||m.h }) || null;
        if (fitWrists && phone) {
          const point=side=>{
            const screen=(side==='R')===mirrorOn()?'r':'l';
            const hand=out?.hands?.[screen], p=m.hands[bodySignal.debug?.assign?.[side]]?.lm;
            return hand && !hand.ambiguous && p && p[0]>=0 && p[0]<=1 && p[1]>=0 && p[1]<=1 ?
              [p[0],p[1],hand.whole===true] : null;
          };
          // Local worker -> board only. Two wrist centres, no face mesh.
          post({t:'fit-wrists',at,w:m.w,h:m.h,turn:P.turn||0,left:point('L'),right:point('R')});
        }
      }
      catch (e) { S.bodySignalErrors++; S.lastBodySignalError = String(e && e.message ? e.message : e); }
    }
    const v1 = handsV1.process(hres ? hres.landmarks : [], at, m.w, m.h, mirrorOn(), lineOn());
    if (m.hands.length) { handSeenAt = now; S.bodiesHand++; }
    wristSeen = false;
    S.bodiesDone++; S.lastBodyRan = now; R.body.hit(now);
    const previous = lastBody;
    lastBody = cfg.bodyOn && out ? { at, body: out.body || null, hands: out.hands || null } : null;
    rememberHands(m, previous);
    if (matchedFace) releaseFace(wait);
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

  // The phone can rebind a lens without opening a new connection. STATUS
  // carries the actual lens then, while a video repair may replay the
  // *original* HELLO. Keep both observations separate and local. Only the
  // count of confirmed changes is used by the guided fitting.
  const field = v => typeof v === 'string' || Number.isFinite(v) ? String(v).trim() : '';
  let selection = {}, greeting = '';
  function observeCamera(next, now) {
    const changed = Object.keys(next).some(k => next[k] && selection[k] && next[k] !== selection[k]);
    if (changed) {
      // A missing field is unknown, not a new camera. Don't carry a lens
      // or facing from the old camera into the new one's first STATUS.
      selection = { maker:selection.maker, model:selection.model };
      P.revision++;
      if (P.wasLive) newRun(now);
    }
    for (const k of Object.keys(next)) if (next[k]) selection[k] = next[k];
    return changed;
  }
  function observeGreeting(h, now) {
    const c = h.camera || {}, id = field(c.id ?? h.cameraId);
    const next = { maker:field(h.maker), model:field(h.device) };
    // Before CameraX binds, RV Tracker advertises a placeholder rear-main
    // with no id and zero fps. Wait for actual hardware facts in STATUS.
    if (id || c.fps !== 0) Object.assign(next, { id, lens:field(c.lens), facing:field(c.facing) });
    const signature = JSON.stringify(next);
    if (signature === greeting) return false;
    greeting = signature;
    return observeCamera(next, now);
  }
  function onMessage(ev) {
    if (cfg.phone === false) return;
    if (typeof ev.data === 'string') {
      if (/^upright:(0|90|180|270)$/.test(ev.data)) {
        const next = Number(ev.data.slice(8));
        if (next !== (P.turn || 0)) {
          P.turn = next;
          P.revision++;
          if (P.wasLive) newRun(epoch());
        }
      }
      return;
    }
    const buf = ev.data, u8 = new Uint8Array(buf), now = epoch();
    const type = u8[0];
    if (cfg.rest === true && (type === PS.T.FACE || type === PS.T.HANDS)) {
      const h = type === PS.T.FACE && PS.head(u8);
      if (h) { heardAt = now; if (h.w && h.h) { P.w = h.w; P.h = h.h; } }
      return;
    }
    if (type === PS.T.BYE) heardAt = -1e12;
    if (type === PS.T.FACE) onFaceMsg(u8, buf, now);
    else if (type === PS.T.HANDS) onHandsMsg(u8, now);
    else if (type === PS.T.STATUS) {
      P.status = PS.json(u8); P.statusAt = now;
      if (P.status) observeCamera({ id:field(P.status.cameraId), lens:field(P.status.lens) }, now);
    }
    else if (type === PS.T.HELLO) {
      const hello = PS.json(u8);
      if (!hello) { P.bad++; return; }
      // A video repair replays the tracking HELLO as well. A duplicate
      // must not cancel a guided capture, reset adaptive filters or erase
      // status. Lens and facing both occur in existing phone greetings.
      const prev = P.hello, changed = observeGreeting(hello, now);
      P.hello = hello;
      if (prev && !changed && P.wasLive && live()) { checkRestart = true; return; }
      P.status = null; P.statusAt = -1e12;
    }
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
  // 1. Only already-selected desktop pictures for paired pose may continue.
  // applyPolicies has disabled the desktop face worker for this entire span.
  const sourceFrame = onSourceFrame;
  onSourceFrame = function (frame, at, arrive, privateLens) {
    if (live()) {
      if (phoneWithDesktop) return sourceFrame(frame, at, arrive, privateLens);
      try { frame.close(); } catch (e) { /* already closed */ }
      P.shut = (P.shut || 0) + 1; return;
    }
    if (P.wasLive) goDark('no face message for ' + LIVE_MS + ' ms');
    return sourceFrame(frame, at, arrive, privateLens);
  };
  // 2. the face worker's answer to a phone result carries the phone's own model time
  const faceDone = onFace;
  function currentFace(m, now) {
    const mirrored = typeof m.faceMirror === 'boolean' ? m.faceMirror : submittedMirror;
    return P.wasLive && live() && m.generation === P.generation && m.revision === P.revision &&
      mirrored === mirrorOn() && m.at >= mirrorSince &&
      Number.isFinite(m.at) && now >= m.at && now - m.at <= 340;
  }
  function deliverFace(m, now) {
    P.inferF.add(m.ms[0]); if (m.latency) P.latency.add(m.latency); P.delay.add(now - m.at);
    m.phoneCoverAt = mouthCover(m, now);
    return faceDone(m);
  }
  function releaseFace(wait, drop = false) {
    if (!wait || wait !== waitingFace) return;
    waitingFace = null;
    clearTimeout(wait.timer);
    const now = epoch();
    if (drop || !currentFace(wait.m, now)) { P.dropped++; return; }
    return deliverFace(wait.m, now);
  }
  onFace = function (m) {
    if (!m?.phone) return faceDone(m);
    faceCompleted(m);
    const now = epoch();
    if (!currentFace(m, now)) { P.dropped++; return; }
    // Consume the worker's private calibration here. Keep it out of perf,
    // face detection, handedness, the pose lane and gesture eligibility.
    armRest = !phoneWithDesktop && nativeHost && m.armRest?.host === nativeHost && m.armRest.at === m.at
      ? { ...m.armRest, mirror:mirrorOn() } : null;
    if (m.armRest) delete m.armRest;
    // At 15 Hz and 110 ms delay a face-first reply otherwise sends the
    // *previous* palm at 177 ms, already too late to start Fire. Wait only
    // for an active actor's recently seen world hand, and only if that
    // older palm is nearing expiry. Leave 16 ms to draw before 166 ms.
    // One matching sensor exposure releases the face immediately. There
    // is no second perf, timestamp adjustment or simulated hand sample.
    const budget = Math.min(handBudget, Math.floor(150 - (now - m.at)));
    if (budget > 0 && m.face && nativeHost && nativeArms && !phoneWithDesktop &&
        cfg.bodyOn && wsOpen && !fitWrists && !fitDesktopAt && lastBody?.at === lastHandAt &&
        now - P.handsAt < 120 && now - lastHandAt >= 130 &&
        m.at === lastPhoneAt && m.seq === P.lastSeq && lastPhoneNs > lastHandNs && lastHandNs > 0n) {
      const wait = waitingFace = { m, ns:lastPhoneNs, host:nativeHost, mirror:mirrorOn(), until:now+budget };
      wait.timer = setTimeout(() => releaseFace(wait), budget);
      return;
    }
    return deliverFace(m, now);
  };
  // 3. the numbers
  const baseStats = stats;
  stats = function () {
    const now = epoch(), on = live();
    if (!on && P.wasLive) goDark('no face message for ' + LIVE_MS + ' ms');
    const s = baseStats();
    if (!P.hello && !P.faces && !P.status && !heard(now)) return s;      // no phone was ever heard: the numbers are the tracker's own, to the letter
    const st = P.status || {};
    const handsFresh = on && !phoneWithDesktop && now >= lastHandAt && now - lastHandAt < 390;
    s.phone = {
      // Keep the existing model label for Show. No camera id, comparison
      // key or full phone greeting is sent to the board.
      // An old greeting may still say false after repair. Always require the latest wire detail too.
      canEnablePoints:!!(on && P.faceDetail==='scores' && P.hello?.app==='rv-phone-tracker' &&
        P.hello?.settings?.mesh===false && P.hello?.features?.mesh===false),
      on: cfg.phone !== false, relay: P.open, live: on || heard(now), faceDetail: on ? P.faceDetail : 'unknown', revision: P.revision, turn: P.turn || 0,
      handCount: handsFresh ? P.handCount : null, handDetail: handsFresh ? P.handDetail : 'unknown',
      device: P.hello ? String(P.hello.device || '').slice(0, 40) : '', app: P.hello ? String(P.hello.version || '').slice(0, 20) : '',
      camFps: typeof st.camFps === 'number' ? st.camFps : null, faceFps: P.rFace.get(now), handFps: P.rHands.get(now),
      ownFace: typeof st.faceFps === 'number' ? st.faceFps : null, ownHands: typeof st.handFps === 'number' ? st.handFps : null, workLevel: Number.isInteger(st.workLevel) ? st.workLevel : null,
      faceMs: P.inferF.median, handMs: P.inferH.median, latencyMs: P.latency.median, delay: { med: P.delay.median, p95: P.delay.p95 },
      battery: Number.isInteger(st.battery)&&st.battery>=0&&st.battery<=100?st.battery:null, charging: typeof st.charging==='boolean'?st.charging:null,
      saver:typeof st.batterySaver==='boolean'?st.batterySaver:null,heatLevel:Number.isInteger(st.heatLevel)?st.heatLevel:null,stale:now-P.statusAt>5000,
      thermal: typeof st.thermal === 'number' ? st.thermal : null, batteryC: typeof st.batteryC === 'number' ? st.batteryC : null, plugged: typeof st.plugged === 'boolean' ? st.plugged : null,
      delegate: typeof st.delegate === 'string' ? st.delegate.slice(0, 12) : '', pic: [P.w, P.h], faces: P.faces, hands: P.hands, missed: P.missed, dropped: P.dropped, bad: P.bad, shut: P.shut || 0, switches: P.switches,
    };
    if (on) {
      s.source = 'phone';
      if (!phoneWithDesktop && s.lowerBody && phoneFloor) {
        const report=lane?.status() || {phonePose:false,poseState:poseLoadFailed?'unavailable':'starting',poseFps:0};
        Object.assign(s.lowerBody,report,{active:report.phonePose===true});
      }
      if (!phoneWithDesktop) {
        s.src = [P.w, P.h]; s.pic = [P.w, P.h]; s.cropped = false; s.shed = 'off'; s.shedLevel = 0;
      }
    }
    return s;
  };
  // Only a paired camera still has a desktop workload to manage.
  const ladderUpdate = ladder.update.bind(ladder);
  ladder.update = function (x) { return live() && !phoneWithDesktop ? false : ladderUpdate(x); };

  connect();
  self.VTPhoneHub = { live, rest: () => goDark('group camera'), syncPose, resetFaceWatch, faceCompleted, takeFaceStall, onPose:m=>lane?.accept(m),
    ownsPose:legs=>!!legs && legs===phoneLegs && !!poseSession(),
    state: () => ({ ...P, ws: null, wallSamples: null }) };
})();
