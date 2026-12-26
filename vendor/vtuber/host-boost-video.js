'use strict';
// THE HOST'S OWN BOOST VIDEO (Dec 26). Every host uploads one on the website ("Boost Alert Video") and it plays when somebody
// sends money. LIVE Link reads that one public address once the host is connected, makes a small copy of it on this computer
// with the FFmpeg that comes with the app, and the picture plays the copy: a boost starts at once and never waits for the
// internet in the middle of a show. A new upload on the site is noticed the next time the app looks.
//   - Read only. Only the connected host's own row, only the two places where the website keeps these files.
//   - The copy: picture without sound (the picture window is always muted) and the sound as its own file for the app's speaker.
//   - No video on the site, or a copy that cannot be made: null, and the show uses its own rocket. Nothing else changes.
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FILE = 'boost-video.json', LONGEST = 60, EVERY = 600000, LIMIT = 240000;
const quiet = () => {};
/** the address, checked: https, no sign-in, no port, and one of the two homes of these uploads. '' = not ours to open */
function safeVideo(value, siteHost) {
  let u; try { u = new URL(String(value || '')); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash || u.href.length > 600 || /["\s\\]/.test(u.href)) return '';
  if (u.hostname === 'stream.mux.com') return /^\/[A-Za-z0-9]{10,80}\.m3u8$/.test(u.pathname) && !u.search ? u.href : '';
  return siteHost && u.hostname === siteHost && u.pathname.startsWith('/storage/v1/object/public/') && !u.pathname.includes('..') &&
    /\.(?:mp4|m4v|mov|webm)$/i.test(u.pathname) && !u.search ? u.href : '';
}
function readInfo(dir) {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, FILE), 'utf8'));
    if (r?.v !== 1 || !UUID.test(r.host) || !/^[a-f0-9]{32}$/.test(r.key) || !(r.secs > 0 && r.secs <= LONGEST + 1) || !(r.w > 0 && r.h > 0)) return null;
    if (!(fs.statSync(path.join(dir, r.key + '.mp4')).size > 1000)) return null;
    return r;
  } catch { return null; }
}
function createHostBoostVideo({ dir, ffmpeg, get, hostId, siteHost, run = require('node:child_process').execFile, log = quiet, changed = quiet, now = Date.now }) {
  let busy = null, asked = '', at = -Infinity, child = null, over = false;
  const save = row => { const t = path.join(dir, FILE + '.tmp'); fs.writeFileSync(t, JSON.stringify(row)); fs.renameSync(t, path.join(dir, FILE)); };
  const go = args => new Promise((ok, no) => {
    child = run(ffmpeg(), ['-hide_banner', '-nostdin', '-y', ...args], { windowsHide: true, timeout: LIMIT, maxBuffer: 4_000_000 },
      (e, _o, err) => { child = null; e ? no(e) : ok(String(err || '')); });
    try { child?.pid && require('node:os').setPriority(child.pid, 10); } catch { /* it may have finished */ }
  });
  async function look(host) {
    const rows = await get('host_profiles?select=boost_alert_video_url&id=eq.' + encodeURIComponent(host) + '&limit=1');
    if (over || hostId() !== host) return;
    fs.mkdirSync(dir, { recursive: true });
    const address = safeVideo(rows?.[0]?.boost_alert_video_url, siteHost()), have = readInfo(dir);
    if (!address) { if (have) { fs.rmSync(path.join(dir, FILE), { force: true }); changed(); } return; }
    const key = createHash('sha256').update('rv-boost-1\0' + host + '\0' + address).digest('hex').slice(0, 32);
    if (have?.host === host && have.key === key) return;
    if (have) { fs.rmSync(path.join(dir, FILE), { force: true }); changed(); }          // never another host's, never last week's
    const video = path.join(dir, key + '.mp4'), sound = path.join(dir, key + '.mp3'), wip = path.join(dir, key + '.part.mp4');
    // Mux lists several sizes; -map 0:v:0 with the filter below makes one modest one that any computer draws easily.
    // One pass over the internet, sound included, in a size any computer draws easily. The sound file is cut from the copy.
    const said = await go(['-protocol_whitelist', 'https,tls,tcp,crypto,hls,http,httpproxy', '-t', String(LONGEST), '-i', address, '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', "scale='min(720,iw)':'min(960,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30,format=yuv420p",
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-g', '30', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '48000', '-movflags', '+faststart', wip]);
    const loud = /Stream #0:\d.*Audio: aac/.test(said.slice(said.lastIndexOf('Output #0')));
    if (loud) await go(['-i', wip, '-map', '0:a:0', '-vn', '-b:a', '160k', sound]);
    if (over || hostId() !== host) { fs.rmSync(wip, { force: true }); return; }
    const size = [...said.matchAll(/Video: h264[^\n]*?, (\d{2,4})x(\d{2,4})/g)].at(-1), time = [...said.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
    const secs = time ? +time[1] * 3600 + +time[2] * 60 + +time[3] : 0;
    if (!size || !(secs > .3)) { fs.rmSync(wip, { force: true }); throw new Error('unreadable'); }
    fs.renameSync(wip, video);
    for (const f of fs.readdirSync(dir)) if (/^[a-f0-9]{32}\.(?:mp4|mp3)$/.test(f) && !f.startsWith(key)) fs.rmSync(path.join(dir, f), { force: true });   // the copy of an earlier upload
    save({ v: 1, host, key, secs: Math.round(secs * 100) / 100, w: +size[1], h: +size[2], sound: loud });
    log('info', 'Your boost video is ready (' + Math.round(secs) + ' seconds).');
    changed();
  }
  /** called often; it asks the site once per host, and again after ten minutes */
  function poke() {
    const host = hostId();
    if (over || busy || !UUID.test(host || '') || host === asked && now() - at < EVERY) return busy;
    const other = readInfo(dir); if (other && other.host !== host) { fs.rmSync(path.join(dir, FILE), { force: true }); changed(); }
    asked = host; at = now();
    return busy = look(host).catch(e => { at = now() - EVERY + 60000; if (e?.message === 'no site' || /^HTTP|fetch|abort/i.test(e?.message || '')) return; log('warn', 'Your boost video could not be prepared. The show uses its own rocket for now.'); }).finally(() => { busy = null; });
  }
  const info = () => { const r = readInfo(dir); return r && r.host === hostId() ? r : null; };
  const soundFile = () => { const r = info(); return r?.sound ? path.join(dir, r.key + '.mp3') : ''; };
  return { poke, info, soundFile, stop() { over = true; try { child?.kill(); } catch { /* it has ended */ } } };
}
module.exports = { createHostBoostVideo, safeVideo, readInfo, FILE, LONGEST };
