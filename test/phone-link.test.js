'use strict';
// PHONE LINK (core/phone-link.js) against a FAKE phone (test/fake-phone.js): no adb, no camera, no real face.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PhoneLink, PhoneClock, phoneCard, phoneObs, parseDevices, makeReader, T, RELAY_HEAD } = require('../src/core/phone-link');
const { FakePhone, frame, splitAnnexB } = require('./fake-phone');
const { VtuberHost } = require('../src/core/vtuber-host');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await wait(20); } }
// a tiny pretend H.264 file: AUD, SPS, PPS, IDR, then AUD + a P slice, twice (the bytes inside are not real video)
const nal = (type, n) => Buffer.concat([Buffer.from([0, 0, 0, 1, type]), Buffer.alloc(n, 0x55)]);
const H264 = Buffer.concat([nal(9, 1), nal(0x67, 6), nal(0x68, 3), nal(0x65, 40), nal(9, 1), nal(0x41, 20), nal(9, 1), nal(0x41, 20)]);

function collect() {
  const got = { t: [], v: [] };
  return { got, sink: (ch, buf) => got[ch].push(buf), types: (ch) => got[ch].map((b) => b.readUInt8(0)) };
}

test('adb devices: the list is read as it is', () => {
  assert.deepEqual(parseDevices('List of devices attached\nR5CX123\tdevice\n\n'), [{ serial: 'R5CX123', state: 'device' }]);
  assert.deepEqual(parseDevices('List of devices attached\nR5CX123\tunauthorized\nemulator-5554\toffline\n'), [{ serial: 'R5CX123', state: 'unauthorized' }, { serial: 'emulator-5554', state: 'offline' }]);
  assert.deepEqual(parseDevices('* daemon started successfully\nList of devices attached\n\n'), []);
});

test('the stream reader: messages split across chunks, and a broken length', () => {
  const seen = []; let bad = 0;
  const push = makeReader((type, p) => seen.push([type, p.length]), () => bad++);
  const all = Buffer.concat([frame(1, Buffer.alloc(10)), frame(0x10, Buffer.alloc(3058)), frame(5, Buffer.alloc(0))]);
  for (let i = 0; i < all.length; i += 7) push(all.subarray(i, Math.min(all.length, i + 7)));
  assert.deepEqual(seen, [[1, 10], [0x10, 3058], [5, 0]]);
  const b = Buffer.alloc(8); b.writeUInt32LE(0x7fffffff, 0);
  push(b);
  assert.equal(bad, 1);
});

test('the clock map keeps the answer with the shortest round trip', () => {
  const c = new PhoneClock(10000);
  assert.equal(c.at(5n), null);
  c.add(1000, 1040, 500000000n);        // rtt 40: offset 1020 - 500 = 520
  c.add(2000, 2002, 1481000000n);       // rtt 2: offset 2001 - 1481 = 520
  c.add(3000, 3100, 2400000000n);       // rtt 100: a late answer, not used
  assert.equal(c.rtt, 2);
  assert.equal(c.at(2000000000n), 2520);
  c.add(13000, 13050, 12500000000n);    // the old ones are out of the window: this one counts now
  assert.equal(c.rtt, 50);
});

