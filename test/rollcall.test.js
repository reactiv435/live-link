'use strict';
// V9 ROLL CALL, LIVE Link's side (src/core/rollcall.js): the host presses "Roll call" in the VTuber window, LIVE Link
// runs it with the site (Lovable repo docs/ROLL_CALL_V1_CONTRACT.md) and tells the VTuber what to draw.
// Everything here is a fake: the site (`api`), the clock and the timers. No request ever leaves this computer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { matchLinkCode, createRollCall, DURATION_MS, TICK_MS, END_LAG_MS, REFUSED_MS, ALIVE_MS, MAX_BATCH } = require('../src/core/rollcall');

// ---------------------------------------------------------------- the fakes
/** a clock with timers that only run when the test moves time on */
function clock(start = 1765000000000) {
  const c = { t: start, timers: [], id: 0 };
  c.now = () => c.t;
  c.setTimeout = (fn, ms) => { const h = { id: ++c.id, at: c.t + Math.max(0, ms | 0), fn }; c.timers.push(h); return h; };
  c.clearTimeout = (h) => { c.timers = c.timers.filter((x) => x !== h); };
  /** moves time on by ms, running every timer that falls due (in order), and lets the promises they start settle */
  c.tick = async (ms) => {
    const end = c.t + ms;
    for (;;) {
      await flush();
      c.timers.sort((a, b) => a.at - b.at || a.id - b.id);
      const h = c.timers[0];
      if (!h || h.at > end) break;
      c.timers.shift(); c.t = h.at; h.fn();
    }
    c.t = end; await flush();
  };
  return c;
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** the site: answers by function name; every call is written down. A handler returns { http, body } (or a promise of it). */
function site(handlers = {}) {
  const s = { calls: [], h: handlers };
  s.api = async (fn, body) => {
    s.calls.push({ fn, body: JSON.parse(JSON.stringify(body)) });
    const h = s.h[fn];
    if (!h) return { http: 500, body: { error: 'server_error' } };
    return h(body, s);
  };
  s.named = (fn) => s.calls.filter((c) => c.fn === fn);
  return s;
}
const OK_START = (c) => () => ({ http: 200, body: { rollcall_id: 'rc-1', ends_at: new Date(c.t + DURATION_MS).toISOString(), server_time: new Date(c.t).toISOString() } });

function setup({ handlers, live = true } = {}) {
  const c = clock(), sent = [], sentAt = [], logs = [];
  const s = site(handlers ? handlers(c) : { 'live-link-rollcall-start': OK_START(c) });
  const state = { live };
  const rc = createRollCall({ api: s.api, send: (kind, fields) => { sent.push({ kind, ...fields }); sentAt.push(c.t); return true; }, live: () => state.live, now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, log: (level, line) => logs.push([level, line]) });
  return { c, s, sent, sentAt, rc, state, logs, phases: () => sent.filter((m) => m.kind === 'rollcall').map((m) => m.phase) };
}
/** a site that takes `ms` to answer (on the fake clock), every call written down with the time it was asked */
const slow = (c, ms, fn) => (b, s) => new Promise((res) => { c.setTimeout(() => res(fn(b, s)), ms); });
const say = (rc, handle, text, userId = '7' + handle.length + '0001') => rc.comment({ handle, userId, text });

// ---------------------------------------------------------------- the link code
test('matchLinkCode: RV- and six of the code alphabet, anywhere in the comment, given back upper-case', () => {
  const table = [
    ['RV-7K2Q9M', 'RV-7K2Q9M'],
    ['rv-7k2q9m', 'RV-7K2Q9M'],
    ['my code is RV-ABCDEF thanks', 'RV-ABCDEF'],
    ['RV-23456Z!', 'RV-23456Z'],
    ['(RV-HJKMNP)', 'RV-HJKMNP'],
    ['RV-7K2Q9', null],                 // five
    ['RV-7K2Q9MX', null],               // seven: not a whole code
    ['RV-7K2Q9O', null],                // O is not in the alphabet
    ['RV-7K2Q91', null],                // 1 is not in the alphabet
    ['RV-ILOU01', null],
    ['XRV-7K2Q9M', null],               // glued to a word
    ['RV7K2Q9M', null],
    ['hello', null], ['', null], [null, null], [undefined, null], [42, null],
  ];
  for (const [text, want] of table) assert.equal(matchLinkCode(text), want, JSON.stringify(text));
});

// ---------------------------------------------------------------- the start
test('start: the board goes up at once (90 s), ONE server roll call, its clock taken in this PC\'s time', async () => {
  const { c, s, sent, rc } = setup();
  const t0 = c.t;
  assert.equal(rc.start(), true);
  assert.deepEqual(sent[0], { kind: 'rollcall', phase: 'start', endsAt: t0 + DURATION_MS, present: [], count: 0, status: '' });
  await c.tick(0);
  assert.equal(s.named('live-link-rollcall-start').length, 1);
  assert.deepEqual(s.named('live-link-rollcall-start')[0].body, {});
  // the site's own end, in this PC's time (its clock may be off ours: only the difference is used)
  const upd = sent.find((m) => m.phase === 'update');
  assert.ok(upd, 'an update carries the site\'s end');
  assert.equal(upd.endsAt, t0 + DURATION_MS);
  assert.equal(rc.status().running, true);
});

test('start twice, or while one runs: the running one goes on (no second board, no second server roll call)', async () => {
  const { c, s, sent, rc } = setup();
  assert.equal(rc.start(), true);
  assert.equal(rc.start(), false);
  await c.tick(10000);
  assert.equal(rc.start(), false);
  assert.equal(s.named('live-link-rollcall-start').length, 1);
  assert.equal(sent.filter((m) => m.phase === 'start').length, 1);
});

test('a site clock that is off ours: the end is the site\'s DIFFERENCE, put on our clock', async () => {
  const { c, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': () => ({ http: 200, body: { rollcall_id: 'rc-9', ends_at: new Date(c.t + 3600000 + 88000).toISOString(), server_time: new Date(c.t + 3600000).toISOString() } }) }) });
  rc.start(); await c.tick(0);
  assert.equal(sent.find((m) => m.phase === 'update').endsAt, c.t + 88000);
});

// ---------------------------------------------------------------- the check-ins
test('comments are sent in one batch per 2 s tick (rollcall_id, handle, user id, text) and the board gets the whole list', async () => {
  const present = [];
  const { c, s, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': (b) => {
      for (const m of b.comments) if (/^here$/i.test(m.text.trim()) || /^neon/i.test(m.text)) present.push({ username: m.text.trim().toLowerCase() === 'here' ? 'Kai' : 'NeonRaven', tiktok_handle: m.tiktok_handle, checked_in_at: new Date(c.t).toISOString() });
      return { http: 200, body: { present: present.slice(), present_count: present.length } };
    },
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'neonraven.fm', 'NeonRaven');
  say(rc, 'kaimoreno', 'here');
  say(rc, 'lurker', 'hi chat');
  assert.equal(s.named('live-link-rollcall-checkin').length, 0, 'nothing is sent before the tick');
  await c.tick(TICK_MS);
  const ci = s.named('live-link-rollcall-checkin');
  assert.equal(ci.length, 1);
  assert.equal(ci[0].body.rollcall_id, 'rc-1');
  assert.deepEqual(ci[0].body.comments.map((m) => [m.tiktok_handle, m.text]), [['neonraven.fm', 'NeonRaven'], ['kaimoreno', 'here'], ['lurker', 'hi chat']]);
  assert.ok(ci[0].body.comments.every((m) => typeof m.tiktok_user_id === 'string' && m.tiktok_user_id));
  const upd = sent.filter((m) => m.phase === 'update').pop();
  assert.deepEqual(upd.present, [{ username: 'NeonRaven', handle: 'neonraven.fm' }, { username: 'Kai', handle: 'kaimoreno' }]);
  assert.equal(upd.count, 2);
  assert.equal(upd.status, '');
  // a quiet tick: nothing to send, nothing asked
  await c.tick(TICK_MS);
  assert.equal(s.named('live-link-rollcall-checkin').length, 1);
});

test('a batch holds at most 200 comments: a flood keeps the NEWEST; each text is cut to 500', async () => {
  const { c, s, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [], present_count: 0 } }) }) });
  rc.start(); await c.tick(0);
  for (let i = 0; i < 260; i++) say(rc, 'v' + i, 'msg ' + i);
  say(rc, 'long', 'x'.repeat(900));
  await c.tick(TICK_MS);
  const b = s.named('live-link-rollcall-checkin')[0].body.comments;
  assert.equal(b.length, MAX_BATCH);
  assert.equal(b[0].text, 'msg 61');
  assert.equal(b[b.length - 1].text.length, 500);
});

