'use strict';
// The only bridge between the window and the app. The page gets these functions and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('liveLink', {
  getState: () => ipcRenderer.invoke('getState'),
  getSettings: () => ipcRenderer.invoke('getSettings'),
  pair: (code) => ipcRenderer.invoke('pair', String(code || '')),
  unpair: () => ipcRenderer.invoke('unpair'),
  retry: () => ipcRenderer.invoke('retry'),
  setManualRoom: (text) => ipcRenderer.invoke('setManualRoom', String(text || '')),
  setSetting: (key, value) => ipcRenderer.invoke('setSetting', String(key), value),
  open: (which) => ipcRenderer.invoke('open', String(which)),
  onState: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('state', f); return () => ipcRenderer.removeListener('state', f); },
  // 2.0: recording + review clips
  getShow: () => ipcRenderer.invoke('show:get'),
  onShow: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('show', f); return () => ipcRenderer.removeListener('show', f); },
  getPreview: () => ipcRenderer.invoke('show:preview'),
  listRecordings: () => ipcRenderer.invoke('show:list'),
  openRecording: (dir) => ipcRenderer.invoke('show:open', dir ? String(dir) : ''),
  deleteRecording: (dir) => ipcRenderer.invoke('show:delete', String(dir || '')),
  makeClips: (dir) => ipcRenderer.invoke('show:makeClips', String(dir || '')),
  stopRecording: () => ipcRenderer.invoke('show:stop'),
  startRecording: () => ipcRenderer.invoke('show:start'),
  chooseRecordFolder: () => ipcRenderer.invoke('show:chooseFolder'),
  // 2.0.3: "Clip that" moments
  markMoment: () => ipcRenderer.invoke('show:mark'),
  openMoments: (dir) => ipcRenderer.invoke('show:openMoments', String(dir || '')),
  // 2.0.5: in-app updates + the full-show file
  getUpdater: () => ipcRenderer.invoke('updater:get'),
  onUpdater: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('updater', f); return () => ipcRenderer.removeListener('updater', f); },
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  retryUpdate: () => ipcRenderer.invoke('updater:retry'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  makeFullShow: (dir) => ipcRenderer.invoke('show:makeFullShow', String(dir || '')),
  openFullShow: (dir) => ipcRenderer.invoke('show:openFullShow', String(dir || '')),
  // 2.0.7: "Not recording" -> ask TikTok for the video again now
  retryRecording: () => ipcRenderer.invoke('show:retryStream'),
  // 2.0.8: TikTok sign-in for the recorder, and the back-up recording of the stream window
  tiktokSignIn: () => ipcRenderer.invoke('tiktok:signin'),
  tiktokSignOut: () => ipcRenderer.invoke('tiktok:signout'),
  tiktokStatus: () => ipcRenderer.invoke('tiktok:get'),
  onTikTok: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('tiktok', f); return () => ipcRenderer.removeListener('tiktok', f); },
  captureSources: () => ipcRenderer.invoke('capture:sources'),
  captureNow: () => ipcRenderer.invoke('show:captureNow'),
  // 2.1.0: an alert when something breaks during a LIVE, and the pre-show check before a scheduled show
  onAlert: (cb) => { const f = (_e, a) => cb(a); ipcRenderer.on('alert', f); return () => ipcRenderer.removeListener('alert', f); },
  onPreshow: (cb) => { const f = (_e, a) => cb(a); ipcRenderer.on('preshow', f); return () => ipcRenderer.removeListener('preshow', f); },
  // 2.2.0: the VTuber card (Ryo, Melanie, the Mask)
  getVtuber: () => ipcRenderer.invoke('vtuber:get'),
  openVtuber: () => ipcRenderer.invoke('vtuber:open'),
  closeVtuber: () => ipcRenderer.invoke('vtuber:close'),
  onVtuber: (cb) => { const f = (_e, c) => cb(c); ipcRenderer.on('vtuber', f); return () => ipcRenderer.removeListener('vtuber', f); },
  // PHONE LINK: the phone camera card
  getPhone: () => ipcRenderer.invoke('phone:get'),
  togglePhone: () => ipcRenderer.invoke('phone:toggle'),
  copyPhoneObs: () => ipcRenderer.invoke('phone:copy-obs'),
  onPhone: (cb) => { const f = (_e, c) => cb(c); ipcRenderer.on('phone', f); return () => ipcRenderer.removeListener('phone', f); },
  // V8: the puppet show keys on the VTuber card
  setPuppetKey: (id, key) => ipcRenderer.invoke('puppet:setKey', String(id), String(key)),
  setPuppetPreset: (which) => ipcRenderer.invoke('puppet:preset', String(which)),
  setPuppetKeysOn: (on) => ipcRenderer.invoke('puppet:setEnabled', !!on),
});
