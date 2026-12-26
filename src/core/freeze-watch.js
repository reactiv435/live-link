'use strict';
// THE FREEZE RECORDER (Dec 24 playtest: "it's kind of freezing the performance, it's shuddering"). The desk and the audience
// page each notice their own long gaps (vendor/vtuber/js/host28/freeze-log.js) and say so in one short console line. This
// file notices the app's own gaps, keeps the newest 60 in memory and adds them to one small log on the show drive.
// Kept: the time, the length, which window, and words from a fixed list or a program file's name. Never a viewer, a song, a
// comment or an address.
const { createLogFile } = require('./log-file');
const LINE = /^\[freeze\] (\d{2,6})ms ([a-z0-9 +._-]{0,120})$/i;
const LAG_MS = 250, TICK_MS = 200;
function parse(text) { const m = LINE.exec(String(text || '')); return m ? { ms: Math.min(600000, Number(m[1])), about: m[2].trim() } : null; }
function createFreezeWatch({ folder, now = Date.now, fs, setInterval: every = setInterval, free = () => require('os').freemem() } = {}) {
  const file = createLogFile({ folder, name: 'freezes.log', limit: 200_000, wait: 3000, ...(fs ? { fs } : {}) });
  const ring = [];
  function add(where, ms, about = '') {
    const row = { at: now(), where, ms: Math.round(ms), about };
    ring.push(row); if (ring.length > 60) ring.shift();
    file.write(`${new Date(row.at).toISOString()} ${where} ${row.ms} ms · ${Math.round(free() / 1048576)} MB free${about ? ' · ' + about : ''}\n`);
    return row;
  }
  function hear(where, text) { const r = parse(text); return r ? add(where, r.ms, r.about) : null; }
  function attach(contents, where) {
    contents?.on?.('console-message', (e, _level, message) => {
      const text = typeof message === 'string' ? message : e && e.message;
      if (typeof text === 'string' && text.startsWith('[freeze] ')) hear(where, text);
    });
  }
  let last = 0, timer = null;
  function tick() { const t = now(), gap = t - last - TICK_MS; last = t; if (gap >= LAG_MS && gap < 60000) add('app', gap, 'app thread busy or waiting'); }
  function start() { if (timer) return; last = now(); timer = every(tick, TICK_MS); timer?.unref?.(); }
  /** the last ten minutes in three numbers, for "Check my show" */
  function recent(ms = 600000) { const from = now() - ms, r = ring.filter(x => x.at >= from); return { count: r.length, longest: r.reduce((a, x) => Math.max(a, x.ms), 0), about: r.at(-1)?.about || '' }; }
  return { add, hear, attach, tick, start, recent, rows: () => ring.slice(), flush: file.flush, flushNow: file.flushNow };
}
module.exports = { createFreezeWatch, parse };