test('comments that came while the site was starting the roll call are not lost', async () => {
  let open;
  const { c, s, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': () => new Promise((r) => { open = () => r(OK_START(c)()); }),
    'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [], present_count: 0 } }),
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'early', 'here');
  await c.tick(1000); open(); await c.tick(TICK_MS);
  assert.deepEqual(s.named('live-link-rollcall-checkin')[0].body.comments.map((m) => m.text), ['here']);
});

test('429: backs off (retry_after_ms), the batch is kept and goes out on a later tick', async () => {
  let n = 0;
  const { c, s, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': (b) => (++n === 1 ? { http: 429, body: { error: 'rate_limited', retry_after_ms: 3000 } } : { http: 200, body: { present: [{ username: 'A', tiktok_handle: 'a1', checked_in_at: '' }], present_count: 1 } }),
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'a1', 'A');
  await c.tick(TICK_MS);                                     // 429
  await c.tick(TICK_MS);                                     // still backing off (3 s): no call
  assert.equal(s.named('live-link-rollcall-checkin').length, 1);
  await c.tick(TICK_MS);                                     // past the back-off: the same comment again
  const ci = s.named('live-link-rollcall-checkin');
  assert.equal(ci.length, 2);
  assert.deepEqual(ci[1].body.comments.map((m) => m.text), ['A']);
  assert.equal(sent.filter((m) => m.phase === 'update').pop().count, 1);
  assert.ok(!sent.some((m) => m.phase === 'error'), 'a 429 is not worth a line on stream');
});

test('the site not answering mid roll call: a plain line on the board, the comments kept, the line cleared when it answers', async () => {
  let n = 0;
  const { c, s, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': () => (++n === 1 ? { http: 0, body: { error: 'network' } } : { http: 200, body: { present: [], present_count: 0 } }),
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'x', 'here');
  await c.tick(TICK_MS);
  const err = sent.filter((m) => m.phase === 'error').pop();
  assert.ok(err && /not answering/i.test(err.status), JSON.stringify(err));
  await c.tick(TICK_MS);
  assert.deepEqual(s.named('live-link-rollcall-checkin')[1].body.comments.map((m) => m.text), ['here']);
  assert.equal(sent[sent.length - 1].phase, 'update');
  assert.equal(sent[sent.length - 1].status, '');
});

// ---------------------------------------------------------------- the end
test('at 90 s: the last comments go in, then the end; the board gets count and moved', async () => {
  const { c, s, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [{ username: 'A', tiktok_handle: 'a', checked_in_at: '' }], present_count: 1 } }),
    'live-link-rollcall-end': () => ({ http: 200, body: { present_count: 12, moved: 7 } }),
  }) });
  rc.start(); await c.tick(0);
  await c.tick(DURATION_MS - 500);
  say(rc, 'last', 'here');                                  // half a second before zero
  await c.tick(4000);
  const order = s.calls.map((x) => x.fn);
  assert.equal(order[order.length - 1], 'live-link-rollcall-end');
  assert.deepEqual(s.named('live-link-rollcall-end')[0].body, { rollcall_id: 'rc-1' });
  assert.ok(order.lastIndexOf('live-link-rollcall-checkin') < order.lastIndexOf('live-link-rollcall-end'), 'the last check-ins before the end');
  const end = sent.filter((m) => m.phase === 'end');
  assert.equal(end.length, 1);
  assert.equal(end[0].count, 12); assert.equal(end[0].moved, 7);
  assert.equal(rc.status().running, false);
  // and a new roll call may start now
  assert.equal(rc.start(), true);
});