test('a fake phone: connect, clock, FACE / HANDS / STATUS / video in the relay form, capture time on the PC clock', async () => {
  const phone = new FakePhone({ fps: 60, h264: H264 });
  const ports = await phone.start();
  const out = collect();
  const logs = [];
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: out.sink, log: (l, t) => logs.push(t) });
  try {
    link.start();
    await until(() => link.live && out.types('t').filter((t) => t === T.FACE).length >= 30 && out.types('t').includes(T.STATUS) && out.types('v').filter((t) => t === T.VIDEO_FRAME).length >= 6, 20000, 'messages from the fake phone');
    const st = link.getState();
    assert.equal(st.track, 'open'); assert.equal(st.video, 'open'); assert.equal(st.phone.device, 'FAKE-S948B');
    assert.equal(out.types('t')[0], T.HELLO, 'HELLO goes on first');
    // every landmark message: relay head, then the phone's payload untouched; capture time = now on this PC (the phone
    // clock is 3 days off: only the PING / PONG match can get this right)
    const faces = out.got.t.filter((b) => b.readUInt8(0) === T.FACE);
    for (const b of faces.slice(-20)) {
      const at = b.readDoubleLE(1);
      assert.ok(Math.abs(Date.now() - at) < 20000, 'capture time is on this PC\'s clock: ' + (Date.now() - at));
      assert.equal(b.length - RELAY_HEAD, 22 + 104 + 64 + 478 * 6, 'the whole FACE payload with the mesh');
      assert.equal(b.readUInt8(RELAY_HEAD + 16) & 1, 1, 'face found');
    }
    const hands = out.got.t.filter((b) => b.readUInt8(0) === T.HANDS);
    assert.ok(hands.length >= 30);
    assert.equal(hands[hands.length - 1].readUInt8(RELAY_HEAD + 16), 2, 'two hands');
    assert.equal(faces[faces.length - 1].readDoubleLE(1), hands[hands.length - 1].readDoubleLE(1), 'FACE and HANDS of one frame carry one capture time');
    // video: config, then the SPS / PPS, then frames starting at a key frame
    const vt = out.types('v');
    assert.deepEqual(vt.slice(0, 3), [T.VIDEO_CONFIG, T.VIDEO_CSD, T.VIDEO_FRAME]);
    assert.equal(out.got.v[2].readUInt8(RELAY_HEAD + 8) & 1, 1, 'the first frame is a key frame');
    assert.deepEqual(link.getState().videoConfig, { w: 1920, h: 1080, rotation: 90, fps: 60 });
    // the delay over a local socket is small, and never negative by more than the clock's grain
    await until(() => link.getState().delayMs !== null && link.getState().rates.face > 20, 10000, 'rates');
    const s = link.getState();
    assert.ok(s.delayMs > -3 && s.delayMs < 400, 'delay ' + s.delayMs);      // (a busy test PC; the measured figure is in docs/PHONE-LINK.md)
    assert.ok(s.rttMs >= 0 && s.rttMs < 400);
    // the card: one plain line with the numbers
    const card = link.card();
    assert.equal(card.tone, 'on'); assert.equal(card.button, 'Stop phone');
    assert.match(card.text, /^Phone connected: camera \d+ a second, face \d+, hands \d+, video \d+, delay -?\d+ ms, 34 C\.$/);
    // a key frame on request; settings reach the phone, unknown keys do not
    assert.equal(link.keyframe(), true);
    assert.equal(link.config({ mesh: false, wifi: true, nonsense: 1 }), true);
    await until(() => phone.keyReqs === 1 && phone.configs.length === 1, 2000, 'the phone got the requests');
    assert.deepEqual(phone.configs[0], { mesh: false });
    await until(() => out.got.t.some((b) => b.readUInt8(0) === T.FACE && b.length - RELAY_HEAD === 22 + 104 + 64), 2000, 'FACE without the mesh');
    assert.ok(!logs.some((t) => /landmark|\d{6,}/.test(t)), 'no data in the log');
  } finally { link.stop(); await phone.stop(); }
});

test('the phone drops (a pulled cable) and comes back: the link reconnects by itself and says BYE in between', async () => {
  const phone = new FakePhone({ fps: 30 });
  const ports = await phone.start();
  const out = collect();
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: out.sink });
  try {
    link.start();
    await until(() => link.live, 4000, 'live');
    phone.drop();
    await until(() => out.types('t').includes(T.BYE), 3000, 'BYE to the tracker');
    await until(() => link.live && out.types('t').lastIndexOf(T.FACE) > out.types('t').indexOf(T.BYE), 5000, 'live again, faces again');
    assert.equal(link.getState().total.reconnects, 1);
    // switched off: one more BYE, the card offers the button again, nothing more arrives
    link.stop();
    assert.equal(out.types('t').pop(), T.BYE);
    assert.equal(link.card().button, 'Use phone');
    const n = out.got.t.length;
    await wait(200);
    assert.equal(out.got.t.length, n);
  } finally { link.stop(); await phone.stop(); }
});

test('video stamped on the phone\'s other clock (the first real phone did this) still gets its true capture time', async () => {
  const phone = new FakePhone({ fps: 60, h264: H264, videoSkewMs: 6954742 });      // 1.9 hours asleep since it was switched on
  const ports = await phone.start();
  const out = collect();
  const logs = [];
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: out.sink, log: (l, t) => logs.push(t) });
  try {
    link.start();
    await until(() => link.live && out.got.v.filter((b) => b.readUInt8(0) === T.VIDEO_FRAME).length >= 20 && out.types('t').filter((t) => t === T.FACE).length >= 20, 6000, 'frames');
    for (const b of out.got.v.filter((x) => x.readUInt8(0) === T.VIDEO_FRAME).slice(-10)) assert.ok(Math.abs(Date.now() - b.readDoubleLE(1)) < 1500, 'video capture time: ' + (Date.now() - b.readDoubleLE(1)));
    for (const b of out.got.t.filter((x) => x.readUInt8(0) === T.FACE).slice(-10)) assert.ok(Math.abs(Date.now() - b.readDoubleLE(1)) < 1500);
    assert.deepEqual(link.getState().altClock, { t: false, v: true });
    assert.equal(logs.filter((t) => /other clock/.test(t)).length, 1, 'said once');
  } finally { link.stop(); await phone.stop(); }
});

