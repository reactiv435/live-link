'use strict';
// A FAKE PHONE for tests and measurements: a Node stand-in for the RV Tracker phone app that speaks its wire protocol
// (the phone repo's docs/PROTOCOL.md, version 1) on two local TCP ports. No camera, no real face: the face is
// MediaPipe's own canonical face mesh moved a little (test/fixtures/canonical-face-pos.json), the hands are drawn
// from a formula, and the video is whatever H.264 Annex-B file it is handed (an ffmpeg test pattern).
//   const { FakePhone } = require('./fake-phone');
//   const phone = new FakePhone({ fps: 60, h264: fs.readFileSync('testsrc.h264') });
//   const { track, video } = await phone.start();      // the two ports it listens on (127.0.0.1, free ports by default)
//   phone.set({ thermal: 2, plugged: false });          // what STATUS says
//   await phone.stop();
// Like the app: the phone is the server, the newest PC wins a port, every FACE / HANDS / VIDEO_FRAME of one camera
// frame carries the same captureNs in the phone's own clock (here: this process's clock plus a large made-up offset,
// so a receiver that forgets the PING / PONG clock sync is caught at once).
// As a program: node test/fake-phone.js [--track 8795] [--video 8796] [--fps 60] [--h264 file]
const net = require('net');
const fs = require('fs');
const path = require('path');

const T = { HELLO: 0x01, AUTH: 0x02, AUTH_OK: 0x03, CONFIG: 0x04, STATUS: 0x05, PING: 0x06, PONG: 0x07, FACE: 0x10, HANDS: 0x11, VIDEO_CONFIG: 0x20, VIDEO_CSD: 0x21, VIDEO_FRAME: 0x22, KEYFRAME_REQ: 0x23, BYE: 0x7f };
const BS_COUNT = 52, JAW_OPEN = 25, BLINK_L = 9, BLINK_R = 10;      // MediaPipe's category order (0 = _neutral)

function frame(type, payload) {
  const p = payload || Buffer.alloc(0);
  const b = Buffer.allocUnsafe(5 + p.length);
  b.writeUInt32LE(1 + p.length, 0); b.writeUInt8(type, 4); p.copy(b, 5);
  return b;
}
const json = (type, o) => frame(type, Buffer.from(JSON.stringify(o), 'utf8'));
/** a reader for one socket: calls onMsg(type, payload) for every whole message */
function reader(onMsg) {
  let acc = Buffer.alloc(0);
  return (chunk) => {
    acc = acc.length ? Buffer.concat([acc, chunk]) : chunk;
    while (acc.length >= 5) {
      const len = acc.readUInt32LE(0);
      if (len < 1 || len > 4 * 1024 * 1024) { acc = Buffer.alloc(0); return; }
      if (acc.length < 4 + len) break;
      onMsg(acc.readUInt8(4), acc.subarray(5, 4 + len));
      acc = acc.subarray(4 + len);
    }
  };
}

/**
 * An H.264 Annex-B file (made with access unit delimiters: x264 `aud=1`) -> { csd, units: [{ key, data }] }.
 * csd = SPS + PPS with start codes; the units carry no SPS / PPS of their own (as Android's encoder sends them).
 */
function splitAnnexB(buf) {
  const nals = [];
  let i = 0, start = -1;
  const n = buf.length;
  while (i + 3 <= n) {
    if (buf[i] === 0 && buf[i + 1] === 0 && (buf[i + 2] === 1 || (i + 3 < n && buf[i + 2] === 0 && buf[i + 3] === 1))) {
      const sc = buf[i + 2] === 1 ? 3 : 4;
      if (start >= 0) nals.push(buf.subarray(start, i));
      start = i; i += sc;
    } else i++;
  }
  if (start >= 0) nals.push(buf.subarray(start, n));
  const typeOf = (nal) => nal[nal[2] === 1 ? 3 : 4] & 0x1f;
  let sps = null, pps = null;
  const units = [];
  let cur = null;
  for (const nal of nals) {
    const t = typeOf(nal);
    if (t === 9) { if (cur && cur.parts.length) units.push(cur); cur = { key: false, parts: [] }; continue; }
    if (t === 7) { if (!sps) sps = nal; continue; }
    if (t === 8) { if (!pps) pps = nal; continue; }
    if (!cur) cur = { key: false, parts: [] };
    if (t === 5) cur.key = true;
    if (t === 1 || t === 5 || t === 6) cur.parts.push(nal);
  }
  if (cur && cur.parts.length) units.push(cur);
  if (!sps || !pps) throw new Error('no SPS / PPS in the H.264 file');
  return { csd: Buffer.concat([sps, pps]), units: units.map((u) => ({ key: u.key, data: Buffer.concat(u.parts) })) };
}

