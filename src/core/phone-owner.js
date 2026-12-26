'use strict';
// Show 3.1 and the installed client forward different local ports to the
// same tracker. Process presence alone does not imply the tracker is in use.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const EXE = 'ReactivVibe LIVE Link.exe';
function regularRunning() {
  return new Promise(resolve => {
    const tasklist = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tasklist.exe');
    execFile(tasklist, ['/FI','IMAGENAME eq ' + EXE,'/FO','CSV','/NH'],
      {windowsHide:true, timeout:1400, maxBuffer:65536}, (err, out) =>
        resolve(!err && out.split(/\r?\n/).some(row => row.toLowerCase().startsWith('"' + EXE.toLowerCase() + '",'))));
  });
}
// tasklist is a new program each time; a phone that keeps dropping would start it at every drop.
function rarely(look, every = 30000, now = Date.now) {
  let last = null, at = -Infinity;
  return () => { if (now() - at >= every) { at = now(); last = look(); } return last; };
}
async function helloTimes(appData) {
  const file = path.join(appData,'ReactivVibe LIVE Link','logs','live-link.log');
  const st = await fs.lstat(file);
  if (!st.isFile() || !st.size) return [];
  const f = await fs.open(file, 'r');
  try {
    const size = Math.min(st.size, 32768);
    const {buffer, bytesRead} = await f.read(Buffer.alloc(size), 0, size, st.size-size);
    // Extract timestamps only. Never return, print or retain log lines.
    const times = [];
    for (const m of buffer.toString('utf8',0,bytesRead).matchAll(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z) INFO Phone: connected \(/gm)) {
      times.push(Date.parse(m[1]));
    }
    return times;
  } finally { await f.close(); }
}
function watchPhoneOwner({phone,appData,pause,now=Date.now,running=rarely(regularRunning),times=helloTimes}) {
  let recent = [], revision = 0, seen = phone.total.reconnects;
  phone.on('state', state => {
    if (!state.on) { revision++; recent=[]; seen=state.total.reconnects; return; }
  });
  phone.on('tracking-loss', () => {
    if (!phone.on_ || phone.total.reconnects === seen) return;
    seen=phone.total.reconnects;
    const loss=now(), ticket=++revision;
    recent=recent.filter(t=>loss>t && loss-t<=30000).slice(-2);
    recent.push(loss);
    if (recent.length<3 || phone.c.t.state!=='off') return;
    const sample=recent.slice();
    // The other application's HELLO may be logged just after our close.
    (async()=>{
      if (!await running() || revision!==ticket) return;
      const stamps=await times(appData);
      if (revision!==ticket || !phone.on_ || phone.c.t.state!=='off' ||
          phone.total.reconnects!==seen || now()-loss>1800) return;
      // Three distinct handshakes, each within 150 ms of a distinct loss.
      const unmatched=new Set(stamps);
      for (const t of sample) {
        const hit=[...unmatched].find(at=>Math.abs(at-t)<=150);
        if (hit===undefined) return;
        unmatched.delete(hit);
      }
      pause();
    })().catch(()=>{}); // Evidence unavailable. Keep ordinary backoff.
  });
}
module.exports={watchPhoneOwner,helloTimes,rarely};
