// V9 GIFT MISSILES: the LOGIC of the turret that answers TikTok gifts (Saturday Show Pack, Task 3). Pure UMD: no DOM,
// no Babylon, no timers, no clock of its own (every step is handed its milliseconds), so a test can run a whole room's
// worth of gifts in a blink and a 60 s gap (a tab that slept) is one 100 ms step.
//
//   const ms = VTMissiles.createMissiles({ maxFlying: 24, maxWaiting: 120, hitRate: 0.8, rng, nameOf, eatCoolMs });
//   ms.gift(ev)                    a cleaned mask-event gift ({ type: 'gift', coins (each), count, name, handle?, uid? }) -> units queued
//   ms.defend(kind)                'eat' | 'swat' (the nearest missile) | 'laser' (the 3 nearest) | 'blast' (all of them)
//                                  -> what was taken out (the next step reports it under `defended`, for the scene to draw)
//   ms.step(dtMs, head, env)       -> { launch: [...], explode: [...], defended: [...], t, turret, changed }
//                                  head = mask.headState(): { x, y, scale, R, ok } in page pixels (ok false = he is lost)
//                                  env  = { muzzle: { x, y, z }, dir: { x, y, z }, w, h }: where the barrel is, in page pixels
//   ms.state()                     a copy of everything (the tests compare two of them); ms.live() = the flying ones, not copied
//   VTMissiles.tierOf(coins)       1 | 5-99 | 100-999 | 1,000-4,999 | 5,000+  ->  1 .. 5
//
// Space: page pixels, x right, y DOWN, z toward the camera (a missile with z < 0 is behind his head plane: the scene's
// head occluder hides it). Face units (the Mask's rest space): eye distance = 1, eyes at y = 0, y up, z toward the camera.
//
// A missile: it leaves the muzzle (climb, 0.75 s, a curve into the ring), circles his head 1-4 times on a tilted ring
// that passes BEHIND the head, then dives onto a spot on his face (hit, 80%) or does not make it (20%): half of those he
// EATS (the Mask's own eat move; it can only eat about once in 7.4 s, so an eat rolled while the mouth is busy becomes a
// swat), the other half he SWATS off his face. While he is lost (tracking gone) every missile keeps circling: nothing
// lands on a face that is not there. The turret: idle -> rising (0.8 s) -> locking (0.4 s, the laser finds his face) ->
// spinning (0.6 s) -> firing -> hold (the queue is empty) -> 3 s after the last launch: retracting (0.6 s) -> idle.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTMissiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const TIMING = Object.freeze({ rise: 800, lock: 400, spin: 600, retract: 600, idle: 3000, climb: 750, dive: 380, maxDt: 100, eatCool: 7400 });
  // ms between two launches, by tier: the small ones rattle out of the gatling, the big ones get room to be seen
  const CADENCE = [0, 140, 170, 260, 480, 700];
  const I3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d, a, b) => (finite(Number(v)) && v !== null && v !== '' ? clamp(Number(v), a, b) : d);

  /** 1 | 5-99 | 100-999 | 1,000-4,999 | 5,000+ coins (each) -> 1..5; anything odd is a 1-coin gift */
  function tierOf(coins) {
    const c = typeof coins === 'number' ? coins : Number(coins);
    if (!(c >= 1)) return 1;
    return c >= 5000 ? 5 : c >= 1000 ? 4 : c >= 100 ? 3 : c >= 5 ? 2 : 1;
  }

  /** the show's own name filter (js/v8-show.js viewerOf: a link, a phone number or a slur is 'viewer'); a careful stand-in without it */
  function fallbackViewer(ev) {
    let name = String((ev && (ev.handle || ev.name)) || '').normalize('NFKC').replace(/[^\p{L}\p{N}._ -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!name || /https?:|www\.|\.(com|net|org|gg|io|tv|me|ly|xyz|shop|live|link|app)\b/i.test(name)) name = 'viewer';
    return { id: 'n' + name.toLowerCase(), name, url: null };
  }
  function defaultNameOf() {
    let VS = root.VTShow || null;
    if (!VS && typeof module === 'object' && module && typeof require === 'function') { try { VS = require('../v8-show.js'); } catch (e) { VS = null; } }
    return VS && typeof VS.viewerOf === 'function' ? VS.viewerOf : fallbackViewer;
  }

  function createMissiles(o) {
    o = o || {};
    const maxFlying = Math.round(num(o.maxFlying, 24, 1, 200)), maxWaiting = Math.round(num(o.maxWaiting, 120, 1, 5000));
    const hitRate = num(o.hitRate, 0.8, 0, 1), eatCool = num(o.eatCoolMs, TIMING.eatCool, 0, 600000);
    const rng = typeof o.rng === 'function' ? o.rng : Math.random;
    const nameOf = typeof o.nameOf === 'function' ? o.nameOf : defaultNameOf();
    const r01 = () => { const v = Number(rng()); return finite(v) ? clamp(v, 0, 0.999999) : 0.5; };

    let t = 0, seq = 0, turret = 'idle', turretAt = 0, lastLaunchAt = -1e9, nextLaunchAt = 0, lastEatAt = -1e9, changed = false;
    const waiting = [], flying = [], pending = [];
    const head = { x: 540, y: 710, scale: 400, R: I3.slice(), ok: false };
    let seen = false, fw = 1080;
    const muzzle = { x: 170, y: 1700, z: 0 }, aim = { x: 0.3, y: -0.954, z: 0 };

    // ---------------------------------------------------------------- the face, in page pixels
    function takeHead(h, env) {
      const ok = !!(h && h.ok === true && finite(h.x) && finite(h.y) && finite(h.scale) && h.scale > 1);
      if (ok) {
        head.x = h.x; head.y = h.y; head.scale = h.scale; head.ok = true; seen = true;
        if (Array.isArray(h.R) && h.R.length >= 9 && h.R.slice(0, 9).every(finite)) for (let i = 0; i < 9; i++) head.R[i] = h.R[i];
      } else {
        head.ok = false;
        if (!seen && env) { if (finite(env.w) && env.w > 0) head.x = env.w * 0.5; if (finite(env.h) && env.h > 0) { head.y = env.h * 0.37; head.scale = env.h * 0.208; } }
      }
      return head.ok;
    }
    function takeEnv(env) {
      if (!env) return;
      if (finite(env.w) && env.w > 0) fw = env.w;
      const m = env.muzzle, d = env.dir;
      if (m && finite(m.x) && finite(m.y)) { muzzle.x = m.x; muzzle.y = m.y; muzzle.z = finite(m.z) ? m.z : 0; }
      if (d && finite(d.x) && finite(d.y)) { const z = finite(d.z) ? d.z : 0, l = Math.hypot(d.x, d.y, z); if (l > 1e-6) { aim.x = d.x / l; aim.y = d.y / l; aim.z = z / l; } }
    }
    /** a point in face units -> page pixels (z: px toward the camera, from his head plane) */
    function face(p) {
      const R = head.R, s = head.scale;
      return { x: head.x + (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]) * s, y: head.y - (R[3] * p[0] + R[4] * p[1] + R[5] * p[2]) * s, z: (R[6] * p[0] + R[7] * p[1] + R[8] * p[2]) * s };
    }
    function faceDir(p) {
      const R = head.R, x = R[0] * p[0] + R[1] * p[1] + R[2] * p[2], y = -(R[3] * p[0] + R[4] * p[1] + R[5] * p[2]), z = R[6] * p[0] + R[7] * p[1] + R[8] * p[2], l = Math.hypot(x, y, z) || 1;
      return { x: x / l, y: y / l, z: z / l };
    }
    const MOUTH = [0, -0.95, 0.45], CENTRE = [0, -0.25, -0.35];

    // ---------------------------------------------------------------- the ring round his head
    // A loop of radius r (face units) in a plane tilted by a (about x) and b (about z), world-aligned (a nod does not
    // swing the ring), centred on the middle of his skull. The Mask is BIG (an eye distance is ~1/5 of the picture's
    // height, his head nearly as wide as the picture), so across the picture the loop is held inside it (at most 0.42 of
    // the width each side: it skims past his ears) while in depth it keeps its size. th = pi is the side nearest the
    // turret: where a climb enters.
    const radii = (m) => ({ rx: Math.min(m.r * head.scale, fw * 0.42), rz: m.r * head.scale * 0.8 });
    function ring(m, th) {
      const C = face(CENTRE), q = radii(m), c = Math.cos(th) * q.rx, sn = Math.sin(th) * q.rz;
      const x = c, y = -sn * Math.sin(m.a), z = sn * Math.cos(m.a), cb = Math.cos(m.b), sb = Math.sin(m.b);
      return { x: C.x + x * cb - y * sb, y: C.y - (x * sb + y * cb), z: C.z + z };
    }
    function ringTangent(m, th) {
      const q = radii(m), c = -Math.sin(th) * q.rx, sn = Math.cos(th) * q.rz;
      const x = c, y = -sn * Math.sin(m.a), z = sn * Math.cos(m.a), cb = Math.cos(m.b), sb = Math.sin(m.b);
      const X = (x * cb - y * sb) * m.dir, Y = -(x * sb + y * cb) * m.dir, Z = z * m.dir, l = Math.hypot(X, Y, Z) || 1;
      return { x: X / l, y: Y / l, z: Z / l };
    }
    const omega = (m) => (2 * Math.PI) / m.period;                       // rad per ms
    const vRing = (m) => { const q = radii(m); return omega(m) * (q.rx + q.rz) * 0.5; };      // px per ms on the loop (about)
    function bez(a, b, c, d, u) {
      const v = 1 - u, A = v * v * v, B = 3 * v * v * u, Cc = 3 * v * u * u, D = u * u * u;
      return { x: A * a.x + B * b.x + Cc * c.x + D * d.x, y: A * a.y + B * b.y + Cc * c.y + D * d.y, z: A * a.z + B * b.z + Cc * c.z + D * d.z };
    }
    const add = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

    // ---------------------------------------------------------------- the queue
    function viewerOf(ev) {
      let v = null;
      try { v = nameOf(ev); } catch (e) { v = null; }
      if (!v || typeof v.name !== 'string' || !v.name) v = fallbackViewer(ev);
      return { id: String(v.id || 'n' + v.name.toLowerCase()), name: v.name, url: typeof v.url === 'string' ? v.url : null };
    }
    /** what a warhead is called: its first viewer, "+N" when others' gifts ride on it too (every name is kept in `names`) */
    const label = (w) => w.names[0] + (w.names.length > 1 ? ' +' + (w.names.length - 1) : '');
    /** the queue is full: two that wait become one. The same viewer's same tier first, else the two smallest of one tier (the lowest
     *  tier first): a tier is never raised (with 6+ places two always share a tier) and every name rides on (review C1) */
    function freeSlot(avoid) {
      let a = -1, b = -1, best = Infinity;
      const by = new Map(), ok = (i) => !avoid || !avoid.includes(waiting[i]);      // (never the newcomer's own new warheads)
      for (let i = 0; i < waiting.length; i++) { if (!ok(i)) continue; const k = waiting[i].viewer.id + '|' + waiting[i].tier; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
      for (const idx of by.values()) if (idx.length > 1) { idx.sort((p, q) => waiting[p].n - waiting[q].n); const sum = waiting[idx[0]].n + waiting[idx[1]].n; if (sum < best) { best = sum; a = idx[0]; b = idx[1]; } }
      for (let tier = 1; tier <= 5 && a < 0; tier++) {
        const idx = []; for (let i = 0; i < waiting.length; i++) if (ok(i) && waiting[i].tier === tier) idx.push(i);
        if (idx.length > 1) { idx.sort((p, q) => waiting[p].n - waiting[q].n); a = idx[0]; b = idx[1]; }
      }
      if (a < 0) { const idx = waiting.map((w, i) => i).filter(ok).sort((p, q) => waiting[p].n - waiting[q].n); if (idx.length < 2) return false; a = idx[0]; b = idx[1]; }      // (fewer than 6 places)
      const keep = waiting[Math.min(a, b)], gone = waiting[Math.max(a, b)];
      keep.n += gone.n; keep.tier = Math.max(keep.tier, gone.tier);
      for (const nm of gone.names) if (!keep.names.includes(nm)) keep.names.push(nm);
      keep.name = label(keep);
      waiting.splice(Math.max(a, b), 1);
      return true;
    }
    /** n units of one tier from one viewer. Past maxWaiting: into this viewer's own warheads of this tier (spread evenly); a viewer with
     *  none gets warheads of their own (their share of the places, at least one) by merging two that wait for each. A tier is only ever
     *  that of the units it carries; nobody's gift goes up under another name alone (review C1). */
    function enqueue(tier, count, viewer) {
      let left = count;
      const one = (n) => ({ tier, n, viewer, name: viewer.name, names: [viewer.name] });
      while (left > 0 && waiting.length < maxWaiting) { waiting.push(one(1)); left--; }
      if (left <= 0) return;
      let pool = waiting.filter((w) => w.viewer.id === viewer.id && w.tier === tier && w.names.length === 1);
      if (!pool.length) {
        const units = waiting.reduce((a, w) => a + w.n, 0), k = Math.max(1, Math.min(left, Math.round((maxWaiting * left) / (units + left))));
        pool = [];
        for (let i = 0; i < k && (waiting.length < maxWaiting || freeSlot(pool)); i++) { const w = one(0); waiting.push(w); pool.push(w); }
        if (!pool.length) {                                // (a queue of 0-1 places only: ride on the smallest, named; never lost)
          const w = waiting.reduce((p, q) => (!p || q.n < p.n ? q : p), null); if (!w) return;
          if (!w.names.includes(viewer.name)) w.names.push(viewer.name);
          w.name = label(w); w.tier = Math.max(w.tier, tier); pool = [w];
        }
      }
      pool.sort((a, b) => a.n - b.n);
      const k = pool.length, base = Math.floor(left / k), rem = left % k;
      for (let i = 0; i < k; i++) pool[i].n += base + (i < rem ? 1 : 0);
    }
    function gift(ev) {
      if (!ev || typeof ev !== 'object' || ev.type !== 'gift') return 0;
      const count = Math.round(num(ev.count, 1, 1, 9999)) || 1, tier = tierOf(ev.coins);
      enqueue(tier, count, viewerOf(ev));
      return count;
    }

    // ---------------------------------------------------------------- a launch
    function launch(w) {
      // always the same number of draws per missile, so one seed gives one show
      const rOut = r01(), rKind = r01(), rOrb = r01(), rDir = r01(), rR = r01(), rA = r01(), rB = r01(), rP = r01(), rJx = r01(), rJy = r01();
      const outcome = rOut < hitRate ? 'hit' : rKind < 0.5 ? 'eat' : 'swat';
      const m = {
        id: ++seq, tier: w.tier, n: w.n, name: w.name, names: w.names.slice(), viewer: w.viewer, outcome, kind: outcome, reason: '',
        orbits: 1 + Math.min(3, Math.floor(rOrb * 4)), dir: rDir < 0.5 ? -1 : 1,
        r: 2.05 + 0.4 * rR + 0.06 * (w.tier - 1), a: (rA - 0.5) * 1.0, b: (rB - 0.5) * 0.7, period: 1000 + 320 * rP + 60 * (w.tier - 1),
        jx: (rJx - 0.5) * 0.9, jy: -0.9 + 1.1 * rJy, th0: Math.PI,
        phase: 'climb', pt: 0, t0: t, m0: { x: muzzle.x, y: muzzle.y, z: muzzle.z }, md: { x: aim.x, y: aim.y, z: aim.z },
        x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: aim.x * 1.6, vy: aim.y * 1.6, vz: aim.z * 1.6, orbitT: 0, d0: null, d1: null,
      };
      flying.push(m);
      lastLaunchAt = t;
      return { id: m.id, t, tier: m.tier, n: m.n, name: m.name, names: m.names, viewer: m.viewer, outcome, orbits: m.orbits, x: m.x, y: m.y, z: m.z, dx: aim.x, dy: aim.y, dz: aim.z };
    }
    const rec = (m, extra) => Object.assign({ id: m.id, t, tier: m.tier, n: m.n, name: m.name, names: m.names, viewer: m.viewer, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz }, extra);

    // ---------------------------------------------------------------- flight
    function startDive(m) {
      const th = m.th0 + m.dir * omega(m) * m.orbitT, T = ringTangent(m, th);
      m.phase = 'dive'; m.pt = 0; m.d0 = { x: m.x, y: m.y, z: m.z }; m.d1 = add(m.d0, T, (vRing(m) * TIMING.dive) / 3);
    }
    /** one missile, dt ms on; returns 'explode' | 'eat' | 'swat' | null */
    function fly(m, dt, ok) {
      m.pt += dt;
      let p;
      if (m.phase === 'climb') {
        const u = Math.min(1, m.pt / TIMING.climb), E = ring(m, m.th0), TE = ringTangent(m, m.th0);
        const dist = Math.hypot(E.x - m.m0.x, E.y - m.m0.y, E.z - m.m0.z);
        p = bez(m.m0, add(m.m0, m.md, 0.35 * dist), add(E, TE, -(vRing(m) * TIMING.climb) / 3), E, u);
        if (m.pt >= TIMING.climb) { m.phase = 'orbit'; m.orbitT = m.pt - TIMING.climb; m.pt = m.orbitT; }
      }
      if (m.phase === 'orbit') {
        m.orbitT = m.pt;
        p = ring(m, m.th0 + m.dir * omega(m) * m.orbitT);
        if (ok && m.orbitT >= m.orbits * m.period) {
          m.x = p.x; m.y = p.y; m.z = p.z;
          if (m.kind === 'eat') {
            if (t - lastEatAt >= eatCool) { lastEatAt = t; return 'eat'; }
            m.kind = 'swat'; m.reason = 'busy';
          }
          startDive(m);
          return null;
        }
      } else if (m.phase === 'dive') {
        const u = Math.min(1, m.pt / TIMING.dive), I = face([m.jx, m.jy, 0.55]), N = faceDir([0, 0, 1]);
        p = bez(m.d0, m.d1, add(I, N, 0.9 * head.scale), I, u);
        if (m.kind === 'swat' && u >= 0.62) { setPos(m, p, dt); return 'swat'; }
        if (u >= 1) { setPos(m, I, dt); return 'explode'; }
      }
      setPos(m, p, dt);
      return null;
    }
    function setPos(m, p, dt) {
      if (dt > 0) { m.vx = (p.x - m.x) / dt; m.vy = (p.y - m.y) / dt; m.vz = (p.z - m.z) / dt; }
      m.x = p.x; m.y = p.y; m.z = p.z;
    }
    /** a swat knocks it off his face: away from the face and out to its side, fast */
    function swatVel(m) {
      const N = faceDir([0, 0, 1]), side = m.x >= head.x ? 1 : -1;
      let vx = N.x * 0.7 + side * 0.85, vy = N.y * 0.7 - 0.35, vz = N.z * 0.7 + 0.25; const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l; vy /= l; vz /= l;
      return { vx: vx * 1.9, vy: vy * 1.9, vz: vz * 1.9 };
    }

    // ---------------------------------------------------------------- the turret
    function setTurret(s) { turret = s; turretAt = t; changed = true; }
    function turretStep() {
      const age = t - turretAt;
      if (turret === 'idle') { if (waiting.length) setTurret('rising'); }
      else if (turret === 'rising') { if (age >= TIMING.rise) setTurret('locking'); }
      else if (turret === 'locking') { if (age >= TIMING.lock) setTurret('spinning'); }
      else if (turret === 'spinning') { if (age >= TIMING.spin) { setTurret('firing'); nextLaunchAt = t; } }
      else if (turret === 'firing') { if (!waiting.length) setTurret('hold'); }
      else if (turret === 'hold') { if (waiting.length) setTurret('firing'); else if (t - lastLaunchAt >= TIMING.idle) setTurret('retracting'); }
      else if (turret === 'retracting') { if (age >= TIMING.retract) setTurret(waiting.length ? 'rising' : 'idle'); }
    }

    // ---------------------------------------------------------------- one step
    function step(dtMs, h, env) {
      let dt = Number(dtMs);
      if (!(dt > 0) || !finite(dt)) dt = 0;
      if (dt > TIMING.maxDt) dt = TIMING.maxDt;
      t += dt; changed = false;
      takeEnv(env);
      const ok = takeHead(h, env);
      const out = { launch: [], explode: [], defended: pending.splice(0, pending.length), t, turret: '', changed: false };
      turretStep();
      if (turret === 'firing' && ok && waiting.length && flying.length < maxFlying && t >= nextLaunchAt) {
        const w = waiting.shift();
        out.launch.push(launch(w));
        nextLaunchAt = t + CADENCE[w.tier];
      }
      for (let i = 0; i < flying.length; i++) {
        const m = flying[i];
        if (m.t0 === t && m.pt === 0 && out.launch.length && out.launch[out.launch.length - 1].id === m.id) continue;   // just left the muzzle: it flies from the next step
        const r = fly(m, dt, ok);
        if (!r) continue;
        flying.splice(i, 1); i--;
        if (r === 'explode') out.explode.push(rec(m, { face: [m.jx, m.jy, 0.55] }));
        else if (r === 'eat') out.defended.push(rec(m, { kind: 'eat', auto: true, reason: '', to: face(MOUTH) }));
        else { const v = swatVel(m); out.defended.push(rec(m, { kind: 'swat', auto: true, reason: m.reason, vx: v.vx, vy: v.vy, vz: v.vz })); }
      }
      out.turret = turret; out.changed = changed;
      return out;
    }

    // ---------------------------------------------------------------- his defence (the deck's EAT IT, and the v9-boss taps)
    function defend(kind) {
      const k = String(kind || '');
      if (!['eat', 'swat', 'laser', 'blast'].includes(k) || !flying.length) return [];
      const d = (m) => Math.hypot(m.x - head.x, m.y - head.y, m.z);
      const order = flying.slice().sort((a, b) => d(a) - d(b));
      const take = k === 'blast' ? order : order.slice(0, k === 'laser' ? 3 : 1);
      const got = [];
      for (const m of take) {
        flying.splice(flying.indexOf(m), 1);
        const extra = { kind: k, auto: false, reason: '' };
        if (k === 'eat') { extra.to = face(MOUTH); lastEatAt = t; }
        if (k === 'swat') Object.assign(extra, swatVel(m));
        const r = rec(m, extra);
        got.push(r); pending.push(r);
      }
      return got;
    }

    function state() {
      return {
        t, turret, turretAge: t - turretAt, lastLaunchAt,
        waiting: waiting.map((w) => ({ tier: w.tier, n: w.n, name: w.name, names: w.names.slice() })), waitingUnits: waiting.reduce((a, w) => a + w.n, 0),
        flying: flying.map((m) => ({ id: m.id, phase: m.phase, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, tier: m.tier, n: m.n, name: m.name, names: m.names.slice(), outcome: m.outcome, orbits: m.orbits })),
        head: { x: head.x, y: head.y, scale: head.scale, ok: head.ok },
        active: turret !== 'idle' || flying.length > 0 || waiting.length > 0,
      };
    }
    function reset() { waiting.length = 0; flying.length = 0; pending.length = 0; turret = 'idle'; turretAt = t; lastLaunchAt = -1e9; }
    /** drop what waits (nothing more is launched); what is in the air flies on and lands. -> the units dropped (review I1: the switch OFF) */
    function clearQueue() { const n = waiting.reduce((a, w) => a + w.n, 0); waiting.length = 0; return n; }
    return {
      gift, defend, step, state, reset, clearQueue,
      /** the flying missiles themselves (the scene reads them every frame: not copied, do not change them) */
      live: () => flying,
      active: () => turret !== 'idle' || flying.length > 0 || waiting.length > 0,
      turret: () => ({ state: turret, age: t - turretAt, sinceLaunch: t - lastLaunchAt, waiting: waiting.length }),
      head: () => head, face, faceDir, mouth: () => face(MOUTH),
    };
  }

  return { tierOf, createMissiles, TIMING, CADENCE };
});