let CANON = null;
const canon = () => { if (!CANON) CANON = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'canonical-face-pos.json'), 'utf8')).pos; return CANON; };

/** the pretend face of camera frame i in a w x h upright picture: { lm: 478 x [x, y, z] normalised, bs: 52 scores, mat: 16 } */
function faceFrame(i, w, h, fps = 60) {
  const P = canon(), k = 30 / fps;                    // the same moves whatever the frame rate
  const t = i * k;
  const lm = new Float32Array(478 * 3);
  const jaw = 0.25 * (0.5 + 0.5 * Math.sin(t / 4)), yaw = 0.12 * Math.sin(t / 9), cs = Math.cos(yaw), sn = Math.sin(yaw);
  const s = w / 40;                                   // the face is about 0.4 of the picture wide
  const put = (q, x, y, z) => {
    if (y < -3.2) y -= jaw * 1.6 * Math.min(1, (-3.2 - y) / 3);
    const xr = x * cs + z * sn, zr = -x * sn + z * cs;
    lm[q * 3] = (w / 2 + xr * s + w * 0.008 * Math.sin(t / 7)) / w; lm[q * 3 + 1] = (h * 0.42 - y * s) / h; lm[q * 3 + 2] = -zr * s / w;
  };
  for (let q = 0; q < 468; q++) put(q, P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
  const mid = (a, b) => [0, 1, 2].map((c) => (P[a * 3 + c] + P[b * 3 + c]) / 2);
  for (const [first, a, b] of [[468, 33, 133], [473, 263, 362]]) { const m = mid(a, b); for (let j = 0; j < 5; j++) put(first + j, m[0] + (j ? 0.55 * Math.cos(j * 1.57) : 0), m[1] + (j ? 0.55 * Math.sin(j * 1.57) : 0), m[2]); }
  const bs = new Float32Array(BS_COUNT);
  bs[JAW_OPEN] = jaw;
  const blink = Math.floor(t) % 90 >= 12 && Math.floor(t) % 90 <= 14 ? 0.95 : 0.04;
  bs[BLINK_L] = blink; bs[BLINK_R] = blink;
  const mat = new Float32Array([cs, 0, -sn, 0, 0, 1, 0, 0, sn, 0, cs, 0, 0, 0, -40, 1]);
  return { lm, bs, mat };
}

// a flat open hand, palm to the camera, wrist at the origin, in hand lengths (x right, y up)
const HAND = (() => {
  const pts = [[0, 0, 0]];
  const fingers = [[-0.42, 0.18, 62, 0.20], [-0.20, 0.50, 100, 0.18], [0, 0.54, 90, 0.20], [0.17, 0.50, 80, 0.18], [0.33, 0.42, 66, 0.14]];
  for (const [bx, by, deg, seg] of fingers) {
    const a = deg * Math.PI / 180;
    for (let j = 0; j < 4; j++) pts.push([bx + Math.cos(a) * seg * j, by + Math.sin(a) * seg * j, -0.02 * j]);
  }
  return pts;                                         // 21 points
})();
/** the pretend hands of camera frame i: [{ handed: 0 | 1 (MediaPipe's label: 0 = "Left"), score, lm: 63 normalised, world: 63 metres }] */
function handsFrame(i, w, h, fps = 60, count = 2) {
  const t = i * 30 / fps, out = [];
  for (let n = 0; n < count; n++) {
    const side = n === 0 ? -1 : 1;
    // an un-mirrored picture: the hand on the picture's left is the host's right hand, which MediaPipe calls "Left"
    const cx = 0.5 + side * (0.24 + 0.05 * Math.sin(t / 11 + n)), cy = 0.62 + 0.06 * Math.cos(t / 8 + n * 2), size = 0.16;
    const curl = 0.5 + 0.5 * Math.sin(t / 6 + n * 1.3), rot = side * 0.25 * Math.sin(t / 13);
    const lm = new Float32Array(63), world = new Float32Array(63);
    for (let q = 0; q < 21; q++) {
      let [x, y, z] = HAND[q];
      const tip = q > 0 ? ((q - 1) % 4) / 3 : 0;
      y *= 1 - 0.45 * curl * tip; z -= 0.25 * curl * tip;
      x *= -side;                                    // the two hands mirror each other
      const xr = x * Math.cos(rot) - y * Math.sin(rot), yr = x * Math.sin(rot) + y * Math.cos(rot);
      lm[q * 3] = cx + xr * size; lm[q * 3 + 1] = cy - yr * size * (w / h); lm[q * 3 + 2] = z * size;
      world[q * 3] = xr * 0.18; world[q * 3 + 1] = -(yr - 0.3) * 0.18; world[q * 3 + 2] = z * 0.18;
    }
    out.push({ handed: n === 0 ? 0 : 1, score: 0.97, lm, world });
  }
  return out;
}

const i16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));
/**
 * FACE payload. Head: u32 seq, i64 captureNs, u16 w, u16 h, u8 flags, u8 reserved, u16 inferMs*10, u16 latencyMs*10
 * = 22 bytes (PROTOCOL.md: 22 B head, 190 B without the mesh, 3058 B with it).
 * opts.head = 20 writes the short head (no latency field), for the receiver's test of both.
 */
