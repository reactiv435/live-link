'use strict';
// THE DRAWING LOG (Dec 25 playtest: "the line doesn't stay"). logs/drawings.log keeps the last 20 spell drawings as plain
// numbers, so the next real test can be played again: when, which look family, how it ended, and for every hand reading the
// time and three places (fingertip, palm, wrist) on a 360 by 640 stage. No picture, no sound, no face, no name, no viewer.
// It stays on this PC. Nothing is sent anywhere. Read again with scratch/night-draw/ind/replay-drawings.cjs.
const path = require('path');
const KEEP = 20, NUM = '-?\\d{1,4}(?:\\.\\d{1,2})?';
const LINE = new RegExp(`^\\[draw\\] (direct|avatar) (cast|miss) ([a-z][a-z-]{0,19}) ((?:${NUM},){8}${NUM}(?:;(?:${NUM},){8}${NUM}){4,899})$`);
function createDrawLog({ folder, name = 'drawings.log', now = Date.now, fs = require('fs') } = {}) {
  let rows = null, writing = null;
  const place = () => path.join(folder(), name);
  async function save(row) {
    if (!rows) {
      rows = [];
      const old = await fs.promises.readFile(place(), 'utf8').catch(() => '');
      rows.unshift(...old.split('\n').filter(Boolean).slice(-KEEP));
    }
    rows.push(row);
    rows = rows.slice(-KEEP);
    await fs.promises.mkdir(folder(), { recursive: true });
    await fs.promises.writeFile(place(), rows.join('\n') + '\n');
  }
  const queue = [];
  async function drain() { try { while (queue.length) await save(queue.shift()); } catch { /* a log can never stop the show */ } writing = null; }
  function hear(text) {
    if (typeof text !== 'string' || text.length > 90_000 || !text.startsWith('[draw] ') || !LINE.test(text)) return false;
    queue.push(`${new Date(now()).toISOString()} ${text.slice(7)}`); if (queue.length > KEEP) queue.shift();
    writing ||= drain();
    return true;
  }
  function attach(contents) { contents?.on?.('console-message', (e, _level, message) => { try { hear(typeof message === 'string' ? message : e && e.message); } catch { /* one line less */ } }); }
  return { attach, hear, flush: () => writing || Promise.resolve() };
}
module.exports = { createDrawLog };
