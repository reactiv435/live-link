'use strict';
// Optional, manually installed private content. Never scan, fetch, extract or
// accept filenames from a request. The digest list belongs to this release.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { IDS } = require('./cast-session');
const VERSION = '2.9';
const CAST = {
  cat07: {
    model: [56884548, '780e76f35f1d0fcc1864eb2e14a42d23ec9e2e991f00329f698206f6edf85a9e'],
    portrait: [40416, '9d0b6904a1b874157212fce965fb832589b77f78190806c6f42b776ac517a7e8'],
  },
  hatter15: {
    model: [72845540, '1755001a06bc600a3e7239ac4a874c080e78b37c93c8eb67d27007ed447acb4d'],
    portrait: [35228, '5b49fb2be9e1bc3ffe0cb3c4cade39b54fe58f158588e9bda7325af9c8525c81'],
  },
};
const routes = new Map();
for (const id of Object.keys(CAST)) {
  routes.set('/assets/models/' + id + '.glb', { id, part:'model', file:'model.glb', type:'model/gltf-binary' });
  routes.set('/assets/ui/' + id + '.jpg', { id, part:'portrait', file:'portrait.jpg', type:'image/jpeg' });
}
function checkout() {
  try {
    const git = fs.lstatSync(path.join(__dirname,'.git'));
    return (git.isFile() || git.isDirectory()) && !fs.existsSync(path.join(__dirname,'VTUBER_PIN.json'));
  } catch { return false; }
}
// Four legacy looks each require their own rig, every skin map and the
// matching thumbnail. A release reads only <pack>/<id>/<exact filename>.
const skins = [
  ['mask/v9/hostmask-conjure-rig.bin', 6827912, '24acbd44774471c17f05ee45492d5ab56567d2ee5054f915900712333047dce8'],
  ['mask/v9/hostmask-conjure-rig.json', 3406, '694751bcaf4a95aa34bfeabc66678e4d89607e9b2ec60ac701c91da64a3590fb'],
  ['mask/v9/hostmask-conjure-skin-base.webp', 2067906, 'e601a766bf09944a84f86a15c81a070cf0e0c00bf5c36db547e513887f6ec4ad'],
  ['mask/v9/hostmask-conjure-skin-nrm.webp', 533386, 'f15a44661191b9a2fd7c9b76939cc3b8ef671da27237306ce87611c43da904ee'],
  ['mask/v9/hostmask-conjure-skin-orm.webp', 5189110, '42c215eb3076eb2dd15c8aac0d2ba41777bdbd54527a26a77a1bb00240e70d8e'],
  ['mask/v9/hostmask-hatter-rig.bin', 11941992, '2d70d16b5a59e5c80f4e07cf3e2c4a761ddd5360a26028c4730ed1f2e24907ef'],
  ['mask/v9/hostmask-hatter-rig.json', 1689, '30b1aaebb9a11f528c734d4f67483a6068914177c673e85978e5d8bfe4f8dcc6'],
  ['mask/v9/hostmask-hatter-skin-base.webp', 4695558, '0fe69f2c03a55268de54f5bf07f24c92a74f93f09fd23d597c0eaa6a799c8eff'],
  ['mask/v9/hostmask-hatter-skin-nrm.webp', 1029882, '5caa32802b101606b9f39a3e6ca85f7c2cdd6f7c0b2fbabc6c0f77b6429e3c50'],
  ['mask/v9/hostmask-hatter-skin-orm.webp', 1250720, 'f7cff96f0d7bba2124cbc424ebbd5a29b069693061de9c0b3d8c1f6b14e8ddef'],
  ['mask/v9/hostmask-neoncat-rig.bin', 7161380, 'bb8dcea4affa4f88c762c9b8b5c1ab990c3f6a6465b36a4a5245df78dddb910e'],
  ['mask/v9/hostmask-neoncat-rig.json', 6848, '9dc25ebb794c87b741b9885908a3cdd27d27e8ed2556a7a053fc574e6dc1027b'],
  ['mask/v9/hostmask-neoncat-skin-base.webp', 1307282, '00fe6bfd54dc8713a5255d672d7e534a1dbd9b1c3b8c254717e126a5911ac404'],
  ['mask/v9/hostmask-neoncat-skin-nrm.webp', 829316, 'c56c66a24b0c57a91198ba9355c7396626dc52e846f5d92af1a41026f315a6c5'],
  ['mask/v9/hostmask-neoncat-skin-orm.webp', 127020, '71339ee5c37bfa737a510c8f0517595529e1b94dabc8322711ec7dd8485c01e6'],
  ['mask/v9/hostmask-toxiccat-rig.bin', 7635352, '702fff113115b109fe63092ffdae06e75807a20a677fb3fdb70a034826a43426'],
  ['mask/v9/hostmask-toxiccat-rig.json', 5352, '868022bd802f3fc0712522f0938bb7b232a653b6ec6036a09489a15280f56540'],
  ['mask/v9/hostmask-toxiccat-skin-base.webp', 1835198, '97dfc1091232b875ce8e36e5d7c4409fae04876fe932d666b1e091abf0a1799b'],
  ['mask/v9/hostmask-toxiccat-skin-nrm.webp', 1436892, 'c673dbc7b946cca54f0da0d1205f36dc835f2d59a4eec8c5fe6ba2150350847b'],
  ['mask/v9/hostmask-toxiccat-skin-orm.webp', 1092382, '959250b31d6e4f7254c966193f56a1d3711bbbb6bcca8ed79de36c78967f13a4'],
  ['assets/ui/thumbs/style-conjure.webp', 5250, 'e903bbb0ddb7f4bdbefe44a5866b25aeafee880342655cf39d0ab30e936b8e3a'],
  ['assets/ui/thumbs/style-hatter.webp', 10318, '2d0fdbcf1fb55f6936e1e9ee5db4d13aa6a0bf703531bfe1e2e7c46c82558cc6'],
  ['assets/ui/thumbs/style-neoncat.webp', 8908, '2a6a7785088105b870a717f256e657ec8d9447ca03c18e45a634a126cb3570f7'],
  ['assets/ui/thumbs/style-toxiccat.webp', 13734, '6969cd156dc60487f4565a8f5b754494a11b3d06762659cd1aca2a4ea4a5f044'],
];
for (const [url,bytes,sha] of skins) {
  const file = path.basename(url);
  const id = file.match(/^(?:style|hostmask)-([a-z]+)[.-]/)[1];
  const type = file.endsWith('.json') ? 'application/json' :
    file.endsWith('.bin') ? 'application/octet-stream' : 'image/webp';
  (CAST[id] ||= {})[file] = [bytes,sha];
  routes.set('/'+url, { id, part:file, file, type, model:!file.startsWith('style-') });
}
// 3.1.2: the four host masks also come with the app, beside this folder and never inside it (the web server
// serves this folder). Having the files gives nobody a look: the website's permission is still checked first.
const BUNDLED = path.join(__dirname,'..','host-masks');
const IN_APP = new Set(['conjure','toxiccat','neoncat','hatter']);
const identity = st => [st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].join(':');

