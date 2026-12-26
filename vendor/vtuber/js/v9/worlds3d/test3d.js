// 3D WORLDS: the interface's own example (js/v9/worlds3d/README.md). Not a show world: it is the smallest world that
// uses EVERYTHING the host gives (the music, the phase, the spectrum, his face, his hands, gifts / votes / commands,
// the text helper, the post knobs, the quality tier), so a world lane can read how each is used and the host's tests
// have something to run. A flight down a ring tunnel: thin instances, emissive on black, no lights, no shadows.
window.VTWorld3D = window.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
(function () {
  'use strict';
  const RINGS = 48, GAP = 6, BARS = 32;
  let S = null;
  VTWorld3D.register({
    id: 'test3d', name: '3D Test World',
    async create(ctx) {
      const B = ctx.BABYLON, scene = ctx.scene;
      scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogColor = new B.Color3(0.02, 0, 0.005); scene.fogDensity = 0.012;
      // the rings: ONE mesh, RINGS thin instances, a colour each (written every frame)
      const ring = B.MeshBuilder.CreateTorus('ring', { diameter: 14, thickness: 0.16, tessellation: ctx.quality === 'med' ? 32 : 64 }, scene);
      const rm = new B.StandardMaterial('ring-m', scene); rm.disableLighting = true; rm.emissiveColor = B.Color3.White(); ring.material = rm;
      const mats = new Float32Array(16 * RINGS), cols = new Float32Array(4 * RINGS);
      ring.thinInstanceSetBuffer('matrix', mats, 16, false); ring.thinInstanceSetBuffer('color', cols, 4, false); ring.alwaysSelectAsActiveMesh = true;
      // the spectrum: 32 bars round the far end of the tunnel
      const bar = B.MeshBuilder.CreateBox('bar', { width: 0.35, height: 1, depth: 0.35 }, scene);
      const bm = new B.StandardMaterial('bar-m', scene); bm.disableLighting = true; bm.emissiveColor = new B.Color3(1.6, 0.12, 0.2); bar.material = bm;
      const bmats = new Float32Array(16 * BARS); bar.thinInstanceSetBuffer('matrix', bmats, 16, false); bar.alwaysSelectAsActiveMesh = true;
      // the core: it swells with the bass, opens with his mouth
      const core = B.MeshBuilder.CreateSphere('core', { diameter: 2, segments: 24 }, scene);
      const cm = new B.StandardMaterial('core-m', scene); cm.disableLighting = true; cm.emissiveColor = new B.Color3(2.2, 0.25, 0.3); core.material = cm;
      // the words in the world: the phase (always there), a gifter's name (flies past on a gift)
      const label = ctx.text('INTRO', { size: 1.1, style: 'chrome', depth: 6 });
      const gift = ctx.text('', { size: 1.6, style: 'crimson', depth: 8 }); gift.node.setEnabled(false);
      S = { ctx, B, ring, mats, cols, bar, bmats, core, cm, label, gift, z: 0, giftAge: 99, side: 0, steer: 0, flash: 0, M: new B.Matrix(), q: new B.Quaternion(), v: new B.Vector3(), one: new B.Vector3(1, 1, 1), phase: '' };
      ctx.post.set({ vignette: 2.0 });
    },
    /** (optional) frames run long: the host says so; drop what costs */
    quality(q) { /* nothing here is heavy enough to drop */ },
    update(dt, a) {
      const { B, ctx, mats, cols, bmats } = S, cam = ctx.camera;
      // TRAVEL: always forward, faster with the energy, a lurch on the drop; a breakdown slows to a drift
      const speed = (a.phase === 'breakdown' ? 4 : a.phase === 'silence' ? 0.5 : 9 + 22 * a.energy) + 40 * Math.exp(-a.dropAge * 1.4);
      S.z += dt * speed;
      // HIS HEAD steers (and the camera banks into it); a vote pushes the flight to a side for a while
      S.steer += ((a.face.on ? a.face.yaw : 0) * 2.6 + S.side * 1.8 - S.steer) * Math.min(1, dt * 3); S.side *= Math.exp(-dt * 0.4);
      cam.position.set(S.steer, (a.face.on ? -a.face.pitch : 0) * 1.4, S.z);
      cam.rotation.set(-0.02 * a.face.pitch, 0.10 * Math.sin(a.t * 0.23) + 0.05 * S.steer, -0.07 * S.steer);
      cam.fov = 1.0 + 0.10 * a.riser - 0.06 * Math.exp(-a.dropAge * 3);
      // the rings ride with the camera; the kick runs down them, the build pulls them tight, the section turns their colour
      S.flash = Math.max(S.flash * Math.exp(-dt * 5), a.kick);
      const first = Math.floor(S.z / GAP), hue = a.section % 3;
      for (let i = 0; i < RINGS; i++) {
        const n = first + i, z = n * GAP, d = (z - S.z) / (RINGS * GAP), wave = Math.exp(-Math.pow((d - a.kickAge * 0.9) * 9, 2));
        const s = (1 - 0.55 * a.riser * (1 - d)) * (1 + 0.10 * wave + 0.18 * a.bass * Math.sin(n * 0.7 + a.t));
        S.v.set(Math.sin(n * 0.21) * 1.2, Math.cos(n * 0.17) * 0.8, z); S.one.set(s, s, s);
        B.Quaternion.RotationYawPitchRollToRef(0, Math.PI / 2, n * 0.13 + a.t * 0.2, S.q);
        B.Matrix.ComposeToRef(S.one, S.q, S.v, S.M); S.M.copyToArray(mats, i * 16);
        const g = (0.25 + 1.2 * a.mids + 3.5 * wave * S.flash) * (a.phase === 'silence' ? 0.08 : 1), chrome = n % 4 === 0 ? 1 : 0;
        cols[i * 4] = g * (chrome ? 0.95 : 1.0); cols[i * 4 + 1] = g * (chrome ? 0.92 : hue === 1 ? 0.30 : hue === 2 ? 0.55 : 0.05); cols[i * 4 + 2] = g * (chrome ? 0.88 : hue === 2 ? 0.12 : 0.08); cols[i * 4 + 3] = 1;      // crimson, ember, amber; chrome every fourth (no blue: the brand)
      }
      S.ring.thinInstanceBufferUpdated('matrix'); S.ring.thinInstanceBufferUpdated('color');
      // a.fft: 32 bars in a circle ahead (low notes at the bottom)
      for (let i = 0; i < BARS; i++) {
        const an = (i / BARS) * Math.PI * 2 - Math.PI / 2, h = 0.3 + 5 * a.fft[i];
        S.v.set(Math.cos(an) * 5.2 + S.steer * 0.5, Math.sin(an) * 5.2, S.z + 60); S.one.set(1, h, 1);
        B.Quaternion.RotationYawPitchRollToRef(0, 0, an - Math.PI / 2, S.q); B.Matrix.ComposeToRef(S.one, S.q, S.v, S.M); S.M.copyToArray(bmats, i * 16);
      }
      S.bar.thinInstanceBufferUpdated('matrix');
      // the core: the bass swells it, HIS MOUTH opens it wide and white-hot, a blink snuffs it
      const open = a.face.on ? a.face.mouth : 0, k = (1 + 1.4 * a.bass + 3.0 * open + 5 * Math.exp(-a.dropAge * 2)) * (a.face.blink > 0.6 ? 0.3 : 1);
      S.core.position.set(S.steer * 0.5, 0, S.z + 60); S.core.scaling.setAll(k);
      S.cm.emissiveColor.set(2.2 + 3 * open, 0.25 + 2.4 * open, 0.3 + 2.0 * open);
      // HIS HANDS: an open hand pushes the bloom up; a fist squeezes the tunnel dark
      let bloom = 0.55 + 0.5 * a.kick + 1.2 * Math.exp(-a.dropAge * 2);
      if (a.hands.on) for (const h of a.hands.list) { if (h.pose === 'open') bloom += 0.5; if (h.pose === 'fist') bloom *= 0.4; }
      ctx.post.set({ bloom, exposure: a.phase === 'silence' ? 0.35 : 1 + 0.5 * Math.exp(-a.dropAge * 3) });
      // THE PHASE, written in the world (top of the frame, clear of the Mask)
      if (a.phase !== S.phase) { S.phase = a.phase; S.label.set(a.phase.toUpperCase()); }
      S.label.node.position.set(S.steer, 6.2, S.z + 26); S.label.node.rotation.z = -0.05 * S.steer;
      // EVENTS: a gift flies the gifter's name down the tunnel; a vote leans the flight; '!flash' flashes
      for (const ev of a.events) {
        if (ev.type === 'gift') { S.gift.set(ev.name || 'A VIEWER'); S.gift.node.setEnabled(true); S.giftAge = 0; }
        else if (ev.type === 'vote') S.side = ['left', 'l', 'a', '1'].includes(ev.choice) ? -1 : 1;
        else if (ev.type === 'cmd' && ev.cmd === 'flash') S.flash = 2;
      }
      if (S.giftAge < 6) {
        S.giftAge += dt; const u = S.giftAge / 6, zz = S.z + 70 - 62 * u * u;
        S.gift.node.position.set(S.steer + (u - 0.5) * 2, 4.4 + 1.5 * u, zz); S.gift.node.rotation.y = 0.5 * (u - 0.5); S.gift.alpha(Math.min(1, (1 - u) * 6)); S.gift.glow(1.4 + 2 * a.kick);
        if (S.giftAge >= 6) S.gift.node.setEnabled(false);
      }
    },
    dispose() { if (S) { S.label.dispose(); S.gift.dispose(); } S = null; },      // (the host disposes the scene and everything in it)
  });
})();
