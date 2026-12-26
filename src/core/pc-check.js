'use strict';
// "Check my show", the PC line. Runs only when the host presses the key: it asks Windows once for its own counters and names
// the program that uses the drives or the processor most. Program names only; no window titles, folders or people. Nothing is
// sent, stopped or changed.
const { execFile } = require('child_process');
const os = require('os');
// Two looks at the process list, about a second apart (3 s on the show PC). Windows' ready-made drive counters took 80 s there.
const SCRIPT = "$ErrorActionPreference='Stop';" +
  "function Look{Get-CimInstance Win32_Process -Property Name,ProcessId,KernelModeTime,UserModeTime,ReadTransferCount,WriteTransferCount};" +
  "$o=@{};$t=[Diagnostics.Stopwatch]::StartNew();foreach($x in Look){$o[[int]$x.ProcessId]=$x};$m=$t.Elapsed.TotalSeconds;Start-Sleep -Milliseconds 900;" +
  "$l=Look;$s=$t.Elapsed.TotalSeconds-$m;$r=foreach($x in $l){$b=$o[[int]$x.ProcessId];if($b -and $b.Name -eq $x.Name -and $x.ProcessId -ne 0){" +
  "$c=($x.KernelModeTime+$x.UserModeTime-$b.KernelModeTime-$b.UserModeTime)/1e5/$s;$i=($x.ReadTransferCount+$x.WriteTransferCount-$b.ReadTransferCount-$b.WriteTransferCount)/$s;" +
  "if($c -gt 0.5 -or $i -gt 100000){@{Name=$x.Name;IDProcess=$x.ProcessId;PercentProcessorTime=[math]::Round($c,1);IODataBytesPersec=[math]::Round($i)}}}};" +
  '@{p=@($r)}|ConvertTo-Json -Compress -Depth 3';
const NAMES = { backgrounddownload: 'Visual Studio updates', setup: 'an installer', msiexec: 'a program install', tiworker: 'Windows Update', trustedinstaller: 'Windows Update', msmpeng: 'the Windows virus scan',
  mpdefendercoreservice: 'the Windows virus scan', searchindexer: 'Windows search', searchprotocolhost: 'Windows search', onedrive: 'OneDrive', chrome: 'Chrome', msedge: 'Edge', msedgewebview2: 'Edge', firefox: 'Firefox', discord: 'Discord', steam: 'Steam',
  steamservice: 'Steam', epicgameslauncher: 'the Epic Games launcher', unrealeditor: 'Unreal', blender: 'Blender', resolve: 'DaVinci Resolve', claude: 'Claude', node: 'a developer tool', dropbox: 'Dropbox', googledrivefs: 'Google Drive', memcompression: '', system: 'Windows', svchost: 'Windows', wmiprvse: '', powershell: '', conhost: '' };
const clean = (n) => String(n || '').replace(/#\d+$/, '').replace(/\.exe$/i, '').slice(0, 40);
/** raw counters -> { cpu, memFree, hog: {name, why, mb, cpu} | null }. `mine` = process ids of LIVE Link itself. */
function judge(raw, { cpus = os.cpus().length, memFree = os.freemem(), mine = [] } = {}) {
  const own = new Set(mine), group = new Map();
  let cpu = 0;
  for (const r of Array.isArray(raw?.p) ? raw.p : []) {
    const share = Math.max(0, Number(r.PercentProcessorTime) || 0) / Math.max(1, cpus), io = Math.max(0, Number(r.IODataBytesPersec) || 0) / 1048576, key = clean(r.Name).toLowerCase();
    cpu += share;
    if (own.has(Number(r.IDProcess)) || /^(obs64|obs)$/.test(key)) continue;          // the show itself
    const name = key in NAMES ? NAMES[key] : clean(r.Name).replace(/[^\w .&+-]/g, '');
    if (!name) continue;
    const g = group.get(name) || { name, cpu: 0, mb: 0 }; g.cpu += share; g.mb += io; group.set(name, g);
  }
  const all = [...group.values()], io = all.slice().sort((a, b) => b.mb - a.mb)[0], pro = all.slice().sort((a, b) => b.cpu - a.cpu)[0];
  const hog = io && (io.mb >= 10) ? { ...io, why: 'drive' } : pro && pro.cpu >= 20 ? { ...pro, why: 'cpu' } : null;
  return { cpu: Math.min(100, Math.round(cpu)), memFree: Math.round(memFree / 1048576),  hog: hog && { name: hog.name, why: hog.why, mb: Math.round(hog.mb), cpu: Math.round(hog.cpu) } };
}
function createPcCheck({ run = execFile, mine = () => [process.pid], now = Date.now } = {}) {
  let going = null, last = null, at = -Infinity;
  return function check() {
    if (last && now() - at < 4000) return Promise.resolve(last);
    going = going || new Promise(resolve => {
      run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 20000, maxBuffer: 4_000_000 }, (err, out) => {
        let v = null; if (!err) try { v = judge(JSON.parse(String(out)), { mine: mine() }); } catch { v = null; }
        going = null; last = v; at = now(); resolve(v);
      });
    });
    return going;
  };
}
module.exports = { createPcCheck, judge, SCRIPT };
