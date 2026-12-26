'use strict';
// "Try a viewer" (Dec 24 evening): in practice there is no TikTok LIVE, so nobody could ever walk in. These made-up viewers
// come by the road a real comment takes: the real Audience (core/audience.js) and the real roll call (core/rollcall.js),
// with a pretend answer here in place of the website's. Nothing is counted, saved or sent off this PC.
//   room() -> a key while practice may run (paired, the picture on, no TikTok room), else null. When it changes, all go home.
//   post(event) -> what the real Audience and roll call would hand to the picture
const { Audience } = require('./audience');
const { createRollCall } = require('./rollcall');
const { buildRoll } = require('./vtuber-link');
const FIRST = ['Disco', 'Neon', 'Captain', 'Turbo', 'Sir', 'Cosmic', 'Bubble', 'Midnight', 'Lady', 'Glitter', 'Doctor', 'Velvet'];
const LAST = ['Waffle', 'Pickle', 'Otter', 'Noodle', 'Biscuit', 'Cactus', 'Pancake', 'Llama', 'Muffin', 'Walrus', 'Taco', 'Penguin', 'Dumpling'];
const EMOJI = ['\u{1F525}', '\u{1F389}', '\u{1F49C}', '[laughcry]', '\u{1F44B}'];
const SEATS = 30, COMPANY = 5, ROLL_MS = 20000, WATCH_MS = 1000;
const OFF = 'Practice only: start the portrait first. Off while a TikTok LIVE is connected.';

function createPracticeRoom({ room, post, now = Date.now, setTimeout: setT = setTimeout, clearTimeout: clearT = clearTimeout }) {
  const later = (fn, ms) => { const h = setT(fn, ms); h?.unref?.(); return h; };
  let audience = null, roll = null, key = null, watch = null, made = Math.floor(Math.random() * 156), rollNo = 0;
  const here = new Map();                                  // uid -> the made-up viewer, oldest first
  const open = () => key !== null && room() === key;

  function someone() {
    const n = made++;                                      // 12 and 13 share no factor: 156 different names in a row
    return { userId: '7' + String(499000000000000000n + BigInt(n)), name: FIRST[n % 12] + ' ' + LAST[n % 13],
      handle: (FIRST[n % 12] + '_' + LAST[n % 13]).toLowerCase() };
  }
  const says = (who, text) => { audience.comment({ ...who, text }, false); roll.comment({ ...who, text }); };
  function arrive(text) { const who = someone(); here.set(who.userId, who); says(who, text); return who; }

  // The three answers the website would give, for the made-up viewers only.
  function answers() {
    const present = new Map();
    return async (fn, body) => {
      if (fn === 'live-link-rollcall-start') { present.clear(); return { http: 200, body: { rollcall_id: 'practice-' + ++rollNo, server_time: now(), ends_at: now() + ROLL_MS } }; }
      if (fn === 'live-link-rollcall-checkin') {
        for (const c of body.comments) { const who = here.get(c.tiktok_user_id); if (who) present.set(who.userId, { username: who.name, tiktok_handle: who.handle }); }
        return { http: 200, body: { present: [...present.values()], present_count: present.size } };
      }
      if (fn === 'live-link-rollcall-end') return { http: 200, body: { present_count: present.size, moved: 0 } };
      return { http: 404, body: {} };
    };
  }
  function begin() {
    const next = room();
    if (key !== null && key !== next) end();
    if (typeof next !== 'string' || !next) return false;
    if (key !== null) return true;
    key = next;
    audience = new Audience({ now, later, cancel: clearT, post, walkIn: true, permitted: () => (open() ? key : null) });
    roll = createRollCall({ api: answers(), live: open, roomKey: () => (open() ? key : null), now, setTimeout: setT, clearTimeout: clearT,
      send: (type, fields) => { const msg = buildRoll(type, fields); return !!msg && post(msg); } });
    const look = () => { if (open()) watch = later(look, WATCH_MS); else end(); };
    watch = later(look, WATCH_MS);
    return true;
  }
  function end() {
    if (key === null) return;
    const board = roll.status().running;
    clearT(watch); watch = null; key = null; here.clear();
    roll.stop(); if (board) post(buildRoll('rollcall', { phase: 'end', count: 0, moved: 0 }));
    audience.clear(); audience.stopTimers();
    audience = roll = null;
  }
  const no = (text) => ({ ok: false, text }), yes = (text) => ({ ok: true, text });
  function press(kind) {
    if (!['here', 'emoji', 'roll', 'bye'].includes(kind)) return no('');
    if (!begin()) return no(OFF);
    if (kind === 'bye') {
      const who = [...here.values()].at(-1);
      if (!who) return no('Nobody to say bye. Press Comment first.');
      says(who, 'bye'); here.delete(who.userId);
      return yes(who.name + ' says bye.');
    }
    if (kind === 'roll') {
      if (roll.status().running) return no('A roll call is already running.');
      roll.start({ seconds: 30 });                         // (its shortest; the pretend answer makes it 20)
      const room = [...here.values()];
      while (here.size < COMPANY) arrive('HERE');
      for (const who of room) says(who, 'HERE');
      return yes('Practice roll call: 20 seconds. Comment brings a late one.');
    }
    if (here.size >= SEATS) return no('All 30 seats are taken. Press Bye first.');
    const text = kind === 'here' ? 'HERE' : EMOJI[made % EMOJI.length], who = arrive(text);
    return yes(who.name + (kind === 'here' ? ' says here.' : ' sends an emoji.') + ' Made up, counts for nothing.');
  }
  return { press, stop: end, count: () => here.size };
}
module.exports = { createPracticeRoom };
