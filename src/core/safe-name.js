'use strict';
// Names on the picture (Dec 25): everybody who joins or says anything is shown with their TikTok name, without the host
// doing anything. A name with a slur or a sexual word goes out as "Guest 12" instead. Same viewer, same number, all LIVE.
// Every name leaves LIVE Link through one door (vtuber-link.js _out), and this stands in it: seats, greetings, gifts,
// combos, taps, boss fight, roll call, link welcomes. Nothing is stored, nothing is sent anywhere.
// Two kinds of match: a few words that are never innocent are found even when pulled apart; the rest only as a whole
// word, because "ass", "porn", "shit", "cock" and "cum" sit inside ordinary names (Cassandra, Siriporn, Yamashita,
// Hancock, Cumberbatch).
const LOOKS_LIKE = Object.fromEntries([['а','a'],['е','e'],['ё','e'],['о','o'],['р','p'],['с','c'],['у','y'],['х','x'],['к','k'],['м','m'],['т','t'],['н','h'],['в','b'],['і','i'],['ї','i'],['ѕ','s'],['ј','j'],['ԁ','d'],['ɡ','g'],['п','n'],['и','n'],
  ['α','a'],['β','b'],['ε','e'],['ι','i'],['κ','k'],['ν','v'],['ο','o'],['ρ','p'],['τ','t'],['υ','u'],['χ','x'],['η','n'],['σ','s'],['μ','u'],
  ['ı','i'],['ł','l'],['ø','o'],['đ','d'],['ß','ss'],['æ','ae'],['ƒ','f'],['ᴀ','a'],['ʙ','b'],['ᴄ','c'],['ᴅ','d'],['ᴇ','e'],['ғ','f'],['ꜰ','f'],['ɢ','g'],['ʜ','h'],['ɪ','i'],['ᴊ','j'],['ᴋ','k'],['ʟ','l'],['ᴍ','m'],['ɴ','n'],['ᴏ','o'],['ᴘ','p'],['ʀ','r'],['ꜱ','s'],['ᴛ','t'],['ᴜ','u'],['ᴠ','v'],['ᴡ','w'],['ʏ','y'],['ᴢ','z']]);
const LEET = { 0:'o', 1:'i', 3:'e', 4:'a', 5:'s', 7:'t', 8:'b', 9:'g', '@':'a', '$':'s', '!':'i', '|':'i', '€':'e', '£':'l', '+':'t', '¢':'c' };
// a word as people stretch it: "fuuuck", and a double letter stays at least double ("ass" is never "as")
const stretch = (w) => w.replace(/([a-z])\1*/g, (run, c) => c + (run.length > 1 ? '{' + run.length + ',}' : '+'));
const any = (words) => '(?:' + words.split(' ').map(stretch).join('|') + ')';
const NEVER = new RegExp(any('fuck fuk*r phuck nigger nigga faggot hitler').replace('f+u+k+*r+', 'f+u+k{2,}'));
const INSIDE = new RegExp(any('bitch biatch pussy blowjob handjob dildo onlyfan motherfuc masturbat pedophil paedophil childporn pornhub pornstar cumshot cumslut cocksuck wetback killyourself heilhit rapeyou hurensohn arschloch vaffancul putangina madarchod bhenchod behenchod chutiya sharmuta niquetamere encule') + '|(?:whore|cunt)s?$|^cunt');
const CORE = 'dick cock ass tits titty pussy cum penis boobs butt nudes';
const WORD = new RegExp('^(?:' + any('fuk fuq fck fcuk fvck phuk wtfuck shit shyt shitty shithead bullshit cunt cunty cum cumming cums sex sexx sexo dick dicks dickhead cock cocks tit tits titty titties boob boobs boobies penis vagina anal anus ass asshole azz arse arsehole fag fags dykes slut slutty hoe hoes thot milf dilf nude nudes horny rape raper rapist incest pedo paedo porn porno porns nazi nazis kkk coon coons spic spics chink chinks gook gooks kikes tranny trannies beaner beaners raghead retard retarded jizz semenlover orgasm bdsm bukkake hentai kys nig nigs niggs niga puta puto putas pendejo cabron culo mierda maricon caralho buceta viado pute salope connard putain fotze schlampe wichser cazzo stronzo puttana suka blyat blyad pizda')
  + '|(?:' + ['big','bigg','huge','fat','tiny','small','suck','sucks','suckmy','lick','lickmy','eat','eatmy','my','your','hard','wet','deez','horny','sexy','nice','show','showme'].map(stretch).join('|') + ')' + any(CORE)
  + '|' + any(CORE) + any('head face hole sucker licker lover rider eater slut hat wipe bag') + ')$');
