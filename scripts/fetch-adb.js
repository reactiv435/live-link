'use strict';
// 2.6.0 PHONE LINK: the adb LIVE Link carries on Windows (vendor/adb/win32-x64 -> resources/adb/win32-x64), so a host's
// phone works with nothing else installed. adb is Android's own phone tool (Google's platform-tools; built from the
// Android Open Source Project, Apache License 2.0: ADB-NOTICE.txt beside it is Google's NOTICE file, unchanged).
//
//   node scripts/fetch-adb.js --from <a platform-tools folder>   copies adb.exe + its two DLLs + NOTICE, pins them by hash
//   node scripts/fetch-adb.js --check                            the copy matches its pin (npm run dist runs this)
//
// The copy is committed (like vendor/vtuber), so a clean clone builds the same installer with no download.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const OUT = path.join(root, 'vendor', 'adb', 'win32-x64');
const PIN = path.join(OUT, 'ADB_PIN.json');
const FILES = { 'adb.exe': 'adb.exe', 'AdbWinApi.dll': 'AdbWinApi.dll', 'AdbWinUsbApi.dll': 'AdbWinUsbApi.dll', 'NOTICE.txt': 'ADB-NOTICE.txt' };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function check(out = OUT) {
  let pin;
  try { pin = JSON.parse(fs.readFileSync(path.join(out, 'ADB_PIN.json'), 'utf8')); } catch { return ['vendor/adb/win32-x64/ADB_PIN.json is missing: run scripts/fetch-adb.js --from <platform-tools>']; }
  const problems = [];
  const want = new Set(Object.values(FILES));
  for (const f of want) {
    let buf = null;
    try { buf = fs.readFileSync(path.join(out, f)); } catch { problems.push(f + ': missing'); continue; }
    if (sha(buf) !== (pin.files || {})[f]) problems.push(f + ': differs from its pin');
  }
  for (const f of fs.readdirSync(out)) if (f !== 'ADB_PIN.json' && !want.has(f)) problems.push(f + ': not in the pin');
  return problems;
}

function copy(from, out = OUT) {
  let revision = '';
  try { revision = (/Pkg\.Revision=(\S+)/.exec(fs.readFileSync(path.join(from, 'source.properties'), 'utf8')) || [])[1] || ''; } catch { revision = ''; }
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const pin = { about: 'Written by scripts/fetch-adb.js. Google platform-tools adb for Windows, unchanged (Apache-2.0, ADB-NOTICE.txt).', platformTools: revision, files: {} };
  for (const [src, dest] of Object.entries(FILES)) {
    const buf = fs.readFileSync(path.join(from, src));
    fs.writeFileSync(path.join(out, dest), buf);
    pin.files[dest] = sha(buf);
  }
  fs.writeFileSync(path.join(out, 'ADB_PIN.json'), JSON.stringify(pin, null, 1) + '\n');
  return pin;
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.includes('--check')) {
    const p = check();
    if (p.length) { console.error('vendor/adb: ' + p.join('\n')); process.exit(1); }
    const pin = JSON.parse(fs.readFileSync(PIN, 'utf8'));
    console.log('vendor/adb/win32-x64 matches its pin (platform-tools ' + (pin.platformTools || '?') + ')');
    process.exit(0);
  }
  const k = argv.indexOf('--from');
  if (k < 0 || !argv[k + 1]) { console.error('node scripts/fetch-adb.js --from <platform-tools folder> | --check'); process.exit(2); }
  const pin = copy(path.resolve(argv[k + 1]));
  console.log('vendor/adb/win32-x64 = platform-tools ' + (pin.platformTools || '?') + ': ' + Object.keys(pin.files).join(', '));
}

module.exports = { check, copy, FILES, OUT };