test('a phone that speaks another protocol version is not used', async () => {
  const phone = new FakePhone({ fps: 30, proto: 2 });
  const ports = await phone.start();
  const out = collect();
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: out.sink });
  try {
    link.start();
    await until(() => link.getState().problem === 'proto', 3000, 'refused');
    assert.equal(out.got.t.filter((b) => b.readUInt8(0) !== T.BYE).length, 0);
    assert.equal(link.card().tone, 'fix');
  } finally { link.stop(); await phone.stop(); }
});

test('a phone on Wi-Fi: the pairing code first, then the token', async () => {
  const phone = new FakePhone({ fps: 30, auth: 'required' });
  const ports = await phone.start();
  const out = collect();
  let token = '';
  const link = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video, sink: out.sink, auth: { code: '123456' } });
  link.on('token', (t) => { token = t; });
  try {
    link.start();
    await until(() => link.live && out.types('t').includes(T.FACE), 4000, 'live after AUTH');
    assert.equal(token, 'fake-token');
  } finally { link.stop(); await phone.stop(); }
  const bad = new PhoneLink({ adb: false, trackPort: ports.track, videoPort: ports.video });
  assert.equal(bad.auth, null);
});

test('USB: adb is asked, the ports are forwarded once, and every adb answer has its plain sentence', async () => {
  const phone = new FakePhone({ fps: 30 });
  const ports = await phone.start();
  const calls = [];
  let devices = 'List of devices attached\n\n';
  const exec = (file, args, cb) => { calls.push(args.join(' ')); setImmediate(() => cb(null, args[0] === 'devices' ? devices : '')); };
  const link = new PhoneLink({ adbPath: 'X:/adb.exe', exec, trackPort: ports.track, videoPort: ports.video });
  try {
    link.start();
    await until(() => link.getState().adb === 'no-device', 2000, 'no phone');
    assert.match(link.card().text, /Plug the phone/);
    devices = 'List of devices attached\nR5CX123\tunauthorized\n';
    await link._adbStep();
    assert.match(link.card().text, /Tap Allow on the phone/);
    assert.ok(!calls.some((c) => /forward/.test(c)), 'nothing is forwarded to a phone that has not allowed this PC');
    devices = 'List of devices attached\nR5CX123\tdevice\nR5CX999\tdevice\n';
    await link._adbStep();
    assert.match(link.card().text, /More than one phone/);
    devices = 'List of devices attached\nR5CX123\tdevice\n';
    await link._adbStep();
    await until(() => link.live, 4000, 'live over the forwarded ports');
    const fw = calls.filter((c) => /forward/.test(c));
    assert.deepEqual(fw, ['-s R5CX123 forward tcp:' + ports.track + ' tcp:8795', '-s R5CX123 forward tcp:' + ports.video + ' tcp:8796']);
    const n = calls.length;
    await link._adbStep(); await link._adbStep();
    assert.equal(calls.length, n, 'while connected, adb is left alone');
    assert.ok(!calls.some((c) => /kill-server|shell|install/.test(c)), 'only devices and forward are ever run');
    assert.equal(link.getState().serial, 'R5CX...', 'the serial is not shown whole');
  } finally { link.stop(); await phone.stop(); }
  const none = new PhoneLink({ adbPath: 'X:/nope.exe', exec: (f, a, cb) => cb(Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }), '') });
  none.start(); await none._adbStep();
  assert.equal(none.getState().adb, 'missing');
  none.stop();
  assert.throws(() => new PhoneLink({ trackPort: 8791 }), /belongs to the show/);
});