// Verify each complete look once per process. Every subsequent read opens and checks
// the same file identity, then streams directly from that checked descriptor.
async function open(asset) {
  const { file, bytes, digest } = asset;
  if (path.relative(file,await fs.promises.realpath(file)) !== '') throw Error('Redirected asset');
  const entry = await fs.promises.lstat(file,{bigint:true});
  if (!entry.isFile() || entry.nlink !== 1n || entry.size !== BigInt(bytes)) throw Error('Unexpected asset');
  const handle = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const st = await handle.stat({bigint:true});
    const stamp = identity(st);
    if (!st.isFile() || st.nlink !== 1n || identity(entry)!==stamp) throw Error('Changed asset');
    if (asset.stamp) {
      if (stamp !== asset.stamp) throw Error('Changed asset');
    } else {
      const hash = crypto.createHash('sha256'), block = Buffer.allocUnsafe(256 * 1024);
      for (let offset=0; offset<bytes;) {
        const { bytesRead } = await handle.read(block,0,Math.min(block.length,bytes-offset),offset);
        if (!bytesRead) throw Error('Short read');
        hash.update(block.subarray(0,bytesRead));
        offset += bytesRead;
      }
      if (hash.digest('hex') !== digest || stamp !== identity(await handle.stat({bigint:true}))) throw Error('Unverified asset');
      asset.stamp = stamp;
    }
    return handle;
  } catch (err) { await handle.close(); throw err; }
}

