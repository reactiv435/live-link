'use strict';

// Google refuses to sign anyone in inside an app's own web view, and most hosts have a Google account only. So the sign-in
// step alone runs in the host's normal browser. The website's page there sends one short-lived token back to this computer
// (127.0.0.1), and the review board finishes the sign-in with it. One press opens one door for five minutes, for one answer.
const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const SITE = 'https://reactivvibeai.com';
const LIFE_MS = 5 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9._-]{8,512}$/;
const DONE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LIVE Link</title>' +
  '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0609;color:#fbeee7;font:18px system-ui;text-align:center">' +
  '<main><h1 style="font-size:28px">You’re signed in</h1><p>Go back to LIVE Link. You can close this tab.</p></main>';
const HEAD = { 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" };

function createSiteSignIn({ shell, life = LIFE_MS }) {
  let door = null;
  function shut(d, ms = 0) {
    if (!d) return;
    if (door === d) door = null;
    clearTimeout(d.timer);
    const end = () => { try { d.server.close(); d.server.closeAllConnections?.(); } catch { /* already closed */ } };
    if (ms) setTimeout(end, ms).unref?.(); else end();
  }
  const stop = () => shut(door);
  const same = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  function arm(d) {
    clearTimeout(d.timer);
    d.timer = setTimeout(() => { const mine = door === d; shut(d); if (mine) d.expired(); }, life);
    d.timer.unref?.();
  }
  async function open(d) {
    try { await shell.openExternal(`${SITE}/live-link/sign-in?port=${d.port}&state=${d.state}`); return true; }
    catch { shut(d); return false; }
  }

  /** Opens the browser. taken(token) is called once at most. true = the browser is opening; expired() = nobody answered in time. */
  async function start(taken, expired = () => {}) {
    // A slow browser gets pressed again and again. Every page it opens leads to the same door, so any of them finishes the sign-in.
    if (door && !door.used) {
      const d = door;
      Object.assign(d, { taken, expired });
      arm(d);
      return open(d);
    }
    stop();
    const state = randomBytes(32).toString('hex');
    const d = { used:false, timer:null, server:null, taken, expired, state };
    d.server = http.createServer((req, res) => {
      const say = (code, body = '', more = {}) => {
        res.writeHead(code, { ...HEAD, 'Content-Type':'text/html; charset=utf-8', Connection:'close', ...more });
        res.end(body);
      };
      let u = null;
      try { u = new URL(req.url, 'http://127.0.0.1'); } catch { /* not an address */ }
      if (!u || req.method !== 'GET' || req.headers.host !== '127.0.0.1:' + d.port) return say(404);
      if (d.used) {
        if (u.pathname !== '/done') return say(404);
        say(200, DONE);
        return shut(d, 200);
      }
      const token = u.searchParams.get('t');
      if (door !== d || u.pathname !== '/live-link-sign-in' || !same(u.searchParams.get('state'), state) || !TOKEN.test(token || '')) return say(404);
      d.used = true;
      clearTimeout(d.timer);
      if (door === d) door = null;
      say(303, '', { Location:'/done' });      // the token leaves the address bar at once
      setTimeout(() => shut(d), 5000).unref?.();   // a browser that never asks for the last page
      try { d.taken(token); } catch { /* the board is closing */ }
    });
    d.server.on('error', () => shut(d));
    d.server.maxConnections = 8;
    d.server.unref();                          // an open door never keeps the app from closing
    try {
      await new Promise((ok, no) => { d.server.once('error', no); d.server.listen(0, '127.0.0.1', ok); });
    } catch { return false; }
    stop();                                    // a newer press may have finished first
    door = d;
    d.port = d.server.address().port;
    arm(d);
    return open(d);
  }
  return { start, stop };
}
module.exports = { createSiteSignIn };
