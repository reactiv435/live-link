// RV Tracker v1 tracking relay. Input is the existing 9-byte envelope
// followed by the Android Protocol.kt payload. Never pass video here.
// turn is the EXTRA clockwise display rotation, after VIDEO_CONFIG.rotation
// and before a selfie mirror. The original buffer is never modified.
'use strict';
const HEAD = 9, UNIT = 16384, FACE = 0x10, HANDS = 0x11;
const sat = value => Math.max(-32768, Math.min(32767, Math.round(value)));

// Image x and y have different denominators. A 90 degree turn swaps both
// the components and their dimensions. Normalised depth uses image WIDTH.
// World points are already hand-centred metres, with no change of scale.
function points(out, offset, count, turns, depth, world = false) {
  const edge = world ? 0 : UNIT;
  for (let i = 0, k = offset; i < count; i++, k += 6) {
    const x = out.readInt16LE(k), y = out.readInt16LE(k + 2);
    out.writeInt16LE(sat(turns === 1 ? edge - y : turns === 2 ? edge - x : y), k);
    out.writeInt16LE(sat(turns === 1 ? x : turns === 2 ? edge - y : edge - x), k + 2);
    if (!world && depth !== 1) out.writeInt16LE(sat(out.readInt16LE(k + 4) * depth), k + 4);
  }
}

// face-signal.js reads a column-major matrix in right/up/towards-camera
// space, opposite to image y. Rotate the basis AND the translation.
function matrix(out, offset, turns) {
  for (let i = 0; i < 4; i++, offset += 16) {
    const x = out.readFloatLE(offset), y = out.readFloatLE(offset + 4);
    out.writeFloatLE(turns === 1 ? y : turns === 2 ? -x : -y, offset);
    out.writeFloatLE(turns === 1 ? -x : turns === 2 ? -y : x, offset + 4);
  }
}

// Fit a horizontal eye line in true pixel space. The chin resolves its
// up/down ambiguity. Reject a diagonal, a collapsed mesh or a profile
// before it can become evidence for rotating a whole fitting.
function cardinal(b, mesh, w, h) {
  const x = i => b.readInt16LE(mesh + 6*i) * w / UNIT;
  const y = i => b.readInt16LE(mesh + 6*i + 2) * h / UNIT;
  const ax = (x(33) + x(133)) / 2, ay = (y(33) + y(133)) / 2;
  const bx = (x(263) + x(362)) / 2, by = (y(263) + y(362)) / 2;
  const dx = bx - ax, dy = by - ay;
  const cx = x(152) - (ax + bx) / 2, cy = y(152) - (ay + by) / 2;
  const eyes = Math.hypot(dx,dy), chin = Math.hypot(cx,cy);
  if (eyes < Math.max(5, .019 * Math.min(w,h)) || chin < eyes * .46 || chin > eyes * 3.9) return -1;
  const cross = (dx*cy - dy*cx) / (eyes * chin);
  if (Math.abs(cross) < .68) return -1;
  const sign = Math.sign(cross);
  const angle = Math.atan2(.84 * sign * dy/eyes - .16 * cx/chin,
                           .84 * sign * dx/eyes + .16 * cy/chin);
  const quarter = Math.round(angle / (Math.PI/2));
  if (Math.abs(angle - quarter * Math.PI/2) > .51) return -1;
  return (4 - quarter) & 3;
}

