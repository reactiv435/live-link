// DEC 9 CAMERA HANDS, ON HIS CAMERA: hangs js/v9/hand-ar.js (what his hands do) and js/v9/hand-ar-gl.js (the picture)
// on camera mode's layer (mask/mask-cam.js), as galaxy-cam.js and boss-cam.js hang there. Plain camera, no Mask.
//   const hc = VTHandARCam.create({
//     audio:   () => the music right now ({ bass, mid, high, beat, level, lastKick: [t, strength, big] }) or null,
//     song:    () => the song on air ({ id, title, artist?, cover }) or null,
//     picture: () => his camera picture as this page has it ({ el: video | canvas, map? }) or null: with it the black
//              hole really bends his video; without it (a see-through page over OBS's camera) it is drawn without bending,
//     spectrum:() => the music's bands (0..1, any count) or null,
//     cover:   () => the song's cover as a picture this page already holds (an image or a canvas), or null: the renderer loads song.cover itself,
//     share:   true = send the black hole's place to the page that has his picture (hand-ar-lens.js on phone-cam.html),
//     quiet:   () => true while something else owns his hands (the boss fight): everything here puts itself away,
//   })
//   hc.attach(cam) / hc.detach()        cam = mask.camera()
//   hc.set({ album, viz, hole, trails, fire })     the Camera Hands card's five switches (all off until set)
//   hc.hands(list, aspect, t)           the hand model's raw result ([{ handed, score, lm: 63 numbers }]), as it arrives
//   hc.wants()                          true while any switch is on (the page asks the tracker for hands then)
//   hc.state() / hc.stats()             the last step of the engine / { ms, engineMs, on, events }
// Everything is worked out in the PAGE's own picture (hands and face go through camera mode's mapper first), so an
// aligned, cropped or flipped camera needs nothing more and the card's words are never mirrored.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandARCam = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const KEYS = ['album', 'viz', 'hole', 'trails', 'fire'];
  function create(opts) {
    const o = opts || {}, AR = o.engine || root.VTHandAR, GLR = o.renderer || root.VTHandARGL, G = o.gestures || root.VTHandGestures;
    if (!AR || !G) return null;
    const on = { album: false, viz: false, hole: false, trails: false, fire: false };
    const st = { cam: null, ar: AR.create(o.params), g: G.create(), gl: null, glTried: false, s: null, sAt: -9, used: true, last: null, lastT: null, kickAt: null, ms: 0, engineMs: 0, events: [], map: null, W: 0, H: 0, err: null };
    const call = (f) => { try { return typeof f === 'function' ? f() : null; } catch (e) { return null; } };
    const any = () => KEYS.some((k) => on[k]);
    const paused=()=>!!call(o.quiet)||!!root.RVStageHands?.owns?.()||
      !!root.RVStageHands?.blocked?.()||root.RVRealCamera?.tracking?.()===false;
    function clearInteraction(){
      st.g.reset();st.ar.reset();st.gl?.reset?.();
      st.s=st.last=st.lastT=null;st.used=true;st.sAt=st.fillAt=-9;
      if(sharing)share({hole:{on:false}},st.W,st.H);
    }

    function hands(list, aspect, t) {
      if ((!any() && !(st.last && busy(st.last)))||paused()||!st.map) return;
      const an = st.map, W = st.W || 1080, H = st.H || 1920, out = [];
      for (const h of Array.isArray(list) ? list.slice(0, 2) : []) {
        if (!h || !h.lm || h.lm.length < 63) continue;
        const lm = new Array(63);
        for (let i = 0; i < 21; i++) {
          let u = h.lm[i * 3], v = h.lm[i * 3 + 1];
          if (an) { const p = an(u, v); u = p[0] / W; v = p[1] / H; }
          lm[i * 3] = u; lm[i * 3 + 1] = v; lm[i * 3 + 2] = h.lm[i * 3 + 2]*Math.abs(st.span);
        }
        // A horizontal reflection reverses the palm normal as well.
        const handed=st.span<0?(h.handed==='Left'?'Right':h.handed==='Right'?'Left':h.handed):h.handed;
        out.push({ handed, score: h.score, lm });
      }
      try { st.s = st.g.step(t, out, { aspect: W / H }); st.sAt = t; st.used = false; } catch (e) { st.err = String(e && e.message || e).slice(0, 200); }
    }
    const busy = (r) => r.album.on || r.viz.on || r.hole.on || !!r.hole.blast || r.fire.flames.length > 0 || r.fire.balls.length > 0 || r.fire.bursts.length > 0;

    function hook(ctx, A, t, k) {
      if (!A?.to || k <= 0.01 || paused()) {
        if(st.s||st.last)clearInteraction();
        st.map=null;return;
      }
      if (!any() && !(st.last && busy(st.last)) && !(st.gl && st.gl.active)) { st.lastT = t; return; }
      const w=A.W||ctx.canvas.width,h=A.H||ctx.canvas.height,p=A.to(0,0),q=A.to(1,1);
      const span=(q[0]-p[0])/w,scale=(q[1]-p[1])/h,x=p[0]/w,y=p[1]/h;
      if(!Number.isFinite(x+y+span+scale)||!span||!(scale>0)){
        if(st.s||st.last)clearInteraction();
        st.map=null;return;
      }
      if(st.map&&(Math.abs(span-st.span)>.004||Math.abs(scale-st.scale)>.004||
        Math.abs(x-st.x)>.002||Math.abs(y-st.y)>.002))clearInteraction();
      st.map=A.to;st.W=w;st.H=h;st.span=span;st.scale=scale;st.x=x;st.y=y;
      const t0 = root.performance ? root.performance.now() : 0, dt = st.lastT === null ? 1 / 60 : Math.min(0.1, Math.max(0, t - st.lastT)); st.lastT = t;
      // the tracker went silent (hands off, the stream ended): his hands are gone, not frozen in the air
      if(st.s&&t-st.sAt>.22&&t-(st.fillAt??-9)>.03) {
        try { st.s=st.g.step(t,[],{aspect:st.W/st.H,fill:true});st.fillAt=t;st.used=false; } catch(e){ /* the next sample */ }
      }
      let s = st.s; if (!s) return;
      if (st.used) s = Object.assign({}, s, { events: [] });      // a gesture event is heard once, however many frames show that result
      st.used = true;
      const au = call(o.audio); let audio = null;
      if (au) {
        const lk = au.lastKick, fresh = lk && lk[0] !== st.kickAt && t - lk[0] < 0.25; if (lk) st.kickAt = lk[0];
        audio = { level: au.level || 0, bass: au.bass || 0, mid: au.mid || 0, high: au.high || 0, beat: au.beat || 0, kick: fresh ? lk[1] : (au.kick || 0), hit: fresh ? (lk[2] || 0) : (au.hit || 0) };
      }
      const sw = on;
      let r;
      try { r = st.ar.step(t, dt, s, { face: { x: A.x / st.W, y: A.y / st.H, rx: A.rx / st.W, ry: A.ry / st.H }, mouth:root.RVRealCamera?.mouth?.(A), bite:root.RVRealCamera?.bite,song: call(o.song), audio, on: sw }); }
      catch (e) { st.err = String(e && e.message || e).slice(0, 200); return; }
      st.last = r; st.engineMs += ((root.performance ? root.performance.now() : 0) - t0 - st.engineMs) * 0.1;
      if (r.events.length) { for (const e of r.events) if (e.type !== 'kick') st.events.push(e.type); if (st.events.length > 40) st.events.splice(0, st.events.length - 40); }
      share(r, st.W, st.H);
      // The graphics card dropped it: made again after 2 s, then 4, 8, 16 (four times at most).
      if (st.gl && st.gl.stats?.().lost) { st.gl = null; st.lost = (st.lost || 0) + 1; st.againAt = t + 2 ** st.lost; }
      if (!st.gl && st.lost && st.lost < 5 && t >= st.againAt) { st.glTried = false; st.againAt = Infinity; }
      if (!st.gl && !st.glTried && GLR) { st.glTried = true; try { st.gl = GLR.create({ width: st.W, height: st.H }); } catch (e) { st.gl = null; st.err = String(e && e.message || e).slice(0, 200); } }
      if (!st.gl) return;
      const pic = call(o.picture);
      let drew = false;
      try { drew = st.gl.draw(r, { picture: pic && pic.el ? pic.el : null, map: pic && pic.map ? pic.map : null, spectrum: call(o.spectrum), cover: call(o.cover), dt }); } catch (e) { st.err = String(e && e.message || e).slice(0, 200); }
      if (drew) { ctx.save(); ctx.globalAlpha = Math.min(1, k); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(st.gl.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); }
      st.ms += ((root.performance ? root.performance.now() : 0) - t0 - st.ms) * 0.1;
    }

    // THE LENS ON ANOTHER PAGE (js/v9/hand-ar-lens.js on phone-cam.html): that page has his picture and this one does not, so the
    // hole's place goes there over a BroadcastChannel (same origin, this PC only, no port): it bends his video under this page's hole.
    let chan = null, sharing = false;
    function share(r, W, H) {
      if (o.share !== true || !root.BroadcastChannel) return;
      const live = r.hole.on || !!r.hole.blast;
      if (!live && !sharing) return;
      try {
        if (!chan) chan = new root.BroadcastChannel('vt-handar-lens');
        chan.postMessage(live ? { v: 1, at: Date.now(), aspect: W / H, hole: { on: r.hole.on, k: r.hole.k, x: r.hole.x, y: r.hole.y, r: r.hole.r, blast: r.hole.blast } } : { v: 1, at: Date.now(), off: true });
      } catch (e) { /* no channel on this page */ }
      sharing = live;
    }
    const hc = {
      attach(cam) { if (!cam || !Array.isArray(cam.hooks)) return false; if (st.cam && st.cam !== cam) hc.detach(); if (!cam.hooks.includes(hook)) cam.hooks.push(hook); st.cam = cam; return true; },
      detach() {
        if (st.cam) { const i = st.cam.hooks.indexOf(hook); if (i >= 0) st.cam.hooks.splice(i, 1); }
        clearInteraction();chan?.close?.();chan=null;st.cam=st.map=null;
      },
      set(v) {
        const q=v||{};
        if(KEYS.some(k=>on[k]!== (q[k]===true)))clearInteraction();
        for(const k of KEYS)on[k]=q[k]===true;
        return Object.assign({},on);
      },
      hands, hook, wants: any,
      state: () => st.last,
      stats: () => ({ ms: st.ms, engineMs: st.engineMs, on: Object.assign({}, on), events: st.events.slice(-12), gl: st.gl ? st.gl.stats() : null, err: st.err }),
    };
    return hc;
  }
  return { create, KEYS };
});
