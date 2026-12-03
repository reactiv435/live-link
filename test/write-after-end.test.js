'use strict';
// "uncaught: Error [ERR_STREAM_WRITE_AFTER_END]: write after end" in the log each time a TikTok LIVE ended (Oct 18,
// Nov 1, Nov 8, Nov 27 twice, Nov 29 03:29:13Z). The stack: Recorder.stop <- ShowManager.stopRecording <- _onState.
// When the LIVE ends the controller tells its state several times within milliseconds; the recording still counts as
// running until ffmpeg has closed its last piece, so each of those asked the recorder to stop AGAIN: 'q' was written to
// an ffmpeg whose input had just been closed by the first stop. Node reports that outside the try / catch (an 'error'
// event on the stream), so it ended up as an uncaught error of the whole app.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('events');
const { Writable } = require('stream');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Recorder } = require('../src/core/recorder');
const { ShowManager } = require('../src/core/show-manager');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'll-wae-'));
const tick = () => new Promise((r) => setImmediate(r));
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await tick(); };

/** a pretend ffmpeg whose input is a REAL stream (so a write after its end is the real error); it exits when `exit()` is called, as ffmpeg does a moment after 'q' */
function fakeFfmpeg() {
  const children = [];
  const spawn = (cmd, args, opts) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.written = []; child.afterEnd = 0; child.ended = false; child.closed = false;
    child.stdin = new Writable({ write(chunk, enc, cb) { if (child.broken) { cb(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })); return; } child.written.push(chunk.toString()); cb(); } });
    const write = child.stdin.write.bind(child.stdin), end = child.stdin.end.bind(child.stdin);
    child.stdin.write = (...a) => { if (child.ended) child.afterEnd++; return write(...a); };
    child.stdin.end = (...a) => { child.ended = true; return end(...a); };
    child.exit = (code = 0) => { if (!child.closed) { child.closed = true; child.emit('close', code); } };
    child.kill = () => child.exit(1);
    children.push(child);
    setImmediate(() => { fs.writeFileSync(path.join(opts.cwd, 'part-0-000.mp4'), Buffer.alloc(5000)); child.stdout.emit('data', Buffer.from('out_time_us=2000000\nprogress=continue\n')); });
    return child;
  };
  return { spawn, children };
}
const STREAM = { url: 'https://pull.example/origin.flv', kind: 'flv', quality: 'origin', codec: 'h264', from: 'room info', alternates: [] };
/** uncaught errors of the process while `fn` runs (what the app's log called "uncaught: ...") */
async function uncaughtDuring(fn) {
  const seen = [], on = (e) => seen.push(e);
  const old = process.listeners('uncaughtException'); process.removeAllListeners('uncaughtException'); process.on('uncaughtException', on);
  try { await fn(); await flush(12); } finally { process.removeListener('uncaughtException', on); for (const l of old) process.on('uncaughtException', l); }
  return seen;
}

test('the recorder is asked to stop twice while ffmpeg is still closing its last piece: nothing is written to ffmpeg after its input was closed, no uncaught error, both asks get the folder', async () => {
  const ff = fakeFfmpeg(), logs = [];
  const rec = new Recorder({ ffmpegPath: process.execPath, spawn: ff.spawn, log: (l, m) => logs.push(`${l} ${m}`) });
  const dir = await rec.start({ root: tmp(), handle: 'reactivvibeai', roomId: '1', getStream: async () => STREAM, app: 'test' });
  await flush();
  assert.equal(ff.children.length, 1, 'ffmpeg runs'); const child = ff.children[0];
  let a, b, c;
  const seen = await uncaughtDuring(async () => {
    a = rec.stop(); b = rec.stop();                          // two state changes in the same moment (the LIVE ended)
    await flush(); c = rec.stop();                           // and one more while ffmpeg still closes its file
    await flush();
  });
  assert.deepEqual(seen.map((e) => e.code), [], 'no uncaught error (it was ERR_STREAM_WRITE_AFTER_END)');
  assert.equal(child.afterEnd, 0, 'nothing is written to ffmpeg after its input was closed');
  assert.deepEqual(child.written, ['q'], 'ffmpeg is told to stop once');
  assert.equal(rec.active, true, 'still closing: ffmpeg has not exited');
  child.exit(0);
  const got = await Promise.race([Promise.all([a, b, c]), new Promise((r) => setTimeout(() => r('some stop() never came back'), 2000))]);
  assert.deepEqual(got, [dir, dir, dir], 'every ask is answered with the session folder, the first one too');
  assert.equal(rec.active, false);
  assert.equal(await rec.stop(), dir, 'a stop after it has stopped is a no-op');
  // and the next LIVE records and stops as before
  const dir2 = await rec.start({ root: tmp(), handle: 'reactivvibeai', roomId: '2', getStream: async () => STREAM, app: 'test' });
  await flush(); assert.equal(ff.children.length, 2);
  const p = rec.stop(); await flush(); ff.children[1].exit(0);
  assert.equal(await p, dir2); assert.deepEqual(ff.children[1].written, ['q']); assert.equal(rec.active, false);
});

