'use strict';
// Utility process only. This object can be changed from the trusted parent
// port or by its own expiry. The relay and HTTP server receive a read view.
const { EventEmitter } = require('events');
const { IDS, safeAvatar } = require('./js/host28/cast');
const RESERVED = new Set(IDS);

function castSession() {
  const changes = new EventEmitter();
  let generation = 0, lease = null, timer = null;
  function clear() {
    clearTimeout(timer);
    timer = lease = null;
    changes.emit('change');
  }
  function ttl() {
    if (!lease) return 0;
    return Math.max(0, Math.floor(Math.min(lease.wall - Date.now(), lease.mono - performance.now())));
  }
  function take(m) {
    if (!Number.isSafeInteger(m.generation) || m.generation < 1) { clear(); return 0; }
    if (m.generation <= generation) return 0;
    generation = m.generation;
    const { allowed, ttlMs } = m;
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 150000 ||
        !Array.isArray(allowed) || !allowed.length || allowed.length > IDS.length ||
        allowed.some(id => !RESERVED.has(id)) || new Set(allowed).size !== allowed.length) {
      clear();
      return generation;
    }
    clearTimeout(timer);
    const next = lease = { ids:new Set(allowed), wall:Date.now()+ttlMs, mono:performance.now()+ttlMs };
    timer = setTimeout(() => { if (lease === next) clear(); }, ttlMs);
    timer.unref?.();
    changes.emit('change');
    return generation;
  }
  const reader = Object.freeze({
    ttl, allows:id => ttl() > 0 && lease.ids.has(id),
    subscribe(fn) { changes.on('change', fn); return () => changes.off('change', fn); },
  });
  return { take, clear, reader };
}

module.exports = { IDS, castSession, safeAvatar };
