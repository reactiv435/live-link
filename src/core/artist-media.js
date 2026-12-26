'use strict';
// Private artist cuts only. Archive joins and host-only moments have different boundary rules.
const C = require('./clipper');

// How long the verdict cards of this song stayed on the picture after the website closed it. The end of a clip follows
// them, so an approval, a badge or a Golden Buzzer pressed at the last moment is still in it. Zero unless this PC saw
// it: the card reached the picture, and no other song was on air in those seconds. A song missing from the website's
// list is seen here, a few seconds late, so the clip stops short of it. Unknown ('?') counts as another song.
const CARD_MS = {award:11500, pass:9500, gold:14800, badge:9000};   // js/v9/review-art.js `span`
const TAIL_MAX_MS = 30000, SEEN_LATE_MS = 5000, CARD_LAG_MS = 1000;
function verdictTail(session, row, reviews, sessionEnd) {
  const start = Date.parse(row.started_at), end = Date.parse(row.ended_at), song = row.submission_id;
  if (!(end > start) || !song || !Array.isArray(session?.onAir) || !Array.isArray(session?.verdictCards)) return 0;
  let until = 0;
  for (const c of session.verdictCards.filter(c => c?.song === song && CARD_MS[c.kind] && c.at >= start && c.at <= end + 20000)
    .sort((a, b) => a.at - b.at)) until = Math.max(c.at + CARD_LAG_MS, until) + CARD_MS[c.kind];
  let limit = Math.min(until, end + TAIL_MAX_MS, sessionEnd);
  let before = null;
  for (const x of session.onAir) {
    if (!Number.isFinite(x?.at)) return 0;
    if (x.at <= end) before = x;
    else if (x.song !== null && x.song !== song) limit = Math.min(limit, x.at - SEEN_LATE_MS);
  }
  if (!before || (before.song !== null && before.song !== song)) return 0;
  return Math.max(0, Math.round(limit - end));
}

function artistPlan(r, reviews, taps, sessionEnd, opts, strict) {
  const startedAt = Date.parse(r.started_at);
  let endedAt = r.ended_at ? Date.parse(r.ended_at) : null;
  if (!strict) return C.planReview({ startedAt, endedAt }, taps, sessionEnd, opts);
  if (!Number.isFinite(startedAt) || (r.ended_at && !(endedAt > startedAt))) throw Error('Artist time window not confirmed');
  let before = -Infinity, after = Infinity, previousOpen = false;
  for (const other of reviews) {
    if (other.play_id === r.play_id) continue;
    const a = Date.parse(other.started_at), b = Date.parse(other.ended_at);
    if (!Number.isFinite(a) || a === startedAt) throw Error('Ambiguous artist start time');
    if (a > startedAt) { after = Math.min(after, a); continue; }
    if (!(b > a)) previousOpen = true;
    else before = Math.max(before, b);
  }
  // A partial list is not evidence that time outside the review belongs to this artist.
  // Keep requested padding within known gaps only. Never write the adjusted pads to settings.
  if (endedAt == null) throw Error('Waiting for artist end time');
  endedAt = Math.min(endedAt, after);
  if (before > startedAt) throw Error('Overlapping artist time windows');
  // The fragmented source may lead with an AAC packet from the previous song.
  // In the hard-cut fixture it was audible for up to ~170 ms. Guard both ends of the
  // available gap by 250 ms. Negative padding means trimming inside the artist.
  // This cannot compensate for an incorrect site delay or a missing review.
  const startGap = previousOpen || !Number.isFinite(before) ? 0 : startedAt - before;
  const endGap = !Number.isFinite(after) ? 0 : after - endedAt;
  const padStartMs = Math.min(opts.padStartMs, startGap - 250);
  const tail = Number(opts.verdictTailMs) || 0;
  const padEndMs = tail > 0 ? Math.min(tail, Number.isFinite(after) ? endGap - 250 : tail) : Math.min(opts.padEndMs, endGap - 250);
  return C.planReview({startedAt, endedAt}, taps, sessionEnd, {...opts,padStartMs,padEndMs});
}

