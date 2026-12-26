// V9 SHOW BOARD, FINE CONTROLS (Dec 9, owner: "go in more in depth"): per-effect strength, size, speed and colour for his
// attacks (mouth missiles, hyper beam, swat, palm blast, face laser), the moves (goo, fire, melt, crack, eat) and the
// transforms between faces (scan line, embers, shatter, portal).
//
// One small store, the same on both pages:
//   - the VTuber window's board (js/v9-board.js) shows a slider per parameter, keeps them (localStorage 'vt-fx-tune') and
//     sends { t: 'v9-fxtune', tune } on the relay; server.js keeps the newest one (sticky) for a page that loads again;
//   - the avatar page (the OBS source) hears it here and the effects read VTFxTune.get(effect) while they draw.
// Every default is today's look: strength 1, size 1, speed 1, colour none (the effect's own). Until a slider moves,
// get() returns DEFAULT and nothing changes; isDefault(effect) lets a drawer skip its tuned path entirely.
// Values are clamped to each parameter's range; anything unknown is ignored (an old window, a typo: never an error).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else {
    root.VTFxTune = api;
    // the avatar page: hear the board's message (after every earlier listener; they still get each message first)
    const Boot = root.VTBoot;
    if (Boot && root.document && !/vtuber\.html/.test(String(root.location && root.location.pathname))) {
      const prev = Boot.onAny;
      Boot.onAny = (m) => {
        if (prev) prev(m);
        if (m && m.t === 'v9-fxtune') { try { api.apply(m.tune); } catch (e) { /* the effects keep today's look */ } }
      };
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const PARAMS = {
    strength: { label: 'Strength', min: 0, max: 2, step: 0.05, def: 1 },
    size: { label: 'Size', min: 0.5, max: 2, step: 0.05, def: 1 },
    speed: { label: 'Speed', min: 0.5, max: 2, step: 0.05, def: 1 },
    colour: { label: 'Colour', def: '' },
  };
  // group: where the sliders sit on the board (boss = the Boss page, moves = the Chat · Moves page, transform = the Show page)
  // params: what this effect has (colour only where the effect has a colour of its own to change)
  // range: a parameter's range when it differs (the mouth missiles must still land before the fight forgets their volley)
  const EFFECTS = [
    { id: 'missiles', label: 'Mouth missiles', group: 'boss', params: ['strength', 'size', 'speed', 'colour'], range: { speed: [0.85, 2] } },
    { id: 'hyper', label: 'Hyper beam', group: 'boss', params: ['strength', 'size', 'speed'], range: { size: [0.6, 1.5] } },
    { id: 'swat', label: 'Swat', group: 'boss', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'blast', label: 'Palm blast', group: 'boss', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'laser', label: 'Face laser', group: 'boss', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'goo', label: 'Goo', group: 'moves', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'fire', label: 'Fire', group: 'moves', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'melt', label: 'Melt', group: 'moves', params: ['strength', 'size', 'speed', 'colour'], range: { strength: [0, 1.3] } },
    { id: 'crack', label: 'Crack', group: 'moves', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'eat', label: 'Eat it', group: 'moves', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'scan', label: 'Scan line', group: 'transform', params: ['strength', 'speed', 'colour'] },
    { id: 'embers', label: 'Embers', group: 'transform', params: ['strength', 'size', 'speed', 'colour'] },
    { id: 'shatter', label: 'Shatter', group: 'transform', params: ['strength', 'speed', 'colour'] },
    { id: 'portal', label: 'Portal', group: 'transform', params: ['strength', 'size', 'speed', 'colour'] },
  ];
  const BY = new Map(EFFECTS.map((e) => [e.id, e]));
  const DEFAULT = Object.freeze({ strength: 1, size: 1, speed: 1, colour: '', rgb: null, def: true });
  const store = new Map();          // effect id -> a frozen { strength, size, speed, colour, rgb, def }
  let version = 0;

  const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
  const rgbOf = (s) => (isHex(s) ? [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255] : null);
  function rangeOf(id, p) { const e = BY.get(id), r = e && e.range && e.range[p]; return r || [PARAMS[p].min, PARAMS[p].max]; }
  /** one value made safe: a number in the parameter's range (else its default), a colour '#rrggbb' or '' */
  function clean(id, p, v) {
    if (p === 'colour') return isHex(v) ? v.toLowerCase() : '';
    const n = Number(v), r = rangeOf(id, p);
    if (!Number.isFinite(n)) return PARAMS[p].def;
    return Math.round(Math.min(r[1], Math.max(r[0], n)) * 1000) / 1000;
  }
  function make(id, o) {
    const e = BY.get(id), out = { strength: 1, size: 1, speed: 1, colour: '' };
    for (const p of e.params) if (o && o[p] !== undefined) out[p] = clean(id, p, o[p]);
    out.rgb = rgbOf(out.colour);
    out.def = out.strength === 1 && out.size === 1 && out.speed === 1 && !out.colour;
    return Object.freeze(out);
  }

  /** the effect's parameters now (DEFAULT, today's look, for an effect never moved or not known) */
  function get(id) { return store.get(id) || DEFAULT; }
  function isDefault(id) { return get(id).def; }
  /** one parameter of one effect; -> the stored value (clamped), or undefined for an effect / parameter it does not have */
  function set(id, p, v) {
    const e = BY.get(id); if (!e || !e.params.includes(p)) return undefined;
    const cur = Object.assign({}, get(id)); cur[p] = v; const T = make(id, cur);
    if (T.def) store.delete(id); else store.set(id, T); version++;
    return T[p];
  }
  /** a whole tune ({ effect: { param: value } }): replaces everything (an effect left out goes back to today's look) */
  function apply(tune) {
    store.clear();
    if (tune && typeof tune === 'object') for (const id of Object.keys(tune)) { if (!BY.has(id)) continue; const T = make(id, tune[id]); if (!T.def) store.set(id, T); }
    version++;
    return snapshot();
  }
  /** what differs from today's look, as plain data ({} = nothing moved): what the board saves and sends */
  function snapshot() {
    const out = {};
    for (const [id, T] of store) { const e = BY.get(id), o = {}; for (const p of e.params) if (T[p] !== (p === 'colour' ? '' : 1)) o[p] = T[p]; out[id] = o; }
    return out;
  }
  function reset(id) { if (id) store.delete(id); else store.clear(); version++; }

  // ---- helpers the drawers use (every one returns its input untouched while the effect is at today's look)
  /** a light's colour (any brightness): brightness x strength, and its hue pulled toward the chosen colour (its white-hot
   * core stays bright: the colour takes 75 % of the hue, the light keeps its own brightness) */
  function light(T, r, g, b) {
    const s = T.strength; r *= s; g *= s; b *= s;
    if (T.rgb) { const L = Math.max(r, g, b), c = T.rgb, k = 0.75; r = r + (L * c[0] - r) * k; g = g + (L * c[1] - g) * k; b = b + (L * c[2] - b) * k; }
    return [r, g, b];
  }
  /** a colour (0..1 rgb) replaced by the chosen one, at the same brightness; untouched without a colour */
  function tint(T, rgb) {
    if (!T.rgb || !rgb) return rgb;
    const L = Math.max(rgb[0], rgb[1], rgb[2]) || 1, M = Math.max(T.rgb[0], T.rgb[1], T.rgb[2]) || 1;
    return [T.rgb[0] / M * L, T.rgb[1] / M * L, T.rgb[2] / M * L];
  }

  return { EFFECTS, PARAMS, DEFAULT, get, isDefault, set, apply, snapshot, reset, clean, rangeOf, light, tint, version: () => version, MSG: 'v9-fxtune', KEY: 'vt-fx-tune' };
});
