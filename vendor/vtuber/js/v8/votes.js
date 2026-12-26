// V8 ENGINE: a chat poll. Pure UMD, no DOM, no clock of its own, seeded (js/v8/README.md, section 3).
//
//   const votes = VTVotes.create({ seed });
//   votes.start({ question: 'What colour?', options: ['Hot Pink', 'Gold', { label: 'Ice', words: ['blue'], action: { colour: '#59f2ff' } }], seconds: 30 }, t)
//   votes.cast('viewer-id', '2', t);   votes.cast({ id: 'x', name: 'sam' }, 'gold', t);
//   const v = votes.step(t);           // options with counts and shares, seconds left, and the result when it is over
//
// One vote per viewer, the last one counts. A vote is the option's number or its word as the WHOLE comment, so normal
// chat ("that was 2 good") does not vote. The engine never reads or keeps any other comment text (a viewer's NAME is kept
// only for the length of one poll, for a trivia / prediction shout-out, and only when the page passes it).
//
// DEC 9 (dec9-votes): a vote has a `kind` (no kind = 'poll', exactly as before):
//   poll       2-4 answers (as ever)
//   verdict    2 answers, Hit or Miss / Fire or Trash: the page draws it as a split card with a reveal
//   pick       2-4 answers that each change something (the world, the look, the next hand power): `action` is the page's
//   song-next  "Whose song is up next?": 2-4 songs; an option may carry `sub` (the artist) and `ref` (the song's id)
//   rate       "Rate this song 1-10": no options given; chat types 1..10 (also "8/10"); the result is the AVERAGE
//   trivia     2-4 answers and `answer` (0-based): the result names who got it right (`winners`, first to answer first)
//   predict    2-4 answers, no answer known yet: the result is chat's call; settle(i, t) later (the host: "it did drop")
//              names who called it (a shout-out, `shout` in the state, SHOUT_FOR seconds)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTVotes = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const RESULT_FOR = 6;          // s the result stays in the state (a poll; the other kinds below)
  const RESULT_KIND = { poll: 6, pick: 6, verdict: 7, rate: 8, trivia: 9, predict: 7, 'song-next': 10 };
  const SHOUT_FOR = 8;           // s a prediction's shout-out stays in the state
  const SETTLE_WINDOW = 20 * 60; // s after a prediction closes that it can still be settled
  const KINDS = Object.keys(RESULT_KIND);
  const NAMES_MAX = 12;          // names a shout-out carries at most

  // The votes the "random vote every few minutes" switch draws from. `action` is the page's business.
  const DEFAULT_VOTES = [
    { id: 'boss', question: 'Fight the Mask in a boss battle?', options: [{ label: 'Fight', words: ['yes', 'fight'], action: 'boss' }, { label: 'Mercy', words: ['no', 'mercy'], action: null }], seconds: 30, needsNoSong: true },
    { id: 'size', question: 'What do we do to him?', options: [{ label: 'Shrink', words: ['small', 'tiny'], action: 'shrink' }, { label: 'HUGE', words: ['big', 'giant'], action: 'huge' }, { label: 'Leave him', words: ['leave', 'nothing'], action: null }], seconds: 30 },
    { id: 'colour', question: 'What colour should he be?', options: [{ label: 'Hot Pink', words: ['pink'], action: { colour: '#ff2d95' } }, { label: 'Gold', action: { colour: '#ffb52e' } }, { label: 'Ice', words: ['blue'], action: { colour: '#59f2ff' } }, { label: 'Crimson', words: ['red'], action: { colour: null } }], seconds: 30 },
    { id: 'power', question: 'Which power next?', options: [{ label: 'Goo', action: { puppet: 'goo' } }, { label: 'Fire', action: { puppet: 'fire' } }, { label: 'Melt', action: { puppet: 'melt' } }, { label: 'Crack', action: { puppet: 'crack' } }], seconds: 25 },
  ];

  /** a comment as a vote key: lower case, no leading ! or #, keycap digits to digits, spaces squeezed; '' when it is not a short answer */
  function norm(text) {
    if (text == null) return '';
    let s = String(text).normalize('NFKC').replace(/[️⃣]/g, '').toLowerCase().trim();
    s = s.replace(/^[!#]+/, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
    return s.length > 40 ? '' : s;
  }
  /** a rating comment -> 1..10, or 0 when it is not one ("7", "7/10", "10 / 10", a keycap 7, "!8"). A decimal is not a vote. */
  function rating(text) {
    const s = norm(text); if (!s) return 0;
    const m = /^(10|[1-9])(?:\s*\/\s*10)?$/.exec(s);
    return m ? Number(m[1]) : 0;
  }
  const tidyName = (n) => String(n == null ? '' : n).replace(/^@+/, '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 32);

  function create({ seed = 20261120 } = {}) {
    let s0 = seed | 0;
    const rnd = () => { s0 = (s0 + 0x6D2B79F5) | 0; let t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let poll = null, result = null, ev = [], now = null, recent = [], pending = null, shout = null;
    const lastAt = new Map();       // the random picker: when a vote (by its key) last ran, for a vote's own `every`
    const push = (e) => { e.t = now; ev.push(e); };

    function start(def, t) {
      now = t;
      if (!def || (poll && !poll.done)) return false;
      const kind = def.kind == null ? 'poll' : String(def.kind);
      if (!KINDS.includes(kind) || !def.question) return false;
      let options;
      if (kind === 'rate') {
        options = [];
        for (let n = 1; n <= 10; n++) options.push({ n, label: String(n), sub: '', ref: null, keys: new Set(), action: n, votes: 0 });
      } else {
        const raw = Array.isArray(def.options) ? def.options : [];
        if (raw.length < 2 || raw.length > 4) return false;
        if (kind === 'verdict' && raw.length !== 2) return false;
        options = raw.map((o, i) => {
          const label = String(typeof o === 'string' ? o : o.label);
          const keys = new Set([String(i + 1), norm(label)]);
          if (o && Array.isArray(o.words)) for (const w of o.words) keys.add(norm(w));
          keys.delete('');
          return {
            n: i + 1, label, keys, votes: 0,
            sub: o && typeof o === 'object' && typeof o.sub === 'string' ? o.sub.slice(0, 60) : '',
            ref: o && typeof o === 'object' && o.ref != null ? o.ref : null,
            action: o && typeof o === 'object' && 'action' in o ? o.action : label,
          };
        });
        // a word that would mean two options means none
        const seen = new Map();
        for (const o of options) for (const k of o.keys) seen.set(k, (seen.get(k) || 0) + 1);
        for (const o of options) for (const k of [...o.keys]) if (seen.get(k) > 1) o.keys.delete(k);
      }
      let answer = -1;
      if (kind === 'trivia') { answer = Number.isInteger(def.answer) ? def.answer : -1; if (answer < 0 || answer >= options.length) return false; }
      const seconds = clamp(Number(def.seconds) || 30, 5, 300);
      poll = { id: def.id != null ? def.id : null, kind, ref: def.ref != null ? def.ref : null, question: String(def.question), options, at: t, seconds, by: new Map(), names: new Map(), order: [], total: 0, sum: 0, lead: -1, last5: false, done: false, answer, resultFor: Number(def.resultFor) > 0 ? clamp(Number(def.resultFor), 2, 30) : RESULT_KIND[kind] };
      result = null;
      push({ type: 'vote-start', id: poll.id, kind, question: poll.question, options: options.map((o) => o.label), seconds });
      return true;
    }

    function cast(viewer, text, t) {
      if (!poll || poll.done || t - poll.at >= poll.seconds) return -1;
      const id = viewer && typeof viewer === 'object' ? viewer.id : viewer;
      if (id == null) return -1;
      let i = -1;
      if (poll.kind === 'rate') { const r = rating(text); i = r ? r - 1 : -1; }
      else { const key = norm(text); if (!key) return -1; i = poll.options.findIndex((o) => o.keys.has(key)); }
      if (i < 0) return -1;
      now = t;
      const sid = String(id), had = poll.by.get(sid);
      if (viewer && typeof viewer === 'object' && viewer.name) poll.names.set(sid, tidyName(viewer.name));
      if (had === i) return i;
      if (had != null) { poll.options[had].votes--; poll.sum -= had + 1; } else { poll.total++; }
      poll.by.set(sid, i); poll.options[i].votes++; poll.sum += i + 1;
      // the order viewers landed on their CURRENT answer (a change goes to the back): who got the trivia first
      const was = poll.order.indexOf(sid); if (was >= 0) poll.order.splice(was, 1); poll.order.push(sid);
      push({ type: 'vote-cast', option: i, changed: had != null, value: poll.kind === 'rate' ? i + 1 : undefined });
      return i;
    }

    function cancel(t) { now = t; if (poll && !poll.done) { poll = null; result = null; push({ type: 'vote-clear' }); return true; } return false; }

    function leader() {
      if (!poll || !poll.total || poll.kind === 'rate') return -1;
      let best = -1, n = 0, tie = false;
      poll.options.forEach((o, i) => { if (o.votes > n) { n = o.votes; best = i; tie = false; } else if (o.votes === n && n > 0) tie = true; });
      return tie ? -1 : best;
    }
    const avgOf = (p) => (p.total ? Math.round((p.sum / p.total) * 10) / 10 : 0);
    /** the names of the viewers on answer i, first to land first (only viewers whose name the page passed) */
    function namesOn(p, i, max = NAMES_MAX) {
      const out = []; let n = 0;
      for (const sid of p.order) if (p.by.get(sid) === i) { n++; const nm = p.names.get(sid); if (nm && out.length < max) out.push(nm); }
      return { names: out, n };
    }

    function step(t) {
      now = t;
      if (poll && !poll.done) {
        const left = poll.seconds - (t - poll.at);
        const l = leader();
        if (l !== poll.lead) { poll.lead = l; if (l >= 0) push({ type: 'vote-lead', option: l }); }
        if (!poll.last5 && left <= 5 && left > 0) { poll.last5 = true; push({ type: 'vote-last5' }); }
        if (left <= 0) {
          poll.done = true;
          let winner = -1, tie = false;
          if (poll.kind !== 'rate' && poll.total > 0) {
            const top = Math.max(...poll.options.map((o) => o.votes)), tops = poll.options.map((o, i) => (o.votes === top ? i : -1)).filter((i) => i >= 0);
            tie = tops.length > 1; winner = tie ? tops[Math.floor(rnd() * tops.length)] : tops[0];
          }
          const o = winner >= 0 ? poll.options[winner] : null;
          result = { winner, label: o ? o.label : null, sub: o ? o.sub : '', ref: o ? o.ref : null, action: o ? o.action : null, votes: o ? o.votes : 0, total: poll.total, tie, at: poll.at + poll.seconds };
          if (poll.kind === 'rate') { result.avg = avgOf(poll); result.action = poll.total ? result.avg : null; }
          if (poll.kind === 'trivia') { const w = namesOn(poll, poll.answer); result.answer = poll.answer; result.answerLabel = poll.options[poll.answer].label; result.winners = w.names; result.nRight = w.n; }
          if (poll.kind === 'predict' && poll.total > 0) {
            const picks = poll.options.map((_, i) => namesOn(poll, i, 40));
            pending = { id: poll.id, question: poll.question, labels: poll.options.map((x) => x.label), picks, at: result.at };
          }
          push({ type: 'vote-end', id: poll.id, kind: poll.kind, ref: poll.ref, winner, label: result.label, sub: result.sub, optRef: result.ref, action: result.action, tie, avg: result.avg, total: poll.total });
        }
      }
      if (poll && poll.done && result && t - result.at >= poll.resultFor) { poll = null; result = null; push({ type: 'vote-clear' }); }
      if (shout && t - shout.at >= SHOUT_FOR) shout = null;
      const events = ev; ev = [];
      const sh = shout ? { kind: shout.kind, question: shout.question, label: shout.label, names: shout.names.slice(), n: shout.n, age: t - shout.at } : null;
      if (!poll) return { t, active: false, id: null, kind: null, question: null, options: [], total: 0, left: 0, k: 0, result: null, shout: sh, events };
      const lead = poll.done ? (result ? result.winner : -1) : poll.lead;
      const left = clamp(poll.seconds - (t - poll.at), 0, poll.seconds);
      const out = {
        t, active: !poll.done, id: poll.id, kind: poll.kind, ref: poll.ref, question: poll.question,
        options: poll.options.map((o, i) => ({ n: o.n, label: o.label, sub: o.sub, ref: o.ref, votes: o.votes, share: poll.total ? o.votes / poll.total : 0, leading: i === lead })),
        total: poll.total, left, k: 1 - left / poll.seconds, seconds: poll.seconds, resultFor: poll.resultFor,
        result: result ? Object.assign({}, result, { age: t - result.at, winners: result.winners ? result.winners.slice() : undefined }) : null,
        shout: sh, events,
      };
      if (poll.kind === 'rate') out.avg = avgOf(poll);
      if (poll.kind === 'trivia' && poll.done) out.answer = poll.answer;
      return out;
    }

    /** a prediction's outcome, called later by the host (within SETTLE_WINDOW of its close): option i came true.
     *  -> { label, names, n } and a shout-out in the state, or null (no prediction waiting, too late, a wrong number) */
    function settle(i, t) {
      now = t;
      if (!pending || t - pending.at > SETTLE_WINDOW || !Number.isInteger(i) || i < 0 || i >= pending.labels.length) return null;
      const p = pending, got = p.picks[i]; pending = null;
      shout = { kind: 'predict', question: p.question, label: p.labels[i], names: got.names.slice(0, NAMES_MAX), n: got.n, at: t };
      push({ type: 'vote-settle', id: p.id, option: i, label: shout.label, n: got.n });
      return { label: shout.label, names: shout.names.slice(), n: got.n };
    }
    /** the prediction waiting for its outcome (the host's buttons), or null */
    function pendingPrediction(t) { return pending && (t == null || t - pending.at <= SETTLE_WINDOW) ? { id: pending.id, question: pending.question, labels: pending.labels.slice(), age: t == null ? 0 : t - pending.at } : null; }

    /** one vote from the list for the "random vote" switch: not one of the last two, no boss vote while a song plays or a fight is on.
     *  DEC 9: a vote may say `every` (s): it is not drawn again sooner than that after it last RAN (votes.ran(key, t) / a start
     *  through this engine); `needsSong`: only while a song is on air; `can(def)` (the page): false = not now. */
    function pickRandom(list, { songPlaying = false, fight = false, t = null, can = null, song = null } = {}) {
      const onAir = song == null ? songPlaying : !!song;
      const keyOf = (d) => (d.id != null ? d.id : d.question);
      const all = (list && list.length ? list : DEFAULT_VOTES).filter((d) => !((songPlaying || fight) && (d.needsNoSong || d.id === 'boss'))
        && !(d.needsSong && !onAir)
        && !(t != null && Number(d.every) > 0 && lastAt.has(keyOf(d)) && t - lastAt.get(keyOf(d)) < Number(d.every))
        && !(typeof can === 'function' && can(d) === false));
      if (!all.length) return null;
      let pool = all.filter((d) => !recent.includes(keyOf(d)));
      if (!pool.length) pool = all.filter((d) => keyOf(d) !== recent[recent.length - 1]);
      if (!pool.length) pool = all;
      const pick = pool[Math.floor(rnd() * pool.length)];
      recent.push(keyOf(pick)); if (recent.length > 2) recent.shift();
      return pick;
    }
    /** a vote (by its id) ran at t: the random picker's `every` counts from here (a board button counts too) */
    function ran(key, t) { if (key != null && Number.isFinite(t)) lastAt.set(key, t); }

    return { start, cast, cancel, step, settle, pendingPrediction, pickRandom, ran, rnd, get active() { return !!(poll && !poll.done); }, get kind() { return poll ? poll.kind : null; } };
  }

  /**
   * The "random vote every few minutes" switch as a clock: tell it each frame what is going on, it says when a vote is due.
   *   const sched = VTVotes.scheduler({ every: 240, first: 90 });
   *   if (sched.due(t, { on, busy })) votes.start(votes.pickRandom(null, { songPlaying }), t);
   * busy = a vote, a fight or anything else that should not be talked over; a due vote waits for it and then 10 s more.
   */
  function scheduler({ every = 240, first = null } = {}) {
    let next = null, wasOn = false;
    return {
      due(t, { on = true, busy = false } = {}) {
        if (!on) { wasOn = false; next = null; return false; }
        if (!wasOn) { wasOn = true; next = t + (first != null ? first : every); }
        if (busy) { if (next < t + 10) next = t + 10; return false; }
        if (t >= next) { next = t + every; return true; }
        return false;
      },
      get next() { return next; },
    };
  }

  return { create, scheduler, norm, rating, DEFAULT_VOTES, RESULT_FOR, RESULT_KIND, SHOUT_FOR, SETTLE_WINDOW, KINDS };
});
