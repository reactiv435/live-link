'use strict';
// The INSTALLED app (the download on the site). It is the same show build that "Open Show 3.1" starts from a folder; the
// launcher's switches are set here instead. Nothing outside the app can change them: every LIVE_LINK_ and VTUBER_ setting that
// happens to be on the computer is dropped first (no test profile, no other site address, no preview).
const SWITCHES = Object.freeze({
  LIVE_LINK_SHOW_31: '1',
  LIVE_LINK_SHOW_31_ATTENDANCE: '1',   // Mochis for linked viewers, real XP
  LIVE_LINK_SHOW_31_LOOKS: '1',
  LIVE_LINK_SHOW_31_RECORD: '1',       // allowed; each host's own switch still decides
  LIVE_LINK_SHOW_31_MELANIE3D: '0',
});
function applyInstalled(env) {
  for (const k of Object.keys(env)) if (/^(?:LIVE_LINK_|VTUBER_)/i.test(k)) delete env[k];
  return Object.assign(env, SWITCHES);
}
// A host who switched recording off in an older LIVE Link keeps it off. Asked once, before the recorder is made.
function keepOldChoices(store) {
  if (store.get('show31DirectRecording') === undefined && store.get('recordEnabled') === false) store.set('show31DirectRecording', false);
}
module.exports = { SWITCHES, applyInstalled, keepOldChoices };
