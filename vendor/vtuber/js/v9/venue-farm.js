// WILLOW FARM COMES ALIVE (Dec 24 evening, items 74 and 92): the farm band (three cows, a pig and a sheep, each with a real
// instrument) dances behind the host and an aurora hangs in the sky.
//
// Loaded for Willow Farm only (js/v9/world3d-host.js venue()). The animals are our own sculpts (scratch/farm/make.py: smooth
// shapes written as small skinned meshes in mask/v9/worlds3d/willow3d/*.bin). Everything is made before the room is
// shown, one piece a frame.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.RVVenueFarm = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const clamp = (x, a = 0, b = 1) => (x > a ? (x < b ? x : b) : a), mix = (a, b, k) => a + (b - a) * k, ss = (x, a, b) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const glide = (a, b, dt, tau) => a + (b - a) * (1 - Math.exp(-dt / tau)), PI = Math.PI, BONES = 13;
  // who, where on the farm (x right, y away, z = the height of the hay under the hooves, metres), turned to the middle,
  // size, which step; flip = mirrored, so the big instrument is on the side the viewer can see
  const BAND = [
    { id: 'cow-guitar', x: -1.86, y: 6.4, z: 0.95, yaw: 0.42, size: 1.32, step: 0, plays: 'strum' },
    { id: 'cow-bass', flip: true, x: -1.95, y: 9.6, z: 1.0, yaw: 0.2, size: 1.05, step: 1, plays: 'pluck' },
    { id: 'pig-accordion', x: 1.75, y: 9.4, z: 1.0, yaw: -0.2, size: 0.98, step: 2, plays: 'squeeze' },
    { id: 'cow-drum', x: 1.96, y: 6.6, z: 0.95, yaw: -0.36, size: 1.32, step: 3, plays: 'drum' },
    { id: 'sheep-banjo', x: -1.85, y: 13.4, z: 0.8, yaw: 0.2, size: 0.94, step: 1, plays: 'strum' },
  ];
  // ================================================================ 2. the dancing (pure): 13 bones as 3 rows of 4
  const J = { hips: [0, 0.92, 0], chest: [0, 1.10, 0], head: [0, 1.52, 0.02], ual: [-0.27, 1.36, 0], uar: [0.27, 1.36, 0], thl: [-0.17, 0.68, 0], thr: [0.17, 0.68, 0], shl: [-0.185, 0.37, 0.04], shr: [0.185, 0.37, 0.04], tail: [0, 0.80, -0.27] };
  const ELBOW = { strum: [[-0.42, 1.10, 0.12], [0.50, 1.17, 0.13]], pluck: [[-0.52, 1.26, 0.10], [0.36, 1.08, 0.20]], squeeze: [[-0.45, 1.08, 0.12], [0.45, 1.08, 0.12]], drum: [[-0.44, 1.18, 0.14], [0.44, 1.18, 0.14]] };
  const M = () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  /** out = parent * move(d) * turn about joint j by (rx, ry, rz) */
  function joint(out, par, j, rx, ry, rz, dx = 0, dy = 0, dz = 0) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const r = [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
    const t0 = j[0] + dx - (r[0] * j[0] + r[1] * j[1] + r[2] * j[2]), t1 = j[1] + dy - (r[3] * j[0] + r[4] * j[1] + r[5] * j[2]), t2 = j[2] + dz - (r[6] * j[0] + r[7] * j[1] + r[8] * j[2]);
    for (let i = 0; i < 3; i++) { const a = par[i * 4], b = par[i * 4 + 1], c = par[i * 4 + 2], d = par[i * 4 + 3]; out[i * 4] = a * r[0] + b * r[3] + c * r[6]; out[i * 4 + 1] = a * r[1] + b * r[4] + c * r[7]; out[i * 4 + 2] = a * r[2] + b * r[5] + c * r[8]; out[i * 4 + 3] = a * t0 + b * t1 + c * t2 + d; }
    return out;
  }
  const ID = M(), bones = Array.from({ length: BONES }, M);
  /** the pose at a moment of the music. beats runs on, E = how much they dance (0 a breath .. 1 all in), rows = BONES * 12 numbers */
  function pose(rows, who, beats, E, time, hop = 0) {
    const s = who.step, b = beats + (s & 1 ? 0.5 : 0) * 0, half = Math.sin(b * PI), full = Math.sin(b * PI * 2), dip = 0.5 - 0.5 * Math.cos(b * PI * 2), breath = Math.sin(time * 1.7 + s) * 0.5 + 0.5, dir = s & 1 ? -1 : 1;
    const two = Math.sin(b * PI / 2 + s), bend = E * (0.05 + 0.055 * dip), lift = E * Math.max(0, half * dir), lift2 = E * Math.max(0, -half * dir), side = 0.055 * E * half * dir;
    const [hips, chest, head, ual, fal, uar, far, thl, shl, thr, shr, inst, tail] = bones;
    joint(hips, ID, J.hips, 0.03 * E * full, 0.16 * E * two, 0.075 * E * half * dir, side, -bend + hop, 0);
    joint(chest, hips, J.chest, 0.05 * E * dip + 0.012 * breath, 0.14 * E * two, -0.11 * E * half * dir, 0, 0.004 * breath, 0);
    joint(head, chest, J.head, E * (0.17 * dip - 0.06) + 0.02 * breath, -0.18 * E * two + 0.05 * Math.sin(time * 0.5 + s * 2), 0.13 * E * half * dir);
    const swing8 = Math.sin(b * PI * 4), p = who.plays, el = ELBOW[p]; let la = [0, 0, 0], ra = [0, 0, 0], lf = [0, 0, 0], rf = [0, 0, 0];
    if (p === 'strum') { lf = [0.16 * E * swing8, 0, 0.10 * E * swing8]; rf = [0.03 * E * full, 0.05 * E * half, 0.05 * E * two]; }
    else if (p === 'pluck') { rf = [0.05 * E * full, 0.16 * E * full, 0.05 * E * swing8]; lf = [0.04 * E * half, 0, 0.07 * E * two]; }
    else if (p === 'squeeze') { const w = 0.5 + 0.5 * half; la = [0, 0, -0.05 * E * w]; ra = [0, 0, 0.05 * E * w]; }
    else { const l = Math.pow(Math.max(0, Math.sin(b * PI * 2)), 0.7), r = Math.pow(Math.max(0, -Math.sin(b * PI * 2)), 0.7); lf = [-0.62 * E * l, 0, 0]; rf = [-0.62 * E * r, 0, 0]; }
    joint(ual, chest, J.ual, ...la); joint(fal, ual, el[0], ...lf); joint(uar, chest, J.uar, ...ra); joint(far, uar, el[1], ...rf);
    joint(inst, chest, [0, 1.05, 0.3], 0, 0, 0.018 * E * half);
    // the feet: a bent knee takes up the dip, the free foot steps
    const knee = (l) => 0.62 * Math.sqrt(Math.max(0, bend)) + 0.75 * l;
    const kl = knee(lift), kr = knee(lift2); joint(thl, hips, J.thl, -kl, 0, -0.075 * E * half * dir - side * 1.2); joint(shl, thl, J.shl, kl * 1.85 - 0.25 * lift, 0, 0); joint(thr, hips, J.thr, -kr, 0, -0.075 * E * half * dir - side * 1.2); joint(shr, thr, J.shr, kr * 1.85 - 0.25 * lift2, 0, 0);
    joint(tail, hips, J.tail, 0.10 * E * full, 0.45 * (0.25 + E) * Math.sin(b * PI + 0.7), 0.25 * Math.sin(time * 1.9 + s));
    for (let i = 0; i < BONES; i++) for (let k = 0; k < 12; k++) rows[i * 12 + k] = bones[i][k];
    return rows;
  }

  /** one of the sculpted meshes: { positions, normals, colors, skin, indices } */
  function read(buffer) {
    const v = new DataView(buffer), n = v.getUint32(4, true), m = v.getUint32(8, true);
    if (v.getUint32(0, true) !== 0x31465652 || !n || buffer.byteLength !== 12 + n * 20 + m * 2) throw new Error('not a farm model');
    let o = 12; const P = new Int16Array(buffer, o, n * 4); o += n * 8; const N = new Int8Array(buffer, o, n * 4); o += n * 4; const C = new Uint8Array(buffer, o, n * 4); o += n * 4; const S = new Uint8Array(buffer, o, n * 4); o += n * 4;
    const I = new Uint16Array(buffer, o, m), out = { count: n, positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), colors: new Float32Array(n * 4), skin: new Float32Array(n * 4), indices: I };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { out.positions[i * 3 + k] = P[i * 4 + k] / 10000; out.normals[i * 3 + k] = N[i * 4 + k] / 127; }
      for (let k = 0; k < 4; k++) out.colors[i * 4 + k] = C[i * 4 + k] / 255;
      out.skin[i * 4] = S[i * 4]; out.skin[i * 4 + 1] = S[i * 4 + 1]; out.skin[i * 4 + 2] = S[i * 4 + 2] / 255; out.skin[i * 4 + 3] = S[i * 4 + 3] / 255;
    }
    return out;
  }

  const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  // ================================================================ 3. the drawing (Babylon, on the room's own camera)
  function create(k) {
    const { B, ctx, shader, obj, lens, space, four, vector, api, view, halfW, halfH } = k, rows = BAND.map(() => new Array(BONES * 12).fill(0)), geo = {}, crew = [];
    const X = lens([1, 0, 0]), Y = lens([0, 0, 1]), Z = lens([0, -1, 0]);      // the model's right, up and toward the camera
    let ready = false, lastT = -1, E = 0, bales = null, dead = false, hopAt = -9, clock = 0, auroraK = 0.3, lastDrop = 0;
    const noise = `float h3(vec2 p){vec3 c=fract(p.xyx*vec3(.1031,.103,.0973));c+=dot(c,c.yxz+33.33);return fract((c.x+c.y)*c.z);}
float n3(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h3(i),h3(i+vec2(1.,0.)),f.x),mix(h3(i+vec2(0.,1.)),h3(i+vec2(1.)),f.x),f.y);}`;
    const bandVS = `precision highp float;
attribute vec3 position;attribute vec3 normal;attribute vec4 color;attribute vec4 skin;
uniform vec4 bones[39];uniform vec3 anchor;uniform vec3 right;uniform vec3 up;uniform vec3 front;
varying vec3 vP;varying vec3 vN;varying vec4 vC;varying vec3 vL;varying float vA;
${view}
vec3 turn(int b,vec4 p){return vec3(dot(bones[b],p),dot(bones[b+1],p),dot(bones[b+2],p));}
void main(){int a=int(skin.x+.5)*3,b=int(skin.y+.5)*3;vec4 p=vec4(position,1.),n=vec4(normal,0.);
 vec3 q=mix(turn(b,p),turn(a,p),skin.z),m=mix(turn(b,n),turn(a,n),skin.z);mat3 f=mat3(right,up,front);
 vP=anchor+f*q;vN=f*m;vC=color;vL=position;vA=skin.w;gl_Position=project(vP);}`;
    const bandFS = `precision highp float;
varying vec3 vP;varying vec3 vN;varying vec4 vC;varying vec3 vL;varying float vA;
uniform vec4 light;uniform vec3 stageA;uniform vec3 stageB;
${noise}
void main(){
 vec3 n=normalize(vN),v=normalize(-vP),albedo=vC.rgb*vC.rgb;float gloss=vC.a,cool=light.x,beat=light.y,E=light.z;
 float fur=(1.-smoothstep(.15,.3,gloss))*(n3(vL.xy*vec2(150.,60.)+vL.z*70.)-.5);n=normalize(n+vec3(fur*.16,fur*.10,0.));
 vec3 key=normalize(vec3(-.70,.42,-.48)),moon=normalize(vec3(.74,.55,.30)),r=reflect(-v,n);
 float d=max(0.,dot(n,key)*.82+.18),m=max(0.,dot(n,moon)),rim=pow(1.-max(0.,dot(n,v)),2.6);
 vec3 warm=mix(vec3(1.30,.92,.62),vec3(1.25,.62,.27),cool),sky=mix(vec3(.62,.50,.52),vec3(.16,.23,.42),cool),ground=mix(vec3(.34,.22,.12),vec3(.10,.065,.05),cool);
 vec3 c=albedo*(warm*d*d*1.05+mix(ground,sky,n.y*.5+.5)*.78+stageA*max(0.,dot(n,normalize(vec3(-.4,.5,.76))))*.55+stageB*m*.8);
 c+=albedo*vec3(.9,.32,.18)*.10*pow(max(0.,1.-abs(dot(n,key))),3.);
 c+=(stageA*max(0.,-n.x)+stageB*max(0.,n.x))*rim*(.35+.65*beat*E)+mix(vec3(.55,.40,.30),vec3(.18,.26,.42),cool)*rim*.30;
 float s=pow(max(0.,dot(r,key)),mix(9.,90.,gloss))*gloss+.55*pow(max(0.,dot(r,moon)),mix(12.,120.,gloss))*gloss;c+=s*mix(vec3(1.,.86,.66),vec3(1.,.74,.45),cool)*1.5+gloss*gloss*.10*mix(vec3(.6,.5,.45),vec3(.2,.28,.42),cool)*max(0.,r.y);
 c*=mix(.30,1.,vA);c=mix(c,mix(vec3(.42,.24,.15),vec3(.022,.026,.045),cool),clamp((vP.z-7.)*.018,0.,.30));
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.55)*.72);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.4545)),1.);}`;
    const skyVS = `precision highp float;
attribute vec3 position;uniform vec4 wind;varying vec3 vS;
${view}
void main(){float u=position.x,v=position.y,i=position.z,t=wind.x;
 float x=u*1.16-.58+.055*sin(u*7.+t*.21+i*2.)+.02*sin(u*19.-t*.33+i),low=.345-.055*i+.040*sin(u*5.2+t*.17+i*1.7)+.016*sin(u*13.-t*.29);
 float y=low-v*(.25+.05*sin(u*8.+t*.13+i));float d=300.+i*20.;
 vS=vec3(u,v,i);gl_Position=project(vec3(x*2.*${halfW.toFixed(5)}*d,(.5-y)*2.*${halfH.toFixed(5)}*d,d));}`;
    const skyFS = `precision highp float;
varying vec3 vS;uniform vec4 wind;
${noise}
void main(){float u=vS.x,v=vS.y,i=vS.z,t=wind.x;
 float fold=n3(vec2(u*9.+t*.11+i*3.,t*.05)),ray=n3(vec2(u*62.+t*.35+i*9.,v*1.4))*.55+n3(vec2(u*150.-t*.5,v*2.+i))*.45;
 float foot=smoothstep(0.,.055,v)*exp(-v*(2.4+1.6*fold)),wave=.62+.38*sin(u*10.-t*.8+i*2.+wind.z*3.);
 vec3 c=mix(vec3(.10,1.,.42),vec3(.12,.72,.92),smoothstep(.10,.42,v));c=mix(c,vec3(.62,.16,.95),smoothstep(.30,.85,v+.2*fold));c=mix(c,vec3(1.,.20,.42),.45*smoothstep(.0,.06,.06-v));
 float a=foot*(.30+1.05*ray*ray)*(.35+.85*fold)*wave*wind.y*smoothstep(0.,.07,u)*(1.-smoothstep(.93,1.,u));gl_FragColor=vec4(c,clamp(a,0.,1.));}`;
    const shadeFS = `precision highp float;varying vec2 vQ;uniform vec4 light;void main(){float d=dot(vQ,vQ);gl_FragColor=vec4(0.,0.,0.,.62*pow(max(0.,1.-d),1.6)*light.w);}`;
    const shadeVS = `precision highp float;attribute vec3 position;attribute vec2 uv;varying vec2 vQ;
${view}
void main(){vQ=uv;gl_Position=project(position);}`;

    // the sky
    const sky = shader('Aurora', skyVS, skyFS, ['position'], ['wind'], [], true), skyMesh = obj('Aurora', sky);
    { const p = [], ix = [], n = 96, m = 5; for (let i = 0; i < 3; i++) for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { p.push(a / n, b / m, i); if (a < n && b < m) { const o = i * (n + 1) * (m + 1) + a * (m + 1) + b; ix.push(o, o + 1, o + m + 1, o + 1, o + m + 2, o + m + 1); } } skyMesh.setVerticesData('position', new Float32Array(p), false, 3); skyMesh.setIndices(new Uint16Array(ix)); skyMesh.alphaIndex = 0; }
    // soft shade under the dancers
    const shade = shader('Dancers shade', shadeVS, shadeFS, ['position', 'uv'], ['light'], [], true), under = obj('Dancers shade', shade); shade.alphaMode = B.Engine.ALPHA_COMBINE; under.alphaIndex = 0;
    { const p = [], uv = [], ix = []; BAND.forEach((w, i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = space([w.x + a * 0.62 * w.size, w.y + b * 0.5 * w.size, (w.z || 0) + 0.03]), z = (q[2] - 0.42) / q[2]; p.push(q[0] * z, q[1] * z, q[2] * z); uv.push(a, b); } ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }); under.setVerticesData('position', new Float32Array(p), false, 3); under.setVerticesData('uv', new Float32Array(uv), false, 2); under.setIndices(new Uint16Array(ix)); }
    const bandMat = (name) => { const m = shader(name, bandVS, bandFS, ['position', 'normal', 'color', 'skin'], ['bones', 'anchor', 'right', 'up', 'front', 'light', 'stageA', 'stageB']); return m; };
    // the hay they stand on: two tiers of tied bales each
    const hay = { positions: [], normals: [], colors: [], skin: [], indices: [] }, still = []; for (let i = 0; i < BONES; i++) still.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);
    function bale(cx, cy, cz, hx, hy, hz, turn, seed) {
      const c = Math.cos(turn), s = Math.sin(turn), N = 6;
      for (let f = 0; f < 6; f++) { const ax = f >> 1, g = f & 1 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3, h = [hx, hy, hz], o = hay.positions.length / 3;
        for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { const p = [0, 0, 0], n = [0, 0, 0], U = a / N * 2 - 1, W = b / N * 2 - 1, e = Math.pow(Math.max(Math.abs(U), Math.abs(W)), 8); p[ax] = g * (h[ax] - 0.028 * e + 0.016 * (rnd(a + b * 7 + f * 49, seed) - 0.5)); p[u] = U * (h[u] - 0.01 * e); p[v] = W * (h[v] - 0.01 * e); n[ax] = g; n[u] = U * e * 0.8; n[v] = W * e * 0.8;
          const L = Math.hypot(...n), rope = Math.abs(Math.abs(p[0]) - hx * 0.45) < hx * 0.1 && ax !== 0, t = 0.78 + 0.3 * rnd(a * 3 + b + f, seed + 2), shade = clamp(0.42 + 0.58 * (p[1] / hy * 0.5 + 0.5));
          hay.positions.push(cx + p[0] * c + p[2] * s, cy + p[1], cz - p[0] * s + p[2] * c); hay.normals.push((n[0] * c + n[2] * s) / L, n[1] / L, (-n[0] * s + n[2] * c) / L);
          hay.colors.push(...(rope ? [0.45, 0.13, 0.08] : [0.90 * t, 0.68 * t, 0.30 * t]), 0.08); hay.skin.push(0, 0, 1, shade);
          if (a < N && b < N) { const i = o + a * (N + 1) + b; hay.indices.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); } } }
    }
    BAND.forEach((w, i) => { const t = w.z / 2, W = 0.6 * w.size; for (let l = 0; l < 2; l++) for (const g of l ? [0] : [-1, 1]) bale(w.x + g * W * 0.52, t * (l + 0.5), -w.y + (l ? 0 : 0.02), l ? W : W * 0.51, t / 2, 0.5 * w.size, (rnd(i, l + g + 5) - 0.5) * 0.12 - w.yaw * 0.4 * (l ? -1 : -1), i * 5 + l); });
    const breathe = () => new Promise((r) => (root.requestAnimationFrame && root.document?.visibilityState !== 'hidden' ? root.requestAnimationFrame(() => r()) : setTimeout(r, 0)));
    function mount(name, g, who, rowsOf) {
      const mat = bandMat(name), o = obj(name, mat); o.setVerticesData('position', g.positions, false, 3); o.setVerticesData('normal', g.normals, false, 3); o.setVerticesData('color', g.colors, false, 4); o.setVerticesData('skin', g.skin, false, 4); o.setIndices(g.indices);
      const c = Math.cos(who.yaw), s = Math.sin(who.yaw), mixv = (a, b, x, y) => [0, 1, 2].map((i) => a[i] * x + b[i] * y);
      const set = (at, R, U, F, size) => { vector(mat, 'anchor', at); vector(mat, 'right', R.map((x) => x * size)); vector(mat, 'up', U.map((x) => x * size)); vector(mat, 'front', F.map((x) => x * size)); };
      set(space([who.x, who.y, who.z || 0]), mixv(X, Z, c, -s).map((v) => (who.flip ? -v : v)), Y, mixv(X, Z, s, c), who.size); mat.setArray4('bones', rowsOf); four(mat, 'light', 0.5, 0, 0, 1); vector(mat, 'stageA', [1, 0.5, 0.2]); vector(mat, 'stageB', [0.3, 0.3, 1]);
      return { mat, o, set, who };
    }
    async function load() {
      for (let i = 0; i < BAND.length; i++) {
        const w = BAND[i], r = await fetch(ctx.assetBase + w.id + '.bin'); if (!r.ok) throw new Error('Missing farm model ' + w.id);
        const b = await r.arrayBuffer(); if (dead) return; await breathe(); if (dead) return;
        geo[w.id] = read(b); pose(rows[i], w, 0, 0, 0); await breathe(); if (dead) return;
        crew.push(mount(w.id, geo[w.id], w, rows[i])); await breathe(); if (dead) return;
      }
      const stack = mount('Hay', { positions: new Float32Array(hay.positions), normals: new Float32Array(hay.normals), colors: new Float32Array(hay.colors), skin: new Float32Array(hay.skin), indices: new Uint16Array(hay.indices) }, { x: 0, y: 0, z: 0, yaw: 0, size: 1 }, still); stack.hay = true; bales = stack;
      await breathe(); if (dead) return;
      ready = true;
    }
    const tintA = [1, 0.3, 0.1], tintB = [0.3, 0.2, 1], TINTS = [[1, 0.30, 0.10], [0.16, 0.75, 1], [1, 0.10, 0.30], [0.50, 0.18, 1], [0.12, 1, 0.42]];
    function draw(q) {
      const dt = lastT < 0 ? 1 / 60 : clamp(q.time - lastT, 0, 0.1); lastT = q.time; clock += dt;
      const music = q.live > 0.25, drop = q.age < 0.25 && q.age < lastDrop; lastDrop = q.age; if (drop) hopAt = clock;
      const cool = q.cool;
      E = glide(E, music ? clamp(0.42 + 0.55 * q.intensity + 0.25 * q.peak) : 0.06, dt, 0.5);
      const hop = clock - hopAt < 0.62 ? 0.16 * Math.sin((clock - hopAt) / 0.62 * PI) : 0, ci = Math.floor(q.swing / 16);
      for (let i = 0; i < 3; i++) { tintA[i] = glide(tintA[i], TINTS[((ci % 5) + 5) % 5][i], dt, 0.7); tintB[i] = glide(tintB[i], TINTS[(((ci + 2) % 5) + 5) % 5][i], dt, 0.7); }
      const beat = q.accent, A = (0.10 + 0.75 * E * (0.55 + 0.45 * beat));
      for (let i = 0; i < crew.length; i++) {
        const c = crew[i]; pose(rows[i], c.who, q.swing, E, clock, hop * (i % 2 ? 1 : 0.8)); c.mat.setArray4('bones', rows[i]); four(c.mat, 'light', cool, beat, E, 1);
        vector(c.mat, 'stageA', tintA.map((x) => x * A)); vector(c.mat, 'stageB', tintB.map((x) => x * A));
      }
      if (bales) { four(bales.mat, 'light', cool, beat, E, 1); vector(bales.mat, 'stageA', tintA.map((x) => x * A)); vector(bales.mat, 'stageB', tintB.map((x) => x * A)); }
      four(shade, 'light', 0, 0, 0, 1);
      // the sky answers the music, and is never quite gone
      auroraK = glide(auroraK, clamp(0.16 + 0.34 * q.cool + (music ? 0.24 + 0.38 * q.intensity + 0.25 * q.peak : 0)), dt, 0.9); four(sky, 'wind', clock, auroraK * q.veil, q.accent, 0);
    }
    return { load, draw, status: () => ({ ready, dancers: crew.length }), dispose() { dead = true; crew.length = 0; for (const n in geo) delete geo[n]; } };
  }
  return { create, pose, read, BAND, BONES };
});
