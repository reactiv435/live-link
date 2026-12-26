'use strict';

// One safe name for every card on the picture.
//
// The events the website writes carry account names. An account name is made at sign-up: what was typed there, else
// the full name from Google, else the first part of the email address. It can be a person's real full name, so it must
// not appear on stream. LIVE Link therefore never shows the name inside an event. It asks the public tables by number:
//   1. the name an admin set on the song      submissions_public.artist_name_override
//   2. the artist name on the profile         profiles.artist_name
//   3. nothing found, or no answer            a safe word: "An artist", and for a boost "A fan"
// It only reads, through the feed's own door, and it has no way to ask for the account name.
const path = require('node:path');

const SAFE_NAMES = true;    // false = the names inside the events again, as before. They can be real full names.
const NAME_LOOKUP = true;   // false = the website is not asked. Every card uses the safe word.

const ARTIST = 'An artist', FAN = 'A fan', HOST = 'The host';
const TRIES = 2, TRY_MS = 2500, ALL_MS = 5000;   // two tries and five seconds in all, then the card goes on
const KEEP_MS = 10 * 60000, KEEP = 400;          // a song or a person is asked for once, then remembered for a while
const WAITING = ['pending', 'accepted'];         // a submission that is really waiting in the host's queue

const numberOf = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v) ? v : '');
// The same cleaning as private-review-data.js. A web address, an email address or an id is never a name.
function label(v, max) {
  if (typeof v !== 'string') return '';
  const s = v.slice(0, 2048).normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return /[<>]|https?:\/\/|www\.|\S+@\S+\.\S+|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i.test(s) ? '' : Array.from(s).slice(0, max).join('');
}

// The word check of the show opening. It ships with the picture, so its place differs in an installed copy.
// Without it this side says nothing: the picture checks every boost once more before it draws.
let words;
function rude(s) {
  if (words === undefined) {
    words = null;
    for (const dir of [path.join(__dirname, '..', '..', 'vendor', 'vtuber'), process.resourcesPath && path.join(process.resourcesPath, 'vtuber')]) {
      try { words = require(path.join(dir, 'js', 'v9', 'hatter-countdown.js')).isRude; break; } catch { /* the next place */ }
    }
  }
  return typeof words === 'function' && words(s) === true;
}

class ShowNames {
  /** get(query) -> rows: ShowFeed._get, the read the app already uses. mono(): milliseconds that only go up. */
  constructor({ get, mono, later, clear } = {}) {
    this.get = get;
    this.mono = mono || (() => performance.now());
    this.later = later || setTimeout; this.clear = clear || clearTimeout;
    this.songs = new Map(); this.people = new Map(); this.pages = new Map();
    this.quietUntil = -Infinity;     // the website said "too many questions": nobody asks before this
  }

  /**
   * The names for a group of cards, in one read for the songs and one for the people.
   * song(id)   -> { found, title, artist, by } or null when the website gave no answer (by = the account's number)
   * person(id) -> the artist name ('' = they never chose one) or null when there was no answer
   * page(slug) -> the same, by the artist's page name
   */
  async look({ songs = [], people = [], pages = [] } = {}, limitMs = ALL_MS) {
    const until = this.mono() + limitMs;
    const need = (list, map) => [...new Set(list.map(numberOf).filter(Boolean))].filter((id) => !this._known(map, id));
    const ask = need(songs, this.songs);
    if (ask.length) {
      const rows = await this._read('submissions_public?select=id,title,artist_name_override,user_id&id=in.(' + ask.join(',') + ')&limit=' + ask.length, until);
      if (rows) for (const id of ask) {
        const row = rows.find((r) => r && r.id === id);
        this._keep(this.songs, id, row ? { found: true, title: label(row.title, 80), set: label(row.artist_name_override, 36), by: numberOf(row.user_id) } : { found: false });
      }
    }
    const by = songs.map((id) => this._known(this.songs, id)).filter((s) => s && !s.set).map((s) => s.by);
    await Promise.all([this._profiles('user_id', need([...people, ...by], this.people), this.people, until),
      this._profiles('slug', need(pages, this.pages), this.pages, until)]);
    const name = (map, id) => { const x = this._known(map, numberOf(id)); return x ? x.artist : null; };
    // What is known now is written down now, so a card can never change its name later.
    const said = new Map(songs.map((id) => {
      const s = this._known(this.songs, numberOf(id));
      return [id, !s ? null : !s.found ? { found: false } : { found: true, title: s.title, artist: s.set || name(this.people, s.by) || '', by: s.by }];
    }));
    const fans = new Map(people.map((id) => [id, name(this.people, id)])), slugs = new Map(pages.map((id) => [id, name(this.pages, id)]));
    return { song: (id) => said.get(id) || null, person: (id) => fans.get(id) ?? null, page: (id) => slugs.get(id) ?? null };
  }

