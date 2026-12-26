'use strict';
// The app's log, written without ever holding the app up. On the show PC one read of the slow drive took 17 to 43 ms, and the
// old log did four of them (exists, size, open, write) on the main thread for every line. Lines now wait in memory and go out
// together in the background. A serious error and the end of the app are still written on the spot.
const path = require('path');
function createLogFile({ folder, name = 'live-link.log', limit = 1_000_000, wait = 400, fs = require('fs'), setTimeout: later = setTimeout } = {}) {
  let file = '', size = -1, lines = [], bytes = 0, timer = null, writing = null;
  function place() {
    if (!file) { const dir = folder(); fs.mkdirSync(dir, { recursive: true }); file = path.join(dir, name); }
    return file;
  }
  const take = () => { const text = lines.join(''); lines = []; bytes = 0; return text; };
  async function flush() {
    timer = null;
    if (writing || !lines.length) return writing;
    writing = (async () => {
      try {
        const at = place();
        if (size < 0) size = await fs.promises.stat(at).then(s => s.size, () => 0);
        if (size > limit) { await fs.promises.rename(at, at + '.old').catch(() => {}); size = 0; }
        const text = take(); size += Buffer.byteLength(text);
        await fs.promises.appendFile(at, text);
      } catch { /* a log can never stop the show */ }
    })();
    await writing; writing = null;
    if (lines.length) plan();
  }
  function plan() { if (!timer) { timer = later(() => { flush(); }, wait); timer?.unref?.(); } }
  function flushNow() { if (!lines.length) return; try { fs.appendFileSync(place(), take()); } catch { /* same */ } }
  function write(line, urgent = false) {
    if (bytes > 256_000) take();                       // the drive has not answered for a long time: keep the newest
    lines.push(line); bytes += line.length;
    if (urgent) flushNow(); else plan();
  }
  return { write, flush, flushNow };
}
module.exports = { createLogFile };
