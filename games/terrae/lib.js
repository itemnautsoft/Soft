// TERRÆ — shared rendering helpers: cel shading, ink outlines, wind, geometry utils.
import * as THREE from './three.module.min.js';
export { THREE };

// Uniforms shared by every patched material.
export const U = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3(0, -99, 0) },
  uPush: { value: new THREE.Vector4(0, 0, 0, 0) },   // shockwave: x, z, radius, strength
  uSunK: { value: 1.0 },
};

// Mood tints for the painted look: what the lit side and the shadow side of every colour are multiplied by.
U.uLit = { value: new THREE.Color(1, 1, 1) };
U.uShade = { value: new THREE.Color(0.5, 0.56, 0.78) };
U.uCharShade = { value: new THREE.Color(0.66, 0.6, 0.74) };
U.uInk = { value: new THREE.Color(0x10170f) };
U.uFol0 = { value: new THREE.Color(0xd3d552) };   // foliage: sunlit
U.uFol1 = { value: new THREE.Color(0x5f9f43) };   // foliage: body
U.uFol2 = { value: new THREE.Color(0x1d5a55) };   // foliage: shadow (teal, like the pages)

const flat1 = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1);
flat1.minFilter = flat1.magFilter = THREE.LinearFilter; flat1.needsUpdate = true;
export const RAMP = flat1;

