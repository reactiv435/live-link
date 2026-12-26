'use strict';
// Show 3.1 on a Mac. OBS there has no "window_capture": it has "screen_capture", and names a window by a number that is new
// each time the app starts. This sits between LIVE Link's own picture code and OBS and translates exactly that, for LIVE
// Link's one picture window. Windows never loads it. It adds no new power: the same requests, the same own source only.
const fs = require('node:fs'), path = require('node:path');
const FILE = 'picture-window.json', HERE = 'window_capture', MAC = 'screen_capture';
const good = n => Number.isSafeInteger(n) && n > 0;
function windowId(sourceId) { const m = /^window:(\d+):/.exec(String(sourceId || '')), n = m ? Number(m[1]) : 0; return good(n) ? n : 0; }
function saveWindow(dir, sourceId) {
  const id = windowId(sourceId);
  if (!id) return false;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, FILE), JSON.stringify({ v: 1, id }));
  return true;
}
function readWindow(dir) { try { const r = JSON.parse(fs.readFileSync(path.join(dir, FILE), 'utf8')); return r?.v === 1 && good(r.id) ? r.id : 0; } catch { return 0; } }
const settingsFor = id => ({ type: 1, window: id, show_cursor: false, show_hidden_windows: true });
function createMacCall(call, { dir, names, id = () => readWindow(dir) }) {
  const kind = row => row?.inputKind === MAC ? { ...row, inputKind: HERE, ...(row.unversionedInputKind ? { unversionedInputKind: HERE } : {}) } : row;
  let own = null;                                                        // the input's number, learned from its exact name
  const note = rows => { const r = rows?.find(x => (x.inputName ?? x.sourceName) === names.input && x.inputKind === MAC); if (r) own = r.inputUuid || r.sourceUuid || own; };
  return async (request, data, ...rest) => {
    if (request === 'CreateInput' && data?.inputKind === HERE) {
      const now = id();
      if (data.inputName !== names.input || !now) throw Object.assign(new Error('picture'), { pictureReason: 'picture' });
      const made = await call(request, { ...data, inputKind: MAC, inputSettings: settingsFor(now) }, ...rest);
      own = made?.inputUuid || own;
      return made;
    }
    const reply = await call(request, data, ...rest);
    if (request === 'GetInputList' && Array.isArray(reply?.inputs)) { note(reply.inputs); return { ...reply, inputs: reply.inputs.map(kind) }; }
    if (request === 'GetSceneItemList' && Array.isArray(reply?.sceneItems)) { note(reply.sceneItems); return { ...reply, sceneItems: reply.sceneItems.map(kind) }; }
    if (request === 'GetInputPropertiesListPropertyItems' && data?.propertyName === 'window' && data.inputUuid === own) {
      const now = id();
      return { ...reply, propertyItems: (reply?.propertyItems || []).map(x => now && Number(x.itemValue) === now ? { ...x, itemValue: names.window } : x) };
    }
    if (request === 'GetInputSettings' && reply?.inputKind === MAC) {
      let s = reply.inputSettings || {};
      const now = id(), mine = !!own && data?.inputUuid === own;
      // The app was started again: its window has a new number. Only our own source, only that number.
      if (mine && now && s.type === 1 && Number(s.window) !== now) {
        await call('SetInputSettings', { inputUuid: own, inputSettings: { window: now }, overlay: true }, ...rest);
        s = { ...s, window: now };
      }
      const right = now && s.type === 1 && Number(s.window) === now;
      return { ...reply, inputKind: HERE, inputSettings: { window: right ? names.window : 'another window', method: 2, priority: 1,
        cursor: s.show_cursor === true, client_area: true, capture_audio: false } };
    }
    return reply;
  };
}
module.exports = { createMacCall, saveWindow, readWindow, windowId, FILE };
