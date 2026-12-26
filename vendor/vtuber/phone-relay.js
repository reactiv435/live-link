// PHONE LINK (Dec 9 2026): the host's phone as the show's camera and tracker. LIVE Link (its core/phone-link.js) holds
// the two connections to the RV Tracker app on the phone and hands every message to this process as it came, in the
// relay form:   u8 type (the phone's own: rv-phone-tracker docs/PROTOCOL.md), f64 capture time on this PC (ms epoch,
// wall clock; 0 = none), then the phone's payload.
// This file serves them to this server's own pages over two local WebSockets (taken through server.js's `upgrade` hook):
//   /phone         't': HELLO, STATUS, FACE, HANDS, BYE   -> the tracker (tracking/phone-hub.js). The face points are
//                  the host's: only a page `allow('track', req)` says yes to gets them.
//   /phone-video   'v': VIDEO_CONFIG, VIDEO_CSD, VIDEO_FRAME -> phone-cam.html (the camera picture in OBS).
//                  A page that joins gets the newest CONFIG + CSD at once and then frames from the next KEY frame on; a
//                  page that falls behind (6 MB waiting) is cut off and starts again at a key frame. A page may send
//                  the text "k": ask the phone for a key frame (after a decode error).
// Nothing is decoded, logged or kept here beyond the newest HELLO / CONFIG / CSD.
'use strict';
const { WebSocketServer } = require('./vendor/ws');

const T = { HELLO: 0x01, STATUS: 0x05, FACE: 0x10, HANDS: 0x11, VIDEO_CONFIG: 0x20, VIDEO_CSD: 0x21, VIDEO_FRAME: 0x22, BYE: 0x7f };
const HEAD = 9;                       // u8 type + f64 at
const KEY_FLAG_AT = HEAD + 8;         // VIDEO_FRAME payload: i64 captureNs, u8 flags (1 = key frame)
const TRACK_BACKLOG = 1024 * 1024, VIDEO_BACKLOG = 6 * 1024 * 1024;
const MAX_IN = 4 * 1024 * 1024 + 64;

/**
 * createPhoneRelay({ allow(kind 'track' | 'video', req) -> bool, onAsk(what 'keyframe') })
 *   -> { upgrade(req, socket, head) -> true when it took the WebSocket, feed(ch 't' | 'v', bytes), stats(), close() }
 */