const NOISE_GLSL = `
varying vec3 vWP; varying vec3 vLP; varying vec3 vON;
uniform vec3 uLit, uShade, uCharShade, uInk, uFol0, uFol1, uFol2; uniform float uSunK; uniform float uTime;
float th3(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float tnoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(th3(i+vec3(0,0,0)),th3(i+vec3(1,0,0)),f.x),mix(th3(i+vec3(0,1,0)),th3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(th3(i+vec3(0,0,1)),th3(i+vec3(1,0,1)),f.x),mix(th3(i+vec3(0,1,1)),th3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

// world-space vertex displacement (wind sway, player push, shockwave). k = sway strength per metre of height.
function windGLSL(k) {
  if (!k) return '';
  return `
  {
    vec3 ib = (modelMatrix * IBASEv).xyz;
    float hgt = max(position.y, 0.0) * ${k.toFixed(3)};
    float w = sin(uTime*1.7 + ib.x*0.35 + ib.z*0.27)*0.6 + sin(uTime*2.9 + ib.z*0.6 + ib.x*0.2)*0.3;
    vec2 away = ib.xz - uPlayer.xz; float dd = length(away);
    vec2 push = (dd < 1.8 && dd > 0.001 && abs(uPlayer.y - ib.y) < 2.5) ? away/dd*(1.8-dd)*0.8 : vec2(0.0);
    vec2 sa = ib.xz - uPush.xy; float sd = length(sa);
    float ring = uPush.w * exp(-abs(sd - uPush.z) * 0.6);
    if (sd > 0.01) push += sa/sd * ring;
    wpos.x += (w*0.12 + push.x) * hgt;
    wpos.z += (w*0.07 + push.y) * hgt;
    wpos.y -= length(push) * hgt * 0.25;
  }`;
}
function projectGLSL(k) {
  return `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec4 IBASEv = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
  #else
    vec4 IBASEv = vec4(0.0,0.0,0.0,1.0);
  #endif
  vec4 wpos = modelMatrix * mvPosition;
  ${windGLSL(k)}
  vWP = wpos.xyz;
  mvPosition = viewMatrix * wpos;
  gl_Position = projectionMatrix * mvPosition;
  `;
}
const share = (sh) => { for (const k in U) sh.uniforms[k] = U[k]; };
const VERT_HEAD = '#include <common>\nvarying vec3 vWP; varying vec3 vLP; varying vec3 vON;\nuniform float uTime; uniform vec3 uPlayer; uniform vec4 uPush;';

// How each kind of surface is painted. `c` is the base colour, `k` the light (0 shadow, 1 lit).
const PAINT = {
  char: `float s = smoothstep(0.30, 0.34, lit); c = mix(c * uCharShade, c * uLit, s);`,
  plain: `float s = smoothstep(0.36, 0.42, lit); c = mix(c * uShade, c * uLit, s);`,
  // leaf cards on canopies: vColor.r = tone, .g = ink
  stone: `
    vec3 q = vLP; vec3 an = abs(vON); vec2 uv = an.y > 0.6 ? q.xz : an.x > an.z ? q.zy : q.xy;
    float n = tnoise(vLP*0.9)*0.6 + tnoise(vLP*3.1)*0.4; float n2 = tnoise(vLP*2.3 + 9.0);
    float row = floor(uv.y/1.05 + 0.02*sin(uv.x)); vec2 br = vec2(fract((uv.x + row*0.93)/1.9), fract(uv.y/1.05 + 0.02*sin(uv.x)));
    vec2 e = min(br, 1.0-br) * vec2(1.9, 1.05); float seam = 1.0 - smoothstep(0.02, 0.055, min(e.x, e.y) + (n2-0.5)*0.05);
    float crack = 1.0 - smoothstep(0.012, 0.03, abs(tnoise(vLP*1.3+3.0) - 0.5)); crack *= step(0.62, n2);
    c *= 0.86 + 0.28*n; c = mix(c, c*vec3(0.84,0.9,0.86), step(0.58, n2));
    float mossy = smoothstep(0.5, 0.56, vWN.y*0.62 + n*0.6) ;
    vec3 mc = mix(vec3(0.33,0.47,0.09), vec3(0.62,0.66,0.13), step(0.52, tnoise(vLP*4.0)));
    float s = smoothstep(0.36, 0.42, lit + (n2-0.5)*0.12); c = mix(c, mc, mossy);
    c = mix(c * uShade, c * uLit, s); c = mix(c, uInk, max(seam*0.62, crack*0.8) * (1.0-mossy*0.85));
    c = mix(c, uInk, step(0.79, tnoise(vLP*7.0)) * 0.35 * (1.0 - s*0.6));`,
  bark: `
    float n = tnoise(vec3(vLP.xz*2.6, vLP.y*0.42)); float n2 = tnoise(vec3(vLP.xz*6.0, vLP.y*0.9)+4.0);
    float streak = 1.0 - smoothstep(0.025, 0.06, abs(n-0.5)); float s2 = step(0.68, n2);
    float s = smoothstep(0.34, 0.42, lit + (n-0.5)*0.35); c = mix(c, c*vec3(1.28,1.16,0.9), step(0.6, n)); c = mix(c, vec3(0.36,0.47,0.1), smoothstep(0.76,0.8, tnoise(vLP*0.7+2.0) + vWN.y*0.25));
    c = mix(c * uShade, c * uLit, s); c = mix(c, uInk, max(streak*0.8, s2*0.3*(1.0-s)));`,
  ground: `
    float n = tnoise(vWP*0.55)*0.6 + tnoise(vWP*2.1)*0.4; float n2 = tnoise(vWP*vec3(5.0,1.0,5.0));
    c = mix(c*0.95, c*1.06, smoothstep(0.47,0.53, n)); c = mix(c, c*vec3(0.80,0.90,0.82), step(0.70, n2)*0.6);
    float s = smoothstep(0.34, 0.42, lit + (n-0.5)*0.16); c = mix(c * uShade, c * uLit, s);
    c = mix(c, uInk, step(0.80, tnoise(vWP*vec3(3.2,1.0,9.0)))*0.42*(1.0 - smoothstep(18.0, 42.0, vFogDepth)));`,
  // big drawn leaves: colour carries (across, along, hue)
  leaf: `
    float ac = abs(vColor.r*2.0-1.0), al = vColor.g, hu = vColor.b; vec3 base = mix(uFol1, mix(uFol1, uFol0, 0.62), hu*2.0); if (hu > 0.75) base = vec3(0.80,0.09,0.05);
    float half2 = step(0.5, vColor.r); float s = smoothstep(0.3, 0.38, lit*0.9 + half2*0.16);
    vec3 dk = hu > 0.75 ? base*vec3(0.5,0.35,0.6) : mix(base*vec3(0.7,0.95,0.8), uFol2, 0.5); c = mix(dk, base*uLit, s);
    float fw = fwidth(ac), ew = clamp(fw*2.2, 0.02, 0.2), edge = smoothstep(1.0-ew*1.25, 1.0-ew*0.75, ac), rib = 1.0 - smoothstep(fw*0.8, fw*1.8, ac); float vein = 1.0 - smoothstep(0.05, 0.12, abs(fract(al*7.0 - ac*0.9)-0.5));
    float nf = 1.0 - smoothstep(14.0, 38.0, vFogDepth);
    c = mix(c, uInk, max(edge*(0.35+0.6*nf), max(rib*0.7, vein*0.22)*nf));`,
  foliage: `
    vec4 tx = texture2D(map, vUvc); float l2 = lit + vTone + (tx.g-0.62)*0.75; float nf = 1.0 - smoothstep(26.0, 75.0, vFogDepth); vec3 ti = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      ti = vColor;
    #endif
    float s1 = smoothstep(0.20,0.26,l2), s0 = smoothstep(0.72,0.78,l2);
    c = mix(uFol2, uFol1*ti, s1); c = mix(c, uFol0*ti*uLit, s0); c = mix(c, mix(uFol2, uInk, 0.35 + 0.5*nf), (1.0 - smoothstep(0.35, 0.75, tx.r))*(0.35 + 0.55*nf));`,
};
// Painted cel material. opts: { vc, wind, side, emissive, kind }
export function toon(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: RAMP });
  if (opts.vc) m.vertexColors = true;
  if (opts.side !== undefined) m.side = opts.side;
  if (opts.emissive !== undefined) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; }
  if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity ?? 1; }
  const k = opts.wind || 0, kind = opts.kind || 'plain';
  m.onBeforeCompile = (sh) => {
    share(sh); sh.uniforms.uTone = m.userData.tone || (m.userData.tone = { value: 1 });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', VERT_HEAD + '\nvarying vec3 vWN;' + (kind === 'foliage' ? '\nattribute float tone; varying vec2 vUvc; varying float vTone;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vON = normal;' + (kind === 'foliage' ? ' vUvc = uv; vTone = tone;' : ''))
      .replace('#include <project_vertex>', projectGLSL(k) + '\n#ifdef USE_INSTANCING\n vWN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);\n#else\n vWN = normalize(mat3(modelMatrix)*objectNormal);\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL + '\nvarying vec3 vWN; uniform float uTone;' + (kind === 'foliage' ? '\nvarying vec2 vUvc; varying float vTone;' : ''))
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      {
        vec3 dd = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02));
        float lit = max(dd.r, max(dd.g, dd.b)) / uSunK;
        vec3 c = diffuseColor.rgb;
        ${PAINT[kind]}
        c += diffuseColor.rgb * vec3(1.0,0.55,0.2) * clamp(lit - 1.25, 0.0, 1.2) * 0.8 + emissive * 0.6;
        gl_FragColor.rgb = c * uTone;
      }`);
  };
  m.customProgramCacheKey = () => `t2_${k}_${kind}`;
  return m;
}

