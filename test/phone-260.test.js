'use strict';
// 2.6.0 PHONE LINK inside LIVE Link: one PC end per phone (LIVE Link's), the VTuber never on the phone's port, adb found
// with nothing installed, and phone -> LIVE Link -> the VTuber's own process end to end (a fake phone, a pretend OBS;
// never adb, never 8791, never a camera).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { fork } = require('child_process');
const { findAdb } = require('../src/core/adb-path');
const { VtuberHost, REAL_PORTS, CHILD_ENV } = require('../src/core/vtuber-host');
const { PhoneLink, T } = require('../src/core/phone-link');
const { FakePhone } = require('./fake-phone');
const adbVendor = require('../scripts/fetch-adb');
const { createPhoneHeal } = require('../src/core/phone-heal');

const ROOT = path.join(__dirname, '..');
const VT = path.join(ROOT, 'vendor', 'vtuber');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'livelink-phone260-'));
test.after(() => { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch {} });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await wait(40); } }
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p === 8791 || p === 8795 || p === 8796 ? freePort() : p)); }); });
const getJson = (port, p) => new Promise((resolve, reject) => {
  const req = http.get({ host: '127.0.0.1', port, path: p, timeout: 3000 }, (res) => { const parts = []; res.on('data', (d) => parts.push(d)); res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { reject(e); } }); });
  req.on('error', reject); req.on('timeout', () => req.destroy(new Error('timeout')));
});
const nal = (type, n) => Buffer.concat([Buffer.from([0, 0, 0, 1, type]), Buffer.alloc(n, 0x55)]);
const H264 = Buffer.concat([nal(9, 1), nal(0x67, 6), nal(0x68, 3), nal(0x65, 40), nal(9, 1), nal(0x41, 20), nal(9, 1), nal(0x41, 20)]);

test('adb: the copy LIVE Link carries is found first on Windows; a Mac tries its usual places; none = the bundled place (card says missing)', () => {
  const have = (set) => (f) => set.has(f);
  const resources = path.join('C:', 'Program Files', 'LL', 'resources');
  const bundledWin = path.join(resources, 'adb', 'win32-x64', 'adb.exe');
  let r = findAdb({ platform: 'win32', packaged: true, resourcesPath: resources, localAppData: 'L:', exists: have(new Set([bundledWin, path.join('L:', 'Android', 'Sdk', 'platform-tools', 'adb.exe')])) });
  assert.equal(r.path, bundledWin); assert.equal(r.bundled, true);
  r = findAdb({ platform: 'win32', packaged: true, resourcesPath: resources, localAppData: 'L:', exists: have(new Set([path.join('L:', 'Android', 'Sdk', 'platform-tools', 'adb.exe')])) });
  assert.equal(r.path, path.join('L:', 'Android', 'Sdk', 'platform-tools', 'adb.exe')); assert.equal(r.bundled, false);
  r = findAdb({ platform: 'win32', packaged: true, resourcesPath: resources, exists: () => false });
  assert.equal(r.path, bundledWin, 'nothing anywhere: the bundled place, so adb answers ENOENT and the card says the tool is missing');
  r = findAdb({ platform: 'darwin', arch: 'arm64', packaged: true, resourcesPath: '/Applications/LL.app/Contents/Resources', home: '/Users/h', exists: have(new Set(['/usr/local/bin/adb'])) });
  assert.equal(r.path, '/usr/local/bin/adb');
  assert.deepEqual(r.candidates.slice(1), ['/opt/homebrew/bin/adb', '/usr/local/bin/adb', path.join('/Users/h', 'Library', 'Android', 'sdk', 'platform-tools', 'adb')]);
  // development: vendor/adb in the repo
  r = findAdb({ platform: 'win32', packaged: false, devRoot: ROOT });
  assert.equal(r.path, path.join(ROOT, 'vendor', 'adb', 'win32-x64', 'adb.exe')); assert.equal(r.bundled, true);
});