function createPhoneUpright(dataDir) {
  // Local manual correction only. Keep neither camera names nor tracking data on disk.
  const file = typeof dataDir==='string' && dataDir && require('path').join(dataDir,'phone-turn.json');
  let saved = [], checked = false;
  if (file) try {
    const rows = JSON.parse(require('fs').readFileSync(file,'utf8'));
    if (Array.isArray(rows)) saved = rows.filter(r=>Array.isArray(r)&&r.length===2&&
      typeof r[0]==='string'&&/^[a-f0-9]{64}$/.test(r[0])&&[0,90,180,270].includes(r[1])).slice(-8);
  } catch { /* First use or invalid preferences. */ }
  function sourceKey(){
    if (!file || !aspect || !source.model || !source.id) return '';
    return require('crypto').createHash('sha256').update(JSON.stringify(
      [source.maker,source.model,source.id,source.lens,aspect])).digest('hex');
  }
  function remember(value){
    const k=sourceKey();
    if (!k) return;
    const next=saved.filter(([key])=>key!==k);
    if (value!=='auto') next.push([k,value]);
    saved=next.slice(-8);
    try {
      const fs=require('fs');
      fs.writeFileSync(file+'.tmp',JSON.stringify(saved));
      fs.renameSync(file+'.tmp',file);
    } catch { /* Keep manual rotation for this session even on a read-only profile. */ }
  }
  let mode = 'auto', turns = 0, locked = false, ready = false, revision = 0;
  let candidate = -1, since = 0, previous = 0, count = 0, lastCapture = null;
  let source = {}, greeting = '', aspect = 0;
  const state = () => ({turn: turns * 90, ready, locked, mode, revision});
  function forget() {
    candidate = -1;
    count = 0;
    lastCapture = null;
  }
  function newSource() {
    mode = 'auto';
    locked = ready = false;
    turns = aspect = 0;
    checked = false;
    revision++;
    forget();
  }
  function reset() {
    source = {};
    greeting = '';
    newSource();
    return state();
  }
  function setup() {
    // Retain the previous correction until a replacement is established.
    if (mode === 'auto') { locked = ready = false; forget(); }
    return state();
  }
  function lock() {
    if (ready) { locked = true; forget(); }
    return state();
  }
  function set(value) {
    if (value==='auto'||[0,90,180,270].includes(value)) {
      checked=true;
      remember(value);
    }
    return select(value);
  }
  function select(value) {
    if (value === 'auto') { mode = 'auto'; return setup(); }
    if (![0,90,180,270].includes(value)) return state();
    const next = value / 90;
    if (turns !== next) revision++;
    turns = next;
    mode = 'manual';
    locked = ready = true;
    forget();
    return state();
  }

  // Match tracking/phone-hub.js. Video repair can resend the original
  // HELLO after a newer camera STATUS. Ignore that replay and unknowns.
  const field = v => typeof v === 'string' || Number.isFinite(v) ? String(v).trim().slice(0,96) : '';
  function observeSource(b) {
    if (b.length > 32768) return;
    let info;
    try { info = JSON.parse(b.toString('utf8',HEAD)); } catch { return; }
    if (!info || typeof info !== 'object') return;
    let next = {id:field(info.cameraId),lens:field(info.lens)};
    if (b[0] === 1) {
      const c = info.camera || {}, id = field(c.id ?? info.cameraId);
      next = {maker:field(info.maker),model:field(info.device)};
      if (id || c.fps !== 0) Object.assign(next,{id,lens:field(c.lens),facing:field(c.facing)});
      const signature = JSON.stringify(next);
      if (signature === greeting) return;
      greeting = signature;
    }
    if (Object.keys(next).some(k => source[k] && next[k] && next[k] !== source[k])) {
      source = {maker:source.maker,model:source.model};
      newSource();
    }
    for (const key of Object.keys(next)) if (next[key]) source[key] = next[key];
  }
  function observeFace(b, mesh, w, h) {
    const a = Math.sign(w - h);
    if (a && aspect && a !== aspect) newSource();
    if (a) aspect = a;
    if (!checked && file && aspect && source.model && source.id) {
      checked=true;
      const k=sourceKey(), row=saved.find(([key])=>key===k);
      if (row && mode==='auto' && !locked) select(row[1]);
    }
    if (locked || mode !== 'auto') return;
    if (!mesh) { forget(); return; }
    const sample = cardinal(b, mesh, w, h);
    if (sample < 0 || (ready && sample === turns)) { forget(); return; }
    const capture = b.readBigInt64LE(HEAD + 4);
    const now = performance.now();
    if (capture > 0n && capture === lastCapture) return;
    if (sample !== candidate || now - previous > 225 || (lastCapture !== null && capture < lastCapture)) {
      candidate = sample; count = 0; since = now;
    }
    previous = now;
    lastCapture = capture;
    if (++count < 4 || now - since < (ready ? 480 : 280)) return;
    if (turns !== sample) revision++;
    turns = sample;
    ready = true;
    forget();
  }
  function apply(input) {
    if (!(input instanceof Uint8Array) || input.length < HEAD) return input;
    const b = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer,input.byteOffset,input.byteLength);
    const type = b[0];
    if (type === 1 || type === 5) { observeSource(b); return input; }
    if (type === 0x7f) { forget(); return input; }
    if ((type !== FACE && type !== HANDS) || b.length < HEAD + 20) return input;
    const w = b.readUInt16LE(HEAD + 12), h = b.readUInt16LE(HEAD + 14);
    if (!w || !h) return input;
    let mat = 0, mesh = 0, count = 0, world = false, mirrored = false;
    if (type === FACE) {
      const flags = b[HEAD + 16], scores = flags & 8 ? 104 : 0;
      const length = b.length - HEAD - scores - (flags & 2 ? 64 : 0) - (flags & 4 ? 478 * 6 : 0);
      if (length !== 20 && length !== 22) return input;
      if (flags & 2) mat = HEAD + length + scores;
      if (flags & 4) mesh = b.length - 478 * 6;
      observeFace(b, flags & 1 ? mesh : 0, w, h);
    } else {
      count = b[HEAD + 16];
      world = !!(b[HEAD + 17] & 1);
      mirrored = !!(b[HEAD + 17] & 2);
      if (count > 2 || b.length !== HEAD + 22 + count * (4 + 126 * (world ? 2 : 1))) return input;
    }
    if (!turns) return input;
    const out = Buffer.from(b), depth = turns & 1 ? w / h : 1;
    if (turns & 1) {
      out.writeUInt16LE(h,HEAD + 12);
      out.writeUInt16LE(w,HEAD + 14);
    }
    if (mat) matrix(out,mat,turns);
    if (mesh) points(out,mesh,478,turns,depth);
    // decodeHands undoes any input mirror later. Conjugate the rotation
    // through that reflection and leave side labels and flags untouched.
    const q = mirrored ? 4 - turns : turns;
    for (let n = 0, offset = HEAD + 22; n < count; n++) {
      offset += 4;
      points(out,offset,21,q,depth);
      offset += 126;
      if (world) { points(out,offset,21,q,1,true); offset += 126; }
    }
    return out;
  }
  return {apply, state, setup, lock, set, reset};
}
module.exports = {createPhoneUpright};
