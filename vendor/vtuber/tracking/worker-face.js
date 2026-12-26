// Tracker v2, Worker F: FaceLandmarker on every frame it is handed, then tracking/lib/face-signal.js (FACE agent) turns
// the raw result into the `face` part of the perf message. Classic worker.
//   page -> worker : init { port, delegate, mp, mirror, calib, forceStub }, cmd { op }, preview { on }
//   hub  -> worker : (on the port) frame { frame, at, seq, w, h }, mirror { on }
//   hub  -> worker : raw { on }   (the Mask is the chosen character: the raw result goes along with every face message)
//   worker -> hub  : face { seq, at, ok, face, ms: [model, signal], found, raw }, state { ready }   (ok false = the model did not run;
//                    raw = js/mask-wire.js packFace: the 478 points + 52 scores + matrix, only while the Mask is chosen)
//   worker -> page : mask-rest { ok, frames: [raw ...], w, h }   the raw results of a guided capture when it ends (ok = it ended `done`): the Mask's resting face
//   worker -> page : info { ... }, calib { data, info }, pv { lm },
//                    capture { status: { state, progress, reason, seq }, info: { captured, capturedAtMs, adaptive, samples }, why, stalled }
//                      = the guided "Capture neutral face" (V2-FIX-ROUND.md): about 10 a second while it collects, once when it ends
'use strict';
importScripts('./lib/worker-common.js', './lib/scheduler.js');
let Wire = null;
try { importScripts('../js/mask-wire.js'); Wire = self.VTMaskWire || null; } catch (e) { Wire = null; }   // the Mask's raw points; without the file only the Mask is lost
const { epoch, gate, loadVision, glRenderer, makeTask, warmUp } = self.VTW;
let first = false;      // it has not been prepared yet: a changed setting is only kept
// PHONE LINK: a face result the host's phone already worked out ({ t: 'result' } from tracking/phone-hub.js)
let PS = null;
try { importScripts('./lib/phone-source.js'); PS = self.VTPhoneSource || null; } catch (e) { PS = null; }

// the FACE agent's module; the stand-in only when that file is missing or broken
let FS = null, stub = false, stubWhy = '';
try { importScripts('./lib/face-signal.js'); FS = self.VTFaceSignal || null; if (!FS) stubWhy = 'face-signal.js loaded but VTFaceSignal is missing'; }
catch (e) { stubWhy = 'face-signal.js could not be loaded'; }
if (!FS) { importScripts('./lib/signal-stubs.js'); FS = self.VTFaceSignalStub; stub = true; }

const MODEL = './vendor/models/face_landmarker.task';
const OPTS = { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5 };
let hub = null, task = null, signal = null;
let cfg = { delegate: 'GPU', mp: '0.10.21', mirror: false };
const st = { ready: false, delegate: '', fellBack: false, error: '', renderer: '', rebuilds: 0, lastRebuildWhy: '', lost: 0, fails: 0, signalErrors: 0, lastSignalError: '', warn: '' };
let t0ms = null, lastTs = 0, preview = false, lastPv = 0, building = false, forcedCpu = false;
let rawOn = false, rawSeq = 0, acceptScores = false, fittedHost = false;
let restFrames = null, attempt = 0;    // only accepted raw frames of this capture, never a preview backlog
const drift = new self.VTSched.DriftWatch();

