'use strict';
// The desk window is always silent, so nothing on it can reach a stream by accident. Practice is the one exception: its
// made-up songs have to be heard. `allowed` is true only in the private hardware check. The desk's own page asks with
// null (may practice offer sound?), true (hear it) or false (quiet). Main also mutes the window again on every reload.
function createPracticeSound({ allowed, desk }) {
  return {
    request(event, on) {
      const w = desk();
      if (!w || w.isDestroyed() || event.sender !== w.webContents || event.senderFrame !== w.webContents.mainFrame) return false;
      const may = allowed() === true;
      if (on === null) return may;
      const hear = may && on === true;
      w.webContents.setAudioMuted(!hear);
      return hear;
    },
  };
}
module.exports = { createPracticeSound };
