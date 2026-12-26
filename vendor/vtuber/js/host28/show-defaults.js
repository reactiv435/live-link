// The individual show controls already provide defaults when no setting exists.
// Preserve prior choices on upgrade, including mutes and tracker preferences.
// Keep the flag so a rollback does not overwrite those choices.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.RVShowDefaults = api; try { api.result = api.migrate(root.localStorage); } catch (e) { /* storage blocked: defaults apply */ } }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const FLAG = 'rv31Defaults1';
  const STEPS = Object.freeze([]);
  /** run the migration once on a Storage-like object. -> { ran, changed: [labels] } */
  function migrate(s) {
    if (!s || typeof s.getItem !== 'function') return { ran: false, changed: [] };
    if (s.getItem(FLAG) === '1') return { ran: false, changed: [] };
    const changed = [];
    s.setItem(FLAG, '1');
    return { ran: true, changed };
  }
  return Object.freeze({ FLAG, STEPS, migrate });
});