test('5xx on the end: ONE retry, then phase error and stop', async () => {
  const { c, s, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-end': () => ({ http: 503, body: { error: 'server_error' } }) }) });
  rc.start(); await c.tick(0);
  await c.tick(DURATION_MS + 15000);
  assert.equal(s.named('live-link-rollcall-end').length, 2);
  const tail = sent.filter((m) => m.kind === 'rollcall').pop();
  assert.equal(tail.phase, 'error');
  assert.ok(tail.status && tail.status.length <= 120);
  assert.ok(!sent.some((m) => m.phase === 'end'));
  assert.equal(rc.status().running, false);
  await c.tick(60000);
  assert.equal(s.named('live-link-rollcall-end').length, 2, 'stopped: no more calls');
});

test('5xx on the end, then the retry works: the end arrives once', async () => {
  let n = 0;
  const { c, s, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-end': () => (++n === 1 ? { http: 500, body: {} } : { http: 200, body: { present_count: 3, moved: 3 } }) }) });
  rc.start(); await c.tick(0);
  await c.tick(DURATION_MS + 15000);
  assert.equal(s.named('live-link-rollcall-end').length, 2);
  assert.deepEqual(sent.filter((m) => m.phase === 'end').map((m) => [m.count, m.moved]), [[3, 3]]);
});

test('410 rollcall_closed on a check-in: the site closed it, LIVE Link ends it (its numbers)', async () => {
  const { c, s, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': () => ({ http: 410, body: { error: 'rollcall_closed', present: [], present_count: 4 } }),
    'live-link-rollcall-end': () => ({ http: 200, body: { present_count: 4, moved: 2 } }),
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'a', 'here');
  await c.tick(TICK_MS);
  assert.equal(s.named('live-link-rollcall-end').length, 1);
  assert.deepEqual(sent.filter((m) => m.phase === 'end').map((m) => [m.count, m.moved]), [[4, 2]]);
  await c.tick(DURATION_MS);
  assert.equal(s.named('live-link-rollcall-end').length, 1, 'zero comes later: nothing more is asked');
  assert.equal(sent.filter((m) => m.kind === 'rollcall').pop().phase, 'end');
  assert.equal(c.timers.length, 0, 'no timer left behind');
});

test('a busy chat (5 a second) and a slow site (300 ms): at zero + 2 s check-in closes, ONE last batch, then the end at once (fix round 1, C-1)', async () => {
  const asked = [];
  const { c, sent, rc } = setup({ handlers: (c) => {
    const slowly = (fn, ms, answer) => (b) => { asked.push([fn, c.t, JSON.parse(JSON.stringify(b))]); return new Promise((res) => { c.setTimeout(() => res(answer(b)), ms); }); };
    return {
      'live-link-rollcall-start': slowly('start', 400, OK_START(c)),
      'live-link-rollcall-checkin': slowly('checkin', 300, () => ({ http: 200, body: { present: [{ username: 'A', tiktok_handle: 'a', checked_in_at: '' }], present_count: 1 } })),
      'live-link-rollcall-end': slowly('end', 300, () => ({ http: 200, body: { present_count: 1, moved: 1 } })),
    };
  } });
  const t0 = c.t, said = new Map();
  rc.start();
  for (let i = 0; c.t - t0 < DURATION_MS + 20000; i++) { const text = 'hi ' + i; said.set(text, c.t); say(rc, 'v' + (i % 50), text); await c.tick(200); }
  const endsAt = t0 + 400 + DURATION_MS;                   // the site's zero on our clock (its start took 400 ms)
  const close = endsAt + END_LAG_MS;
  const ends = asked.filter(([fn]) => fn === 'end');
  assert.equal(ends.length, 1, 'the end, once');
  assert.ok(ends[0][1] <= close + 1000, 'the end is asked within a second of the close: zero + ' + (ends[0][1] - endsAt) + ' ms');
  assert.equal(asked.filter(([fn, t]) => fn === 'checkin' && t >= close).length, 1, 'ONE last batch after the close');
  for (const [fn, , b] of asked) if (fn === 'checkin') for (const m of b.comments) assert.ok(said.get(m.text) < close, 'nothing said after the close is sent: ' + m.text);
  assert.equal(asked[asked.length - 1][0], 'end', 'nothing is asked after the end');
  assert.deepEqual(sent.filter((m) => m.phase === 'end').map((m) => [m.count, m.moved]), [[1, 1]]);
  assert.equal(rc.status().running, false);
});

test('a 5xx on the end and a busy chat: the retry 2 s later is taken; nothing more is checked in meanwhile (fix round 1, C-1)', async () => {
  let n = 0;
  const asked = [];
  const { c, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': (b) => { asked.push(['checkin', c.t]); return { http: 200, body: { present: [], present_count: 0 } }; },
    'live-link-rollcall-end': () => { asked.push(['end', c.t]); return ++n === 1 ? { http: 502, body: {} } : { http: 200, body: { present_count: 5, moved: 2 } }; },
  }) });
  const t0 = c.t;
  rc.start(); await c.tick(0);
  for (let i = 0; c.t - t0 < DURATION_MS + 15000; i++) { say(rc, 'v' + (i % 9), 'hi ' + i); await c.tick(200); }
  const ends = asked.filter(([fn]) => fn === 'end');
  assert.equal(ends.length, 2);
  assert.ok(ends[1][1] - ends[0][1] <= TICK_MS + 1, 'the retry');
  assert.equal(asked.filter(([fn, t]) => fn === 'checkin' && t > ends[0][1]).length, 0, 'no check-in once the end was asked');
  assert.deepEqual(sent.filter((m) => m.phase === 'end').map((m) => [m.count, m.moved]), [[5, 2]]);
});

