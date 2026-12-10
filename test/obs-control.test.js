'use strict';
// OBS CONTROL (Dec 10): the host's switch in Settings that lets the VTuber show board switch OBS scenes.
//  - LIVE Link's part (core/vtuber-host.js): keep the choice in ONE small file in the VTuber's data folder; off unless
//    it says { "on": true }. LIVE Link never connects to OBS for this.
//  - With the VTuber's files (the copy in vendor/vtuber once it carries obs-control.js, or VTUBER_REPO=<the VTuber repo>
//    for a run before the sync): the whole road against the PRETEND OBS (test/vtuber-dev: free ports, never 8791, never
//    4455, never the real OBS or its settings): off = the board's door is shut; the switch = open at once; a click
//    switches the scene on air.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { fork } = require('child_process');
const { VtuberHost, OBS_CONTROL_FILE } = require('../src/core/vtuber-host');

const ROOT = path.join(__dirname, '..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'll-obsctl-'));
test.after(() => { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch {} });
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await wait(40); } }
const NEVER = new Set([8791, 4455]);
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer(); s.unref(); s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => (NEVER.has(port) ? freePort().then(resolve, reject) : resolve(port))); });
  });
}

test('OBS control: off by default; only the host\'s "on" is kept as on; the file is the VTuber\'s to read', () => {
  const dataDir = path.join(WORK, 'a', 'vtuber');
  const logs = [];
  const h = new VtuberHost({ spawn: () => null, dir: __dirname, dataDir, log: (l, t) => logs.push(l + ' ' + t) });
  assert.equal(OBS_CONTROL_FILE, 'obs-control.json');
  assert.equal(h.obsControlFile, path.join(dataDir, 'obs-control.json'));
  assert.equal(h.obsControl(), false, 'no file = off');
  assert.equal(fs.existsSync(dataDir), false, 'asking makes nothing');
  assert.equal(h.setObsControl(false), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(h.obsControlFile, 'utf8')), { on: false });
  assert.equal(h.setObsControl(true), true);
  assert.deepEqual(JSON.parse(fs.readFileSync(h.obsControlFile, 'utf8')), { on: true });
  assert.equal(h.obsControl(), true);
  for (const v of [undefined, null, 1, 'true', 'on', {}, []]) { assert.equal(h.setObsControl(v), false, 'only true is on: ' + JSON.stringify(v)); assert.equal(h.obsControl(), false); h.setObsControl(true); }
  assert.equal(h.setObsControl(false), false);
  // a broken or hand-edited file reads as off
  for (const bad of ['', '{', '{"on":"yes"}', '[true]', 'true']) { fs.writeFileSync(h.obsControlFile, bad); assert.equal(h.obsControl(), false, bad); }
  assert.equal(fs.existsSync(h.obsControlFile + '.tmp'), false);
  // no data folder: nothing is written, off
  const none = new VtuberHost({ spawn: () => null, dir: __dirname });
  assert.equal(none.setObsControl(true), false); assert.equal(none.obsControl(), false);
  // the file cannot be written (its folder's name is taken by a file): said in the log, read as off
  const blocked = path.join(WORK, 'blocked'); fs.writeFileSync(blocked, 'x');
  const b = new VtuberHost({ spawn: () => null, dir: __dirname, dataDir: path.join(blocked, 'vtuber'), log: (l, t) => logs.push(l + ' ' + t) });
  assert.equal(b.setObsControl(true), false);
  assert.ok(logs.some((l) => /OBS control choice could not be kept/.test(l)));
});

