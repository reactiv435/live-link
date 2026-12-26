'use strict';
// Third-party modules, loaded the same way in every process.
// Electron's main process does not read NODE_PATH (its Module.globalPaths is empty), so a build that is run from a
// folder with no node_modules of its own (Show 3.1: the launcher points NODE_PATH at a shared folder) could not find
// 'tiktok-live-connector' with a bare require. Here the normal lookup is tried first (installed builds, a checkout with
// its own node_modules, plain node in tests) and then each NODE_PATH folder is searched explicitly.
const path = require('path');
const { createRequire } = require('module');

// Every third-party module src/ needs at run time. Electron itself is not listed: it is the runtime.
const THIRD_PARTY = ['tiktok-live-connector'];

function roots(env = process.env) {
  return String(env.NODE_PATH || '').split(path.delimiter).map(s => s.trim()).filter(Boolean);
}

/** the file a third-party module loads from, or throws the first lookup's error */
function resolveThirdParty(name, env = process.env, base = require) {
  let first;
  try { return base.resolve(name); } catch (e) { first = e; }
  for (const dir of roots(env)) {
    try { return createRequire(path.join(dir, 'noop.js')).resolve(name); } catch {}
  }
  throw first;
}

/** require() for a third-party module that also works where NODE_PATH is ignored */
function thirdParty(name, env = process.env) {
  // Loaded by full path: the module's own dependencies then resolve from the folder it lives in.
  return require(resolveThirdParty(name, env));
}

/** [] when every module can be found, else the names that cannot. Loads nothing. */
function missingModules(names = THIRD_PARTY, env = process.env, base = require) {
  return names.filter(name => { try { resolveThirdParty(name, env, base); return false; } catch { return true; } });
}

/** one plain line for the host, or '' when nothing is missing */
function missingLine(missing) {
  return missing.length ? `LIVE Link cannot load ${missing.join(', ')}: TikTok chat, roll call and viewer Mochis will not work. Close LIVE Link and install it again from your ReactivVibe dashboard.` : '';
}

module.exports = { THIRD_PARTY, thirdParty, resolveThirdParty, missingModules, missingLine };