test('from zero until the end is in (a 429 on the end that waits 25 s), the board hears from LIVE Link every 5 s: a bare update (fix round 1, C-1)', async () => {
  let n = 0;
  const { c, s, sent, sentAt, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-end': () => (++n === 1 ? { http: 429, body: { error: 'rate_limited', retry_after_ms: 25000 } } : { http: 200, body: { present_count: 2, moved: 1 } }) }) });
  const t0 = c.t;
  rc.start(); await c.tick(0);
  await c.tick(DURATION_MS + END_LAG_MS + 40000);
  assert.equal(s.named('live-link-rollcall-end').length, 2);
  const endAt = sentAt[sent.findIndex((m) => m.phase === 'end')];
  assert.ok(endAt >= t0 + DURATION_MS + END_LAG_MS + 25000, 'the end waited for the site');
  let last = t0 + DURATION_MS;
  for (let i = 0; i < sent.length; i++) if (sentAt[i] > t0 + DURATION_MS && sentAt[i] <= endAt) { assert.ok(sentAt[i] - last <= ALIVE_MS, 'a gap of ' + (sentAt[i] - last) + ' ms'); last = sentAt[i]; }
  assert.ok(endAt - last <= ALIVE_MS);
  const alive = sent.filter((m) => m.phase === 'update' && Object.keys(m).join() === 'kind,phase');
  assert.ok(alive.length >= 5, 'bare updates ("still here", nothing else): ' + alive.length);
  assert.equal(c.timers.length, 0, 'none once it ended');
});

test('410 from the site: check-in closes at once (nothing more is buffered or sent), then the end', async () => {
  const asked = [];
  const { c, sent, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': (b) => { asked.push(['checkin', b.comments.map((m) => m.text)]); return { http: 410, body: { error: 'rollcall_closed', present: [], present_count: 3 } }; },
    'live-link-rollcall-end': () => { asked.push(['end']); return { http: 200, body: { present_count: 3, moved: 1 } }; },
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'a', 'one');
  await c.tick(TICK_MS);
  say(rc, 'b', 'two');
  await c.tick(TICK_MS * 3);
  assert.deepEqual(asked, [['checkin', ['one']], ['end']]);
  assert.deepEqual(sent.filter((m) => m.phase === 'end').map((m) => [m.count, m.moved]), [[3, 1]]);
});

// ---------------------------------------------------------------- the site saying no
test('device revoked (401): phase error "Reconnect LIVE Link" for ~6 s, then the board is told it is over (endsAt = now); no more calls (fix round 1, I-3)', async () => {
  const { c, s, sent, rc } = setup({ handlers: () => ({ 'live-link-rollcall-start': () => ({ http: 401, body: { error: 'device_revoked' } }) }) });
  const t0 = c.t;
  rc.start(); await c.tick(0);
  const err = sent.find((m) => m.phase === 'error');
  assert.equal(err.status, 'Reconnect LIVE Link');
  assert.ok(err.endsAt > c.t, 'the line itself is not the end (its endsAt is still ahead)');
  say(rc, 'a', 'here');
  await c.tick(REFUSED_MS - 100);
  assert.equal(rc.status().running, true, 'the plain line is up for its ~6 s');
  await c.tick(200);
  const last = sent[sent.length - 1];
  assert.equal(last.phase, 'error', 'then the board is told again: it finishes there');
  assert.equal(last.status, 'Reconnect LIVE Link');
  assert.ok(last.endsAt >= t0 + REFUSED_MS && last.endsAt <= c.t, 'endsAt = the moment it is over (never 90 s of a host-facing line on stream)');
  assert.equal(rc.status().running, false);
  await c.tick(DURATION_MS);
  assert.equal(s.calls.length, 1, 'only the one start');
  assert.equal(c.timers.length, 0, 'no timer left behind');
  assert.equal(rc.start(), true, 'and he may press again');
});

test('a refusal mid roll call (403 on a check-in): the line ~6 s, then over; nothing more is asked (fix round 1, I-3)', async () => {
  const { c, s, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-checkin': () => ({ http: 403, body: { error: 'host_suspended' } }) }) });
  rc.start(); await c.tick(0);
  await c.tick(30000);
  say(rc, 'a', 'here');
  await c.tick(TICK_MS);
  const at = c.t;
  assert.ok(sent.some((m) => m.phase === 'error' && /paused/.test(m.status)));
  await c.tick(REFUSED_MS + 100);
  const last = sent[sent.length - 1];
  assert.equal(last.phase, 'error'); assert.ok(last.endsAt <= c.t && last.endsAt >= at, 'over ~6 s after the refusal, long before zero');
  assert.equal(rc.status().running, false);
  assert.equal(s.named('live-link-rollcall-end').length, 0);
  assert.equal(s.named('live-link-rollcall-checkin').length, 1);
});

test('403 reasons and the other refusals read as plain words (<= 120), never codes', async () => {
  const cases = [
    [403, 'pending_approval'], [403, 'host_suspended'], [403, 'live_link_disabled'], [403, 'tiktok_unverified'],
    [400, 'validation'], [503, 'not_configured'], [404, 'rollcall_not_found'],
  ];
  for (const [http, error] of cases) {
    const { c, sent, rc } = setup({ handlers: () => ({ 'live-link-rollcall-start': () => ({ http, body: { error } }) }) });
    rc.start(); await c.tick(0);
    const err = sent.find((m) => m.phase === 'error');
    assert.ok(err, error);
    assert.ok(err.status.length > 8 && err.status.length <= 120, error);
    assert.ok(!err.status.includes('_'), 'no code on stream: ' + err.status);
    await c.tick(REFUSED_MS + 10);
    assert.equal(rc.status().running, false, error + ': over after ~6 s');
  }
});

test('the start not answering (5xx / offline): tried again on the next ticks, the board says so meanwhile', async () => {
  let n = 0;
  const { c, s, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': () => (++n < 3 ? { http: 502, body: {} } : OK_START(c)()), 'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [], present_count: 0 } }) }) });
  rc.start(); await c.tick(0);
  assert.ok(sent.some((m) => m.phase === 'error' && /not answering/i.test(m.status)));
  await c.tick(TICK_MS * 3);
  assert.equal(s.named('live-link-rollcall-start').length, 3);
  assert.equal(rc.status().id, 'rc-1');
});

