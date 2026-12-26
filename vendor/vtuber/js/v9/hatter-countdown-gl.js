// HATTER COUNTDOWN, the tubes (js/v9/hatter-countdown.js is the brain): a WebGL2 layer over the Mask's canvas.
// Six glass tubes run in from beyond the frame and plug into brass collars on the Mad Hatter. Each tube is a lit glass
// cylinder (a smoky shell, a fresnel rim, a hard key highlight and a soft one, the fluid's light caught in the wall) with
// glowing fluid inside: flow noise streaming toward the mask, bubbles riding it, and pulses (a bright head with a comet
// tail) racing in. Outside each tube a soft halo of the fluid's light. A pulse landing flares its collar. Behind the tubes:
// a faint crimson floor haze and a halo round the head that grows with the wake; at the zero a shock ring, light rays and
// one flash, while the tubes are thrown off. Premultiplied alpha: the halos ADD light (alpha 0) over the Mask's picture.
//   const L = VTHatterTubes.create(canvas, { width, height })
//   L.draw(f, geo)     f = VTHatterCountdown's step; geo = { sockets: [[x, y] x 6] (picture pixels), head: [x, y], r (px), t }
//   L.pointAt(i, s)    a tube's centre at s (0 = beyond the frame, 1 = the socket), picture pixels (for the names riding it)
//   L.clear(); L.stats() -> { gpuMs, drawMs, tubes }
// Budget (TITAN X, 1080 x 1920): about 1 ms of GPU for this layer (measured by the render tool, EXT timer query).
(function (root) {
  'use strict';
  const HC = root.VTHatterCountdown;
  if (!HC) return;
  const NT = HC.TUBES, SEG = 84, GLOW = 2.7, NP = 8, FL = 7;
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aP; layout(location=1) in vec4 aA; layout(location=2) in vec2 aN;
  uniform vec2 uRes;
  out float vS, vV, vT, vK, vL, vW; out vec2 vN;
  void main() {
    vS = aA.x; vV = aA.y; vT = aA.z; vK = aA.w >= 1000.0 ? 1.0 : 0.0; vL = vK > 0.5 ? aA.w - 1000.0 : aA.w; vW = aN.y; vN = vec2(cos(aN.x), sin(aN.x));
    gl_Position = vec4(aP.x / uRes.x * 2.0 - 1.0, 1.0 - aP.y / uRes.y * 2.0, 0.0, 1.0);
  }`;
  const COMMON = `
  float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  uniform float uHue;
  // the fluid's colour by its heat: deep crimson -> crimson -> hot orange -> white hot (the rave hue: acid lime -> gold)
  vec3 ramp(float I) {
    vec3 a = vec3(0.22, 0.008, 0.016), b = vec3(1.15, 0.07, 0.05), c = vec3(1.95, 0.58, 0.08), d = vec3(2.3, 1.75, 1.15);
    vec3 col = mix(a, b, smoothstep(0.0, 0.5, I)); col = mix(col, c, smoothstep(0.42, 1.25, I)); col = mix(col, d, smoothstep(1.3, 2.7, I));
    if (uHue > 0.5) col = vec3(col.g * 0.9 + col.r * 0.25, col.r, col.b * 0.6);
    return col;
  }`;
  const FS = `#version 300 es
  precision highp float;
  in float vS, vV, vT, vK, vL, vW; in vec2 vN;
  uniform float uTime, uLife, uFlow, uGlow, uAlpha, uGrey;
  uniform vec4 uP[${NT * NP}]; uniform float uF[${FL}];
  out vec4 o;
  ` + COMMON + `
  void main() {
    int ti = int(vT + 0.5);
    float flash = uF[ti];
    // ---------------- a collar (brass + chrome) where a tube plugs in, and its flare
    if (vK > 0.5) {
      vec2 q = vec2(vS, vV); float r = length(q) * 2.8;
      if (r > 1.0) { float g = exp(-(r - 1.0) * 1.35) * (0.15 + 0.9 * flash) + exp(-(r - 1.0) * 0.45) * 0.25 * max(flash - 0.6, 0.0);
        float star = pow(max(1.0 - abs(q.x * q.y) * 60.0, 0.0), 3.0) * max(flash - 0.3, 0.0) * 0.8;
        float soft = 1.0 - smoothstep(0.45, 1.0, length(q));      // gone before its square ends
        o = vec4(ramp(0.9 + 0.5 * flash) * (g + star) * soft * 0.55 * uGlow * uAlpha, 0.0); return; }
      float ang = atan(q.y, q.x);
      vec3 col; float a = 1.0;
      if (r > 0.56) {      // the collar: a brass band with a chrome lip, lit from up-left
        float band = smoothstep(0.56, 0.62, r) * (1.0 - smoothstep(0.94, 1.0, r));
        float lit = 0.5 + 0.5 * cos(ang + 2.3), lip = exp(-pow((r - 0.86) / 0.05, 2.0));
        col = mix(vec3(0.30, 0.17, 0.06), vec3(1.25, 0.86, 0.42), pow(lit, 1.6)) * (0.55 + 0.45 * band) + vec3(1.2, 1.15, 1.1) * lip * pow(lit, 4.0) * 0.9;
        col += vec3(0.08, 0.05, 0.04) * (0.5 + 0.5 * sin(ang * 18.0));      // knurling
        a = smoothstep(1.0, 0.95, r);
      } else {      // the throat: the fluid going in, hot when a pulse lands
        float I = 0.15 + 0.6 * uLife + 1.4 * flash;
        col = ramp(I) * (0.7 + 0.6 * (1.0 - r / 0.56)) + vec3(0.03, 0.01, 0.01);
      }
      col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), uGrey * 0.6);
      o = vec4(col * a, a) * uAlpha; return;
    }
    float av = abs(vV), x = vS * vL / 90.0, fl = x - uTime * uFlow * 1.6;
    // the pulses: a hot head with a comet's tail behind it
    float P = 0.0;
    for (int k = 0; k < ${NP}; k++) { vec4 q = uP[ti * ${NP} + k]; if (q.w < 0.5) continue; float ds = (vS - q.x) * vL / 46.0;
      P += q.y * (exp(-ds * ds * 2.6) * 2.4 + 0.75 * (ds < 0.0 ? exp(ds * 0.55) : exp(-ds * ds * 2.6))); }
    float near = smoothstep(0.86, 1.0, vS);
    float n1 = vn(vec2(fl * 1.15, vV * 1.7 + vT * 7.3)), n2 = vn(vec2(fl * 2.9 + 3.1, vV * 3.6 - uTime * 0.45 + vT));
    float dens = 0.35 + 0.65 * (0.62 * n1 + 0.38 * n2);
    float base = 0.09 + 0.62 * uLife;
    float axis = base * (0.6 + 0.5 * dens) + P + flash * near * 1.4;
    if (av > 1.0) {      // the halo: the fluid's light round the tube (added, alpha 0)
      float g = exp(-(av - 1.0) * 1.7) * (1.0 - smoothstep(${(GLOW - 0.35).toFixed(2)}, ${GLOW.toFixed(2)}, av));
      vec3 c = ramp(axis) * g * (0.06 + 0.42 * min(axis, 2.2)) * uGlow;
      o = vec4(c * uAlpha * (1.0 - 0.5 * uGrey), 0.0); return;
    }
    // ---------------- the tube: a glass cylinder (N from the cross-section), fluid inside
    float z = sqrt(max(1.0 - av * av, 0.0));
    vec3 N = normalize(vec3(vN * vV, z)), L = normalize(vec3(-0.55, -0.75, 0.62)), V = vec3(0.0, 0.0, 1.0), H = normalize(L + V);
    float nh = max(dot(N, H), 0.0), spec = pow(nh, 90.0) * 2.0 + pow(nh, 10.0) * 0.12;
    float fres = pow(1.0 - z, 2.4);
    // a second, cooler strip light from the lower right: the rim on the other side of the tube
    vec3 L2 = normalize(vec3(0.7, 0.55, 0.45)); float rim2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 40.0) * 0.55;
    const float RF = 0.78;
    vec3 col; float a;
    vec3 glassC = vec3(0.045, 0.040, 0.040) + vec3(0.60, 0.57, 0.56) * fres * 0.55;
    if (av < RF) {
      float vv = av / RF, th = sqrt(1.0 - vv * vv);
      // refraction (ish): the fluid seen through the curved wall is squeezed toward the axis, so its streaks bend near the walls
      float bend = vV / RF * (1.0 + 0.35 * vv * vv);
      float I = axis * (0.55 + 0.55 * th) * (0.85 + 0.3 * vn(vec2(fl * 4.0, bend * 2.0 + 9.0)));
      col = ramp(I) * (0.55 + 0.55 * th);
      // the bubbles: one per cell along the tube (some cells empty; more of them as it wakes), riding the flow
      float bx = fl * 2.3, ci = floor(bx), hx = h11(ci + vT * 13.1), hy = h11(ci * 1.71 + 4.0 + vT), hz = h11(ci * 3.3 + vT * 5.0);
      if (hz < 0.22 + 0.5 * uLife) {
        float px = (fract(bx) - (0.2 + 0.6 * hx)) * (90.0 / 2.3), py = (bend - (hy - 0.5) * 1.1) * vW * RF, br = 2.5 + 4.5 * h11(ci * 7.7 + vT);
        float d = length(vec2(px, py));
        float ring = smoothstep(br + 1.0, br, d) * smoothstep(br - 2.2, br - 0.6, d), core = smoothstep(br, br - 1.5, d);
        vec2 hl = vec2(px + br * 0.35, py + br * 0.35); float glint = smoothstep(br * 0.35, 0.0, length(hl));
        col = col * (1.0 - 0.35 * core) + vec3(1.3, 0.95, 0.7) * (ring * 0.65 + glint * 0.9) * (0.35 + 0.65 * max(uLife, 0.3));
      }
      col *= 0.5 + 0.5 * smoothstep(1.0, 0.72, vv);      // the meniscus darkens at the wall
      col = col * (1.0 - 0.2 * fres) + glassC * 0.35;
      a = 0.95;
    } else {
      col = glassC + ramp(axis) * 0.32 * smoothstep(1.0, RF, av);      // the fluid's light caught in the glass wall
      a = 0.30 + 0.62 * fres;
    }
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.92, 0.9), uGrey);
    vec3 hi = vec3(1.0, 0.96, 0.92) * spec + vec3(0.85, 0.80, 0.82) * rim2;
    o = vec4(col * a + hi, max(a, min(1.0, spec))) * uAlpha;
  }`;
  // the backdrop pass: a crimson floor haze and a halo round the head (with the wake), the zero's shock ring, rays and flash
  const FX_VS = `#version 300 es
  precision highp float; out vec2 vP; uniform vec2 uRes;
  void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vP = vec2(p.x, 1.0 - p.y) * uRes * vec2(1.0, 1.0); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const FX_FS = `#version 300 es
  precision highp float;
  in vec2 vP; uniform vec2 uRes, uHead; uniform float uR, uLife, uTime, uShock, uFlash, uAlpha, uVoid, uGlow;
  out vec4 o;
  ` + COMMON + `
  void main() {
    vec2 p = vP; float W = uRes.x;
    vec2 d = p - uHead; float dist = length(d), ang = atan(d.y, d.x);
    vec3 col = vec3(0.0);
    // the halo behind / round the head: grows and breathes with the wake (outside the head only: never washes the face)
    float out1 = smoothstep(uR * 0.85, uR * 1.35, dist);
    col += ramp(0.35 + 0.5 * uLife) * out1 * exp(-(dist - uR) / (W * (0.10 + 0.12 * uLife))) * (0.05 + 0.22 * uLife) * uGlow * (0.85 + 0.15 * sin(uTime * 1.3));
    // the floor haze: a slow crimson fog rising off the bottom of the frame
    float fy = p.y / uRes.y, fog = smoothstep(0.62, 1.0, fy) * (0.55 + 0.45 * vn(vec2(p.x / W * 3.0 + uTime * 0.05, fy * 4.0 - uTime * 0.12)));
    col += ramp(0.3 + 0.3 * uLife) * fog * (0.05 + 0.10 * uLife);
    col *= 1.0 - uVoid;
    // the zero: a shock ring off the head, light rays, one flash
    if (uShock >= 0.0) {
      float r0 = uR * 0.9 + uShock * W * 1.5, wdt = 14.0 + 70.0 * uShock, k = 1.0 - uShock / 1.4;
      float ring = exp(-pow((dist - r0) / wdt, 2.0)) * k * k;
      float ray = pow(vn(vec2(ang * 22.0, uShock * 2.0)), 5.0) * exp(-max(dist - uR, 0.0) / (W * (0.25 + 0.6 * uShock))) * k;
      col += ramp(1.6 + 0.8 * k) * (ring * 1.3 + ray * 1.6 * smoothstep(uR * 0.8, uR * 1.2, dist));
    }
    col += vec3(1.25, 0.42, 0.30) * uFlash * 0.42;
    o = vec4(col * uAlpha, 0.0);
  }`;

  function create(canvas, { width = 1080, height = 1920 } = {}) {
    canvas.width = width; canvas.height = height;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2 for the tubes');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('tubes shader: ' + gl.getShaderInfoLog(s)); return s; };
    const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('tubes link: ' + gl.getProgramInfoLog(p)); const U = {}; return { p, u: (n) => (n in U ? U[n] : (U[n] = gl.getUniformLocation(p, n))) }; };
    const P = prog(VS, FS), FX = prog(FX_VS, FX_FS);
    // the strip: per tube (SEG + 1) x 2 vertices, then a quad per collar. 8 floats a vertex: x, y | s, v, tube, len (| 1000 + . for a collar) | normal angle, half width
    const NV = NT * (SEG + 1) * 2 + NT * 4, FPV = 8, data = new Float32Array(NV * FPV);
    const idx = [];
    for (let i = 0; i < NT; i++) { const o = i * (SEG + 1) * 2; for (let j = 0; j < SEG; j++) { const a = o + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const sOff = NT * (SEG + 1) * 2; for (let i = 0; i < NT; i++) { const a = sOff + i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, FPV * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, FPV * 4, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, FPV * 4, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const NI = idx.length, fxVao = gl.createVertexArray();
    const tq = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), q: [], avg: null, samples: [] };
    const S = { specs: [], pt: [0, 0, 0, 0], t: 0, writhe: 0, sag: 0, detach: 0, head: [width / 2, height * 0.42], drawMs: 0, pU: new Float32Array(NT * NP * 4), fU: new Float32Array(FL), lost: false };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; }, false);
    const W = width, H = height, k = W / 1080;
    // where each tube comes in from (beyond the frame), as parts of the picture: left / right high, mid, low corners
    const EDGE = [[-0.07, 0.30], [1.07, 0.28], [-0.08, 0.60], [1.08, 0.58], [0.08, 1.05], [0.93, 1.06]];
    function layout(geo) {
      const sk = geo && Array.isArray(geo.sockets) && geo.sockets.length >= NT ? geo.sockets : null, hd = geo && geo.head ? geo.head : [W / 2, H * 0.42], r = geo && geo.r > 0 ? geo.r : W * 0.3;
      S.head = hd; S.r = r;
      const specs = [];
      for (let i = 0; i < NT; i++) {
        const a = [EDGE[i][0] * W, EDGE[i][1] * H], b = sk ? [sk[i][0], sk[i][1]] : [hd[0] + (i % 2 ? 1 : -1) * r * 0.8, hd[1] + (Math.floor(i / 2) - 1) * r * 0.5];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = b[0] - hd[0], oy = b[1] - hd[1], ol = Math.hypot(ox, oy) || 1;
        const inx = a[0] < W / 2 ? 1 : -1;
        const c1 = [a[0] + inx * 0.42 * L, a[1] + (i >= 4 ? -0.30 : 0.10) * L];
        const c2 = [b[0] + ox / ol * 0.36 * L, b[1] + oy / ol * 0.36 * L];
        specs.push({ a, b, c1, c2, ph: i * 1.7 + 0.4, amp: W * (0.017 + 0.006 * ((i * 7) % 3)), L });
      }
      S.specs = specs;
    }
    /** a tube's centre at s, as drawn this frame (the wiggle, the sag, thrown off at the zero) */
    function pointAt(i, s, out) {
      const sp = S.specs[i]; if (!sp) return null;
      const o = HC.tubePath(sp, s, S.t, S.writhe, S.sag, out || S.pt);
      if (S.detach > 0) { const dx = o[0] - S.head[0], dy = o[1] - S.head[1], dl = Math.hypot(dx, dy) || 1, k2 = S.detach * S.detach * W * 0.9 * (0.4 + 0.6 * s); o[0] += dx / dl * k2; o[1] += dy / dl * k2 + S.detach * W * 0.25 * Math.sin(s * 3.1); }
      return o;
    }
    function build(f) {
      const p = [0, 0, 0, 0];
      let n = 0;
      for (let i = 0; i < NT; i++) {
        const sp = S.specs[i], len = sp.L * 1.15;
        for (let j = 0; j <= SEG; j++) {
          const s = j / SEG; pointAt(i, s, p);
          const hw = k * (24 - 8 * s) * (1 + 0.10 * f.surge * Math.sin(s * 9 - S.t * 6)), nx = -p[3], ny = p[2], ang = Math.atan2(ny, nx);
          for (const side of [-1, 1]) { const v = side * GLOW; data[n++] = p[0] + nx * hw * v; data[n++] = p[1] + ny * hw * v; data[n++] = s; data[n++] = v; data[n++] = i; data[n++] = len; data[n++] = ang; data[n++] = hw; }
        }
      }
      for (let i = 0; i < NT; i++) {      // the collars, at the socket, a little bigger than the tube
        pointAt(i, 1, p); const Q = k * 19 * 1.25 * 2.8, sc = 1 + 0.12 * Math.min(1, f.flash[i] || 0);
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { data[n++] = p[0] + u * Q * sc; data[n++] = p[1] + v * Q * sc; data[n++] = u; data[n++] = v; data[n++] = i; data[n++] = 1000; data[n++] = 0; data[n++] = Q; }
      }
    }
    function draw(f, geo) {
      if (S.lost || gl.isContextLost()) return false;
      const c0 = typeof performance !== 'undefined' ? performance.now() : 0;
      layout(geo); S.t = geo && Number.isFinite(geo.t) ? geo.t : S.t + 1 / 30; S.writhe = f.writhe; S.sag = f.sag; S.detach = f.sting ? f.sting.detach : 0;
      const alphaT = 1 - S.detach, grey = Math.max(0, 1 - f.colour * 1.6) * 0.75;
      let qy = null; if (tq.ext && tq.q.length < 4) { qy = gl.createQuery(); gl.beginQuery(tq.ext.TIME_ELAPSED_EXT, qy); }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // the backdrop pass (only when it has something to add: always while the countdown runs, the sting's ring and flash)
      const fxOn = f.voidK < 1 || (f.sting && f.sting.shock >= 0) || (f.sting && f.sting.flash > 0.01);
      if (fxOn) {
        gl.useProgram(FX.p); gl.bindVertexArray(fxVao);
        gl.uniform2f(FX.u('uRes'), W, H); gl.uniform2f(FX.u('uHead'), S.head[0], S.head[1]); gl.uniform1f(FX.u('uR'), S.r);
        gl.uniform1f(FX.u('uLife'), f.life); gl.uniform1f(FX.u('uTime'), S.t); gl.uniform1f(FX.u('uShock'), f.sting && f.sting.shock >= 0 ? f.sting.shock : -1);
        gl.uniform1f(FX.u('uFlash'), f.sting ? f.sting.flash : 0); gl.uniform1f(FX.u('uAlpha'), 1); gl.uniform1f(FX.u('uVoid'), f.voidK); gl.uniform1f(FX.u('uGlow'), Math.min(2, f.glow)); gl.uniform1f(FX.u('uHue'), S.hue || 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (alphaT > 0.003) {
        build(f);
        gl.useProgram(P.p); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        // the pulses, up to 8 a tube (the newest), and each collar's flash
        S.pU.fill(0); const cnt = new Array(NT).fill(0);
        for (let j = f.pulses.length - 1; j >= 0; j--) { const q = f.pulses[j], i = q.tube; if (cnt[i] >= NP) continue; const o = (i * NP + cnt[i]++) * 4; S.pU[o] = q.s; S.pU[o + 1] = Math.min(2, q.size * (q.kind === 'gift' ? 1.5 : 1)); S.pU[o + 2] = 0; S.pU[o + 3] = 1; }
        for (let i = 0; i < FL; i++) S.fU[i] = i < NT ? Math.min(2.2, f.flash[i] || 0) : 0;
        gl.uniform2f(P.u('uRes'), W, H); gl.uniform4fv(P.u('uP'), S.pU); gl.uniform1fv(P.u('uF'), S.fU);
        gl.uniform1f(P.u('uTime'), S.t); gl.uniform1f(P.u('uLife'), f.life); gl.uniform1f(P.u('uFlow'), f.flow); gl.uniform1f(P.u('uGlow'), Math.min(3, f.glow)); gl.uniform1f(P.u('uAlpha'), alphaT); gl.uniform1f(P.u('uGrey'), grey); gl.uniform1f(P.u('uHue'), S.hue || 0);
        gl.drawElements(gl.TRIANGLES, NI, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null);
      if (qy) { gl.endQuery(tq.ext.TIME_ELAPSED_EXT); tq.q.push(qy); }
      if (tq.ext && tq.q.length) { const q0 = tq.q[0]; if (gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6; tq.samples.push(ms); if (tq.samples.length > 900) tq.samples.shift(); tq.avg = tq.avg === null ? ms : tq.avg * 0.95 + ms * 0.05; } gl.deleteQuery(q0); tq.q.shift(); } }
      S.drawMs = (typeof performance !== 'undefined' ? performance.now() : 0) - c0;
      return true;
    }
    function clear() { if (!gl.isContextLost()) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
    const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
    return {
      draw, clear, pointAt: (i, s) => { const o = pointAt(i, s, [0, 0, 0, 0]); return o ? [o[0], o[1]] : null; }, setHue(h) { S.hue = h === 'rave' ? 1 : 0; },
      stats: () => ({ gpuMs: tq.avg === null ? (tq.ext ? 'pending' : 'no timer ext') : +tq.avg.toFixed(3), gpuP50: pct(tq.samples, 0.5), gpuP95: pct(tq.samples, 0.95), drawMs: +S.drawMs.toFixed(2), tubes: S.specs.length, lost: S.lost }),
      resetTimer() { tq.samples.length = 0; tq.avg = null; },
      /** the countdown is over: the card's memory goes back now, not when the page is next cleaned up */
      dispose() { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { /* gone already */ } canvas.width = canvas.height = 1; },
    };
  }
  root.VTHatterTubes = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