test('adb: the Windows copy matches its pin (Google platform-tools, unchanged) and the installer carries it', () => {
  assert.deepEqual(adbVendor.check(), []);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.build.win.extraResources.some((e) => e.from === 'vendor/adb/win32-x64' && e.to === 'adb/win32-x64'));
  assert.match(pkg.scripts.dist, /fetch-adb\.js --check/);
});

test('one PC end per phone: the VTuber LIVE Link starts never holds the phone itself, and never takes 8795 (the phone\'s port)', () => {
  assert.deepEqual(REAL_PORTS, [8791, 8792, 8793, 8794]);
  assert.equal(REAL_PORTS.includes(8795) || REAL_PORTS.includes(8796), false);
  assert.deepEqual(CHILD_ENV, { VTUBER_PHONE: '0' });
  const envs = [];
  const h = new VtuberHost({ dir: VT, dataDir: path.join(WORK, 'env'), platform: 'win32', spawn: (entry, env) => { envs.push(env); throw new Error('not started in this test'); } });
  h.start();
  assert.equal(envs.length, 1);
  assert.equal(envs[0].VTUBER_PHONE, '0');
  assert.deepEqual(JSON.parse(envs[0].VTUBER_HOST_CONFIG).ports, [8791, 8792, 8793, 8794]);
  // the VTuber's files keep both promises: its own link is off with VTUBER_PHONE=0, and 8795 is the last place it knows
  const oneClick = fs.readFileSync(path.join(VT, 'one-click.js'), 'utf8');
  assert.match(oneClick, /process\.env\.VTUBER_PHONE === '0' \? null/);
  assert.match(oneClick, /const EMBED_PORTS = \[8791, 8792, 8793, 8794, 8795\]/, 'if the VTuber\'s own list changes, look at REAL_PORTS again');
  assert.match(oneClick, /LIVE Link holds the phone; this process stepped aside/);
});

test('a host with no phone: nothing runs until he switches "Use phone" on (no adb, no sockets, no timers)', async () => {
  let execs = 0, connects = 0;
  const link = new PhoneLink({ exec: () => { execs++; }, connect: () => { connects++; throw new Error('no'); }, sink: () => {} });
  await wait(300);
  assert.equal(execs, 0); assert.equal(connects, 0);
  assert.equal(link.card().tone, 'off');
  // switched on with no adb on the computer: plain words, cheap retries, never a throw
  const none = new PhoneLink({ adbPath: path.join(WORK, 'nope', 'adb.exe'), sink: () => {} });
  none.start();
  await until(() => none.getState().adb === 'missing', 5000, 'adb missing');
  assert.match(none.card().text, /phone tool \(adb\) is not on this computer/);
  none.stop();
});