// ---------------------------------------------------------------- the guided neutral capture
// face-signal.js collects and judges the frames (captureNeutral / captureStatus / calibrationInfo); this worker only
// reports what it says. The page never shows "Captured" before the module's state is `done`.
const CAPTURE = { holdMs: 2000, timeoutMs: 5000 };
let guide = null;       // the three capture calls of the signal module
let capWatch = null;    // while a capture runs: { seq, t0, postAt, why: { reason: frames }, timer }
/** The three calls: from the module itself, or (a face-signal.js from before the guided capture) read from what it does offer. */
function guidedApi(sig) {
  if (typeof sig.captureStatus === 'function' && typeof sig.calibrationInfo === 'function') return sig;
  let cur = { state: 'idle', progress: 0, reason: null, seq: 0 }, t0 = 0, mark = 0;
  const held = () => { try { return sig.getCalibration() || {}; } catch (e) { return {}; } };
  return {
    legacy: true,
    captureNeutral() { mark = held().capturedAt || 0; t0 = epoch(); sig.captureNeutral(1000); cur = { state: 'collecting', progress: 0, reason: null, seq: cur.seq }; },
    captureStatus() {
      if (cur.state === 'collecting') {
        const at = held().capturedAt || 0, el = epoch() - t0;
        if (at && at !== mark) cur = { state: 'done', progress: 1, reason: null, seq: cur.seq + 1 };      // the old module only says so when its capture is really in
        else if (el > CAPTURE.timeoutMs) cur = { state: 'rejected', progress: 0, reason: 'timeout', seq: cur.seq + 1 };
        else cur.progress = Math.min(0.9, el / 1400);
      }
      return { ...cur };
    },
    calibrationInfo() { const c = held(); return { captured: !!c.capturedAt, capturedAtMs: c.capturedAt || null, adaptive: true, samples: c.frames || 0 }; },
  };
}
const calibInfo = () => { try { return guide.calibrationInfo(); } catch (e) { return null; } };
const captureNow = () => { try { return guide.captureStatus(); } catch (e) { return { state: 'idle', progress: 0, reason: null, seq: 0 }; } };
let guideBox = null, guidedId = 0, rehearsalUntil = 0, rehearsalId = 0;
const postCapture = (status, extra) => self.postMessage({ t: 'capture', who: 'F', status, guideBox, guidedId, attempt, info: calibInfo(), legacy: !!guide.legacy, ...extra });
function stopWatch() { if (capWatch) { clearInterval(capWatch.timer); capWatch = null; } }
function startCapture(id, serial) {
  stopWatch(); guide.cancelCapture?.(); restFrames = null; guideBox = null;
  guidedId = Number.isSafeInteger(id) ? id : 0;
  attempt = Number.isSafeInteger(serial) ? serial : 0;
  const t0 = epoch();
  const phoneFit=guidedId>0&&phoneSignal;
  const timeoutMs=phoneFit?10500:CAPTURE.timeoutMs;
  try { guide.captureNeutral({ ...CAPTURE, notBefore:t0, timeoutMs, phoneFit }); }
  catch (_) { postCapture({ state:'rejected', progress:0, reason:'timeout', seq:-1 }); return; }
  const s = captureNow();
  capWatch = { seq: s.seq, t0, timeoutMs, postAt: 0, why: {}, timer: setInterval(() => watchCapture(false), 250) };
  restFrames = Wire && typeof guide.acceptedFrame === 'function' ? { group:-1, list:[], w:0, h:0 } : null;
  postCapture(s);
}
/** After every frame while a capture runs (and on a slow timer, so the page also hears about a capture that no frame reaches). */
function watchCapture(fromFrame) {
  if (!capWatch) return;
  const s = captureNow(), now = epoch();
  if (s.seq !== capWatch.seq || s.state !== 'collecting') {            // it ended: done or rejected
    let why = null, n = 0;
    for (const k in capWatch.why) if (capWatch.why[k] > n) { n = capWatch.why[k]; why = k; }
    stopWatch();
    postCapture(s, { why: s.why || why });                              // why = what was wrong in most of the frames that were not accepted (the module's own count when it gives one)
    const rest = restFrames; restFrames = null;
    if (s.state === 'done') {
      sendCalib(true);
      // One continuous, validated set, including the final accepted frame.
      // No poor capture is promoted to a Mask rest, even on first launch.
      if (rest && rest.list.length >= 12) {
        const list = rest.list;
        try { self.postMessage({ t:'mask-rest', who:'F', guidedId, attempt, ok:true,
          frames:list, w:rest.w, h:rest.h, family:activeKind, reflected:reflected(streams.get(activeKind)?.view) }, list); } catch (_) { /* keep prior rest */ }
      }
    }
    return;
  }
  if (fromFrame && s.reason) capWatch.why[s.reason] = (capWatch.why[s.reason] || 0) + 1;
  if (now - capWatch.t0 > capWatch.timeoutMs + 1500) {
    stopWatch(); guide.cancelCapture?.(); restFrames = null; guideBox = null;
    postCapture({ state:'rejected', progress:0, reason:'timeout', seq:s.seq }, { why:'no-face' });
    return;
  }
  if (now - capWatch.postAt >= 100) { capWatch.postAt = now; postCapture(s); }
}

