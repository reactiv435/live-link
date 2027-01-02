// THE SHARED MATERIAL of the masks (Dec 31): what a game engine calls PBR. Colour, height, normal, roughness, metal, occlusion
// and thinness come from maps made from real sculpts (kit/art); the light is one key lamp, one kicker and a small studio every
// mask mirrors, with the room behind him in his edges.
//   RVMaterial.GLSL                 the shader text a mask puts into its own program (struct Surf, mapsAt, normalOf, material ...)
//   RVMaterial.on(G)                one kit per canvas, made on the first call and shared by every part of the mask
//     .want('classic-face')         ask for a map set; it is read and decoded off the picture's path. Costs nothing when called again
//     .twin(p, vs, fs)              p is a mask's old program; fs has the line MARK where the shared text goes in. The program with the material is
//                                   made beside the picture, one at a time, from the first pick on: nobody waits for it
//     .pick(p, 'classic-face', o)   which of the two to draw with now: p until all parts of the mask are ready, then the new one
//     .bind(p, 'classic-face', o)   puts everything on its texture units and answers how much of the maps shows, 0..1 (0 = draw the old way)
//     .frame(t, o)                  once a picture: one upload or one step of a program at most, the studio, the room's colours, the quality level
//   RVMaskParts.material = false    everything off, the masks draw as before; RVMaskParts.materialLips / materialFace ... = false for a part
//   RVMaterial.ahead('classic')     reads the maps' files before they are wanted (js/host28/mask-ready.js, before the show)
//   RVMaterial.coreFace = false     Reactiv Core keeps another face (pbr/particles) and wears only the lips and lids of the material
//   RVMaterial.level                'auto' (the PC's speed decides: full, light, or the old drawing), 'full', 'light', 'old'
//   RVMaterial.swap = 'now'         for tests: the maps may come in in view. Otherwise only behind the page's cover
//   RVMaterial.show = 'col' | 'ht' | 'nrm' | 'rough' | 'metal' | 'ao' | 'thin'   one map alone on the mask (for the proof pictures)
//   RVMaterial.without = the same names, or 'det' | 'env'                         the finished mask with one map taken away
// A map that is missing or broken, or a program that fails: the whole mask keeps the old drawing (old lips on a new face looked wrong), one line in the console.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RVMaterial = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const UNIT = Object.freeze({ uMatCol: 4, uMatNrm: 5, uMatOrm: 6, uMatHt: 7, uMatDet: 8, uMatLut: 9, uStudio: 10, uWorldA: 11, uWorldB: 12 });
  const MARK = '//RV_MATERIAL\n', KEY = Object.freeze([1.08, 0.955, 0.810]), KICK = Object.freeze([0.42, 0.215, 0.120]);
  const MAPS = ['col', 'nrm', 'orm', 'ht'], NAMES = ['', 'col', 'ht', 'nrm', 'rough', 'metal', 'ao', 'thin', 'det', 'env', 'sun'], FADE = 0.4, WORLD = 0.80, KEEP = 2;
  const STUDIO = [128, 64, 32, 16, 8, 4], STUDIO_BYTES = 524160;
  // How much of an environment comes back, summed exactly for this shine formula: 32 x 32, x = roughness, y = sqrt(N.V) (kit/scratch/plan/envlut.py)
  const LUT = 'A94D3g/gINQzw0axWZ9qjnp+iW+WYqJWrUy2Q747xTTLLtAp1CTYINwd3hrhGOMV5RTmEugR6Q/qDusN7A3sDAPeA94P4B/UM8NGsVmfao56folvlmKiVqxMtkO+O8U0yy7QKdQk2CDcHd4a4RjjFeUU5hLoEekP6g7rDewN7AwG8gbvDdQdyzC+RK5XnWmMeX2IbpZholasS7VCvTrENMouzyjUJNgg2x3eGuAX4hXkE+US5xDoD+kO6Q3qDOoMDPEM8RDaG8YtuEGpVJpninh7h22VYKFVq0q1Qb06xDPKLc8o0yPXH9oc3RnfF+EV4xPkEeUQ5g/mDecN5wznCxXqFeoX3h/HLbQ/pVKWZYd2eIVrk16gU6tJtEC8OMMyySzOJ9Ii1h/ZG9sY3hbfFOAS4RDiD+MO4w3jDOML4wog3yDfIdomyDCzP6JRkmODdHWEaJJcn1GqR7M+uzfCMMgqzSXRIdUd1xraF9sV3RPeEd8Q3w7fDd8M3wveCt4KLNIs0i3PMcQ4skOfUo5jf3Nyg2WRWZ5OqUWyPLo1wS/HKcwk0CDTHNYZ2BbZFNoS2xDbD9sN2wzaC9kK2QrYCTvEO8Q7wj68Q65LnFeLZXx0boNhkVadS6hCsTq5M8AtxifLIs4e0RvTGNUV1hPXEdcP1w7WDdYL1QrTCtIJ0AhKtUq1S7NNr1ClVpdfh2p3d2qEXZFSnUinP7E3uTC/KsUlySHNHc8Z0RbSFNMS0xDTDtIN0QzQC84KzQnLCMkHW6RbpFujXKBfmmOOaYFycnxlh1mTTp5FqDywNbguvijEI8gfyxvNGM4VzxPPEc8Pzg3NDMwLygrICcYIxAfBB2yTbJNsk22Rb4xxhHZ5fGyDYI1UlkqgQak5sTG4K74mwiHGHckZyxbME8wRzA/LDsoMyAvGCsQJwgi/B70HugZ9gn2CfYJ+gH99gXeDb4dkjVmUT5tFozyrNbIuuCi9I8IexRvHF8gUyRLJEMgOxwzFC8MKwQm/CLwHuga3BrMFjnGOcY5xjnCPbpBqkmOUW5hSnEmiQKg4rjG0K7klviDBHMQYxRXGE8YQxQ7EDcMLwQq/Cb0Iuge3BrMGsAWsBZ5hnmGeYZ5gn1+fXKBXoVGjSqZCqTquM7Ittye7Ir4dwRrDFsQTxBHDD8INwQu/Cr0Juwi4B7UGsQatBaoEpgStUq1SrlGuUa5Qrk6uS69Gr0GwOrI0tC63KLojvR6/GsEXwhTCEcIPwQ3ADL4KvAm6CLcHswawBawFqASjBJ8EvEO8Q7xDvEO8QrxBvD+7PLs4uzO7LrwovSS/H8AbwRjCFMISwQ/BDcAMvgq8CbkItgeyBq8FqwWmBKIEnQOZA8k2yTbJNsk2yTbINcgzxzHGLsUrxSfEI8QfwxvDGMMVwxLCEMEOwAy+CrwJuQi2B7IGrwWqBaYEoQScA5gDkwPUK9Qr1CvUK9Qq1CrTKdIo0SbPI84gzB3KGskXxxTGEsQQww3BDL8KvQm6CLcHswavBasFpgShBJwDlwOSAo0C3iHeId4h3iHeId4g3SDcH9oe2BzWGtQY0RbOE8sRyQ/HDcQLwgq/CbwIuQe1BrEFrASnBKIDnQOYA5ICjAKHAucY5xjnGOcY5hjmGOUY5BjjF+AW3hXbE9cR1BDQDswMyQvGCsMIvwe7BrcGswWuBKkEpAOeA5kCkwKNAocCgQHuEe4R7hHuEe0R7RHsEesR6hHnEOUQ4Q/dDtkM1AvQCswJyAjEB8AGuwW2BbEErAOnA6EDmwKVAo8CiAKCAXwB8wzzDPMM8wzzDPIM8gzxDO8M7QzqC+cL4greCdkJ1AjPB8oGxQXABbsEtgSwA6oDpAKeApcCkQKKAYQBfQF3AfcI9wj3CPcI9wj3CPYI9Qj0CPII7wjrCOcH4gfdBtgG0gXNBccEwQS7A7UDrwOoAqICmwKUAY0BhgF/AXkBcgH6BfoF+gX6BfoF+gX5BfgF9wX1BfMF7wXrBeYF4QXbBNUEzwTJA8IDvAK1Aq4CpwKgAZkBkQGKAYMBewF0AW0B/AP8A/wD/AP8A/wD+wP7A/oD+AP1A/ID7gPqA+QD3wPYA9ICywLEArwCtQKtAaYBngGWAY4BhwF/AXcBcABpAP4B/gH+Af4B/gH9Af0B/AL7AvoC9wL0AvEC7QLnAuEC2wLUAs0CxQG9AbUBrQGlAZwBlAGMAYMBewBzAGwAZAD+Af4B/gH+Af4B/gH+Af0B/AH7AfkB9gHzAe8B6gHkAd0B1gHPAccBvgG2Aa0BpAGbAZIAiQCBAHgAcABoAGAA/wD/AP8A/wD/AP8A/gD+AP0A/AD6APgA9QHxAewB5gHgAdgB0AHIAb8BtgCtAKMAmgCQAIcAfgB1AGwAZABcAP8A/wD/AP8A/wD/AP8A/gD9APwA+wD5APYA8gDtAOgA4gDaANIAygDAALcArQCjAJkAjwCFAHsAcgBpAGEAWAD/AP8A/wD/AP8A/wD/AP4A/gD8APsA+QD3APMA7wDqAOMA3ADUAMsAwgC4AK0AowCYAI0AgwB5AG8AZgBdAFUA/wD/AP8A/wD/AP8A/wD+AP4A/QD7APoA9wD0APAA6wDlAN4A1gDNAMMAuQCuAKMAlwCMAIEAdwBtAGMAWgBRAP8A/wD/AP8A/wD/AP8A/gD+AP0A/AD6APgA9QDxAOwA5gDgANgAzwDFALoArgCjAJcAiwCAAHUAagBgAFcATgA=';

  const GLSL = `
#define RV_MAT 1
  uniform sampler2D uMatCol, uMatNrm, uMatOrm, uMatHt, uMatDet, uMatLut, uWorldA, uWorldB; uniform highp samplerCube uStudio;
  uniform vec4 uMatK;                 // x maps shown 0..1, y strength of the fine tile, z height shadow 0..1, w strength of the room's colours
  uniform float uWorldT, uMatPx; uniform vec3 uKeyL, uKickL; uniform ivec2 uMatShow;      // cross-fade of the two room pictures; one texel of the height map; the two lights; one map alone / one map taken away
  const float M_PI = 3.14159265; const vec3 K_DIR = vec3(-0.49923, 0.54915, 0.66897), W_DIR = vec3(0.89945, 0.11993, 0.41974);
  float sat(float x) { return clamp(x, 0.0, 1.0); }
  float sq(float x) { return x * x; }                                              // (never a power function: with x below 0 a real card answers with a hole in the picture)
  struct Surf { vec3 base, N, Ng, T; float rough, metal, ao, f0, coat, coatR, wet, skin, thin, aniso, shade, clear; };
  struct Maps { vec3 col; float ao, rough, metal, ht, thin, glow, sun; };      // sun: the key lamp's long shadow over a face that looks straight ahead
  float gFine = 1.0;      // how much of the fine tile this dot gets: polished glass almost none, a dry worn edge more than its share
  Surf surf() { return Surf(vec3(0.5), vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0), 0.5, 0.0, 1.0, 0.04, 0.0, 0.12, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0); }
  /** two surfaces, one light: blend them first and call material() once (every call is a whole lamp, room and world, also for the time a program needs to be made ready) */
  Surf blend(Surf a, Surf b, float k) { return Surf(mix(a.base, b.base, k), normalize(mix(a.N, b.N, k)), normalize(mix(a.Ng, b.Ng, k)), k < 0.5 ? a.T : b.T, mix(a.rough, b.rough, k), mix(a.metal, b.metal, k), mix(a.ao, b.ao, k), mix(a.f0, b.f0, k), mix(a.coat, b.coat, k), mix(a.coatR, b.coatR, k), mix(a.wet, b.wet, k), mix(a.skin, b.skin, k), mix(a.thin, b.thin, k), mix(a.aniso, b.aniso, k), mix(a.shade, b.shade, k), mix(a.clear, b.clear, k)); }
  /** the four maps of a set in one go. (Taken away for a proof = the map's own average, so only its picture is missing) */
  Maps mapsAt(vec2 uv, float bias) {
    vec4 h = texture(uMatHt, uv); vec3 q = texture(uMatOrm, uv, bias).xyz; Maps m = Maps(texture(uMatCol, uv).rgb, q.x, q.y, q.z, h.x, h.y, h.z, h.w);
    if (uMatShow.y > 0) {
      if (uMatShow.y == 1) m.col = textureLod(uMatCol, uv, 12.0).rgb; else if (uMatShow.y == 2) m.ht = 0.5; else if (uMatShow.y == 4) m.rough = textureLod(uMatOrm, uv, 12.0).y;
      else if (uMatShow.y == 5) m.metal = 0.0; else if (uMatShow.y == 6) { m.ao = 1.0; m.sun = 1.0; } else if (uMatShow.y == 7) m.thin = 0.0;
    }
    return m;
  }
  /** one map alone, for the proof pictures: true = c is the finished colour (undo of the picture's own curve: the numbers come out close to the file's) */
  bool showMap(Maps m, vec3 n, inout vec3 c) {
    if (uMatShow.x == 0) return false; int k = uMatShow.x;
    vec3 v = k == 1 ? pow(m.col, vec3(1.0 / 2.2)) : k == 3 ? n * 0.5 + 0.5 : vec3(k == 2 ? m.ht : k == 4 ? m.rough : k == 5 ? m.metal : k == 6 ? m.ao : k == 10 ? m.sun : m.thin);
    v = pow(clamp(v, 0.0, 0.93), vec3(2.2)); c = -log(1.0 - min(v, 0.93)); return true;
  }
  // the tangent is made once on the resting mesh and carried by the model matrix
  vec3 tangentOf(vec3 T, vec3 N) { T -= N * dot(N, T); float l = dot(T, T); return l > 1e-6 ? T * inversesqrt(l) : normalize(cross(vec3(0.0, 1.0, 0.13), N)); }
  // map normal and the tiling fine relief. spread = how much relief was averaged away at this distance: it goes into the roughness, so nothing sparkles
  vec3 normalOf(vec2 uv, vec3 N, vec3 T, vec2 duv, float k, float bias, out float spread, out float dRough) {
    vec3 m = (texture(uMatNrm, uv, bias).xyz * 255.0 - 128.0) / 127.0; float len = clamp(length(m), 0.05, 1.0); vec2 dn = vec2(0.0); dRough = 0.0;
    spread = min(max(0.0, 2.0 * (1.0 - len) / len - 0.011), 0.18);          // 0.011: what 8-bit rounding alone makes up
    if (uMatShow.y == 3) { m = vec3(0.0, 0.0, 1.0); len = 1.0; spread = 0.0; }
    if (uMatK.y > 0.003 && uMatShow.y != 8) { vec3 d = texture(uMatDet, duv).xyz; dn = (d.xy * 255.0 - 128.0) / 127.0 * uMatK.y * gFine; dRough = (d.z - 0.502) * uMatK.y * gFine; }
    m = normalize(vec3(m.xy / len * k + dn, max(m.z / len, 0.05))); return normalize(T * m.x + cross(N, T) * m.y + N * m.z);
  }
  float roughOf(float r, float spread, float dRough) { return clamp(sqrt(sqrt(min(1.0, r * r * r * r + spread))) + dRough, 0.05, 1.0); }
  /** the key lamp's shadow from the height map: two short steps towards the lamp */
  float heightShade(vec2 uv, vec3 N, vec3 T, float h0, float reach, float k) {
    if (uMatK.z < 0.01 || uMatShow.y == 2) return 1.0; vec3 B = cross(N, T); vec2 l = vec2(dot(T, K_DIR), -dot(B, K_DIR)) / max(dot(N, K_DIR), 0.35) * reach;
    float h = max(texture(uMatHt, uv + 0.45 * l).x - h0 - 0.010, texture(uMatHt, uv + l).x - h0 - 0.022); return 1.0 - sat(h * k) * uMatK.z;
  }
  // how deep a point lies below (+) or stands above (-) the ground round it, read from the height map: colour gathers in hollows, crests are worn
  float hollow(vec2 uv, float h0, float lod) { return uMatK.z < 0.01 || uMatShow.y == 2 ? 0.0 : (textureLod(uMatHt, uv, lod).x - h0) * uMatK.z; }
  vec2 envAB(float r, float nv) { return texture(uMatLut, (vec2(r, sqrt(nv)) * 31.0 + 0.5) / 32.0).rg; }
  vec3 studio(vec3 R, float r) { return uMatShow.y == 9 ? vec3(0.0) : textureLod(uStudio, R, r * 4.0).rgb; }     // levels 0..4 = roughness 0..1
  vec3 studioD(vec3 N) { return uMatShow.y == 9 ? vec3(0.0) : textureLod(uStudio, N, 5.0).rgb; }                 // level 5 = soft light from all sides
  vec3 worldAt(vec3 R, float r) {                                                  // the room he stands in, seen in his edges only
    vec3 o = vec3(0.0); float edge = uMatK.w * smoothstep(0.25, 0.75, abs(R.x)) * smoothstep(0.55, -0.15, R.z);
    if (edge > 0.004) {
      vec2 p = 0.5 + vec2(0.46 * R.x, 0.44 * R.y); float l = 2.0 + 3.0 * r; vec3 c = mix(textureLod(uWorldA, p, l).rgb, textureLod(uWorldB, p, l).rgb, uWorldT); float m = max(c.r, max(c.g, c.b));
      if (!(isnan(c.r + c.g + c.b) || isinf(m))) {      // one broken dot anywhere in the last picture must not black out the face
        c = max(c - 0.35 * min(c.r, min(c.g, c.b)), 0.0) * 3.4; m = max(c.r, max(c.g, c.b)); o = c * min(1.0, 2.6 / max(m, 1e-4)) * edge;      // (a room is far brighter than its picture; its colour counts, not its grey)
      }
    }
    return o;
  }
  vec3 cool(vec2 p) { vec3 c = mix(textureLod(uWorldA, p, 4.0).rgb, textureLod(uWorldB, p, 4.0).rgb, uWorldT); return isnan(c.r + c.g + c.b) || isinf(max(c.r, max(c.g, c.b))) ? vec3(0.0) : max(c - 0.75 * min(c.r, min(c.g, c.b)), 0.0); }
  float gRim = 0.0;      // how near this dot lies to the outline of the WHOLE head, 0..1. The mask says it (rimOf): only there the room's own colour may touch him, never on a nose or a cheek
  float rimOf(vec3 headN, vec3 V) { return smoothstep(0.46, 0.12, dot(headN, V)); }      // headN: the normal of the plain round head. 0.46 = the outer tenth of its width
  vec3 roomLamp(vec3 N) {                                                         // the colour of his room on the side a plane looks to, as a lamp: its strongest colour, not its average grey. Only cool light counts (violet, cyan, blue, pink): warm light he has from the kicker, and the embers in a black room are no lamp
    float x = 0.5 + 0.40 * sign(N.x); vec3 a = cool(vec2(x, 0.58)), b = cool(vec2(x, 0.80)), c = a * a.b + b * b.b + 1e-5;      // two places of that side, the cooler one leads: a dark corner does not put the lamp out
    return c / max(c.r, max(c.g, c.b)) * smoothstep(0.025, 0.14, max(a.b, b.b));
  }
  /** the room's rim on a finished surface: tinted by the material's own colour (a ruby edge under violet light is wine red, not violet), so relief and dirt stay in it */
  vec3 roomRim(Surf s, float nv, float so) {
    vec3 c = vec3(0.0); float side = uMatK.w * gRim * smoothstep(0.30, 0.85, abs(s.N.x)) * sq(1.0 - nv); if (side > 0.002) c = roomLamp(s.N) * side * (s.base * 2.2 + 0.055 * max(s.coat, s.wet) + 0.02) * so;
    return c;
  }
  float specAO(float nv, float ao, float a) { return sat(pow(nv + ao, exp2(-16.0 * a - 1.0)) - 1.0 + ao); }
  vec3 colorAO(float ao, vec3 b) { vec3 A = 2.0404 * b - 0.3324, B = -4.7951 * b + 0.6417, C = 2.7552 * b + 0.6903; return max(vec3(ao), ((ao * A + B) * ao + C) * ao); }
  // one light: GGX, height-correlated Smith, Schlick. an = -1..1 stretches the shine along or across T
  vec3 ggx(vec3 N, vec3 T, vec3 V, vec3 L, float a, float an, vec3 F0, float cap) {
    vec3 H = normalize(L + V), B = cross(N, T); float nl = sat(dot(N, L)), nv = max(dot(N, V), 1e-3), nh = sat(dot(N, H)), vh = sat(dot(V, H));
    float at = max(a * (1.0 + an), 0.002), ab = max(a * (1.0 - an), 0.002), a2 = at * ab;
    vec3 q = vec3(ab * dot(T, H), at * dot(B, H), a2 * nh); float w2 = a2 / max(dot(q, q), 1e-9), D = a2 * w2 * w2 / M_PI;
    float gv = nl * length(vec3(at * dot(T, V), ab * dot(B, V), nv)), gl = nv * length(vec3(at * dot(T, L), ab * dot(B, L), nl));
    vec3 F = F0 + (sat(50.0 * max(F0.r, max(F0.g, F0.b))) - F0) * pow(1.0 - vh, 5.0), s = D * 0.5 / max(gv + gl, 1e-5) * F * M_PI * nl;
    return s / (1.0 + max(s.r, max(s.g, s.b)) / cap);                               // soft cap, before the edge smoothing averages it
  }
  // the key lamp is a long soft box from the upper left to over the lens: a shine sees the point of it that lies nearest to its mirror ray
  vec3 lampFor(vec3 R) {
    const vec3 A = vec3(-0.660, 0.500, 0.560), D = vec3(0.640, 0.100, 0.240); float rd = dot(R, D), t = (dot(R, A) * rd - dot(A, D)) / max(dot(D, D) - rd * rd, 1e-3); return normalize(A + D * sat(t));
  }
  // a stretched lamp may not send back more light than it gives: the same energy, spread over its length (tests: swarm-kit-energy)
  float lampK(float a) { return a / (a + 0.195); }
  /** the kicker is a warm lamp on metal, an ember red one on everything else: orange light on dull red enamel comes out as ochre dirt */
  vec3 kickOf(Surf s) { return uKickL * mix(vec3(0.92, 0.46, 0.40), vec3(1.0), s.metal); }
  /** the light level: one diffuse colour per lamp, and one shine and one mirror look-up per dot. Where a clear layer lies on top, that one shine takes over its smoothness */
  vec3 materialLite(Surf s, vec3 V) {
    float cl = max(s.coat, s.wet), k = smoothstep(0.12, 0.65, cl), cw = step(s.coat, s.wet), nv0 = clamp(dot(s.N, V), 1e-3, 1.0), r = clamp(mix(s.rough, s.coatR, k), 0.089, 1.0), a = r * r + 0.02;
    vec3 N = normalize(mix(s.N, s.Ng, k * mix(0.55, 0.20, cw) * (1.0 - step(0.001, s.clear)))), F0 = mix(mix(vec3(s.f0), s.base, s.metal), vec3(mix(0.043, 0.020, cw)), k); float nv = clamp(dot(N, V), 1e-3, 1.0), w1 = mix(1.0, cl, k); vec2 ab = envAB(r, nv); vec3 Es = F0 * ab.x + ab.y;
    vec3 Nd = normalize(mix(s.N, s.Ng, 0.40 * s.skin)), w = vec3(0.30, 0.12, 0.09) * s.skin, q = 1.0 / ((1.0 + w) * (1.0 + w)); float n1 = dot(Nd, K_DIR), n2 = dot(Nd, W_DIR), so = specAO(nv0, s.ao, a);
    vec3 d = uKeyL * (clamp((n1 + w) * q, 0.0, 1.0) * mix(s.shade, 1.0, 0.35 * s.skin) + s.thin * s.skin * vec3(1.0, 0.12, 0.08) * sat(0.25 - 0.6 * n1)) + kickOf(s) * (clamp((n2 + w) * q, 0.0, 1.0) + s.thin * s.skin * vec3(1.0, 0.12, 0.08) * sat(0.25 - 0.6 * n2));
    vec3 c = s.base * (1.0 - s.metal) * (1.0 - Es) * (d * mix(1.0, s.ao, 0.45) + studioD(Nd) * s.ao), R = reflect(-V, N), L = lampFor(R), H = normalize(L + V);
    float nl = sat(dot(N, L)), nh = sat(dot(N, H)), a2 = a * a, t = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (M_PI * t * t), vis = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-3), f5 = 1.0 - sat(dot(V, H)); f5 *= f5 * f5 * f5 * f5;
    vec3 sp = D * vis * (F0 + (1.0 - F0) * f5) * M_PI * nl; sp /= 1.0 + max(sp.r, max(sp.g, sp.b)) / mix(5.0, 9.0, s.metal);
    c += roomRim(s, nv0, so);
    return c + w1 * (sp * lampK(a) * uKeyL * s.shade * mix(1.0, s.ao, 0.65) * mix(1.0, s.clear > 0.001 ? s.clear : 1.0, k) + Es * studio(R, r) * so);
  }
  /** everything a surface sends back: lamp, kicker, studio and room; a clear layer (enamel's coat or water) lies on top.
      The light level (uMatK.z = 0) goes to materialLite above */
  vec3 material(Surf s, vec3 V) {
    s.ao = sat(s.ao); s.shade = sat(s.shade); s.wet = sat(s.wet); s.coat = sat(s.coat); s.thin = sat(s.thin); s.metal = sat(s.metal); s.base = clamp(s.base, 0.0, 1.0); if (uMatK.z < 0.01) return materialLite(s, V);      // values handed over from the corners overshoot at a triangle's edge: openness above 1 made single hot red dots
    float cl = max(s.coat, s.wet); vec3 kick = kickOf(s);
    float nv = clamp(dot(s.N, V), 1e-3, 1.0), r = clamp(s.rough, 0.089, 1.0), a = r * r;
    vec3 F0 = mix(vec3(s.f0), s.base, s.metal), dif = s.base * (1.0 - s.metal); vec2 ab = envAB(r, nv); float E = max(ab.x + ab.y, 0.05);
    vec3 Es = F0 * ab.x + ab.y, comp = 1.0 + F0 * (1.0 / E - 1.0), keep = dif * (1.0 - Es), c = vec3(0.0);
    float cap = mix(5.0, 9.0, s.metal), so = specAO(nv, s.ao, a), dark = mix(1.0, s.ao, 0.65); vec3 R = reflect(-V, s.N);
    for (int i = 0; i < 2; i++) {
      vec3 L = i == 0 ? K_DIR : W_DIR, I = (i == 0 ? uKeyL : kick); float sh = i == 0 ? s.shade : 1.0;
      vec3 n3 = vec3(dot(mix(s.N, s.Ng, 0.75 * s.skin), L), dot(mix(s.N, s.Ng, 0.40 * s.skin), L), dot(mix(s.N, s.Ng, 0.15 * s.skin), L));   // red light travels furthest, so it sees the smoothest skin
      vec3 w = vec3(0.30, 0.12, 0.09) * s.skin, d = clamp((n3 + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0) * mix(sh, 1.0, 0.35 * s.skin);
      d += s.thin * s.skin * vec3(1.0, 0.12, 0.08) * sat(0.25 - 0.6 * n3.x);          // light through the thin edge
      c += keep * I * d * mix(1.0, s.ao, 0.45);
    }
    float al = a + 0.03;      // + 0.03: the key is a soft box, not a pin
    c += ggx(s.N, s.T, V, lampFor(R), al, s.aniso, F0, cap) * lampK(al) * comp * uKeyL * s.shade * dark;
    c += ggx(s.N, s.T, V, W_DIR, a + 0.05, s.aniso, F0, cap) * comp * kick * dark;
    if (abs(s.aniso) > 0.01) { vec3 t = s.aniso > 0.0 ? cross(s.N, s.T) : s.T, g = cross(cross(t, V), t); R = reflect(-V, normalize(mix(s.N, normalize(g), abs(s.aniso) * sat(5.0 * r)))); }
    c += keep * (studioD(s.N) + 0.35 * gRim * worldAt(s.N, 1.0)) * mix(vec3(s.ao), colorAO(s.ao, s.base), s.skin); c += Es * comp * (studio(R, r) + gRim * worldAt(R, r)) * so;
    if (uMatK.w > 0.01) {      // the lamps of his room stand behind him, left and right: planes that turn away catch their colour, most of all metal and wet or polished skin
      c += roomRim(s, nv, so);
    }
    // clear layers: enamel's coat (f0 0.043) or water (0.020). They follow the smooth surface, not the fine relief
    if (cl > 0.004) {
      float cw = step(s.coat, s.wet), cr = s.coatR, f = mix(0.043, 0.020, cw), ca = cr * cr + mix(0.018, 0.010, cw);
      vec3 Nc = normalize(mix(s.Ng, s.N, mix(0.45, 0.80, cw) * (1.0 - step(0.001, s.clear)))); float cs = s.clear > 0.001 ? s.clear : 1.0; float cv = clamp(dot(Nc, V), 1e-3, 1.0); vec2 cb = envAB(cr, cv); float Fc = (f * cb.x + cb.y) * cl;
      c *= (1.0 - Fc) * (1.0 - Fc); vec3 Rc = reflect(-V, Nc); c += Fc * (studio(Rc, cr) + gRim * worldAt(Rc, cr)) * so;
      c += cl * ggx(Nc, s.T, V, lampFor(Rc), ca, 0.0, vec3(f), 6.0) * lampK(ca) * uKeyL * s.shade * cs * dark;
    }
    return c;
  }
`;

  // ------------------------------------------------------------------------------------------------ numbers that can be tested
  const packN = (n) => { const l = Math.hypot(n[0], n[1], n[2]) || 1; return n.map((x) => Math.round(x / l * 127 + 128)); };
  const unpackN = (b) => b.map((x) => (x - 128) / 127);
  const bytes = (s) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', o = []; let v = 0, n = 0; for (const c of s) { const k = A.indexOf(c); if (k < 0) continue; v = (v << 6 | k) & 0xffffff; n += 6; if (n >= 8) { n -= 8; o.push(v >> n & 255); } } return new Uint8Array(o); };
  /** the table as the shader reads it: [scale, bias] at a roughness and N.V */
  let lut = null; const table = () => lut || (lut = bytes(LUT));
  const envAB = (r, nv) => { const t = table(), x = Math.max(0, Math.min(1, r)) * 31, y = Math.sqrt(Math.max(0, Math.min(1, nv))) * 31, i = Math.min(30, Math.floor(x)), j = Math.min(30, Math.floor(y)), a = x - i, b = y - j, q = (c, d, k) => t[(d * 32 + c) * 2 + k] / 255; return [0, 1].map((k) => (q(i, j, k) * (1 - a) + q(i + 1, j, k) * a) * (1 - b) + (q(i, j + 1, k) * (1 - a) + q(i + 1, j + 1, k) * a) * b); };
  /** one tangent per point from places, normals and UVs: along +u. Triangles without an area say nothing; a point without a word gets a side of its own */
  function normals(pos, index) {
    const o = new Float32Array(pos.length); for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (let k = 0; k < 3; k++) { o[a + k] += m[k]; o[b + k] += m[k]; o[c + k] += m[k]; } }
    for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; } return o;
  }
  /** the back of a head that belongs to THIS face: the round skull, drawn out to just under the face's own outline all round (or one looks in
   *  through the gap at the temple), and hollow behind eyes, nose and mouth. rest: the face at rest, rim: 0 on the face .. 1 on its turned-in edge */
  function backOfHead(S, rest, rim, A = 72, B = 44) {
    const N = 96, th = new Float64Array(N), rr = new Float64Array(N), TAU = Math.PI * 2, sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    const to = (x, y, z) => { const q = [(x - S.c[0]) / S.r[0], (y - S.c[1]) / S.r[1], (z - S.c[2]) / S.r[2]], r = Math.hypot(...q) || 1e-9; return [r, Math.acos(Math.max(-1, Math.min(1, q[2] / r))), Math.atan2(q[1], q[0])]; };
    for (let i = 0; rest && i < rim.length; i++) { if (rim[i] < 0.10 || rim[i] > 0.70) continue; const p = to(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]), k = Math.floor((p[2] / TAU + 1) * N) % N; if (p[1] > th[k]) { th[k] = p[1]; rr[k] = p[0]; } }
    const seen = [...th.keys()].filter((k) => th[k] > 0); if (seen.length < 12) return null;      // (no face to meet)
    for (let k = 0; k < N; k++) if (!(th[k] > 0)) { let a = 1, b = 1; while (!seen.includes((k - a + N) % N)) a++; while (!seen.includes((k + b) % N)) b++; const i = (k - a + N) % N, j = (k + b) % N, f = a / (a + b); th[k] = th[i] * (1 - f) + th[j] * f; rr[k] = rr[i] * (1 - f) + rr[j] * f; }
    for (let it = 0; it < 3; it++) for (const a of [th, rr]) { const c = a.slice(); for (let k = 0; k < N; k++) a[k] = 0.25 * c[(k + N - 1) % N] + 0.5 * c[k] + 0.25 * c[(k + 1) % N]; }
    const at = (a, ps) => { const x = (ps / TAU + 1) * N - 0.5, i = Math.floor(x), f = x - i; return a[(i + N) % N] * (1 - f) + a[(i + 1) % N] * f; };
    const p = [], n = new Float64Array((A + 1) * (B + 1) * 3), ix = [];
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const a = j / B * Math.PI, b = i / A * TAU, u = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], t = Math.acos(Math.max(-1, Math.min(1, u[2]))), ps = Math.atan2(u[1], u[0]), d = t - at(th, ps), y = S.c[1] + u[1] * S.r[1];
      const up = sm((y + 0.95) / 0.55), r = 1 + (at(rr, ps) - 0.024 - 1) * Math.exp(-Math.pow(Math.max(d, 0) / 0.42, 2)) * up, hy = sm((y - 0.66) / 0.24), in1 = up * sm((-d - 0.03) / 0.22) + 1 - up, flat = u[2] > 0 ? 1 - 0.58 * (1 - hy) * in1 : 1;
      p.push(S.c[0] + u[0] * S.r[0] * r, S.c[1] + u[1] * S.r[1] * r, S.c[2] + u[2] * S.r[2] * r * flat);
    }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    for (let f = 0; f < ix.length; f += 3) { const [a, b, c] = [ix[f] * 3, ix[f + 1] * 3, ix[f + 2] * 3], e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), g = [0, 1, 2].map((k) => p[c + k] - p[a + k]), q = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[v + k] += q[k]; }
    for (let j = 0; j <= B; j++) { const a = j * (A + 1) * 3, b = a + A * 3; for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = n[a + k] + n[b + k]; }
    const out = new Float32Array(n.length); for (let v = 0; v < n.length; v += 3) { const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1, o = n[v] * (p[v] - S.c[0]) + n[v + 1] * (p[v + 1] - S.c[1]) + n[v + 2] * (p[v + 2] - S.c[2]) < 0 ? -1 : 1; for (let k = 0; k < 3; k++) out[v + k] = o * n[v + k] / l; }
    return { p: Float32Array.from(p), n: out, ix: Uint16Array.from(ix) };
  }
  /** map place and, third, how far each point lies inside the face's outline (0 = on it), in head units: there the face runs into the back of the head */
  function withEdge(uv, rest, rim) {
    const at = []; for (let i = 0; i < rim.length; i++) if (rim[i] > 0.10 && rim[i] < 0.3) at.push(i); at.sort((a, c) => rest[a * 3 + 1] - rest[c * 3 + 1]);      // (by height: only the ones near enough are looked at. Every point against every point stood still for a tenth of a second)
    const n = at.length, E = new Float64Array(n * 3); at.forEach((i, k) => { E[k * 3] = rest[i * 3]; E[k * 3 + 1] = rest[i * 3 + 1]; E[k * 3 + 2] = rest[i * 3 + 2]; });
    const o = new Float32Array(rim.length * 3); for (let i = 0; i < rim.length; i++) {
      let d = rim[i] >= 0.10 ? 0 : 1; const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]; if (d) {
        let a = 0, c = n; while (a < c) { const m = (a + c) >> 1; if (E[m * 3 + 1] < y) a = m + 1; else c = m; } let up = a, dn = a - 1;
        for (;;) { const u = up < n ? E[up * 3 + 1] - y : 9, v = dn >= 0 ? y - E[dn * 3 + 1] : 9, h = Math.min(u, v); if (h * h >= d) break; const k = (u < v ? up++ : dn--) * 3, q = (x - E[k]) ** 2 + (y - E[k + 1]) ** 2 + (z - E[k + 2]) ** 2; if (q < d) d = q; }
      }
      o[i * 3] = uv[i * 2]; o[i * 3 + 1] = uv[i * 2 + 1]; o[i * 3 + 2] = Math.sqrt(d);
    }
    return o;
  }
  function tangents(pos, nrm, uv, index, out) {
    nrm = nrm || normals(pos, index); const n = pos.length / 3, t = new Float64Array(n * 3); out = out || new Float32Array(n * 3);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i + 1], c = index[i + 2], u1 = uv[b * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], u2 = uv[c * 2] - uv[a * 2], v2 = uv[c * 2 + 1] - uv[a * 2 + 1], d = u1 * v2 - u2 * v1; if (!(Math.abs(d) > 1e-12)) continue;
      const s = Math.sign(d); for (let k = 0; k < 3; k++) { const x = s * ((pos[b * 3 + k] - pos[a * 3 + k]) * v2 - (pos[c * 3 + k] - pos[a * 3 + k]) * v1); t[a * 3 + k] += x; t[b * 3 + k] += x; t[c * 3 + k] += x; }
    }
    for (let i = 0; i < n; i++) {
      const q = i * 3, N = [nrm[q], nrm[q + 1], nrm[q + 2]]; let T = [t[q], t[q + 1], t[q + 2]], dt = T[0] * N[0] + T[1] * N[1] + T[2] * N[2]; T = T.map((x, k) => x - N[k] * dt); let l = Math.hypot(...T);
      if (!(l > 1e-9)) { T = [N[2] + 1e-3, 0, -N[0]]; dt = T[0] * N[0] + T[2] * N[2]; T = T.map((x, k) => x - N[k] * dt); l = Math.hypot(...T) || 1; if (!(l > 1e-6)) { T = [1, 0, 0]; l = 1; } }
      for (let k = 0; k < 3; k++) out[q + k] = T[k] / l;
    }
    return out;
  }
  const allowed = (part) => { const P = root.RVMaskParts; return !(P && (P.material === false || (part && P['material' + part] === false))); };
  const warn = (s) => { if (typeof console !== 'undefined') console.warn(s); };

  /** when to draw the lighter way, and when to go back to the old drawing. The app's own judge (js/v9/spell-pace.js) says that pictures come late;
   *  this asks whether the lighter way helps. If it does not, the page simply runs at that rate (30 or 24 on purpose) and the full way comes back
   *  at once. What is normal here is learnt while the OLD drawing is on (maps = false); where nobody has seen that, a page slower than SLOW from
   *  the start tries the lighter way once. plain(): also the lighter way stays under 27 pictures a second for STAY seconds: the old drawing is
   *  wanted, and the kit changes to it at the next cut. Is that no faster either, the maps come back at the cut after it.
   *  hold(until): something is being made ready, what happens until then says nothing. All times in seconds on the wall clock */
  function pacer(create, o = {}) {
    const LEARN = 30, SEE = [0.7, 1.7], REST = o.rest || 3, SLOW = 1 / 45, LIMIT = 1 / 27, STAY = 20;
    let P = create(), gaps = [], last = NaN, until = -1, light = false, since = 0, was = 0, sure = false, good = 0, rest = REST, back = -1e9, learnt = false;
    let big = 0, mode, old = [], base = 0, tired = 0, avg = 0, useless = false, plain = false, before = 0, oldAt = NaN, calm = 0, wait = 600, deaf = -1e9;
    const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0, fresh = (g) => { P = create(); if (g.length > 7) P.page(g); };
    const on24 = () => useless && !(base && base < 1 / 32) && Math.abs(avg - 1 / 24) < 0.0016;      // (a page somebody runs at 24 on purpose)
    /** the old drawing is on: what this PC can do without the maps */
    function plainly(t, gap) {
      old.push(gap); if (old.length > 120) old.shift(); if (old.length < 45) return light; const m = mid(old); if (!base || m < base) base = m;
      if (!plain) return light; if (oldAt !== oldAt) oldAt = t;
      if (t - oldAt > 6 && m > before * 0.88) { plain = false; deaf = t + 900; }      // no faster than his maps: they were not to blame
      else { calm = m < 1 / 40 ? calm + gap : 0; if (calm > wait) { plain = false; calm = 0; wait = Math.min(7200, wait * 2); light = true; sure = true; was = before; rest = 60; good = 0; } }      // ten quiet minutes: once more, and less often every time
      return light;
    }
    return {
      hold(t) { until = Math.max(until, t); },
      light: () => light, plain: () => plain,
      frame(t, maps) {
        const gap = t - last; last = t; if (!(gap > 0.002)) return light;
        if (maps !== mode) { mode = maps; gaps = []; old = []; oldAt = NaN; tired = 0; avg = 0; if (maps !== undefined) until = Math.max(until, t + 0.5); if (maps && base && !learnt) { P.page(new Array(8).fill(base)); learnt = true; } }
        big = gap > 0.1 ? big + 1 : 0;
        if (gap > 0.1 && (gap > 0.5 || big < 6)) { until = Math.max(until, t + 1); if (big < 2) gaps = []; good = 0; return light; }      // a standstill is somebody's work, not the rate. Six in a row are the rate
        if (t < until && big < 6) { gaps = []; return light; }
        if (maps === false) return plainly(t, gap);
        avg = avg ? avg + (gap - avg) * Math.min(1, gap / 1.5) : gap; tired = avg > LIMIT && !on24() ? tired + gap : Math.max(0, tired - 2 * gap);
        if (maps && !plain && tired > STAY && t > deaf) { plain = true; before = avg; calm = 0; }
        gaps.push(gap); if (gaps.length > 120) gaps.shift();
        if (!light) {
          if (!learnt) {
            if (gaps.length < LEARN) return light; learnt = true; P.page(gaps);
            if (maps && mid(gaps) > SLOW) { was = mid(gaps); light = true; since = t; sure = false; good = 0; gaps = []; }      // slow from the first picture on, or 30 on purpose: a moment of the lighter way tells
            return light;
          }
          if (P.frame(t) > 0) { was = mid(gaps.slice(-24)); light = true; since = t; sure = false; good = 0; gaps = []; rest = t - back < 8 ? Math.min(320, rest * 2) : REST; }
          return light;
        }
        if (!sure) {      // tried for a moment: did it help?
          if (t - since < SEE[0]) { gaps = []; return light; } if (t - since < SEE[1]) return light;
          useless = mid(gaps) > was * 0.88; if (useless) { fresh(gaps); light = false; rest = REST; } else sure = true;
          return light;
        }
        good = gap < was * 0.88 ? good + gap : Math.max(0, good - 2 * gap);
        if (good >= rest) { light = false; back = t; fresh(gaps); }
        return light;
      },
    };
  }

  /** the music and the mood in his gold and in the fire behind the glass. step() once a picture: { kick 0..1, power, gold, glow, fire, bass }.
   *  A kick lights the gold at once and is gone in a third of a second; never more than three times a second, however fast the kicks come.
   *  A frown is a red heat, raised brows pale bright gold. A host's own colour (pal.custom) colours the fire */
  function life() {
    const REST3 = 0.345, mix3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), up = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, num = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
    let k = 0, hit = -9, last = NaN, low = 1, frown = 0, raised = 0;
    return { step(t, A = {}, hype = 0, pal = null, face = null) {
      const dt = t > last ? Math.min(0.1, t - last) : 0, beat = num(A.beat), v = (n) => { const i = face && face.bs && face.names ? face.names.indexOf(n) : -1; return i < 0 ? 0 : num(face.bs[i]); }; if (t < hit) hit = -9; last = t;
      k *= Math.exp(-dt / 0.12); low = Math.min(low + dt * 0.6, beat); if (beat > 0.35 && beat > low + 0.12 && t - hit >= REST3) { hit = t; k = Math.max(k, 0.55 + 0.45 * beat); low = beat; }
      const f0 = Math.max(num(pal && pal.frown), up(0.30, 0.65, (v('browDownLeft') + v('browDownRight')) / 2)), r0 = up(0.35, 0.75, Math.max(v('browInnerUp'), (v('browOuterUpLeft') + v('browOuterUpRight')) / 2)) * (1 - f0), ease = 1 - Math.exp(-dt / 0.25);
      frown += (f0 - frown) * ease; raised += (r0 - raised) * ease; const h = num(hype), a = (pal && pal.accent) || [1, 0.93, 0.86], s = (pal && pal.shade) || [1, 0.045, 0.03], am = Math.max(...a, 1e-3), sm = Math.max(...s, 1e-3), own = !!(pal && pal.custom), smile = num(pal && pal.smile) * (1 - frown);
      let gold = own ? a.map((x) => x / am) : [a[0] / am, Math.min(1.1, a[1] / am / 0.93), Math.min(1.1, a[2] / am / 0.86)], fire = own ? mix3([1, 0.205, 0.022], s.map((x) => x / sm), 0.85) : mix3([1, 0.205, 0.022], [1, 0.42, 0.07], Math.max(0.5 * smile, 0.6 * h));
      gold = mix3(mix3(gold, [1, 0.34, 0.25], 0.7 * frown), [1.14, 1.17, 1.58], raised); fire = mix3(mix3(fire, [1.05, 0.032, 0.012], own ? 0.4 * frown : frown), [1.35, 0.80, 0.34], (own ? 0.4 : 1) * raised);
      const glow = [0.02, 0.012, 0.004].map((x, i) => x + 0.42 * frown * [1, 0.10, 0.02][i] + 0.32 * raised * [1, 0.70, 0.34][i]);
      return { kick: k, power: 0.9 + 0.6 * h, gold, glow, fire, bass: num(A.bass), frown, raised };
    } };
  }
  /** whose maps the face wants: none at all while neither Classic's nor Core's own face can be seen (every other mask stands on the same drawing) */
  function faceSet(solid, gain, body) { return !solid || !(gain > 0.02 || body > 0.02) ? '' : body < 0.02 ? 'classic-face' : api.coreFace ? 'core-face' : ''; }

  /** a file of the maps, as it lies on the disk. Read before the show by ahead(), so a first pick only has to unpack it */
  const kept = new Map(), PARTS = { classic: ['classic-face', 'classic-lips', 'classic-eye', 'detail-metal', 'detail-skin', 'detail-tissue'], core: ['core-face', 'core-lips', 'core-eye', 'detail-metal', 'detail-skin'] }, partsOf = (m) => (PARTS[m] || []).filter((n) => api.coreFace || m !== 'core' || (n !== 'core-face' && n !== 'detail-metal'));      // (Core without the plates of black chrome: lips and lids alone)
  const SAME = { 'core-lips': 'classic-lips', 'core-eye': 'classic-eye' }, file = (n) => SAME[n] || n;      // Core's lips and eyes are made of the same files, in Core's own colours
  function load(f) { return Promise.resolve(root.fetch(api.base + 'mask/v9/mat/' + f)).then((r) => { if (!r.ok) throw new Error(f + ' is not there (' + r.status + ')'); return r.blob(); }); }
  function read(f) { const k = kept.get(f); kept.delete(f); return k ? k.then((b) => b || load(f)) : load(f); }
  function ahead(mask) {
    if (!allowed() || !root.fetch) return 0; let n = 0;
    for (const s of partsOf(mask)) for (const f of s.startsWith('detail-') ? [s + '.webp'] : MAPS.map((k) => file(s) + '-' + k + '.webp')) if (!kept.has(f)) { kept.set(f, load(f).catch(() => null)); n++; }
    return n;
  }
  /** may a mask change from its old drawing to the maps now? Behind the page's own cover, or on a page without one. Never in view: it stood there for
   *  half a minute with the old lips and then changed on air. Late maps wait for the next cut (another look, another world, off and on) */
  function unseen() { if (api.swap === 'now') return true; const h = root.RVStageHold; if (!h || !h.status) return true; try { return h.status().mode !== 'clear'; } catch (_) { return true; } }

  // ------------------------------------------------------------------------------------------------ one kit per canvas
  let newest = null; const kits = new WeakMap(), base = (() => { try { const s = root.document && root.document.currentScript && root.document.currentScript.src; return s ? s.replace(/js\/v9\/mask-material\.js.*$/, '') : ''; } catch (_) { return ''; } })();
  function on(G) { const gl = G.gl; let k = kits.get(gl); if (!k) kits.set(gl, k = make(G)); else if (G.program) k.own(G); return k; }      // (one card, one kit: the warm-up fills it, the mask that comes later draws with it)
  function make(G) {
    const gl = G.gl, sets = new Map(), jobs = [], fetching = new Set(); let late = '', slow = [0, ''], blank = null, lutTex = null, studio = null, world = null, now = 0, order = 0, uploads = 0, fine = 1, pace = null, last = NaN, par, sharp = true, inUse = false;
    const twins = new Map(), teams = new Map(), team = (n) => n.split('-')[0], wallNow = () => (root.performance && root.performance.now ? root.performance.now() / 1000 : now), hold = (s) => { if (pace) pace.hold(wallNow() + s); };
    const url = (f) => api.base + 'mask/v9/mat/' + f, tex = (f, unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(f, t); return t; };
    const plain = () => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); };
    const undo = () => { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, 0x9244); gl.activeTexture(gl.TEXTURE0); };      // (0x9244: the browser's own way, as everybody else expects it)
    /** a 1 x 1 picture stands on every unit until the real one is there: an empty cube unit is a draw error */
    function stand() {
      if (blank) return blank; plain();
      const one = (rgb) => { const t = tex(gl.TEXTURE_2D, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...rgb, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; };
      const cube = tex(gl.TEXTURE_CUBE_MAP, 10); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 14, 14, 255])); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      blank = { col: one([90, 20, 20]), nrm: one([128, 128, 255]), orm: one([255, 128, 0]), ht: one([128, 0, 0]), det: one([128, 128, 128]), black: one([0, 0, 0]), cube };
      lutTex = tex(gl.TEXTURE_2D, 9); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 32, 32, 0, gl.RG, gl.UNSIGNED_BYTE, table()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      undo(); return blank;
    }
    async function picture(f) {      // read and decoded away from the picture's path
      return root.createImageBitmap(await read(f), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }
    function put(kind, img, repeat) {
      plain(); const t = tex(gl.TEXTURE_2D, 4), wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, an = gl.getExtension('EXT_texture_filter_anisotropic');
      gl.texImage2D(gl.TEXTURE_2D, 0, kind === 'col' ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, kind === 'nrm' ? 4 : kind === 'col' ? 2 : 1);      // (8 on every map cost more than it showed)
      const size = img.width * img.height * 4 * 4 / 3; if (img.close) img.close(); uploads++; undo(); return { t, size, w: img.width, a: kind === 'nrm' ? 4 : kind === 'col' ? 2 : 1 };
    }
    function want(name) {
      if (!name) return null; let s = sets.get(name);
      if (!s) {
        const one = name.startsWith('detail-'), kinds = one ? ['det'] : MAPS; hold(3); sets.set(name, s = { name, map: {}, keen: [], need: kinds.length, bad: '', at: null, used: 0, bytes: 0 });
        for (const k of kinds) {
          fetching.add(name + k);
          picture(one ? name + '.webp' : file(name) + '-' + k + '.webp').then((img) => { if (sets.get(name) !== s) { if (img.close) img.close(); return; } jobs.push(() => { if (sets.get(name) !== s || s.bad) { if (img.close) img.close(); return; } const q = put(k, img, one); s.map[k] = q.t; if (q.a > 1) s.keen.push([q.t, q.a]); s.bytes += q.size; hold(1.5); if (!--s.need) s.at = now; }); })
            .catch((e) => { if (!s.bad) { s.bad = String(e && e.message || e).slice(0, 120); warn('mask material ' + name + ' is not used, this part is drawn the old way: ' + s.bad); } }).finally(() => fetching.delete(name + k));
        }
      }
      s.used = ++order; return s;
    }
    /** at most KEEP masks' maps stay on the card: the parts of one mask are named <mask>-<part> */
    function sweep() {
      const by = new Map(); for (const s of sets.values()) { const m = s.name.startsWith('detail-') ? '' : s.name.split('-')[0]; if (m) by.set(m, Math.max(by.get(m) || 0, s.used)); }
      if (by.size <= KEEP) return; const old = [...by].sort((a, b) => a[1] - b[1])[0][0];
      teams.delete(old); for (const s of [...sets.values()]) if (s.name.split('-')[0] === old) { for (const k in s.map) gl.deleteTexture(s.map[k]); sets.delete(s.name); }
    }
    function room() {      // the studio: one file, already blurred
      if (studio) return; studio = { t: null };
      root.fetch(url('studio.bin')).then((r) => { if (!r.ok) throw new Error('studio.bin is not there'); return r.arrayBuffer(); }).then((b) => { if (b.byteLength !== STUDIO_BYTES) throw new Error('studio.bin is broken'); jobs.push(() => {
        plain(); const t = tex(gl.TEXTURE_CUBE_MAP, 10); let o = 0;
        STUDIO.forEach((n, l) => { for (let f = 0; f < 6; f++) { gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, l, gl.R11F_G11F_B10F, n, n, 0, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, new Uint32Array(b, o, n * n)); o += n * n * 4; } });
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAX_LEVEL, 5); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); studio.t = t; uploads++; undo();
      }); }).catch((e) => { studio.bad = true; warn('mask studio light is not used: ' + String(e && e.message || e).slice(0, 120)); });
    }
    /** the last picture, small and soft: what his edges take their colour from. A new copy every WORLD seconds, faded over */
    function look(t, off) {
      if (off || !G.sceneFbo) { if (world) world.k += (0 - world.k) * 0.1; return; }
      if (!world) { world = { a: null, b: null, at: -9, k: 0, n: 0 }; }
      if (!world.a) {
        const mk = () => { const x = tex(gl.TEXTURE_2D, 11); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA16F, 90, 160); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f }; };
        world.a = mk(); world.b = mk();
      }
      if (t - world.at >= WORLD || t < world.at) {
        const w = world.a; world.a = world.b; world.b = w; world.at = t;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.sceneFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, w.f); gl.blitFramebuffer(0, 0, G.W, G.H, 0, 0, 90, 160, gl.COLOR_BUFFER_BIT, gl.LINEAR);
        gl.activeTexture(gl.TEXTURE0 + 11); gl.bindTexture(gl.TEXTURE_2D, w.x); gl.generateMipmap(gl.TEXTURE_2D); world.n++;
      }
      if (world.n > 1) world.k += (1 - world.k) * 0.06; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
    }
    /** the same small set of calls a program of mask/mask-gl.js has */
    function wrap(p) {
      const locs = new Map(), loc = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
      return { p, use() { gl.useProgram(p); return this; }, a: (n) => gl.getAttribLocation(p, n), ui(n, v) { const l = loc(n); if (l !== null) gl.uniform1i(l, v); return this; },
        u(n, v) { const l = loc(n); if (l === null) return this; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 4) gl.uniform4fv(l, v); else if (v.length === 9) gl.uniformMatrix3fv(l, false, v); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); return this; },
        uv(n, size, arr) { const l = loc(n); if (l === null) return this; gl['uniform' + size + 'fv'](l, arr); return this; } };
    }
    /** p: a mask's old program, made from vs and fs. The new one is only asked for when a mask is picked that has maps */
    function twin(p, vs, fs) { if (!twins.has(p)) twins.set(p, { vs, fs: fs.replace(MARK, () => GLSL), step: 0, wanted: '', p: null, at: null, bad: '' }); return p; }
    const half = (w, k, text) => { const q = gl.createShader(k); gl.shaderSource(q, text); gl.compileShader(q); gl.attachShader(w.raw, q); w.sh.push(q); };
    /** one step a picture, one program at a time. true = something was done */
    function build() { const a = wallNow(), done = build1(), ms = (wallNow() - a) * 1000; if (ms > slow[0]) slow = [Math.round(ms), 'program']; return done; }
    function build1() {
      const w = [...twins.values()].find((x) => x.step > 0 && x.step < 9) || [...twins.values()].find((x) => x.wanted && x.step === 0); if (!w) return false; hold(2.5);
      if (par === undefined) par = gl.getExtension('KHR_parallel_shader_compile');
      try {
        if (w.step === 0) {
          const C = root.VTMaskGL && root.VTMaskGL.create; if (C && C.busy && C.busy(gl, w.vs, w.fs)) return false;      // (js/host28/mask-ready.js is still at it)
          const early = C && C.ready ? C.ready(gl, w.vs, w.fs) : null; if (early) { w.raw = early; w.step = 4; return true; }
          w.raw = gl.createProgram(); w.sh = []; half(w, gl.VERTEX_SHADER, w.vs); w.step = 1; return true;
        }
        if (w.step === 1) { if (w.sh.length < 2) { half(w, gl.FRAGMENT_SHADER, w.fs); return true; } gl.linkProgram(w.raw); w.step = 2; w.n = 0; return true; }
        if (w.step === 2) { if (par ? !gl.getProgramParameter(w.raw, par.COMPLETION_STATUS_KHR) : ++w.n < 45) return false; w.step = 3; return true; }
        if (w.step === 3) {
          if (!gl.getProgramParameter(w.raw, gl.LINK_STATUS)) throw new Error('program: ' + ((w.sh || []).map((q) => gl.getShaderInfoLog(q) || '').join(' ') + ' ' + (gl.getProgramInfoLog(w.raw) || '')).trim().slice(0, 200)); (w.sh || []).forEach((q) => gl.deleteShader(q)); w.sh = null; w.step = 4; return true;
        }
        w.p = wrap(w.raw); w.step = 9; w.at = now; return true;
      } catch (e) { w.step = 10; w.bad = String(e && e.message || e).slice(0, 200); warn('mask material is not used, the mask is drawn the old way: ' + w.bad); return true; }
    }
    /** a mask that was not in the picture a moment ago may come in with its maps at once: nothing changes on a face somebody is looking at */
    const seen = new Map(), fresh = (m) => !seen.has(m) || seen.get(m).new;
    function look2(m) { const s = seen.get(m); if (!s || now - s.at > 0.5 || now < s.at) seen.set(m, { at: now, new: true, from: now }); else { if (now > s.from) s.new = false; s.at = now; } }
    /** the old drawing in place of the maps (the step below the lighter one): only ever changed behind the cover, or while this mask has just come in */
    const cheap = new Map(), wish = () => api.level === 'old' || (api.level === 'auto' && !!pace && pace.plain());
    function cut() { if (api.swap === 'now') return true; const h = root.RVStageHold; try { return !!h && !!h.status && h.status().mode !== 'clear'; } catch (_) { return false; } }
    function away(m) { const w = wish(); if (!!cheap.get(m) !== w && (cut() || (seen.has(m) && seen.get(m).new))) cheap.set(m, w); return !!cheap.get(m); }
    /** a mask's parts come in together: from here on they show, or null */
    function begun(m) {
      const S = [...sets.values()].filter((s) => team(s.name) === m), W = [...twins.values()].filter((w) => w.wanted === m); if (S.some((s) => s.bad) || W.some((w) => w.bad)) { teams.delete(m); return null; }
      if (away(m)) return null; if (!teams.has(m)) { if (!S.length || S.some((s) => s.need || s.at === null) || W.some((w) => w.step !== 9)) return null; if (!unseen() && !(fresh(m) && whole(m))) { late = m; return null; } late = ''; teams.set(m, root.RVStageHold && api.swap !== 'now' ? now - FADE - 0.01 : now); } return teams.get(m);      // (behind the cover it is simply there)
    }
    /** is m the mask the host chose? The page makes every mask as Classic and turns it into the chosen one behind the cover; on that way nothing of Classic is fetched, and nothing at all in Face Cam.
     *  A Classic that stays on all the same (a gift put him on, or the chosen one may not be worn) counts after 6 s. Nobody can say: yes */
    const mine = (m) => { let a = null; try { a = root.VTBoot.latest('avatar'); } catch (_) { return true; } if (!a) return true; if (a.mask && a.camMode === true) return false; const s = seen.get(m); return (a.maskStyle || 'classic') === m || (!!s && now - s.at < 0.5 && now - s.from > 6); };
    const whole = (m) => partsOf(m).every((n) => { const s = sets.get(n); return s && !s.need && !s.bad && s.at !== null; }) && [...twins.values()].every((w) => !w.wanted || w.step === 9);
    /** which program draws this part now */
    function pick(p, name, o = {}) {
      const w = twins.get(p); if (!w || !name || !allowed(o.part)) return p; look2(team(name)); if (!sets.has(name) && !mine(team(name))) return p; want(name); if (o.detail) want(o.detail); if (w.step < 9 || !w.wanted) w.wanted = team(name); return w.p && !w.bad && shown(name) > 0 ? w.p : p;
    }
    /** once a picture, before the scene is begun. o: { camera: true = no room behind him, mask: 'classic' | 'core' = he is coming in, all his maps are asked for */
    function frame(t, o = {}) {
      if (!allowed()) return; newest = kit; now = t; const used = inUse; inUse = false; stand(); room(); if (o.mask && mine(o.mask)) for (const n of partsOf(o.mask)) want(n);
      const j = jobs.length && !build() && jobs.shift(); if (!jobs.length && !j) build(); if (j) { const a = wallNow(); try { j(); } catch (e) { warn('mask material: ' + String(e && e.message || e).slice(0, 120)); undo(); } const ms = (wallNow() - a) * 1000; if (ms > slow[0]) slow = [Math.round(ms), 'map']; }
      sweep(); look(t, o.camera || level() > 0);
      const wall = wallNow(), gap = last === last ? Math.min(0.1, Math.max(0, wall - last)) : 0; last = wall;
      if (!pace && root.RVSpellPace) { pace = pacer(root.RVSpellPace.create); pace.hold(wall + 2); } if (pace) pace.frame(wall, used);
      const lite = level() > 0; fine = Math.max(0, Math.min(1, fine + (lite ? -gap : gap) / 0.5));      // half a second from one way to the other
      if (sharp !== fine > 0) { sharp = fine > 0; const X = gl.getExtension('EXT_texture_filter_anisotropic'); if (X) { gl.activeTexture(gl.TEXTURE0 + 4); for (const s of sets.values()) for (const [t2, a] of s.keen) { gl.bindTexture(gl.TEXTURE_2D, t2); gl.texParameterf(gl.TEXTURE_2D, X.TEXTURE_MAX_ANISOTROPY_EXT, sharp ? a : 1); } gl.activeTexture(gl.TEXTURE0); } }
    }
    const level = () => ([...cheap].some(([m, w]) => w && seen.has(m) && now - seen.get(m).at < 0.5) ? 2 : api.level === 'light' ? 1 : api.level === 'full' ? 0 : pace && pace.light() ? 1 : 0), fade = (at) => Math.max(0, Math.min(1, (now - at) / FADE));
    const shown = (name) => { const s = sets.get(name); if (!s || s.need || s.bad || s.at === null || !studio || !studio.t) return 0; const m = name.startsWith('detail-') ? s.at : begun(team(name)); return m === null ? 0 : Math.min(fade(m), fade(s.at)); };
    const known = new WeakMap();      // program -> where its uMatShow is
    /** p is in use. Answers how much of the maps shows. o: { part, detail, detailK, shadow, world, key, kick } */
    function bind(p, name, o = {}) {
      const old = twins.get(p); if (old) { p.u('uMatK', [0, 0, 0, 0]); return 0; }      // (the old program: it knows nothing of maps)
      stand(); const okay = allowed(o.part), open = okay && !!name && (sets.has(name) || mine(team(name))), s = open ? want(name) : null, d = open && o.detail ? want(o.detail) : null, k = okay ? shown(name) : 0, m = (s && k > 0 && s.map) || {}, at = (u, t, f) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(f || gl.TEXTURE_2D, t); };
      if (!known.has(p)) { for (const n in UNIT) p.ui(n, UNIT[n]); known.set(p, gl.getUniformLocation(p.p, 'uMatShow')); }
      at(4, m.col || blank.col); at(5, m.nrm || blank.nrm); at(6, m.orm || blank.orm); at(7, m.ht || blank.ht); at(8, (d && d.map.det) || blank.det); at(9, lutTex); at(10, (studio && studio.t) || blank.cube, gl.TEXTURE_CUBE_MAP);
      at(11, world && world.a ? world.a.x : blank.black); at(12, world && world.b ? world.b.x : blank.black); gl.activeTexture(gl.TEXTURE0);
      if (k > 0) inUse = true; const f = fine, T = world ? Math.max(0, Math.min(1, (now - world.at) / WORLD)) : 0;
      p.u('uMatK', [k, d && d.map.det ? (o.detailK === undefined ? 1 : o.detailK) * f : 0, (o.shadow === undefined ? 1 : o.shadow) * f, world ? world.k * f * (o.world === undefined ? 1 : o.world) : 0]).u('uWorldT', T).u('uKeyL', o.key || KEY).u('uKickL', o.kick || KICK);
      const a = Math.max(0, NAMES.indexOf(api.show)), b = Math.max(0, NAMES.indexOf(api.without)); gl.uniform2i(known.get(p), a, b);
      return k;
    }
    /** before the show, one small thing a call: a mask's maps go up to the card, so that a pick finds them there. true = there is more to do */
    function prepare(mask) {
      if (!allowed() || !PARTS[mask]) return false; stand(); room(); for (const n of partsOf(mask)) want(n);
      const j = jobs.shift(); if (j) { try { j(); } catch (e) { warn('mask material: ' + String(e && e.message || e).slice(0, 120)); undo(); } }
      return jobs.length > 0 || fetching.size > 0 || !(studio.t || studio.bad);
    }
    /** for the emblem (js/host28/whole-look.js): is m's new face in the picture, or is there nothing to wait for (switched off, a file is broken, this PC draws the old way, Face Cam)? */
    function settled(m) {
      if (!PARTS[m] || !allowed() || !['Face', 'Lips', 'Eyes'].some((x) => allowed(x)) || !mine(m) || away(m)) return true;
      const S = partsOf(m).map((n) => sets.get(n)), W = [...twins.values()].filter((w) => w.wanted === m);
      if ((studio && studio.bad) || S.some((s) => s && s.bad) || W.some((w) => w.bad)) return true;
      return W.length > 0 && W.every((w) => w.step === 9) && partsOf(m).every((n) => shown(n) > 0.99);
    }
    const kit = { settled, own(g) { G = g; }, prepare, texts: () => [...twins.values()].map((w) => [w.vs, w.fs]), want, twin, pick, bind, frame, shown, level, stats: () => ({ sets: [...sets.values()].map((s) => ({ name: s.name, waiting: s.need, bad: s.bad, shown: shown(s.name), MB: Math.round(s.bytes / 1e4) / 100 })), studio: !!(studio && studio.t), world: world ? world.n : 0, uploads, waiting: jobs.length, late, slow, level: level(), next: wish() ? 'old' : '', fine, programs: [...twins.values()].map((w) => w.bad || w.step) }) }; return kit;
  }
  const api = { GLSL, MARK, pacer, life, faceSet, coreFace: false, UNIT, KEY, KICK, NAMES, on, backOfHead, withEdge, tangents, packN, unpackN, envAB, table, allowed, ahead, settled: (m) => !newest || newest.settled(m), swap: '', base, stats: () => newest && newest.stats(), show: '', without: '', level: 'auto' };
  return api;
});