test('nothing is thrown out of comment(), even when the site throws or rejects', async () => {
  const { c, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': () => { throw new Error('boom'); },
    'live-link-viewer-link': () => Promise.reject(new Error('down')),
  }) });
  rc.start(); await c.tick(0);
  assert.doesNotThrow(() => { say(rc, 'a', 'here'); say(rc, 'b', 'RV-7K2Q9M'); rc.comment(null); rc.comment({}); rc.comment({ handle: 5, text: {} }); });
  await c.tick(TICK_MS * 2);
  assert.doesNotThrow(() => say(rc, 'a', 'here'));
  await c.tick(TICK_MS);
});

test('only a TikTok user id of 1-32 digits is ever sent (check-in or link); a handle the site would refuse is left out, the comment still counts (fix round 1, I-2)', async () => {
  const { c, s, sent, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [], present_count: 0 } }), 'live-link-viewer-link': () => ({ http: 200, body: { linked: true, username: 'N' } }) }) });
  rc.start(); await c.tick(0);
  for (const userId of ['neonraven', '12ab', '', '  ', '1'.repeat(33), '-5', '1.5', '1e21', null, undefined, {}, [7], true, NaN, '\uff16\uff19']) rc.comment({ handle: 'neonraven', userId, text: 'here' });
  for (const userId of ['neonraven', '1'.repeat(33), '']) rc.comment({ handle: 'neonraven', userId, text: 'RV-7K2Q9M' });
  rc.comment({ handle: 'Neon Raven!', userId: '6900000000000000001', text: 'here' });        // a display name, not an @id
  rc.comment({ handle: 'kai', userId: 690000000000002, text: 'here' });                       // a number is taken as its digits
  rc.comment({ handle: '@Kai_Moreno', userId: ' ' + '1'.repeat(32) + ' ', text: 'here' });   // the @ off, lower-case (the site's own form)
  rc.comment({ handle: 'x'.repeat(25), userId: '42', text: 'here' });                         // too long for TikTok
  await c.tick(TICK_MS);
  assert.deepEqual(s.named('live-link-rollcall-checkin')[0].body.comments, [
    { tiktok_user_id: '6900000000000000001', text: 'here' },
    { tiktok_user_id: '690000000000002', tiktok_handle: 'kai', text: 'here' },
    { tiktok_user_id: '1'.repeat(32), tiktok_handle: 'kai_moreno', text: 'here' },
    { tiktok_user_id: '42', text: 'here' },
  ]);
  assert.equal(s.named('live-link-viewer-link').length, 0, 'a link code with no real user id is not sent');
  // a link code with a real id but a handle the site would refuse: linked without the handle, and no toast (no @id to show)
  rc.comment({ handle: 'Neon Raven!', userId: '6900000000000000009', text: 'RV-ABCDEF' });
  await c.tick(0);
  assert.deepEqual(s.named('live-link-viewer-link')[0].body, { code: 'RV-ABCDEF', tiktok_user_id: '6900000000000000009' });
  assert.ok(!sent.some((m) => m.kind === 'linked'));
});

test('a 400 on a check-in: the batch goes ONCE more, then it is dropped and logged with the site\'s field; the roll call goes on (fix round 1, I-2)', async () => {
  let n = 0;
  const { c, s, sent, logs, rc } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': () => (++n <= 2 ? { http: 400, body: { error: 'validation', message: 'Each comment needs a numeric tiktok_user_id and text up to 500 characters', details: { field: 'comments' } } } : { http: 200, body: { present: [{ username: 'B', tiktok_handle: 'b', checked_in_at: '' }], present_count: 1 } }),
  }) });
  rc.start(); await c.tick(0);
  say(rc, 'a', 'here'); say(rc, 'aa', 'here too');
  await c.tick(TICK_MS);                                     // 400
  await c.tick(TICK_MS);                                     // the same rows once more: 400 again, dropped
  const ci = s.named('live-link-rollcall-checkin');
  assert.equal(ci.length, 2);
  assert.deepEqual(ci[1].body.comments, ci[0].body.comments, 'the same rows, once more');
  const warn = logs.filter(([lvl]) => lvl === 'warn').map(([, l]) => l);
  assert.equal(warn.length, 2, JSON.stringify(warn));
  assert.ok(/400/.test(warn[0]) && /comments/.test(warn[0]) && /once more/.test(warn[0]), warn[0]);
  assert.ok(/dropped/.test(warn[1]) && /2/.test(warn[1]), warn[1]);
  assert.ok(warn.every((l) => !/here|@a\b/.test(l)), 'no name or comment in the log');
  say(rc, 'b', 'here');
  await c.tick(TICK_MS);
  assert.deepEqual(s.named('live-link-rollcall-checkin')[2].body.comments.map((m) => m.text), ['here'], 'the dropped rows do not come back');
  assert.equal(sent.filter((m) => m.phase === 'update').pop().count, 1);
  assert.ok(!sent.some((m) => m.phase === 'error'), 'nothing on stream');
  assert.equal(rc.status().running, true);
});

// ---------------------------------------------------------------- not live
test('no network call when not live: the board shows its plain line ~6 s, then it is over (fix round 1, I-3)', async () => {
  const { c, s, sent, rc } = setup({ live: false });
  assert.equal(rc.start(), true);
  assert.equal(sent[0].phase, 'start');
  assert.ok(/LIVE/.test(sent[0].status), sent[0].status);
  say(rc, 'a', 'here'); say(rc, 'b', 'RV-7K2Q9M');
  await c.tick(REFUSED_MS + 100);
  assert.equal(s.calls.length, 0);
  const last = sent[sent.length - 1];
  assert.equal(last.phase, 'error'); assert.ok(last.endsAt <= c.t, 'endsAt = now: over');
  assert.equal(rc.status().running, false);
  assert.equal(c.timers.length, 0);
});

