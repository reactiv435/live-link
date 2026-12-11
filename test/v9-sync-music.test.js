'use strict';
// V9: scripts/sync-vtuber.js never copies an .mp3 (or any other media, the owner's face, review media, tests)
// whatever the VTuber's runtime-files.json says, EXCEPT these exact paths: assets/music/countdown-music.mp3, the
// countdown song (the owner's own Suno song, ~3.6 MB, off by default for every host; the VTuber's assets/NOTICE.txt
// says it is his), and from 2.5.0 the Saturday Show Pack's eight show sounds: the boss fight's music
// assets/v9/boss/mortis-rex.mp3 (his Suno track "Mortis Rex", 2.96 MB) and the gift missiles' seven sound effects
// assets/v9/missiles/sfx/{spinup,launch,boom-1..5}.mp3 (made for the show, ~250 KB together). Those paths ship when
// the list names them; any other .mp3 still stops the sync.
// The syncs here run on a throwaway git repo into throwaway folders: vendor/vtuber is never touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sync = require('../scripts/sync-vtuber');

const MUSIC = 'assets/music/countdown-music.mp3';
const SHOW = ['assets/v9/boss/mortis-rex.mp3', 'assets/v9/missiles/sfx/spinup.mp3', 'assets/v9/missiles/sfx/launch.mp3',
  ...[1, 2, 3, 4, 5].map((n) => `assets/v9/missiles/sfx/boom-${n}.mp3`)];
// 2.6.0: the show board's 30 soundboard sounds and the four worlds' video loops (the owner's own, made for the Dec 12 show)
const BOARD = ['airhorn', 'applause', 'aww', 'bassdrop', 'boing', 'boo', 'buzzer', 'cheer', 'crickets', 'ding', 'drumroll', 'explosion',
  'fall', 'fart1', 'fart2', 'fart3', 'gasp', 'goat', 'impact', 'kaching', 'laugh', 'ooh', 'revcym', 'rimshot', 'scratch',
  'scream', 'slide', 'squeak', 'trombone', 'whoosh'].map((n) => `assets/sfx/${n}.mp3`).concat(['abyss', 'code', 'helix', 'leviathan'].map((n) => `mask/v9/worlds/${n}-loop.mp4`));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'livelink-v9-sync-'));
test.after(() => { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch {} });
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// a tiny VTuber repo: the three files the sync insists on, the countdown song, and whatever `extra` adds
function vtuberRepo(name, extra = {}) {
  const dir = path.join(WORK, name);
  const files = {
    'runtime-files.json': JSON.stringify({ include: ['livelink-host.js', 'vtuber.html', 'avatar.html', 'assets/**'], exclude: [], dev: [] }),
    'livelink-host.js': '// host\n', 'vtuber.html': '<!doctype html>\n', 'avatar.html': '<!doctype html>\n',
    'assets/NOTICE.txt': 'countdown-music.mp3: the owner\'s own song\n',
    [MUSIC]: Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5]),   // "ID3..." (an mp3's first bytes)
    ...extra,
  };
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q');
  git('-c', 'core.autocrlf=false', 'add', '-A');
  git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'v');
  return { dir, files };
}
const into = (name) => ({ out: path.join(WORK, name, 'vendor-vtuber'), dev: path.join(WORK, name, 'vtuber-dev') });

test('the rule: exactly the countdown song and the eight V9 show sounds are exempt; every other .mp3 (and media) is still never copied', () => {
  assert.equal(sync.isNever(MUSIC), false);
  for (const f of SHOW) assert.equal(sync.isNever(f), false, f);
  for (const f of BOARD) assert.equal(sync.isNever(f), false, f);
  assert.deepEqual([...sync.NEVER_EXCEPT].sort(), [MUSIC, ...SHOW, ...BOARD].sort(), 'these paths, nothing else');
  for (const f of ['assets/sfx/other.mp3', 'assets/sfx/airhorn.wav', 'assets/sfx/Airhorn.mp3', 'x/assets/sfx/goat.mp3', 'mask/v9/worlds/other-loop.mp4', 'mask/v9/abyss-loop.mp4']) assert.equal(sync.isNever(f), true, f);
  for (const f of ['assets/v9/boss/other.mp3', 'assets/v9/boss/Mortis-Rex.mp3', 'assets/v9/boss/mortis-rex.wav', 'assets/v9/mortis-rex.mp3',
    'assets/v9/missiles/sfx/boom-6.mp3', 'assets/v9/missiles/sfx/boom-1.MP3', 'assets/v9/missiles/boom-1.mp3', 'assets/v9/missiles/sfx/more/launch.mp3',
    'x/assets/v9/missiles/sfx/spinup.mp3', 'review/assets/v9/boss/mortis-rex.mp3', 'assets/v9/missiles/sfx/tests/boom-2.mp3']) {
    assert.equal(sync.isNever(f), true, f);
  }
  for (const f of ['assets/music/other.mp3', 'assets/countdown-music.mp3', 'music/countdown-music.mp3', 'x/assets/music/countdown-music.mp3',
    'assets/music/Countdown-Music.mp3', 'assets/music/countdown-music.MP3', 'assets/music/countdown-music.mp3.mp3', 'assets/music/countdown-music.wav',
    'assets/music/countdown.mp4', 'review/countdown-music.mp3', 'assets/music/tests/countdown-music.mp3']) {
    assert.equal(sync.isNever(f), true, f);
  }
  assert.equal(sync.NEVER.test(MUSIC), true, 'NEVER itself still says no to every .mp3 (the exception is one name beside it)');
});

