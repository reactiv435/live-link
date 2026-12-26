'use strict';

// A private fitting may see the paired website's public title/artist/player.
// Its only verdict is a same-song word already recorded on the website.
// No scores, finishes, votes, viewer events, grade actions or commands.
const {picUrl,COVER_HOSTS,GRADES} = require('./js/mask-wire');
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const label = (v,n) => {
  if (typeof v !== 'string' || v.length > 600 ||
      /(?:https?:\/\/|www\.|\S+@\S+\.\S+|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b)/i.test(v)) return '';
  return Array.from(v.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g,' ').trim()).slice(0,n).join('');
};
function privateSong(value, now = Date.now()) {
  const fresh = t => Number.isSafeInteger(t) && t > 0 && t <= now+1500 && now-t < 15000;
  if (!value || !Number.isSafeInteger(value.serial) || value.serial < 1 ||
      !fresh(value.at) || typeof value.ready !== 'boolean') return null;
  const src = value.ready ? value.song : null;
  if (src && !uuid(src.id)) return null;
  const context = {state:value.ready ? 'ready' : 'unavailable', serial:value.serial,
    checkedAt:value.at, playState:src ? 'waiting' : 'none', playSerial:0};
  let song = null;
  if (src) {
    const c = picUrl(src.cover,COVER_HOSTS);
    const cover = c && !/[?#]/.test(c) && /^\/storage\/v1\/(?:object|render\/image)\/public\//i.test(new URL(c).pathname) ? c : null;
    song = {id:src.id,title:label(src.title,80),artist:label(src.artist,36),cover};
    const p = src.playback;
    if (p && typeof p.playing === 'boolean' && fresh(p.at)) {
      song.playback = {playing:p.playing,at:p.at,
        progress:Number.isFinite(p.progress) && p.progress >= 0 && p.progress <= 1 ? p.progress : null};
    }
  }
  const verdict=value.verdict;
  const grade=song && verdict?.id===song.id && Number.isSafeInteger(verdict.started) &&
    verdict.started>0 && Number.isSafeInteger(verdict.reviewedAt) && verdict.reviewedAt>=verdict.started &&
    GRADES.includes(verdict.word) ? verdict.word : null;
  return {v:2,type:'show',onAir:!!song,song,at:value.at,context,grade};
}
module.exports = {privateSong};