test('not live: a link code is not sent either', async () => {
  const { c, s, rc } = setup({ live: false, handlers: () => ({ 'live-link-viewer-link': () => ({ http: 200, body: { linked: true, username: 'X' } }) }) });
  say(rc, 'neon', 'RV-7K2Q9M');
  await c.tick(1000);
  assert.equal(s.calls.length, 0);
});

// ---------------------------------------------------------------- linking (any time during a LIVE)
test('a link code in chat: viewer-link with the code, the user id and the handle; the stream shows "Linked"', async () => {
  const { c, s, sent, rc } = setup({ handlers: () => ({ 'live-link-viewer-link': () => ({ http: 200, body: { linked: true, username: 'NeonRaven' } }) }) });
  rc.comment({ handle: 'neonraven.fm', userId: '6900000000000000001', text: 'linking: rv-7k2q9m' });
  await c.tick(0);
  assert.deepEqual(s.calls, [{ fn: 'live-link-viewer-link', body: { code: 'RV-7K2Q9M', tiktok_user_id: '6900000000000000001', tiktok_handle: 'neonraven.fm' } }]);
  assert.deepEqual(sent, [{ kind: 'linked', name: 'neonraven.fm', text: 'NeonRaven' }]);
});

test('a link code during a roll call: linked, and the code itself never goes to the check-in', async () => {
  const { c, s, rc } = setup({ handlers: (c) => ({ 'live-link-rollcall-start': OK_START(c), 'live-link-rollcall-checkin': () => ({ http: 200, body: { present: [], present_count: 0 } }), 'live-link-viewer-link': () => ({ http: 200, body: { linked: true, username: 'N' } }) }) });
  rc.start(); await c.tick(0);
  say(rc, 'n', 'RV-ABCDEF'); say(rc, 'm', 'here');
  await c.tick(TICK_MS);
  assert.deepEqual(s.named('live-link-rollcall-checkin')[0].body.comments.map((m) => m.text), ['here']);
  assert.equal(s.named('live-link-viewer-link').length, 1);
});

test('link refusals (bad code, expired, too many tries) show nothing on stream', async () => {
  for (const [http, error] of [[400, 'invalid_code'], [410, 'code_expired'], [429, 'too_many_attempts'], [500, 'server_error'], [0, 'network']]) {
    const { c, sent, rc } = setup({ handlers: () => ({ 'live-link-viewer-link': () => ({ http, body: { error, retry_after_ms: 60000 } }) }) });
    say(rc, 'n', 'RV-ABCDEF');
    await c.tick(0);
    assert.deepEqual(sent, [], error);
  }
});

test('the same code from the same viewer, pasted again and again: asked once a minute at most', async () => {
  const { c, s, rc } = setup({ handlers: () => ({ 'live-link-viewer-link': () => ({ http: 400, body: { error: 'invalid_code' } }) }) });
  for (let i = 0; i < 6; i++) say(rc, 'spam', 'RV-ABCDEF');
  await c.tick(0);
  assert.equal(s.named('live-link-viewer-link').length, 1);
  await c.tick(61000);
  say(rc, 'spam', 'RV-ABCDEF');
  await c.tick(0);
  assert.equal(s.named('live-link-viewer-link').length, 2);
});

test('link codes are capped at 30 a minute (the site\'s own limit), the rest are dropped', async () => {
  const { c, s, rc } = setup({ handlers: () => ({ 'live-link-viewer-link': () => ({ http: 400, body: { error: 'invalid_code' } }) }) });
  const alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 40; i++) say(rc, 'v' + i, 'RV-' + alpha[i % 31] + 'BCDEF' );
  await c.tick(0);
  assert.equal(s.named('live-link-viewer-link').length, 30);
});

test('stop(): timers gone, nothing more is sent or asked', async () => {
  const { c, s, sent, rc } = setup();
  rc.start(); await c.tick(0);
  const n = sent.length, calls = s.calls.length;
  rc.stop();
  say(rc, 'a', 'here');
  await c.tick(DURATION_MS * 2);
  assert.equal(sent.length, n);
  assert.equal(s.calls.length, calls);
  assert.equal(c.timers.length, 0);
});

// ---------------------------------------------------------------- the roads: the VTuber's request in, the board's events out
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');
const { VtuberHost } = require('../src/core/vtuber-host');
const { VtuberLink, buildRoll } = require('../src/core/vtuber-link');
const { LiveLinkApi } = require('../src/core/api');
const ROOT = path.join(__dirname, '..');

/** the VTuber's process, stood in for in memory (nothing is started) */
function fakeProcess() {
  const p = { posted: [], fn: null, exitFn: null };
  p.spawn = () => ({ post: (m) => p.posted.push(m), onMessage: (fn) => { p.fn = fn; }, onExit: (fn) => { p.exitFn = fn; }, kill: () => {} });
  p.say = (m) => p.fn(m);
  return p;
}

test('vtuber-host: the VTuber\'s { t: request, req: rollcall-start } is passed on as a "request" event; nothing else is', async () => {
  const p = fakeProcess(), got = [], logs = [];
  const host = new VtuberHost({ dir: path.join(ROOT, 'vendor', 'vtuber'), dataDir: path.join(ROOT, 'test', 'fixtures'), spawn: p.spawn, log: (l, t) => logs.push(t) });
  host.on('request', (req) => got.push(req));
  const started = host.start();
  p.say({ t: 'ready', port: 40001, wire: 2 });
  assert.equal((await started).ok, true);
  p.say({ t: 'request', req: 'rollcall-start' });
  p.say({ t: 'request', req: 'format-disk' });
  p.say({ t: 'request', req: { x: 1 } });
  p.say({ t: 'request' });
  assert.deepEqual(got, ['rollcall-start']);
  assert.ok(!logs.some((l) => /format-disk/.test(l)), 'a name not on the list is not even logged');
});

