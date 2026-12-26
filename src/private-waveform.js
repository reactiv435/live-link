'use strict';
// Preload used only by an empty, sandboxed, network-disabled audio worker.
// Nothing is exposed to the page. Fetch, mic capture and play() are unused.
const {ipcRenderer} = require('electron');
const bins = 384, sampleRate = 16000;
const reasonable = seconds => Number.isFinite(seconds) && seconds>=0.25 && seconds<=600;

async function durationOf(buffer, mime) {
  const url = URL.createObjectURL(new Blob([buffer],{type:mime}));
  const audio = document.createElement('audio');
  try {
    audio.preload = 'metadata';
    audio.muted = true;
    return await new Promise(resolve=>{
      audio.onloadedmetadata = ()=>resolve(audio.duration);
      audio.onerror = ()=>resolve(0);
      audio.src = url;
      audio.load();
    });
  } finally {
    audio.onloadedmetadata = audio.onerror = null;
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(url);
  }
}

function envelopes(decoded) {
  const {duration,length,numberOfChannels:channels} = decoded;
  if (!reasonable(duration) || channels<1 || channels>2 || length>sampleRate*600) return null;
  const peaks = new Array(bins).fill(0);
  const bands = [new Array(bins).fill(0),new Array(bins).fill(0),new Array(bins).fill(0)];
  const [low,mid,hi] = bands;
  // Preserve stereo peaks and energy without cancelling opposite phases. Two
  // one-pole filters approximate bass (<200Hz), mids and treble (>2.2kHz).
  const alpha = f=>1-Math.exp(-2*Math.PI*f/decoded.sampleRate);
  const a = alpha(200), b = alpha(2200);
  for (let c=0;c<channels;c++) {
    const samples = decoded.getChannelData(c);
    let bass=0,body=0,start=0;
    for (let k=0;k<bins;k++) {
      const end = Math.floor((k+1)*length/bins);
      let peak=0,ls=0,ms=0,hs=0;
      for (let i=start;i<end;i++) {
        const x = samples[i];
        peak = Math.max(peak,Math.abs(x));
        bass += a*(x-bass);
        body += b*(x-body);
        const m = body-bass, h = x-body;
        ls += bass*bass; ms += m*m; hs += h*h;
      }
      const weight = 1/((end-start)*channels);
      peaks[k] = Math.max(peaks[k],peak);
      low[k]+=ls*weight; mid[k]+=ms*weight; hi[k]+=hs*weight;
      start=end;
    }
  }
  const level = value=>Math.round(Math.min(1,value)*10000)/10000;
  for(let k=0;k<bins;k++) {
    peaks[k] = level(peaks[k]);
    for(const band of bands) band[k] = level(Math.sqrt(band[k]));
  }
  return {duration:Math.round(duration*1000)/1000,peaks,low,mid,hi};
}

ipcRenderer.once('review-analyze',async (event,{buffer,mime})=>{
  const port = event.ports[0];
  let result = null;
  try {
    if (buffer.byteLength<=40*1024*1024 && reasonable(await durationOf(buffer,mime))) {
      const ctx = new OfflineAudioContext(1,1,sampleRate);
      result = envelopes(await ctx.decodeAudioData(buffer));
    }
  } catch { /* Unsupported files leave the host's normal player unchanged. */ }
  port.postMessage(result);
  port.close();
});