const info = () => self.postMessage({ t: 'info', who: 'F', ...st, stub, stubWhy, mp: self.VTW.version });
const setReady = (v) => { st.ready = v; if (hub) hub.postMessage({ t: 'state', ready: v }); info(); };

async function build(why) {
  if (building) return;
  building = true;
  setReady(false);
  try {
    if (task) { try { task.close(); } catch (e) { /* ignore */ } task = null; }
    const r = await makeTask('FaceLandmarker', MODEL, OPTS, cfg.delegate, () => { st.lost++; build('the graphics context was lost'); });
    await gate?.turn();
    lastTs = warmUp(r.task, lastTs);
    task = r.task; st.delegate = r.delegate; st.fellBack = r.fellBack; st.fails = 0;
    st.warn = r.fellBack ? 'Face tracking fell back to the PROCESSOR (slow): ' + (r.error || '')
      : forcedCpu ? 'Face tracking was moved to the PROCESSOR after repeated graphics errors (slow).' : '';
    if (forcedCpu) st.fellBack = true;
    if (why) { st.rebuilds++; st.lastRebuildWhy = why; }
    if (why !== 'slow') drift.reset(epoch());       // a new task for another reason: what the watchdog learned no longer applies
    st.error = '';
    building = false;
    setReady(true);
  } catch (e) {
    building = false;
    st.error = 'Could not load the face model: ' + (e && e.message ? e.message : e);
    info();
  }
}