test('OBS control in the app: a Settings switch, off unless the host turned it on, and LIVE Link itself never talks to OBS', () => {
  const main = read('src/main.js'), html = read('src/ui/index.html'), ui = read('src/ui/ui.js'), host = read('src/core/vtuber-host.js');
  assert.match(html, /<label class="row"><span>OBS control<small id="s-obscontrol-note">[^<]*Nothing ever switches by itself\.<\/small><\/span><input type="checkbox" id="s-obscontrol"><\/label>/, 'one clear switch, not ticked in the markup');
  assert.match(main, /vtHost\.setObsControl\(store\.get\('obsControl'\) === true\)/, 'at start: on only when the kept choice is exactly true');
  assert.match(main, /key === 'obsControl'[\s\S]{0,300}vtHost\.setObsControl\(value === true\)[\s\S]{0,120}store\.set\('obsControl', on\)/, 'the Settings click is kept and written for the VTuber');
  assert.match(main, /obsControl: !!\(vtHost && vtHost\.obsControl\(\)\)/, 'Settings shows what the VTuber really reads');
  assert.match(ui, /\$\('s-obscontrol'\)\.checked = st\.obsControl === true/);
  assert.match(ui, /setSetting\('obsControl', e\.target\.checked === true\)/);
  assert.equal((main.match(/setObsControl\(/g) || []).length, 2, 'set in two places only: the start and the host\'s click');
  // LIVE Link's own code opens no connection to OBS and names no OBS request
  for (const [name, src] of [['main.js', main], ['vtuber-host.js', host], ['ui.js', ui]]) assert.ok(!/SetCurrentProgramScene|GetSceneList|obs-websocket|ws:\/\/127\.0\.0\.1:4455/.test(src), name + ' does not talk to OBS');
  assert.ok(!/require\(['"]ws['"]\)|new WebSocket/.test(host));
});

// ---------------------------------------------------------------- the whole road, with the VTuber's files
const VT = process.env.VTUBER_REPO ? path.resolve(process.env.VTUBER_REPO) : path.join(ROOT, 'vendor', 'vtuber');
const MOCK = process.env.VTUBER_REPO ? path.join(VT, 'tracking', 'mock-obs-scenes.js') : path.join(ROOT, 'test', 'vtuber-dev', 'tracking', 'mock-obs-scenes.js');
const hasRoad = fs.existsSync(path.join(VT, 'obs-control.js'));
test('OBS control, the whole road on the pretend OBS: shut while off, open at once when the host switches it on, shut again when he switches it off', { skip: hasRoad ? false : 'the VTuber copy in vendor/vtuber does not carry obs-control.js yet (sync it, or run with VTUBER_REPO=<the VTuber repo>)' }, async (t) => {
  assert.equal(require(path.join(VT, 'obs-control.js')).FILE, OBS_CONTROL_FILE, 'both sides name the same file');
  const { startMock } = await import('file:///' + MOCK.replace(/\\/g, '/'));
  const obsPort = await freePort(), port = await freePort();
  const mock = await startMock({ port: obsPort, projector: 'virtual', quiet: true, video: false });
  t.after(() => mock.close());
  const obsConfig = path.join(WORK, 'obs-' + obsPort + '.json');
  fs.writeFileSync(obsConfig, JSON.stringify({ alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true, server_password: mock.password, server_port: obsPort }));
  const children = [];
  const spawn = (entry, env) => {
    const child = fork(entry, [], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    children.push(child);
    return { post: (m) => child.send(m), onMessage: (fn) => child.on('message', fn), onExit: (fn) => child.on('exit', fn), kill: () => child.kill() };
  };
  t.after(() => { for (const c of children) { try { c.kill(); } catch {} } });
  const host = new VtuberHost({ dir: VT, dataDir: path.join(WORK, 'road'), test: true, testConfig: { obsUrl: 'ws://127.0.0.1:' + obsPort, obsConfig, ports: [port], windowCapture: false }, spawn });
  host.setObsControl(false);                                    // what main.js does at start with nothing kept
  const r = await host.start();
  assert.deepEqual(r, { ok: true, port });
  await until(() => host.vt && host.vt.obs === 'ok', 10000, 'the VTuber found the pretend OBS');
  const get = async () => (await fetch('http://127.0.0.1:' + port + '/api/vt/obs-scenes', { cache: 'no-store' })).json();
  const post = async (scene) => { const x = await fetch('http://127.0.0.1:' + port + '/api/vt/obs-scene', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene }) }); return { code: x.status, body: await x.json() }; };
  const sets = () => mock.calls.filter((c) => c === 'SetCurrentProgramScene').length;
  const start = mock.snapshot().program, names = mock.snapshot().scenes.map((s) => s.name), other = names.find((n) => n !== start);

  assert.deepEqual(await get(), { control: false, where: 'livelink', obs: 'ok', program: '', scenes: [] });
  assert.deepEqual(await post(other), { code: 403, body: { error: 'off' } });
  assert.equal(sets(), 0); assert.equal(mock.snapshot().program, start);

  assert.equal(host.setObsControl(true), true);                 // the host's click in Settings, the VTuber already open
  assert.deepEqual(await get(), { control: true, where: 'livelink', obs: 'ok', program: start, scenes: names });
  assert.equal(sets(), 0, 'switching it on switches no scene');
  assert.deepEqual(await post(other), { code: 200, body: { ok: true, program: other, was: start, changed: true } });
  assert.equal(mock.snapshot().program, other); assert.equal(sets(), 1);

  assert.equal(host.setObsControl(false), false);
  assert.equal((await get()).control, false);
  assert.equal((await post(start)).code, 403);
  assert.equal(mock.snapshot().program, other); assert.equal(sets(), 1);
  await host.stop();
});