function encodeFace(seq, captureNs, w, h, face, opts = {}) {
  const mesh = opts.mesh !== false && !!face, H = opts.head === 20 ? 20 : 22;
  const b = Buffer.alloc(H + (face ? 104 + 64 : 0) + (mesh ? 478 * 6 : 0));
  b.writeUInt32LE(seq >>> 0, 0); b.writeBigInt64LE(captureNs, 4); b.writeUInt16LE(w, 12); b.writeUInt16LE(h, 14);
  b.writeUInt8(face ? 1 | 2 | 8 | (mesh ? 4 : 0) : 0, 16); b.writeUInt8(0, 17);
  b.writeUInt16LE(Math.round((opts.inferMs || 0) * 10), 18);
  if (H === 22) b.writeUInt16LE(Math.round((opts.latencyMs || 0) * 10), 20);
  if (!face) return b;
  let o = H;
  for (let k = 0; k < BS_COUNT; k++) { b.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(face.bs[k] * 65535))), o); o += 2; }
  for (let k = 0; k < 16; k++) { b.writeFloatLE(face.mat[k], o); o += 4; }
  if (mesh) for (let k = 0; k < 478 * 3; k++) { b.writeInt16LE(i16(face.lm[k] * 16384), o); o += 2; }
  return b;
}
function encodeHands(seq, captureNs, w, h, hands, opts = {}) {
  const world = opts.world !== false;
  const per = 4 + 126 + (world ? 126 : 0);
  const b = Buffer.alloc(22 + per * hands.length);
  b.writeUInt32LE(seq >>> 0, 0); b.writeBigInt64LE(captureNs, 4); b.writeUInt16LE(w, 12); b.writeUInt16LE(h, 14);
  b.writeUInt8(hands.length, 16); b.writeUInt8((world ? 1 : 0) | (opts.mirrored ? 2 : 0), 17);
  b.writeUInt16LE(Math.round((opts.inferMs || 0) * 10), 18); b.writeUInt16LE(Math.round((opts.latencyMs || 0) * 10), 20);
  let o = 22;
  for (const hd of hands) {
    b.writeUInt8(hd.handed ? 1 : 0, o); b.writeUInt8(0, o + 1); b.writeUInt16LE(Math.round(hd.score * 65535), o + 2); o += 4;
    for (let k = 0; k < 63; k++) { b.writeInt16LE(i16(hd.lm[k] * 16384), o); o += 2; }
    if (world) for (let k = 0; k < 63; k++) { b.writeInt16LE(i16(hd.world[k] * 65536), o); o += 2; }
  }
  return b;
}