// Each camera family owns a small signal instance, never another detector.
// Keep stream generation and selection revision strictly worker-local. No
// camera label, device identifier, screen name or raw frame is persisted.
const families = new Set(['cam','display','obs','file','phone']);
const streams = new Map();
let phoneSignal = false, activeKind = null, seed = null;
// Preserve a guided neutral in its original camera coordinates. Remap
// from that original each time so repeated OBS cuts never add up rounding
// errors. Never save a device name, an image or a stream identifier.
function readView(v){
  if(!Array.isArray(v)||v.length!==7||!v.every(Number.isFinite))return null;
  const [swap,x,w,y,h,stretch,aspect]=v;
  if((swap!==0&&swap!==1)||!(stretch>.1&&stretch<6&&aspect>.04&&aspect<25))return null;
  if(!(Math.abs(w)>.003&&Math.abs(h)>.003&&
       [x,x+w,y,y+h].every(u=>u>=-.006&&u<=1.006)))return null;
  return v.slice();
}
function reflected(v){return !!v&&(v[0]+Number(v[2]<0)+Number(v[4]<0))%2===1;}
function reverseSides(pack,geo){
  const out={};
  for(const name of Object.keys(pack)){
    const swap=geo ? name.replace(/[RLrl]$/,l=>({r:'l',l:'r',R:'L',L:'R'})[l]) :
      name.replace(/(Left|Right)$/,s=>s==='Left'?'Right':'Left');
    let row=pack[swap]||pack[name];
    if(geo&&/^(?:irisX[rl]|mouthX)$/.test(name))
      row=[-row[0],row[2],row[1],row[3]];
    out[name]=row;
  }
  return out;
}
function frameNeutral(saved,next){
  const from=saved.view;
  if(!from||!next||from.every((a,i)=>a===next[i]))return saved;
  // An upside-down source, changed aspect or a distorted camera no
  // longer has the same geometry. Keep the original parked and let the
  // signal use its ordinary adaptive neutral in that view.
  if(from[0]!==next[0]||from[4]*next[4]<=0||
    Math.abs(from[5]/next[5]-1)>.035||Math.abs(from[6]/next[6]-1)>.035)return null;
  const flip=from[2]*next[2]<0,h=saved.head;
  const cx=(from[1]+h.cx*from[2]-next[1])/next[2];
  const cy=(from[3]+h.cy*from[4]-next[3])/next[4];
  const hw=h.hw*Math.abs(from[2]/next[2]);
  if(!(cx>=0&&cx<=1&&cy>=0&&cy<=1&&hw>.025&&hw<1.9))return null;
  const sign=flip?-1:1;
  return {...saved,view:next,head:{...h,cx,cy,hw,yaw:h.yaw*sign,roll:h.roll*sign},
    geo:flip?reverseSides(saved.geo,true):saved.geo,bs:flip?reverseSides(saved.bs,false):saved.bs};
}
function park(signal,view){
  const data=signal.getCalibration();
  return data?.captured===true?{...data,view:readView(view)}:null;
}
function fitView(rec,m){
  if(stub||m.buf)return;
  const v=readView(m.view);
  if(!v)return;
  const neutral=rec.neutral;
  if(neutral){
    // A legacy capture has no rectangle. Associate it with the first
    // view in this run, without altering the saved profile on disk.
    if(!neutral.view)neutral.view=v;
    const corrected=frameNeutral(neutral,v);
    const sig=FS.create({mirror:cfg.mirror});
    rec.incompatible=!corrected||!sig.setCalibration(corrected);
    rec.sig=sig;
  }
  rec.view=v;
}
function loadSignal(data) {
  streams.clear(); activeKind = null; phoneSignal = false; seed = null;
  newSignal();
  if (!data) return false;
  if (stub) { signal.setCalibration(data); return true; }
  if (!families.has(data.source)) {
    // Older files have no camera tag. Their channel priors remain useful,
    // but their head position may belong to a completely different picture.
    const prior = { ...data, captured:false, head:null };
    if (!signal.setCalibration(prior)) return false;
    seed = prior;
    return true;
  }
  if (!signal.setCalibration(data)) return false;
  streams.set(data.source, { sig:signal, neutral:park(signal,data.view), run:null, revision:null, last:-Infinity });
  for (const k of families) {
    const prev = data.others?.[k];
    if (k === data.source || !prev || prev.captured !== true || prev.source !== k) continue;
    const saved = FS.create({ mirror:cfg.mirror });
    if (saved.setCalibration(prev)) streams.set(k, { sig:saved, neutral:park(saved,prev.view), run:null, revision:null, last:-Infinity });
  }
  return true;
}
function interruptCapture() {
  if (!capWatch) return;
  stopWatch(); guide.cancelCapture?.(); restFrames = null; guideBox = null;
  postCapture({state:'rejected', progress:0, reason:'source'}, {why:'source'});
}
function useFaceSource(m) {
  const k = m.buf ? 'phone' : families.has(m.family) && m.family !== 'phone' ? m.family : 'cam';
  const run = m.generation ?? 0, revision = m.revision ?? 0;
  let rec = streams.get(k);
  if (rec && rec.run !== null && run < rec.run) return false;
  if (rec && m.at <= rec.last) return false;
  if (k !== activeKind || rec?.run !== run || rec?.revision !== revision) {
    interruptCapture();
    // A newer lens can already have been reported by STATUS before its
    // first accepted face, while a saved signal is still unbound.
    const switchedBeforeFace=k==='phone'&&revision>0&&rec?.revision==null;
    if (!rec || switchedBeforeFace || (rec.revision !== null && rec.revision !== revision)) {
      const sig = stub && !activeKind ? signal : FS.create({ mirror:cfg.mirror });
      if (seed) sig.setCalibration(seed);
      // A run-only reconnect keeps its calibrated signal. A confirmed new
      // camera must also suppress the portrait's older raw neutral until
      // this camera completes a guided capture, including on a phone.
      streams.set(k, rec={ sig, last:-Infinity,incompatible:!!rec||switchedBeforeFace });
    }
    fitView(rec,m);
    activeKind = k; phoneSignal = k === 'phone';
    rec.run = run; rec.revision = revision;
    signal = rec.sig; guide = guidedApi(signal);
    signal.setMirror(cfg.mirror);
    signal.reset?.();
    postCapture(captureNow(), {sourceChanged:true});
  }
  rec.last = m.at;
  return true;
}
function fresh(m) {
  // Desktop and OBS enter in hub epoch milliseconds. Phone, including USB,
  // has already been converted from relay wall time in phone-hub.js.
  const age = epoch() - m.at;
  return Number.isFinite(m.at) && age >= 0 && age <= 340 && m.w > 0 && m.h > 0;
}
function dropFrame(m) {
  try { m.frame?.close(); } catch (_) { /* already released */ }
  if (capWatch) { guideBox = null; watchCapture(false); }
  // Release the dispatcher slot for a desktop frame. A phone result did
  // not reserve one and must never release somebody else's desktop slot.
  if (!m.buf) hub.postMessage({ t:'face', seq:m.seq, at:m.at, ok:false });
  // A stale phone frame still reached a functioning worker. Acknowledge
  // disposal only to the hub, with no face, pose or camera information.
  else if (m.watched) hub.postMessage({t:'phone-done',at:m.at,generation:m.generation,revision:m.revision});
}
function onFrame(m) {
  if (!fresh(m)) return dropFrame(m);
  const frame = m.frame || null;
  let res = null, part = null, phone = null;
  const a = performance.now();
  if (m.buf) {
    // PHONE LINK: the phone's model already ran on this picture; its result takes the model's place, the rest is the same
    try { phone = PS ? PS.decodeFace(new Uint8Array(m.buf)) : null; } catch (e) { phone = null; }
    if (phone) res = phone.res;
  } else if (task && st.ready) {
    try {
      if (t0ms === null) t0ms = m.at;
      const ts = Math.max(lastTs + 1, Math.round(m.at - t0ms));   // strictly rising ms, taken from the capture time
      lastTs = ts;
      res = task.detectForVideo(frame, ts);
      st.fails = 0;
    } catch (e) {
      st.fails++;
      st.error = 'face model error: ' + (e && e.message ? e.message : e);
    }
  }
  const b = performance.now();
  if (!fresh(m) || (!res && m.buf) || (res && !useFaceSource(m))) return dropFrame(m);
  const found = !!(res && res.faceLandmarks && res.faceLandmarks.length);
  if (capWatch && guidedId) {
    const l=found && res.faceLandmarks[0];
    guideBox=l?.[263] && l[33] && l[1] && m.h>0 ?
      [l[1].x,l[1].y,Math.abs(l[33].x-l[263].x),m.w/m.h].map(v=>Math.round(100*v)) : null;
  }
  if (res) {
    const scoreOnly = !!(acceptScores && phone?.scoreOnly && !capWatch && !stub);
    try { part = signal.process(res, m.at, { width: m.w, height: m.h, scoreOnly, phoneHost: !!phone && fittedHost }) || null; }
    catch (e) { st.signalErrors++; st.lastSignalError = String(e && e.message ? e.message : e); part = null; }
  }
  const c = performance.now();
  if (frame) { try { frame.close(); } catch (e) { /* ignore */ } }
  // the Mask: the result as MediaPipe gave it (un-mirrored points, its own score order, its matrix), about 6 kB
  let raw = null;
  const rehearse = rehearsalId>0&&performance.now()<rehearsalUntil;
  const accepted = restFrames && part && guide.acceptedFrame();
  if (Wire && res && !part?.scoreOnly && (rawOn || rehearse || accepted)) {
    try {
      const mats = res.facialTransformationMatrixes, cats = res.faceBlendshapes;
      const one = found ? Wire.packFace(res.faceLandmarks[0], cats && cats[0] ? cats[0].categories : null, mats && mats[0] ? mats[0].data : null, m.w, m.h, m.at, ++rawSeq, phoneSignal ? 'phone' : 'webcam') : Wire.packFace(null, null, null, m.w, m.h, m.at, ++rawSeq, phoneSignal ? 'phone' : 'webcam');
      if (accepted && accepted.at === m.at && found) {
        if (accepted.group !== restFrames.group) {
          restFrames.group = accepted.group;
          restFrames.list.length = 0;
        }
        const list = restFrames.list;
        if (list.length >= 180) list.shift();
        list.push(rawOn ? one.slice(0) : one);
        restFrames.w = m.w; restFrames.h = m.h;
      }
      if(rehearse){
        const f=Wire.unpackFace(one);
        if(f)self.postMessage({t:'rehearsal',who:'F',id:rehearsalId,
          sample:{at:f.at,w:f.w,h:f.h,bs:f.bs?Array.from(f.bs):null,mat:f.mat?Array.from(f.mat):null}});
      }
      if (rawOn) raw = one;
    } catch (e) { raw = null; }
  }
  const ms = phone ? [phone.inferMs, c - a] : [b - a, c - b];
  // Echo the local run only to the hub. A reply already queued when a
  // camera changed must not be paired with the new stream's hands.
  const more = phone ? { phone:true, latency:phone.latencyMs, generation:m.generation, revision:m.revision } :
    {reflected:reflected(streams.get(activeKind)?.view)};
  // Only the local arm solver can use the fitted phone's saved framing.
  // This is a shoulder reference, never a new face or a hand observation.
  if (phone && fittedHost && !capWatch) {
    const rec = streams.get('phone'), rest = rec?.neutral;
    if (rest?.captured && !rec.incompatible) {
      if (rec.framing?.rest !== rest) rec.framing = { rest, aspect:m.w/m.h };
      if (!found && Math.abs(rec.framing.aspect*m.h/m.w-1) < .025) {
        const {cx,cy,hw} = rest.head;
        more.armRest = { host:m.armHost, at:m.at, w:m.w, h:m.h, x:cx*m.w, y:cy*m.h, width:hw*m.w };
      }
    }
  }
  if(part){
    const view=streams.get(activeKind);
    more.viewKind=activeKind;more.viewRun=view?.run;
    more.skipRest=!!view?.incompatible;more.clearance=signal.lidClearance?.();
  }
  if (raw) hub.postMessage({ t: 'face', seq: m.seq, at: m.at, ok: true, face: part, found, ms, raw, faceMirror:!!cfg.mirror, ...more }, [raw]);
  else hub.postMessage({ t: 'face', seq: m.seq, at: m.at, ok: res !== null, face: part, found, ms, faceMirror:!!cfg.mirror, ...more });
  if (capWatch) watchCapture(true);
  if (preview && found && c - lastPv > 90) {
    lastPv = c;
    const src = res.faceLandmarks[0];
    const lm = new Float32Array(src.length * 2);
    for (let i = 0; i < src.length; i++) { lm[i * 2] = src[i].x; lm[i * 2 + 1] = src[i].y; }
    self.postMessage({ t: 'pv', who: 'F', lm, at: m.at }, [lm.buffer]);
  } else if (preview && !found && c - lastPv > 250) { lastPv = c; self.postMessage({ t: 'pv', who: 'F', lm: null, at: m.at }); }
  // watchdogs: repeated errors, or the model's time creeping up (research 8.1)
  if (m.buf) return;                              // the PC's model did not run: nothing for its watchdogs
  const now = epoch();
  if (res) drift.add(b - a, now, found);          // only frames with a face count: an empty picture is quicker and says nothing
  if (st.fails >= 3) {
    if (st.delegate === 'GPU' && st.rebuilds >= 2) { cfg.delegate = 'CPU'; forcedCpu = true; }      // the graphics card keeps failing: use the processor, and say so
    build('errors');
  } else if (drift.check(now)) { drift.rebuilt(now); build('slow'); }
}

