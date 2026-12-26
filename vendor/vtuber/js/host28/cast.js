// Laptop and picture share the same safe fallback. Only the server authorizes
// requests for the actual art. This copy only controls selection and display.
(function (root) {
  'use strict';
  const masks = Object.freeze(['conjure','toxiccat','neoncat','hatter']);
  const heroes = Object.freeze(['cat07','hatter15']);
  const IDS = Object.freeze([...masks,...heroes]);
  const reserved = id => IDS.includes(id);
  // A hidden previous selection can be stale while a different look is on.
  // Scrub the stale field without interrupting an unrelated active host.
  function safeAvatar(m, permitted) {
    if (m?.t !== 'avatar') return m;
    const badHero = (m.character != null && typeof m.character !== 'string') ||
      (reserved(m.character) && (!heroes.includes(m.character) || !permitted(m.character)));
    const badMask = (m.maskStyle != null && typeof m.maskStyle !== 'string') ||
      (reserved(m.maskStyle) && (!masks.includes(m.maskStyle) || !permitted(m.maskStyle)));
    if (!badHero && !badMask) return m;
    if (m.mask === true ? badMask : badHero) return fallback(m);
    return badHero ? { ...m, character:'ryo', face:'auto' } : { ...m, maskStyle:'classic' };
  }
  function fallback(m) {
    const next = { ...m, mask:false, maskStyle:'classic', camMode:false, character:'ryo',
      face:'auto', faceHoldMs:0 };
    // 3.1: a 3D host that loses its grant mid-show keeps the venue, its
    // lights and the framing. Only the reserved character leaves the stage.
    if (m.mask !== true && m.camMode !== true && typeof m.bg === 'string' && m.bg &&
        m.bg !== 'transparent' && m.bg !== 'green') return next;
    // Fill the whole canvas even if the previous mask sat above a real camera
    // (a Mask, camera mode, or a see-through or keyed background).
    return { ...next, bg:'black', zoom:1, offsetX:0, offsetY:0 };
  }
  // 3.1 "cast paused": a lapsed grant is a pause, never a new choice. The desk
  // keeps the look the host chose as `castWanted` beside its settings and puts
  // it back, once, when the site grants that id again. Nothing here grants
  // anything: `permitted` is always the live lease (RVCast.allows).
  function wantedId(w) {
    if (!w || typeof w !== 'object') return '';
    if (w.mask === true) return masks.includes(w.maskStyle) ? w.maskStyle : '';
    return w.mask === false && heroes.includes(w.character) ? w.character : '';
  }
  /** s = the desk's settings while its reserved look is unavailable. Returns what to show meanwhile and what to return to. */
  function park(s) {
    const mask = s.mask === true, camMode = s.camMode === true;
    const shown = fallback({ t:'avatar', character:s.character, mask, maskStyle:s.maskStyle, camMode, bg:s.bg });
    return {
      wanted:{ character:String(s.character), mask, maskStyle:String(s.maskStyle || 'classic'), camMode,
        bg:String(s.bg), shownBg:shown.bg },
      shown:{ character:'ryo', mask:false, maskStyle:'classic', camMode:false, bg:shown.bg },
    };
  }
  /** false = nothing to return to (none kept, or the host chose another look meanwhile); null = keep waiting for the
   *  site; otherwise the settings to put back. */
  function resume(s, permitted) {
    const w = s && s.castWanted, id = wantedId(w);
    if (!id) return false;
    if (s.character !== 'ryo' || s.mask === true || (s.maskStyle || 'classic') !== 'classic' || s.camMode === true) return false;
    if (typeof permitted !== 'function' || permitted(id) !== true) return null;
    const back = { mask:w.mask, camMode:w.mask && w.camMode === true };
    if (w.mask) {
      back.maskStyle = id;
      if (typeof w.character === 'string' && (!reserved(w.character) || permitted(w.character) === true)) back.character = w.character;
    } else {
      back.character = id;
      if (typeof w.maskStyle === 'string' && (!reserved(w.maskStyle) || permitted(w.maskStyle) === true)) back.maskStyle = w.maskStyle;
    }
    // A venue the host changed during the pause stays as they left it.
    if (typeof w.bg === 'string' && s.bg === w.shownBg) back.bg = w.bg;
    return back;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { IDS, safeAvatar, fallback, park, resume, wantedId };
    return;
  }

  const listeners = new Set();
  const blank = Object.freeze(Object.fromEntries(IDS.map(id => [id,false])));
  let generation = 0, timer = null, wall = 0, mono = 0, current = blank;
  const remaining = () => Math.min(wall - Date.now(), mono - performance.now());
  const allows = id => current[id] === true && reserved(id) && remaining() > 0;
  const safe = m => safeAvatar(m,allows);
  function publish(files) {
    const before = current;
    current = root.RVHostFiles = files;
    if (!IDS.some(id => before[id] !== files[id])) return;
    const lost = IDS.filter(id => before[id] && !files[id]);
    for (const fn of listeners) {
      try { fn(files,lost); } catch { /* stale panels cannot delay revocation */ }
    }
  }
  function expire() {
    clearTimeout(timer);
    timer = null;
    wall = mono = 0;
    publish(blank);
  }
  function check() {
    if (!timer) return;
    clearTimeout(timer);
    const left = remaining();
    if (left <= 0) expire();
    else timer = setTimeout(check,Math.ceil(left));
  }
  function accept(session) {
    if (session?.t !== 'cast-session' || !Number.isSafeInteger(session.generation) ||
        session.generation < 1) { expire(); return; }
    // Duplicate delivery (first script, followed by the socket) cannot
    // extend the deadline. A newly connected socket starts a new sequence.
    if (session.generation <= generation) { check(); return; }
    generation = session.generation;
    const { files,ttlMs } = session;
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 150000 ||
        !files || typeof files !== 'object' || Array.isArray(files) ||
        IDS.some(id => typeof files[id] !== 'boolean') || !IDS.some(id => files[id])) {
      expire(); return;
    }
    wall = Date.now() + ttlMs;
    mono = performance.now() + ttlMs;
    clearTimeout(timer);
    timer = setTimeout(check,ttlMs);
    publish(Object.freeze(Object.fromEntries(IDS.map(id => [id,files[id]]))));
  }
  root.RVCast = Object.freeze({
    ids:IDS, masks, reserved, allows, safe, fallback, accept, park, resume, wantedId,
    drop() { generation = 0; expire(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  });
  accept(root.RVCastSession);
  root.addEventListener('pageshow',check);
  document.addEventListener('visibilitychange',check);
})(globalThis);
