'use strict';
// When Windows turns the screen off, a window stops drawing and OBS films a frozen picture. A host who performs with a
// phone may not touch the mouse for an hour. So the screen stays on for as long as this window is open. 'closed' always
// comes, also when the app itself destroys the window. A PC that refuses keeps its own setting and still shows the picture.
function stayAwake(window, blocker) {
  try {
    const id = blocker.start('prevent-display-sleep');
    window.once('closed', () => { try { if (blocker.isStarted(id)) blocker.stop(id); } catch {} });
  } catch {}
}
module.exports = { stayAwake };
