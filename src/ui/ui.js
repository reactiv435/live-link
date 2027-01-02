'use strict';
// LIVE Link window. Talks to the app only through window.liveLink (preload.js).
// Opened in a normal browser (no bridge), it runs a demo that cycles through sample states, for design checks.
(function () {
  const $ = (id) => document.getElementById(id);
  const bridge = window.liveLink || demoBridge();
  const fmt = (n) => Number(n || 0).toLocaleString();
  // The desktop process owns persistence. Only the public palette ID
  // belongs in the DOM. Never retain the last account's look while pairing.
  // Match LOOK_THEMES in core/vtuber-host.js. The renderer accepts IDs
  // only. All colour values come from the bundled look-theme.css.
  const hostLooks = new Set([
    'crimson', 'blue', 'pink', 'violet', 'mint', 'gold', 'granite', 'aurora',
    'ember', 'orchid', 'pine', 'lime', 'copper', 'broadcast', 'crown', 'field', 'sepia', 'sunset', 'frost', 'voltage'
  ]);
  function renderLook(s) {
    const scope = s?.lookScope;
    const paired = s?.phase === 'ready' && (!s.private29 || s.privateReady === true) &&
      typeof scope === 'string' && scope.length === 32 && /^[0-9a-f]{32}$/.test(scope);
    const id = paired && hostLooks.has(s.lookTheme) ? s.lookTheme : 'crimson';
    const root = document.documentElement;
    if ((root.dataset.rvUi || 'crimson') === id) return;
    if (id === 'crimson') delete root.dataset.rvUi;
    else root.dataset.rvUi = id;
  }
  let private29 = false, show31 = false, installed = false;   // installed = the download from the site: it updates itself
  function markPrivate(s) {
    if (private29 || s?.private29 !== true) return;
    private29 = true;
    if (s.show31 === true) {
      // Show 3.1: the real LIVE status, taps, recording card and Settings stay. Only the VTuber card and the
      // guide use the paired desk + picture.
      show31 = true; installed = s.installed === true;
      document.querySelector('.brand span').textContent = 'Show 3.1';
      $('setup-shortcut').textContent = 'Show 3.1 setup';
      $('vtcard-title').textContent = 'Your picture';
      $('vtcard-close').textContent = 'Close both';
      if (installed) { $('setup-remember')?.classList.add('hidden'); return; }
      $('s-autostart').closest('.row').classList.add('hidden');
      $('s-autoupdate').closest('.row').classList.add('hidden');
      for (const id of ['s-update-btn','setup-remember','update-block-btn','update-block-alt'])
        $(id)?.classList.add('hidden');
      return;
    }
    document.querySelector('.brand span').textContent = 'Private 2.9';
    const title = document.querySelector('#pair h1');
    title.textContent = 'Connect your private copy';
    const note = document.createElement('p');
    note.className = 'vtcard-text';
    note.textContent = 'Pairing and account checks use the site. The picture stays on this computer. No LIVE activity, recording or uploads.';
    title.after(note);
    $('gear').classList.add('hidden');
    for (const child of $('status').children) {
      if (!['light','phcard','vtcard'].includes(child.id)) child.classList.add('hidden');
    }
    $('setup-shortcut').textContent = 'Private fitting';
    $('vtcard-title').textContent = 'Your picture';
    $('vtcard-close').textContent = 'Close both';
    $('unpair').textContent = 'Forget this private pairing';
    $('status').append($('unpair'));
    $('s-autostart').closest('.row').classList.add('hidden');
    $('s-autoupdate').closest('.row').classList.add('hidden');
    for (const id of ['s-recroot-btn','s-update-btn','setup-remember','update-block-btn','update-block-alt'])
      $(id)?.classList.add('hidden');
  }

  function privateStatus(s) {
    current = s;
    const ready = !!s.privateReady;
    if (!ready) {
      if (guideOpen) closeGuide();
      hostSetup.reset(); guideAuto=false;
    }
    const account = s.tiktokUsername ? '@' + s.tiktokUsername : s.hostName || '';
    const verify = s.steps?.find(x => x.key==='tt' && x.state!=='done');
    let line = [account, 'Camera and avatar only. LIVE, recording and uploads are off.'].filter(Boolean).join(' · ');
    lightAct = null;
    if (!ready) {
      lightAct = 'retry';
      if (s.siteError) line = 'The site could not confirm this pairing. Check your connection and try again.';
      else if (s.phase==='pending_approval') { line='Approve this private copy in LIVE Link on your host dashboard.'; lightAct='dashboard'; }
      else if (s.phase!=='ready') line = s.message?.text || 'Checking the connection to your account…';
      else if (verify) { line=verify.text; lightAct='dashboard'; }
      else line = s.vtuberEnabled ? 'Waiting for your host account to be confirmed.' : 'VTuber is currently disabled for this host account.';
    }
    $('light').className = 'light ' + (ready ? 'ready' : 'setup');
    $('light-word').textContent = ready ? 'LOCAL PICTURE' : 'ACCOUNT CHECK';
    $('light-text').textContent = line;
    $('light-btn').textContent = ACT_LABEL[lightAct] || '';
    $('light-btn').classList.toggle('hidden', !lightAct);
    renderPhone(guidePhone);
    renderVtuber(guideVt);
    renderGuide();
    maybeAutoGuide();
  }

  function render(s) {
    window.RVOpening?.state(s);
    renderLook(s);
    if (!s) return;
    markPrivate(s);
    const pairing = s.phase === 'unpaired' || s.phase === 'revoked';
    $('pair').classList.toggle('hidden', !pairing);
    $('status').classList.toggle('hidden', pairing);
    $('test-banner').classList.toggle('hidden', !s.dryRun || pairing);
    renderUpdate(s);

    if (pairing) {
      if(guideOpen)closeGuide();
      $('setup-shortcut').classList.add('hidden');hostSetup.reset();guideAuto=false;current=null;
      if (s.phase === 'revoked') showPairError('This computer was disconnected from your account. Get a new code from your dashboard.');
      return;
    }
    if (private29 && !show31) return privateStatus(s);
    if (show31 && !s.privateReady) { if (guideOpen) closeGuide(); hostSetup.reset(); guideAuto = false; }
    const m = s.message || { level: 'info', text: '' };
    renderAtom(s);
    $('msg').textContent = m.text;
    const who = [];
    if (s.tiktokUsername) who.push('@' + s.tiktokUsername);
    if (s.hostName) who.push(s.hostName);
    if (s.tiktok && s.tiktok.status === 'live' && s.tiktok.viewers) who.push(`${fmt(s.tiktok.viewers)} watching`);
    // Show 3.1: say plainly when a connected LIVE writes real attendance (XP) on the site.
    if (show31 && s.showFlags) who.push(s.showFlags.attendance ? 'Mochi attendance ON · real XP' : 'Mochi attendance off');
    const tally=s.attendance;
    if(!s.dryRun&&tally&&tally.state!=='idle'){
      if(Number.isSafeInteger(tally.count))who.push(fmt(tally.count)+' linked '+(tally.count===1?'viewer':'viewers')+' checked in');
      if(tally.overflow)who.push('Check-in capacity reached');
      else if(tally.state!=='ready')who.push(({
        checking:'Checking attendance…',heartbeat:'Waiting for the LIVE heartbeat',reconnecting:'Reconnecting…',
        account:'Check your LIVE Link account',unavailable:'Attendance service unavailable',
        contract:'Attendance update needed',limited:'Check-ins queued',retrying:'Retrying check-ins'
      })[tally.state]||'Checking attendance…');
    }
    $('who').textContent = who.join('  ·  ');
    const song = $('hero-song');
    const showSong = !!(s.connected && s.target);
    song.classList.toggle('hidden', !showSong);
    if (showSong) {
      song.textContent = '';
      const b = document.createElement('b'); b.textContent = s.hold ? 'Song' : 'On the bar';
      song.append(b, s.target.title || 'Current song');
      song.title = s.target.title || '';
    }
    $('t-session').textContent = fmt(s.taps && s.taps.session);
    $('t-sent').textContent = fmt(s.taps && s.taps.accepted);
    $('t-song').textContent = s.target ? (s.target.title || 'Current song') : 'No song playing yet';
    $('t-song').parentElement.classList.toggle('hidden', showSong);   // the hero already shows it
    // While setting up, the checklist is what matters: it goes above the (empty) tiles.
    const steps = s.steps || [];
    $('status').classList.toggle('setup', s.phase !== 'ready' || steps.some((st) => st.key !== 'signin' && (st.state === 'todo' || st.state === 'problem' || (st.key === 'send' && st.state === 'off'))));
    renderGifts(s);
    renderSteps(s.steps || []);
    renderManual(s);
    if (show) renderShow(show);   // the recording card follows the connection (shown once this computer is ready)
    else render210();
  }

  // ---------------------------------------------------------------- update banner
  // 2.0.5: the update downloads by itself (never during a LIVE, a recording or while clips are made) and installs on
  // "Restart to update". Without the in-app updater (demo), it falls back to the download link.
  // 2.0.8: the banner is BIG and stays until the update is installed. During a LIVE it can be put off ("Remind me after
  // this LIVE"), never while idle. A version too old to work (update_required) blocks the whole window instead.
  let upd = null, snoozed = null;   // snoozed = { version } while a LIVE is on and the host put the banner off
  const WAIT_FOR = { recording: 'your recording ends', clips: 'your clips are done', live: 'your LIVE ends', vtuber: 'you switch VTuber off' };
  function renderUpdate(s) {
    s = s || current || {};
    const need = s.phase === 'update_required', avail = !!(s.update && s.update.available);
    const u = upd && upd.status !== 'idle' ? upd : null;
    const v = (u && u.version) || (s.update && s.update.version) || '';
    const live = !!s.connected;
    if (snoozed && (!live || snoozed.version !== v)) snoozed = null;   // the LIVE ended (or a newer version came): show it again
    const banner = $('update-banner'), btn = $('update-btn'), text = $('update-text'), note = $('update-note');
    const alt = $('update-alt'), snooze = $('update-snooze'), block = $('update-block');
    renderUpdateSetting();
    block.classList.toggle('hidden', !need);
    if (private29 && !installed) {
      banner.classList.add('hidden');
      if (need) {
        $('update-block-title').textContent = 'A newer private build is required';
        $('update-block-text').textContent = 'The site requires a newer version. Quit this build from the tray and ask the team for the latest build.';
      }
      return;
    }
    if (need) {
      // Blocked: the same update flow, full window. Installs the moment it is ready (nothing else can run anyway).
      $('update-block-text').textContent = u && u.status === 'ready' ? `LIVE Link ${v} is downloaded and ready. Click Update now: it restarts by itself.`
        : u && u.status === 'downloading' ? `Downloading LIVE Link ${v}... ${Math.round((u.progress || 0) * 100)}%. It installs when the download is done.`
        : u && u.status === 'installing' ? `Installing LIVE Link ${v}. It opens again by itself in a moment.`
        : u && u.status === 'error' ? `Couldn't download LIVE Link ${v} by itself. Download the installer and run it.`
        : 'This version of LIVE Link is too old to send taps or record. Update it to keep going.';
      const bb = $('update-block-btn');
      bb.textContent = u && u.status === 'ready' ? 'Update now' : u && u.status === 'error' ? 'Try again' : u && (u.status === 'downloading' || u.status === 'installing') ? 'Updating...' : 'Update now';
      bb.dataset.action = u && u.status === 'ready' ? 'install' : u && u.status === 'error' ? 'retry' : u && (u.status === 'downloading' || u.status === 'installing') ? 'none' : 'check';
      bb.disabled = bb.dataset.action === 'none';
    }
    banner.classList.toggle('hidden', need || !avail && !u || !!snoozed);
    if (banner.classList.contains('hidden')) return;
    const show = (label, action, disabled = false) => { btn.textContent = label; btn.dataset.action = action; btn.disabled = disabled; };
    alt.classList.toggle('hidden', !(s.update && s.update.url) && !need);
    snooze.classList.toggle('hidden', !live);
    text.textContent = `Update LIVE Link: ${v || 'a new version'} is ${u && u.status === 'ready' ? 'ready' : u && u.status === 'downloading' ? 'downloading' : u && u.status === 'installing' ? 'installing' : 'out'}`;
    if (u && u.status === 'ready') { note.textContent = u.blocked ? `Downloaded and checked. It installs when ${WAIT_FOR[u.blocked] || 'you finish'} (never during a LIVE, a recording or your clips).` : 'Downloaded and checked. Click to install: LIVE Link restarts by itself in a few seconds.'; show('Restart to update', 'install', !!u.blocked); return; }
    if (u && u.status === 'downloading') { note.textContent = `${Math.round((u.progress || 0) * 100)}% downloaded. It installs with one click when it's done.`; show('Downloading...', 'none', true); return; }
    if (u && u.status === 'installing') { note.textContent = 'LIVE Link opens again by itself in a moment.'; show('Installing...', 'none', true); return; }
    if (u && u.status === 'waiting') { note.textContent = `It downloads by itself once ${WAIT_FOR[u.blocked] || 'your LIVE ends'}, then installs with one click.`; show('Update when my LIVE ends', 'none', true); return; }
    if (u && u.status === 'error') { note.textContent = "Couldn't download it by itself. Try again, or download the installer."; show('Try again', 'retry'); alt.classList.remove('hidden'); return; }
    note.textContent = 'Click to download and install it now. It never installs during a LIVE, a recording or while clips are made.';
    show('Update now', 'check');
  }
  async function updateAction(a, btn) {
    if (a === 'install' && bridge.installUpdate) {
      btn.disabled = true;
      const r = await bridge.installUpdate();
      if (!r || !r.ok) { $('update-note').textContent = r && WAIT_FOR[r.error] ? `It can install once ${WAIT_FOR[r.error]}.` : "Couldn't start the installer. Download it instead."; btn.disabled = false; if (!(r && WAIT_FOR[r.error])) $('update-alt').classList.remove('hidden'); }
    } else if (a === 'retry' && bridge.retryUpdate) bridge.retryUpdate();
    else if (a === 'check' && bridge.checkForUpdates) { btn.disabled = true; try { const r = await bridge.checkForUpdates(); if (r && r.updater) upd = r.updater; } catch {} btn.disabled = false; renderUpdate(); }
    else if (a !== 'none') bridge.open('update');
  }
  $('update-btn').addEventListener('click', () => updateAction($('update-btn').dataset.action, $('update-btn')));
  $('update-block-btn').addEventListener('click', () => updateAction($('update-block-btn').dataset.action, $('update-block-btn')));
  $('update-alt').addEventListener('click', () => bridge.open('update'));
  $('update-block-alt').addEventListener('click', () => bridge.open('update'));
  $('update-snooze').addEventListener('click', () => { const s = current || {}; if (!s.connected) return; snoozed = { version: (upd && upd.version) || (s.update && s.update.version) || '' }; renderUpdate(); });
  // Settings > Version: the status and one button (Check for updates / Restart to update).
  function renderUpdateSetting(note) {
    const b = $('s-update-btn'); if (!b) return;
    const base = (settingsVersion || '-');
    if (private29 && !installed) { $('s-version').textContent = (show31 ? 'Show 3.1 · ' : 'Private 2.9 · ') + base + ' · Updates off'; return; }
    const u = upd || {};
    let status = note || '';
    if (!status) status = u.status === 'ready' ? `${u.version} ready to install` : u.status === 'downloading' ? `downloading ${u.version} (${Math.round((u.progress || 0) * 100)}%)` : u.status === 'waiting' ? `${u.version} downloads after ${WAIT_FOR[u.blocked] || 'your LIVE'}` : u.status === 'error' ? "couldn't download the update" : '';
    $('s-version').textContent = status ? `${base} · ${status}` : base;
    b.textContent = u.status === 'ready' ? 'Restart to update' : 'Check for updates';
    b.disabled = u.status === 'downloading' || u.status === 'installing' || (u.status === 'ready' && !!u.blocked);
  }
  let settingsVersion = null;
  $('s-update-btn').addEventListener('click', async () => {
    if (upd && upd.status === 'ready') { $('update-btn').dataset.action = 'install'; $('update-btn').click(); return; }
    if (!bridge.checkForUpdates) return;
    renderUpdateSetting('checking...');
    const r = await bridge.checkForUpdates();
    if (r && r.updater) upd = r.updater;
    renderUpdate();
    if (r && r.update && !r.update.available) renderUpdateSetting('up to date');
  });
  if (bridge.onUpdater) { bridge.onUpdater((u) => { upd = u; renderUpdate(); renderPreshow(); }); bridge.getUpdater().then((u) => { upd = u; renderUpdate(); }); }

  // ---------------------------------------------------------------- atom + hero button
  // Atom: green = taps are filling the bar, gold = connected to the LIVE but nothing is added yet, grey = paused,
  // red = not watching.
  let current = null, lastAtom = '';
  const SPEED = { live: [2.2, 2.7, 2.5], hold: [3, 3.6, 3.3], connecting: [1.3, 1.6, 1.45], off: [4.8, 5.6, 5.2], paused: [9, 10.5, 9.8] };
  const HOLD_LABEL = { test: 'CONNECTED · TEST MODE', show: 'CONNECTED · START YOUR SHOW', song: 'CONNECTED · NO SONG ON AIR' };
  function renderAtom(s) {
    current = s;
    const kind = s.paused && s.phase === 'ready' ? 'paused' : (s.atom || 'off');
    const atom = $('atom');
    // a pulse for every new batch of taps (at most ~4 a second); kept through re-renders until it finishes
    const taps = (s.taps && s.taps.session) || 0;
    if (taps > lastTaps && (kind === 'live' || kind === 'hold') && Date.now() - pulseAt > 250) pulseAt = Date.now();
    lastTaps = taps;
    const pulseLeft = 200 - (Date.now() - pulseAt);
    const color = kind === 'live' ? 'live' : kind === 'hold' ? 'hold' : kind === 'paused' ? 'paused' : 'off';
    atom.setAttribute('class', 'atom ' + color + (pulseLeft > 0 ? ' pulse' : ''));
    if (pulseLeft > 0) { clearTimeout(pulseTimer); pulseTimer = setTimeout(() => atom.classList.remove('pulse'), pulseLeft); }
    if (kind !== lastAtom && SPEED[kind]) {   // change orbit speed only when the state changes (SMIL restarts the motion)
      lastAtom = kind;
      atom.querySelectorAll('animateMotion').forEach((am, i) => am.setAttribute('dur', SPEED[kind][i] + 's'));
    }
    const tk = s.tiktok || {};
    const label = $('atom-label');
    label.className = 'atom-label' + (color === 'off' ? '' : ' ' + color);
    label.textContent = s.phase === 'locked' ? 'SIGN-IN LOCKED'
      : kind === 'live' ? 'FILLING THE HYPE BAR'
      : kind === 'hold' ? (HOLD_LABEL[s.hold] || 'CONNECTED')
      : kind === 'paused' ? 'PAUSED'
      : s.lost ? 'LOST TIKTOK · RETRYING'
      : kind === 'connecting' ? 'CONNECTING...'
      : (tk.status === 'offline' ? 'WAITING FOR YOUR LIVE' : 'NOT CONNECTED');
    renderHeroButton(s);
    renderLiveMeta();
    renderLast(s);
  }

  // The hero button is always the one thing to do next: a setup step while setting up, otherwise Pause / Resume.
  let heroAction = null;
  function renderHeroButton(s) {
    const btn = $('conn-btn');
    const steps = s.steps || [];
    const todo = steps.find((st) => (st.state === 'todo' || st.state === 'problem') && (st.action === 'dashboard' || st.action === 'retry' || st.action === 'manual'));
    const sendOff = s.phase === 'ready' && steps.some((st) => st.key === 'send' && st.state === 'off');
    let label, cls, act;
    if (s.phase === 'update_required') { label = 'Download update'; cls = 'next'; act = () => bridge.open('update'); }
    else if (s.phase === 'locked') { label = 'Retry'; cls = 'next'; act = () => bridge.retry(); }
    else if (todo) {
      label = todo.action === 'retry' ? 'Retry' : todo.action === 'manual' ? 'Paste your LIVE link' : 'Open dashboard'; cls = 'next';
      act = () => (todo.action === 'retry' ? bridge.retry() : todo.action === 'manual' ? openManual() : bridge.open('dashboard'));
    }
    else if (s.phase !== 'ready') { label = 'Open dashboard'; cls = 'quiet'; act = () => bridge.open('dashboard'); }
    else if (s.paused) { label = 'Resume'; cls = 'paused-btn'; act = () => bridge.setSetting('paused', false); }
    else if (sendOff && !s.dryRun) { label = 'Try it in Test mode'; cls = 'quiet'; act = () => bridge.setSetting('dryRun', true); }
    else { label = 'Pause'; cls = 'disconnect'; act = () => bridge.setSetting('paused', true); }
    btn.textContent = label;
    btn.className = 'conn ' + cls;
    btn.disabled = false;
    heroAction = act;
  }
  let lastTaps = 0, pulseAt = 0, pulseTimer = null;
  function fmtDur(ms) {
    const m = Math.max(0, Math.floor(ms / 60000));
    return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
  }
  function renderLiveMeta() {
    const el = $('live-meta');
    const s = current;
    const on = s && s.connected && s.liveSince;
    el.classList.toggle('hidden', !on);
    el.classList.toggle('hold', !!(s && s.atom === 'hold'));
    if (on) el.textContent = `LIVE for ${fmtDur(Date.now() - s.liveSince)} \u00b7 ${fmt(s.tapsPerMin)} taps/min`;
  }
  setInterval(renderLiveMeta, 1000);
  function renderGifts(s) {
    const G = s.gifts || { coins: 0, taps: 0, recent: [] };
    $('t-gifts').textContent = fmt(G.coins);
    $('t-gifts-sub').textContent = !s.giftsEnabled ? 'coins \u00b7 not counted on your channel'
      : G.taps ? `coins \u00b7 +${fmt(G.taps)} hype` : 'coins';
    const items = $('gift-items');
    items.textContent = '';
    for (const g of G.recent || []) {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.textContent = `${g.who ? '@' + g.who : g.name} \u00b7 ${g.gift}${g.units > 1 ? ' x' + g.units : ''}`;
      const b = document.createElement('span'); b.textContent = `${fmt(g.coins)} coin${g.coins === 1 ? '' : 's'}`;
      li.append(a, b); items.append(li);
    }
    $('gift-list').classList.toggle('hidden', !(G.recent && G.recent.length));
  }
  function renderLast(s) {
    const x = s.lastSession;
    const show = !!x && !s.connected;
    $('last-live').classList.toggle('hidden', !show);
    if (!show) return;
    const when = new Date(x.startedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const gifts = x.giftCoins ? ` \u00b7 ${fmt(x.giftCoins)} coins in gifts${x.giftTaps ? ` (+${fmt(x.giftTaps)} hype)` : ''}${x.topGifter ? `, top @${x.topGifter.who}` : ''}` : '';
    $('last-live-text').textContent = `${when} \u00b7 ${fmtDur(x.endedAt - x.startedAt)} \u00b7 ${fmt(x.taps)} taps \u00b7 ${fmt(x.accepted)} sent to the bar${gifts} \u00b7 peak ${fmt(x.peakViewers)} watching` + (x.dryRun ? ' (test mode)' : '')
      + (x.reason === 'disconnected' ? ' \u00b7 ended by Pause' : x.reason === 'stopped' ? ' \u00b7 LIVE Link stopped watching' : '');
  }
  $('conn-btn').addEventListener('click', () => { if (heroAction) heroAction(); });

  // ---------------------------------------------------------------- checklist
  const ICON = { done: '✓', todo: '!', problem: '!', wait: '', off: '', test: 'T' };
  function fmtLeft(ms) {
    const sec = Math.max(0, Math.round((ms - Date.now()) / 1000));
    return sec >= 90 ? `${Math.round(sec / 60)} min` : `${sec} s`;
  }
  function fmtAgo(ms) {
    const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    return sec < 60 ? 'just now' : `${Math.round(sec / 60)} min ago`;
  }
  let stepsOpen = false;
  function renderSteps(steps) {
    const ol = $('steps');
    const allSet = steps.length > 0 && steps.every((st) => st.key === 'signin' || st.state === 'done' || st.state === 'test' || (st.key === 'live' && st.state === 'wait'));
    const sum = $('steps-summary');
    sum.classList.toggle('hidden', !allSet);
    $('steps').parentElement.classList.toggle('collapsed', allSet && !stepsOpen);
    sum.setAttribute('aria-expanded', String(allSet && stepsOpen));
    sum.querySelector('.more').textContent = stepsOpen ? 'Hide checklist' : 'Show checklist';
    if (allSet) {
      const tt = steps.find((st) => st.key === 'tt'), send = steps.find((st) => st.key === 'send');
      const si = steps.find((st) => st.key === 'signin');
      $('steps-summary-text').textContent = `All set${tt && tt.text.startsWith('Verified as ') ? ' \u00b7 ' + tt.text.slice(12).replace(/\.$/, '') : ''}${send && send.state === 'test' ? ' \u00b7 Test mode' : ''}${si && si.state !== 'done' ? ' \u00b7 TikTok sign-in needed' : ''}`;
    }
    ol.textContent = '';
    for (const st of steps) {
      const li = document.createElement('li');
      li.className = st.state;
      const ico = document.createElement('span'); ico.className = 'ico'; ico.textContent = ICON[st.state] || '';
      const body = document.createElement('div');
      const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = st.label;
      const txt = document.createElement('span'); txt.className = 'txt'; txt.textContent = st.text;
      body.append(lbl, txt);
      if (st.retryAt || st.at) {
        const sub = document.createElement('span'); sub.className = 'sub';
        sub.dataset.retryAt = st.retryAt || ''; sub.dataset.at = st.at || '';
        body.append(sub);
      }
      li.append(ico, body);
      if (st.action) {
        const btn = document.createElement('button'); btn.className = 'act';
        btn.textContent = ACT_LABEL[st.action] || 'Open dashboard';
        btn.addEventListener('click', () => doAction(st.action));
        li.append(btn);
      } else li.append(document.createElement('span'));
      ol.append(li);
    }
    tickSteps();
  }
  function tickSteps() {
    document.querySelectorAll('#steps .sub').forEach((el) => {
      const r = Number(el.dataset.retryAt), at = Number(el.dataset.at);
      if (r) el.textContent = r > Date.now() ? `Checking again in ${fmtLeft(r)}` : 'Checking now...';
      else if (at) el.textContent = `Last update ${fmtAgo(at)}`;
    });
  }
  setInterval(tickSteps, 1000);


  function showPairError(text) { const e = $('pair-error'); e.textContent = text; e.classList.toggle('hidden', !text); }
  const PAIR_ERRORS = {
    invalid_code: "That code doesn't match. Check it on your dashboard and try again.",
    code_expired: 'That code has expired. Click "Get a pair code" on your dashboard for a new one.',
    too_many_attempts: 'Too many tries. Wait 10 minutes, then get a new code.',
    network: "Can't reach reactivvibeai.com. Check the internet and try again.",
    not_found: "The site isn't ready for LIVE Link. Try again once it's switched on.",
  };

  // code box: letters and numbers only, shown as XXXX-XXXX
  $('code').addEventListener('input', (e) => {
    const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    e.target.value = raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw;
    showPairError('');
  });
  $('pair-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('code').value.replace(/[^A-Z0-9]/gi, '');
    if (code.length !== 8) return showPairError('The code has 8 letters and numbers.');
    const btn = $('pair-btn');
    btn.disabled = true; btn.textContent = 'Connecting...';
    const r = await bridge.pair(code);
    btn.disabled = false; btn.textContent = 'Connect';
    if (!r.ok) showPairError(PAIR_ERRORS[r.code] || r.message || 'Something went wrong. Try again.');
    else { $('code').value = ''; showPairError(''); }
  });

  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => bridge.open(b.dataset.open)));
  // the short text for Skydive goes to the clipboard; the key says so for three seconds and keeps its size
  let aiSaid = 0;
  $('ai-copy').addEventListener('click', async () => {
    const ok = await Promise.resolve(bridge.open('skydive')).catch(() => false);
    $('ai-copy').textContent = ok ? 'Copied. Paste it in Skydive' : 'Not copied. Open the full guide'; clearTimeout(aiSaid);
    aiSaid = setTimeout(() => { $('ai-copy').textContent = 'Copy for Skydive'; }, 3000);
  });
  $('retry').addEventListener('click', () => bridge.retry());
  $('steps-summary').addEventListener('click', () => { stepsOpen = !stepsOpen; if (current) renderSteps(current.steps || []); });

  // settings
  async function openSettings() {
    const st = await bridge.getSettings();
    markPrivate(st);
    $('s-autostart').checked = !!st.startWithWindows;
    if (st.platform === 'darwin') {
      const l = $('s-autostart-label');
      l.textContent = 'Open at login';
      const sm = document.createElement('small'); sm.textContent = 'Starts quietly in the menu bar when you log in to your Mac.';
      l.append(sm);
    }
    $('s-dry').checked = !!st.dryRun;
    $('s-notify').checked = st.notify !== false;
    $('s-alertsound').checked = st.alertSound !== false;
    $('s-autoupdate').checked = st.autoUpdate !== false;
    $('s-device').textContent = st.deviceName || '-';
    settingsVersion = st.version || '-';
    renderUpdateSetting();
    $('s-record').checked = st.recordEnabled !== false;
    $('s-record').disabled = st.recordAvailable === false;
    $('s-record').parentElement.title = st.recordingAllowed === false
      ? 'Recording is locked off for this launch. Your saved choice is unchanged.'
      : st.recordAvailable === false ? 'Recording tools unavailable.' : '';
    $('s-recroot').textContent = st.recordRoot || '-';
    $('s-momentkey').value = st.momentKey || 'F8';
    momentKeyNote(st.momentKeyOk !== false);
    renderTikTokSetting(!!st.tiktokSignedIn);
    if ($('s-obscontrol')) $('s-obscontrol').checked = st.obsControl === true;      // OBS CONTROL: off unless the host turned it on
    if (st.show31) {
      $('s-capture').closest('.row').classList.add('hidden');
      $('s-capture-row').classList.add('hidden');
      $('s-record').closest('.row').querySelector('small').textContent = 'TikTok stream only. No screen or system audio capture. Eligible artist clips upload automatically when the channel allows it.';
    }
    $('s-capture').checked = !!st.captureEnabled;
    $('s-capture').disabled = st.captureAvailable === false;
    $('s-capture-note').textContent = st.captureAvailable === false ? 'Not available in this copy of LIVE Link.'
      : `If TikTok sends no video within 75 seconds (or it dies), record your stream window (TikTok LIVE Studio, OBS...) ${st.captureAudio === 'microphone' ? 'with your microphone (a Mac can\'t capture its own audio this way)' : "with your computer's audio"} instead. Review clips are made from it as usual.`;
    $('s-capture-src').textContent = st.captureSource ? st.captureSource : 'Automatic (TikTok LIVE Studio, then OBS)';
    $('capture-pick').classList.add('hidden');
    const ts = $('s-testserver');
    ts.classList.toggle('hidden', !st.testServer);
    if (st.testServer) ts.textContent = `Connected to a TEST server: ${st.testServer}`;
    $('settings').classList.remove('hidden');
  }
  $('gear').addEventListener('click', openSettings);
  function openManual() { openSettings().then(() => { const i = $('manual-input'); i.scrollIntoView({ block: 'center' }); i.focus(); }); }
  const MANUAL_ERRORS = {
    not_watching: "LIVE Link isn't watching TikTok yet: finish the setup steps first.",
    not_a_link: "That isn't a TikTok LIVE link or room ID.", not_tiktok: "That isn't a TikTok link.",
    no_room_id: "That link doesn't include your LIVE's room number. While you're LIVE, use TikTok's Share button, then Copy link, and paste that.",
    link_unreachable: "Couldn't open that link. Paste it again, or paste the room ID.",
  };
  function renderManual(s) {
    const el = $('manual-status');
    if (s && s.manualRoom) {
      el.className = 'manual-status';
      el.textContent = `Using your pasted LIVE (room ...${String(s.manualRoom).slice(-5)}) until it ends.`;
      const b = document.createElement('button'); b.className = 'link'; b.type = 'button'; b.textContent = 'Stop using it';
      b.addEventListener('click', async () => { await bridge.setManualRoom(''); el.classList.add('hidden'); });
      el.append(b);
    } else if (!el.classList.contains('bad')) el.classList.add('hidden');
  }
  $('manual-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('manual-input').value.trim();
    if (!text || !bridge.setManualRoom) return;
    const btn = $('manual-btn'); btn.disabled = true;
    const r = await bridge.setManualRoom(text);
    btn.disabled = false;
    const el = $('manual-status');
    if (r && r.ok) { $('manual-input').value = ''; el.className = 'manual-status'; el.textContent = 'Got it: LIVE Link is connecting to that LIVE now.'; }
    else {
      el.className = 'manual-status bad';
      el.textContent = r && r.error === 'other_account' ? `That link is for @${r.handle}, but your verified TikTok is @${(current && current.tiktokUsername) || ''}.`
        : MANUAL_ERRORS[r && r.error] || "That didn't work. Check the link and try again.";
    }
  });
  $('close-settings').addEventListener('click', () => $('settings').classList.add('hidden'));
  $('s-autostart').addEventListener('change', (e) => bridge.setSetting('startWithWindows', e.target.checked));
  $('s-dry').addEventListener('change', (e) => bridge.setSetting('dryRun', e.target.checked));
  $('s-notify').addEventListener('change', (e) => bridge.setSetting('notify', e.target.checked));
  $('s-alertsound').addEventListener('change', (e) => { bridge.setSetting('alertSound', e.target.checked); if (e.target.checked) alertSound(); });   // a sample, so the host knows it
  $('s-autoupdate').addEventListener('change', (e) => bridge.setSetting('autoUpdate', e.target.checked));
  $('open-guide').addEventListener('click', () => openGuide());
  $('s-record').addEventListener('change', (e) => bridge.setSetting('recordEnabled', e.target.checked));
  function momentKeyNote(ok) {
    const n = $('s-momentkey-note');
    n.textContent = ok ? 'Works while TikTok LIVE Studio is in front. Only held while LIVE Link is recording.' : 'Another app is using that key. Pick a different one.';
    n.classList.toggle('bad', !ok);
  }
  $('s-momentkey').addEventListener('change', async (e) => {
    const r = await bridge.setSetting('momentKey', e.target.value);
    momentKeyNote(!(r && r.ok === false));
  });
  $('s-recroot-btn').addEventListener('click', async () => {
    const r = await bridge.chooseRecordFolder();
    if (r && r.root) $('s-recroot').textContent = r.root;
    else if (r && r.error === 'recording') $('s-recroot').textContent += ' (change it after this LIVE ends)';
  });
  // 2.0.8: TikTok sign-in for the recorder (Settings), and the back-up recording's window.
  let ttSignedIn = false;
  function renderTikTokSetting(signedIn, note) {
    ttSignedIn = !!signedIn;
    const b = $('s-tiktok-btn'), n = $('s-tiktok-note');
    b.textContent = signedIn ? 'Sign out' : 'Sign in';
    b.disabled = !bridge.tiktokSignIn;
    n.textContent = note || (signedIn
      ? 'Signed in. LIVE Link asks TikTok for your LIVE video as a signed-in viewer (needed for 18+ / restricted LIVEs). The sign-in stays on this computer; LIVE Link never sees your password.'
      : 'Not signed in. Some LIVEs (18+, restricted) only show their video to signed-in viewers: sign in here and LIVE Link asks TikTok as you. Your password never touches LIVE Link; the sign-in stays on this computer.');
    if (show) renderShow(show);
  }
  async function tiktokSignInClick() {
    if (!bridge.tiktokSignIn) return;
    if (ttSignedIn) { if (!confirm('Sign out of TikTok in LIVE Link? Restricted LIVEs may stop recording until you sign in again.')) return; await bridge.tiktokSignOut(); renderTikTokSetting(false, 'Signed out of TikTok.'); return; }
    renderTikTokSetting(false, 'Opening TikTok\'s sign-in page in a LIVE Link window...');
    await bridge.tiktokSignIn();
  }
  $('s-tiktok-btn').addEventListener('click', tiktokSignInClick);
  if (bridge.onTikTok) bridge.onTikTok((s) => { noteSignedIn(!!(s && s.signedIn)); ttNote = (s && s.note) || null; renderTikTokSetting(!!(s && s.signedIn), s && s.note); });
  if ($('s-obscontrol')) $('s-obscontrol').addEventListener('change', async (e) => { const r = await bridge.setSetting('obsControl', e.target.checked === true); e.target.checked = !!(r && r.ok === true && r.enabled === true); });
  $('s-capture').addEventListener('change', async (e) => { const r = await bridge.setSetting('captureEnabled', e.target.checked); if (r && r.ok === true) e.target.checked = !!r.enabled; });
  $('s-capture-pick').addEventListener('click', async () => {
    const box = $('capture-pick'), ol = $('capture-pick-list');
    if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
    ol.textContent = '';
    const list = bridge.captureSources ? (await bridge.captureSources()) || [] : [];
    const cur = $('s-capture-src').textContent;
    const add = (label, value, sub) => {
      const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button';
      b.textContent = label; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); }
      if ((value || 'Automatic (TikTok LIVE Studio, then OBS)') === cur) b.classList.add('chosen');
      b.addEventListener('click', async () => { await bridge.setSetting('captureSource', value); $('s-capture-src').textContent = value || 'Automatic (TikTok LIVE Studio, then OBS)'; box.classList.add('hidden'); });
      li.append(b); ol.append(li);
    };
    add('Automatic (TikTok LIVE Studio, then OBS)', null, null);
    for (const s of list.filter((x) => x.kind !== 'screen')) add(s.name, s.name, null);
    for (const s of list.filter((x) => x.kind === 'screen')) add(s.name, s.name, 'whole screen');
    if (!list.length) add('No windows found. Open your stream tool first.', null, null);
    box.classList.remove('hidden');
  });
  $('unpair').addEventListener('click', async () => {
    if (!confirm(private29 ? 'Forget this private pairing and close the picture? You will need a new code to reconnect.' : 'Remove this computer from your account? It stops sending taps until you connect it again with a new code from your dashboard. (To stop for a while, use Pause instead.)')) return;
    await bridge.unpair();
    $('settings').classList.add('hidden');
  });

  bridge.onState(render);
  bridge.getState().then(render, () => window.RVOpening?.unavailable());

  // ------------------------------------------------------------ recording + review clips (2.0)
  const fmtBytes = (n) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.max(0, Math.round((n || 0) / 1024 ** 2))} MB`);
  const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };
  let show = null, previewAt = 0;
  function renderShow(st) {
    if (!st) return;
    show = st;
    if (st.private29) { markPrivate(st); maybeAutoGuide(); return; }
    if (st.signInAvailable !== false) noteSignedIn(st.signedIn);
    const r = st.recording || {};
    const card = $('rec');
    card.classList.toggle('hidden', !current || current.phase !== 'ready');
    const saving=window.RVSetup?.recording(st,!!st.live).name==='saving';
    const destination=st.directOnly&&!st.live&&!r.recording&&st.enabled?window.RVSetup?.recording(st,false):null;
    $('rec-dot').className = 'rec-dot' + (saving ? ' on' : (r.recording || (st.enabled && st.ffmpegOk)) ? ' armed' : '');
    let title, note, detail = null, failed = false, retry = false, backup = false, signin = false, capture = false, fixnote = null;
    if (!st.ffmpegOk) { title = 'Recording unavailable'; note = 'This copy of LIVE Link is missing its recorder. Download the latest version from your dashboard.'; failed = !!st.live; }
    else if (r.recording && r.failure) {
      // LIVE, but nothing has been saved for a minute: red, with the reason, what to do, and what TikTok answered.
      failed = true; retry = true;
      const elapsed = Math.max(0, Math.floor((Date.now() - (r.failure.since || Date.now())) / 1000));
      title = 'Not recording';
      note = `${r.failure.text}. ${FAIL_HELP[r.failure.reason] || ''} Nothing saved for ${elapsed < 60 ? elapsed + " s" : Math.floor(elapsed / 60) + " min"}${r.nextTryAt ? `; next try ${fmtIn(r.nextTryAt - Date.now())}` : ''}.`;
      detail = !st.directOnly && r.failure.detail ? `What TikTok answered: ${r.failure.detail}` : null;
      // 2.0.8: what the host can do about it. Sign in to TikTok (restricted / blocked LIVEs), or record the stream window.
      signin = SIGNIN_REASONS.includes(r.failure.reason) && !st.signedIn && st.signInAvailable !== false && !!bridge.tiktokSignIn;
      capture = !!st.captureAvailable && !!bridge.captureNow;
      if (signin) fixnote = 'Sign in to TikTok once (TikTok\'s own page, in a LIVE Link window): LIVE Link then asks for your LIVE video as a signed-in viewer.';
      else if (st.captureAvailable && st.signedIn && SIGNIN_REASONS.includes(r.failure.reason)) fixnote = 'You are signed in to TikTok, and it still shares no video. Record your stream window instead (below), and send session.json to support.';
      if (capture) fixnote = `${fixnote ? fixnote + ' ' : ''}${st.captureEnabled ? 'The back-up recording is on: it starts by itself when it finds your stream window.' : 'Or record your stream window (TikTok LIVE Studio or OBS) with your computer\'s audio: one click, this LIVE only unless you switch it on in Settings.'}`;
    }
    else if (r.recording && r.video && !saving) {
      title = r.lastWriteAt>0 ? 'Checking the recording' : 'Starting the recording…';
      note = r.lastWriteAt>0 ? 'Waiting for fresh video to reach the recording file.' : 'Waiting for the first video to be saved.';
    }
    else if (r.recording && r.capture) {
      // 2.0.8: the back-up is recording the host's stream window.
      backup = true;
      title = 'Recording your stream window';
      note = `TikTok isn't sending LIVE Link your LIVE video, so LIVE Link is recording "${r.capture.source || 'your stream window'}" ${st.captureAudio === 'microphone' ? 'with your microphone' : "with your computer's audio"} instead. Review clips are made from it after your LIVE as usual. Keep that window open (it may be behind others).`;
    }
    else if (r.recording && !r.video) {
      const secs = r.waitingSince ? Math.round((Date.now() - r.waitingSince) / 1000) : 0;
      title = 'Starting the recording...';
      note = `Your LIVE is on. Waiting for TikTok to send the video${secs > 5 ? ` (${secs} s)` : ''}; LIVE Link asks again every few seconds. This card shows a warning if the video cannot be saved.`;
      retry = secs > 20;
    }
    else if (r.recording) { title = 'Recording your LIVE'; note = st.clipsOn ? (st.directOnly ? 'After the show, LIVE Link checks the website for completed reviews and sends artist clips.' : 'When your LIVE ends, every song review becomes a clip for the artist.') : 'Saved on this computer. Review clips start once the site switches them on for your channel.'; }
    else if (destination?.name==='drive') { title=destination.title; note=destination.text; failed=true; }
    else if (r.error === 'disk_full') { title = 'Not recording: disk almost full'; note = 'Less than 2 GB free. Delete old recordings (Recordings) or pick another folder in Settings.'; failed = !!st.live; }
    else if (r.error === 'folder' && (st.live || (st.directOnly && st.enabled))) { title = st.live ? 'Not recording' : 'Check folder'; note = "LIVE Link can't write to your recordings folder. Pick another folder in Settings."; failed = true; }
    else if (st.recordingAllowed === false) { title = 'Recording off for this launch'; note = 'Show 3.1 started with recording disabled. Review uploads are paused. Your saved choice is unchanged.'; }
    else if (!st.enabled) { title = 'Recording is off'; note = 'Switch it on in Settings to record your LIVEs and make review clips.'; }
    else if (st.live && st.hostStopped) { title = 'Recording stopped'; note = 'You stopped it for this LIVE. Press Record to start again.'; }
    else if (st.live) { title = 'Starting the recording...'; note = 'Getting your LIVE from TikTok.'; }
    else { title = 'Ready to record'; note = 'Your next TikTok LIVE is recorded automatically.'; }
    // After the LIVE: keep-open while clips are made, then a clear "safe to close".
    const done = renderAfterShow(st, r);
    if (done) { title = done.title; note = done.note; }
    renderMoment(st, r);
    recIssue = failed && !done ? { text: r.recording && r.failure ? `${r.failure.text}.` : note, signin, capture, retry: retry && !!bridge.retryRecording } : null;
    card.classList.toggle('failed', (failed && !done) || !!done?.attention);
    card.classList.toggle('backup', backup && !done);
    if ((failed && !done) || done?.attention) $('rec-dot').className = 'rec-dot fail';
    $('rec-title').textContent = title;
    $('rec-note').textContent = note;
    const det = $('rec-detail');
    det.classList.toggle('hidden', !detail || !!done);
    det.textContent = detail || '';
    $('rec-retry').classList.toggle('hidden', !retry || !!done || !bridge.retryRecording);
    $('rec-signin').classList.toggle('hidden', !signin || !!done);
    $('rec-capture').classList.toggle('hidden', !capture || !!done);
    const fn = $('rec-fixnote');
    fn.classList.toggle('hidden', !fixnote || !!done);
    fn.textContent = fixnote || '';
    const remind = $('rec-remind');
    remind.classList.toggle('hidden', !(st.storage && st.storage.remind));
    if (st.storage && st.storage.remind) remind.textContent = `Your recordings use ${fmtBytes(st.storage.totalBytes)}${st.storage.freeBytes != null ? ` and ${fmtBytes(st.storage.freeBytes)} is free` : ''}. Open Recordings to clear the ones you don't need.`;
    const tg = $('rec-toggle');
    tg.classList.toggle('hidden', !st.ffmpegOk || !(r.recording || (st.live && st.enabled)));
    tg.textContent = r.recording ? 'Stop recording' : 'Record';
    tickRec();
    if (r.recording && r.previewAt && r.previewAt !== previewAt && bridge.getPreview) {
      previewAt = r.previewAt;
      bridge.getPreview().then((src) => { const img = $('rec-preview'); if (src) { img.src = src; img.classList.remove('hidden'); } });
    }
    if (!r.recording) $('rec-preview').classList.add('hidden');
    if (!$('recordings').classList.contains('hidden')) loadRecordings();
    render210();
  }
  // What a host can do about each reason (the reason itself is in r.failure.text).
  const FAIL_HELP = {
    stream_restricted: 'Sign in to TikTok in LIVE Link (below) so it can ask as a signed-in viewer, or turn off the audience limit (18+) for your next LIVE. LIVE Link keeps trying.',
    tiktok_signin_needed: 'Sign in to TikTok in LIVE Link (below): it then asks for your LIVE video as a signed-in viewer. LIVE Link keeps trying meanwhile.',
    stream_sub_only: 'A subscribers-only or paid LIVE shares no video with viewers who are not in. Record your stream window instead (below).',
    stream_blocked: 'Sign in to TikTok in LIVE Link (below), try another network (a phone hotspot) or restart your router. LIVE Link keeps trying.',
    stream_unavailable: 'LIVE Link keeps asking. If it lasts, press Try again now, then send your recording folder (session.json) to support.',
    recording_failed: 'LIVE Link keeps trying other video qualities. If it lasts, send your recording folder (session.json) and log folder to support.',
    capture_no_window: 'Open TikTok LIVE Studio or OBS, or pick the window in Settings (Stream window to record). LIVE Link looks again every minute.',
    capture_failed: 'Check that your stream window is still open, then press Record my stream window instead.',
  };
  // Reasons the TikTok sign-in can fix (the red card offers the button for these while not signed in).
  const SIGNIN_REASONS = ['tiktok_signin_needed', 'stream_restricted', 'stream_blocked'];
  const fmtIn = (ms) => (ms <= 1500 ? 'now' : ms < 90000 ? `in ${Math.round(ms / 1000)} s` : `in ${Math.round(ms / 60000)} min`);
  $('rec-retry').addEventListener('click', async () => {
    const b = $('rec-retry');
    b.disabled = true; b.textContent = 'Asking TikTok...';
    try { if (bridge.retryRecording) await bridge.retryRecording(); } catch {}
    setTimeout(() => { b.disabled = false; b.textContent = 'Try again now'; }, 2500);
  });
  $('rec-signin').addEventListener('click', () => { if (bridge.tiktokSignIn) bridge.tiktokSignIn(); });
  $('rec-capture').addEventListener('click', async () => {
    const b = $('rec-capture');
    b.disabled = true; b.textContent = 'Starting the back-up...';
    let r = null;
    try { r = bridge.captureNow ? await bridge.captureNow() : null; } catch {}
    setTimeout(() => { b.disabled = false; b.textContent = 'Record my stream window instead'; if (r && r.ok === false) $('rec-fixnote').textContent = r.error === 'unavailable' ? 'The back-up recording is not available in this copy of LIVE Link.' : "Couldn't start the back-up recording right now."; }, 2500);
  });
  // The card after a LIVE. Busy: "Keep LIVE Link open" with what it's doing and a progress bar. Done: "safe to close".
  function renderAfterShow(st, r) {
    const bar = $('rec-progress');
    const card = $('rec');
    card.classList.remove('working', 'all-done');
    bar.classList.add('hidden');
    if (r.recording || (st.directOnly && st.live)) return null;
    const c = st.clips;
    const priorTitle = 'Other recordings need attention';
    const priorHelp = 'Check Recordings for missing confirmations. Check pairing and clip permission before retrying.';
    if (st.busy) {
      card.classList.add('working');
      let note = 'Your LIVE ended. Your clips start in a moment.', pct = null;
      if (st.directOnly && !c && st.lastClips?.pending && st.lastClips.sent > 0 && st.lastClips.sent === st.lastClips.total)
        note = 'Checking the website for late reviews.';
      if (c && c.phase === 'capture') note = 'Preparing your back-up recording (cutting the stream window capture into pieces)...';
      else if (c && c.phase === 'reviews') note = 'Finding the reviews from your LIVE...';
      else if (c && c.phase === 'clip') { note = `Making review clips: ${c.index} of ${c.total}${c.title ? ` · ${c.title}` : ''}. About ${Math.max(1, Math.round((c.total - c.index + 1) * 1.5))} min left.`; pct = (c.index - 1) / Math.max(1, c.total); }
      else if (c && c.phase === 'send') note = 'Clip saved on this PC. Sending it to the artist...';
      else if (c && c.phase === 'full') { note = `Sending full reviews, ${c.index} of ${c.total}.`; pct = (c.index - 1) / Math.max(1, c.total); }
      else if (c && c.phase === 'moment') { note = `Making your "Clip that" moments: ${c.index} of ${c.total}.`; pct = (c.index - 1) / Math.max(1, c.total); }
      else if (c && c.phase === 'fullshow') note = 'Saving your full show as one file...';
      if (pct !== null) { bar.classList.remove('hidden'); $('rec-progress-bar').style.width = `${Math.round(pct * 100)}%`; bar.setAttribute('aria-valuenow', String(Math.round(pct * 100))); }
      // Another recording can be waiting for a receipt while this one
      // is rendering, transferring or waiting for a late website review.
      if (st.directOnly && st.lastClips?.clipAccess)
        return { title:'Check artist clip access', note:`Keep LIVE Link open. ${note} Check pairing and clip permission before retrying in Recordings.`, attention:true };
      if (st.directOnly && st.otherClipsPending)
        return { title:priorTitle, note:`Keep LIVE Link open. ${note} ${priorHelp}`, attention:true };
      return { title: 'Keep LIVE Link open: finishing your clips', note };
    }
    // A local show and an artist receipt are distinct. Pending includes a late site reply.
    if (st.directOnly && st.doneAt) {
      const l = st.lastClips;
      const sent = Number.isSafeInteger(l?.sent) && l.sent > 0 ? l.sent : 0;
      const bits = [];
      if (sent) bits.push(sent + (sent === 1 ? ' review confirmed.' : ' reviews confirmed.'));
      if (l?.withGaps) bits.push(l.withGaps+' sent with missing footage.');
      if (st.lastFullShow?.dir && st.lastFullShow.dir === l?.dir) bits.push('Full show saved locally.');
      const warn = (title, note) => ({ title, note: [...bits, note].join(' '), attention: true });
      if (!st.clipsOn) return warn('Artist delivery is off', 'Check your host and clip settings in Recordings.');
      if (l?.clipAccess) return warn('Check artist clip access', 'Check pairing and clip permission. Then retry in Recordings.');
      if (l?.submissionHolds) return warn('Check the original submission', 'The website did not confirm the same song. Keep the recording and check the review before retrying.');
      if (l?.waitingEnd || st.waitingEnd) return warn('Finish the review on the website', 'Close the last song there. Keep LIVE Link open while it checks again.');
      if (l?.sourceBlocked) return warn('Original recording needed', 'Keep the folder. Open Recordings for recovery steps before retrying.');
      if (l?.held) return warn('Review timing needs a check', 'Keep this recording. Open Recordings to check which reviews can be rebuilt.');
      if (l?.notRecorded) return warn('Missing review footage', 'Open Recordings to check what was saved.');
      if (l?.failed) return warn('Artist clips need attention', 'Open Recordings and choose Make & send clips to retry.');
      if (st.otherClipsPending) return warn(priorTitle, priorHelp);
      if (!l) return warn('Check artist delivery', 'Delivery is unconfirmed. Open Recordings to check the show.');
      if (l.pending || !sent || sent !== l.total) return warn('Artist delivery pending', 'Keep LIVE Link open. Check Recordings for missing confirmations.');
      if (l.withGaps) return warn('Sent with gaps', 'Check Recordings. Retrying cannot restore missing footage.');
      card.classList.add('all-done');
      return { title: 'Clip processing complete', note: bits.join(' ') };
    }
    if (st.doneAt && st.lastClips && st.lastClips.notRecorded) {
      return { title: "Done: this LIVE wasn't recorded", note: `No review clips: nothing of the LIVE was saved, so there was nothing to cut. Recordings shows why. It's safe to close LIVE Link.` };
    }
    if (st.doneAt && st.lastClips) {
      card.classList.add('all-done');
      const l = st.lastClips;
      const bits = [];
      if (l.sent) bits.push(`${l.sent} review clip${l.sent === 1 ? '' : 's'} sent`);
      if (l.failed) bits.push(`${l.failed} didn't send: open Recordings and press Make & send clips`);
      if (st.lastFullShow) bits.push('full show saved');
      return { title: l.failed ? 'Done: some clips need resending' : 'All done: safe to close LIVE Link', note: bits.join(' · ') };
    }
    if (st.doneAt && st.lastFullShow) { card.classList.add('all-done'); return { title: 'All done: safe to close LIVE Link', note: 'Your full show is saved.' }; }
    return null;
  }

  // "Clip that": only while recording. The label shows the hotkey; each new mark (button or hotkey) flashes "Marked!".
  let momentFlash = null, lastMoments = null;
  function renderMoment(st, r) {
    const box = $('moment');
    // Only once video is coming in: a mark before that has nothing to clip.
    box.classList.toggle('hidden', !r.recording || r.video === false);
    if (!r.recording || r.video === false) { if (!r.recording) lastMoments = null; return; }
    const key = st.momentKey && st.momentKey !== 'off' ? st.momentKey : null;
    $('moment-key').textContent = key || '';
    $('moment-key').classList.toggle('hidden', !key);
    const n = r.moments || 0;
    if (lastMoments !== null && n > lastMoments) flashMarked();
    lastMoments = n;
    if (!momentFlash) $('moment-label').textContent = 'Clip that';
    $('moment-note').textContent = n
      ? `${n} moment${n === 1 ? '' : 's'} marked. Each becomes a 45-second phone clip after your LIVE.${st.momentKeyOk === false ? ' (Your hotkey is taken by another app: change it in Settings.)' : ''}`
      : `Something wild just happened? ${key ? `Press ${key} or this button` : 'Press this button'}: the last 35 seconds become a clip after your LIVE.`;
  }
  function flashMarked() {
    const b = $('moment-btn');
    b.classList.add('marked');
    $('moment-label').textContent = 'Marked!';
    clearTimeout(momentFlash);
    momentFlash = setTimeout(() => { momentFlash = null; b.classList.remove('marked'); $('moment-label').textContent = 'Clip that'; }, 1400);
  }
  $('moment-btn').addEventListener('click', () => { if (bridge.markMoment) bridge.markMoment(); });
  function tickRec() {
    const r = show && show.recording;
    $('rec-meta').textContent = r && r.recording ? `${fmtClock(Date.now() - r.startedAt)} · ${fmtBytes(r.bytes)}` : '';
  }
  // Once a second: the recording clock, and the "waiting for TikTok's video (N s)" count while it waits.
  setInterval(() => { const r = show && show.recording; if (r && r.recording && (r.video === false || r.failure || (r.lastWriteAt>0&&Date.now()-r.lastWriteAt>=15000))) renderShow(show); else tickRec(); }, 1000);
  $('rec-toggle').addEventListener('click', () => (show && show.recording && show.recording.recording ? bridge.stopRecording() : bridge.startRecording()));
  $('rec-open').addEventListener('click', () => bridge.openRecording(show && show.recording && show.recording.recording ? show.recording.dir : ''));
  $('rec-manage').addEventListener('click', () => { $('recordings').classList.remove('hidden'); loadRecordings(); });
  $('rec-folder').addEventListener('click', () => bridge.openRecording(''));
  $('close-recordings').addEventListener('click', () => $('recordings').classList.add('hidden'));

  async function loadRecordings() {
    const list = (await bridge.listRecordings()) || [];
    const ol = $('rec-list');
    ol.textContent = '';
    $('rec-empty').classList.toggle('hidden', list.length > 0);
    const total = list.reduce((n, x) => n + (x.bytes || 0), 0);
    $('rec-summary').textContent = list.length ? `${list.length} recording${list.length === 1 ? '' : 's'} · ${fmtBytes(total)}${show && show.storage && show.storage.freeBytes != null ? ` · ${fmtBytes(show.storage.freeBytes)} free` : ''}. Kept until you delete them.` : '';
    for (const x of list) {
      const li = document.createElement('li');
      const head = document.createElement('div'); head.className = 'rl-head';
      const when = new Date(x.startedAt || Date.now());
      const t = document.createElement('b'); t.textContent = `${when.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
      const meta = document.createElement('span'); meta.className = 'rl-meta';
      const dur = x.endedAt ? fmtClock(x.endedAt - x.startedAt) : 'recording now';
      const outcomes = [
        x.clips.sent && `${x.clips.sent} clip${x.clips.sent === 1 ? '' : 's'} sent`,
        x.clips.withGaps && (x.clips.withGaps + ' with gaps'),
        x.clips.failed && `${x.clips.failed} failed`,
        x.clips.pendingFull && (x.clips.pendingFull + ' full pending'),
        x.clips.submissionHolds && (x.clips.submissionHolds + ' to check against the original song'),
        x.clips.waitingEnd && (x.clips.waitingEnd + ' waiting for the review to end'),
        x.clips.clipAccess ? 'check access' : x.clips.checkPending && 'site check pending',
        x.clips.held && (x.clips.held + ' on hold'),
        x.clips.unverified && `${x.clips.unverified} unconfirmed`
      ].filter(Boolean);
      const clips = x.working ? 'making clips...' : outcomes.join(', ') || 'no clips yet';
      const mo = x.moments || { marked: 0, made: 0 };
      const moments = mo.marked ? ` · ${mo.made} of ${mo.marked} moment clip${mo.marked === 1 ? '' : 's'}` : '';
      const full = x.fullShow ? ' · full show saved' : '';
      const backup = x.captured ? ' · back-up recording (stream window)' : '';
      // Nothing of the LIVE saved: never listed like a normal recording.
      const bad = x.failed;
      meta.textContent = bad && !x.recording
        ? `@${x.handle || ''} · ${dur} LIVE · nothing saved${clips === 'no clips yet' ? '' : ` · ${clips}`}`
        : `@${x.handle || ''} · ${dur} · ${fmtBytes(x.recordedBytes != null ? x.recordedBytes : x.bytes)} · ${clips}${moments}${full}${backup}`;
      head.append(t, meta);
      if (!x.recording && !x.working && (x.clips.submissionHolds || x.clips.waitingEnd || x.clips.withGaps || x.clips.unverified || x.clips.failed || x.clips.held || x.clips.pendingFull || x.clips.clipAccess || x.clips.checkPending)) {
        const help = document.createElement('span'); help.className = 'rl-meta';
        const advice = [];
        if (x.clips.clipAccess) advice.push('Check pairing and artist clip permission before retrying.');
        if (x.clips.submissionHolds) advice.push('Keep this recording. The website did not confirm the original submission. Check the song on the website. Retrying cannot override a mismatch.');
        if (x.clips.waitingEnd) advice.push('Finish the open review on the website. Keep LIVE Link open to check again.');
        if (x.clips.pendingFull || x.clips.checkPending) advice.push('Keep this recording. Use Make & send clips to retry missing confirmations.');
        if (x.clips.sourceBlocked)
          advice.push('Restore the original recording pieces or the unchanged LIVE Link archive to this folder before retrying. A different video of the same length cannot be used.');
        if (x.clips.held && (x.clips.rebuildable || x.clips.held > (x.clips.sourceBlocked || 0))) {
          advice.push('Keep this recording. Check the artist and review times on the website.');
          if (x.clips.rebuildable && show?.clipsOn && !bad)
            advice.push('Make & send clips can rebuild '+x.clips.rebuildable+' full review'+(x.clips.rebuildable===1?'':'s')+' from saved footage. Existing highlights stay in place.');
          if (x.clips.held > (x.clips.rebuildable || 0) + (x.clips.sourceBlocked || 0))
            advice.push('A timing conflict or different artist blocks delivery. Retrying cannot override a conflict.');
        }
        if (x.clips.withGaps) advice.push('Some delivered reviews have missing footage. Retrying cannot restore it.');
        if (x.clips.unverified) advice.push('Check the artist’s review page for the video before deleting this recording. Unconfirmed clips won’t be sent again automatically.');
        if (x.clips.failed > (x.clips.submissionHolds || 0) && !bad && !x.clips.sourceBlocked) advice.push(show?.clipsOn ? 'Use Make & send clips to retry failed clips.' : 'Check your connection and enable artist clips before retrying.');
        help.textContent = advice.join(' ');
        if (advice.length) head.append(help);
      }
      if (bad) {
        li.classList.add('failed');
        const why = document.createElement('span'); why.className = 'rl-fail';
        why.textContent = `${x.recording ? 'Not recording' : 'Recording failed'}: ${bad.text}${bad.detail ? ` (${bad.detail})` : ''}`;
        head.append(why);
      }
      const acts = document.createElement('div'); acts.className = 'rl-acts';
      const btn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = `ghost small ${cls || ''}`; b.textContent = label; b.addEventListener('click', fn); acts.append(b); return b; };
      btn('Open', '', () => bridge.openRecording(x.dir));
      if (x.fullShow && bridge.openFullShow) btn('Open full show', '', () => bridge.openFullShow(x.dir));
      else if (!x.recording && !x.working && x.endedAt && bridge.makeFullShow) btn('Make full show', '', async () => { const r = await bridge.makeFullShow(x.dir); if (r && r.ok) loadRecordings(); });
      if (mo.made && bridge.openMoments) btn('Open moments', '', () => bridge.openMoments(x.dir));
      const canMake = show && (show.clipsOn || mo.marked > mo.made);
      if (!x.recording && canMake && !x.working) btn(show.clipsOn ? 'Make & send clips' : 'Make moment clips', '', async () => { const r = await bridge.makeClips(x.dir); if (!r || !r.ok) meta.textContent += ` · ${r && r.error === 'clips_off' ? 'clips are not switched on for your channel yet' : "couldn't start"}`; else loadRecordings(); });
      if (!x.recording && !x.working) {
        const del = btn('Delete', 'danger', async () => {
          if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'Delete for good?'; setTimeout(() => { del.dataset.sure = ''; del.textContent = 'Delete'; }, 4000); return; }
          const r = await bridge.deleteRecording(x.dir);
          if (r && r.ok) loadRecordings(); else meta.textContent += " · couldn't delete";
        });
      }
      li.append(head, acts);
      ol.append(li);
    }
  }

  // ------------------------------------------------------------ 2.1.0: status light, TikTok card, setup guide, pre-show check, alerts
  const ACT_LABEL = { check: 'Check now', retry: 'Retry', manual: 'Paste LIVE link', signin: 'Sign in to TikTok', dashboard: 'Open dashboard', record: 'Turn on recording', install: 'Install now', update: 'Download update' };
  function doAction(a) {
    if (a === 'check' || a === 'retry') return bridge.retry();
    if (a === 'manual') return openManual();
    if (a === 'signin') return signIn();
    if (a === 'record') return Promise.resolve(bridge.setSetting('recordEnabled', true)).then(() => (bridge.getShow ? bridge.getShow().then(renderShow) : null));
    if (a === 'install') return updateAction('install', $('update-btn'));
    if (a === 'update') return bridge.open('update');
    return bridge.open('dashboard');
  }
  function render210() { renderLight(); renderTtCard(); renderGuide(); renderPreshow(); maybeAutoGuide(); }

  // The TikTok sign-in inside LIVE Link (the recorder's), from the show state and the sign-in window's events.
  let signedInNow = null, ttNote = null, ttDoneUntil = 0, ttTimer = null;
  function noteSignedIn(on) {
    if (on == null) return;
    if (on && signedInNow === false) ttDoneUntil = Date.now() + 10000;   // the card turns green for a moment
    signedInNow = !!on;
  }
  function signIn() {
    if (!bridge.tiktokSignIn) return;
    ttNote = "Opening TikTok's sign-in page in a LIVE Link window...";
    render210();
    bridge.tiktokSignIn();
  }
  const TT_WHY = "Why: TikTok shows 18+ and some other LIVEs only to signed-in viewers, so LIVE Link can't record them without it. LIVE Link never sees your password (you type it on TikTok's own page), and the sign-in stays on this computer.";
  function renderTtCard() {
    const card = $('ttcard'), s = current, st = show;
    const can = !!(s && s.phase === 'ready' && st && st.ffmpegOk !== false && st.signInAvailable !== false && bridge.tiktokSignIn) && signedInNow !== null;
    const done = signedInNow === true, flash = done && Date.now() < ttDoneUntil;
    card.classList.toggle('hidden', !can || (done && !flash));
    if (!can) return;
    card.classList.toggle('done', done);
    $('ttcard-title').textContent = done ? 'TikTok connected: every LIVE can record' : 'Connect your TikTok so every LIVE records';
    $('ttcard-steps').classList.toggle('hidden', done);
    $('ttcard-btn').classList.toggle('hidden', done);
    $('ttcard-note').textContent = done ? 'Signed in. LIVE Link now asks TikTok for your LIVE video as a signed-in viewer, so 18+ and restricted LIVEs record too.' : ttNote || TT_WHY;
    clearTimeout(ttTimer);
    if (flash) ttTimer = setTimeout(renderTtCard, ttDoneUntil - Date.now() + 50);
  }
  $('ttcard-btn').addEventListener('click', signIn);

  // The light: one verdict for the whole app (connection, setup, recording) and the one fix.
  let recIssue = null, lightAct = null;
  function renderLight() {
    const el = $('light'), s = current;
    if (!s || s.phase === 'unpaired' || s.phase === 'revoked') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const steps = (s.steps || []).filter((x) => x.key !== 'signin');   // the TikTok card covers the sign-in
    const st = show || {}, r = st.recording || {};
    // a recording row in trouble is shown as NOT RECORDING (with its own fix), not as a generic problem
    const problem = steps.find((x) => x.state === 'problem' && !(x.key === 'rec' && recIssue)), todo = steps.find((x) => x.state === 'todo');
    let kind, word, text, act = null;
    if (s.phase === 'update_required') { kind = 'bad'; word = 'UPDATE NEEDED'; text = 'This version of LIVE Link is too old to work. Update it to keep going.'; act = 'update'; }
    else if (problem || s.phase === 'locked') { kind = 'bad'; word = 'PROBLEM'; text = problem ? `${problem.label}: ${problem.text}` : (s.message && s.message.text) || ''; act = problem && problem.action; }
    else if (recIssue) { kind = 'bad'; word = 'NOT RECORDING'; text = recIssue.text; act = recIssue.signin ? 'signin' : recIssue.capture ? 'capture' : recIssue.retry ? 'recretry' : null; }
    else if (s.lost) { kind = 'bad'; word = 'LOST YOUR LIVE'; text = 'Reconnecting to TikTok by itself. If it lasts, check your internet.'; act = 'check'; }
    else if (s.phase !== 'ready' || todo) { kind = 'setup'; word = 'SETUP STEP'; text = todo ? `${todo.label}: ${todo.text}` : (s.message && s.message.text) || ''; act = todo && todo.action; }
    else if (s.paused) { kind = 'paused'; word = 'PAUSED'; text = "LIVE Link isn't watching your TikTok. It starts again with your next show, or press Resume."; act = 'resume'; }
    else if (s.connected) {
      const saving=window.RVSetup?.recording(st,true).name==='saving';
      kind = 'good'; word = saving?'RECORDING':'CONNECTED';
      text = st.ffmpegOk === false || st.enabled === false ? 'Connected to your LIVE. Recording is off (Settings).'
        : r.recording && !saving ? 'Connected to your LIVE. Waiting for video to be saved.'
        : r.recording ? 'Connected to your LIVE and recording it.' : 'Connected to your LIVE.';
    }
    else if (s.atom === 'connecting') { kind = 'setup'; word = 'CONNECTING'; text = 'Connecting to your LIVE...'; }
    else { kind = 'ready'; word = 'READY'; text = 'Waiting for your LIVE. Go LIVE on TikTok and this light turns green.'; }
    ['good', 'ready', 'setup', 'bad', 'paused'].forEach((k) => el.classList.toggle(k, k === kind));
    $('light-word').textContent = word;
    $('light-text').textContent = text;
    const LABEL = { ...ACT_LABEL, capture: 'Record my stream window', recretry: 'Try again now', resume: 'Resume' };
    const b = $('light-btn');
    // only fixes the big hero button doesn't already offer (it does the dashboard, retry, paste-link and Resume)
    lightAct = act && LABEL[act] && !['dashboard', 'retry', 'manual', 'resume'].includes(act) ? act : null;
    b.classList.toggle('hidden', !lightAct);
    if (lightAct) b.textContent = LABEL[lightAct];
  }
  $('light-btn').addEventListener('click', () => {
    const a = lightAct;
    if (a === 'capture') $('rec-capture').click();
    else if (a === 'recretry') $('rec-retry').click();
    else if (a === 'resume') bridge.setSetting('paused', false);
    else if (a) doAction(a);
  });

  // A list of steps with a state each (the setup guide and the pre-show check).
  function renderItems(ol, items) {
    ol.textContent = '';
    items.forEach((x, i) => {
      const li = document.createElement('li');
      li.className = x.state + (x.now ? ' cur' : '');   // not 'now': .now is the song card
      const ico = document.createElement('span'); ico.className = 'ico'; ico.textContent = x.state === 'done' ? '\u2713' : x.state === 'problem' ? '!' : String(i + 1);
      const body = document.createElement('div');
      const b = document.createElement('b'); b.textContent = x.title;
      const t = document.createElement('span'); t.className = 't'; t.textContent = x.text;
      body.append(b, t);
      li.append(ico, body);
      if (x.action && x.state !== 'done' && x.action !== 'finish' && !x.now) {
        const a = document.createElement('button'); a.type = 'button'; a.className = 'act'; a.textContent = ACT_LABEL[x.action] || 'Open';
        a.addEventListener('click', () => doAction(x.action));
        li.append(a);
      } else li.append(document.createElement('span'));
      ol.append(li);
    });
  }

  // One show per team. Recheck saved devices at startup, without interrupting an active show.
  let appVersion = null, guideOpen = false, guideAuto = false;
  function guideItems() {
    const s = current || {}, st = show || {};
    const tt = (s.steps || []).find((x) => x.key === 'tt');
    const paired = s.phase === 'ready';
    const items = [];
    items.push(paired ? { state: 'done', title: 'Connect this computer', text: 'Connected to ReactivVibeAI.' }
      : { state: 'todo', title: 'Connect this computer', text: s.phase === 'pending_approval' ? 'Click Approve on your host dashboard.' : (s.message && s.message.text) || 'Finish connecting this computer.', action: 'dashboard' });
    items.push(paired && tt && tt.state === 'done' ? { state: 'done', title: 'Verify your TikTok', text: tt.text }
      : { state: 'todo', title: 'Verify your TikTok', text: 'On your host dashboard: LIVE Link tab, TikTok verification. Then LIVE Link knows which LIVE is yours.', action: 'dashboard' });
    if (st.signInAvailable !== false && bridge.tiktokSignIn && signedInNow !== null) {
      items.push(signedInNow ? { state: 'done', title: 'Sign in to TikTok in LIVE Link', text: 'Signed in: 18+ and restricted LIVEs record too.' }
        : { state: 'todo', title: 'Sign in to TikTok in LIVE Link', text: ttNote || 'Use the TikTok account you go LIVE on. The QR code with your phone is easiest. LIVE Link never sees your password.', action: 'signin' });
    }
    items.push(s.connected ? { state: 'done', title: 'Go LIVE on TikTok', text: 'Your LIVE is connected: the light at the top is green.' }
      : { state: 'todo', title: 'Go LIVE on TikTok', text: 'Leave LIVE Link open. When you go LIVE it connects by itself, and the light at the top turns green.', action: 'finish' });
    const cur = items.find((x) => x.state !== 'done');
    if (cur) cur.now = true;
    return items;
  }
  let guideVt=null,guidePhone=null;
  function setupState(){
    if(private29)return {current:current||{private29:true},vt:guideVt,phone:guidePhone,cap:{vt:!!bridge.prepareVtuber,phone:!!bridge.togglePhone}};
    const s=current||{},account=guideItems().slice(0,-1).map(x=>({...x,label:ACT_LABEL[x.action]}));
    if(signedInNow===null&&bridge.tiktokSignIn&&show?.signInAvailable!==false)
      account.push({state:'wait',title:'Checking TikTok sign-in',text:'Waiting for TikTok account status.',action:'refresh',label:'Check again'});
    return {current:s,account,site:s.steps?.find(x=>x.key==='site'),taps:s.steps?.find(x=>x.key==='send'),
      paused:s.paused,show,vt:guideVt,phone:guidePhone,cap:{vt:!!bridge.prepareVtuber,phone:!!bridge.togglePhone}};
  }
  async function setupAction(a){
    if(private29&&a==='picture'){
      const card=await bridge.openVtuber();
      renderVtuber(card);
      if(!card?.picture)throw Error();
      return card;
    }
    if(['setup','fit','launch','returning','restore'].includes(a)){
      const card=await bridge.prepareVtuber(a);renderVtuber(card);
      return card;
    }
    if(a==='board'){closeGuide();return;}
    if(a==='copy')return bridge.copyPhoneObs?.();
    if(a==='phone'){
      const c=await bridge.getPhone();
      renderPhone(c?.on?c:await bridge.togglePhone());return;
    }
    if(a==='refresh'){
      await Promise.all([bridge.getVtuber?.().then(renderVtuber),bridge.getPhone?.().then(renderPhone),
        bridge.getState().then(render),bridge.getShow?.().then(renderShow)]);
      return;
    }
    if(Object.hasOwn(ACT_LABEL,a))return doAction(a);
  }
  const hostSetup=window.RVSetupView?.mount({state:setupState,act:setupAction,close:closeGuide})||{render(){},open(){},close(){},reset(){}};
  function renderGuide(){
    $('setup-shortcut').classList.toggle('hidden',private29?!current?.privateReady:current?.phase!=='ready');
    if(guideOpen)hostSetup.render();
  }
  function openGuide(auto=false){
    if(private29&&!current?.privateReady)return;
    guideOpen=true;
    $('settings').classList.add('hidden');$('guide').classList.remove('hidden');
    hostSetup.open(auto===true);
    setupAction('refresh').catch(()=>{});
  }
  function closeGuide(){
    guideOpen=false;$('guide').classList.add('hidden');hostSetup.close();
    $('setup-shortcut').focus?.();
  }
  $('setup-shortcut').addEventListener('click',openGuide);
  function maybeAutoGuide(){
    if(!window.RVSetupView||guideAuto||guideOpen||!appVersion||!current||!show)return;
    if(private29&&!current.privateReady)return;
    if(current.phase!=='ready'&&current.phase!=='pending_approval')return;
    if(current.connected||current.tiktok?.status==='live'||show.recording?.recording||show.live||current.dryRun){guideAuto=true;return;}
    if(!private29&&show.signInAvailable!==false&&bridge.tiktokSignIn&&signedInNow===null)return;
    if(current.phase==='pending_approval')return;
    guideAuto=true;
    openGuide(!private29);
  }
  bridge.getSettings().then((st) => { markPrivate(st); appVersion = (st && st.version) || null; window.RVOpening?.settings(st); maybeAutoGuide(); }).catch(() => {});

  // The pre-show check: 10 minutes before a scheduled show (main.js sends 'preshow').
  let preshowAt = null;
  function preshowItems() {
    const st = show || {}, u = upd || {};
    const items = [];
    if (st.signInAvailable !== false && bridge.tiktokSignIn) {
      items.push(signedInNow ? { state: 'done', title: 'TikTok sign-in', text: 'Signed in.' }
        : { state: 'todo', title: 'TikTok sign-in', text: 'Not signed in: an 18+ or restricted LIVE would not record.', action: 'signin' });
    }
    items.push(st.ffmpegOk === false ? { state: 'problem', title: 'Recording', text: "This copy of LIVE Link can't record. Download the latest version.", action: 'update' }
      : st.enabled === false ? { state: 'todo', title: 'Recording', text: 'Off: this LIVE would not be recorded, and no review clips would be made.', action: 'record' }
      : { state: 'done', title: 'Recording', text: 'On: your LIVE records by itself.' });
    if (private29) return items;
    items.push(u.status === 'ready' && !u.blocked ? { state: 'todo', title: 'Update', text: `LIVE Link ${u.version} is ready. Install it now: it takes a few seconds and LIVE Link opens again.`, action: 'install' }
      : u.status === 'downloading' ? { state: 'wait', title: 'Update', text: `Downloading ${u.version || 'the update'} (${Math.round((u.progress || 0) * 100)}%)...` }
      : { state: 'done', title: 'Up to date', text: u.status === 'ready' ? `LIVE Link ${u.version} installs after your LIVE.` : `You have the latest LIVE Link${appVersion ? ` (${appVersion})` : ''}.` });
    return items;
  }
  function renderPreshow() {
    if (preshowAt == null) return;
    const items = preshowItems();
    const cur = items.find((x) => x.state === 'todo' || x.state === 'problem');   // the big button fixes it
    if (cur) cur.now = true;
    renderItems($('preshow-steps'), items);
    const left = preshowAt - Date.now();
    $('preshow-title').textContent = left > 60000 ? `Your show starts in ${Math.round(left / 60000)} min` : 'Your show is starting';
    $('preshow-when').textContent = `Scheduled for ${new Date(preshowAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. A quick check so this LIVE records and fills the hype bar:`;
    const b = $('preshow-btn');
    b.dataset.action = cur ? cur.action : 'close';
    b.textContent = cur ? ACT_LABEL[cur.action] || 'Fix it' : "All good: I'm ready";
    $('preshow-close').classList.toggle('hidden', !cur);
  }
  function closePreshow() { preshowAt = null; $('preshow').classList.add('hidden'); }
  function openPreshow(at) { preshowAt = Number(at) || Date.now(); $('preshow').classList.remove('hidden'); renderPreshow(); }
  $('preshow-btn').addEventListener('click', () => { const a = $('preshow-btn').dataset.action; if (a === 'close') closePreshow(); else doAction(a); });
  $('preshow-close').addEventListener('click', closePreshow);
  if (bridge.onPreshow) bridge.onPreshow((p) => openPreshow(p && p.at));
  setInterval(renderPreshow, 15000);

  // The alert (main.js sends 'alert' when the LIVE drops or stops recording): the light flashes, plus a short sound
  // unless Settings > Alert sound is off.
  let audioCtx = null, alarmTimer = null;
  function alertSound() {
    try {
      audioCtx = audioCtx || new window.AudioContext();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime + 0.02;
      [[880, 0], [587, 0.2]].forEach(([f, d]) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + d); o.stop(t0 + d + 0.2);
      });
    } catch {}
  }
  if (bridge.onAlert) bridge.onAlert((a) => {
    if (a && a.sound) alertSound();
    const l = $('light');
    l.classList.remove('alarm'); void l.offsetWidth; l.classList.add('alarm');
    clearTimeout(alarmTimer); alarmTimer = setTimeout(() => l.classList.remove('alarm'), 6000);
  });

  if (bridge.onShow) { bridge.onShow(renderShow); bridge.getShow().then(renderShow); }

  // ---------------------------------------------------------------- 2.2.0: the VTuber card
  // Every word on it comes from the app (core/vtuber-host.js vtuberCard): one plain sentence that says what to do.
  const VT_PILL = { off: 'OFF', wait: 'STARTING', ok: 'READY', on: 'ON', fix: 'FIX THIS' };
  let vtBusy = false;
  const privateReturn = c => private29 && c?.private29 && c.privateReady && c.open && c.page &&
    c.delivery?.privatePreview && c.stage === 'back';
  function renderVtuber(c) {
    guideVt=c;if(guideOpen)renderGuide();
    const card = $('vtcard');
    if (!card) return;
    if (private29) {
      card.classList.toggle('hidden', !current?.privateReady || !c?.show);
      if (!current?.privateReady || !c?.show) return;
      const b = $('vtcard-btn');
      const rendering = c.picture && c.active && c.delivery?.pictureReady;
      $('vtcard-pill').textContent = !c.open ? 'CLOSED' : !c.picture ? 'CONTROLS' : rendering ? 'LOCAL PREVIEW' : 'PRIVATE';
      $('vtcard-text').textContent = !c.open ?
        (c.tone==='fix' ? 'The private controls couldn’t open. Check that other VTuber sessions are closed and try again.' :
        'Use an OBS camera or RV Tracker over USB. Link the portrait to OBS from Show.') :
        !c.picture ? 'Keep working in Show or open your portrait again.' :
        rendering ? 'Keep the portrait open. Use Connect OBS in Show, then check your picture in OBS before starting Virtual Camera.' :
        c.active ? 'Waiting for the portrait to draw your picture.' : 'Complete your private fitting to see your avatar in the portrait window.';
      b.disabled = vtBusy || (!c.open && c.tone==='wait');
      b.textContent = !c.open ? 'Open camera check' : !c.picture ? 'Reopen picture' :
        privateReturn(c) ? 'Private fitting' : 'Show controls';
      $('vtcard-close').classList.toggle('hidden', !c.open);
      $('vtcard-close').textContent = c.picture ? 'Close both' : 'Close controls';
      return;
    }
    if (!c || !c.show) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    for (const k of Object.keys(VT_PILL)) card.classList.toggle(k, c.tone === k);
    $('vtcard-pill').textContent = VT_PILL[c.tone] || '';
    $('vtcard-text').textContent = c.text || '';
    const b = $('vtcard-btn');
    b.classList.toggle('hidden', !c.button);
    b.textContent = c.button || '';
    b.disabled = vtBusy;
    $('vtcard-close').classList.toggle('hidden', !c.open);
    renderPuppetKeys(c.puppet);
  }

  // V8: the puppet show keys (core/puppet-keys.js). They work in any window, but only while VTuber is open with the
  // Mask and a show is on (2.3.1: a song on air, up to 30 minutes after one, or the TikTok LIVE connected); every
  // sentence here says so in plain words.
  const KEY_STATE = { held: 'ready', taken: 'taken', off: 'off', idle: '' };
  // V9 fix round 1: the keys he set, in plain words: "Ctrl+Alt+1 to 9 and 0", "F13 to F23", "Ctrl+Alt+9 and 0, F13 to
  // F20". Runs of three or more read "a to b"; Ctrl+Alt+0 comes after 9 but never joins its run (it is not "10").
  function keysSummary(keys) {
    const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
    const runs = (ns, name) => {
      const out = [];
      for (const n of [...new Set(ns)].sort((a, b) => a - b)) { const r = out[out.length - 1]; if (r && n === r[1] + 1 && n !== 10) r[1] = n; else out.push([n, n]); }
      return out.flatMap(([a, b]) => (b - a >= 2 ? [`${name(a)} to ${name(b)}`] : b > a ? [name(a), name(b)] : [name(a)]));
    };
    const digits = [], fkeys = [];
    for (const k of keys) {
      let m = /^Ctrl\+Alt\+(\d)$/.exec(k);
      if (m) { digits.push(m[1] === '0' ? 10 : Number(m[1])); continue; }
      m = /^F(\d+)$/.exec(k);
      if (m) fkeys.push(Number(m[1]));
    }
    const d = runs(digits, (n) => (n === 10 ? '0' : String(n)));
    if (d.length) d[0] = 'Ctrl+Alt+' + d[0];
    const f = runs(fkeys, (n) => `F${n}`);
    return [d.length ? and(d) : '', f.length ? and(f) : ''].filter(Boolean).join(', ') || keys.join(', ');
  }
  let puppetKey = '';
  function renderPuppetKeys(p) {
    const box = $('vtkeys');
    if (!box) return;
    // V9: the galaxy and sign lines. Their words come from the app (core/puppet-keys.js keyLine): "press" only while the
    // key is really held, otherwise why it does nothing right now; '' = no line (no key, or the keys switched off).
    const lines = [['vtkeys-galaxy', 'galaxy'], ['vtkeys-sign', 'sign']];
    if (!p || !Array.isArray(p.rows)) { box.classList.add('hidden'); for (const [id] of lines) { const el = $(id); if (el) el.classList.add('hidden'); } return; }
    box.classList.remove('hidden');
    for (const [id, k] of lines) { const el = $(id); if (!el) continue; const t = typeof p[k] === 'string' ? p[k] : ''; el.textContent = t; el.classList.toggle('hidden', !t); }
    const key = JSON.stringify(p);
    if (key === puppetKey) return;
    puppetKey = key;
    const taken = p.rows.filter((r) => r.state === 'taken');
    box.classList.toggle('live', !!p.active && !taken.length);
    box.classList.toggle('taken', !!p.active && !!taken.length);
    const set = p.rows.filter((r) => r.key !== 'off');
    $('vtkeys-sum').textContent = !p.enabled ? 'Off' : p.active ? (taken.length ? `${taken.length} taken by another program` : 'Working now') : (set.length ? keysSummary(set.map((r) => r.key)) : 'No keys set');
    $('vtkeys-note').textContent = !p.enabled ? 'Off. The buttons in the VTuber window still work.'
      : p.active ? (taken.length ? 'Another program already uses the keys marked "taken". Pick a different key for those.' : 'These keys work right now, in any window: press one and the Mask does the move.')
        : 'Press a key in any window (OBS, TikTok, a browser) and the Mask does the move. They work during your show: VTuber open with the Mask, and a song on air (or up to 30 minutes after one) or your TikTok LIVE connected. The rest of the time the keys belong to your other programs.';
    $('vtkeys-on').checked = !!p.enabled;
    const rows = $('vtkeys-rows');
    rows.classList.toggle('off', !p.enabled);
    rows.textContent = '';
    for (const r of p.rows) {
      const label = document.createElement('span'); label.className = 'k-label'; label.textContent = r.label;
      const sel = document.createElement('select'); sel.setAttribute('aria-label', `Key for ${r.label}`); sel.disabled = !p.enabled;
      for (const c of p.choices || []) { const o = document.createElement('option'); o.value = c; o.textContent = c === 'off' ? 'No key' : c; if (c === r.key) o.selected = true; sel.appendChild(o); }
      sel.addEventListener('change', () => {
        Promise.resolve(bridge.setPuppetKey(r.id, sel.value)).then((res) => {
          $('vtkeys-msg').textContent = res && res.ok === false ? (res.why === 'taken' ? `${sel.value} is already the key for ${res.by}. Pick another one.` : 'That key cannot be used.') : '';
          puppetKey = '';
          if (res && res.puppet) renderPuppetKeys(res.puppet);
        }, () => {});
      });
      const st = document.createElement('span'); st.className = `k-state ${r.state}`; st.textContent = p.enabled ? (KEY_STATE[r.state] || '') : '';
      rows.append(label, sel, st);
    }
  }
  if (bridge.setPuppetKey && $('vtkeys')) {
    const after = (res) => { $('vtkeys-msg').textContent = ''; puppetKey = ''; if (res && res.puppet) renderPuppetKeys(res.puppet); };
    $('vtkeys-on').addEventListener('change', () => { Promise.resolve(bridge.setPuppetKeysOn($('vtkeys-on').checked)).then(after, () => {}); });
    $('vtkeys-usual').addEventListener('click', () => { Promise.resolve(bridge.setPuppetPreset('usual')).then(after, () => {}); });
    $('vtkeys-deck').addEventListener('click', () => { Promise.resolve(bridge.setPuppetPreset('streamdeck')).then(after, () => {}); });
  }
  // ---------------------------------------------------------------- PHONE LINK: the phone camera card
  // Battery, charging and thermal status come from the current phone connection only.
  const PH_PILL = { off: 'OFF', wait: 'LOOKING', ok: 'READY', on: 'CONNECTED', fix: 'FIX THIS' };
  function renderPhone(c) {
    guidePhone=c;if(guideOpen)renderGuide();
    const card = $('phcard');
    if (!card) return;
    if (private29 && !current?.privateReady) { card.classList.add('hidden'); return; }
    if (!c || !c.show) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    for (const k of Object.keys(PH_PILL)) card.classList.toggle(k, c.tone === k);
    $('phcard-pill').textContent = c.stats && c.tone === 'fix' ? 'CHECK PHONE' : PH_PILL[c.tone] || '';
    $('phcard-text').textContent = c.notice ?? c.text ?? '';
    $('phcard-btn').textContent = c.button || '';
    $('phcard-btn').classList.toggle('primary', !c.on); $('phcard-btn').classList.toggle('ghost', !!c.on);
    const s = c.stats, box = $('phcard-stats');
    box.classList.toggle('hidden', !s);
    const power = $('ph-power');
    power.classList.toggle('hidden', !s);
    if (s) {
      const n = (v) => (v === null || v === undefined ? '—' : String(Math.round(v)));
      const battery = Number.isInteger(s.battery) ? s.battery : null;
      $('ph-percent').textContent = battery === null ? '—' : battery + '%';
      $('ph-battery').style.setProperty('--power', (battery || 0) + '%');
      $('ph-plug').textContent = s.power || 'Power unknown';
      $('ph-profile').textContent = (s.saver && s.heatLevel ? 'Saver + ' : '') + (s.profile || '');
      power.classList.toggle('warn', s.plugged === false || (s.plugged === true && !s.full && s.charging === false));
      power.classList.toggle('hot', s.heatLevel > 0 || s.thermal >= 2);
      power.classList.toggle('low', battery !== null && battery <= 20);
      power.classList.toggle('urgent', battery !== null && battery <= 10);
      $('ph-cam').textContent = n(s.camFps); $('ph-face').textContent = n(s.face); $('ph-hands').textContent = s.handsIdle ? 'Idle' : n(s.hands);
      $('ph-video').textContent = n(s.video); $('ph-delay').textContent = n(s.delayMs); $('ph-heat').textContent = n(s.tempC);
      $('ph-heat-box').classList.toggle('hot', s.thermal >= 2);
    }
    // the OBS helper: the address to paste, a Copy button, one line (every word from core/phone-link.js phoneObs)
    const o = !private29 && c.obs, ob = $('phobs');
    if (ob) {
      ob.classList.toggle('hidden', !o);
      if (o) {
        $('phobs-url').textContent = o.url || 'the address shows when the VTuber is open';
        $('phobs-url').classList.toggle('none', !o.url);
        $('phobs-copy').disabled = !o.url;
        $('phobs-note').textContent = o.text || '';
      }
    }
  }
  let phCopyTimer = null;
  function phoneCopied(ok) {
    const b = $('phobs-copy');
    b.textContent = ok ? 'Copied' : 'Select it, Ctrl+C';
    b.classList.toggle('done', !!ok);
    clearTimeout(phCopyTimer);
    phCopyTimer = setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done'); }, 2500);
  }
  if (bridge.onPhone && $('phcard')) {
    bridge.onPhone(renderPhone);
    bridge.getPhone().then(renderPhone);
    $('phcard-btn').addEventListener('click', () => { Promise.resolve(bridge.togglePhone()).then(renderPhone, () => {}); });
    if ($('phobs-copy')) $('phobs-copy').addEventListener('click', () => { Promise.resolve(bridge.copyPhoneObs ? bridge.copyPhoneObs() : false).then(phoneCopied, () => phoneCopied(false)); });
  }
  if (bridge.onVtuber && $('vtcard')) {
    // Only a new Back to LIVE Link from the camera check asks for the
    // fitting again. Reads, repaints and a dismissed guide must not reopen it.
    let wasBack = false;
    bridge.onVtuber(c => {
      renderVtuber(c);
      if (!private29) return;
      const back = c?.stage === 'back', returned = back && !wasBack;
      wasBack = back;
      if (!returned || guideOpen || vtBusy || !privateReturn(c) || !current?.privateReady ||
          current.siteError || current.phase !== 'ready' || !window.RVSetupView ||
          !$('settings').classList.contains('hidden') || !$('update-block').classList.contains('hidden') ||
          guidePhone?.tone === 'fix') return;
      // Re-read account, camera and phone state. Only a host click can open Show.
      guideAuto = true;
      openGuide(false);
    });
    bridge.getVtuber().then(renderVtuber);
    $('vtcard-btn').addEventListener('click', () => {
      if (vtBusy) return;
      if (privateReturn(guideVt) && guideVt.picture) { openGuide(false); return; }
      vtBusy = true; $('vtcard-btn').disabled = true;
      Promise.resolve(bridge.openVtuber()).then((c) => { vtBusy = false; renderVtuber(c); }, () => { vtBusy = false; bridge.getVtuber().then(renderVtuber); });
    });
    $('vtcard-close').addEventListener('click', () => { bridge.closeVtuber(); });
  }

  // ------------------------------------------------------------ demo (browser only)
  function demoBridge() {
    const listeners = [];
    const doneSteps = [
      { key: 'pc', label: 'This computer', state: 'done', text: 'Connected to Bone Daddy.' },
      { key: 'tt', label: 'TikTok account', state: 'done', text: 'Verified as @the_boneyard_ai.' },
      { key: 'send', label: 'Sending taps', state: 'done', text: 'On: taps fill your hype bar.' },
      { key: 'live', label: 'TikTok LIVE', state: 'done', text: 'LIVE now · 214 watching.' },
      { key: 'site', label: 'reactivvibeai.com', state: 'done', text: 'Connected.', at: Date.now() - 4000 },
    ];
    const base = { phase: 'ready', platform: 'win32', dryRun: false, tiktokUsername: 'the_boneyard_ai', hostName: 'Bone Daddy', update: { available: false },
      tiktok: { status: 'live', viewers: 214 }, taps: { session: 4821, accepted: 4790 }, target: { title: 'Midnight Engine (AI remix)' },
      atom: 'live', hold: null, connected: true, lost: false, paused: false, liveSince: Date.now() - 42 * 60000, tapsPerMin: 1234, giftsEnabled: true,
      gifts: { units: 64, coins: 1186, taps: 11860, top: { who: 'maria', coins: 1000 }, recent: [
        { who: 'maria', gift: 'Galaxy', units: 1, coins: 1000 }, { who: 'sam_beats', gift: 'Rose', units: 12, coins: 12 },
        { who: 'kayla', gift: 'Doughnut', units: 5, coins: 150 }] },
      message: { level: 'ok', text: 'Taps from @the_boneyard_ai are filling the hype bar.' },
      steps: doneSteps };
    const notLive = { atom: 'off', connected: false, liveSince: null, tapsPerMin: 0 };
    // 2.1.0 demo: ready, waiting for the LIVE, not signed in to TikTok in LIVE Link (?demo=signin, guide, preshow)
    const signinWait = { ...base, ...notLive, tiktok: { status: 'offline' }, taps: { session: 0, accepted: 0 }, target: null, gifts: { units: 0, coins: 0, taps: 0, recent: [] },
      message: { level: 'info', text: 'Ready. Waiting for @the_boneyard_ai to go LIVE on TikTok.' },
      steps: [doneSteps[0], doneSteps[1], { key: 'signin', label: 'TikTok sign-in', state: 'todo', text: 'Sign in with the TikTok account you go LIVE on, so every LIVE records.', action: 'signin' }, doneSteps[2],
        { key: 'live', label: 'TikTok LIVE', state: 'wait', text: "@the_boneyard_ai isn't LIVE yet.", retryAt: Date.now() + 24000, action: 'check' }, doneSteps[4]] };
    const states = {
      signin: signinWait, guide: signinWait, preshow: signinWait,
      live: base,
      update: { ...base, update: { available: true, version: '1.0.6' } },
      hold: { ...base, atom: 'hold', hold: 'song', target: null, message: { level: 'ok', text: 'Connected to @the_boneyard_ai. Put a song on air and taps will fill its hype bar.' } },
      show: { ...base, atom: 'hold', hold: 'show', target: null, message: { level: 'ok', text: 'Connected to @the_boneyard_ai. Start your show on reactivvibeai.com and taps will fill the hype bar.' } },
      lost: { ...base, ...notLive, atom: 'connecting', lost: true, tiktok: { status: 'reconnecting' }, message: { level: 'warn', text: 'Lost the connection to your LIVE. Reconnecting to @the_boneyard_ai by itself...' },
        steps: doneSteps.map((r) => (r.key === 'live' ? { ...r, state: 'wait', text: 'Reconnecting to TikTok...' } : r)) },
      paused: { ...base, ...notLive, paused: true, tiktok: { status: 'idle' }, message: { level: 'off', text: "Paused: LIVE Link isn't watching your TikTok. It starts again by itself when your next show starts on the site, or press Resume." },
        steps: doneSteps.map((r) => (r.key === 'live' ? { ...r, state: 'off', text: 'Paused. Starts again when your next show starts, or press Resume.' } : r)) },
      waiting: { ...base, ...notLive, lastSession: { startedAt: Date.now() - 26 * 3600000, endedAt: Date.now() - 24.8 * 3600000, taps: 4821, accepted: 4790, peakViewers: 214, gifts: 64, giftCoins: 1186, giftTaps: 11860, topGifter: { who: 'maria', coins: 1000 }, dryRun: false }, tiktok: { status: 'offline' }, taps: { session: 0, accepted: 0 }, target: null, gifts: { units: 0, coins: 0, taps: 0, recent: [] }, message: { level: 'info', text: 'Ready. Waiting for @the_boneyard_ai to go LIVE on TikTok.' },
        steps: doneSteps.map((r) => (r.key === 'live' ? { key: 'live', label: 'TikTok LIVE', state: 'wait', text: "@the_boneyard_ai isn't LIVE yet.", retryAt: Date.now() + 24000, action: 'check' } : r)) },
      notrec: { ...base, recordingIssue: { reason: 'tiktok_signin_needed' },
        steps: [...doneSteps.slice(0, 4), { key: 'rec', label: 'Recording', state: 'problem', text: 'Not recording: TikTok shows this LIVE only to signed-in viewers. Sign in to TikTok in Settings.', action: 'check' }, doneSteps[4]] },
      backup: { ...base, recordingIssue: { reason: 'recording_window_capture', level: 'info' },
        steps: [...doneSteps.slice(0, 4), { key: 'rec', label: 'Recording', state: 'done', text: 'Recording your stream window (TikTok sent no video).' }, doneSteps[4]] },
      required: { ...base, phase: 'update_required', update: { available: true, version: '2.0.8', url: 'https://reactivvibeai.com/x' } },
      error: { ...base, ...notLive, tiktok: { status: 'error', errorKind: 'timeout' }, message: { level: 'warn', text: "TikTok isn't answering right now (your internet works). LIVE Link keeps trying by itself." },
        steps: doneSteps.map((r) => (r.key === 'live' ? { key: 'live', label: 'TikTok LIVE', state: 'problem', text: "TikTok isn't answering (your internet works).", retryAt: Date.now() + 40000, action: 'check' } : r)) },
      blocked: { ...base, ...notLive, tiktok: { status: 'error', errorKind: 'blocked' }, message: { level: 'warn', text: 'TikTok is temporarily blocking lookups from this network. Wait a few minutes, try a phone hotspot, or paste your LIVE link in Settings.' },
        steps: doneSteps.map((r) => (r.key === 'live' ? { key: 'live', label: 'TikTok LIVE', state: 'problem', text: 'TikTok is blocking LIVE lookups from this network for now.', retryAt: Date.now() + 60000, action: 'manual' } : r)) },
      verify: { ...base, ...notLive, tiktokUsername: null, tiktok: { status: 'idle' }, taps: { session: 0, accepted: 0 }, target: null, gifts: { units: 0, coins: 0, taps: 0, recent: [] },
        message: { level: 'setup', text: 'One step left: verify your TikTok on your dashboard (LIVE Link tab, TikTok verification).' },
        steps: [
          { key: 'pc', label: 'This computer', state: 'done', text: 'Connected to ReactivVibeAI.' },
          { key: 'tt', label: 'TikTok account', state: 'todo', text: 'Not verified yet. Dashboard: LIVE Link tab, TikTok verification.', action: 'dashboard' },
          { key: 'send', label: 'Sending taps', state: 'off', text: 'Not switched on for your channel. Ryan switches it on after your test show; Test mode (Settings) lets you try it now.' },
          { key: 'live', label: 'TikTok LIVE', state: 'off', text: 'Starts watching once the steps above are done.' },
          { key: 'site', label: 'reactivvibeai.com', state: 'done', text: 'Connected.', at: Date.now() - 8000 },
        ] },
      locked: { ...base, ...notLive, phase: 'locked', platform: 'darwin', tiktok: { status: 'idle' }, taps: { session: 0, accepted: 0 }, target: null, gifts: { units: 0, coins: 0, taps: 0, recent: [] },
        message: { level: 'error', text: 'LIVE Link can\'t open its saved sign-in. When your Mac asks about "LIVE Link Safe Storage", type your Mac password and click Always Allow, then press Retry.' },
        steps: [{ key: 'pc', label: 'This computer', state: 'problem', text: 'Its saved sign-in is locked. Allow access, then Retry.', action: 'retry' }] },
      pending: { ...base, ...notLive, phase: 'pending_approval', message: { level: 'setup', text: 'Almost there. On your host dashboard, click Approve for "STREAM-PC".' },
        steps: [{ key: 'pc', label: 'This computer', state: 'todo', text: 'Waiting for you to click Approve on your dashboard.', action: 'dashboard' }] },
      pair: { ...base, phase: 'unpaired' },
      test: { ...base, dryRun: true, atom: 'hold', hold: 'test', message: { level: 'ok', text: 'Connected to @the_boneyard_ai. Test mode: taps are checked, nothing is added to the bar.' },
        steps: doneSteps.map((r) => (r.key === 'send' ? { ...r, state: 'test', text: 'Test mode is on: taps are checked, nothing is added.' } : r)) },
    };
    const pick = new URLSearchParams(location.search).get('demo') || 'live';
    if (pick === 'puppet-idle') states[pick] = { ...base, ...notLive, tiktok: { status: 'offline' }, message: { level: 'info', text: 'Ready. Waiting for @the_boneyard_ai to go LIVE on TikTok.' } };
    states.alert = states.lost;
    if (pick === 'guide') { try { localStorage.removeItem('ll-guide-seen'); } catch {} }
    const signedOut = ['signin', 'guide', 'preshow', 'notrec', 'verify'].includes(pick);
    setTimeout(() => listeners.forEach((f) => f(states[pick] || base)), 0);
    return {
      getState: async () => states[pick] || base,
      getSettings: async () => ({ notify: true, startWithWindows: true, dryRun: pick === 'test', deviceName: 'STREAM-PC', version: '2.1.0', testServer: null, platform: pick === 'locked' ? 'darwin' : 'win32', alertSound: true, autoUpdate: true }),
      // 2.1.0 (the demo never plays the sound)
      onAlert: (f) => { if (pick === 'alert') setTimeout(() => f({ kind: 'lost', text: 'Lost your LIVE.', sound: false }), 600); return () => {}; },
      onPreshow: (f) => { if (pick === 'preshow') setTimeout(() => f({ at: Date.now() + 9 * 60000 }), 500); return () => {}; },
      pair: async (c) => (c === 'TEST2345' ? { ok: true } : { ok: false, code: 'invalid_code' }),
      unpair: async () => true, retry: async () => true, setSetting: async () => true, open: async () => true,
      setManualRoom: async (t) => (/\d{15,}/.test(t) ? { ok: true } : { ok: false, error: 'no_room_id' }),
      onState: (f) => { listeners.push(f); return () => {}; },
      // recording demo: ?demo=live shows a recording in progress
      getShow: async () => ({ ffmpegOk: true, enabled: true, clipsOn: true, live: pick === 'live' || pick === 'starting' || pick === 'notrec' || pick === 'backup', hostStopped: false, root: 'C:\\Users\\host\\Videos\\LIVE Link Recordings',
        momentKey: 'F8', momentKeyOk: true, signedIn: !signedOut, signInAvailable: true, captureAvailable: true, captureEnabled: pick === 'backup', captureSource: null, captureAudio: 'system',
        recording: pick === 'notrec' ? { recording: true, video: false, waitingSince: Date.now() - 95000, startedAt: Date.now() - 95000, bytes: 0, previewAt: 0, moments: 0, nextTryAt: Date.now() + 9000,
            failure: { reason: 'tiktok_signin_needed', since: Date.now() - 95000, text: "TikTok only shows this LIVE's video to signed-in viewers (it answers 'restricted', code 4003110). Sign in to TikTok in LIVE Link so it can record", detail: "room info: status 4003110 (restricted) · api-live: no video links · LIVE page: TikTok's bot check (WAF page) · kept room info: status 4003110 (restricted)" } }
          : pick === 'backup' ? { recording: true, video: true, startedAt: Date.now() - 6 * 60000, bytes: 410 * 1024 ** 2, previewAt: 0, moments: 0, capture: { source: 'TikTok LIVE Studio', since: Date.now() - 4.5 * 60000, bytes: 410 * 1024 ** 2 } }
          : pick === 'starting' ? { recording: true, video: false, waitingSince: Date.now() - 22000, startedAt: Date.now() - 22000, bytes: 0, previewAt: 0, moments: 0 }
          : { recording: pick === 'live', video: true, startedAt: Date.now() - 42 * 60000, bytes: 3.1 * 1024 ** 3, previewAt: 0, moments: 2 },
        clips: pick === 'working' ? { phase: 'clip', index: 12, total: 31, title: 'Neon Override' } : null,
        busy: pick === 'working', doneAt: pick === 'done' ? Date.now() : null,
        lastClips: pick === 'done' ? { sent: 31, failed: 0, total: 31 } : null, lastFullShow: pick === 'done' ? { files: ['x - full show.mp4'] } : null,
        storage: { totalBytes: 61 * 1024 ** 3, freeBytes: 24 * 1024 ** 3, remind: pick === 'waiting' } }),
      onShow: () => () => {},
      getPreview: async () => null,
      listRecordings: async () => [
        { dir: 'a', handle: 'the_boneyard_ai', startedAt: Date.now() - 42 * 60000, endedAt: null, recording: true, bytes: 3.1 * 1024 ** 3, clips: { sent: 0, failed: 0 }, working: false },
        { dir: 'b', handle: 'the_boneyard_ai', startedAt: Date.now() - 3 * 86400000, endedAt: Date.now() - 3 * 86400000 + 2.4 * 3600000, recording: false, bytes: 8.7 * 1024 ** 3, clips: { sent: 11, failed: 1 }, moments: { marked: 4, made: 4 }, fullShow: ['b - full show.mp4'], working: false },
        { dir: 'c', handle: 'the_boneyard_ai', startedAt: Date.now() - 7 * 86400000, endedAt: Date.now() - 7 * 86400000 + 1.9 * 3600000, recording: false, bytes: 6.2 * 1024 ** 3, clips: { sent: 9, failed: 0 }, working: false },
        { dir: 'd', handle: 'the_boneyard_ai', startedAt: Date.now() - 9 * 86400000, endedAt: Date.now() - 9 * 86400000 + 3.1 * 3600000, recording: false, bytes: 9000, recordedBytes: 0, clips: { sent: 0, failed: 0, skipped: 26 }, working: false,
          failed: { reason: 'stream_unavailable', text: 'TikTok never gave LIVE Link the video for this LIVE (no video address)', detail: null } },
      ],
      openRecording: async () => true, deleteRecording: async () => ({ ok: true }), makeClips: async () => ({ ok: true }),
      stopRecording: async () => true, startRecording: async () => true, chooseRecordFolder: async () => null,
      markMoment: async () => ({ ok: true, count: 3 }), openMoments: async () => true,
      getUpdater: async () => (pick === 'update' ? { status: 'ready', version: '2.0.8', progress: 1, blocked: 'live' } : pick === 'downloading' ? { status: 'downloading', version: '2.0.8', progress: 0.42 } : pick === 'required' ? { status: 'ready', version: '2.0.8', progress: 1, blocked: null } : { status: 'idle' }),
      onUpdater: () => () => {}, checkForUpdates: async () => ({ update: { available: false }, updater: { status: 'idle' } }),
      retryUpdate: async () => ({}), installUpdate: async () => ({ ok: true }), makeFullShow: async () => ({ ok: true }), openFullShow: async () => true,
      retryRecording: async () => true,
      tiktokSignIn: async () => true, tiktokSignOut: async () => true, tiktokStatus: async () => ({ signedIn: false }), onTikTok: () => () => {},
      captureSources: async () => [{ id: 'window:1', name: 'TikTok LIVE Studio', kind: 'window' }, { id: 'window:2', name: 'OBS 31.0.3 - Profile: Untitled - Scenes: Untitled', kind: 'window' }, { id: 'screen:0', name: 'Screen 1', kind: 'screen' }],
      captureNow: async () => ({ ok: true }),
      // V8 stills: ?demo=puppet (keys working during a LIVE), puppet-idle (no LIVE), puppet-taken (one key taken), puppet-off
      ...(String(pick).startsWith('puppet') ? (() => {
        const labels = { goo: 'Goo', fire: 'Fire head', melt: 'Melt', crack: 'Crack open', eat: 'Eat a comment', fight: 'Boss fight', vote: 'Vote', 'eat-now': 'Eat it (the song)', galaxy: 'Galaxy', sign: 'Show sign: show / hide', overlay: 'Live overlay: show / hide' };
        const usual = [...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => 'Ctrl+Alt+' + d), 'off'];   // core/puppet-keys.js DEFAULT_KEYS
        const choices = ['off', ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => 'Ctrl+Alt+' + d), ...Array.from({ length: 12 }, (_, i) => 'F' + (13 + i))];
        const on = pick === 'puppet' || pick === 'puppet-taken', during = 'during your show (VTuber open with the Mask, and a song on air or your TikTok LIVE connected). Right now it does nothing.';
        const p = { enabled: pick !== 'puppet-off', active: on, choices,
          galaxy: pick === 'puppet-off' ? '' : on ? 'Galaxy: press Ctrl+Alt+9 to call the galaxy up. Press it again to send it away.' : 'Galaxy: Ctrl+Alt+9 calls the galaxy up ' + during,
          sign: pick === 'puppet-off' ? '' : on ? 'Show sign: press Ctrl+Alt+0 to hide the show sign, and again to bring it back (once the sign is on in the VTuber window).' : 'Show sign: Ctrl+Alt+0 hides and shows the show sign ' + during,
          rows: Object.keys(labels).map((id, i) => ({ id, label: labels[id], key: usual[i], state: usual[i] === 'off' ? 'off' : pick === 'puppet-taken' && id === 'melt' ? 'taken' : on ? 'held' : 'idle' })) };
        const card = () => ({ show: true, tone: 'on', title: 'VTuber', text: 'VTuber is ON: your viewers see the Mask instead of your camera. Press OFF in the VTuber window, or close it, to show your camera again.', button: 'Show VTuber', open: true, puppet: p });
        return {
          getVtuber: async () => card(), onVtuber: () => () => {}, openVtuber: async () => card(), closeVtuber: async () => card(),
          setPuppetKey: async (id, key) => { const other = p.rows.find((r) => r.id !== id && r.key === key && key !== 'off'); if (other) return { ok: false, why: 'taken', by: other.label, puppet: p }; p.rows.find((r) => r.id === id).key = key; return { ok: true, puppet: p }; },
          setPuppetPreset: async (w) => { p.rows.forEach((r, i) => { r.key = w === 'streamdeck' ? 'F' + (13 + i) : usual[i]; }); return { ok: true, puppet: p }; },
          setPuppetKeysOn: async (on) => { p.enabled = !!on; return { ok: true, puppet: p }; },
        };
      })() : {}),
      // ?demo=phone | phone-hot | phone-allow | phone-off: the phone camera card with pretend numbers
      ...(/^phone/.test(pick) ? (() => {
        const st = { camFps: 60, face: 60, hands: 60, video: 60, delayMs: 9, tempC: 34, thermal: 0, plugged: true };
        // (the OBS helper as core/phone-link.js phoneObs words it; ?demo=phone-allow shows it before the VTuber is open)
        const obs = { url: 'http://127.0.0.1:8791/phone-cam.html', width: 1080, height: 1920, text: 'In OBS, once: Sources, +, Browser. Paste this as the URL, width 1080, height 1920.' };
        const obsClosed = { url: '', width: 1080, height: 1920, text: 'Press Open VTuber first: the camera\'s address for OBS shows here.' };
        const cards = {
          phone: { show: true, tone: 'on', title: 'Phone camera', text: 'Phone connected: camera 60 a second, face 60, hands 60, video 60, delay 9 ms, 34 C.', button: 'Stop phone', on: true, stats: st, obs },
          'phone-hot': { show: true, tone: 'fix', title: 'Phone camera', text: 'Phone connected: camera 31 a second, face 30, hands 29, video 31, delay 12 ms, 43 C. The phone is not charging. The phone is hot: give it air. The phone camera runs at 31 a second.', button: 'Stop phone', on: true, stats: { ...st, camFps: 31, face: 30, hands: 29, delayMs: 12, tempC: 43, thermal: 3, plugged: false }, obs },
          'phone-allow': { show: true, tone: 'fix', title: 'Phone camera', text: 'Tap Allow on the phone ("Allow USB debugging?", and tick "Always allow from this computer").', button: 'Stop phone', on: true, stats: null, obs: obsClosed },
          'phone-off': { show: true, tone: 'off', title: 'Phone camera', text: 'Use your phone as the camera and tracker of your show: plug it in with its cable and open RV Tracker on it.', button: 'Use phone', on: false, stats: null },
        };
        const card = () => cards[pick] || cards.phone;
        return { getPhone: async () => card(), onPhone: () => () => {}, togglePhone: async () => card(), copyPhoneObs: async () => { try { await navigator.clipboard.writeText(card().obs.url); return true; } catch { return false; } } };
      })() : {}),
    };
  }
})();
