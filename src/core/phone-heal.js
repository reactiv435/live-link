'use strict';
// 2.6.0 PHONE LINK: the phone's start messages (HELLO, VIDEO_CONFIG + VIDEO_CSD) reach the VTuber even when it was not
// ready for them. The VTuber's process says "ready" the moment its server listens, but takes the phone's messages only
// once its start (the OBS work) is done; anything sent in between is dropped there. Those three come once per phone
// connection, so a dropped one leaves the camera page in OBS black until the phone reconnects.
// So: every few seconds, ONLY while the phone is connected and the VTuber inside LIVE Link runs, ask the VTuber
// (GET /api/vt/phone on 127.0.0.1, numbers only) whether it has them; when it does not, hand them over again
// (PhoneLink.replay). A host with no phone: no phone connected = nothing is asked, ever.
// Electron-free: main.js hands it the phone link, the VTuber host and get(port, path) -> Promise<json>.
const http = require('http');

const EVERY_MS = 2000;

function getJson(port, p, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: p, timeout: timeoutMs }, (res) => {
      const parts = []; res.on('data', (d) => parts.push(d));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { resolve(null); } });
      res.on('error', () => resolve(null));
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

/**
 * opts: phone (PhoneLink), host (VtuberHost: running, port), get(port, path) (default: getJson), every (ms), log
 * -> { tick() -> Promise<'idle' | 'ok' | 'replayed' | 'no-answer'>, start(), stop(), stats }
 */
function createPhoneHeal(opts = {}) {
  const phone = opts.phone, host = opts.host;
  const get = opts.get || getJson;
  const log = opts.log || (() => {});
  const every = opts.every || EVERY_MS;
  const stats = { asks: 0, replays: 0 };
  let timer = null, busy = false;
  async function tick() {
    if (busy) return 'idle';
    const port = host && host.running ? Number(host.port) : 0;
    if (!phone || !phone.on_ || !phone.live || !port || port === 8795 || port === 8796) return 'idle';
    busy = true;
    try {
      stats.asks++;
      // The isolated portrait denies anonymous HTTP requests. Its parent
      // receives two flags over the existing child channel. An older child
      // or a suspended pairing has no answer. Never retry against HTTP.
      const privateFit = typeof opts.privateRelay === 'function';
      let sent = false;
      if (privateFit) {
        const relay = opts.privateRelay(port);
        if (typeof relay?.hello !== 'boolean') return 'no-answer';
        if (relay.hello && relay.needsVideo !== true) return 'ok';
        if (!relay.hello) sent = phone.replay(true);
        // Resending HELLO would briefly clear the phone's last face time.
        // An open private monitor with missing headers just needs the codec.
        if (relay.needsVideo === true) sent = phone.replayVideoHeaders() || sent;
      } else {
        const r = await get(port, '/api/vt/phone');
        if (!r || !r.relay) return 'no-answer';
        if (r.by === 'vtuber') return 'ok';
        const st = phone.getState();
        const missing = !r.relay.hello || (st.video === 'open' && !!st.videoConfig && !r.relay.videoReady);
        if (!missing) return 'ok';
        sent = phone.replay();
      }
      if (sent) { stats.replays++; if (stats.replays <= 3 || stats.replays % 30 === 0) log('info', 'Phone: handed the phone\'s start messages to the VTuber again (' + stats.replays + ')'); return 'replayed'; }
      return 'idle';
    } finally { busy = false; }
  }
  return {
    tick, stats,
    start() { if (!timer) { timer = setInterval(() => { tick().catch(() => {}); }, every); if (timer.unref) timer.unref(); } },
    stop() { if (timer) { clearInterval(timer); timer = null; } },
  };
}

module.exports = { createPhoneHeal, getJson, EVERY_MS };