const PAIR = new RegExp('^(?:(?:' + ['big','fat','huge','suckmy','lickmy','eatmy','my','horny'].join('|') + ')' + any(CORE) + '|' + any(CORE) + any('head hole sucker licker lover rider eater slut') + ')$');
const OTHER = /(?:^|[^\p{L}])(?:ху[йеяю]|сук[аи](?![\p{L}])|бля(?![\p{L}])|бляд|блять|пизд|[её]б(?:ать|ан|ну|лан)|пид[оа]р|мудак|шлюх)|操你|草泥马|傻逼|鸡巴|婊子|ちんこ|まんこ|씨발|병신|보지|자지|شرموط|كس امك|زبي|चूतिया|मादरचोद|भोसड/iu;
const CENSORED = /f[*#%_.-]{1,3}(?:c?k|cked)|s(?:h[*#%]|[*#%]{1,2})t(?![a-z])|n[*#%]{1,5}(?:er|as?)(?![a-z])|b[*#%]{1,3}ch|c[*#%]{1,2}nt(?![a-z])|(?:^|[^a-z])(?:d[*#%]{1,2}ck|p[*#%]{1,3}s{0,2}y)(?![a-z])/i;

/** the name in plain letters: accents, styled letters, letter emojis and look-alikes undone */
function plainLetters(raw) {
  let s = '';
  for (const ch of String(raw).normalize('NFKC').replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, '')) {
    const n = ch.codePointAt(0);
    s += n >= 0x1f130 && n <= 0x1f149 ? String.fromCharCode(97 + n - 0x1f130) : n >= 0x1f150 && n <= 0x1f169 ? String.fromCharCode(97 + n - 0x1f150) :
      n >= 0x1f170 && n <= 0x1f189 ? String.fromCharCode(97 + n - 0x1f170) : n >= 0x1f1e6 && n <= 0x1f1ff ? String.fromCharCode(97 + n - 0x1f1e6) : ch;
  }
  return s.normalize('NFKD').replace(/\p{M}/gu, '');
}
function rude(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  const tidy = raw.normalize('NFKC');
  if (OTHER.test(tidy) || CENSORED.test(tidy)) return true;
  let s = plainLetters(raw);
  // look-alikes stand in for Latin letters only next to Latin ones, so a whole name in Russian or Greek is left as it is
  s = s.replace(/[\p{L}\d]+/gu, (w) => { const low = w.toLowerCase(), t = [...low].map((c) => LOOKS_LIKE[c] || c).join(''); return /[a-z]/.test(low) || /[^\u0400-\u04ff\u0370-\u03ff]/.test(low) ? t === low ? w : t : w; });
  // BigDick and big_dick are two words and also one
  const split = s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase(), whole = s.toLowerCase();
  for (const text of new Set([split, whole])) for (const leet of [false, true]) {
    const t = leet ? text.replace(/[^\s._-]+/g, (w) => /[a-z]/.test(w) ? w.replace(/[^\sa-z]/g, (c) => LEET[c] || c) : w) : text;
    const words = t.split(/[^a-z]+/).filter(Boolean);
    if (NEVER.test(words.join(''))) return true;
    // letters pulled apart: f u c k, a.s.s, d-i-c-k
    const apart = []; let run = '';
    for (const w of [...words, 'xxxx']) { if (w.length === 1) run += w; else { if (run.length > 2) apart.push(run); run = ''; } }
    for (let i = 0; i < words.length; i++) {
      const w = words[i], two = i + 1 < words.length ? w + words[i + 1] : '';
      if (INSIDE.test(w) || WORD.test(w) && !(w === 'dick' && i === 0 && words.length > 1) || two && PAIR.test(two)) return true;
    }
    if (apart.some((w) => INSIDE.test(w) || WORD.test(w))) return true;
  }
  return false;
}

