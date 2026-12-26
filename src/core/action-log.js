'use strict';
// THE ACTION LOG (Dec 25 playtest: "the computer performance dives"). One line in logs/actions.log for every switch, beside
// memory.log: when, what was switched, how long it took to be ready, how many pictures a second came just after, and what the
// graphics part of the app held then. So a jump in memory or a slow minute can be tied to one press.
// The audience page and the desk notice their own switches (vendor/vtuber/js/host28/freeze-log.js); windows are noticed here.
// Kept: fixed words, numbers, and names of the show's own looks, worlds and spells. Never a viewer, a song title, a comment,
// a key, an address or a picture. Nothing is sent anywhere.
const { createLogFile } = require('./log-file');
const WHAT = '((?:look|world|spell|film|song|calibration)(?: [a-z][a-z0-9:-]{0,31})?)';
const BEGAN = new RegExp(`^\\[action\\] ${WHAT}$`), DONE = new RegExp(`^\\[action\\] ${WHAT} = (\\d{1,6}|late|replaced)(?: (\\d{1,3}) fps)?$`);
const AFTER = 3000;
function createActionLog({ folder, now = Date.now, fs, setTimeout: later = setTimeout, metrics = () => [] } = {}) {
  const file = createLogFile({ folder, name: 'actions.log', limit: 600_000, wait: 1000, ...(fs ? { fs } : {}) });
  let beat = null, windows = 0;
  const graphics = () => { try { const m = metrics().find(p => p.type === 'GPU'); return m ? ` · graphics ${Math.round(m.memory.privateBytes / 1024)} MB` : ''; } catch { return ''; } };
  const write = (text) => { try { file.write(`${new Date(now()).toISOString()} ${text}\n`); } catch { /* a log can never stop the show */ } };
  /** the picture page's own count of finished pictures, five times a second (src/core/picture-guard.js) */
  function pictures(b) { if (Number.isSafeInteger(b?.frames) && b.frames >= 0) beat = { at: now(), frames: b.frames }; }
  /** a switch without a "ready" of its own (a window, the calibration): the picture's rate over the next three seconds */
  function plain(what) { try { rated(what); } catch { /* one line less */ } }
  function rated(what) {
    write(what);
    const from = beat;
    if (!from || now() - from.at > 1000) return;
    later(() => {
      if (!beat || beat.at - from.at < AFTER / 2 || beat.frames < from.frames) return;
      write(`${what}: ${Math.round((beat.frames - from.frames) * 1000 / (beat.at - from.at))} pictures a second just after${graphics()}`);
    }, AFTER)?.unref?.();
  }
  function hear(text) {
    if (typeof text !== 'string' || text.length > 90 || !text.startsWith('[action] ')) return;
    const b = BEGAN.exec(text), d = b ? null : DONE.exec(text);
    if (b) { if (b[1].startsWith('calibration')) plain(b[1]); else write(b[1]); return; }
    if (!d) return;
    const rate = d[3] === undefined ? '' : `, then ${d[3]} pictures a second`;
    write(`${d[1]}: ${d[2] === 'late' ? 'still not ready' : d[2] === 'replaced' ? 'switched again before it was ready' : `ready after ${d[2]} ms`}${rate}${graphics()}`);
  }
  function attach(contents) { contents?.on?.('console-message', (e, _level, message) => { try { hear(typeof message === 'string' ? message : e && e.message); } catch { /* one line less */ } }); }
  /** name: a fixed word for the window */
  function window(w, name) {
    if (!w?.on || !/^[a-z][a-z ]{0,20}$/.test(name)) return;
    windows++; plain(`window ${name} opened (${windows} open)`);
    w.on('minimize', () => plain(`window ${name} minimized`));
    w.on('restore', () => plain(`window ${name} restored`));
    w.on('closed', () => { windows--; plain(`window ${name} closed (${windows} open)`); });
  }
  // Nothing this log does may reach the show: every way in ends here, the windows' own events too.
  const quiet = (f) => (...a) => { try { return f(...a); } catch { return undefined; } };
  return { attach: quiet(attach), hear: quiet(hear), pictures: quiet(pictures), window: quiet(window), flush: quiet(file.flush), flushNow: quiet(file.flushNow) };
}
module.exports = { createActionLog };
