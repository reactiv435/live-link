'use strict';
// SHOW 3.1 (Dec 19): every log line is masked, in every mode. Before, 64-hex keys were masked only in private mode, and
// the new window/page-error capture (main.js swatch()) writes page text that can carry a key, a token or a Bearer header.
// Masks: 32+ hex runs (device keys, session tokens), JWT-like eyJ... tokens, "Bearer <x>", and key=/token=/secret=/
// password=/auth=/signature= values (query strings, JSON "key":"x" and plain "token: x"). localhost:port URLs only when
// `local` (the private build's links). Pure string work; no I/O.
const HEX = /\b[0-9a-f]{32,}\b/gi;
const JWT = /\beyJ[\w-]{6,}\.[\w-]{6,}(?:\.[\w-]+)?/g;
const BEARER = /\b(Bearer|Basic|Token)\s+[\w.~+/=-]{6,}/gi;
const KV = /(["']?\b(?:[\w-]*(?:api[_-]?key|access[_-]?key|secret|token|password|passwd|auth|signature|sig|key|code|credential)s?)["']?\s*[:=]\s*["']?)([^\s"'&,;)}\]]{4,})/gi;
const LOCAL = /(?:https?|wss?):\/\/127\.0\.0\.1:\d+\S*/gi;
function maskLog(msg, local) {
  let s = String(msg == null ? '' : msg);
  if (local) s = s.replace(LOCAL, '[private]');
  return s.replace(BEARER, '$1 [masked]').replace(JWT, '[masked]').replace(KV, '$1[masked]').replace(HEX, '[masked]');
}
module.exports = { maskLog };
