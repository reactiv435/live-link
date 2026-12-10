'use strict';
// DEC 9 FIXES, item 3: the roll call was too short (90 s). The VTuber window now asks for a length ('rollcall-start-300':
// 5 minutes as standard, the host's own 30 s .. 15 min); LIVE Link asks the site for it (duration_seconds) and takes the
// site's answer, whatever it is. A site that refuses the new field gets the plain start once more: never a dead button.
// Everything here is a fake: the site, the clock and the timers. No request ever leaves this computer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRollCall, lengthOf, DURATION_MS, MAX_MS } = require('../src/core/rollcall');
const { requestOk } = require('../src/core/vtuber-host');

function clock(start = 1765000000000) {
  const c = { t: start, timers: [], id: 0 };
  c.now = () => c.t;
  c.setTimeout = (fn, ms) => { const h = { id: ++c.id, at: c.t + Math.max(0, ms | 0), fn }; c.timers.push(h); return h; };
  c.clearTimeout = (h) => { c.timers = c.timers.filter((x) => x !== h); };
  c.tick = async (ms) => {
    const end = c.t + ms;
    for (;;) { await flush(); c.timers.sort((a, b) => a.at - b.at || a.id - b.id); const h = c.timers[0]; if (!h || h.at > end) break; c.timers.shift(); c.t = h.at; h.fn(); }
    c.t = end; await flush();
  };
  return c;
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function setup(start) {
  const c = clock(), sent = [], calls = [], logs = [];
  const api = async (fn, body) => { calls.push({ fn, body: JSON.parse(JSON.stringify(body)), at: c.t }); if (fn === 'live-link-rollcall-start') return start(body, c, calls); if (fn === 'live-link-rollcall-end') return { http: 200, body: { present_count: 0, moved: 0 } }; return { http: 200, body: { present: [], present_count: 0 } }; };
  const rc = createRollCall({ api, send: (kind, f) => { sent.push({ kind, at: c.t, ...f }); return true; }, live: () => true, now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, log: (l, s) => logs.push(l + ' ' + s) });
  return { c, sent, calls, rc, logs, starts: () => calls.filter((x) => x.fn === 'live-link-rollcall-start') };
}
const answer = (c, ms) => ({ http: 200, body: { rollcall_id: 'rc-1', ends_at: new Date(c.t + ms).toISOString(), server_time: new Date(c.t).toISOString() } });

test('the request\'s name: plain, or with a length of 30 .. 900 s; nothing else', () => {
  for (const ok of ['rollcall-start', 'rollcall-start-30', 'rollcall-start-300', 'rollcall-start-900']) assert.equal(requestOk(ok), true, ok);
  for (const bad of ['rollcall-start-29', 'rollcall-start-901', 'rollcall-start-300x', 'rollcall-start-', 'rollcall-end', '', null, 300, 'rollcall-start-03e']) assert.equal(requestOk(bad), false, String(bad));
  assert.equal(lengthOf('rollcall-start-300'), 300); assert.equal(lengthOf('rollcall-start'), null); assert.equal(lengthOf('rollcall-start-9999'), null);
  assert.equal(MAX_MS, 900000);
});

test('a 5 minute roll call: the board is up at once for 5:00, the site is asked for 300 s, its end is taken', async () => {
  const k = setup((body, c) => answer(c, body.duration_seconds * 1000));
  const t0 = k.c.t;
  assert.equal(k.rc.start({ seconds: 300 }), true);
  assert.equal(k.sent[0].phase, 'start'); assert.equal(k.sent[0].endsAt, t0 + 300000);
  await k.c.tick(50);
  assert.deepEqual(k.starts()[0].body, { duration_seconds: 300 });
  assert.equal(k.rc.status().endsAt, t0 + 300000);
  await k.c.tick(200000); assert.equal(k.rc.status().running, true, 'still running after 90 s');
  assert.equal(k.calls.filter((x) => x.fn === 'live-link-rollcall-end').length, 0);
  await k.c.tick(110000);
  const end = k.calls.filter((x) => x.fn === 'live-link-rollcall-end'); assert.equal(end.length, 1); assert.ok(end[0].at >= t0 + 300000, 'the end goes to the site after 5 minutes, not before');
});

test('a site that does not take a length yet: its own (90 s) end is taken, and it is logged in plain words', async () => {
  const k = setup((body, c) => answer(c, 90000));
  const t0 = k.c.t; k.rc.start({ seconds: 300 }); await k.c.tick(50);
  assert.equal(k.rc.status().endsAt, t0 + 90000);
  assert.ok(k.sent.some((m) => m.phase === 'update' && m.endsAt === t0 + 90000), 'the board is told the real end');
  assert.ok(k.logs.some((l) => /ran 1:30/.test(l)), k.logs.join(' | '));
});

test('a site that REFUSES the new field (400 / 422): the plain start goes once more, the roll call runs (90 s)', async () => {
  for (const http of [400, 422]) {
    const k = setup((body, c) => (body.duration_seconds !== undefined ? { http, body: { error: 'invalid_request' } } : answer(c, 90000)));
    const t0 = k.c.t; k.rc.start({ seconds: 300 }); await k.c.tick(50);
    assert.deepEqual(k.starts().map((x) => x.body), [{ duration_seconds: 300 }, {}], String(http));
    assert.equal(k.rc.status().running, true); assert.equal(k.rc.status().refused, false); assert.equal(k.rc.status().endsAt, t0 + 90000);
    assert.ok(!k.sent.some((m) => m.phase === 'error'), 'nothing host-facing on stream');
  }
});

test('the plain request (an older VTuber window) is the 90 s roll call, exactly as before; a wild length is cut to 30 s .. 15 min', async () => {
  const k = setup((body, c) => answer(c, 90000)); const t0 = k.c.t;
  k.rc.start(); await k.c.tick(50);
  assert.deepEqual(k.starts()[0].body, {}); assert.equal(k.sent[0].endsAt, t0 + DURATION_MS);
  const k2 = setup((body, c) => answer(c, body.duration_seconds * 1000)); k2.rc.start({ seconds: 99999 }); await k2.c.tick(50); assert.deepEqual(k2.starts()[0].body, { duration_seconds: 900 });
  const k3 = setup((body, c) => answer(c, body.duration_seconds * 1000)); k3.rc.start({ seconds: 2 }); await k3.c.tick(50); assert.deepEqual(k3.starts()[0].body, { duration_seconds: 30 });
  // the site may never run it longer than asked
  const k4 = setup((body, c) => answer(c, 3600000)); const t4 = k4.c.t; k4.rc.start({ seconds: 300 }); await k4.c.tick(50); assert.equal(k4.rc.status().endsAt, t4 + 300000);
});
