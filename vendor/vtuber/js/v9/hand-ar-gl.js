// DEC 9 CAMERA HANDS, THE PICTURE: draws what js/v9/hand-ar.js says, with ONE WebGL2 context on a canvas of its own
// (see-through, premultiplied), which the page lays over his camera or draws into camera mode's 2D layer.
//   THE POST PASS (the whole frame, one program)
//     the BLACK HOLE: every pixel near it throws a light ray past a Schwarzschild hole (48 steps of the real bending
//       law); the ray is swallowed (black), crosses the accretion disk (once, twice: the far side of the disk shows
//       bent up over the hole and under it, the approaching side burns whiter: Doppler beaming) or leaves bent, and
//       then HIS CAMERA PICTURE is read where the bent ray lands: real gravitational lensing of his video. Further
//       out the bending goes on by the weak-field law and fades to nothing, so there is no seam.
//     the BLAST: a shock ring that refracts his picture as it runs out.
//     LIGHT: fire, the hole and the visualizer light his picture (the picture itself is made brighter and warmer
//       where the light falls: it is light ON him, not a veil over him).
//     the fingertip TRAILS: a long exposure kept in a half-size float buffer (decays, never wiped), with its own bloom.
//   Without his picture on this page (an overlay over OBS's camera cannot read it) the same pass draws the hole, the
//   disk, the ring, the trails and the light as a see-through layer: everything but the bending of his video.
//   THEN, over it: the visualizer (a spectrum crown / a wide waveform, lasers on the kick), the flames and fireballs
//   (a flame shader), the album card (a real 3D card: cover, chrome bevel, crimson rim, gloss, thickness, a vinyl
//   back, its title plate; pulled apart and swallowed by the hole), sparks and embers.
// No blue, no purple: black, crimson, amber, white-hot, chrome. No full-frame flash, ever.
//
//   const g = VTHandARGL.create({ canvas, width, height })      null when there is no WebGL2
//   g.draw(o, { picture, map: { flip, sx, sy, ox, oy }, spectrum, cover, dt })   o = hand-ar's step(); true when it drew
//   draw(o, { lensOnly: true, picture }) draws ONLY his picture bent by o.hole / o.hole.blast (for the page that has the picture)
//   g.canvas, g.active (did the last draw put anything on it), g.stats() { ms, sprites, march, lost }
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandARGL = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mixn = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const NB = 48;                       // spectrum bars
  // fingertip colours (thumb .. pinky): the brand's fire, never blue
  const TIP = [[1, 0.95, 0.86], [1, 0.12, 0.1], [1, 0.5, 0.1], [1, 0.82, 0.3], [1, 0.22, 0.3]];

  const VS_FULL = `#version 300 es
  in vec2 aP; out vec2 vUv; void main(){ vUv = vec2(aP.x*0.5+0.5, 0.5-aP.y*0.5); gl_Position = vec4(aP,0.,1.); }`;

  const FS_POST = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform vec2 uRes; uniform float uT;
  uniform sampler2D uPic; uniform float uHasPic; uniform vec4 uPicMap; uniform float uLens;
  uniform sampler2D uTrail; uniform float uTrailK;
  uniform sampler2D uNoise;
  uniform vec4 uHole, uHole2; uniform vec3 uTilt;
  uniform vec4 uBlast, uBlast2;
  uniform int uNL; uniform vec4 uLP[6]; uniform vec3 uLC[6];
  const float RS = 2.6, LEN = 3.2;
  vec3 ramp(float x){
    vec3 c = mix(vec3(0.22,0.0,0.0), vec3(0.95,0.07,0.03), smoothstep(0.0,0.35,x));
    c = mix(c, vec3(1.0,0.46,0.08), smoothstep(0.3,0.95,x));
    c = mix(c, vec3(1.0,0.94,0.82), smoothstep(0.85,1.9,x));
    return c * min(x*1.7, 2.4);
  }
  vec3 pic(vec2 px){ vec2 u = (px/uRes - 0.5)*uPicMap.xy + 0.5 + uPicMap.zw; return texture(uPic, clamp(u, 0.001, 0.999)).rgb; }
  void main(){
    vec2 px = vUv*uRes, disp = vec2(0.0);
    vec3 E = vec3(0.0); float shadow = 0.0, lensA = 0.0, diskA = 0.0;
    // ---------------- the black hole
    if (uHole.w > 0.001) {
      vec2 p = (px - uHole.xy)/uHole.z; float b = length(p), k = uHole.w;
      if (b < 7.2) {
        vec2 weak = -p/max(b*b, 1e-3) * (2.0*LEN/(RS*RS));
        vec2 d = weak;
        if (b < 3.7) {
          vec3 N = uTilt, e1 = normalize(cross(N, vec3(0.,0.,1.))), e2 = cross(N, e1);
          vec3 pos = vec3(p*RS, -10.0), vel = vec3(0.,0.,1.);
          vec3 hv = cross(pos, vel); float h2 = dot(hv,hv); bool cap = false;
          vec3 acc = vec3(0.0); float al = 0.0;
          for (int i = 0; i < 48; i++) {
            float r2 = dot(pos,pos), r = sqrt(r2);
            if (r < 1.03) { cap = true; break; }
            float dt = clamp(0.2*(r-0.55), 0.07, 1.1);
            vel += -1.5*h2*pos/(r2*r2*r)*dt;
            vec3 np = pos + vel*dt;
            float s0 = dot(pos,N), s1 = dot(np,N);
            if (s0*s1 < 0.0 && al < 0.97) {
              vec3 hit = mix(pos, np, s0/(s0-s1)); float rr = length(hit);
              if (rr > 2.3 && rr < 8.8) {
                float ph = atan(dot(hit,e2), dot(hit,e1))/6.2831853;
                float n = texture(uNoise, vec2(ph*2.0 + uHole2.x*0.11, rr*0.16 + uT*0.05)).r*0.62 + texture(uNoise, vec2(ph*6.0 + uHole2.x*0.31, rr*0.5 + uT*0.16)).a*0.38;
                float clump = smoothstep(0.62, 0.9, texture(uNoise, vec2(ph*4.0 + uHole2.x*0.2, rr*0.3 - uT*0.08)).g);
                float prof = pow(3.0/rr, 2.4)*smoothstep(2.3,3.0,rr)*(1.0 - smoothstep(5.2,7.4,rr));
                vec3 tang = cross(N, hit)/rr; float beta = 0.62/sqrt(rr/2.6), dop = 1.0/(1.0 + beta*tang.z); dop = dop*dop*dop;
                float em = prof*(0.3 + 1.5*n*n + 1.2*clump)*dop*(0.75 + 1.5*uHole2.z + 2.0*uHole2.w + 0.7*uHole2.y);
                float a = clamp(em*1.5, 0.0, 1.0)*0.92;
                acc += (1.0-al)*ramp(em)*a; al += (1.0-al)*a;
              }
            }
            pos = np;
            if (pos.z > 10.0) break;
          }
          if (cap) { shadow = 1.0; d = vec2(0.0); }
          else { vec2 m = vel.xy/max(vel.z, 0.16)*(LEN/RS); d = mix(m, weak, smoothstep(3.0, 3.7, b)); }
          // the photon ring: a hair of white-hot light on the edge of the shadow; it strobes on the kick
          float ring = exp(-pow(abs((b-1.03)/0.022), 2.0))*(0.55 + 2.6*uHole2.z + 2.0*uHole2.w);
          acc += ramp(1.2 + ring)*ring*(1.0-al*0.5); al = max(al, clamp(ring,0.,1.)*0.8);
          E += acc*k; diskA = al*k; shadow *= k;
        }
        float win = 1.0 - smoothstep(3.6, 7.2, b);
        disp += d*uHole.z*win*k; lensA = max(lensA, win*k);
        // the anamorphic flare through the hole (a rave's laser line): thin, on the kick
        float fl = exp(-abs(p.y)*9.0)*exp(-abs(p.x)*0.28)*(uHole2.z*0.9 + uHole2.w*1.4);
        E += vec3(1.0,0.28,0.12)*fl*k;
      }
    }
    // ---------------- the blast's shock ring: it bends the picture as it runs out
    if (uBlast.w > 0.001) {
      vec2 q = px - uBlast.xy; float dq = length(q), x = (dq - uBlast.z)/uBlast2.x;
      float prof = exp(-x*x), edge = -2.0*x*prof;
      disp += q/max(dq,1.0)*edge*uBlast2.x*0.55*uBlast.w; lensA = max(lensA, clamp(prof*1.5*uBlast.w + exp(-dq*dq/(uBlast.z*uBlast.z*0.5+1.0))*uBlast.w*0.6, 0., 1.));
      float ang = atan(q.y,q.x)/6.2831853, n = texture(uNoise, vec2(ang*3.0, dq/uRes.y*1.2 - uT*0.4)).r;
      E += ramp(prof*uBlast2.y*(0.6 + 1.2*n))*prof*uBlast.w + vec3(1.,0.3,0.1)*exp(-dq/(uBlast.z*0.6+8.0))*uBlast2.y*0.22*uBlast.w*(0.4+n);
    }
    // ---------------- light on the picture
    vec3 L = vec3(0.0);
    for (int i = 0; i < 6; i++) { if (i >= uNL) break; vec2 dl = (px - uLP[i].xy)/uLP[i].z; L += uLC[i]*uLP[i].w*exp(-dot(dl,dl)*2.3); }
    float lm = max(L.r, max(L.g, L.b));
    // ---------------- the long exposure
    vec2 tuv = vec2((px.x + disp.x)/uRes.x, 1.0 - (px.y + disp.y)/uRes.y);
    vec3 tr = texture(uTrail, tuv).rgb, glow = textureLod(uTrail, tuv, 3.0).rgb + textureLod(uTrail, tuv, 5.0).rgb*0.7;
    E += (tr*1.25 + glow*0.9)*uTrailK*(1.0 - shadow);
    // ---------------- the lens alone (js/v9/hand-ar-lens.js, on the page that HAS his picture): his picture, bent, and nothing else
    if (uLens > 0.5) { float av = clamp(lensA, 0.0, 1.0); o = vec4(pic(px + disp)*av, av); return; }
    // ---------------- together
    vec3 col; float a;
    if (uHasPic > 0.5) {
      float av = clamp(max(lensA, lm*3.0), 0.0, 1.0);
      vec3 v = pic(px + disp);
      v = v*(1.0 + L*1.7) + L*0.10;
      v *= (1.0 - diskA*0.85);
      col = v*av*(1.0 - shadow); a = max(av, shadow);
    } else {
      // an overlay over a camera this page cannot read: light as a veil, the hole as a black disc
      col = L*0.42; a = max(shadow, clamp(lm*0.42, 0., 1.)); a = max(a, diskA*0.85);
    }
    col += E; a = max(a, clamp(max(E.r, max(E.g, E.b))*1.15, 0.0, 1.0));
    o = vec4(min(col, vec3(1.0)), a);
  }`;

  // sprites: soft dots, streaks, rings, bars, lines; additive-ish (premultiplied: colour and how much of the picture it hides)
  const VS_SPR = `#version 300 es
  in vec2 aP; in vec2 aUv; in vec4 aC; in float aM; uniform vec2 uRes; out vec2 vUv; out vec4 vC; out float vM;
  void main(){ vUv = aUv; vC = aC; vM = aM; gl_Position = vec4(aP.x/uRes.x*2.-1., 1.-aP.y/uRes.y*2., 0., 1.); }`;
  const FS_SPR = `#version 300 es
  precision highp float; in vec2 vUv; in vec4 vC; in float vM; out vec4 o;
  void main(){
    vec2 p = vUv*2.-1.; float f;
    if (vM < 0.5) { float d = dot(p,p); f = exp(-d*4.5)*(1.-smoothstep(0.7,1.,d)) + 0.6*exp(-d*30.); }
    else if (vM < 1.5) { f = exp(-p.y*p.y*5.5)*(1.-smoothstep(0.35,1.,abs(p.x)))*(1.-smoothstep(0.6,1.,abs(p.y))); f += 0.7*exp(-p.y*p.y*60.)*(1.-smoothstep(0.2,1.,abs(p.x))); }
    else if (vM < 2.5) { float d = length(p); f = exp(-pow(abs((d-0.82)/0.06), 2.0)) + 0.25*exp(-pow(abs((d-0.82)/0.16), 2.0)); }
    else if (vM < 3.5) { float cx = 1.-p.x*p.x; f = (0.35 + 0.65*cx)*(1.-smoothstep(0.82,1.,abs(p.x))) + 0.55*exp(-pow(abs((p.x+0.35)/0.16), 2.0)); }
    else if (vM < 4.5) { f = exp(-p.y*p.y*3.2)*(1.-smoothstep(0.75,1.,abs(p.y))) + 0.8*exp(-p.y*p.y*40.); }
    else { f = 1.0; }
    vec3 c = vC.rgb*f; o = vec4(c, clamp(max(c.r,max(c.g,c.b))*vC.a, 0., 1.));
  }`;

  const VS_FIRE = `#version 300 es
  in vec2 aP; in vec2 aUv; uniform vec2 uRes; out vec2 vUv;
  void main(){ vUv = aUv; gl_Position = vec4(aP.x/uRes.x*2.-1., 1.-aP.y/uRes.y*2., 0., 1.); }`;
  const FS_FIRE = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uNoise; uniform float uT; uniform vec4 uF;      // mode, strength, lean | age, seed
  vec3 fire(float x){ return vec3(clamp(x*2.3,0.,1.), clamp(x*x*1.55,0.,1.), clamp(x*x*x*x*1.3,0.,1.)); }
  void main(){
    float heat = 0.0, t = uT + uF.w*7.3;
    if (uF.x < 0.5) {
      // a flame standing on his palm: v = 0 at the palm, 1 at its tip; it leans against the hand's way
      float v = 1.0 - vUv.y, c = (vUv.x - 0.5)*2.0 - uF.z*v*v*0.9;
      float n1 = texture(uNoise, vec2(c*0.22 + uF.w, v*0.38 - t*0.62)).r, n2 = texture(uNoise, vec2(c*0.55 + 0.3, v*0.9 - t*1.25)).g, n3 = texture(uNoise, vec2(c*1.3, v*2.1 - t*2.3)).a;
      float n = n1*0.55 + n2*0.3 + n3*0.15;
      float wob = (n - 0.5)*(0.35 + 1.25*v), wd = 0.58*pow(max(1.0 - v, 0.0), 0.62) + 0.02;
      float f = 1.0 - smoothstep(0.0, 1.0, abs(c + wob)/wd);
      // tongues torn off the top
      f *= smoothstep(0.0, 0.07, v)*(1.0 - smoothstep(0.55 + 0.4*n2, 1.0, v));
      float core = f*sqrt(f), band = n*n*1.7;
      heat = core*(0.22 + 1.5*band)*(1.3 - v*0.85) + 0.45*exp(-(c*c*14.0 + (v-0.07)*(v-0.07)*70.0));
    } else if (uF.x < 1.5) {
      // a fireball: uF.z = how much tail (it streams off the back, +y of the quad)
      vec2 p = vUv*2.0 - 1.0; if (p.y > 0.0) p.y /= (1.0 + 1.6*uF.z);
      float r = length(p), an = atan(p.y, p.x)/6.2831853;
      float n = texture(uNoise, vec2(an*3.0 + uF.w, r*0.7 - t*1.5)).r*0.6 + texture(uNoise, vec2(an*7.0, r*1.6 - t*2.6)).a*0.4;
      heat = (1.0 - smoothstep(0.16, 0.6 + 0.36*n, r))*(0.2 + 1.5*n*n) + 0.8*exp(-r*r*22.0);
      heat += 0.5*exp(-pow(abs((r - 0.55 - 0.1*n)/0.07), 2.0))*(1.0 - uF.z);
    } else {
      // the burst: a ring of flame that runs out and tears; uF.z = its age 0..1
      vec2 p = vUv*2.0 - 1.0; float r = length(p), an = atan(p.y, p.x)/6.2831853, a = uF.z;
      float n = texture(uNoise, vec2(an*4.0 + uF.w, r*0.9 - t*0.8)).r*0.6 + texture(uNoise, vec2(an*9.0, r*2.0 + t)).a*0.4;
      float R = 0.12 + 0.72*(1.0 - (1.0-a)*(1.0-a)), w = 0.2*(1.0-a) + 0.05;
      heat = exp(-pow(abs((r - R + (n-0.5)*0.16)/w), 2.0))*(1.0-a)*(1.0-a)*(0.6 + 1.3*n) + exp(-r*r*5.0)*(1.0-a)*(1.0-a)*(1.0-a)*1.6;
      heat *= 1.0 - smoothstep(0.86, 1.0, r);
    }
    heat *= uF.y; heat = 1.0 - exp(-heat*1.05);      // (film-like: the core goes pale gold, never a flat white sheet)
    vec3 c = fire(heat)*min(1.0, heat*2.2);
    o = vec4(c, clamp(max(c.r, c.g)*0.9, 0.0, 1.0));
  }`;

  // the album card: a box of six faces; every face is a grid, so the hole can pull it apart
  const VS_CARD = `#version 300 es
  in vec2 aP; uniform vec2 uRes; uniform mat3 uR; uniform vec3 uA, uU, uV; uniform vec3 uCen; uniform vec4 uEat;   // centre px + size px | hole px, r px, eat 0..1
  out vec2 vUv; out vec3 vN; out vec3 vL; out vec2 vPx;
  void main(){
    vec3 l = uA + aP.x*uU + aP.y*uV, p = uR*l; float per = 3.4/(3.4 - p.z);
    vec2 s = uCen.xy + vec2(p.x, -p.y)*uCen.z*per;
    if (uEat.w > 0.0) {
      // spaghettified: the near side is pulled first and furthest, the whole of it wound round the hole
      vec2 d = s - uEat.xy; float dist = length(d), near = clamp(1.0 - dist/(uCen.z*1.3 + uEat.z), 0.0, 1.0), e = uEat.w;
      float pull = clamp(e*e*(1.2 + 2.6*near) , 0.0, 1.0), an = e*e*(2.2 + 4.5*near);
      d = mat2(cos(an), -sin(an), sin(an), cos(an))*d*(1.0 - pull*0.985);
      s = uEat.xy + d;
    }
    vUv = aP + 0.5; vN = uR*normalize(cross(uU, uV)); vL = l; vPx = s;
    gl_Position = vec4(s.x/uRes.x*2.-1., 1.-s.y/uRes.y*2., 0., 1.);
  }`;
  const FS_CARD = `#version 300 es
  precision highp float; in vec2 vUv; in vec3 vN; in vec3 vL; in vec2 vPx; out vec4 o;
  uniform sampler2D uCover, uText, uNoise; uniform float uT; uniform vec4 uK;   // face type, alpha, has cover, beat
  uniform vec4 uGl; uniform vec4 uEat;                                          // gloss place, strobe, drop, ghost
  vec3 chrome(vec3 n){
    float y = n.y*0.9 + n.x*0.25 + 0.08*sin(uT*0.7 + vUv.x*5.0);
    vec3 sky = mix(vec3(0.55,0.53,0.52), vec3(1.0,0.98,0.96), smoothstep(0.05,0.6,y));
    vec3 gnd = mix(vec3(0.05,0.02,0.02), vec3(0.75,0.07,0.06), smoothstep(-0.75,-0.05,y));
    vec3 c = mix(gnd, sky, smoothstep(-0.03,0.05,y));
    c *= 0.7 + 0.5*smoothstep(0.1,0.0,abs(y-0.02));
    return c;
  }
  vec3 vinyl(vec2 u, float lab){
    vec2 p = u*2.0-1.0; float r = length(p), an = atan(p.y,p.x);
    float gr = 0.5 + 0.5*sin(r*150.0), sh = pow(abs(sin(an*2.0 + uGl.x*3.0 + 0.6)), 14.0);
    vec3 c = vec3(0.035,0.03,0.03)*(0.7+0.5*gr) + vec3(0.85,0.82,0.8)*sh*0.28*smoothstep(0.3,0.5,r);
    c = mix(c, mix(vec3(0.55,0.02,0.04), vec3(0.95,0.1,0.08), 0.5+0.5*sin(an*3.0+uT)), (1.0-smoothstep(lab-0.02,lab,r)));
    c = mix(c, vec3(0.9,0.88,0.86), (1.0-smoothstep(0.03,0.05,r)));
    c = mix(vec3(0.07,0.045,0.045), c, 1.0-smoothstep(0.93,0.95,r));
    return c;
  }
  void main(){
    vec3 n = normalize(vN), c; float a = uK.y, ty = uK.x;
    if (ty < 0.5) {
      // the front: the cover inside a chrome bevel, a crimson line between them, gloss over all of it
      vec2 u = vUv; float bd = min(min(u.x,1.0-u.x), min(u.y,1.0-u.y)), bw = 0.045;
      vec3 cov = uK.z > 0.5 ? texture(uCover, vec2(u.x, 1.0-u.y)*(1.0+2.0*bw*0.0)).rgb : vinyl(u, 0.34);
      vec2 g = vec2(u.x < 0.5 ? -1.0 : 1.0, u.y < 0.5 ? -1.0 : 1.0); g = (min(u.x,1.0-u.x) < min(u.y,1.0-u.y)) ? vec2(g.x,0.0) : vec2(0.0,g.y);
      float t = clamp(bd/bw, 0.0, 1.0);
      vec3 bn = normalize(n + vec3(g*(1.0 - t)*1.3*cos(t*1.57), 0.0));
      vec3 fr = chrome(bn)*(0.85 + 0.3*t);
      float line = smoothstep(bw*0.92, bw, bd)*(1.0 - smoothstep(bw*1.12, bw*1.3, bd));
      c = mix(fr, cov, smoothstep(bw*1.0, bw*1.12, bd));
      c = mix(c, vec3(1.0,0.1,0.12)*(1.1 + 1.6*uK.w + 1.2*uGl.y), line);
      // gloss: a soft sheen that runs across with the card's turn, and a harder glint
      float d = (u.x*0.8 + (1.0-u.y)*0.6) - uGl.x;
      c += vec3(1.0,0.97,0.94)*(0.20*exp(-d*d*9.0) + 0.42*exp(-d*d*180.0))*(0.7 + 0.3*t);
      c += vec3(1.0,0.2,0.14)*pow(1.0 - abs(n.z), 2.0)*0.5;
      c *= 0.9 + 0.1*smoothstep(0.0, 0.5, u.y);
    } else if (ty < 1.5) {
      // the back: a record in a chrome sleeve
      vec2 u = vUv; float bd = min(min(u.x,1.0-u.x), min(u.y,1.0-u.y));
      c = mix(chrome(n)*0.9, vinyl(u, 0.3), smoothstep(0.04, 0.05, bd));
      float d = (u.x*0.8 + u.y*0.6) - uGl.x - 0.2; c += vec3(1.0,0.96,0.92)*0.25*exp(-d*d*30.0);
    } else if (ty < 2.5) {
      // an edge: chrome, brushed along its length
      float br = texture(uNoise, vec2(vUv.x*0.6, vUv.y*14.0)).a;
      c = chrome(normalize(n + vec3(0.0, (vUv.y-0.5)*0.9, 0.0)))*(0.75 + 0.4*br);
      c += vec3(1.0,0.12,0.1)*(0.25 + 0.9*uK.w)*exp(-pow(abs((vUv.y-0.5)/0.12), 2.0));
    } else {
      // the title plate: the words, premultiplied in their texture
      vec4 tx = texture(uText, vec2(vUv.x, 1.0-vUv.y));
      o = tx*a*uGl.w; return;
    }
    // into the hole: it reddens, and is gone behind the horizon
    if (uEat.w > 0.0) {
      float dist = length(vPx - uEat.xy)/uEat.z;
      c = mix(c, c*vec3(1.4,0.35,0.2) + vec3(0.5,0.05,0.0)*uEat.w, uEat.w*uEat.w);
      a *= smoothstep(1.0, 1.25, dist);
    }
    o = vec4(c*a*uGl.w, a*uGl.w);
  }`;

  function noiseTex(N) {
    // four tiling cloud pictures in one (r, g, b: 5 octaves at three sizes; a: fine grain)
    const out = new Uint8Array(N * N * 4), imul = Math.imul;
    const rnd = (i, j, s) => { let h = imul(i, 374761393) + imul(j, 668265263) + imul(s, 1274126177) | 0; h = imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
    const BASE = [4, 6, 3, 16], OCT = [5, 5, 5, 3];
    for (let ch = 0; ch < 4; ch++) {
      const f = new Float32Array(N * N); let amp = 0.5, tot = 0;
      for (let oc = 0; oc < OCT[ch]; oc++) {
        const per = BASE[ch] << oc, s = ch * 17 + oc + 1, g = new Float32Array(per * per);
        for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) g[j * per + i] = rnd(i, j, s);
        for (let y = 0; y < N; y++) {
          const fy = y / N * per, yi = Math.floor(fy), ty = fy - yi, v = ty * ty * (3 - 2 * ty), y0 = yi % per, y1 = (yi + 1) % per;
          for (let x = 0; x < N; x++) {
            const fx = x / N * per, xi = Math.floor(fx), tx = fx - xi, u = tx * tx * (3 - 2 * tx), x0 = xi % per, x1 = (xi + 1) % per;
            const a = g[y0 * per + x0], b = g[y0 * per + x1], c = g[y1 * per + x0], d = g[y1 * per + x1];
            f[y * N + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
          }
        }
        tot += amp; amp *= 0.5;
      }
      for (let i = 0; i < N * N; i++) out[i * 4 + ch] = Math.round(255 * clamp((f[i] / tot - 0.5) * 1.9 + 0.5, 0, 1));
    }
    return out;
  }

  function create(opts) {
    const o0 = opts || {}, doc = root.document;
    const canvas = o0.canvas || (doc ? doc.createElement('canvas') : null);
    if (!canvas || !canvas.getContext) return null;
    canvas.width = o0.width || 1080; canvas.height = o0.height || 1920;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: !!o0.keep, powerPreference: 'high-performance' });
    if (!gl) return null;
    let lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    const W = canvas.width, H = canvas.height;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('hand-ar-gl shader: ' + gl.getShaderInfoLog(s)); return s; };
    const prog = (vs, fs, attrs) => {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('hand-ar-gl link: ' + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i), name = inf.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, inf.name); }
      return { p, u };
    };
    let PP, PS, PF, PC;
    try { PP = prog(VS_FULL, FS_POST, ['aP']); PS = prog(VS_SPR, FS_SPR, ['aP', 'aUv', 'aC', 'aM']); PF = prog(VS_FIRE, FS_FIRE, ['aP', 'aUv']); PC = prog(VS_CARD, FS_CARD, ['aP']); }
    catch (e) { if (root.console) root.console.warn(String(e.message || e)); return null; }

    const tex = (w, h, data, o) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      const q = o || {};
      gl.texImage2D(gl.TEXTURE_2D, 0, q.internal || gl.RGBA, w, h, 0, gl.RGBA, q.type || gl.UNSIGNED_BYTE, data || null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q.min || gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, q.wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, q.wrap || gl.CLAMP_TO_EDGE);
      return t;
    };
    const tNoise = tex(256, 256, noiseTex(256), { wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR }); gl.generateMipmap(gl.TEXTURE_2D);
    // the long exposure: half size, float when the card can draw to float (then light fades smoothly to nothing)
    const fl = !!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    const hf = fl || !!gl.getExtension('EXT_color_buffer_half_float');
    const TW = W >> 1, TH = H >> 1;
    const tTrail = tex(TW, TH, null, hf ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT, min: gl.LINEAR_MIPMAP_LINEAR } : { min: gl.LINEAR_MIPMAP_LINEAR });
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tTrail, 0);
    const trailOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const tPic = tex(2, 2, new Uint8Array(16)), tCover = tex(2, 2, new Uint8Array(16)), tText = tex(2, 2, new Uint8Array(16));
    gl.bindTexture(gl.TEXTURE_2D, tCover); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // buffers: the full-frame triangle pair, the sprite batch, the card's grid
    const vaoFull = gl.createVertexArray(); gl.bindVertexArray(vaoFull);
    const bFull = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bFull); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const MAXS = 6000, SV = 9, sdata = new Float32Array(MAXS * 6 * SV); let sn = 0;
    const vaoS = gl.createVertexArray(); gl.bindVertexArray(vaoS);
    const bS = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bS); gl.bufferData(gl.ARRAY_BUFFER, sdata.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, SV * 4, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, SV * 4, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, SV * 4, 16); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, SV * 4, 32);
    const GN = 14, grid = [];
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x0 = i / GN - 0.5, x1 = (i + 1) / GN - 0.5, y0 = j / GN - 0.5, y1 = (j + 1) / GN - 0.5; grid.push(x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1); }
    const vaoG = gl.createVertexArray(); gl.bindVertexArray(vaoG);
    const bG = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bG); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // ---------------------------------------------------------------- the sprite batch
    /** a quad from its four corners (px): a, b = one edge, c, d = the other; colours at the first and second edge */
    function quad(ax, ay, bx, by, cx, cy, dx, dy, c0, c1, mode, al0, al1) {
      if (sn >= MAXS) return;
      const D = sdata, o = sn * 6 * SV, a0 = al0 === undefined ? 1 : al0, a1 = al1 === undefined ? a0 : al1;
      const put = (k, x, y, u, v, c, a) => { const i = o + k * SV; D[i] = x; D[i + 1] = y; D[i + 2] = u; D[i + 3] = v; D[i + 4] = c[0]; D[i + 5] = c[1]; D[i + 6] = c[2]; D[i + 7] = a; D[i + 8] = mode; };
      put(0, ax, ay, 0, 0, c0, a0); put(1, bx, by, 1, 0, c0, a0); put(2, cx, cy, 0, 1, c1, a1); put(3, cx, cy, 0, 1, c1, a1); put(4, bx, by, 1, 0, c0, a0); put(5, dx, dy, 1, 1, c1, a1);
      sn++;
    }
    const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
    const dot = (x, y, r, c, k, al) => { const q = mul(c, k); quad(x - r, y - r, x + r, y - r, x - r, y + r, x + r, y + r, q, q, 0, al === undefined ? 0.8 : al); };
    const ringS = (x, y, r, c, k, al) => { const q = mul(c, k), R = r / 0.82; quad(x - R, y - R, x + R, y - R, x - R, y + R, x + R, y + R, q, q, 2, al === undefined ? 0.6 : al); };
    /** a streak from (x0, y0) to (x1, y1), w wide */
    function streak(x0, y0, x1, y1, w, c, k, mode, al) {
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l * w, ny = dx / l * w, q = mul(c, k);
      quad(x0 + nx, y0 + ny, x1 + nx, y1 + ny, x0 - nx, y0 - ny, x1 - nx, y1 - ny, q, q, mode === undefined ? 1 : mode, al === undefined ? 0.7 : al);
    }
    function flushS() {
      if (!sn) return;
      gl.useProgram(PS.p); gl.uniform2f(PS.u.uRes, curW, curH);
      gl.bindVertexArray(vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, bS); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sdata.subarray(0, sn * 6 * SV));
      gl.drawArrays(gl.TRIANGLES, 0, sn * 6); S.sprites += sn; sn = 0;
    }
    let curW = W, curH = H;

    // ---------------------------------------------------------------- state kept between frames
    const S = { ms: 0, sprites: 0, march: 0, frames: 0, t: 0 };
    const tipsPrev = new Map();
    let trailEnergy=0;
    const sparks = [];                                    // { x, y, vx, vy, age, life, size, c, drag, g }
    const disk = Array.from({ length: 110 }, (_, i) => ({ a: hash(i) * TAU, r: 2.4 + hash(i + 50) * 5.5, s: 0.6 + hash(i + 90) * 0.8 }));
    const spec = new Float32Array(NB), peak = new Float32Array(NB), echo = [new Float32Array(NB), new Float32Array(NB), new Float32Array(NB)]; let echoAt = 0;
    const lasers = Array.from({ length: 7 }, (_, i) => ({ a: 0, k: 0, ph: hash(i + 7) * TAU }));
    let kickRings = [], holeSpikes = 0, text = { key: null, w: 0, h: 0 }, coverKey = null, coverOk = false, coverImg = null, coverWait = null, shownSong = null;
    let wasActive = false, picAt = -1;

    function spark(x, y, vx, vy, life, size, c, drag, g) { if (sparks.length < 900) sparks.push({ x, y, vx, vy, age: 0, life, size, c, drag: drag === undefined ? 1.5 : drag, g: g === undefined ? 0 : g }); }
    function burst(x, y, n, sp, c, life, size, dir) {
      for (let i = 0; i < n; i++) {
        const a = hash(S.frames * 0.37 + i * 1.7) * TAU, v = sp * (0.25 + 0.75 * hash(i * 3.1 + S.frames));
        let vx = Math.cos(a) * v, vy = Math.sin(a) * v;
        if (dir && (dir[0] || dir[1])) { vx = vx * 0.6 + dir[0] * sp * 0.9; vy = vy * 0.6 + dir[1] * sp * 0.9; }
        spark(x, y, vx, vy, life * (0.5 + 0.8 * hash(i * 5.3 + 1)), size * (0.6 + 0.8 * hash(i * 2.9 + 2)), c[i % c.length], 1.8, 0);
      }
    }

    // ---------------------------------------------------------------- the words under the card
    function drawText(song) {
      if (!doc) return;
      const cr = root.VTHandAR && root.VTHandAR.credit ? root.VTHandAR.credit(song) : { title: song ? String(song.title || '') : '', artist: song ? String(song.artist || '') : '' };
      const key = cr.title + '\n' + cr.artist + '\n' + (doc.fonts ? doc.fonts.status : '');
      if (key === text.key) return;
      text.key = key;
      const c = text.c || (text.c = doc.createElement('canvas')), w = 1024, h = cr.artist ? 300 : 210; c.width = w; c.height = h;
      const x = c.getContext('2d'); x.clearRect(0, 0, w, h);
      // a dark glass plate, a crimson tick, chrome words
      const r = 26; x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath();
      const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, 'rgba(22,12,12,0.86)'); bg.addColorStop(1, 'rgba(6,3,3,0.9)'); x.fillStyle = bg; x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 2; x.stroke();
      x.fillStyle = '#ff1f33'; x.fillRect(36, 40, 8, h - 80);
      const fit = (s, font, size, max) => { let f = size; for (;;) { x.font = font.replace('#', String(f)); if (x.measureText(s).width <= max || f <= size * 0.5) break; f -= 2; } let t = s; while (x.measureText(t).width > max && t.length > 4) t = t.slice(0, -2); return t === s ? s : t.replace(/\s+$/, '') + '…'; };
      const FT = '700 #px "Chakra Petch", "Oxanium", "Segoe UI", sans-serif', FA = '600 #px "Oxanium", "Chakra Petch", "Segoe UI", sans-serif';
      x.textBaseline = 'alphabetic';
      const title = fit((cr.title || 'NOW PLAYING').toUpperCase(), FT, 96, w - 120);
      const g = x.createLinearGradient(0, 30, 0, 150); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#f1ebe8'); g.addColorStop(0.52, '#b9afab'); g.addColorStop(1, '#f6f1ee');
      x.fillStyle = g; x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 8; x.fillText(title, 72, cr.artist ? 132 : 142);
      if (cr.artist) { const ar = fit(cr.artist.toUpperCase(), FA, 62, w - 120); x.fillStyle = '#ff3145'; try { x.letterSpacing = '5px'; } catch (e) { /* older engines */ } x.fillText(ar, 74, 232); }
      gl.bindTexture(gl.TEXTURE_2D, tText); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      text.w = w; text.h = h;
    }
    function useCover(img) {
      coverOk = false;
      if (!img) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, tCover); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); coverOk = true;
      } catch (e) { coverOk = false; }      // a picture this page may not read (no CORS): the card shows its record
    }
    /** the song's cover: the page's own picture (env.cover) when it has one, else loaded here, once per song */
    function song(sg, given) {
      const key = sg ? String(sg.id || sg.title || '') + '|' + (sg.cover || '') : null;
      if (key === coverKey) { if (given && given !== coverImg) { coverImg = given; useCover(given); } return; }
      coverKey = key; coverImg = null; coverOk = false; coverWait = null; drawText(sg);
      if (given) { coverImg = given; useCover(given); return; }
      if (sg && sg.cover && root.Image) {
        const im = new root.Image(); im.crossOrigin = 'anonymous'; coverWait = im;
        im.onload = () => { if (coverWait === im) { coverImg = im; useCover(im); } }; im.onerror = () => { if (coverWait === im) coverWait = null; };
        im.src = sg.cover;
      }
    }

    // ---------------------------------------------------------------- the music's 48 bars
    function bars(o, given, dt) {
      const m = o.music, t = o.t;
      for (let i = 0; i < NB; i++) {
        const f = i / (NB - 1); let v;
        if (given && given.length) { const j = f * (given.length - 1), j0 = Math.floor(j); v = mixn(given[j0], given[Math.min(given.length - 1, j0 + 1)], j - j0); }
        else {
          // no spectrum on this page: made from the three bands and the kick, so it still moves with the song
          const lo = Math.exp(-f * f * 22), hi = Math.exp(-(1 - f) * (1 - f) * 9), mid = Math.exp(-(f - 0.42) * (f - 0.42) * 14);
          const n = 0.55 + 0.45 * Math.sin(t * (5 + 13 * hash(i)) + i * 1.9) * Math.sin(t * 2.3 + i * 0.7);
          v = (m.bass * lo * 1.05 + m.mid * mid * 0.85 + m.high * hi * 0.7) * (0.6 + 0.5 * n) + m.beat * lo * 0.55 + m.level * 0.12 * n;
        }
        v = clamp(v, 0, 1);
        spec[i] = v > spec[i] ? mixn(spec[i], v, 1 - Math.exp(-dt / 0.025)) : mixn(spec[i], v, 1 - Math.exp(-dt / 0.14));
        peak[i] = Math.max(spec[i], peak[i] - dt * 0.35);
      }
      if (t - echoAt > 0.085) { echoAt = t; const e = echo.pop(); e.set(spec); echo.unshift(e); }
    }

    // ---------------------------------------------------------------- one frame
    function draw(o, env) {
      if (lost || !o) return false;
      const e = env || {}, t0 = root.performance ? root.performance.now() : 0, dt = clamp(e.dt === undefined ? 1 / 60 : e.dt, 0, 0.1), t = o.t;
      const hh = H, m = o.music, hole = o.hole, al = o.album, vz = o.viz, fr = o.fire;
      S.sprites = 0; S.frames++; S.t = t;
      // Camera Hands can be left armed for a whole set. A stationary or
      // repeated fingertip must not continually refresh its own glow.
      const travelling=o.trails.on&&o.trails.tips.some(tp=>tp.sp>.075);
      const anyTrail=trailOk&&o.trails.on&&(travelling||tipsPrev.size>0||S.trailLive>0);
      const active = anyTrail || hole.on || !!hole.blast || al.on || vz.on || fr.flames.length > 0 || fr.balls.length > 0 || fr.bursts.length > 0 || sparks.length > 0 || o.lights.length > 0;
      if (!active) { if (wasActive) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); wasActive = false; } api.active = false; S.ms = 0; return false; }
      wasActive = true; api.active = true;
      const lensOnly = e.lensOnly === true;
      if (!lensOnly) bars(o, e.spectrum, dt);
      for (const ev of lensOnly ? [] : o.events) {
        if (ev.type === 'kick') { holeSpikes = 1; lasers.forEach((l, i) => { if ((m.bar + i) % 2 === 0) l.k = 1; }); }
        else if (ev.type === 'drop') { if (vz.on) { burst(vz.x * hh, vz.y * hh, 70, 0.9 * hh, [[1, 0.2, 0.1], [1, 0.6, 0.15], [1, 0.95, 0.85]], 0.9, 5); lasers.forEach((l) => { l.k = 1.6; }); } if (hole.on) burst(hole.x * hh, hole.y * hh, 60, 0.8 * hh, [[1, 0.25, 0.1], [1, 0.8, 0.5]], 0.8, 4); }
        else if (ev.type === 'album-summon' || ev.type === 'album-grab') burst(al.x * hh, al.y * hh, 26, 0.35 * hh, [[1, 0.15, 0.12], [0.95, 0.92, 0.9]], 0.5, 3);
        else if (ev.type === 'album-swallowed') burst(hole.x * hh, hole.y * hh, 80, 0.7 * hh, [[1, 0.3, 0.1], [1, 0.9, 0.7], [1, 0.1, 0.1]], 0.9, 4);
        else if (ev.type === 'hole-blast' && hole.blast) burst(hole.blast.x * hh, hole.blast.y * hh, 120, 1.3 * hh * hole.blast.power, [[1, 0.25, 0.1], [1, 0.7, 0.3], [1, 0.97, 0.9]], 1.0, 5, [hole.blast.dx, hole.blast.dy]);
        else if (ev.type === 'fire-burst') { const b = fr.bursts[fr.bursts.length - 1]; if (b) burst(b.x * hh, b.y * hh, 70, 0.75 * hh, [[1, 0.5, 0.1], [1, 0.85, 0.4], [1, 0.25, 0.05]], 1.1, 4); }
      }

      // ---- 1. the long exposure
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      if (trailOk && !lensOnly) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, TW, TH); curW = W; curH = H;
        gl.enable(gl.BLEND);
        // fade what is there (never a wipe): half of it is gone in about a third of a second, the tail lingers
        const kf=Math.exp(-dt/(.26+.075*m.level));
        gl.blendColor(kf, kf, kf, kf); gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
        gl.useProgram(PS.p); quad(0, 0, W, 0, 0, H, W, H, [1, 1, 1], [1, 1, 1], 5); flushS();
        if (!hf) { gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); const q = [1.5 / 255, 1.5 / 255, 1.5 / 255]; quad(0, 0, W, 0, 0, H, W, H, q, q, 5); flushS(); gl.blendEquation(gl.FUNC_ADD); }
        gl.blendFunc(gl.ONE, gl.ONE);
        // Keep a continuous stroke. Bass opens the ribbon, with a softer
        // release after a drop and a stable colour assigned to each digit.
        const target=clamp(.5*m.bass+.32*m.beat+.18*m.drop,0,1);
        trailEnergy+=(target-trailEnergy)*(1-Math.exp(-dt/(target > trailEnergy ? .09 : .24)));
        const seen = new Set(); let live = 0;
        for (const tp of o.trails.tips) {
          if(!o.trails.on||!(tp.sp>.075))continue;
          const x = tp.x * hh, y = tp.y * hh, pv = tipsPrev.get(tp.id); seen.add(tp.id);
          const c = TIP[tp.f % 5], w = hh * (tp.f === 0 ? 0.0052 : 0.0044) * (1 + 0.7 * trailEnergy);
          if (pv) {
            const d = Math.hypot(x - pv.x, y - pv.y), sp = d / Math.max(dt, 1e-3) / hh;
            const k=tp.k*clamp((tp.sp-.075)*5,0,1)*clamp((d/hh-.0009)*430,0,1)*
              (clamp(sp*.53,0,.55)+.25*trailEnergy*clamp(sp*2,0,1));
            if (!(k>.005&&d<hh*.23)) {tipsPrev.set(tp.id,{x,y});continue;}
            if (d < hh * 0.3) {
              // a smooth ribbon: through the middle of the last step (a curve, not straight pieces)
              const mx = (pv.x + x) / 2, my = (pv.y + y) / 2, ax = pv.mx === undefined ? pv.x : pv.mx, ay = pv.my === undefined ? pv.y : pv.my, n = Math.max(1, Math.min(8, Math.ceil(d / (w * 2.5))));
              let lx = ax, ly = ay;
              for (let i = 1; i <= n; i++) { const u = i / n, v = 1 - u, bx = v * v * ax + 2 * v * u * pv.x + u * u * mx, by = v * v * ay + 2 * v * u * pv.y + u * u * my; const ex = (bx - lx), ey = (by - ly), el = Math.hypot(ex, ey) || 1; streak(lx - ex / el * w * 0.7, ly - ey / el * w * 0.7, bx + ex / el * w * 0.7, by + ey / el * w * 0.7, w, c, k, 4); lx = bx; ly = by; }
              tipsPrev.set(tp.id, { x, y, mx, my });
            } else tipsPrev.set(tp.id, { x, y });
            dot(x, y, w * 2.2, c, k * 0.9); live = Math.max(live, k);
          } else tipsPrev.set(tp.id, { x, y });
        }
        for (const id of tipsPrev.keys()) if (!seen.has(id)) tipsPrev.delete(id);
        flushS();
        const prior=S.trailLive||0;
        S.trailLive=Math.max(live,prior*kf);
        if(prior>0&&S.trailLive<.018&&!live){
          // A byte framebuffer can round an almost invisible tail back to
          // the same value indefinitely. Clear once as the envelope ends.
          gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);S.trailLive=0;
        }
        gl.bindTexture(gl.TEXTURE_2D, tTrail); gl.generateMipmap(gl.TEXTURE_2D);
      }

      // ---- 2. the post pass
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.BLEND);
      const pic = e.picture && (hole.on || hole.blast || o.lights.length) ? e.picture : null; let hasPic = false;
      if (pic) {
        try { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tPic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); hasPic = true; } catch (err) { hasPic = false; }
      }
      gl.useProgram(PP.p); const U = PP.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tPic); gl.uniform1i(U.uPic, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tTrail); gl.uniform1i(U.uTrail, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tNoise); gl.uniform1i(U.uNoise, 2);
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uT, t); gl.uniform1f(U.uHasPic, hasPic ? 1 : 0); gl.uniform1f(U.uLens, lensOnly ? 1 : 0);
      const mp = e.map || {}; gl.uniform4f(U.uPicMap, (mp.flip ? -1 : 1) * (mp.sx || 1), mp.sy || 1, mp.ox || 0, mp.oy || 0);
      gl.uniform1f(U.uTrailK,trailOk&&o.trails.on&&S.trailLive>0?1:0);
      const hk = hole.on ? hole.k : 0; S.march = hk > 0 ? 1 : 0;
      gl.uniform4f(U.uHole, hole.x * hh, hole.y * hh, Math.max(4, hole.r * hh), hk);
      gl.uniform4f(U.uHole2, hole.spin || 0, hole.charge || 0, m.beat * 0.8 + m.strobe * 0.5, (hole.flare || 0) + m.drop * 0.6);
      { const T = 0.26 + 0.05 * Math.sin(t * 0.6), roll = 0.22 * Math.sin(t * 0.37) + 0.12, cT = Math.cos(T), sT = Math.sin(T); gl.uniform3f(U.uTilt, Math.sin(roll) * cT, -Math.cos(roll) * cT, -sT); S.tilt = [T, roll]; }
      if (hole.blast) { const b = hole.blast, a = b.a, ea = 1 - (1 - a) * (1 - a); gl.uniform4f(U.uBlast, b.x * hh, b.y * hh, (b.r0 + ea * 0.75 * (0.6 + 0.4 * b.power)) * hh, (1 - a) * (1 - a) * b.power); gl.uniform4f(U.uBlast2, hh * (0.018 + 0.03 * a), 1.6, 0, 0); }
      else gl.uniform4f(U.uBlast, 0, 0, 1, 0);
      const nl = Math.min(6, o.lights.length), lp = new Float32Array(24), lc = new Float32Array(18);
      for (let i = 0; i < nl; i++) { const l = o.lights[i]; lp[i * 4] = l.x * hh; lp[i * 4 + 1] = l.y * hh; lp[i * 4 + 2] = Math.max(8, l.r * hh); lp[i * 4 + 3] = l.i; lc[i * 3] = l.c[0]; lc[i * 3 + 1] = l.c[1]; lc[i * 3 + 2] = l.c[2]; }
      gl.uniform1i(U.uNL, nl); gl.uniform4fv(U.uLP, lp); gl.uniform3fv(U.uLC, lc);
      gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (lensOnly) { gl.bindVertexArray(null); S.ms = root.performance ? root.performance.now() - t0 : 0; return hasPic; }
      // ---- 3. over it: premultiplied
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); curW = W; curH = H;
      // the hole's matter: embers spiralling in on the disk's own plane (those on the far side pass behind the shadow)
      if (hole.on && hk > 0.02) {
        const hx = hole.x * hh, hy = hole.y * hh, r = hole.r * hh, T = S.tilt[0], rl = S.tilt[1], cr = Math.cos(rl), sr = Math.sin(rl), flat = Math.sin(T) + 0.06;
        for (const p of disk) {
          const w = 2.4 / Math.pow(p.r, 1.5) * (1.2 + 1.5 * hole.charge + m.level);
          p.a += dt * w * 2.2; p.r -= dt * (0.25 + 1.3 / p.r) * p.s * (0.6 + 1.4 * hole.charge + m.beat);
          if (p.r < 1.25) { p.r = 5.5 + hash(p.a) * 3; p.a = hash(p.r * 3.3) * TAU; }
          const ca = Math.cos(p.a), sa = Math.sin(p.a), lx = ca * p.r, ly = sa * p.r * flat, far = sa < 0;
          const b = Math.hypot(lx, ly); if (far && b < 1.12) continue;
          // (weak lensing of the far ones: pushed out a little, as the disk is)
          const bend = far ? 1 + 0.5 / (b * b) : 1, x = hx + (lx * cr - ly * sr) * r * bend, y = hy + (lx * sr + ly * cr) * r * bend;
          const tx = -sa, ty = ca * flat, tl = Math.hypot(tx, ty) || 1, len = r * (0.1 + 0.5 * w), ex = (tx * cr - ty * sr) / tl * len, ey = (tx * sr + ty * cr) / tl * len;
          const heat = clamp(1.6 / p.r, 0, 1), c = [1, 0.15 + 0.75 * heat, 0.05 + 0.6 * heat * heat], k = hk * (0.25 + 0.75 * heat) * (far ? 0.55 : 1) * ss(8.6, 6.5, p.r);
          streak(x - ex, y - ey, x + ex, y + ey, Math.max(1.5, r * 0.022), c, k);
        }
        // the kick: light spikes snap out of it
        holeSpikes = Math.max(0, holeSpikes - dt / 0.16);
        if (holeSpikes > 0.02) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + m.bar * 0.7, l = r * (2.2 + 2.6 * hash(i + m.bar)); streak(hx + Math.cos(a) * r * 1.15, hy + Math.sin(a) * r * 1.15, hx + Math.cos(a) * l, hy + Math.sin(a) * l, r * 0.035, [1, 0.5, 0.3], holeSpikes * hk * 0.9); }
      }
      // ---- the visualizer
      if (vz.on && vz.k > 0.01) drawViz(o, dt);
      flushS();
      // ---- fire
      if (fr.flames.length || fr.balls.length || fr.bursts.length) drawFire(o, dt);
      // ---- the album card
      song(al.song, e.cover || null);
      if (al.on && al.k > 0.01) drawCard(o);
      // ---- sparks and embers
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]; p.age += dt; if (p.age >= p.life) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
        const dr = Math.exp(-dt * p.drag); p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const a = 1 - p.age / p.life, l = Math.hypot(p.vx, p.vy) * 0.022 + p.size;
        const nx = p.vx / (Math.hypot(p.vx, p.vy) || 1), ny = p.vy / (Math.hypot(p.vx, p.vy) || 1);
        streak(p.x - nx * l, p.y - ny * l, p.x + nx * l * 0.3, p.y + ny * l * 0.3, p.size, p.c, a * a * 1.3);
      }
      flushS();
      gl.bindVertexArray(null);
      S.ms = root.performance ? root.performance.now() - t0 : 0;
      return true;
    }

    // ---------------------------------------------------------------- the visualizer
    const tops = new Array(NB);
    function drawViz(o, dt) {
      const vz = o.viz, m = o.music, t = o.t, hh = H, k = vz.k, crown = k * (1 - vz.wide), wide = k * vz.wide;
      const CR = [1, 0.1, 0.1], AM = [1, 0.55, 0.12], WH = [1, 0.95, 0.88], CH = [0.82, 0.8, 0.79];
      const strobe = m.strobe > 0.5 ? 1 : 0, kicked = o.events.some((e) => e.type === 'kick'), dropped = o.events.some((e) => e.type === 'drop');
      kickRings = kickRings.filter((q) => t - q.t0 < (q.big ? 0.9 : 0.55));
      if (dropped) kickRings.push({ t0: t, big: true });
      const fountain = (x, y, s) => { for (let i = 0; i < 150; i++) { const a = (hash(i * 1.3 + S.frames) - 0.5) * 1.5, v = s * (0.9 + 1.7 * hash(i * 2.7 + 5)); spark(x + (hash(i * 4.1) - 0.5) * s * 0.3, y, Math.sin(a) * v, -Math.cos(a) * v, 0.9 + 0.9 * hash(i * 3.3 + 2), 2.5 + 3.5 * hash(i * 5.9), [WH, AM, CR, AM][i % 4], 0.5, s * 3.4); } };
      if (crown > 0.02) {
        // a ring of 48 chrome-capped bars standing on a floor of light above his palm, seen from a little above
        const R = Math.min(vz.r * hh, W * 0.2) * (0.9 + 0.1 * crown) * (1 + 0.05 * m.beat), cx = clamp(vz.x * hh, R * 1.38, W - R * 1.38), cy = vz.y * hh, tau = 0.44, ct = Math.cos(tau), st = Math.sin(tau), rl = vz.tilt, cr = Math.cos(rl), sr = Math.sin(rl);
        const rot = t * 0.5 + m.bar * 0.13 + m.drop * 3;
        const P3 = (x, y, z) => { const y2 = y * ct - z * st, z2 = y * st + z * ct, per = 1 / (1 + z2 * 0.24), sx = x * per, sy = -y2 * per; return [cx + (sx * cr - sy * sr) * R, cy + (sx * sr + sy * cr) * R, per, z2]; };
        const ell = (rad, y, c, kk, w, wave, al) => { let pv = null; for (let i = 0; i <= 72; i++) { const a = i / 72 * TAU, rr = rad * (1 + (wave ? wave(i / 72) : 0)), q = P3(Math.cos(a) * rr, y, Math.sin(a) * rr); if (pv) streak(pv[0], pv[1], q[0], q[1], w * q[2], c, kk * (0.45 + 0.55 * ss(1.2, -1.0, q[3])), 4, al === undefined ? 0.5 : al); pv = q; } };
        // the floor: a pool of crimson light, chrome rings, spokes
        dot(cx, cy + R * 0.2, R * 1.9, CR, 0.2 * crown * (0.6 + m.beat), 0.25);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + rot * 0.5, p0 = P3(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3), p1 = P3(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3); streak(p0[0], p0[1], p1[0], p1[1], R * 0.008, CR, 0.5 * crown * (0.4 + m.beat), 4, 0.3); }
        ell(0.8, 0, CR, 0.55 * crown, R * 0.01); ell(1.2, 0, CH, 0.95 * crown, R * 0.024); ell(1.3, 0, CR, 1.0 * crown * (0.5 + m.beat), R * 0.014);
        // the kick's shock ring runs out along the floor (the drop's is bigger and slower)
        if (kicked) kickRings.push({ t0: t });
        for (const q of kickRings) { const life = q.big ? 0.9 : 0.55, a = (t - q.t0) / life, e = 1 - (1 - a) * (1 - a), rad = 1.2 + (q.big ? 4.6 : 2.3) * e, kk = crown * (1 - a) * (1 - a); ell(rad, 0, CR, kk * 1.2, R * (q.big ? 0.16 : 0.1), null, 0.25); ell(rad, 0, a < 0.3 ? WH : AM, kk * 1.6, R * (q.big ? 0.05 : 0.034)); }
        const order = []; for (let i = 0; i < NB; i++) { const a = i / NB * TAU + rot; order.push([Math.sin(a), i, a]); }
        order.sort((p, q) => q[0] - p[0]);
        for (const [z, i, a] of order) {
          // (mirrored round the ring so the bass sits at the front and at the back)
          const bi = Math.min(NB - 1, Math.abs(((i * 2) % (NB * 2)) - NB)), v = spec[bi], pk = peak[bi], x = Math.cos(a), hgt = 0.14 + 1.55 * v * crown;
          const b0 = P3(x, 0, z), b1 = P3(x, hgt, z), w = R * 0.058 * b0[2], near = ss(1.1, -1.0, b0[3]), dim = (0.34 + 0.66 * near) * crown;
          const top = v > 0.78 ? WH : v > 0.42 ? AM : [1, 0.16, 0.1];
          // its mirror in the floor, its side (toward the middle of the ring), its face, its chrome cap
          const r1 = P3(x, -hgt * 0.5, z); quad(b0[0] - w, b0[1], b0[0] + w, b0[1], r1[0] - w, r1[1], r1[0] + w, r1[1], mul(CR, 0.3 * dim), [0, 0, 0], 3, 0.3, 0);
          const sx = -x * w * 0.95, sy = -w * 0.42;
          quad(b0[0] + sx - w, b0[1] + sy, b0[0] + sx + w, b0[1] + sy, b1[0] + sx - w, b1[1] + sy, b1[0] + sx + w, b1[1] + sy, mul([0.35, 0.02, 0.03], dim), mul(top, 0.3 * dim), 5, 0.95, 0.95);
          quad(b0[0] - w, b0[1], b0[0] + w, b0[1], b1[0] - w, b1[1], b1[0] + w, b1[1], mul([0.7, 0.03, 0.05], 0.6 * dim), mul(top, (0.62 + 0.5 * v + strobe * 0.2) * dim), 3, 0.95, 0.95);
          quad(b1[0] - w, b1[1], b1[0] + w, b1[1], b1[0] + sx - w, b1[1] + sy, b1[0] + sx + w, b1[1] + sy, mul(WH, 1.0 * dim), mul(CH, 0.75 * dim), 5, 1, 1);
          if (v > 0.45) dot(b1[0], b1[1] + sy * 0.5, w * (2.2 + 2.5 * v), top, 0.5 * dim * v, 0.3);
          const pq = P3(x, 0.22 + 1.55 * pk, z); quad(pq[0] - w, pq[1] - w * 0.3, pq[0] + w, pq[1] - w * 0.3, pq[0] - w, pq[1] + w * 0.3, pq[0] + w, pq[1] + w * 0.3, mul(CH, dim), mul(WH, dim), 5, 0.9);
          tops[i] = [b1[0], b1[1] + sy * 0.5, near];
        }
        // the inner ring is the waveform itself
        ell(0.52, 0.22, AM, crown * (0.8 + m.beat), R * 0.024, (u) => 0.35 * (spec[Math.floor(u * (NB - 1))] - 0.3) * Math.sin(u * TAU * 3 + t * 6));
        // the core: a crimson heart of light that beats
        const core = P3(0, 0.42 + 0.1 * m.beat, 0), cb = 0.5 + 0.8 * m.beat + 0.6 * m.drop;
        dot(core[0], core[1], R * (0.95 + 0.3 * m.beat), CR, crown * 0.3 * cb, 0.25); dot(core[0], core[1], R * (0.45 + 0.2 * m.beat), [1, 0.2, 0.1], crown * 0.75 * cb, 0.5); dot(core[0], core[1], R * (0.2 + 0.14 * m.beat + 0.2 * m.drop), WH, crown * (0.7 + 0.6 * m.beat));
        // lasers: every kick, beams leave the tops of the bars straight up (fanned a little), and fade
        lasers.forEach((l, i) => {
          if (kicked || dropped) { l.k = dropped ? 1.7 : 1.25; l.b = (Math.floor(hash(m.bar * 7.3) * NB) + i * 7) % NB; l.len = 3.6 + 2.6 * hash(m.bar + i * 9.7); }
          l.k = Math.max(0, l.k - dt / 0.42); if (l.k < 0.03 || l.b === undefined || !tops[l.b]) return;
          const p = tops[l.b], fan = (p[0] - cx) / R * 0.42, len = R * l.len * Math.min(1, 0.35 + l.k), ex = p[0] + (fan * cr + sr) * len, ey = p[1] + (fan * sr - cr) * len, c = i % 3 === 0 ? WH : i % 3 === 1 ? CR : AM, kk = Math.min(1.4, l.k) * crown;
          streak(p[0], p[1], ex, ey, R * 0.12, CR, kk * 0.55, 4, 0.2); streak(p[0], p[1], ex, ey, R * 0.03, c, kk * 1.5, 4, 0.5); dot(p[0], p[1], R * 0.16, WH, kk);
        });
        if (dropped) fountain(core[0], core[1], R * 2.6);
      }
      if (wide > 0.02 && vz.ends) {
        // the wide waveform between his palms: a ribbon of light with depth (the wave now in front, three older waves behind
        // and above it, each a filled sheet), a white-hot edge, its mirror under it
        const ax = vz.ends[0] * hh, ay = vz.ends[1] * hh, bx = vz.ends[2] * hh, by = vz.ends[3] * hh, L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, nx = uy, ny = -ux;
        const amp = Math.min(L * 0.42, hh * 0.17), N = 2 * NB;
        const val = (arr, j) => { const f = Math.abs(j / (N - 1) * 2 - 1); return arr[Math.min(NB - 1, Math.round(f * (NB - 1)))] * Math.sqrt(Math.sin(Math.PI * clamp(j / (N - 1), 0, 1))); };
        dot((ax + bx) / 2, (ay + by) / 2, L * 0.62, CR, 0.26 * wide * (0.5 + m.beat), 0.25);
        for (let li = 3; li >= 0; li--) {
          const arr = li ? echo[li - 1] : spec, sc = 1 - li * 0.1, off = li * amp * 0.2, dimL = wide * (1 - li * 0.24), inset = li * 0.035;
          let pb = null, pt = null, pv = 0;
          for (let j = 0; j < N; j++) {
            const s = inset + (1 - 2 * inset) * j / (N - 1), v = val(arr, j), h = (0.04 + v) * amp * sc, x0 = ax + ux * L * s + nx * off, y0 = ay + uy * L * s + ny * off - off * 0.35, tp = [x0 + nx * h, y0 + ny * h];
            if (pb) {
              const vm = (v + pv) / 2, top = vm > 0.62 || (strobe && !li) ? WH : vm > 0.36 ? AM : [1, 0.2, 0.12];
              quad(pb[0], pb[1], x0, y0, pt[0], pt[1], tp[0], tp[1], mul(CR, (li ? 0.1 : 0.2) * dimL), mul(top, (li ? 0.32 : 0.62 + 0.5 * vm) * dimL), 5, li ? 0.35 : 0.6, li ? 0.5 : 0.8);
              if (!li) quad(pb[0], pb[1], x0, y0, pb[0] - (pt[0] - pb[0]) * 0.6, pb[1] - (pt[1] - pb[1]) * 0.6 + 0, x0 - (tp[0] - x0) * 0.6, y0 - (tp[1] - y0) * 0.6, mul(CR, 0.36 * dimL), [0, 0, 0], 5, 0.4, 0);
              if (!li) streak(pt[0], pt[1], tp[0], tp[1], hh * 0.012, CR, dimL * (0.55 + 0.6 * m.beat), 4, 0.2);
              streak(pt[0], pt[1], tp[0], tp[1], hh * (li ? 0.0022 : 0.0042), li ? CR : WH, dimL * (li ? 0.7 : 0.95 + 0.5 * m.beat), 4, 0.45);
            }
            pb = [x0, y0]; pt = tp; pv = v;
          }
        }
        streak(ax, ay, bx, by, hh * 0.003, CH, wide * 0.9, 4, 0.4);
        for (const [x, y] of [[ax, ay], [bx, by]]) { dot(x, y, hh * 0.05 * (1 + 0.5 * m.beat), CR, wide * 0.7, 0.3); dot(x, y, hh * 0.026 * (1 + 0.5 * m.beat), WH, wide * 0.95); ringS(x, y, hh * 0.03 * (1 + m.beat), CR, wide * (0.6 + m.beat)); }
        if (kicked) kickRings.push({ t0: t, w: true });
        for (const q of kickRings) { const life = q.big ? 0.9 : 0.55, a = (t - q.t0) / life; for (const [x, y] of [[ax, ay], [bx, by]]) ringS(x, y, hh * (0.03 + (q.big ? 0.3 : 0.13) * a), a < 0.25 ? WH : CR, wide * (1 - a) * (1 - a) * 1.2); }
        if (dropped) fountain((ax + bx) / 2, (ay + by) / 2, L * 0.55);
      }
    }

    // ---------------------------------------------------------------- fire
    function drawFire(o, dt) {
      flushS();
      const fr = o.fire, hh = H, m = o.music, buf = new Float32Array(24);
      gl.useProgram(PF.p); gl.uniform2f(PF.u.uRes, W, H); gl.uniform1f(PF.u.uT, o.t);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tNoise); gl.uniform1i(PF.u.uNoise, 2);
      gl.bindVertexArray(vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, bS);
      // (the sprite buffer's layout is reused: place + uv, the other two attributes are constant here)
      const q = (ax, ay, bx, by, cx, cy, dx, dy, mode, k, z, w) => {
        const D = sdata; let i = 0;
        for (const [x, y, u, v] of [[ax, ay, 0, 0], [bx, by, 1, 0], [cx, cy, 0, 1], [cx, cy, 0, 1], [bx, by, 1, 0], [dx, dy, 1, 1]]) { D[i] = x; D[i + 1] = y; D[i + 2] = u; D[i + 3] = v; i += SV; }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, D.subarray(0, 6 * SV)); gl.uniform4f(PF.u.uF, mode, k, z, w); gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      for (const f of fr.flames) {
        const s = f.size * hh, w = s * 0.85, h = s * (1.9 + 0.5 * m.beat + 0.35 * m.level) * (0.4 + 0.6 * f.k), x = f.x * hh, y = f.y * hh + s * 0.12;
        q(x - w, y - h, x + w, y - h, x - w, y, x + w, y, 0, f.k * (1 + 0.35 * m.beat), f.lean, (f.id % 13) * 0.077);
        // embers rise off it
        if (hash(S.frames * 1.31 + f.id) < 0.55 * f.k) spark(x + (hash(S.frames) - 0.5) * s * 0.6, y - h * (0.3 + 0.4 * hash(S.frames * 2.1)), (hash(S.frames * 3.3) - 0.5) * s * 0.9 - f.lean * s, -s * (1.4 + 1.6 * hash(S.frames * 0.7)), 0.7 + 0.6 * hash(S.frames * 5.1), Math.max(1.5, s * 0.016), [1, 0.5 + 0.4 * hash(S.frames * 9.1), 0.12], 0.9, -s * 0.6);
      }
      for (const b of fr.balls) {
        const r = b.r * hh * (b.cam ? 2.3 : 2.6), x = b.x * hh, y = b.y * hh, sp = Math.hypot(b.vx, b.vy);
        if (b.cam || sp < 0.05) q(x - r, y - r, x + r, y - r, x - r, y + r, x + r, y + r, 1, 1.15 + 0.6 * b.a, 0, 0.31);
        else {
          // the quad turned so its +y is where it came from: the tail streams off the back
          const ux = -b.vx / sp, uy = -b.vy / sp, px = -uy, py = ux, tail = 1 + 1.6;
          q(x - px * r - ux * r, y - py * r - uy * r, x + px * r - ux * r, y + py * r - uy * r, x - px * r + ux * r * tail, y - py * r + uy * r * tail, x + px * r + ux * r * tail, y + py * r + uy * r * tail, 1, 1.25, 1, 0.57);
          if (hash(S.frames * 1.7) < 0.8) spark(x, y, -b.vx * hh * 0.25 + (hash(S.frames * 4.1) - 0.5) * r, -b.vy * hh * 0.25 + (hash(S.frames * 6.3) - 0.5) * r, 0.6, Math.max(1.5, r * 0.035), [1, 0.6, 0.15], 1.2, -r * 0.5);
        }
      }
      for (const b of fr.bursts) { const r = (b.r * 2.2 + 0.26) * hh; q(b.x * hh - r, b.y * hh - r, b.x * hh + r, b.y * hh - r, b.x * hh - r, b.y * hh + r, b.x * hh + r, b.y * hh + r, 2, 1.5, b.a, 0.83); }
    }

    // ---------------------------------------------------------------- the album card
    function mat(roll, pitch, yaw) {
      const cz = Math.cos(roll), sz = Math.sin(roll), cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
      // Rz * Rx * Ry, column-major for uniformMatrix3fv
      const a = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], b = [1, 0, 0, 0, cx, sx, 0, -sx, cx], c = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
      const mm = (p, q) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[j * 3 + i] = p[0 * 3 + i] * q[j * 3 + 0] + p[1 * 3 + i] * q[j * 3 + 1] + p[2 * 3 + i] * q[j * 3 + 2]; return r; };
      return mm(c, mm(b, a));
    }
    const ghosts = [];
    function drawCard(o) {
      flushS();
      const al = o.album, m = o.music, hh = H, TH2 = 0.045;
      const pose = { x: al.eat > 0 || al.mode === 'thrown' ? al.x * hh : clamp(al.x * hh, al.s * hh * 0.72, W - al.s * hh * 0.72), y: al.y * hh, s: al.s * hh, roll: al.roll, pitch: al.pitch, yaw: al.yaw + al.spin, k: al.k };
      // the rim glow behind it (crimson, it breathes with the beat), and a soft shadow so it stands off his picture
      const gk = al.k * (1 - al.eat);
      dot(pose.x, pose.y + pose.s * 0.05, pose.s * 1.05, [0, 0, 0], 0, 0);
      quad(pose.x - pose.s * 0.95, pose.y - pose.s * 0.9, pose.x + pose.s * 0.95, pose.y - pose.s * 0.9, pose.x - pose.s * 0.95, pose.y + pose.s, pose.x + pose.s * 0.95, pose.y + pose.s, mul([1, 0.08, 0.08], 0.5 * gk * (0.7 + 0.8 * m.beat)), mul([1, 0.08, 0.08], 0.5 * gk * (0.7 + 0.8 * m.beat)), 0, 0.25);
      flushS();
      gl.useProgram(PC.p); const U = PC.u;
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uT, o.t);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCover); gl.uniform1i(U.uCover, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tText); gl.uniform1i(U.uText, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tNoise); gl.uniform1i(U.uNoise, 2);
      gl.bindVertexArray(vaoG);
      const one = (p, ghost) => {
        const R = mat(p.roll, p.pitch, p.yaw);
        gl.uniformMatrix3fv(U.uR, false, new Float32Array(R)); gl.uniform3f(U.uCen, p.x, p.y, p.s);
        gl.uniform4f(U.uEat, al.hx * hh, al.hy * hh, Math.max(4, o.hole.r * hh), ghost ? 0 : al.eat);
        const gloss = 0.7 + p.yaw * 0.9 - p.pitch * 0.6 + 0.25 * Math.sin(o.t * 0.8);
        gl.uniform4f(U.uGl, gloss - Math.floor((gloss + 0.6) / 2.6) * 2.6, m.strobe, m.drop, ghost || 1);
        // the six faces (only those turned to him), then the title plate
        const h = TH2 / 2, F = [
          [0, [0, 0, h], [1, 0, 0], [0, 1, 0]], [1, [0, 0, -h], [-1, 0, 0], [0, 1, 0]],
          [2, [0.5, 0, 0], [0, 0, -TH2], [0, 1, 0]], [2, [-0.5, 0, 0], [0, 0, TH2], [0, 1, 0]],
          [2, [0, 0.5, 0], [1, 0, 0], [0, 0, -TH2]], [2, [0, -0.5, 0], [1, 0, 0], [0, 0, TH2]],
        ];
        for (const [type, A, Uv, Vv] of F) {
          const n = [Uv[1] * Vv[2] - Uv[2] * Vv[1], Uv[2] * Vv[0] - Uv[0] * Vv[2], Uv[0] * Vv[1] - Uv[1] * Vv[0]];
          const nz = R[2] * n[0] + R[5] * n[1] + R[8] * n[2], cz = R[2] * A[0] + R[5] * A[1] + R[8] * A[2], cxv = R[0] * A[0] + R[3] * A[1] + R[6] * A[2], cyv = R[1] * A[0] + R[4] * A[1] + R[7] * A[2];
          const nx = R[0] * n[0] + R[3] * n[1] + R[6] * n[2], ny = R[1] * n[0] + R[4] * n[1] + R[7] * n[2];
          if (nx * (0 - cxv) + ny * (0 - cyv) + nz * (3.4 - cz) <= 0) continue;      // turned away from the eye
          if (ghost && type !== 0 && type !== 1) continue;
          gl.uniform3f(U.uA, A[0], A[1], A[2]); gl.uniform3f(U.uU, Uv[0], Uv[1], Uv[2]); gl.uniform3f(U.uV, Vv[0], Vv[1], Vv[2]);
          gl.uniform4f(U.uK, type, p.k, type === 0 && coverOk ? 1 : 0, m.beat);
          gl.drawArrays(gl.TRIANGLES, 0, GN * GN * 6);
        }
        if (!ghost && text.w && al.eat < 0.05) {
          const tw = 1.18, th = tw * text.h / text.w;
          gl.uniform3f(U.uA, 0, -0.5 - 0.07 - th / 2, h); gl.uniform3f(U.uU, tw, 0, 0); gl.uniform3f(U.uV, 0, th, 0);
          gl.uniform4f(U.uK, 3, p.k * ss(0.55, 1, al.fly) * (R[8] > 0.2 ? 1 : 0), 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, GN * GN * 6);
        }
      };
      // where it just was: two faint cards behind it while it moves fast (the fly-in, a throw, a spin)
      const moved = ghosts.length ? Math.hypot(pose.x - ghosts[0].x, pose.y - ghosts[0].y) / pose.s + Math.abs(pose.yaw - ghosts[0].yaw) * 0.4 : 0;
      if (moved > 0.06 && al.eat === 0) for (let i = Math.min(ghosts.length, 2) - 1; i >= 0; i--) one(ghosts[i], (0.28 - i * 0.1) * Math.min(1, moved * 4));
      one(pose, 0);
      ghosts.unshift(pose); if (ghosts.length > 2) ghosts.pop();
    }

    const api = {
      canvas, draw, active: false,
      stats: () => ({ ms: S.ms, sprites: S.sprites, march: S.march, lost, sparks: sparks.length, floatTrail: hf, trailOk, cover: coverOk }),
      /** wait for everything the last draw asked of the graphics card (for measuring) */
      finish: () => { gl.finish(); },
      reset() { trailEnergy=S.trailLive=0;api.active=false;wasActive=false; tipsPrev.clear(); sparks.length = 0; kickRings = []; ghosts.length = 0; if (trailOk) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } },
    };
    return api;
  }
  return { create, NB };
});
