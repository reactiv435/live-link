'use strict';

// "Use a camera" in Setup lets this desk and the Picture beside it open a
// camera on this PC. Video only, never sound or a screen. One real press is
// good until the desk closes or the account changes, so a camera that is
// unplugged, plugged in again or swapped comes back without another press.
// No picture, device name or id ever enters this module.
const base = url => typeof url === 'string' ? url.split('#')[0] : '';
const no = (note = 'Open the desk to choose a camera.') => ({ ok:false, note });
// closed: said instead of opening anything (the sample preview).
function createPrivateCamera({ context, mediaAccess = () => null, closed = '' }) {
  let active = null;
  function board(page, frame) {
    try {
      const b = context();
      return b?.owner && b.session && b.url && b.window?.isDestroyed() === false && page && !page.isDestroyed() &&
        page === b.window.webContents && page.session === b.session && frame && frame === page.mainFrame &&
        base(frame.url) === b.url && base(page.getURL()) === b.url ? b : null;
    } catch { return null; }
  }
  function current() {
    const b = active && board(active.page, active.frame);
    return b && b.owner === active.owner && b.window === active.window && b.session === active.session ? b : null;
  }
  const denied = () => { try { return ['denied', 'restricted'].includes(mediaAccess()); } catch { return false; } };
  /** the one page of this session that may open a camera right now, or null */
  function holder(who, ses) {
    try {
      const b = current();
      if (!b || denied()) return null;
      if (who === 'board') return ses === b.session ? b.window.webContents : null;
      const p = b.picture;
      if (!p?.url || ses !== p.session || p.window?.isDestroyed() !== false) return null;
      const page = p.window.webContents;
      return page && !page.isDestroyed() && page.session === ses && base(page.getURL()) === base(p.url) ? page : null;
    } catch { return null; }
  }
  const from = (page, d) => d.isMainFrame !== false && (!d.requestingUrl || base(d.requestingUrl) === base(page.getURL()));
  function install(ses, who, sound = {}) {
    ses.setPermissionCheckHandler((page, kind, origin, d = {}) => sound.check && d.mediaType === 'audio' ? sound.check(page, kind, origin, d) :
      kind === 'media' && d.mediaType === 'video' && !!page && page === holder(who, ses) && from(page, d));
    ses.setPermissionRequestHandler((page, kind, reply, d = {}) => sound.ask && d.mediaTypes?.length === 1 && d.mediaTypes[0] === 'audio' ? sound.ask(page, kind, reply, d) :
      reply(kind === 'media' && Array.isArray(d.mediaTypes) && d.mediaTypes.length === 1 && d.mediaTypes[0] === 'video' &&
        d.isMainFrame === true && !!page && page === holder(who, ses) && from(page, d)));
  }
  function reset(window) {
    const s = active;
    if (!s || (window && s.window !== window)) return;
    active = null;
    try { if (!s.page.isDestroyed() && s.page.mainFrame === s.frame) s.page.send('private-camera-stop'); } catch { /* it closed */ }
  }
  function request(event, action) {
    const page = event.sender, frame = event.senderFrame, b = board(page, frame);
    if (closed && action === 'arm') return no(closed);
    if (!b) return no();
    if (action === 'stop') { active = null; return { ok:true }; }
    if (action !== 'arm' || !b.window.isVisible() || b.window.isMinimized() || !b.window.isFocused()) return no();
    if (denied()) return no('Windows is blocking cameras. Open Windows Settings, Privacy, Camera, and allow desktop apps.');
    active = { page, frame, window:b.window, owner:b.owner, session:b.session };
    return { ok:true };
  }
  return { request, reset, install };
}
module.exports = { createPrivateCamera };
