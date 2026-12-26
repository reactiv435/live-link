'use strict';
// 2.6.0 PHONE LINK: where adb (Android's phone tool) is on this computer. Electron-free: main.js hands it the folders.
//
// Windows: LIVE Link carries its own adb (resources/adb/win32-x64: adb.exe + its two DLLs, from Google's
// platform-tools, scripts/fetch-adb.js), so a host needs nothing else. A Mac build carries none yet: the usual places
// a Mac's adb lives (Homebrew, Android Studio) are tried. The first file that exists wins; none = the bundled place,
// so the Phone camera card says "The phone tool (adb) is not on this computer" instead of failing in the dark.
//
// Nothing here runs adb: it only looks at files. And adb itself only ever runs when the host switches "Use phone" on.
const fs = require('fs');
const path = require('path');

/**
 * opts: platform, arch, resourcesPath (packaged: process.resourcesPath), devRoot (the repo, unpackaged), packaged,
 *       home, localAppData, exists(file) (for tests)
 * -> { path, bundled, candidates }
 */
function findAdb(opts = {}) {
  const platform = opts.platform || process.platform;
  const arch = opts.arch || process.arch;
  const exists = opts.exists || ((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } });
  const exe = platform === 'win32' ? 'adb.exe' : 'adb';
  const base = opts.packaged ? path.join(opts.resourcesPath || '', 'adb') : path.join(opts.devRoot || path.join(__dirname, '..', '..'), 'vendor', 'adb');
  const bundled = path.join(base, (platform === 'win32' ? 'win32-x64' : platform + '-' + arch), exe);
  const out = [bundled];
  if (platform === 'win32') {
    if (opts.localAppData) out.push(path.join(opts.localAppData, 'Android', 'Sdk', 'platform-tools', exe));
  } else if (platform === 'darwin') {
    out.push('/opt/homebrew/bin/adb', '/usr/local/bin/adb');
    if (opts.home) out.push(path.join(opts.home, 'Library', 'Android', 'sdk', 'platform-tools', 'adb'));
  } else {
    out.push('/usr/bin/adb', '/usr/local/bin/adb');
  }
  const hit = out.find((f) => exists(f));
  return { path: hit || bundled, bundled: hit === bundled, candidates: out };
}

module.exports = { findAdb };
