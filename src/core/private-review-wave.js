'use strict';
const path = require('node:path');

// Match NowLivePanel's *first* song attachment, then media_url. A different
// attachment might be a different mix. No signed URLs, redirects, externally
// hosted embeds, private buckets, playlists or video decoding.
const audioExt = /\.(mp3|wav|ogg|m4a|flac|aac)(\?|$)/i;
function source(row, origin) {
  if (row?.type !== 'song') return null;
  const attachments = Array.isArray(row.attachment_urls) ? row.attachment_urls : [];
  const address = attachments.find(a => typeof a === 'string' && audioExt.test(a)) ?? row.media_url;
  if (typeof address !== 'string' || address.length > 768 || !origin.startsWith('https://') ||
      !address.startsWith(origin+'/storage/v1/object/public/submission-attachments/')) return null;
  const allowed = /^\/storage\/v1\/object\/public\/submission-attachments\/[\w-]+\/[\w-]+\.(mp3|wav|ogg|m4a|flac|aac)$/i.exec(address.slice(origin.length));
  return allowed && allowed[0].length === address.length-origin.length ? {address,ext:allowed[1].toLowerCase()} : null;
}

const formats = {
  mp3:['audio/mpeg','audio/mp3','audio/x-mp3'],
  wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],
  flac:['audio/flac','audio/x-flac'],
  ogg:['audio/ogg','application/ogg'],
  m4a:['audio/mp4','audio/x-m4a','audio/m4a'],
  aac:['audio/aac','audio/x-aac','audio/aacp'],
};
function checkAudio(ext,type,bytes) {
  if (!Object.hasOwn(formats,ext) || (type !== 'application/octet-stream' && !formats[ext].includes(type)) ||
      bytes.length < 44) return false;
  const start = bytes.subarray(0,256).toString('latin1');
  switch (ext) {
    case 'mp3':return start.startsWith('ID3') || (bytes[0]===255 && (bytes[1] & 0xe6)===0xe2);
    case 'wav':return start.startsWith('RIFF') && start.slice(8,12)==='WAVE';
    case 'flac':return start.startsWith('fLaC');
    case 'ogg':return start.startsWith('OggS') && /OpusHead|vorbis/.test(start);
    case 'm4a':return start.slice(4,8)==='ftyp' && ['M4A ','isom','mp42','mp41'].includes(start.slice(8,12));
    case 'aac':return bytes[0]===255 && (bytes[1] & 0xf6)===0xf0;
  }
  return false;
}

function project(id,reply,expected) {
  const duration = reply?.duration;
  if (!Number.isFinite(duration) || duration < 0.25 || duration > 600 ||
      (Number.isFinite(expected) && expected > 0 && Math.abs(expected-duration)>Math.max(2,expected*.02))) return null;
  const values = {id,duration};
  for (const key of ['peaks','low','mid','hi']) {
    const v = reply[key];
    if (!Array.isArray(v) || v.length!==384) return null;
    for (const x of v) if (!Number.isFinite(x) || x < 0 || x > 1) return null;
    values[key] = v;
  }
  return values;
}

// An unattached, disposable Chromium renderer only sees an in-memory audio
// buffer. No browser auth, URL, cookies, web APIs on the host, speaker output,
// subprocess commands, site scripts or extra installed codecs.
let isolation;
async function decodeWaveform({bytes,mime,signal}) {
  if (signal.aborted) return null;
  const {WebContentsView,session,MessageChannelMain} = require('electron');
  if (!isolation) {
    isolation = session.fromPartition('private-local-audio-analysis',{cache:false});
    isolation.setPermissionRequestHandler((_page,_permission,reply)=>reply(false));
    isolation.setPermissionCheckHandler(()=>false);
    isolation.on('will-download', event=>event.preventDefault());
    isolation.webRequest.onBeforeRequest((request,reply)=>reply({cancel:!request.url.startsWith('blob:') && request.url!=='about:blank'}));
  }
  const view = new WebContentsView({webPreferences:{
    session:isolation, sandbox:true, nodeIntegration:false, contextIsolation:true, webSecurity:true,
    backgroundThrottling:false, devTools:false, webviewTag:false,
    preload:path.resolve(__dirname,'../private-waveform.js'),
  }});
  const page = view.webContents;
  let port;
  try {
    page.setAudioMuted(true);
    page.setWindowOpenHandler(()=>({action:'deny'}));
    page.on('will-navigate',event=>event.preventDefault());
    return await new Promise(resolve=>{
      const finish = (value=null)=>{
        signal.removeEventListener('abort',abort);
        resolve(value);
      };
      const abort = ()=>finish();
      signal.addEventListener('abort',abort,{once:true});
      page.once('render-process-gone',abort);
      page.once('destroyed',abort);
      page.loadURL('about:blank').then(()=>{
        if (signal.aborted || page.isDestroyed()) return abort();
        const {port1,port2} = new MessageChannelMain();
        port = port1;
        port.on('message',event=>finish(event.data));
        port.start();
        const buffer = bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset + bytes.byteLength);
        page.postMessage('review-analyze',{buffer,mime},[port2]);
      }).catch(abort);
    });
  } finally {
    port?.close();
    if (!page.isDestroyed()) page.close({waitForBeforeUnload:false});
  }
}

module.exports = {source,formats,checkAudio,project,decodeWaveform};