class FakePhone {
  /**
   * opts: trackPort, videoPort (0 = any free port), fps (60), w, h (the upright picture the models saw: 720 x 1280),
   *       h264 (a Buffer: an Annex-B file with access unit delimiters) | null (no video), video: { w, h, rotation },
   *       clock ('boottime'), clockOffsetMs (the phone clock = this process's clock + this; default about 3 days),
   *       mesh (true), hands (2), face (true), auth ('none' | 'required'), code ('123456'),
   *       inferMs: { face, hands } (what the messages say the models took), lateMs (hold every landmark message back
   *       this long after its capture time: the phone's model time, default 0), videoLateMs (the same for video).
   */
  constructor(opts = {}) {
    this.o = { trackPort: 0, videoPort: 0, fps: 60, w: 720, h: 1280, h264: null, video: { w: 1920, h: 1080, rotation: 90 }, clock: 'boottime', clockOffsetMs: 259200000.123, mesh: true, hands: 2, face: true, auth: 'none', code: '123456', inferMs: { face: 9.8, hands: 11.2 }, lateMs: 0, videoLateMs: 0, ...opts };
    this.status = { thermal: 0, batteryC: 33.5, battery: 88, plugged: true, delegate: 'GPU', exposure: 'lock', error: '' };
    this.settings = { wifi: false, fps: this.o.fps, bitrate: 12000000, exposure: 'lock', shutterUs: 4000, iso: 800, portrait: true, mesh: this.o.mesh, analysisLong: Math.max(this.o.w, this.o.h) };
    this.track = null; this.video = null;             // the PC on each port (the newest one)
    this.seq = 0; this.frames = 0; this.videoFrames = 0; this.videoBytes = 0; this.keyReqs = 0; this.pings = 0; this.configs = [];
    this.vid = this.o.h264 ? splitAnnexB(this.o.h264) : null;
    this.vIndex = 0; this.vWaitKey = true;
    this.servers = []; this.timers = []; this.running = false; this.paused = false;
    this.rate = { face: 0, hands: 0, cam: 0, at: 0, faceFps: 0, handFps: 0, camFps: 0 };
  }
  nowNs() { return BigInt(Math.round((performance.timeOrigin + performance.now() + this.o.clockOffsetMs) * 1e6)); }
  set(patch) { Object.assign(this.status, patch); }
  hello() {
    const o = this.o;
    return {
      proto: o.proto === undefined ? 1 : o.proto, app: 'rv-phone-tracker', version: '0.1.0-fake', device: 'FAKE-S948B', maker: 'fake', android: 36,
      auth: o.auth, clock: o.clock,
      camera: { lens: 'rear-main', fps: o.fps, fpsRanges: '[15,30] [30,30] [60,60]', analysis: { w: o.w, h: o.h }, video: { ...o.video } },
      ports: { track: this.ports.track, video: this.ports.video },
      features: { face: true, hands: true, blendshapes: true, matrix: true, mesh: true, handWorld: true },
      settings: { ...this.settings },
    };
  }
  _listen(port, onSocket) {
    return new Promise((resolve, reject) => {
      const s = net.createServer((sock) => { sock.setNoDelay(true); sock.on('error', () => {}); onSocket(sock); });
      s.once('error', reject);
      s.listen(port, '127.0.0.1', () => { this.servers.push(s); resolve(s.address().port); });
    });
  }
  async start() {
    this.ports = { track: 0, video: 0 };
    this.ports.track = await this._listen(this.o.trackPort, (sock) => this._onTrack(sock));
    this.ports.video = await this._listen(this.o.videoPort, (sock) => this._onVideo(sock));
    this.running = true;
    this.t0 = performance.now(); this.due = 0;
    const tick = () => {
      if (!this.running) return;
      const gap = 1000 / this.settings.fps, now = performance.now() - this.t0;
      let n = 0;
      while (this.due <= now && n < 3) { this._cameraFrame(); this.due += gap; n++; }
      if (this.due < now - gap * 3) this.due = now;    // fell far behind (the PC was busy): no burst
      this.timers[0] = setTimeout(tick, Math.max(0, Math.min(gap, this.due - (performance.now() - this.t0))));
    };
    tick();
    this.timers[1] = setInterval(() => this._status(), 1000);
    return { ...this.ports };
  }
  async stop() {
    this.running = false;
    clearTimeout(this.timers[0]); clearInterval(this.timers[1]);
    for (const s of [this.track, this.video]) if (s) s.destroy();
    this.track = this.video = null;
    await Promise.all(this.servers.splice(0).map((s) => new Promise((r) => s.close(() => r()))));
  }
  /** the PC is dropped (a pulled cable): both sockets end, the ports keep listening */
  drop() { for (const s of [this.track, this.video]) if (s) s.destroy(); this.track = this.video = null; }
  _authOk(sock) { return this.o.auth !== 'required' || sock.authed === true; }
  _auth(sock, p) {
    let m = null; try { m = JSON.parse(p.toString('utf8')); } catch { m = null; }
    if (m && (m.code === this.o.code || m.token === 'fake-token')) { sock.authed = true; sock.write(json(T.AUTH_OK, { ok: true, token: 'fake-token' })); return true; }
    sock.write(json(T.AUTH_OK, { ok: false, reason: 'wrong code' })); sock.destroy(); return false;
  }
  _onTrack(sock) {
    if (this.track) this.track.destroy();
    this.track = sock;
    sock.write(json(T.HELLO, this.hello()));
    sock.on('data', reader((type, p) => {
      if (type === T.AUTH) { if (this._auth(sock, p)) sock.write(json(T.HELLO, this.hello())); return; }
      if (!this._authOk(sock)) return;
      if (type === T.PING && p.length >= 12) {
        this.pings++;
        const out = Buffer.alloc(28);
        p.copy(out, 0, 0, 12);
        const ns = this.nowNs();
        // (videoSkewMs: this pretend phone slept that long since it was switched on, so its monotonic clock is behind)
        out.writeBigInt64LE(ns, 12); out.writeBigInt64LE(ns - BigInt(Math.round((this.o.videoSkewMs || 0) * 1e6)), 20);
        sock.write(frame(T.PONG, out));
      } else if (type === T.CONFIG) {
        let m = null; try { m = JSON.parse(p.toString('utf8')); } catch { m = null; }
        if (!m || typeof m !== 'object') return;
        this.configs.push(m);
        if (typeof m.mesh === 'boolean') this.settings.mesh = m.mesh;
        if (Number(m.fps) >= 15 && Number(m.fps) <= 120) this.settings.fps = Number(m.fps);
        if (Number(m.bitrate) >= 1e6) this.settings.bitrate = Number(m.bitrate);
      }
    }));
    sock.on('close', () => { if (this.track === sock) this.track = null; });
  }
  _onVideo(sock) {
    if (this.video) this.video.destroy();
    this.video = sock;
    const begin = () => {
      if (!this.vid) return;
      const v = this.o.video;
      sock.write(json(T.VIDEO_CONFIG, { codec: 'h264', format: 'annexb', w: v.w, h: v.h, rotation: v.rotation, fps: this.settings.fps, bitrate: this.settings.bitrate, clock: this.o.clock }));
      sock.write(frame(T.VIDEO_CSD, this.vid.csd));
      this.vWaitKey = true;
    };
    if (this._authOk(sock)) begin();
    sock.on('data', reader((type, p) => {
      if (type === T.AUTH) { if (this._auth(sock, p)) begin(); return; }
      if (!this._authOk(sock)) return;
      if (type === T.KEYFRAME_REQ) { this.keyReqs++; this.vWaitKey = true; }
    }));
    sock.on('close', () => { if (this.video === sock) this.video = null; });
  }
  _later(ms, fn) { if (ms > 0) setTimeout(fn, ms); else fn(); }
  _cameraFrame() {
    if (this.paused) return;
    const o = this.o, seq = ++this.seq, ns = this.nowNs(), i = this.frames++;
    this.rate.cam++;
    const t = this.track;
    if (t && this._authOk(t) && !t.destroyed) {
      const face = o.face ? faceFrame(i, o.w, o.h, this.settings.fps) : null;
      const hands = handsFrame(i, o.w, o.h, this.settings.fps, o.hands);
      const fb = frame(T.FACE, encodeFace(seq, ns, o.w, o.h, face, { mesh: this.settings.mesh, inferMs: o.inferMs.face, latencyMs: o.inferMs.face + 4, head: o.faceHead }));
      const hb = frame(T.HANDS, encodeHands(seq, ns, o.w, o.h, hands, { inferMs: o.inferMs.hands, latencyMs: o.inferMs.hands + 4 }));
      this._later(o.lateMs, () => { if (!t.destroyed) { t.write(fb); t.write(hb); this.rate.face++; this.rate.hands++; } });
    }
    const v = this.video;
    if (v && this.vid && this._authOk(v) && !v.destroyed) {
      const units = this.vid.units;
      if (this.vWaitKey) { let k = this.vIndex % units.length, n = 0; while (!units[k].key && n++ < units.length) k = (k + 1) % units.length; this.vIndex = k; this.vWaitKey = false; }
      const u = units[this.vIndex % units.length];
      this.vIndex = (this.vIndex + 1) % units.length;
      if (v.writableLength > 4 * 1024 * 1024) { this.vWaitKey = true; this.videoDropped = (this.videoDropped || 0) + 1; return; }      // the PC fell behind: drop, resume at a key frame
      const head = Buffer.alloc(9);
      head.writeBigInt64LE(ns - BigInt(Math.round((o.videoSkewMs || 0) * 1e6)), 0); head.writeUInt8(u.key ? 1 : 0, 8);      // (videoSkewMs: the encoder stamps on the monotonic clock)
      const vb = frame(T.VIDEO_FRAME, Buffer.concat([head, u.data]));
      this._later(o.videoLateMs, () => { if (!v.destroyed) { v.write(vb); this.videoFrames++; this.videoBytes += u.data.length; } });
    }
  }
  _status() {
    const r = this.rate, now = performance.now(), dt = r.at ? (now - r.at) / 1000 : 1;
    r.camFps = r.cam / dt; r.faceFps = r.face / dt; r.handFps = r.hands / dt; r.cam = r.face = r.hands = 0; r.at = now;
    const t = this.track;
    if (!t || t.destroyed || !this._authOk(t)) return;
    const s = this.status;
    t.write(json(T.STATUS, {
      camFps: Math.round(r.camFps * 10) / 10, faceFps: Math.round(r.faceFps * 10) / 10, handFps: Math.round(r.handFps * 10) / 10,
      faceMs: this.o.inferMs.face, handMs: this.o.inferMs.hands, delegate: s.delegate, videoFrames: this.videoFrames, videoBytes: this.videoBytes,
      thermal: s.thermal, batteryC: s.batteryC, battery: s.battery, plugged: s.plugged, dropped: 0, videoDropped: this.videoDropped || 0, exposure: s.exposure, fps: this.settings.fps, error: s.error,
    }));
  }
}

module.exports = { FakePhone, T, frame, json, reader, splitAnnexB, faceFrame, handsFrame, encodeFace, encodeHands };

if (require.main === module) {
  const arg = (name, d) => { const k = process.argv.indexOf('--' + name); return k > 0 ? process.argv[k + 1] : d; };
  const file = arg('h264', '');
  const phone = new FakePhone({ trackPort: Number(arg('track', 0)), videoPort: Number(arg('video', 0)), fps: Number(arg('fps', 60)), h264: file ? fs.readFileSync(file) : null });
  phone.start().then((p) => console.log('fake phone listening: track ' + p.track + ', video ' + p.video + (file ? '' : ' (no video file given)')));
}