function createPhoneRelay(opts = {}) {
  const allow = typeof opts.allow === 'function' ? opts.allow : () => true;
  const onAsk = typeof opts.onAsk === 'function' ? opts.onAsk : null;
  const track = new WebSocketServer({ noServer: true, maxPayload: 64 });
  const video = new WebSocketServer({ noServer: true, maxPayload: 64 });
  const upright = opts.privatePreview ? require('./phone-upright').createPhoneUpright(opts.dataDir) : null;
  let sentTurn = 0;
  function sendAngle(ws, turn) {
    try { if (ws.readyState === 1) ws.send('upright:' + turn); } catch { /* closing */ }
  }
  function publishAngle() {
    const state = upright.state();
    if (sentTurn !== state.turn) {
      sentTurn = state.turn;
      for (const ws of track.clients) sendAngle(ws, sentTurn);
      for (const ws of video.clients) if (ws.portrait) sendAngle(ws, sentTurn);
    }
    return state;
  }
  const sticky = { hello: null, vcfg: null, csd: null };
  const n = { track: 0, video: 0, videoBytes: 0, cut: 0, asks: 0, bad: 0 };
  let askAt = 0, lastVideoAt = 0, lastFaceAt = 0;
  const ask = () => {
    const now = Date.now();
    if (!onAsk || now - askAt < 400) return;         // a phone sends a key frame every second anyway
    askAt = now; n.asks++;
    try { onAsk('keyframe'); } catch { /* the parent's problem */ }
  };
  const put = (ws, buf) => { try { ws.send(buf, { binary: true }); } catch { /* closing */ } };

  track.on('connection', (ws) => {
    ws.on('error', () => {});
    ws.on('message', () => {});                        // a tracker page sends nothing
    if (upright) sendAngle(ws, upright.state().turn);
    if (sticky.hello) put(ws, sticky.hello);
  });
  function stopPortrait() {
    for (const ws of video.clients) if(ws.portrait) { try { ws.terminate(); } catch {} }
  }
  video.on('connection', (ws,req) => {
    ws.started = false;
    ws.portrait = !!(upright && req?.url==='/phone-video?portrait=1');
    if(ws.portrait){
      if(!opts.privateFaceCam?.()){ws.terminate();return}
      sendAngle(ws,upright.state().turn);
    }
    ws.on('error', () => {});
    ws.on('message', (data, isBinary) => { if (!isBinary && data.length === 1 && data[0] === 0x6b) { ws.started = false; ask(); } });
    if (sticky.vcfg) put(ws, sticky.vcfg);
    if (sticky.csd) put(ws, sticky.csd);
    if (sticky.vcfg) ask();
  });

  function upgrade(req, socket, head) {
    const p = (req.url || '/').split('?')[0];
    const kind = p === '/phone' ? 'track' : p === '/phone-video' ? 'video' : null;
    if (!kind) return false;
    let ok = false;
    try { ok = !!allow(kind, req); } catch { ok = false; }
    if (!ok) { socket.destroy(); return true; }
    const wss = kind === 'track' ? track : video;
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    return true;
  }

  function feed(ch, bytes) {
    if (!bytes || bytes.length < HEAD || bytes.length > MAX_IN) { n.bad++; return; }
    let buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const type = buf[0];
    if (ch === 't') {
      if (type !== T.HELLO && type !== T.STATUS && type !== T.FACE && type !== T.HANDS && type !== T.BYE) { n.bad++; return; }
      if (upright) { buf = upright.apply(buf); publishAngle(); }
      if (type === T.HELLO) { sticky.hello = Buffer.from(buf); if (opts.privatePreview) lastFaceAt = 0; }
      else if (type === T.BYE) sticky.hello = null;
      if(type===T.FACE)lastFaceAt=Date.now();
      if(type===T.BYE)lastFaceAt=lastVideoAt=0;
      n.track++;
      for (const ws of track.clients) if (ws.readyState === 1 && ws.bufferedAmount < TRACK_BACKLOG) put(ws, buf);
    } else if (ch === 'v') {
      if(upright && video.clients.size && !opts.privateFaceCam?.()) stopPortrait();
      if (type === T.VIDEO_CONFIG) { sticky.vcfg = Buffer.from(buf); sticky.csd = null; for (const ws of video.clients) { ws.started = false; if (ws.readyState === 1) put(ws, buf); } return; }
      if (type === T.VIDEO_CSD) { sticky.csd = Buffer.from(buf); for (const ws of video.clients) { ws.started = false; if (ws.readyState === 1) put(ws, buf); } return; }
      if (type !== T.VIDEO_FRAME || buf.length <= KEY_FLAG_AT) { n.bad++; return; }
      const key = (buf[KEY_FLAG_AT] & 1) === 1;
      lastVideoAt=Date.now();n.video++; n.videoBytes += buf.length;
      for (const ws of video.clients) {
        if (ws.readyState !== 1) continue;
        if (ws.started && ws.bufferedAmount > VIDEO_BACKLOG) { ws.started = false; n.cut++; ask(); }      // a late frame is worse than a skipped one
        if (!ws.started) { if (!key || ws.bufferedAmount > VIDEO_BACKLOG) continue; ws.started = true; }
        put(ws, buf);
      }
    } else n.bad++;
  }

  const stats = () => ({ ...n, fresh:Date.now()-lastVideoAt<1500&&Date.now()-lastFaceAt<1500, trackPages: track.clients.size, videoPages: video.clients.size, hello: !!sticky.hello, videoReady: !!(sticky.vcfg && sticky.csd) });
  function close() { for (const wss of [track, video]) { for (const ws of wss.clients) { try { ws.terminate(); } catch { /* gone */ } } try { wss.close(); } catch { /* closed */ } } }
  // A private fitting needs fresh tracking, never phone video or a
  // browser source. The existing video-ready check remains separate.
  const faceReady = () => !!sticky.hello && lastFaceAt > 0 && Date.now() - lastFaceAt < 1500;
  return { upgrade, feed, stats, close, ...(opts.privatePreview ? { faceReady, upright, publishAngle, stopPortrait } : {}) };
}

module.exports = { createPhoneRelay, T, HEAD };
