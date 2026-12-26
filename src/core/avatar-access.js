'use strict';
// The authenticated config endpoint resolves the approved device, host and
// redemptions. No local role, TikTok name, file or saved preference grants access.
const { EventEmitter } = require('events');
const RESERVED = new Set(['conjure','toxiccat','neoncat','hatter','cat07','hatter15']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = s => typeof s === 'string' && UUID.test(s) && s !== '00000000-0000-0000-0000-000000000000';
// Ask for the next lease at half of what the site gave, never more often than this.
const RENEW_FLOOR_MS = 5000, RENEW_MARGIN_MS = 1000;

// Main process only. The child receives a duration and character IDs, never
// account identifiers, credentials or a reusable copy of the site's answer.
class AvatarAccess extends EventEmitter {
  constructor(ctl, enabled) {
    super();
    this.ctl = ctl;
    this.enabled = enabled;
    this.lease = this.origin = this.timer = this.renew = null;
    // 3.1: the controller caps a config Retry-After by what is left of the lease. A number only, never the grant.
    ctl.avatarLeaseMs = () => this.read().ttlMs;
    ctl.on('avatar-config', (grant, ageMs, err) => this._accept(grant, ageMs, err));
    ctl.on('state', s => {
      if (this.lease && !this._eligible(s, this.origin, true)) this.clear();
    });
  }

  // Off-air fittings need a verified pairing, never a LIVE room or active taps.
  // `held` is for a lease the site already issued: an unanswered site call
  // (siteError) does not end it early. Its own deadline still does, and so do
  // revoke, suspend, disable, unverify, unpair, stop and a new pairing.
  // A new lease is only ever accepted with no site error outstanding.
  _eligible(s, origin, held = false) {
    const { cfg, cfgSeen, epoch, stopped } = this.ctl;
    return !stopped && cfgSeen && cfg && epoch === origin.epoch &&
      cfg.host_id === origin.host && (s.deviceId == null || s.deviceId === origin.device) &&
      s.phase === 'ready' && (held || !s.siteError) && s.enabled && cfg.live_link_enabled === true &&
      s.verified && cfg.tiktok_verified === true && typeof s.tiktokUsername === 'string' &&
      !!s.tiktokUsername.trim() && s.tiktokUsername === cfg.tiktok_username && this.enabled();
  }

  // The controller reports a config request that got no usable answer, and
  // its own stop, as a bare null with no age. That is not the site saying
  // "not granted": keep what the site already issued until its deadline.
  // Nothing here moves the deadline or grants anything.
  _unanswered(err) {
    const c = this.ctl, l = this.lease;
    if (!l || this.origin?.epoch !== c.epoch || (err && err.isNetwork !== true) ||
        Math.min(l.wall - c.now(), l.mono - c.mono()) <= 0 ||
        !this._eligible(c.s, this.origin, true)) return this.clear();
  }

  _accept(g, ageMs, err) {
    const c = this.ctl;
    if (g === null && ageMs === undefined) return this._unanswered(err);
    if (g?.v !== 1 || !uuid(g.host_id) || !uuid(g.device_id) ||
        !Number.isSafeInteger(g.revision) || g.revision < 0 ||
        !Number.isInteger(g.ttl_seconds) || g.ttl_seconds < 1 || g.ttl_seconds > 150 ||
        !Array.isArray(g.allowed) || g.allowed.length > RESERVED.size ||
        g.allowed.some(id => !RESERVED.has(id)) || new Set(g.allowed).size !== g.allowed.length ||
        !Number.isFinite(ageMs) || ageMs < 0) return this.clear();
    const next = { epoch:c.epoch, host:g.host_id, device:g.device_id, revision:g.revision };
    const prior = this.origin;
    // Some older refresh replies omit the device ID. Pin the one resolved by
    // config for this pairing, even after a denial or temporary disconnect.
    if (!this._eligible(c.s, next) || (prior?.epoch === next.epoch &&
        (prior.host !== next.host || prior.device !== next.device || next.revision < prior.revision))) return this.clear();
    this.origin = next;
    const remaining = Math.floor(g.ttl_seconds * 1000 - ageMs);
    if (!g.allowed.length || remaining <= 0) return this.clear();
    const lease = this.lease = { ids:g.allowed.slice(), wall:c.now()+remaining, mono:c.mono()+remaining };
    c.clearTimeout(this.timer);
    this.timer = c.setTimeout(() => { if (this.lease === lease) this.clear(); }, remaining);
    this.timer?.unref?.();
    // The regular poll renews a full lease in time. A shorter one is asked
    // for again at half its remaining time. Failed requests are retried by
    // the controller's own bounded backoff. Only the site's answer renews.
    c.clearTimeout(this.renew);
    this.renew = null;
    const early = Math.max(RENEW_FLOOR_MS, Math.floor(remaining / 2));
    if (early < remaining - RENEW_MARGIN_MS && typeof c._loadConfig === 'function') {
      this.renew = c.setTimeout(() => {
        this.renew = null;
        // While the site is failing, the controller's backoff owns the retries.
        if (this.lease !== lease || c.stopped || c.s?.siteError) return;
        try { Promise.resolve(c._loadConfig()).catch(() => {}); } catch { /* the regular poll continues */ }
      }, early);
      this.renew?.unref?.();
    }
    this.emit('change');
  }

  clear() {
    if (this.origin?.epoch !== this.ctl.epoch) this.origin = null;
    this.ctl.clearTimeout(this.renew);
    this.renew = null;
    if (!this.lease) return;
    this.ctl.clearTimeout(this.timer);
    this.timer = this.lease = null;
    this.emit('change');
  }

  read() {
    const l = this.lease, c = this.ctl;
    const ttlMs = l && Math.floor(Math.min(l.wall - c.now(), l.mono - c.mono()));
    return ttlMs > 0 && this._eligible(c.s, this.origin, true)
      ? { allowed:l.ids.slice(), ttlMs } : { allowed:[], ttlMs:0 };
  }
}

module.exports = { AvatarAccess };
