'use strict';
// REVIEW DESK -> SITE DEVICE ENDPOINTS (18 Dec). The one bridge behind RVReviewLink.device / .probe
// (private-lens-port.js -> ipc 'private-board-review-device' -> here -> core/api.js deviceCall, the same paired-device
// credential as roll call and Song Next). The site's contract: review\playtest-fix\review\LOVABLE-REVIEW-ENDPOINTS-REPLY.md.
// Rules:
//  * Only the trusted board frame (the same sender check as the review board IPC) may ask. Anyone else: {http:0, body:null}.
//  * Only the four functions below, each with its own methods. A GET takes only the listed query keys (uuids).
//    A POST takes one plain JSON object under 32 KB that carries its own request_id (uuid): the desk makes a fresh one per
//    key press, the site replays a repeat safely, so a POST is NEVER retried here.
//  * A request that does not fit is refused HERE and nothing is sent: {http:400, body:{ok:false, code:'invalid', local:true}}.
//  * 4 calls a second for keys (POST) and 4 for reads (GET), as the site counts them. Over that: nothing is sent and the
//    answer is the site's own shape, {http:429, body:{ok:false, code:'rate_limited', retry_after_ms, local:true}}.
//  * The answer is {http, body}: the site's status and its JSON object, or null. No answer / timeout (8 s) = {http:0, body:null}.
//  * Preview (offline() true): no call of any kind. The credential, headers and URLs never leave core/api.js: nothing of
//    them is returned or logged. Only the function name and the status are logged, and only for a key press the site did not take.
//  * Only the signed queue GET may need a longer cold start. Writes never wait longer or auto-retry.
//  * This file flips no flag. probe() only says whether the queue read answered ok, at most one real call a minute.
const TIMEOUT_MS = 8000;
const QUEUE_WAIT_MS = 24000;
const MAX_BODY_BYTES = 32 * 1024;
const PER_SECOND = 4;
const PROBE_EVERY_MS = 60000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// function -> method -> true (POST: a JSON body) or the query keys a GET may carry
const ALLOW = Object.freeze({
  'live-link-review-action': Object.freeze({ POST: true }),
  'live-link-review-submit': Object.freeze({ POST: true, GET: Object.freeze(['submission_id']) }),
  'live-link-review-verdict': Object.freeze({ POST: true }),
  'live-link-review-queue': Object.freeze({ GET: Object.freeze([]) }),
});
const NONE = () => ({ http: 0, body: null });
const INVALID = () => ({ http: 400, body: { ok: false, code: 'invalid', field: 'request', local: true } });

const plain = (v) => { if (!v || typeof v !== 'object') return false; const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
/** plain JSON only: strings, finite numbers, booleans, null, arrays and plain objects, at most 6 deep */
function json(v, depth = 0) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (depth >= 6 || typeof v !== 'object') return false;
  if (Array.isArray(v)) return v.every((x) => json(x, depth + 1));
  return plain(v) && Object.keys(v).every((k) => json(v[k], depth + 1));
}