// Inverted-hull ink outline. Geometry must carry an `onormal` attribute (see addOutlineNormals). Lines thicken with distance so they stay drawn.
const olCache = new Map();
export function outlineMat(w = 0.03, color = 0x101a16, wind = 0) {
  const key = w + '_' + wind;
  if (olCache.has(key)) return olCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.uOW = { value: w };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', VERT_HEAD + '\nattribute vec4 onormal;\nuniform float uOW; uniform float uBack;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 oq = modelViewMatrix * vec4(position,1.0); transformed += normalize(onormal.xyz + vec3(1e-5)) * uOW * clamp(-oq.z * 0.13, 0.75, 3.2); }')
      .replace('#include <project_vertex>', projectGLSL(wind) + '\n{ vec4 far = projectionMatrix * (mvPosition + vec4(0.0,0.0,-uBack*onormal.w,0.0)); gl_Position.z = far.z/far.w*gl_Position.w; }');
    sh.uniforms.uBack = { value: 0.075 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uInk;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = uInk;');
  };
  m.customProgramCacheKey = () => 'ol2_' + wind;
  olCache.set(key, m);
  return m;
}
export const INKMAT = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
INKMAT.onBeforeCompile = (sh) => { share(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uInk;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = uInk;'); };

// Smooth, position-welded normals for outline extrusion (so hard edges don't crack the ink line).
export function addOutlineNormals(g) {
  if (g.attributes.onormal) return g;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, cnt = p.count;
  const map = new Map(), acc = [], Q = (v) => Math.max(0, Math.min(131071, Math.round(v * 500) + 65536));
  const ids = new Int32Array(cnt);
  for (let i = 0; i < cnt; i++) {
    const k = (Q(p.getX(i)) * 131072 + Q(p.getY(i))) * 131072 + Q(p.getZ(i));
    let id = map.get(k);
    if (id === undefined) { id = acc.length / 3; map.set(k, id); acc.push(0, 0, 0); }
    ids[i] = id;
    acc[id * 3] += n.getX(i); acc[id * 3 + 1] += n.getY(i); acc[id * 3 + 2] += n.getZ(i);
  }
  const out = new Float32Array(cnt * 4);
  for (let i = 0; i < cnt; i++) {
    const id = ids[i];
    let x = acc[id * 3], y = acc[id * 3 + 1], z = acc[id * 3 + 2];
    const l = Math.hypot(x, y, z) || 1;
    out[i * 4] = x / l; out[i * 4 + 1] = y / l; out[i * 4 + 2] = z / l;
  }
  g.setAttribute('onormal', new THREE.BufferAttribute(out, 4));
  return g;
}

// Merge geometries into one non-indexed geometry with position/normal/color.
export function merge(list) {
  let total = 0;
  const parts = list.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    total += ng.attributes.position.count;
    return ng;
  });
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    const c = g.count3 || g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3);
    N.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) C.set(g.attributes.color.array, o * 3); else C.fill(1, o * 3, (o + c) * 3);
    o += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}

