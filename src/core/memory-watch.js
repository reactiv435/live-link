'use strict';
// THE MEMORY LINE (Dec 24 playtest: "every time we play test this, the computer performance dives"). Once a minute one line in
// logs/memory.log says how much private memory each part of the app holds, and what kind of thing changed in that minute, so
// a playtest names the cause of a growth by itself. Between two minutes it only counts the pages' own short notes
// (vendor/vtuber/js/host28/freeze-log.js). Kept: numbers, fixed words, and names of the show's own hosts and worlds. Never a
// viewer, a song title, a comment, a key or an address. Nothing is sent anywhere.
const { createLogFile } = require('./log-file');
const MINUTE = 60000;
const CHANGE = /^\[change\] ((?:host|world|spell|song|mochis)(?: [a-z][a-z0-9:-]{0,23})?)$/;
const SIZE = /^\[size\] (heap \d{1,5} dom \d{1,6} pictures \d{1,5})$/;
const mb = (kb) => Math.round((Number(kb) || 0) / 1024), whole = (bytes) => Math.round((Number(bytes) || 0) / 1048576);
function createMemoryWatch({ folder, metrics, state = () => ({}), now = Date.now, fs, setInterval: every = setInterval, own = () => process.memoryUsage(), free = () => require('os').freemem() } = {}) {
  const file = createLogFile({ folder, name: 'memory.log', limit: 600_000, wait: 3000, ...(fs ? { fs } : {}) });
  const pages = new Map();      // name -> { contents, size, notes }
  let timer = null, before = null;
  function attach(contents, name) {
    if (!contents?.on) return;
    const page = { contents, size: '', notes: new Map() }; pages.set(name, page);
    contents.on('console-message', (e, _level, message) => {
      const text = typeof message === 'string' ? message : e && e.message;
      if (typeof text !== 'string' || text[0] !== '[') return;
      const c = CHANGE.exec(text), s = c ? null : SIZE.exec(text);
      if (s) page.size = s[1];
      else if (c && (page.notes.has(c[1]) || page.notes.size < 40)) page.notes.set(c[1], (page.notes.get(c[1]) || 0) + 1);
    });
  }
  function changed(s) {
    // The desk and the picture often tell the same change: it counts once.
    const all = new Map();
    for (const p of pages.values()) { for (const [k, n] of p.notes) all.set(k, Math.max(n, all.get(k) || 0)); p.notes.clear(); }
    const list = [...all].map(([k, n]) => n > 1 ? `${k} x${n}` : k).sort();
    const out = list.slice(0, 12); if (list.length > 12) out.push(`+${list.length - 12} more`);
    if (before) for (const k of ['recorder', 'phone']) if (before[k] !== s[k]) out.push(k);
    before = s;
    return out.join(', ') || 'nothing';
  }
  function tick() {
    try {
      const who = new Map(), sum = { page: 0, desk: 0, graphics: 0, main: 0, window: 0, other: 0 }; let total = 0;
      for (const [name, p] of pages) { try { if (!p.contents.isDestroyed()) who.set(p.contents.getOSProcessId(), name); } catch { /* it closed */ } }
      for (const m of metrics()) {
        const part = m.type === 'Browser' ? 'main' : m.type === 'GPU' ? 'graphics' : who.get(m.pid), n = mb(m.memory?.privateBytes);
        sum[part in sum ? part : 'other'] += n; total += n;
      }
      let s = {}; try { s = state() || {}; } catch { /* unknown this time */ }
      s = { recorder: s.recorder || '?', phone: s.phone || '?' };
      const m = own();
      file.write([`${new Date(now()).toISOString()} MB total ${total} ${Object.entries(sum).map(([k, n]) => k + ' ' + n).join(' ')}`,
        `main heap ${whole(m.heapUsed)} buffers ${whole(m.arrayBuffers)}`,
        ...[...pages].filter(([, p]) => p.size).map(([name, p]) => name + ' ' + p.size),
        `${whole(free())} free`, `recorder ${s.recorder} phone ${s.phone}`, `changed: ${changed(s)}`].join(' · ') + '\n');
    } catch { /* a log can never stop the show */ }
  }
  function start() { if (timer) return; timer = every(tick, MINUTE); timer?.unref?.(); }
  return { attach, tick, start, flush: file.flush, flushNow: file.flushNow };
}
module.exports = { createMemoryWatch };