test('the card: warnings in plain words', () => {
  const base = { on: true, adb: 'ok', problem: null, live: true, tries: 0, rates: { face: 58, hands: 57, video: 60, mbps: 12 }, delayMs: 14.2, rttMs: 1.1, status: { camFps: 59.8, batteryC: 41.2, thermal: 0, battery: 80, plugged: true, error: '' } };
  assert.equal(phoneCard(base).text, 'Phone connected: camera 60 a second, face 58, hands 57, video 60, delay 14 ms, 41 C.');
  assert.equal(phoneCard(base).tone, 'on');
  // 2.6.0: the camera rate is held to what the phone chose (HELLO): app 0.2.1's 30 a second is fine, 60 asked and 30 given is not
  assert.equal(phoneCard({ ...base, phone: { fps: 30 }, status: { ...base.status, camFps: 29.6 } }).tone, 'on');
  assert.equal(phoneCard({ ...base, status: { ...base.status, camFps: 29.6 } }).tone, 'on', 'a phone that names no rate is held to 30');
  assert.equal(phoneCard({ ...base, phone: { fps: 30 }, status: { ...base.status, camFps: 18 } }).tone, 'fix');
  const hot = phoneCard({ ...base, phone: { fps: 60 }, status: { ...base.status, thermal: 3, plugged: false, camFps: 30 } });
  assert.equal(hot.tone, 'fix');
  assert.match(hot.text, /not charging/); assert.match(hot.text, /The phone is hot: give it air/); assert.match(hot.text, /camera runs at 30 a second/);
  assert.match(phoneCard({ ...base, live: false, tries: 3 }).text, /Open RV Tracker on the phone/);
  assert.equal(phoneCard({ ...base, on: false }).button, 'Use phone');
  assert.equal(phoneCard(null).show, false);
});

test('the OBS helper: the exact address of the camera page, only an address', () => {
  // the VTuber open on the show's usual place: the address OBS gets, the size, one line
  const o = phoneObs(8791);
  assert.equal(o.url, 'http://127.0.0.1:8791/phone-cam.html');
  assert.equal(o.width, 1080); assert.equal(o.height, 1920);
  assert.equal(o.text, 'In OBS, once: Sources, +, Browser. Paste this as the URL, width 1080, height 1920.');
  // on another place the address is still exact, and the line says it may change
  const other = phoneObs(8793);
  assert.equal(other.url, 'http://127.0.0.1:8793/phone-cam.html');
  assert.match(other.text, /another place than usual/);
  // the VTuber closed (or nonsense): no address, and the line says what to press
  for (const bad of [0, undefined, null, 'x', 80, 70000, 8791.5]) { const n = phoneObs(bad); assert.equal(n.url, ''); assert.match(n.text, /Press Open VTuber first/); }
  // on the card: only while the phone is switched on; the address follows the VTuber's place
  const base = { on: true, adb: 'ok', problem: null, live: false, tries: 0, rates: { face: 0, hands: 0, video: 0, mbps: 0 }, delayMs: null, rttMs: null, status: null, obsPort: 8791 };
  assert.equal(phoneCard(base).obs.url, 'http://127.0.0.1:8791/phone-cam.html');
  assert.equal(phoneCard({ ...base, adb: 'no-device' }).obs.url, 'http://127.0.0.1:8791/phone-cam.html');
  assert.equal(phoneCard({ ...base, obsPort: 0 }).obs.url, '');
  assert.equal(phoneCard({ ...base, on: false }).obs, null);
  // the link is told the place; the card changes with it (and says so once)
  let changes = 0;
  const link = new PhoneLink({ adb: false, onChange: () => { changes++; }, connect: () => { throw new Error('no phone in this test'); } });
  assert.equal(link.card().obs, null);
  link.on_ = true;                                   // (switched on, without timers or sockets)
  assert.equal(link.card().obs.url, '');
  link.setObsPort(8792); link.setObsPort(8792);
  assert.equal(changes, 1);
  assert.equal(link.card().obs.url, 'http://127.0.0.1:8792/phone-cam.html');
  assert.equal(link.getState().obsPort, 8792);
  link.setObsPort(0);
  assert.equal(link.card().obs.url, '');
  link.on_ = false;
  // the helper never names OBS's own port or files: it is a web address on this PC and nothing else
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'core', 'phone-link.js'), 'utf8');
  assert.equal(/obs-studio|obs-websocket|ws:\/\/|require\('ws'\)/i.test(src), false);
});

test('the VTuber host hands phone messages to its process only while it runs', () => {
  const posts = [];
  const h = new VtuberHost({ spawn: () => null, dir: __dirname, dataDir: __dirname });
  assert.equal(h.phone('t', Buffer.from([1])), false);
  h.child = { post: (m) => posts.push(m) }; h.status = 'running';
  assert.equal(h.phone('t', Buffer.from([1, 2])), true);
  assert.equal(h.phone('x', Buffer.from([1])), false);
  assert.deepEqual(posts.map((m) => [m.t, m.ch, m.buf.length]), [['phone', 't', 2]]);
});

test('the fake phone splits an H.264 file into access units', () => {
  const v = splitAnnexB(H264);
  assert.equal(v.units.length, 3);
  assert.deepEqual(v.units.map((u) => u.key), [true, false, false]);
  assert.equal(v.csd.length, 11 + 8);
});