  /** One person's artist name: '' when they never chose one, null without an answer. Never an error. */
  async person(id, limitMs = ALL_MS) { return (await this.look({ people: [id] }, limitMs)).person(id); }

  /**
   * The song number of a New submission. Its event has none, but the song was written in the same moment. Two songs
   * with that time, a song that is not waiting, or no answer: '' and then there is no card.
   */
  async arrival(host, made) {
    if (!numberOf(host) || typeof made !== 'string' || !Number.isFinite(Date.parse(made))) return '';
    const rows = await this._read('submissions?select=id,status,created_at&host_id=eq.' + encodeURIComponent(host) + '&created_at=eq.' + encodeURIComponent(made) + '&limit=2', this.mono() + ALL_MS);
    const row = rows && rows.length === 1 ? rows[0] : null;
    return row && WAITING.includes(row.status) && Date.parse(row.created_at) === Date.parse(made) ? numberOf(row.id) : '';
  }

  /**
   * The song vote's choices [{ id, title, artist }], safe to draw. The website sends the account name with each song.
   * Here it only tells which songs belong to one account. One of those stays, picked at random, with a safe name.
   */
  async choices(list, rnd = Math.random) {
    if (!SAFE_NAMES) return list;
    const got = await this.look({ songs: list.map((c) => c.id) }), accounts = new Map();
    for (const c of list) {
      const key = got.song(c.id)?.by || c.artist.toLowerCase();
      if (accounts.has(key)) accounts.get(key).push(c); else accounts.set(key, [c]);
    }
    return [...accounts.values()].map((songs) => songs[Math.floor(rnd() * songs.length)])
      .map((c) => ({ id: c.id, title: c.title, artist: got.song(c.id)?.artist || ARTIST }));
  }

  async _profiles(key, ids, map, until) {
    if (!ids.length) return;
    const rows = await this._read('profiles?select=' + key + ',artist_name&' + key + '=in.(' + ids.join(',') + ')&limit=' + ids.length, until);
    if (rows) for (const id of ids) this._keep(map, id, { artist: label(rows.find((r) => r && r[key] === id)?.artist_name, 36) });
  }

  _known(map, id) { const x = map.get(id); return x && this.mono() - x.at < KEEP_MS ? x : null; }
  _keep(map, id, value) {
    map.delete(id); map.set(id, { ...value, at: this.mono() });
    if (map.size > KEEP) map.delete(map.keys().next().value);
  }

  /** The rows, or null when there was no answer in time. A refusal (4xx) is not asked again. */
  async _read(query, until) {
    if (!NAME_LOOKUP || !this.get) return null;
    for (let n = 0; n < TRIES; n++) {
      const left = until - this.mono();
      if (left <= 0 || this.mono() < this.quietUntil) return null;
      let timer = null;
      try {
        const rows = await Promise.race([this.get(query), new Promise((_, no) => {
          timer = this.later(() => no(new Error('no answer')), Math.min(left, TRY_MS));
          timer?.unref?.();
        })]);
        return Array.isArray(rows) ? rows : null;
      } catch (e) {
        if (e?.retryAfterMs > 0) this.quietUntil = this.mono() + e.retryAfterMs;
        if (e?.status >= 400 && e.status < 500) return null;
      } finally { this.clear(timer); }
    }
    return null;
  }
}

module.exports = { ShowNames, SAFE_NAMES, NAME_LOOKUP, ARTIST, FAN, HOST, rude, label };
