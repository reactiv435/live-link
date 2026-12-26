// V9 GALAXY: THE HOST. It owns the galaxy's forms (galaxy-state.js), how it moves under his hands (galaxy-control.js)
// and what the music does to it (galaxy-music.js), takes his keys and the Galaxy card's switches, and gives the hands
// layer (mask-hands.js) the galaxy to draw each frame (F.galaxy, read by fx-galaxy.js). Pure UMD, no DOM, no drawing,
// no clock of its own (every call is given the time).
//
//   const gx = VTGalaxy.create({ hands: hx });       // hx (optional): the hands layer, VTMaskHands.create() (or a mask-live's handsHost)
//   gx.key('galaxy' | 'blackhole' | 'supernova', t)  -> true if it was taken (as his key: src 'key')
//   gx.event(ev, t)                                  // a LIVE event (mask-wire.js cleanEvent): gifts, likes, follows, chat -> true if it did something
//   gx.vote(result, t)                               // a chat vote's winner: { form } and / or { palette } -> true if it did something
//   gx.setOptions({ on, palette, chat, face })       // the Galaxy card (js/logic.js cleanGalaxy); each field only when it is valid
//   const g = gx.frame(t, dt, s, u, au)              // s: the gesture reader's step(); u: its control(); au: { kickNow, ... }
//   g = F.galaxy = { state, ctl, music, palette, extras, face }    // face: how much of the Mask is drawn now (0..1, the face button)
//   gx.state() -> { form, phase, x, y, r, held, flying }
//   gx.wants() -> true while it needs his hands (switched on, or still out / fading)
//   gx.last() -> { t, g, s, au } | null: the last frame() (its time, what it gave, the reader's step and the music it was given):
//                camera mode's drawing of it (js/v9/galaxy-cam.js) reads this
//
// The keys:
//   galaxy     calls it up (as a galaxy) when it is not out; sends it away when it is (whatever form it has).
//              (SHOW FIX 1: ALWAYS. If a change is going on when he presses, the press waits and the galaxy leaves the moment
//              the change lands; state().leaving says so. Only a bounce within 0.35 s of the press that called it up is dropped.)
//   blackhole  crushes it into a black hole; pressed again while it is one, back to the galaxy.
//   supernova  the supernova (it re-forms into the galaxy by itself).
// Only while it is out for the last two. A key that comes while a change is going on does nothing (galaxy-state.js: a
// mashed key does nothing twice); form changes keep their cooldown (his spawn and dismiss never wait for it).
// The face button: 'shown' (the Mask as it is), 'dim' (lowered, 30 %), 'hidden' (not drawn at all, the galaxy alone,
// like the Visualizer). Only while the galaxy is out; it eases there and back in about half a second.
// Switched off (on: false) while it is out: it is sent away, and the key does nothing until it is on again.
// Chat plays with it (the card's chat switch, on by default), only while it is out (fix 1, I2: the coordinator's rulings):
//   - a gift flashes it; worth VIEW.nova coins (1,000) or more: a supernova; VIEW.mega (5,000) or more: a bigger one;
//   - likes make it sparkle, a follow or a share is a small flash;
//   - COMMANDS, at the start of a comment, and nothing else in a comment: !boom (a supernova), !red / !gold / !white (its
//     colour: the brand's colours only; no blue, no purple). Plain words do nothing.
//   - one chat action per viewer per VIEW.viewer s (30), on top of VIEW.form s (12) between form changes and VIEW.colour s
//     (3) between colours for all of chat (galaxy-state.js's own cooldown as well);
//   - HE STAYS IN CHARGE: nothing from chat while he holds it (ctl.held: a grab, or both hands round it) or while it flies
//     from his throw; chat and gifts never change the form of a black hole (chat cannot make one: every black hole is
//     his). A PAID supernova that comes then waits (VIEW.owed s at most) and goes off when his galaxy is free again.
// Viewers never call it up or send it away. A colour chat picked lasts until the galaxy is sent away or he picks one.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTGalaxy = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const KEYS = ['galaxy', 'blackhole', 'supernova'];
  const PALETTES = ['particle', 'crimson', 'gold', 'white'];   // gold and white: chat's two other brand-safe picks (fix 1, I2); the card still offers two (js/logic cleanGalaxy)
  const FACE_K = { shown: 1, dim: 0.3, hidden: 0 };
  const DEFAULTS = Object.freeze({ on: true, palette: 'particle', chat: true, face: 'shown' });
  const BOUNCE = 0.35;                           // s after the press that called it up in which a second press is a bounce (SHOW FIX 1)
  const FACE_EASE = 0.2;                         // s: the face button's fade (a time constant)
  // viewers: s between their form changes / colours (all of chat); s between one viewer's actions; coins for a supernova / a bigger one
  // (its size); s a paid supernova waits for him; the pulses' fades (s); how many viewers' turns are remembered
  const VIEW = { form: 12, colour: 3, viewer: 30, nova: 1000, mega: 5000, megaSize: 1.5, owed: 20, flashTau: 0.35, sparkleTau: 0.8, list: 500 };
  const COMMAND = /^\s*!([a-z]+)(?![a-z0-9_])/i;                     // the command is the first thing in the comment
  const COMMANDS = { boom: { form: 'supernova' }, red: { palette: 'crimson' }, gold: { palette: 'gold' }, white: { palette: 'white' } };
  const NONE = { aspect: 0.5625, hands: [], events: [] };
  const need = (name, file) => root[name] || (typeof require === 'function' ? require('./' + file) : null);

  function create({ hands = null } = {}) {
    const GS = need('VTGalaxyState', 'galaxy-state.js'), GC = need('VTGalaxyControl', 'galaxy-control.js'), GM = root.VTGalaxyMusic || null;
    if (!GS || !GC) throw new Error('galaxy: galaxy-state.js and galaxy-control.js must be loaded first');
    const gs = GS.create(), gc = GC.create(), gm = GM ? GM.create() : null;
    const O = { ...DEFAULTS };
    const st = { form: 'none', phase: 'none', T: 0, faceK: 1, ctl: null, off: false, votePal: '', last: null, fl: 0, sp: 0, viewForm: -1e9, viewCol: -1e9, failed: null, owed: null, big: 1, bigTill: -1e9, leave: false, calledAt: -1e9 };
    const turns = new Map();                       // a viewer -> when their last chat action was

    function ask(form, src, t) {
      const ok = gs.request({ form, src }, t);
      if (ok && form !== 'dismiss') st.form = form;      // (what the next key sees, before the next frame)
      return ok;
    }
    /** (fix 1, C1) the hands layer says the galaxy threw: it is OFF (no key, no chat, it wants no hands) until he switches the Galaxy card off and on again */
    function fail(why) { reset(); st.failed = String(why || 'failed').slice(0, 240); }
    function key(name, t) {
      if (!KEYS.includes(name) || !Number.isFinite(t) || !O.on || st.failed) return false;
      const f = st.form;
      if (name === 'galaxy') {
        if (f === 'none') { const ok = ask('galaxy', 'key', t); if (ok) { st.leave = false; st.calledAt = t; } return ok; }
        // (SHOW FIX 1, Dec 4: "I have no way of turning it off it just gets stuck") the forms refuse every request while a change is
        // going on (the bloom, a black hole forming, a supernova: with his hands in the picture, most of the time), and his press
        // was dropped. Now a press that cannot be taken at once WAITS: frame() sends the galaxy away the moment the change lands,
        // before his hands can ask for anything else. A bounce right after the press that called it up still does nothing.
        if (t - st.calledAt < BOUNCE) return false;
        if (st.phase === 'out') return false;                          // (it is leaving already)
        if (!ask('dismiss', 'key', t)) st.leave = true;
        return true;
      }
      if (f === 'none') return false;                                  // black hole / supernova: only while it is out
      if (name === 'blackhole') return ask(f === 'blackhole' ? 'galaxy' : 'blackhole', 'key', t);
      return ask('supernova', 'key', t);
    }
    /** a chat poll's winner ({ form } and / or { palette }): only while chat may play with it and it is out */
    function vote(result, t) {
      if (!O.chat || st.failed || !result || typeof result !== 'object' || st.form === 'none' || !Number.isFinite(t)) return false;
      let did = false;
      if (KEYS.includes(result.form)) did = ask(result.form, 'vote', t) || did;
      if (PALETTES.includes(result.palette)) { st.votePal = result.palette; did = true; }
      return did;
    }
    /** he has it in his hands, or it is flying from his throw: chat waits */
    const his = () => !!(st.ctl && (st.ctl.held || st.ctl.flying));
    /** a viewer's name as one key ('' = no name: all of those share one turn) */
    const who = (ev) => (typeof ev.name === 'string' ? ev.name.trim().toLowerCase().slice(0, 64) : '');
    function turn(key, t) {
      if (turns.size >= VIEW.list) { for (const [k, at] of turns) if (t - at >= VIEW.viewer) turns.delete(k); }      // (the turns that are over)
      if (turns.size >= VIEW.list) { const first = turns.keys().next().value; turns.delete(first); }                  // (still full: the oldest goes)
      turns.delete(key); turns.set(key, t);
    }
    /** a LIVE event (mask-wire.js cleanEvent: { type, name, gift, coins, count, text }): only while chat may play and it is out */
    function event(ev, t) {
      if (!O.chat || !O.on || st.failed || !ev || typeof ev !== 'object' || !Number.isFinite(t) || st.form === 'none' || st.phase === 'out') return false;
      const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
      const held = his();
      if (ev.type === 'gift') {
        const coins = n(ev.coins, 0) * Math.max(1, Math.min(9999, n(ev.count, 1)));
        if (!(coins > 0) && !(typeof ev.gift === 'string' && ev.gift)) return false;
        const size = coins >= VIEW.mega ? VIEW.megaSize : 1;
        if (coins >= VIEW.nova) {
          // a paid supernova: now if his galaxy is free; else it waits for him (the biggest one that is waiting)
          if (!held && st.form === 'galaxy' && t - st.viewForm >= VIEW.form && nova(size, 'gift', t)) { st.fl = Math.max(st.fl, 1); return true; }
          if (!st.owed || size >= st.owed.size) st.owed = { size, till: t + VIEW.owed };
          if (!held) st.fl = Math.max(st.fl, 1);
          return true;
        }
        if (held) return false;                                                           // (his hands are on it: not even a flash)
        st.fl = Math.max(st.fl, Math.min(1, 0.72 + 0.1 * Math.log10(1 + coins)));
        return true;
      }
      if (held) return false;
      if (ev.type === 'like') { st.sp = Math.min(0.95, Math.max(st.sp, 0.3 + 0.05 * Math.min(10, n(ev.count, 1)))); return true; }
      if (ev.type === 'follow' || ev.type === 'share') { st.fl = Math.max(st.fl, 0.5); return true; }
      if (ev.type !== 'comment' || typeof ev.text !== 'string' || !ev.text) return false;
      const m = COMMAND.exec(ev.text.slice(0, 150)), cmd = m && Object.prototype.hasOwnProperty.call(COMMANDS, m[1].toLowerCase()) ? COMMANDS[m[1].toLowerCase()] : null;
      if (!cmd) return false;
      const key = who(ev), last = turns.get(key);
      if (last !== undefined && t - last < VIEW.viewer) return false;                     // (this viewer has had their turn)
      if (cmd.form) {
        if (st.form !== 'galaxy' || t - st.viewForm < VIEW.form || !nova(1, 'chat', t)) return false;      // (never out of his black hole)
      } else {
        if (t - st.viewCol < VIEW.colour) return false;
        st.votePal = cmd.palette; st.viewCol = t;
      }
      turn(key, t);
      return true;
    }
    /** a viewer's supernova (size 1, or a 5,000 coin gift's bigger one) */
    function nova(size, src, t) {
      if (!ask('supernova', src, t)) return false;
      st.viewForm = t; st.big = size; st.bigTill = t + 6;
      return true;
    }
    function setOptions(o) {
      if (!o || typeof o !== 'object') return;
      if (typeof o.on === 'boolean') { if (o.on && !O.on) st.failed = null; O.on = o.on; st.off = !o.on && st.form !== 'none'; if (!o.on) st.leave = false; }      // (off and on again: a galaxy that failed is tried again)
      if (PALETTES.includes(o.palette)) { O.palette = o.palette; st.votePal = ''; }
      if (typeof o.chat === 'boolean') O.chat = o.chat;
      if (Object.prototype.hasOwnProperty.call(FACE_K, o.face)) O.face = o.face;
    }

    function frame(t, dt, s, u, au) {
      st.T = t;
      if (st.off) { if (st.form === 'none' || st.phase === 'out') st.off = false; else if (gs.request({ form: 'dismiss', src: 'key' }, t)) st.off = false; }
      if (st.leave) { if (st.form === 'none' || st.phase === 'out') st.leave = false; else if (gs.request({ form: 'dismiss', src: 'key' }, t)) st.leave = false; }      // (SHOW FIX 1: his waiting press)
      const snap = s || NONE;
      const state = gs.step(t, dt, snap, au || undefined);
      st.form = state.form; st.phase = state.phase;
      if (st.form === 'none') st.votePal = '';
      const ctl = gc.step(t, dt, snap, u || null, state.form);
      st.ctl = ctl;
      // a paid supernova that waited for him: once his galaxy is free again (not held, not his black hole), or it is dropped
      if (st.owed) {
        if (t > st.owed.till || st.form === 'none' || !O.chat) st.owed = null;
        else if (st.form === 'galaxy' && st.phase === 'hold' && !his() && t - st.viewForm >= VIEW.form && nova(st.owed.size, 'gift', t)) { st.owed = null; st.fl = Math.max(st.fl, 1); }
      }
      if (st.big !== 1 && (t > st.bigTill || (st.form !== 'supernova' && t > st.viewForm + 0.5))) st.big = 1;
      let music = gm ? gm.step(t, dt, au || null) : null;
      // the viewers' pulses (event()): a gift's flash, the likes' sparkle, laid over what the music says
      const ddt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      if (st.fl > 0 || st.sp > 0) {
        if (music) music = { ...music, flash: Math.max(music.flash || 0, st.fl), sparkle: Math.max(music.sparkle || 0, st.sp) };
        st.fl *= Math.exp(-ddt / VIEW.flashTau); st.sp *= Math.exp(-ddt / VIEW.sparkleTau);
        if (st.fl < 0.005) st.fl = 0; if (st.sp < 0.005) st.sp = 0;
      }
      if (st.form === 'none') { st.fl = 0; st.sp = 0; }
      const want = st.form !== 'none' ? FACE_K[O.face] : 1;
      st.faceK += (want - st.faceK) * (1 - Math.exp(-Math.max(0, dt) / FACE_EASE));
      if (Math.abs(want - st.faceK) < 0.002) st.faceK = want;
      const g = { state, ctl, music, palette: st.votePal || O.palette, extras: null, face: st.faceK, nova: st.big };      // (nova: the size of a viewer's supernova, 1 = the plain one)
      st.last = { t, g, s: snap, au: au || null };
      return g;
    }
    function state() {
      const c = st.ctl;
      return { form: st.form, phase: st.phase, x: c ? c.x : 0.5, y: c ? c.y : 0.6, r: c ? c.r : 0, held: !!(c && c.held), flying: !!(c && c.flying), ...(st.leave || st.off ? { leaving: true } : null), ...(st.failed ? { failed: st.failed } : null) };
    }
    function reset() { gs.reset(); gc.reset(); if (gm && gm.reset) gm.reset(); st.form = 'none'; st.phase = 'none'; st.faceK = 1; st.ctl = null; st.off = false; st.votePal = ''; st.last = null; st.fl = 0; st.sp = 0; st.viewForm = -1e9; st.leave = false; st.calledAt = -1e9; st.viewCol = -1e9; st.failed = null; st.owed = null; st.big = 1; st.bigTill = -1e9; turns.clear(); }
    const gx = {
      key, event, vote, setOptions, frame, state, fail,
      wants: () => !st.failed && (O.on || st.form !== 'none' || st.faceK < 0.999),
      faceK: () => st.faceK,
      last: () => st.last,
      viewers: () => turns.size,
      options: () => ({ ...O }),
      reset,
    };
    if (hands && typeof hands.setHost === 'function') hands.setHost(gx);
    return gx;
  }
  return { create, KEYS, PALETTES, FACE_K, DEFAULTS, VIEW };
});