test('an ffmpeg that has already gone (its pipe is broken: EPIPE) when stop writes to it: no uncaught error either', async () => {
  const ff = fakeFfmpeg();
  const rec = new Recorder({ ffmpegPath: process.execPath, spawn: ff.spawn, log: () => {} });
  const dir = await rec.start({ root: tmp(), handle: 'x', roomId: '1', getStream: async () => STREAM, app: 'test' });
  await flush();
  const child = ff.children[0];
  child.broken = true;                                       // ffmpeg died on its own a moment ago; its 'close' has not been told yet
  let p;
  const seen = await uncaughtDuring(async () => { p = rec.stop(); await flush(); child.exit(1); });
  assert.deepEqual(seen.map((e) => e.code || e.message), []);
  assert.equal(await p, dir);
});

test('the LIVE ends and the app tells its state several times: the show stops the recording once ("recording stopped" is logged once)', async () => {
  const ff = fakeFfmpeg(), logs = [], store = new Map();
  const ctl = Object.assign(new EventEmitter(), { clockOffset: 0, cfg: {} }), link = new EventEmitter();
  const show = new ShowManager({ ctl, link, api: {}, store: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) }, ffmpegPath: process.execPath, fontFile: null, defaultRoot: tmp(), log: (l, m) => logs.push(`${l} ${m}`), setTimeout: () => 0, clearTimeout: () => {} });      // (its own timers, the clip work 90 s after a show, never run here)
  show.recorder.spawn = ff.spawn;
  await show.recorder.start({ root: tmp(), handle: 'reactivvibeai', roomId: '77', getStream: async () => STREAM, app: 'test' });
  show.room = '77';
  await flush();
  const ended = { phase: 'ready', connected: true, tiktok: { status: 'offline', roomId: '77' } };
  const seen = await uncaughtDuring(async () => { show._onState(ended); show._onState(ended); await flush(); show._onState(ended); await flush(); });
  assert.deepEqual(seen.map((e) => e.code), []);
  assert.equal(logs.filter((l) => /recording stopped \(the LIVE ended\)/.test(l)).length, 1, logs.filter((l) => /recording stopped/.test(l)).join(' | '));
  assert.deepEqual(ff.children[0].written, ['q']);
  ff.children[0].exit(0); await flush(12);
  assert.equal(show.recorder.active, false);
});

// ---------------------------------------------------------------- fix round 1 (the review's L1 and L2)
test('an ffmpeg whose input closed early: the log says so, once ("recording: ffmpeg input closed early: EPIPE")', async () => {
  const ff = fakeFfmpeg(), logs = [];
  const rec = new Recorder({ ffmpegPath: process.execPath, spawn: ff.spawn, log: (l, m) => logs.push(`${l} ${m}`) });
  await rec.start({ root: tmp(), handle: 'x', roomId: '1', getStream: async () => STREAM, app: 'test' });
  await flush();
  const child = ff.children[0]; child.broken = true;
  const p = rec.stop(); await flush(); child.stdin.emit('error', Object.assign(new Error('again'), { code: 'EPIPE' })); child.exit(1); await p;
  const said = logs.filter((l) => /recording: ffmpeg input closed early: EPIPE/.test(l));
  assert.equal(said.length, 1, logs.join(' | '));
});

test('an ffmpeg that never closes, not even after it was ended by force: the recorder is marked stopped (and says so), so the next LIVE records', async () => {
  const ff = fakeFfmpeg(), logs = [], timers = [];
  const st = (fn, ms) => { const t = { fn, ms, off: false }; timers.push(t); return t; }, ct = (t) => { if (t) t.off = true; };
  /** time passes: every timer of at most `ms` that is still set runs (as the clock would) */
  const pass = async (ms) => { for (const t of timers.splice(0)) { if (!t.off && t.ms <= ms) { t.off = true; t.fn(); } else if (!t.off) timers.push(t); } await flush(); };
  const rec = new Recorder({ ffmpegPath: process.execPath, spawn: ff.spawn, log: (l, m) => logs.push(`${l} ${m}`), setTimeout: st, clearTimeout: ct });
  const dir = await rec.start({ root: tmp(), handle: 'x', roomId: '1', getStream: async () => STREAM, app: 'test' });
  await flush();
  const child = ff.children[0]; let kills = 0; child.kill = () => { kills++; };          // hung: 'q' is ignored and the kill does not end it
  let done = false; const p = rec.stop().then((d) => { done = true; return d; });
  await flush(); assert.equal(done, false);
  await pass(8000); assert.equal(kills, 1, 'ended by force after the 8 s'); assert.equal(done, false, 'a moment is still given for its close');
  await pass(8000);
  assert.equal(done, true, 'then it is given up on'); assert.equal(await p, dir); assert.equal(rec.active, false, 'the recorder is free again'); assert.equal(rec.isStopping, false);
  assert.equal(logs.filter((l) => /recording: ffmpeg did not close after it was ended; marked as stopped/.test(l)).length, 1, logs.join(' | '));
  // the next LIVE records, and the old ffmpeg closing late disturbs nothing
  const dir2 = await rec.start({ root: tmp(), handle: 'x', roomId: '2', getStream: async () => STREAM, app: 'test' });
  await flush(); assert.equal(ff.children.length, 2, 'a new ffmpeg runs'); assert.equal(rec.active, true);
  child.emit('close', 1); await flush();
  assert.equal(rec.child, ff.children[1], 'the late close of the old one does not take the new one away'); assert.equal(rec.active, true);
  const q = rec.stop(); await flush(); ff.children[1].exit(0); assert.equal(await q, dir2);
});