function onHub(ev) {
  const m = ev.data;
  if (m.t === 'frame' || m.t === 'result') onFrame(m);
  else if (m.t === 'mirror') { cfg.mirror = !!m.on; if (signal) signal.setMirror(cfg.mirror); }
  else if (m.t === 'raw') {
    rawOn = !!m.on;
    // Only 07/15 request both native arms and the raw face stream.
    fittedHost = rawOn && m.native === true;
    // A drawn mask can use measured expressions without raw landmarks.
    // Face Cam and calibration still require actual points.
    acceptScores = m.native === true || m.maskScores === true;
  }
}

function sendCalib(commit = false, readback = false) {
  try {
    let data = signal.getCalibration();
    if (!stub && activeKind) {
      const active=streams.get(activeKind);
      if(commit&&active&&data.captured){active.neutral=park(signal,active.view);active.incompatible=false;}
      if(active?.neutral)data={...active.neutral};
      data.source = activeKind;
      const others = {};
      for (const [k, rec] of streams) {
        if (k !== activeKind && (rec.neutral || rec.sig.calibrationInfo().captured))
          others[k] = { ...(rec.neutral||rec.sig.getCalibration()), source:k };
      }
      if (Object.keys(others).length) data.others = others;
    }
    self.postMessage({ t:'calib', who:'F', data, stub, info:calibInfo(), commit, readback, attempt, guidedId });
  } catch (_) { /* no incomplete save */ }
}
const newSignal = () => { signal = FS.create({ mirror: cfg.mirror }); guide = guidedApi(signal); };