test('a sync copies the countdown song when runtime-files.json lists it, pins it by hash, and check() accepts it', () => {
  const repo = vtuberRepo('ok');
  const to = into('ok');
  const pin = sync.sync(repo.dir, 'HEAD', to);
  assert.ok(Object.prototype.hasOwnProperty.call(pin.files, MUSIC), 'the song is in the pin');
  assert.equal(pin.files[MUSIC], sha(repo.files[MUSIC]));
  assert.deepEqual(fs.readFileSync(path.join(to.out, MUSIC)), repo.files[MUSIC], 'the exact bytes');
  assert.deepEqual(sync.check(to), [], 'the copy matches its own pin, the song is not "must never be copied"');
  // vendor/vtuber itself was not touched by this test
  assert.notEqual(to.out, sync.OUT);
});

test('2.5.0: a sync copies the eight V9 show sounds when the list names them, pins each by hash, and check() accepts them', () => {
  const extra = Object.fromEntries(SHOW.map((f, i) => [f, Buffer.from([0x49, 0x44, 0x33, 4, 0, i])]));
  const repo = vtuberRepo('show', extra);
  const to = into('show');
  const pin = sync.sync(repo.dir, 'HEAD', to);
  for (const f of SHOW) {
    assert.equal(pin.files[f], sha(extra[f]), f + ' pinned');
    assert.deepEqual(fs.readFileSync(path.join(to.out, f)), extra[f], f + ': the exact bytes');
  }
  assert.deepEqual(sync.check(to), [], 'the copy matches its own pin, no show sound is "must never be copied"');
  // a sound beside them that is not on the list of nine still stops the sync
  const bad = 'assets/v9/missiles/sfx/boom-6.mp3';
  const repo2 = vtuberRepo('show-bad', { ...extra, [bad]: Buffer.from([0x49, 0x44, 0x33, 9]) });
  const to2 = into('show-bad');
  assert.throws(() => sync.sync(repo2.dir, 'HEAD', to2), /must never be copied: assets\/v9\/missiles\/sfx\/boom-6\.mp3/);
  assert.equal(fs.existsSync(to2.out), false, 'nothing copied');
});

test('any other .mp3 the list names still stops the sync, and nothing is written', () => {
  for (const [name, bad] of [['other', 'assets/music/other.mp3'], ['moved', 'assets/countdown-music.mp3'], ['nested', 'assets/music/more/countdown-music.mp3']]) {   // (a case-only twin cannot sit beside it on Windows: the rule test above covers case)
    const repo = vtuberRepo(name, { [bad]: Buffer.from([0x49, 0x44, 0x33, 9]) });
    const to = into(name);
    assert.throws(() => sync.sync(repo.dir, 'HEAD', to), new RegExp('must never be copied: ' + bad.replace(/[.]/g, '\\.')), bad);
    assert.equal(fs.existsSync(to.out), false, `${bad}: nothing copied`);
  }
  // a pin that names another .mp3 (a copy edited by hand) fails check()
  const repo = vtuberRepo('hand');
  const to = into('hand');
  sync.sync(repo.dir, 'HEAD', to);
  const pinFile = path.join(to.out, 'VTUBER_PIN.json');
  const pin = JSON.parse(fs.readFileSync(pinFile, 'utf8'));
  fs.writeFileSync(path.join(to.out, 'assets/music/extra.mp3'), 'x');
  pin.files['assets/music/extra.mp3'] = sha('x');
  fs.writeFileSync(pinFile, JSON.stringify(pin));
  assert.deepEqual(sync.check(to), ['vendor/vtuber/assets/music/extra.mp3: must never be copied']);
});