test('phone -> LIVE Link -> the VTuber\'s process, end to end (fake phone, pretend OBS): the VTuber says LIVE Link holds the phone and gets its messages', async (t) => {
  const { startMock } = await import('./vtuber-dev/tracking/mock-obs-scenes.js');
  const obsPort = await freePort();
  const obs = await startMock({ port: obsPort, projector: 'virtual', quiet: true, video: false });
  t.after(() => obs.close());
  const obsConfig = path.join(WORK, 'obs.json');
  fs.writeFileSync(obsConfig, JSON.stringify({ alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true, server_password: obs.password, server_port: obsPort }));
  const port = await freePort();
  const children = [];
  const host = new VtuberHost({ dir: VT, dataDir: path.join(WORK, 'data'), test: true, testConfig: { obsUrl: 'ws://127.0.0.1:' + obsPort, obsConfig, ports: [port], windowCapture: false },
    spawn: (entry, env) => {
      // (structured clone, as Electron's utility process: the phone's bytes arrive as bytes, not as JSON)
      const child = fork(entry, [], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced' });
      child.on('error', () => {}); // a send after the after-hook killed it (EPIPE) is not a test failure
      children.push(child);
      return { post: (m) => child.send(m), onMessage: (fn) => child.on('message', fn), onExit: (fn) => child.on('exit', fn), kill: () => child.kill() };
    } });
  t.after(() => { for (const c of children) { try { c.kill(); } catch {} } });
  assert.deepEqual(await host.start(), { ok: true, port });
  t.after(() => host.kill());
  let before = await getJson(port, '/api/vt/phone');
  assert.equal(before.by, 'none', 'the VTuber started by LIVE Link holds no phone of its own');
  assert.equal(before.relay.track, 0);

  const phone = new FakePhone({ fps: 30, h264: H264 });
  const ports = await phone.start();
  t.after(() => phone.stop());
  // wired as in main.js: the messages go to the VTuber's process as they come; a new VTuber gets the sticky ones again
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: (ch, buf) => host.phone(ch, buf) });
  link.setObsPort(port);
  link.start();
  t.after(() => link.stop());
  // the VTuber's process takes the phone's messages only once its start is done: the start messages sent before that
  // are lost there, and the heal (as main.js runs it) hands them over again
  const heal = createPhoneHeal({ phone: link, host, every: 300 });
  heal.start();
  t.after(() => heal.stop());
  let last = null;
  const st = await until(async () => { const s = last = await getJson(port, '/api/vt/phone'); return s.by === 'livelink' && s.relay.track >= 30 && s.relay.hello && s.relay.video > 0 ? s : null; }, 20000, 'the VTuber receives the phone through LIVE Link').catch((e) => { throw new Error(e.message + ' ' + JSON.stringify(last)); });
  assert.equal(st.by, 'livelink');
  assert.equal(st.relay.bad, 0);
  assert.equal(await heal.tick(), 'ok', 'once it has them, nothing more is sent');
  assert.equal(link.card().tone === 'on' || link.card().tone === 'fix', true);
  assert.equal(link.card().obs.url, 'http://127.0.0.1:' + port + '/phone-cam.html');
  assert.ok(link.getState().rates.face > 0 || link.getState().total, 'LIVE Link counts the phone');
  void T;
});

test('the heal asks nothing while the phone is off or not connected, and replays only what the VTuber is missing', async () => {
  let asks = 0, replays = 0;
  const host = { running: true, port: 8792 };
  const phone = { on_: false, live: false, getState: () => ({ video: 'open', videoConfig: { w: 1 } }), replay: () => { replays++; return true; } };
  const heal = createPhoneHeal({ phone, host, get: async () => { asks++; return answer; } });
  let answer = { by: 'livelink', relay: { hello: true, videoReady: true } };
  assert.equal(await heal.tick(), 'idle');
  phone.on_ = true;
  assert.equal(await heal.tick(), 'idle', 'switched on but no phone connected: nothing asked');
  assert.equal(asks, 0);
  phone.live = true;
  assert.equal(await heal.tick(), 'ok');
  answer = { by: 'livelink', relay: { hello: true, videoReady: false } };
  assert.equal(await heal.tick(), 'replayed');
  answer = { by: 'none', relay: { hello: false, videoReady: false } };
  assert.equal(await heal.tick(), 'replayed');
  answer = null;
  assert.equal(await heal.tick(), 'no-answer');
  host.running = false;
  assert.equal(await heal.tick(), 'idle');
  host.running = true; host.port = 8795;
  assert.equal(await heal.tick(), 'idle', 'never asks the phone\'s own port');
  assert.equal(replays, 2);
});

test('adb\'s server is ended at quit only when the phone was switched on this session, never in a test run (an update can then replace adb.exe)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(src, /function endAdbServer\(\) \{\r?\n\s+if \(!phoneAdbUsed \|\| TEST_RUN \|\| !phone \|\| !phone\.adbPath\) return;/);
  assert.match(src, /execFileSync\(phone\.adbPath, \['kill-server'\], \{ timeout: 3000/);
  assert.match(src, /app\.on\('will-quit'[^\r\n]*endAdbServer\(\)/);
  // declared off; marked used only by the host's own switch or his saved "on" from last time; cleared once ended
  assert.equal((src.match(/phoneAdbUsed = /g) || []).length, 4);
});
