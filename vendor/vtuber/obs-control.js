// OBS SCENES FROM THE BOARD (Dec 10): listing the host's OBS scenes and switching the scene on air, for the show board.
// Node only. It adds NO connection of its own: every request goes over the one link the one-click VTuber already holds
// (obs-link.js, the same login, the same retry), and only while the host has switched "OBS control" on.
//   - The switch is OFF until the host turns it on in LIVE Link (Settings, "OBS control"). LIVE Link keeps the choice
//     and writes it to ONE small file in the VTuber's data folder (obs-control.json: { "on": true }). This module only
//     READS that file, each time it is asked, so a flip in LIVE Link counts at once and a page can never switch it on.
//     No file, an unreadable file, or anything but on === true = OFF. The desktop-shortcut VTuber has no such file: OFF.
//   - Nothing here switches a scene by itself: switchScene runs only when the board's page asks (his click, or a board
//     Scene he saved with an OBS scene in it).
//   - A scene is switched only by a name OBS itself just listed (never a made-up one), with obs-websocket v5's
//     GetSceneList and SetCurrentProgramScene.
'use strict';
const fs = require('fs');

const FILE = 'obs-control.json';
const MAX_NAME = 256;

/** is OBS control switched on? `file` = the data folder's obs-control.json ('' or missing = off) */
function controlOn(file) {
  if (!file) return false;
  try {
    let text = fs.readFileSync(file, 'utf8');
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    const j = JSON.parse(text);
    return !!j && typeof j === 'object' && j.on === true;
  } catch { return false; }
}

/** LIVE Link's side: keep the host's choice in the data folder (written whole, then swapped in). Returns what is kept. */
function writeControl(file, on) {
  const body = JSON.stringify({ on: on === true });
  fs.writeFileSync(file + '.tmp', body);
  fs.renameSync(file + '.tmp', file);
  return on === true;
}

/**
 * OBS's scenes as its Scenes list shows them (top first), and the one on air: { program, scenes: [name] }.
 * obs-websocket answers bottom first with a sceneIndex; groups are not in this list.
 */
async function listScenes(link) {
  const r = await link.call('GetSceneList');
  const rows = (Array.isArray(r.scenes) ? r.scenes : []).filter((s) => s && typeof s.sceneName === 'string' && s.sceneName);
  const indexed = rows.every((s) => Number.isFinite(Number(s.sceneIndex)));
  const ordered = indexed ? rows.slice().sort((a, b) => Number(b.sceneIndex) - Number(a.sceneIndex)) : rows.slice().reverse();
  return { program: typeof r.currentProgramSceneName === 'string' ? r.currentProgramSceneName : '', scenes: ordered.map((s) => s.sceneName) };
}

class ControlError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

/**
 * Put `name` on air. Throws ControlError: 'bad-name' (not a name), 'no-scene' (OBS has no scene of that name now).
 * An OBS refusal comes through as obs-link's own error. Returns { program, was, changed }.
 */
async function switchScene(link, name) {
  if (typeof name !== 'string' || !name || name.length > MAX_NAME) throw new ControlError('not a scene name', 'bad-name');
  const now = await listScenes(link);
  if (!now.scenes.includes(name)) throw new ControlError('OBS has no scene of that name', 'no-scene');
  if (now.program === name) return { program: name, was: name, changed: false };
  await link.call('SetCurrentProgramScene', { sceneName: name });
  return { program: name, was: now.program, changed: true };
}

module.exports = { FILE, MAX_NAME, controlOn, writeControl, listScenes, switchScene, ControlError };
