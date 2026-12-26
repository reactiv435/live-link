'use strict';
// Client for the site's LIVE Link endpoints (contract: site repo .lovable/plan.md, commit 0c49df1).
// Every call returns the parsed JSON body or throws ApiError { status, code, message, retryAfterMs, details, tokenUsed }.
// status 0 = no usable answer (offline, DNS, timeout, or a garbled/empty body).

class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message || code || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || (status === 0 ? 'network' : `http_${status}`);
    this.retryAfterMs = extra.retryAfterMs || null;
    this.details = extra.details || null;
    this.tokenUsed = extra.tokenUsed || null;     // which device token this request carried
    this.body = extra.body || null;               // V9 roll call: the whole answer of a refusal (a 410 carries present / moved)
    this.json = extra.json || null;               // review desk bridge: the refusal's body ONLY when the site sent a JSON object
  }
  get isNetwork() { return this.status === 0 || this.status >= 500; }
}

class LiveLinkApi {
  constructor(opts = {}) {
    if (!opts.baseUrl) throw new Error('baseUrl required');
    this.baseUrl = opts.baseUrl.endsWith('/') ? opts.baseUrl : opts.baseUrl + '/';
    this.apiKey = opts.apiKey || null;           // Supabase publishable (anon) key: harmless, sent as `apikey` for the gateway
    this.fetch = opts.fetch || globalThis.fetch;
    this.timeoutMs = opts.timeoutMs || 15000;
    this.getToken = opts.getToken || (() => null);
    this.userAgent = opts.userAgent || 'ReactivVibe-LIVE-Link';
  }

  async _call(method, path, body, { auth = true, timeoutMs = 0 } = {}) {
    const headers = { 'content-type': 'application/json', 'x-client-info': this.userAgent };
    if (this.apiKey) headers.apikey = this.apiKey;
    let token = null;
    if (auth) {
      token = this.getToken();
      if (!token) throw new ApiError(401, 'device_revoked', 'This computer is not connected yet.');
      headers.authorization = `Bearer ${token}`;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs > 0 ? timeoutMs : this.timeoutMs);
    let res, text;
    try {
      res = await this.fetch(this.baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
      text = await res.text();                   // still inside the timeout
    } catch (e) {
      throw new ApiError(0, 'network', e && e.name === 'AbortError' ? 'The site did not answer in time.' : `Can't reach the site (${(e && e.message) || e}).`, { tokenUsed: token });
    } finally {
      clearTimeout(timer);
    }
    let data = null, parsed = false;
    if (text) { try { data = JSON.parse(text); parsed = true; } catch { data = { message: text.slice(0, 300) }; } }
    if (res.ok) {
      // A 2xx with an empty or non-JSON body is not a real answer (a proxy page, a cut-off response).
      if (!parsed || data === null || typeof data !== 'object') throw new ApiError(0, 'network', 'The site sent a bad response.', { tokenUsed: token });
      return data;
    }
    const retryHeader = Number(res.headers && res.headers.get && res.headers.get('retry-after'));
    const retryAfterMs = (data && Number(data.retry_after_ms)) || (retryHeader > 0 ? retryHeader * 1000 : null);
    throw new ApiError(res.status, data && data.error, data && data.message, { retryAfterMs, details: data && data.details, tokenUsed: token, body: data && typeof data === 'object' ? data : null,
      json: parsed && data && typeof data === 'object' && !Array.isArray(data) ? data : null });
  }

  pair(code, deviceName, appVersion) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return this._call('POST', 'live-link-pair', { code: clean, device_name: String(deviceName || 'PC').slice(0, 60), app_version: appVersion }, { auth: false });
  }
  refresh(appVersion) { return this._call('POST', 'live-link-refresh', { app_version: appVersion }); }
  // platform/arch pick the right update (Windows vs Mac); an older site ignores them.
  config(platform, arch) {
    const q = platform ? `?platform=${encodeURIComponent(platform)}&arch=${encodeURIComponent(arch || '')}` : '';
    return this._call('GET', 'live-link-config' + q);
  }
  push(body) { return this._call('POST', 'live-link-push', body); }
  status(body) { return this._call('POST', 'live-link-status', body); }
  // 2.0.9 viewer samples (contract item 33): their own endpoint, so the count never travels with taps or gifts.
  viewers(body) { return this._call('POST', 'live-link-viewers', body); }
  // 2.0 review clips (contract items 22-25): which reviews played in a recording, one-time upload links, "it's ready".
  // ll_reviews joins the submission even for an open play. This contract
  // comes from our adapter, never from the contents of a website response.
  get reviewIdentifiers() { return 'uuid-pair'; }
  reviews(since, until) { return this._call('GET', `live-link-reviews?since=${encodeURIComponent(since)}&until=${encodeURIComponent(until)}`); }
  clipUpload(body) { return this._call('POST', 'live-link-clip-upload', body); }
  clipComplete(body) { return this._call('POST', 'live-link-clip-complete', body); }
  // V9 ROLL CALL (the site's docs/ROLL_CALL_V1_CONTRACT.md; core/rollcall.js): one device endpoint, POST. Never throws:
  // { http, body } with the whole answer, a refusal's too (http 0 = no usable answer; 401 = not connected / revoked).
  async device(fn, body) {
    try { return { http: 200, body: await this._call('POST', fn, body) }; }
    catch (e) {
      const http = e && Number.isFinite(e.status) ? e.status : 0;
      return { http, body: (e && e.body) || { error: (e && e.code) || 'network', ...(e && e.retryAfterMs ? { retry_after_ms: e.retryAfterMs } : null) } };
    }
  }
  // REVIEW DESK BRIDGE (core/review-device-link.js, which allow-lists fn/method/query before this is reached): the same
  // device credential and gateway headers as device(), GET or POST, its own timeout, ONE attempt. Never throws.
  // { http, body, retryAfterMs }: body is the site's JSON object or null (never the error, its text or the token).
  async deviceCall(method, path, body, timeoutMs) {
    try { return { http: 200, body: await this._call(method === 'GET' ? 'GET' : 'POST', path, method === 'GET' ? undefined : body, { timeoutMs }), retryAfterMs: null }; }
    catch (e) {
      const http = e && Number.isFinite(e.status) ? e.status : 0;
      return { http, body: (http && e && e.json) || null, retryAfterMs: (e && e.retryAfterMs) || null };
    }
  }
}

module.exports = { LiveLinkApi, ApiError };
