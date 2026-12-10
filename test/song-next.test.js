'use strict';
// DEC 9 VOTES: "Whose song is up next?" in LIVE Link (src/core/song-next.js), against a fake site.
const test = require('node:test');
const assert = require('node:assert');
const { createSongNext, codeOf } = require('../src/core/song-next');
const { buildSongNext } = require('../src/core/vtuber-link');

const U = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
/** a stand-in for the site: answers by function name; every call recorded */
function fakeSite(answers) {
  const calls = [];
  const api = async (fn, body) => { calls.push({ fn, body: JSON.parse(JSON.stringify(body)) }); const a = answers[fn]; const r = typeof a === 'function' ? a(body, calls) : a; return r || { http: 0, body: { error: 'network' } }; };
  return { api, calls };
}
function world(answers, { live = true } = {}) {
  const site = fakeSite(answers), sent = [], logs = [];
  let t = 1e6;
  const sn = createSongNext({ api: site.api, send: (f) => { sent.push(f); return true; }, live: () => live, log: (l, m) => logs.push(l + ' ' + m), now: () => t, wait: async () => {} });
  return { sn, site, sent, logs, tick: (ms) => { t += ms; } };
}

test('candidates: the recent chatters go to the site (ids only), the free songs come back checked', async () => {
  const w = world({ 'live-link-song-next-candidates': { http: 200, body: { present_count: 3, candidates: [
    { submission_id: U(1).toUpperCase(), title: ' Midnight  Static ', artist: 'Velvet', extra: 1 },
    { submission_id: 'nope', title: 'X', artist: 'Y' }, { submission_id: U(2), title: '', artist: 'Z' }, { submission_id: U(3), title: 'Neon', artist: 'Bo' }] } } });
  w.sn.comment({ userId: '123', handle: 'a', text: 'hi there' }); w.sn.comment({ userId: 456 }); w.sn.comment({ userId: 'abc' }); w.sn.comment(null);
  assert.strictEqual(await w.sn.candidates({ ask: 'sn1-x' }), true);
  assert.deepStrictEqual(w.site.calls[0], { fn: 'live-link-song-next-candidates', body: { chatters: [{ tiktok_user_id: '123' }, { tiktok_user_id: '456' }] } });
  assert.deepStrictEqual(w.sent[0], { phase: 'candidates', ask: 'sn1-x', candidates: [{ id: U(1), title: 'Midnight Static', artist: 'Velvet' }, { id: U(3), title: 'Neon', artist: 'Bo' }], present: 3, error: null });
  assert.ok(w.logs.every((l) => !/hi there|Velvet|Midnight/.test(l)), 'no names, titles or comments in the log');
  // chatters older than 30 min are forgotten
  w.tick(31 * 60 * 1000); w.sn.comment({ userId: '789' });
  await w.sn.candidates({ ask: 'sn2-x' });
  assert.deepStrictEqual(w.site.calls[1].body.chatters, [{ tiktok_user_id: '789' }]);
});

test('candidates: not live = no call; a bad ask = nothing; the site refusing = a short code for the VTuber', async () => {
  const off = world({}, { live: false });
  await off.sn.candidates({ ask: 'sn1-x' });
  assert.strictEqual(off.site.calls.length, 0); assert.strictEqual(off.sent[0].error, 'not_live');
  const w = world({ 'live-link-song-next-candidates': { http: 503, body: { error: 'not_configured' } } });
  assert.strictEqual(await w.sn.candidates({ ask: 'BAD ASK' }), false); assert.strictEqual(w.site.calls.length, 0);
  await w.sn.candidates({ ask: 'sn1-x' });
  assert.strictEqual(w.site.calls.length, 1, 'not_configured is not retried'); assert.strictEqual(w.sent[0].error, 'not_configured');
  let n = 0; const w2 = world({ 'live-link-song-next-candidates': () => (++n === 1 ? { http: 0, body: { error: 'network' } } : { http: 200, body: { candidates: [], present_count: 0 } }) });
  await w2.sn.candidates({ ask: 'sn1-x' });
  assert.strictEqual(w2.site.calls.length, 2, 'offline: one retry'); assert.strictEqual(w2.sent[0].error, null);
  assert.strictEqual(codeOf(401, {}), 'device_revoked'); assert.strictEqual(codeOf(429, {}), 'rate_limited'); assert.strictEqual(codeOf(409, { error: 'not_present' }), 'not_present'); assert.strictEqual(codeOf(409, { error: 'DROP TABLE' }), 'refused');
});

