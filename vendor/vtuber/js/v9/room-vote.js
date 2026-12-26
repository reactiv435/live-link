// A short, local audience prompt. The host owns the clock, the song boundary
// and priority over these prompts for official grades and show votes.
(function (root) {
  'use strict';
  const MAX_VOTERS = 4096, MAX_KEYS = MAX_VOTERS * 2, MOMENTUM_MS = 3000;
  const owns = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
  const validTime = t => Number.isFinite(t) && t >= 0 && t <= Number.MAX_SAFE_INTEGER - 70000;

  function comment(e) {
    if (!e || typeof e !== 'object' || Array.isArray(e) || e.type !== 'comment' ||
        typeof e.text !== 'string' || e.text.length > 150 ||
        e.test || e.demo || e.synthetic || e.simulated || e.preview || e.dryRun) return false;
    // VTMaskWire.cleanEvent strips v. Only its v2 viewer projection includes
    // all three of these fields, even when an individual field is null.
    return e.v === 2 || (!owns(e, 'v') && owns(e, 'uid') && owns(e, 'handle') && owns(e, 'avatar'));
  }

  function keys(e) {
    const ids = [];
    const uid = Number.isSafeInteger(e.uid) && e.uid > 0 ? String(e.uid) : e.uid;
    if (typeof uid === 'string' && /^[1-9]\d{0,31}$/.test(uid)) ids.push('u' + uid);
    if (typeof e.handle === 'string' && e.handle.length <= 42) {
      const handle = e.handle.trim().replace(/^@/, '').toLowerCase();
      if (/^[a-z0-9._]{1,40}$/.test(handle)) ids.push('h' + handle);
    }
    return ids;
  }

  function choice(kind, text) {
    const v = root.VTMaskWire?.voteWord ? root.VTMaskWire.voteWord(text) : text.trim();
    if (kind === 'rate') return /^(?:10|[1-9])$/.test(v) ? Number(v) : null;
    if (kind === 'fire') return /^(?:fire|🔥[\uFE0E\uFE0F]?)$/i.test(v) ? 'FIRE' : null;
    return /^(?:pile|pop)$/i.test(v) ? v.toUpperCase() : null;
  }

  function create() {
    let round = null;
    function close() {
      if (round) round.seen.clear();
      round = null;
    }
    // Advance on input or display, without a second timer. A frame timestamp
    // can just precede a comment receipt. Never rewind an ended vote.
    function advance(timeMs) {
      if (!round || !validTime(timeMs)) return;
      round.now = Math.max(round.now, timeMs);
      if (round.now >= round.expiresAt) { close(); return; }
      if (round.now >= round.endsAt && round.seen.size) round.seen.clear();
    }
    function open(kind, timeMs, options = {}) {
      if (!['rate', 'fire', 'stunt'].includes(kind) || !validTime(timeMs)) return false;
      advance(timeMs);
      if (round) return false;
      const durationMs = options?.durationMs ?? 14000, resultMs = options?.resultMs ?? 3000;
      if (!Number.isFinite(durationMs) || durationMs < 1 || durationMs > 60000 ||
          !Number.isFinite(resultMs) || resultMs < 0 || resultMs > 10000) return false;
      const endsAt = timeMs + durationMs;
      round = {
        kind, startedAt: timeMs, endsAt, expiresAt: endsAt + resultMs, now: timeMs,
        seen: new Set(), count: 0, bins: Array(10).fill(0), sum: 0, pile: 0,
        fires: [], firstRecent: 0
      };
      return true;
    }
    function cast(e, timeMs) {
      advance(timeMs);
      const r = round;
      if (!r || !validTime(timeMs) || timeMs < r.startedAt || r.now >= r.endsAt ||
          r.count >= MAX_VOTERS || !comment(e)) return false;
      const vote = choice(r.kind, e.text);
      if (vote === null) return false;
      const ids = keys(e);
      if (!ids.length || r.seen.size + ids.length > MAX_KEYS) return false;
      // A handle-only voter can acquire a UID on a later event. Remember the
      // new alias even on a repeat, so a UID-only retry cannot vote again.
      const repeat = ids.some(id => r.seen.has(id));
      for (const id of ids) r.seen.add(id);
      if (repeat) return false;
      r.count++;
      if (r.kind === 'rate') { r.bins[vote - 1]++; r.sum += vote; }
      else if (r.kind === 'fire') r.fires.push(r.now);
      else if (vote === 'PILE') r.pile++;
      return true;
    }
    function snapshot(timeMs) {
      advance(timeMs);
      const r = round;
      if (!r || !validTime(timeMs)) return null;
      const {kind, startedAt, endsAt, expiresAt, count} = r;
      const final = r.now >= endsAt;
      const out = {
        kind, startedAt, endsAt, expiresAt, count, phase: final ? 'result' : 'open',
        remainingMs: (final ? expiresAt : endsAt) - r.now
      };
      if (kind === 'rate') {
        out.bins = r.bins.slice();
        out.mean = count ? r.sum / count : null;
      } else if (kind === 'fire') {
        // Actual distinct voices in the trailing three seconds, with no goal.
        while (r.firstRecent < count && r.fires[r.firstRecent] <= r.now - MOMENTUM_MS) r.firstRecent++;
        out.momentum = count - r.firstRecent;
      } else {
        out.pile = r.pile;
        out.pop = count - r.pile;
        out.tie = final && count > 0 && out.pile === out.pop;
        out.winner = final && out.pile !== out.pop ? (out.pile > out.pop ? 'PILE' : 'POP') : null;
      }
      return out;
    }
    return {open, cast, snapshot, close};
  }

  root.RVRoomVote = Object.freeze({create});
})(globalThis);
