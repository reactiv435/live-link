'use strict';
// CLOSING MEANS CLOSED (Dec 24 playtest, item 110: "every time we play test this, the computer performance dives"). The X of
// the app window only hid it, and closing the desk left the rest running, so the graphics, tracking and picture processes
// kept their memory for hours. Now the X on the last window, or on the desk, quits LIVE Link through before-quit, where
// queued gifts, a recording and unfinished clips are finished or asked about. While a show is on it asks first. When clips
// still need the app, everything heavy is closed before that question.
const LIVE = { type: 'question', buttons: ['Keep it open', 'Close everything'], defaultId: 0, cancelId: 0, noLink: true,
  title: 'LIVE Link', message: 'Close LIVE Link? Your show is still on.' };
const workBox = (work, freed) => ({ type: 'warning', buttons: ['Keep LIVE Link running', 'Quit anyway'], defaultId: 0, cancelId: 0, noLink: true,
  title: 'LIVE Link is still working', message: `LIVE Link is still ${work}.`,
  detail: (freed ? 'The desk, the picture, your camera and the phone link are closed already. Only this small window stays.\n\n' : '') +
    'Leave it running and you get an "All done: safe to close" pop-up when it finishes. If you quit now, it picks up where it left off the next time you open LIVE Link.' });

/** desk(): the open desk window or null. live(): a show, recording or OBS output is on. work(): words for unfinished clips, or null.
 *  free(): closes desk, picture, camera, phone link and VTuber process. forced(): Windows is ending or an update installs. */
function createClosing({ quit, ask, main, desk, live, work, free, showMain, quitting, forced = () => false, log = () => {} }) {
  let confirmed = false, done = false, asking = false;
  const own = new WeakSet();
  const open = (w) => !!w && !w.isDestroyed();
  const safe = (f) => { try { return f(); } catch { return null; } };
  function question(box, parent, yes, no) {
    asking = true;
    Promise.resolve().then(() => ask(parent, box)).then(({ response }) => { asking = false; if (response === 1) { yes(); quit(); } else no?.(); }, () => { asking = false; });
  }
  return {
    /** the X of the app window: the desk may stay open without it, else this was the last window */
    mainClose(e) {
      if (quitting()) return;
      e.preventDefault();
      if (open(desk())) { main()?.hide(); return; }
      log('info', 'closing: the last window'); quit();
    },
    /** the X of the desk (never the app closing the desk itself) */
    deskClose(e, w = desk()) {
      if (quitting() || own.has(w) || forced()) return;
      e.preventDefault();
      log('info', 'closing: the desk'); quit();
    },
    /** the app itself is about to close this desk window: the app stays */
    byApp(w) { own.add(w); },
    /** the desk went away by itself while the app window was hidden: never leave the app running with nothing to see */
    deskGone() { if (!quitting() && !asking && open(main()) && !main().isVisible()) showMain(); },
    /** first in before-quit. true = the quit waits for the host's answer */
    hold(e, flushed) {
      if (forced() || flushed || done) return false;
      if (asking) { e.preventDefault(); return true; }
      if (!confirmed && safe(live)) {
        e.preventDefault();
        const d = desk();
        question(LIVE, open(d) && d.isVisible() ? d : (showMain(), main()), () => { confirmed = true; });
        return true;
      }
      const words = safe(work);
      if (!words) return false;
      e.preventDefault();
      const freed = safe(free) !== null;
      showMain();
      question(workBox(words, freed), main(), () => { confirmed = true; done = true; }, () => { confirmed = false; });
      return true;
    },
  };
}
module.exports = { createClosing, LIVE, workBox };