test('vtuber-link sendRoll: { v: 2, type: rollcall | linked } to a v2 VTuber in the app, every field checked and clipped', () => {
  const got = [];
  const fn = (ev) => { got.push(ev); return true; }; fn.v = 2;
  const v = new VtuberLink({ http: false, direct: () => fn });
  assert.equal(v.sendRoll('rollcall', { phase: 'start', endsAt: 1765000090000, present: [], count: 0, status: '' }), true);
  assert.deepEqual(got[0], { v: 2, type: 'rollcall', phase: 'start', endsAt: 1765000090000, present: [], count: 0, moved: null, status: '' });
  v.sendRoll('rollcall', { phase: 'update', present: Array.from({ length: 320 }, (_, i) => ({ username: 'U' + i + 'x'.repeat(60), handle: 'h' + i, extra: 'no' })), count: 320 });
  assert.equal(got[1].present.length, 300);
  assert.deepEqual(got[1].present[0], { username: ('U20' + 'x'.repeat(60)).slice(0, 40), handle: 'h20' });
  assert.equal(got[1].status, null, 'no status sent = null (the board keeps its line)');
  v.sendRoll('rollcall', { phase: 'error', status: 's'.repeat(300) });
  assert.equal(got[2].status.length, 120);
  v.sendRoll('linked', { name: 'neonraven.fm', text: 'NeonRaven' });
  assert.deepEqual(got[3], { v: 2, type: 'linked', name: 'neonraven.fm', text: 'NeonRaven' });
  assert.equal(v.sendRoll('rollcall', { phase: 'explode' }), false);
  assert.equal(v.sendRoll('linked', { name: '', text: 'x' }), false);
  assert.equal(v.sendRoll('gift', { name: 'x' }), false, 'only the two roll call kinds take this road');
  assert.equal(buildRoll('rollcall', { phase: 'end', count: 12, moved: 7 }).moved, 7);
});

test('vtuber-link sendRoll: a v1 VTuber gets none; no TikTok LIVE is needed; its own cap (8 a second), apart from show / control', () => {
  const got = [];
  const old = (ev) => { got.push(ev); return true; }; old.v = 1;
  assert.equal(new VtuberLink({ http: false, direct: () => old }).sendRoll('rollcall', { phase: 'start' }), false);
  const fn = (ev) => { got.push(ev); return true; }; fn.v = 2;
  const v = new VtuberLink({ http: false, direct: () => fn, mono: () => 5000 });
  for (let i = 0; i < 6; i++) v.sendShow({ v: 2, type: 'show', onAir: false });
  assert.equal(v.sendShow({ v: 2, type: 'show', onAir: false }), false, 'the side cap is used up');
  let n = 0;
  for (let i = 0; i < 12; i++) if (v.sendRoll('rollcall', { phase: 'update', count: i })) n++;
  assert.equal(n, 8);
});

test('api device(): never throws; { http, body } with the WHOLE body of a refusal (410 carries present / moved)', async () => {
  const answers = {
    'live-link-rollcall-start': [200, { rollcall_id: 'r', ends_at: 'x', server_time: 'y' }],
    'live-link-rollcall-checkin': [410, { error: 'rollcall_closed', present: [{ username: 'A' }], present_count: 1, moved: 1 }],
    'live-link-rollcall-end': [429, { error: 'rate_limited', retry_after_ms: 1500 }],
  };
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url, init });
    const fn = url.split('/').pop();
    if (fn === 'live-link-viewer-link') throw new Error('offline');
    const [status, body] = answers[fn];
    return { ok: status < 300, status, text: async () => JSON.stringify(body), headers: { get: () => null } };
  };
  const api = new LiveLinkApi({ baseUrl: 'http://127.0.0.1:9/functions/v1', fetch, getToken: () => 'TOKEN' });
  assert.deepEqual(await api.device('live-link-rollcall-start', {}), { http: 200, body: answers['live-link-rollcall-start'][1] });
  assert.deepEqual(await api.device('live-link-rollcall-checkin', { rollcall_id: 'r', comments: [] }), { http: 410, body: answers['live-link-rollcall-checkin'][1] });
  const r429 = await api.device('live-link-rollcall-end', { rollcall_id: 'r' });
  assert.equal(r429.http, 429); assert.equal(r429.body.retry_after_ms, 1500);
  assert.equal((await api.device('live-link-viewer-link', { code: 'RV-ABCDEF' })).http, 0);
  assert.equal(seen[0].init.method, 'POST');
  assert.equal(seen[0].init.headers.authorization, 'Bearer TOKEN');
  const none = new LiveLinkApi({ baseUrl: 'http://127.0.0.1:9/', fetch, getToken: () => null });
  assert.deepEqual(await none.device('live-link-rollcall-start', {}), { http: 401, body: { error: 'device_revoked' } });
});