self.onmessage = async (ev) => {
  const m = ev.data;
  if (gate?.take(m)) return;
  if (m.t === 'init') {
    first = true; if (m.hold) gate?.hold();
    cfg = { ...cfg, delegate: m.delegate === 'CPU' ? 'CPU' : 'GPU', mp: m.mp || '0.10.21', mirror: !!m.mirror };
    hub = m.port; hub.onmessage = onHub;
    if (m.forceStub && !stub) {                     // ?facesig=stub: the page tested against the stand-in's guided capture
      try { importScripts('./lib/signal-stubs.js'); FS = self.VTFaceSignalStub; stub = true; stubWhy = 'chosen with ?facesig=stub, for testing'; } catch (e) { /* keep the real one */ }
    }
    newSignal();
    // a saved calibration is only handed to the module that made it (the stand-in's would mean nothing to the real one)
    let loaded = m.calib ? false : undefined;       // undefined = none was handed over
    if (m.calib && !!m.calibStub === stub) { try { loaded = loadSignal(m.calib); } catch (_) { loadSignal(null); } }
    postCapture(captureNow(), { loaded });          // so the page can say which calibration is in use
    st.renderer = glRenderer();
    try { await loadVision(cfg.mp); } catch (e) { st.error = 'Could not load MediaPipe: ' + (e && e.message ? e.message : e); info(); return; }
    await gate?.turn(); first = false;
    await build(''); gate?.done();
  } else if (m.t === 'preview') preview = !!m.on;
  else if (m.t === 'delegate') { cfg.delegate = m.delegate === 'CPU' ? 'CPU' : 'GPU'; st.rebuilds = 0; forcedCpu = false; if (!first) build(''); }
  else if (m.t === 'cmd' && signal) {
    if(m.op==='rehearsal'){
      rehearsalId=Number.isSafeInteger(m.id)&&m.id>0?m.id:0;
      rehearsalUntil=performance.now()+12000;
    } else if (m.op === 'cancelGuided' && m.id === guidedId && (m.attempt == null || attempt === m.attempt)) {
      stopWatch(); restFrames = null; guideBox = null; guidedId = 0; guide.cancelCapture?.();
    } else if (m.op === 'captureNeutral') startCapture(m.id, m.attempt);
    else if (m.op === 'getCalibration') sendCalib(false, m.readback === true);
    else if (m.op === 'setCalibration' || m.op === 'clearCalibration') {
      interruptCapture(); restFrames = guideBox = null; guidedId = 0;
      attempt = Number.isSafeInteger(m.attempt) ? m.attempt : 0;
      const cleared = m.op === 'clearCalibration';
      try { loadSignal(cleared ? null : m.data); } catch (_) { loadSignal(null); }
      postCapture(captureNow(), { cleared });
    } else if (m.op === 'reset') { interruptCapture(); signal.reset?.(); }
  }
};