function castPack(options, cache) {
  const access = options?.access;
  const source = !!access && !!options.dataDir && checkout();
  const root = !access || !options.dataDir ? null : source ? __dirname : path.join(options.dataDir,'cast',VERSION);
  const headers = { ...cache, 'Cross-Origin-Resource-Policy':'same-origin', 'X-Content-Type-Options':'nosniff' };
  const ready = new Map(), pending = new Map(), failed = new Set(), streams = new Map();
  const epochs = new Map(IDS.map(id => [id,0]));
  let serial = 1, active = false, notify = null, unsubscribe = null;
  const warn = id => options?.log?.('Private host '+id+' unavailable. Check the complete '+VERSION+' cast pack.');
  const granted = id => !!root && access.allows(id);
  const can = id => granted(id) && ready.has(id);
  function changed() {
    ++serial;
    for (const [res,id] of streams) if (!can(id)) res.destroy();
    try { notify?.(); } catch { /* a closing page cannot delay revocation */ }
  }
  function snapshot(permit = true) {
    const files = Object.fromEntries(IDS.map(id => [id, permit && can(id)]));
    const ttlMs = permit && Object.values(files).some(Boolean) ? access.ttl() : 0;
    return { t:'cast-session', generation:permit ? serial : 0, files, ttlMs };
  }
  async function complete(id, folder) {
    const pair = {};
    for (const [url, route] of routes) {
      if (route.id !== id) continue;
      if (!granted(id)) return null;
      const [bytes,digest] = CAST[id][route.part];
      const file = folder ? path.join(folder,route.file) : path.join(root,url.slice(1));
      const asset = pair[route.part] = { file, bytes, digest };
      await (await open(asset)).close();
    }
    return granted(id) ? pair : null;
  }
  async function verify(id) {
    const own = source ? '' : path.join(root,id);
    try {
      let pair;
      try { pair = await complete(id,own); }
      catch (e) {
        // no pack on this PC, or only part of one: the app's own copy
        if (source || !IN_APP.has(id)) throw e;
        pair = await complete(id,path.join(BUNDLED,id));
      }
      if (!pair) return;
      ready.set(id,pair);
      changed();
    } catch (e) {
      failed.add(id);
      if (e.code !== 'ENOENT' || fs.existsSync(path.join(root,id))) warn(id);
    }
  }
  // A page can arrive before the lease. Only verify granted files, and
  // reveal newly installed or newly granted looks to already open pages.
  function discover(id) {
    if (!granted(id) || ready.has(id) || failed.has(id)) return;
    if (!pending.has(id)) pending.set(id, verify(id).finally(() => pending.delete(id)));
    return pending.get(id);
  }
  function activate() {
    active = true;
    return Promise.all(IDS.map(discover));
  }
  function onGrant() {
    for (const id of IDS) if (!granted(id)) epochs.set(id, epochs.get(id)+1);
    failed.clear();
    changed(); // cancel revoked streams and selections before any new disk work
    if (active) activate().catch(() => {});
  }
  function allowed(req, model) {
    if (!root) return false;
    try {
      const h = req.headers, origin = 'http://' + h.host;
      if (h['sec-fetch-mode']==='navigate' || h['sec-fetch-dest']==='document') return false;
      if ((h.origin && h.origin !== origin) || (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin')) return false;
      const from = h.referer ? new URL(h.referer) : null;
      if (from && from.origin !== origin) return false;
      return options.authorize?.(req,from,model) === true;
    } catch { return false; }
  }
  function absent(res) { if (!res.destroyed) { res.writeHead(404,headers); res.end(); } }
  async function reply(req,res,route) {
    if (!route) {
      if (allowed(req,false)) await activate();
      if (res.destroyed) return;
      const session = snapshot(allowed(req,false));
      const data = 'window.RVHostFiles=Object.freeze('+JSON.stringify(session.files)+');' +
        'window.RVCastSession=Object.freeze({t:"cast-session",files:window.RVHostFiles,generation:' +
        session.generation+',ttlMs:'+session.ttlMs+'});';
      res.writeHead(200,{...headers,'Content-Type':'application/javascript; charset=utf-8','Content-Length':Buffer.byteLength(data)});
      res.end(req.method==='HEAD'?undefined:data);
      return;
    }
    const {id,part} = route, model = part === 'model' || route.model === true;
    const epoch = epochs.get(id);
    const permit = () => epoch === epochs.get(id) && granted(id) && allowed(req,model);
    if (!permit()) return absent(res);
    await discover(id);
    if (res.destroyed) return;
    const asset = permit() && ready.get(id)?.[part];
    if (!asset) return absent(res);
    let file;
    try { file = await open(asset); }
    catch {
      if (ready.delete(id)) { failed.add(id); changed(); warn(id); }
      return absent(res);
    }
    if (res.destroyed || !permit() || ready.get(id)?.[part] !== asset) {
      await file.close();
      return absent(res);
    }
    res.writeHead(200,{...headers,'Content-Type':route.type,'Content-Length':asset.bytes});
    if (req.method==='HEAD') { res.end(); return file.close(); }
    const stream = file.createReadStream({ start:0, end:asset.bytes-1 });
    streams.set(res,id);
    res.once('close',()=>{ streams.delete(res); stream.destroy(); });
    stream.on('error',()=>res.destroy()).pipe(res);
  }
  function handle(req,res) {
    const name=(req.url||'').split('?')[0], route=routes.get(name);
    if (!route && name!=='/js/host28/installed.js') return false;
    reply(req,res,route).catch(()=>res.destroy());
    return true;
  }
  return Object.assign(handle, {
    can, snapshot, activate,
    retirePicture() {
      for (const [id,n] of epochs) epochs.set(id,n+1);
      for (const res of streams.keys()) res.destroy();
    },
    watch(fn) { notify = fn; unsubscribe = access?.subscribe(onGrant); },
    close() {
      unsubscribe?.(); notify = null;
      for (const res of streams.keys()) res.destroy();
    },
  });
}
module.exports = { castPack };