export function tint(g, color) {
  const c = new THREE.Color(color);
  const ng = g.index ? g.toNonIndexed() : g;
  const n = ng.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}

// One leaf blade: a flattened 4-sided spike, base at origin, tip at +Y*len.
export function spike(len, wid, flat = 0.32) {
  const g = new THREE.ConeGeometry(wid, len, 4, 1);
  g.translate(0, len / 2, 0);
  g.scale(1, 1, flat);
  return g;
}

const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4();
// Cluster of leaf spikes. dirs: array of {d:Vector3, len, wid, at:Vector3, col}
export function spikeCluster(items) {
  const geos = [];
  for (const it of items) {
    const g = tint(spike(it.len, it.wid, it.flat ?? 0.32), it.col ?? 0x5fae3c);
    _q.setFromUnitVectors(_up, it.d.clone().normalize());
    const twist = new THREE.Quaternion().setFromAxisAngle(it.d.clone().normalize(), it.twist ?? Math.random() * Math.PI);
    _q.premultiply(twist);
    _m.compose(it.at ?? new THREE.Vector3(), _q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(_m);
    geos.push(g);
  }
  return merge(geos);
}

// seeded random
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function damp(a, b, rate, dt) { return b + (a - b) * Math.exp(-rate * dt); }
export function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
