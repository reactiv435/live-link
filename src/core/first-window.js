'use strict';
// The very first window once stayed blank for minutes on a cold start. This keeps the time it needed in the log and,
// when its page has not come up after a minute, loads that page once more. It never touches a page that did load.
function watchFirstWindow(wc, reload, { log = () => {}, waitMs = 60000, now = Date.now, later = setTimeout, stop = clearTimeout } = {}) {
  const from = now(), s = () => Math.round((now() - from) / 100) / 10;
  let done = false, tries = 0, timer = null;
  const end = () => { if (timer) stop(timer); timer = null; };
  const arm = () => { timer = later(() => {
    timer = null;
    if (done || wc.isDestroyed()) return;
    log('warn', `first window: still blank after ${s()} s`);
    if (tries++ < 1) { try { reload(); } catch (e) { log('warn', `first window: ${e && e.message}`); } arm(); }
  }, waitMs); timer?.unref?.(); };
  wc.once('did-finish-load', () => { done = true; end(); log('info', `first window: ready after ${s()} s`); });
  wc.once('destroyed', end);
  arm();
}
module.exports = { watchFirstWindow };
