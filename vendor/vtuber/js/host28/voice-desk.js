(function () {
  'use strict';

  // The private board owns the input. The mouth reader has zero outputs.
  // Only three small integers ever leave this window, by its local portrait port.
  if (window.top !== window) return;
  const MODEL = '/js/host28/voice/model-en-mixed.bin';
  const MODULE = '/js/host28/voice/voice-worklet.js';
  const READY = 'Start to list your microphones. OBS audio stays unchanged.';
  const NO_SHOW = 'Open your private show, then press Start.';
  const NO_PICTURE = 'Reconnect the portrait, then press Start.';
  const NO_PHONE = 'Reconnect RV Tracker, then press Start.';
  const NO_SIGNAL = 'No microphone signal. Check the input, then press Start.';
  const NO_MODEL = 'Lip sync couldn’t load. Reopen the private app.';
  const NO_DEVICE = 'Microphone disconnected. Choose another, then press Start.';
  const CHANGE = 'Input changed. Press Start to use it.';
  const OFF = 'Microphone off. Press Start when you’re ready.';
  const clock = () => performance.now();
  const byte = x => Number.isInteger(x) && x >= 0 && x <= 255;
  let ui, job;

  function speech(packet) {
    try { return window.RVPortraitMonitor?.speech(packet) === true; }
    catch { return false; }
  }

  function problem(v) {
    if (v.st?.relay !== true || v.st?.srvFails >= 3 || v.panel?.active === false ||
        !v.live?.on || v.st?.srv?.delivery?.privatePreview !== true) return NO_SHOW;
    if (v.settings?.mask || !['cat07', 'hatter15'].includes(v.who?.()))
      return 'Choose Melanie or the Scientist, then press Start.';
    return '';
  }

  function message(state, note) {
    const {root, label, hint, start, end} = ui;
    root.dataset.voice = state;
    label.textContent = ({off:'Off', opening:'Starting', on:'On', check:'Check input', unavailable:'Unavailable'})[state];
    hint.textContent = note;
    start.hidden = !!job;
    end.hidden = !job;
    start.disabled = state === 'unavailable';
    ui.select.disabled = state === 'unavailable' || state === 'opening' || ui.inputs.length < 2;
    ui.select.dataset.why = !ui.select.disabled ? '' : state === 'opening' ? 'The microphone is starting. One moment.' : job ? 'Only one microphone is plugged in.' : 'Press Start first. Your microphones then show here.';
  }

  function meter(db) {
    if (ui.db === db) return;
    ui.db = db;
    ui.meter.style.setProperty('--signal', db === null ? '0%' : Math.max(0, (60 + db) * 100 / 60) + '%');
    ui.meter.setAttribute('aria-valuenow', db ?? -96);
    ui.amount.textContent = db === null ? '— dB' : (db <= -60 ? '<−60' : db) + ' dB';
  }

  // Keep the actual device IDs only in this closure. Device options aren't
  // part of the show's settings, recordings, diagnostics or stored preferences.
  async function inputs(s) {
    let list;
    try { list = await navigator.mediaDevices.enumerateDevices(); } catch { return; }
    if (job !== s || !list.length) return;
    const devices = list.filter(d => d.kind === 'audioinput' && d.deviceId);
    if (!devices.length) return;
    const wanted = s.id || 'default';
    const choices = [{deviceId:'', label:'Default PC microphone'},
      ...devices.filter(d => d.deviceId !== 'default' && d.deviceId !== 'communications')];
    const found = devices.find(d => d.deviceId === wanted);
    if (wanted === 'default' && found?.label) choices[0].label = found.label;
    ui.inputs = choices.map(d => d.deviceId);
    ui.select.replaceChildren(...choices.map((d,i) => new Option(d.label || 'Microphone ' + i, String(i))));
    const index = ui.inputs.indexOf(s.id);
    ui.select.selectedIndex = Math.max(0, index);
    ui.select.disabled = choices.length < 2;
    ui.select.dataset.why = ui.select.disabled ? 'Only one microphone is plugged in.' : '';
    if (index < 0) close(NO_DEVICE, true);
  }

  function close(note = OFF, warning = false) {
    const s = job;
    if (!s) return;
    job = null; // Pending choices, permission dialogs and late frames cannot resume this run.
    clearInterval(s.watch);
    s.abort.abort();
    if (s.track) s.track.onended = s.track.onmute = s.track.onunmute = null;
    s.stream?.getTracks().forEach(t => t.stop());
    try { s.source?.disconnect(); } catch {}
    if (s.node) {
      s.node.port.onmessage = s.node.onprocessorerror = null;
      try { s.node.port.postMessage('stop'); s.node.port.close(); s.node.disconnect(); } catch {}
    }
    s.ctx?.close().catch(() => {});
    s.link.stop().catch(() => {});
    speech(null);
    meter(null);
    message(warning ? 'check' : 'off', note);
  }

  function quiet(s) {
    if (s !== job || s.quiet) return;
    s.quiet = true;
    speech(null);
    meter(null);
  }

  function phone(s) {
    if (s.waiting || !s.phone) return;
    if (!window.RVPhoneLink?.status) return close(NO_PHONE, true);
    s.waiting = true;
    s.checked = window.RVPhoneLink.status().then(info => {
      if (job !== s) return;
      s.waiting = false;
      if (!info?.connected) close(NO_PHONE, true);
      else s.phoneAt = clock();
    }).catch(() => { if (job === s) close(NO_PHONE, true); });
  }

  function watch(s) {
    if (job !== s) return;
    const issue = problem(ui.v);
    if (issue) return close(issue, true);
    const now = clock();
    // Track connection, not face visibility. Looking away is not a disconnect.
    if (!s.phone && (ui.v.st.srv.delivery.phoneOnly && !ui.v.st.srv.delivery.direct || ui.v.tracker?.()?.stats?.phone?.live)) {
      s.phone = true;
      s.phoneAt = now;
      phone(s);
    }
    if (s.phone && now - s.phoneAt > 3000) return close(NO_PHONE, true);
    if (s.phone && now - s.phoneAt >= 800) phone(s);
    if (!s.track) return;
    if (s.track.readyState === 'ended') return close(NO_DEVICE, true);
    if (!s.node) {
      if (s.loadingAt && now - s.loadingAt > 5500) close(NO_MODEL, true);
      return;
    }
    const lapse = now - s.last;
    if (lapse > 250 || s.track.muted) quiet(s);
    if (lapse > 2500) close(NO_SIGNAL, true);
  }

  function onMouth(s, data) {
    if (job !== s || s.track.muted || s.track.readyState !== 'live' ||
        !data || !byte(data.shape) || data.shape > 14 || !byte(data.power) || !byte(data.weight) ||
        !Number.isFinite(data.meter) || data.meter > 0 || data.meter < -96) return;
    const now = clock();
    // A blocked UI thread can release a batch of old worklet events together.
    // Clear the previous syllable and let the next normally spaced one through.
    const delay = now - s.last;
    s.last = now;
    if (delay > 2500) return close(NO_SIGNAL, true);
    if (delay > 250) return quiet(s);
    if (delay < 6) return;
    s.quiet = false;
    if (!speech({shape:data.shape, power:data.power, weight:data.weight})) return close(NO_PICTURE, true);
    if (now - s.drawAt >= 72) {
      s.drawAt = now;
      meter(Math.round(data.meter));
    }
  }

  function failure(error) {
    switch (error?.name) {
      case 'NotAllowedError': case 'SecurityError':
        return 'Allow microphone access in computer privacy settings, then press Start.';
      case 'NotFoundError': case 'OverconstrainedError': return NO_DEVICE;
      case 'NotReadableError': case 'AbortError':
        return 'The input is busy. Close any app holding it, then press Start.';
      default: return NO_MODEL;
    }
  }

  async function begin(event) {
    if (job || !event.isTrusted || event.button !== 0) return;
    const issue = problem(ui.v);
    if (issue) return message('check', issue);
    if (!speech(null)) return message('check', NO_PICTURE);
    const link = window.RVVoiceLink;
    const id = ui.inputs[ui.select.selectedIndex];
    if (typeof id !== 'string') return message('check', NO_DEVICE);
    const s = job = {id, link, abort:new AbortController(), drawAt:-100};
    try {
      // This must be synchronous with the trusted Start press in the isolated preload.
      const permission = link.arm();
      message('opening', 'Opening your microphone…');
      s.watch = setInterval(() => watch(s), 200);
      watch(s);
      const [armed] = await Promise.all([permission, s.checked]);
      if (job !== s) return;
      if (!armed?.ok) return close(armed?.note || NO_SHOW, true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video:false, audio:{channelCount:1, echoCancellation:true, noiseSuppression:true,
          autoGainControl:false, ...(id ? {deviceId:{exact:id}} : {})}
      });
      if (job !== s) { stream.getTracks().forEach(t => t.stop()); return; }
      s.stream = stream;
      s.track = stream.getAudioTracks()[0];
      if (!s.track || s.track.readyState !== 'live' ||
          (id && s.track.getSettings().deviceId !== id)) return close(NO_DEVICE, true);
      s.track.onended = () => { if (job === s) close(NO_DEVICE, true); };
      s.track.onmute = () => quiet(s);
      const started = await link.started();
      if (job !== s) return;
      if (!started?.ok) return close(started?.note || NO_SHOW, true);
      s.loadingAt = clock();
      const ctx = s.ctx = new AudioContext({latencyHint:'interactive'});
      // No destination, monitor loop, recorder or relay connection.
      const [model] = await Promise.all([
        fetch(MODEL,{mode:'same-origin', credentials:'same-origin', redirect:'error', signal:s.abort.signal})
          .then(r => r.ok && !r.redirected ? r.arrayBuffer() : null),
        ctx.audioWorklet.addModule(MODULE), ctx.resume()
      ]);
      if (job !== s) return;
      if (model?.byteLength !== 14352) return close(NO_MODEL, true);
      const node = s.node = new AudioWorkletNode(ctx, 'rv-mouth-assist', {
        numberOfInputs:1, numberOfOutputs:0, channelCount:1, channelCountMode:'explicit',
        processorOptions:{model}
      });
      s.last = clock();
      node.onprocessorerror = () => { if (job === s) close(NO_MODEL, true); };
      node.port.onmessage = e => onMouth(s, e.data);
      s.source = ctx.createMediaStreamSource(stream);
      s.source.connect(node);
      message('on', 'Mouth motion only. OBS audio stays unchanged.');
      inputs(s);
      navigator.mediaDevices.addEventListener('devicechange', () => inputs(s), {signal:s.abort.signal});
    } catch (error) {
      if (job === s) close(failure(error), true);
    }
  }

  function mount(root, v) {
    if (!root || !v || root === ui?.root) return;
    if (ui) { close(); ui.unsubscribe?.(); ui.root.replaceChildren(); }
    root.innerHTML = '<div class="rd-voice-title"><svg aria-hidden="true" viewBox="0 0 24 24">'+
      '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/></svg>'+
      '<label for="rdMicDevice">Microphone lip sync</label><span id="rdMicState">Off</span></div>'+
      '<div class="rd-voice-controls"><select id="rdMicDevice" aria-describedby="rdMicNote">'+
      '<option value="0">Default PC microphone</option></select>'+
      '<button type="button" id="rdMicArm" aria-label="Start microphone lip sync">Start</button>'+
      '<button type="button" id="rdMicStop" aria-label="Stop microphone lip sync" hidden>Stop</button></div>'+
      '<div class="rd-voice-readout"><div id="rdMicMeter" role="meter" aria-label="Microphone level in decibels" '+
      'aria-valuemin="-96" aria-valuemax="0"></div><span id="rdMicDb" aria-hidden="true"></span></div>'+
      '<p id="rdMicNote" role="status"></p>';
    const get = id => root.querySelector('#rdMic' + id);
    ui = {v, root, label:get('State'), select:get('Device'), start:get('Arm'), end:get('Stop'),
      hint:get('Note'), meter:get('Meter'), amount:get('Db'), inputs:['']};
    meter(null);
    if (!window.isSecureContext || !window.AudioWorkletNode || !navigator.mediaDevices?.getUserMedia ||
        !window.RVVoiceLink || !window.RVPortraitMonitor?.speech)
      return message('unavailable', 'Use the private LIVE Link app to add microphone lip sync.');
    ui.unsubscribe = window.RVVoiceLink.onStop(note => close(note, true));
    ui.start.addEventListener('click', begin);
    ui.end.addEventListener('click', () => close());
    ui.select.addEventListener('change', () => {
      if (job) close(CHANGE);
      else message('off', CHANGE);
    });
    message('off', READY);
  }

  window.addEventListener('pagehide', () => { close(); ui?.unsubscribe?.(); });
  window.RVVoiceDesk = Object.freeze({mount, active:() => !!job, stop:() => close()});
})();