/** the names of one LIVE: rude ones become "Guest N", the same N wherever that viewer shows up */
class SafeNames {
  constructor() { this.clear(); }
  clear() { this.last = 0; this.numbers = new Map(); this.seen = new Map(); this.handles = new Map(); this.shy = new Set(); }
  bad(name) {
    if (typeof name !== 'string' || !name) return false;
    let v = this.seen.get(name);
    if (v === undefined) { v = rude(name); this.seen.set(name, v); if (this.seen.size > 6000) this.seen.delete(this.seen.keys().next().value); }
    return v;
  }
  /** one viewer's @handle belongs to this id: a roll call row has only the handle */
  meet(uid, handle) {
    if (!uid || !handle) return;
    const h = String(handle).replace(/^@/, '').toLowerCase();
    if (this.handles.get(h) === uid) return;
    this.handles.set(h, uid); if (this.handles.size > 6000) this.handles.delete(this.handles.keys().next().value);
  }
  /** a bad name hides the @handle too, everywhere and for the rest of the LIVE: it is usually the same word. A bad handle
   *  alone hides only the handle. Known by id or by handle, because a roll call or link message carries only one of them. */
  hides(uid, handle, badName) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase(), id = uid || this.handles.get(h);
    if (badName) { if (id) this.shy.add('u' + id); if (h) this.shy.add('@' + h); }
    return this.bad(handle) || !!h && this.shy.has('@' + h) || !!id && this.shy.has('u' + id);
  }
  guest(uid, handle, name) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase(), key = uid || this.handles.get(h) || (h ? '@' + h : 'n:' + String(name).toLowerCase());
    if (!this.numbers.has(key)) this.numbers.set(key, ++this.last);
    return 'Guest ' + this.numbers.get(key);
  }
  /** a message for the picture with every viewer's name safe; the same object when there is nothing to change */
  clean(ev) {
    if (!ev || typeof ev !== 'object') return ev;
    this.meet(ev.uid, ev.handle);
    const row = (r, nameKey) => {
      if (!r || typeof r !== 'object') return r;
      const badName = this.bad(r[nameKey]), badHandle = this.hides(r.uid, r.handle, badName);
      if (!badName && !badHandle) return r;
      const out = { ...r }, g = this.guest(r.uid, r.handle, r[nameKey]);
      if (badName || r.handle && String(r[nameKey] || '').replace(/^@/, '').toLowerCase() === String(r.handle).replace(/^@/, '').toLowerCase()) out[nameKey] = g;
      if (badHandle && 'handle' in r) out.handle = nameKey === 'username' ? '' : null;
      return out;
    };
    const list = (rows, k) => { if (!Array.isArray(rows)) return rows; let same = true; const out = rows.map((r) => { const c = row(r, k); if (c !== r) same = false; return c; }); return same ? rows : out; };
    if (ev.type === 'audience') {
      const viewers = list(ev.viewers, 'name'), welcomes = list(ev.welcomes, 'name');
      return viewers === ev.viewers && welcomes === ev.welcomes ? ev : { ...ev, viewers, welcomes };
    }
    if (ev.type === 'rollcall') { const present = list(ev.present, 'username'); return present === ev.present ? ev : { ...ev, present }; }
    if (ev.type === 'linked') {
      const b = this.bad(ev.text), a = this.bad(ev.name) || this.hides(null, ev.name, b); if (!a && !b) return ev;
      const g = this.guest(null, ev.name, ev.name); return { ...ev, name: a ? g : ev.name, text: b ? g : ev.text };
    }
    // a song's artist can be a viewer too: the picture then shows the title alone, as for any song without a credit
    if (ev.type === 'show') { if (!this.bad(ev.song?.artist)) return ev; const { artist, ...song } = ev.song; return { ...ev, song }; }
    if (ev.type === 'songnext' && Array.isArray(ev.candidates)) return ev.candidates.some((c) => this.bad(c.artist)) ? { ...ev, candidates: ev.candidates.map((c) => this.bad(c.artist) ? { ...c, artist: 'An artist' } : c) } : ev;
    return ['gift', 'like', 'comment', 'follow', 'share'].includes(ev.type) ? row(ev, 'name') : ev;
  }
}
module.exports = { SafeNames, rude };