test('move: asked once per vote id (a repeat gets the first answer), refusals in a code, offline may be asked again', async () => {
  let moved = 0;
  const w = world({ 'live-link-song-next-move': (b) => (b.submission_id === U(1) ? (++moved, { http: 200, body: { moved: true, old_position: 5, new_position: 2, already: false } }) : { http: 409, body: { error: 'not_present' } }) });
  w.sn.comment({ userId: '42' });
  assert.strictEqual(await w.sn.move({ vote: U(9), song: U(1) }), true);
  assert.deepStrictEqual(w.site.calls[0], { fn: 'live-link-song-next-move', body: { vote_id: U(9), submission_id: U(1), chatters: [{ tiktok_user_id: '42' }] } });
  assert.deepStrictEqual(w.sent[0], { vote: U(9), phase: 'moved', status: 'ok' });
  assert.strictEqual(await w.sn.move({ vote: U(9), song: U(1) }), false);
  assert.strictEqual(moved, 1, 'never twice'); assert.deepStrictEqual(w.sent[1], { vote: U(9), phase: 'moved', status: 'ok' });
  await w.sn.move({ vote: U(8), song: U(2) });
  assert.deepStrictEqual(w.sent[2], { vote: U(8), phase: 'refused', status: 'not_present' });
  for (const bad of [{ vote: 'x', song: U(1) }, { vote: U(7) }, null]) assert.strictEqual(await w.sn.move(bad), false);
  assert.strictEqual(w.site.calls.length, 2);
  const w2 = world({});
  await w2.sn.move({ vote: U(9), song: U(1) });
  assert.strictEqual(w2.site.calls.length, 2, 'offline: one retry'); assert.strictEqual(w2.sent[0].status, 'offline');
  await w2.sn.move({ vote: U(9), song: U(1) }); assert.strictEqual(w2.site.calls.length, 4, 'offline is not remembered: a later ask tries again');
  const off = world({}, { live: false }); await off.sn.move({ vote: U(9), song: U(1) });
  assert.strictEqual(off.site.calls.length, 0); assert.strictEqual(off.sent[0].status, 'not_live');
});

test('the message to the VTuber: buildSongNext keeps only the contract\'s fields', () => {
  assert.deepStrictEqual(buildSongNext({ phase: 'candidates', ask: 'sn1-x', candidates: [{ id: U(1), title: 'A', artist: 'B', x: 1 }, { id: 'bad', title: 'A', artist: 'B' }], present: 2.7, error: null }),
    { v: 2, type: 'songnext', phase: 'candidates', ask: 'sn1-x', candidates: [{ id: U(1), title: 'A', artist: 'B' }], present: 2, error: null });
  assert.deepStrictEqual(buildSongNext({ phase: 'moved', vote: U(9), status: 'ok' }), { v: 2, type: 'songnext', phase: 'moved', vote: U(9), status: 'ok' });
  assert.strictEqual(buildSongNext({ phase: 'moved', vote: 'x' }), null);
  assert.strictEqual(buildSongNext({ phase: 'candidates', ask: 'A B' }), null);
  assert.strictEqual(buildSongNext({ phase: 'refused', vote: U(9), status: 'Not Present!' }).status, null);
});

test('vtuber-host: the two song-next requests pass on only with a checked argument', () => {
  const { REQUESTS, requestArg } = require('../src/core/vtuber-host');
  assert.deepStrictEqual(REQUESTS, ['rollcall-start', 'songnext-candidates', 'songnext-move']);
  assert.deepStrictEqual(requestArg('rollcall-start', undefined), {});
  assert.deepStrictEqual(requestArg('songnext-candidates', { ask: 'sn1-x', more: 1 }), { ask: 'sn1-x' });
  assert.strictEqual(requestArg('songnext-candidates', { ask: '../x' }), null);
  assert.deepStrictEqual(requestArg('songnext-move', { vote: U(9).toUpperCase(), song: U(1) }), { vote: U(9), song: U(1) });
  assert.strictEqual(requestArg('songnext-move', { vote: U(9), song: 'drop' }), null);
  assert.strictEqual(requestArg('songnext-move', null), null);
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(src, /require\('\.\/core\/song-next'\)/);
  assert.match(src, /link\.on\('comment',[^\n]*songNext\.comment\(\{ userId/);
  assert.match(src, /will-quit[^\n]*songNext\.stop\(\)/);
});
