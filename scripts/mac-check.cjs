'use strict';
// GitHub's Mac opens the finished app and starts the Show 3.1 server inside it, the way the app does after pairing, with
// throwaway keys, an empty data folder and no site: does the desk load, does the picture page load, is the camera asked for.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const EXE = process.argv[2], APP = path.dirname(path.dirname(path.dirname(EXE)));
const D = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'll31-')));
fs.mkdirSync(path.join(D, 'vtuber'), { recursive: true });
const p = spawn(EXE, ['--inspect=9444', '--user-data-dir=' + D, '--hidden'], { cwd: D, stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms)), bad = [];
const say = (ok, name, v) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + ' ' + v); if (!ok) { bad.push(name); console.log('::error title=Show 3.1 on a Mac::' + name + ' ' + v); } };
(async () => {
  let u; for (let i = 0; i < 60 && !u; i++) { await wait(1000); u = await fetch('http://127.0.0.1:9444/json').then(r => r.json()).then(j => j[0].webSocketDebuggerUrl).catch(() => 0); }
  if (!u) { say(false, 'app opens', 'no answer'); p.kill(); process.exit(1); }
  await wait(6000);
  const w = new WebSocket(u), q = {}; let n = 0; await new Promise(r => { w.onopen = r; });
  w.onmessage = e => { const m = JSON.parse(e.data); q[m.id]?.(m.result || m.error); };
  const ev = x => new Promise(r => { q[++n] = r; w.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: '(async()=>{const require=process.mainModule.require.bind(process.mainModule);' + x + '})()', awaitPromise: true, returnByValue: true } })); })
    .then(r => r?.result?.value ?? JSON.stringify(r?.exceptionDetails?.exception?.description || r));
  const key = () => crypto.randomBytes(32).toString('hex'), K = { board: key(), run: key() };
  say(await ev('return process.env.LIVE_LINK_SHOW_31') === '1', 'this is Show 3.1', '');
  const cfg = JSON.stringify({ dataDir: path.join(D, 'vtuber'), privatePreview: K, ports: [8797], test: false, windowCapture: false,
    privateCheck: true, returning: false, show31: true, preview31: false });
  const started = await ev(`const {utilityProcess}=require('electron'),path=require('path');
    const c=globalThis.__c=utilityProcess.fork(path.join(process.resourcesPath,'vtuber','livelink-host.js'),[],{env:{...process.env,VTUBER_PHONE:'0',VTUBER_HOST_CONFIG:${JSON.stringify(cfg)}},stdio:'pipe'});
    let o='';c.stderr.on('data',d=>o+=d);const m=[];c.on('message',x=>m.push(JSON.stringify(x).slice(0,200)));c.on('exit',x=>m.push('exit '+x));
    for(let i=0;i<70&&!m.some(x=>/"t":"ready"|exit/.test(x));i++)await new Promise(r=>setTimeout(r,500));
    await new Promise(r=>setTimeout(r,500));return JSON.stringify({m:m.slice(-6),o:o.slice(0,900)})`);
  say(/"t\\?":\\?"ready/.test(started), 'the show server starts', started.replaceAll(K.board, '-').replaceAll(K.run, '-'));
  const ck = await fetch('http://127.0.0.1:8797/vtuber.html?private29=' + K.board).then(r => (r.headers.get('set-cookie') || '').split(';')[0]).catch(() => '');
  for (const f of ['/vtuber.html?private29=' + K.board, '/avatar.html?oneclick=1&run=' + K.run]) {
    const r = await fetch('http://127.0.0.1:8797' + f, { headers: ck ? { cookie: ck } : {} }).then(async r => [r.status, (await r.arrayBuffer()).byteLength]).catch(e => [0, String(e.cause || e)]);
    say(r[0] === 200, f.split('?')[0], r.join(' '));
  }
  const id = await ev(`const {BrowserWindow}=require('electron'),path=require('path');const b=new BrowserWindow({show:true,width:300,height:400});const M=require(path.join(process.resourcesPath,'vtuber','obs-mac.js'));const s=b.getMediaSourceId();const n=M.windowId(s);b.destroy();return n;`);
  say(Number(id) > 0, 'the picture window has a number for OBS', id);
  const pl = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :NSCameraUsageDescription', path.join(APP, 'Contents/Info.plist')]).toString();
  say(/camera/i.test(pl), 'macOS has our words for the camera', '');
  await ev('globalThis.__c&&globalThis.__c.kill();return 1'); p.kill(); await wait(1500); process.exit(bad.length ? 1 : 0);
})();