/** the desk's request -> { kind, method, path, body } exactly as it may go to the site, or null (nothing is sent) */
function plan(q) {
  if (!plain(q) || Object.keys(q).some((k) => k !== 'fn' && k !== 'method' && k !== 'body')) return null;
  if (typeof q.fn !== 'string' || !Object.hasOwn(ALLOW, q.fn)) return null;
  if (typeof q.method !== 'string' || !Object.hasOwn(ALLOW[q.fn], q.method)) return null;
  const rule = ALLOW[q.fn][q.method];
  if (q.method === 'GET') {
    const b = q.body === undefined || q.body === null ? {} : q.body;
    if (!plain(b)) return null;
    const keys = Object.keys(b);
    if (keys.some((k) => !rule.includes(k) || typeof b[k] !== 'string' || !UUID.test(b[k]))) return null;
    return { kind: 'read', method: 'GET', path: q.fn + (keys.length ? '?' + keys.map((k) => k + '=' + b[k].toLowerCase()).join('&') : ''), body: undefined };
  }
  if (!plain(q.body) || !json(q.body)) return null;
  if (typeof q.body.request_id !== 'string' || !UUID.test(q.body.request_id)) return null;
  // Publishing cannot be inferred from a missing visibility field.
  if(q.fn==='live-link-review-verdict'&&
    (typeof q.body.is_public!=='boolean'||typeof q.body.submission_id!=='string'||!UUID.test(q.body.submission_id)))return null;
  // An activation guard must identify a single appearance of a single song.
  if(q.fn==='live-link-review-action' && q.body.args!=null){
    const a=q.body.args;
    if(!plain(a))return null;
    if(Object.hasOwn(a,'expected_project_id') || Object.hasOwn(a,'expected_submission_id')){
      if(!['play_now','clear','done','golden_buzzer'].includes(q.body.action) ||
         typeof q.body.submission_id!=='string' || !UUID.test(q.body.submission_id) ||
         typeof a.expected_project_id!=='string' || !UUID.test(a.expected_project_id) ||
         typeof a.expected_submission_id!=='string' || !UUID.test(a.expected_submission_id) ||
         (q.body.action!=='play_now' && q.body.submission_id!==a.expected_submission_id))return null;
    }
  }
  // A grade may name its appearance too. Accept the exact pair or nothing.
  if(q.fn==='live-link-review-submit' && Object.hasOwn(q.body,'args')){
    const a=q.body.args;
    if(!plain(a) || Object.keys(a).some(k=>k!=='expected_project_id'&&k!=='expected_submission_id') ||
       typeof a.expected_project_id!=='string' || !UUID.test(a.expected_project_id) ||
       typeof q.body.submission_id!=='string' || !UUID.test(q.body.submission_id) ||
       a.expected_submission_id!==q.body.submission_id)return null;
  }
  // Never allow a generic clear or change all active projects through the desk.
  if(q.fn==='live-link-review-action'&&q.body.action==='clear'&&
    (typeof q.body.submission_id!=='string'||!UUID.test(q.body.submission_id)))return null;
  let text;
  try { text = JSON.stringify(q.body); } catch { return null; }
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') >= MAX_BODY_BYTES) return null;
  return { kind: 'key', method: 'POST', path: q.fn, body: JSON.parse(text) };
}

/** core/api.js's answer -> what the desk may see: the status and the site's JSON object, nothing else */
function shape(r) {
  const http = Number.isInteger(r?.http) && r.http >= 100 && r.http <= 599 ? r.http : 0;
  if (!http) return NONE();
  let body = plain(r.body) ? r.body : null;
  if (http === 429) {
    const wait = Number(body?.retry_after_ms) || Number(r.retryAfterMs) || 0;
    body = { ...(body || { ok: false, code: 'rate_limited' }), ...(wait > 0 ? { retry_after_ms: wait } : null) };
  }
  return { http, body };
}

/**
 * opts: trusted(event) -> the paired board { owner, hostId, window } or null (core/private-review-link.js),
 *       call(method, path, body, timeoutMs) -> Promise<{ http, body, retryAfterMs }> (core/api.js deviceCall: never rejects),
 *       offline() -> true in the preview (no call at all), now() -> ms, log(level, line).
 */