test('main.js wiring: the request starts a roll call, the TikTok comments reach it, LIVE Link closing stops it', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(src, /require\('\.\/core\/rollcall'\)/);
  assert.match(src, /vtHost\.on\('request',[^\n]*rollcall-start[^\n]*rollcall\.start\(\)/);
  assert.match(src, /link\.on\('comment',[^\n]*rollcall\.comment\(/);
  assert.match(src, /api\.device\(/);
  assert.match(src, /vtuber\.sendRoll\(/);
  assert.match(src, /will-quit[^\n]*rollcall\.stop\(\)/);
});

test('main.js: the VTuber\'s request handler never throws (freeze class): a failing start is logged and dropped; the link goes on', () => {
  // main.js needs Electron, so the handler's own source is taken out of it and run here with stand-ins
  const src = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const m = src.match(/vtHost\.on\('request', (\(req\) => \{[^\n]*\})\);/);
  assert.ok(m, 'the handler is one line in main.js');
  const make = (start) => {
    const logs = [], calls = [];
    const rollcall = { start: (...a) => { calls.push(a); return start(); } };
    const log = (level, msg) => logs.push([level, String(msg)]);
    const fn = new Function('rollcall', 'log', '"use strict"; return (' + m[1] + ');')(rollcall, log);
    return { fn, logs, calls };
  };
  // the normal press: one start, nothing logged
  const ok = make(() => true);
  ok.fn('rollcall-start');
  assert.equal(ok.calls.length, 1); assert.equal(ok.logs.length, 0);
  ok.fn('something-else');
  assert.equal(ok.calls.length, 1, 'other names start nothing');
  // a start that throws (a bad send, a bug): swallowed and logged, never up into the VTuber host's message handler
  const bad = make(() => { throw new Error('sendRoll exploded'); });
  assert.doesNotThrow(() => bad.fn('rollcall-start'));
  assert.equal(bad.logs.length, 1);
  assert.equal(bad.logs[0][0], 'warn');
  assert.match(bad.logs[0][1], /Roll call[^\n]*sendRoll exploded/);
  // a throw that is not an Error (null, a string): still no throw, still a line
  for (const v of [null, undefined, 'plain', 42]) {
    const odd = make(() => { throw v; });
    assert.doesNotThrow(() => odd.fn('rollcall-start'));
    assert.equal(odd.logs.length, 1);
  }
  // and the handler keeps working after a throw (the next press is heard)
  let n = 0;
  const flaky = make(() => { n++; if (n === 1) throw new Error('once'); return true; });
  flaky.fn('rollcall-start'); flaky.fn('rollcall-start');
  assert.equal(flaky.calls.length, 2); assert.equal(flaky.logs.length, 1);
});

// ---------------------------------------------------------------- SHOW FIX 6 (Dec 4, the owner's test night)
// "I clicked on roll call and it said roll call could not finish but I think that's because my show isn't live and then it closed."
test('show fix 6: pressed with no TikTok LIVE on: the line says exactly that, "cause: what to do", at the start AND as the last word', async () => {
  const { LINES } = require('../src/core/rollcall');
  assert.equal(LINES.notLive, 'Roll call works when your TikTok LIVE is on: go LIVE first.');
  assert.ok(LINES.notLive.length <= 120, 'the wire clips a line at 120');
  const { c, s, sent, rc } = setup({ live: false });
  rc.start();
  assert.equal(sent[0].status, LINES.notLive);
  await c.tick(REFUSED_MS + 100);
  const last = sent[sent.length - 1];
  assert.equal(last.phase, 'error'); assert.equal(last.status, LINES.notLive, 'the end carries the reason (the VTuber board makes it the end plate)');
  assert.equal(s.calls.length, 0, 'the site is never asked');
});
test('show fix 6: "a TikTok LIVE is connected" holds through a reconnect blip mid-show (a press then must not say "go LIVE")', () => {
  const { liveNow } = require('../src/core/rollcall');
  assert.equal(typeof liveNow, 'function');
  assert.equal(liveNow({ status: 'live' }), true);
  assert.equal(liveNow({ status: 'reconnecting' }), true, 'the LIVE was on a moment ago: the site still runs the roll call, check-ins flow when the chat is back');
  for (const st of ['idle', 'connecting', 'offline', 'error', '', undefined]) assert.equal(liveNow({ status: st }), false, String(st));
  assert.equal(liveNow(null), false); assert.equal(liveNow(undefined), false);
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main.js'), 'utf8');
  assert.match(main, /live: \(\) => !TEST_RUN && liveNow\(link\.state\)/, 'main.js asks it that way');
});
test('show fix 6: a whole live roll call, as the show will run it: board up, check-ins named on it, zero, the end with the songs moved', async () => {
  const { c, s, sent, rc, phases } = setup({ handlers: (c) => ({
    'live-link-rollcall-start': OK_START(c),
    'live-link-rollcall-checkin': (b) => ({ http: 200, body: { present: [{ username: 'DJ One', tiktok_handle: 'viewer.one' }, { username: 'Two', tiktok_handle: 'viewer.two' }], present_count: 2 } }),
    'live-link-rollcall-end': () => ({ http: 200, body: { present_count: 2, moved: 2 } }),
  }) });
  assert.equal(rc.start(), true);
  assert.equal(sent[0].phase, 'start'); assert.equal(sent[0].status, '');
  await c.tick(500);
  say(rc, 'viewer.one', 'here'); say(rc, 'viewer.two', 'Two');
  await c.tick(TICK_MS + 100);
  const up = sent.filter((m) => m.phase === 'update' && m.present).pop();
  assert.deepEqual(up.present.map((p) => p.handle), ['viewer.one', 'viewer.two']); assert.equal(up.count, 2);
  await c.tick(DURATION_MS + END_LAG_MS + 1000);
  const last = sent[sent.length - 1];
  assert.equal(last.phase, 'end'); assert.equal(last.count, 2); assert.equal(last.moved, 2);
  assert.ok(!phases().includes('error'), 'no error line anywhere on a good run: ' + phases().join(','));
  assert.deepEqual(s.calls.map((x) => x.fn).filter((f, i, a) => a.indexOf(f) === i), ['live-link-rollcall-start', 'live-link-rollcall-checkin', 'live-link-rollcall-end']);
  assert.equal(rc.status().running, false); assert.equal(c.timers.length, 0);
});

test('SHOW PACK INT-C: a 503 not_configured says it plainly, with no "yet" / "coming soon" anywhere on the stream lines (review I-1)', async () => {
  const { c, sent, rc } = setup({ handlers: () => ({ 'live-link-rollcall-start': () => ({ http: 503, body: { error: 'not_configured' } }) }) });
  rc.start(); await c.tick(0);
  const err = sent.find((m) => m.phase === 'error');
  assert.ok(err);
  assert.equal(err.status, "Roll call isn't switched on for your account. Message ReactivVibe.");
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'core', 'rollcall.js'), 'utf8');
  const lines = src.slice(src.indexOf('const LINES = {'), src.indexOf('};', src.indexOf('const LINES = {')));
  assert.ok(!/\byet\b|coming soon/i.test(lines), 'no "yet" in the LINES table');
});