// Time ranges are in the review clock. Do not infer a dropout by comparing
// wall duration with encoded duration. Calibration and sample clocks differ.
function recordedRanges(timeline, window) {
  const ranges = [];
  for (const p of timeline) {
    const from = Math.max(window.from, p.wallStart), to = Math.min(window.to, p.wallEnd);
    // Use exactly the same minimum viable media length as the cut itself.
    if (!(to > from) || !C.cutsFor([p], from, to).length) continue;
    const last = ranges[ranges.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else ranges.push({from, to});
  }
  return ranges;
}

function gapMs(timeline, bounds) {
  const available = recordedRanges(timeline, bounds).reduce((ms, span) => ms + span.to - span.from, 0);
  const missing = Math.round(bounds.to - bounds.from - available);
  // Ignore gaps below the minimum viable cut and fractional frame rounding.
  return missing >= 500 ? missing : 0;
}

// The highlight must fit inside this review even if the selected moment or
// entire ending was lost. Pull the last *recorded* minute, then use the
// strongest complete earlier segment. Never assign taps from missing footage.
function recordedHighlight(plan, tl, taps, opts) {
  if (!plan.hot) return plan;
  const ranges = recordedRanges(tl, plan.full);
  if (!ranges.length) throw new Error('No usable review footage');
  const complete = part => ranges.some(p => part.from >= p.from && part.to <= p.to);
  if (complete(plan.hot) && complete(plan.verdict)) return plan;

  const verdict = {from: ranges.at(-1).to, to: ranges.at(-1).to};
  let need = plan.verdict.to - plan.verdict.from;
  for (let i = ranges.length - 1; i >= 0 && need > 0; i--) {
    const p = ranges[i], len = Math.min(need, p.to - p.from);
    verdict.from = p.to - len;
    need -= len;
  }
  const hotMs = plan.hot.to - plan.hot.from;
  const before = verdict.from - (opts.minHotGapSec ?? C.DEFAULTS.minHotGapSec) * 1000;
  const after = plan.full.from + 5000;
  let hot = null, hotWeight = 0, distance = Infinity;
  const consider = (from, w) => {
    const d = Math.abs(from - plan.hot.from);
    if (!hot || w > hotWeight || (w === hotWeight && d < distance)) {
      hot = {from, to: from + hotMs};
      hotWeight = w;
      distance = d;
    }
  };
  for (const p of ranges) {
    const lo = Math.ceil(Math.max(p.from, after)), hi = Math.floor(Math.min(p.to, before) - hotMs);
    if (hi < lo) continue;
    const near = Math.max(lo, Math.min(plan.hot.from, hi));
    // An edge not aligned to a whole second can only claim fully included tap buckets.
    const weight = from => {
      let sum = 0;
      for (let t = Math.ceil(from / 1000); (t + 1) * 1000 <= from + hotMs; t++)
        sum += Math.max(0, Number(taps?.[t]) || 0);
      return sum;
    };
    consider(near, weight(near));
    for (let start = Math.ceil(lo / 1000) * 1000; start <= hi; start += 1000)
      consider(start, weight(start));
  }
  // When no continuous early excerpt fits, use only the recorded ending.
  return {...plan, verdict, hot, hotWeight, posterAt: hot ? (hot.from + hot.to) / 2 : verdict.from};
}

// A new direct stream may have another resolution or pixel shape. Fit each
// decoded input to the first canvas with centered bars, keeping its proportions.
function artistCanvas(probe) {
  const src = C.parseProbe(probe);
  const stream = /Video:[^\r\n]*?\bSAR\s+(\d+):(\d+)\b/i.exec(String(probe));
  let n = Number(stream?.[1]), d = Number(stream?.[2]);
  if (!(n >= 1 && n <= 65535 && d >= 1 && d <= 65535)) n = d = 1;
  return {width:src.width, height:src.height, n, d};
}

// The concat demuxer truncates audio at fragmented MP4 outpoints. A stream-copy
// also exposes pictures before the first cut. Seek near each start, let the decoder
// discard preroll, trim each input separately, then concatenate decoded streams.
function artistArgs(cuts, output, audio, canvas) {
  if (!cuts.length || cuts.length > 32) throw Error('Artist cut needs 1 to 32 contiguous media pieces');
  const args=['-hide_banner','-loglevel','error','-nostdin','-y','-filter_threads','1','-filter_complex_threads','1'];
  const fit = cuts.length > 1 && canvas ? C.scaleForCanvas(canvas) : null;
  let inputs='', filters='', duration=0;
  for (const [i,c] of cuts.entries()) {
    const len = Math.round(1000*(c.outSec-c.inSec))/1000;
    if (!Number.isFinite(len) || len<=0 || !(c.inSec>=0) || !c.file) throw Error('Invalid artist cut');
    duration+=len;
    args.push('-threads','1','-ss', String(c.inSec),'-t',String(len),'-i',c.file);
    const source = '['+i+':v:0]';
    const picture = fit ? '[pic'+i+']' : source;
    if (fit) filters += source+fit+picture+';';
    inputs += picture+(audio?'['+i+':a:0]':'');
  }
  if(cuts.length===1) {
    args.push('-map','0:v:0');
    if(audio)args.push('-map','0:a:0');
  } else {
    args.push('-filter_complex', filters+inputs+'concat=n='+cuts.length+':v=1:a='+(audio?'1[v][a]':'0[v]'),'-map','[v]');
    if(audio)args.push('-map','[a]');
  }
  args.push('-t', duration.toFixed(3),'-c:v','libx264','-threads:v','2','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-fps_mode','vfr');
  if(audio) args.push('-c:a','aac','-b:a','128k');
  args.push('-movflags','+faststart',output);
  if (args.join(' ').length>28000) throw Error('Artist input path limit exceeded');
  return args;
}
// A valid highlight receipt proves a play exists. It does not certify the
// time range of the full file kept locally. Check it against this response.
function retryReview(row, saved, reviews, sessionEnd, opts) {
  const start=Date.parse(row.started_at), end=Date.parse(row.ended_at);
  const old=saved.fullWindow, delayMs=saved.recipe?.delay_ms;
  if (saved.retryFolder != null && (typeof saved.retryFolder !== 'string' || !/^retry-[0-9A-Za-z]{6}$/.test(saved.retryFolder)))
    return {reason:'identity'};
  if (old?.submission!=null && row.submission_id!==old.submission) return {reason:'identity'};
  if (!Number.isFinite(saved.playStart) || !(saved.playEnd > saved.playStart) ||
      !Number.isFinite(saved.playEnd) || !Number.isFinite(delayMs)) return {reason:'unverified'};
  if (start!==saved.playStart) return {reason:'changed'};
  if (row.ended_at==null) return {reason:'waiting'};
  if (end!==saved.playEnd) return {reason:'changed'};
  try {
    // Use the original stream delay. A new host preference on restart cannot
    // change the relationship between the recording and the website clock.
    const plan=artistPlan(row,reviews,{},sessionEnd,{...opts,delayMs},true);
    if (!plan || !(plan.full.to>plan.full.from)) return {reason:'changed'};
    const rebuild={...plan.full,delayMs,submission:row.submission_id??null};
    if (!old) return {reason:'legacy',rebuild};
    if (old.delayMs!==delayMs || !Number.isFinite(old.from) || !Number.isFinite(old.to) ||
        old.from>=old.to) return {reason:'unverified'};
    if (old.from<plan.full.from || old.to>plan.full.to) return {reason:'range',rebuild};
    return {reason:null,rebuild};
  } catch { return {reason:'changed'}; }
}
module.exports={artistPlan,verdictTail,artistArgs,retryReview,artistCanvas,recordedHighlight,gapMs};