// Project a successful signed GET to strictly displayable queue data. Artwork
// comes from the existing approved public image path only, never a signed URL.
const LIMITED_REVIEW = 'review_only_v1';
function rehearsalKey(p){
  const b=p.body;
  if(p.method!=='POST'||!b||typeof b.submission_id!=='string'||!UUID.test(b.submission_id))return false;
  const bound=typeof b.args?.expected_project_id==='string'&&UUID.test(b.args.expected_project_id)&&
    b.args.expected_submission_id===b.submission_id;
  if(p.path==='live-link-review-submit')return (b.decision==='reviewed'||b.decision==='passed')&&bound;
  if(p.path!=='live-link-review-action')return false;
  if(b.action==='play_now')return true;
  return (b.action==='done'||b.action==='clear')&&bound;
}
function queueProjection(result) {
  if (!plain(result) || !Array.isArray(result.stage) || !Array.isArray(result.queue) ||
      !Number.isSafeInteger(result.queue_count) || result.queue_count < result.queue.length ||
      typeof result.truncated !== 'boolean' || result.truncated !== (result.queue_count > result.queue.length) ||
      (result.queue_count && !result.queue.length)) return null;
  // Unknown capabilities must never be treated as general review access.
  if(Object.hasOwn(result,'review_scope') && result.review_scope!==LIMITED_REVIEW)return null;
  // Old servers apply the 1,000 cap before sorting within tiers. Only the
  // repaired server can attest to sorting the whole list before the cap.
  const ordered=result.queue_order==='host_order_v2' && result.queue.length===1000;
  if(result.truncated && !ordered && result.queue.length>=1000 &&
      result.queue.slice(0,60).some(row=>row?.tier===result.queue.at(-1)?.tier))return null;
  const seen=new Set(),stage=[],queue=[];
  const normalized=v=>v.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ').trim();
  const clean=(v,n)=>{
    if(typeof v!=='string')return '';
    const text=normalized(v);
    return /:\/\/|www\.|\S+@\S+|[?&](token|key|signature|access_token)=|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i.test(text)?'':text.slice(0,n);
  };
  for(const row of [...result.stage,...result.queue]){
    if(!plain(row)||typeof row.id!=='string'||!UUID.test(row.id)||seen.has(row.id.toLowerCase()))return null;
    seen.add(row.id.toLowerCase());
  }
  for(const row of result.stage)stage.push({id:row.id,is_hype_target:row.is_hype_target===true});
  for(const row of result.queue){
    if(!Number.isInteger(row.tier)||row.tier<0||row.tier>6||
       !['pending','accepted'].includes(row.status))return null;
    if(queue.length>=60)continue;
    // A blank name reserves its exact slot. Reject unsafe nonblank names as before.
    const title=clean(row.title,140);
    if(!title){
      if(row.title!=null && (typeof row.title!=='string'||normalized(row.title)))return null;
      const label=clean(row.priority_label,32);
      queue.push({id:row.id,title:'',artist:'',type:'',status:row.status,tier:row.tier,
        priority_label:/^(PLAY NOW|NEXT UP|PRIORITY|BOOSTED)$/i.test(label)?label:''});
      continue;
    }
    queue.push({id:row.id,title,artist:clean(row.artist,72),type:clean(row.type,24),
      status:row.status,tier:row.tier,priority_label:clean(row.priority_label,32)});
  }
  return {stage,queue,queue_count:result.queue_count,truncated:result.truncated||queue.length<result.queue.length,
    ...(result.review_scope===LIMITED_REVIEW?{review_scope:LIMITED_REVIEW}:{})};
}
function createReviewDeviceLink(opts = {}) {
  const trusted = opts.trusted || (() => null), call = opts.call, offline = opts.offline || (() => false);
  const now = opts.now || (() => Date.now()), log = opts.log || (() => {});
  const sent = { key: [], read: [] };
  let queueOwner = null;
  // A fresh host identity may have different capabilities. A late unmarked
  // reply must never lift a restriction on the same paired session.
  const rehearsals=new Set();
  let probed = null;                                   // { owner, hostId, at, on, http, pending }

  /** 0 = it may go now (and is counted); else the wait in ms */
  function limited(kind) {
    const t = now(), times = sent[kind];
    while (times.length && t - times[0] >= 1000) times.shift();
    if (times.length >= PER_SECOND) return Math.max(1, 1000 - (t - times[0]));
    times.push(t);
    return 0;
  }
  const same = (a, b) => !!a && !!b && a.owner === b.owner && a.hostId === b.hostId && a.window === b.window;
  async function go(event, board, p) {
    let r;
    const deadline = p.path==='live-link-review-queue' && p.method==='GET' ? QUEUE_WAIT_MS : TIMEOUT_MS;
    try { r = shape(await call(p.method, p.path, p.body, deadline)); } catch { r = NONE(); }
    // The pairing, host or window changed while the site was answering: its answer belongs to no one here.
    const current=trusted(event);
    if (offline() || !same(current, board) || current.draftScope!==board.draftScope) return NONE();
    if(p.path==='live-link-review-queue'){
      const scopeFailure=http=>{
        if(queueOwner?.draftScope===board.draftScope)queueOwner=null;
        return {http,body:null,review_scope:LIMITED_REVIEW};
      };
      if(r.http!==200||r.body?.ok!==true)return rehearsals.has(board.draftScope)?scopeFailure(r.http):{http:r.http,body:null};
      const scoped=r.body.result?.review_scope===LIMITED_REVIEW;
      if(scoped||plain(r.body.result)&&Object.hasOwn(r.body.result,'review_scope')){
        rehearsals.add(board.draftScope);
        if(!/^[0-9a-f]{64}$/.test(board.draftScope))return scopeFailure(0);
      }
      const result=queueProjection(r.body.result);
      if(!result||rehearsals.has(board.draftScope)&&!scoped)return rehearsals.has(board.draftScope)?scopeFailure(0):NONE();
      if (/^[0-9a-f]{64}$/.test(board.draftScope)) queueOwner = {owner:board.owner,hostId:board.hostId,window:board.window,draftScope:board.draftScope,
        rehearsal:scoped,unnamed:new Set(result.queue.filter(row=>!row.title).map(row=>row.id.toLowerCase()))};
      return {http:200,body:{ok:true,result},...(/^[0-9a-f]{64}$/.test(board.draftScope)?{draftScope:board.draftScope}:{})};
    }
    if (r.http !== 200 && p.method === 'POST') { try { log('warn', `Review desk: ${p.path.split('?')[0]} ${p.method} was not taken (${r.http})`); } catch { /* the log is never ours to break on */ } }
    return r;
  }
  async function device(event, q) {
    if (offline() || typeof call !== 'function') return NONE();
    const board = trusted(event);
    if (!board) return NONE();
    const p = plan(q);
    if (!p) return INVALID();
    // Do not dispatch an approval made for the previous pairing, even
    // during the short window before the renderer notices the change.
    if (p.kind==='key' && queueOwner &&
        (!same(queueOwner,board) || queueOwner.draftScope!==board.draftScope)) return NONE();
    if (p.kind==='key' && rehearsals.has(board.draftScope) &&
        (!queueOwner || !queueOwner.rehearsal || !rehearsalKey(p)))return INVALID();
    if (p.path==='live-link-review-action' && p.kind==='key' && ['play_now','skip'].includes(p.body.action) &&
        typeof p.body.submission_id==='string' && queueOwner?.unnamed.has(p.body.submission_id.toLowerCase()))return INVALID();
    const wait = limited(p.kind);
    if (wait) return { http: 429, body: { ok: false, code: 'rate_limited', retry_after_ms: wait, local: true } };
    return go(event, board, p);
  }
  /** has the site's queue read answered ok for this pairing? At most one real call a minute; the last answer in between. */
  async function probe(event) {
    const off = { on: false, http: 0, at: 0 };
    if (offline() || typeof call !== 'function') return off;
    const board = trusted(event);
    if (!board) return off;
    if (probed && (probed.owner !== board.owner || probed.hostId !== board.hostId)) probed = null;
    if (probed?.pending) return probed.pending;
    const t = now();
    if (probed && t - probed.at < PROBE_EVERY_MS) return { on: probed.on, http: probed.http, at: probed.at };
    if (limited('read')) return probed ? { on: probed.on, http: probed.http, at: probed.at } : off;
    const mine = probed = { owner: board.owner, hostId: board.hostId, at: t, on: false, http: 0, pending: null };
    mine.pending = go(event, board, { method: 'GET', path: 'live-link-review-queue', body: undefined }).then((r) => {
      mine.pending = null;
      mine.http = r.http;
      mine.on = r.http === 200 && r.body?.ok === true && Array.isArray(r.body.result?.queue);
      return { on: mine.on, http: mine.http, at: mine.at };
    });
    return mine.pending;
  }
  /** ipcMain.handle('private-board-review-device'): never throws, never rejects */
  async function request(event, operation, q) {
    try {
      if (operation === 'call') return await device(event, q);
      if (operation === 'probe') return await probe(event);
    } catch { /* below */ }
    return operation === 'probe' ? { on: false, http: 0, at: 0 } : NONE();
  }
  return { request, reset() { probed = null; } };
}

module.exports = { createReviewDeviceLink, plan, shape, queueProjection, ALLOW, TIMEOUT_MS, QUEUE_WAIT_MS, MAX_BODY_BYTES, PER_SECOND, PROBE_EVERY_MS };
