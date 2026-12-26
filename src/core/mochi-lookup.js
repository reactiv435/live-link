'use strict';
// A public roster is an opt-in read, independent of private check-in.
const exactId = id => typeof id === 'string' && /^[1-9][0-9]{0,31}$/.test(id);
// Keep this allow-list in step with the site catalogue and the embedded
// renderer. A partial outfit must never silently become a default bunny.
const parts = Object.entries({
  species:['rabbit','rocker'],
  coat:['moon','rose','frost','lilac','pulse','velvet','pinto','wild'],
  eyes:['cocoa','ocean','grape','amber','laser','garnet','sage','ice'],
  mark:['none','star','heart','crescent','atom','bolt','dagger','sheriff','record'],
  head:['none','cyber','orchid','solar','ruby','trooper','crown','orbit','ramen','decks','horns','stetson','snap','den'],
  neck:['none','studs','berry','sky','gold','whistle','bat','bolo','rope','frostfire'],
  wrists:['none','kandi','lagoon','sherbet','volt','rotor','spikes','concho','watch'],
  prop:['none','strings','ice-strings','sunset-strings','volt-strings','poi','guitar','lasso','box','alarm','alto'],
  mask:['none','domino','angel','ember','prism','raven','outlaw','tag','heartline','limecat']
});
// Diagnostics are process-local and aggregate only. No unlinked or hidden
// viewer details travel on the returned array or the public roster wire.
const summaries = new WeakMap();
function lookSummary(rows) { return summaries.get(rows) || null; }
function verifiedLooks(rows, requested, summary) {
  const accepted = new Map(), seen = new Set(), ambiguous=new Set(), invalid=new Set();
  if (!Array.isArray(rows) || rows.length>30) return accepted;
  for (const row of rows) {
    const uid = row?.uid;
    if (!exactId(uid) || !requested.has(uid)) continue;
    // A second row for the same account makes consent ambiguous, even if
    // one row was hidden. Check this before stripping non-public fields.
    if (seen.has(uid)) { accepted.delete(uid); invalid.delete(uid); ambiguous.add(uid); continue; }
    seen.add(uid);
    const look = row.look;
    if (row.linked!==true || row.visible!==true) continue;
    invalid.add(uid);
    if (!look || typeof look!=='object' || Array.isArray(look)) continue;
    // Older responses can omit masks or species. Fall back only for those
    // absent fields. Reject malformed pieces and strip unrelated fields.
    const outfit = {};
    if (!parts.every(([key, values])=>{
      const piece = Object.hasOwn(look,key) ? look[key] :
        key==='mask' ? 'none' : key==='species' ? 'rabbit' : undefined;
      if (!values.includes(piece)) return false;
      outfit[key]=piece;
      return true;
    })) continue;
    invalid.delete(uid);
    accepted.set(uid,outfit);
  }
  if(summary)Object.assign(summary,{requested:requested.size,eligible:accepted.size,
    unavailable:requested.size-accepted.size-invalid.size-ambiguous.size,
    invalid:invalid.size,ambiguous:ambiguous.size});
  return accepted;
}
function mochiLookup(api, enabled, currentRoom) {
  if (enabled !== true || typeof currentRoom !== 'function' || typeof api?.device !== 'function') return null;
  return async ids => {
    const roomId = currentRoom();
    if (!exactId(roomId)) return [];
    const uids = [...new Set(ids.filter(exactId))].slice(0, 30);
    if (!uids.length) return [];
    let r;
    try { r = await api.device('live-link-mochi-looks', { roomId, uids }); }
    catch { r = null; }
    // The audience also checks its epoch, including a return to the same room.
    if (roomId !== currentRoom()) return [];
    if (r?.http !== 200 || r.body?.ok !== true || r.body.room_id!==roomId ||
        !Array.isArray(r.body.viewers) || r.body.viewers.length>30) {
      const err = new Error('Saved looks unavailable');
      err.http = Number.isInteger(r?.http) ? r.http : 0;
      err.code = typeof r?.body?.error === 'string' && /^[a-z_]{1,40}$/.test(r.body.error) ? r.body.error : 'unavailable';
      const wait = Number(r?.body?.retry_after_ms);
      err.retryAfterMs = Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 0;
      throw err;
    }
    const summary={};
    const rows=Array.from(verifiedLooks(r.body.viewers,new Set(uids),summary),([uid,look])=>({uid,linked:true,visible:true,look}));
    summaries.set(rows,Object.freeze(summary));
    return rows;
  };
}
module.exports = { mochiLookup, verifiedLooks, lookSummary };
