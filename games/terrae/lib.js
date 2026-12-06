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

// 3-band cel ramp
const ramp = new THREE.DataTexture(new Uint8Array([
  92, 92, 92, 255,
  178, 178, 178, 255,
  255, 255, 255, 255,
]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
export const RAMP = ramp;

const NOISE_GLSL = `
varying vec3 vWP;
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
    vec3 ib = (modelMatrix * ${'IBASE'}).xyz;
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

function projectGLSL(k, extrude) {
  return `
  ${extrude ? 'transformed += onormal * uOW;' : ''}
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    vec4 IBASEv = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
  #else
    vec4 IBASEv = vec4(0.0,0.0,0.0,1.0);
  #endif
  vec4 wpos = modelMatrix * mvPosition;
  ${windGLSL(k).replace('IBASE', 'IBASEv')}
  vWP = wpos.xyz;
  mvPosition = viewMatrix * wpos;
  gl_Position = projectionMatrix * mvPosition;
  `;
}

// Cel material. opts: { vc, wind, side, emissive, flat, hatch(false to disable), grain }
export function toon(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: RAMP });
  if (opts.vc) m.vertexColors = true;
  if (opts.side !== undefined) m.side = opts.side;
  if (opts.emissive !== undefined) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; }
  if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity ?? 1; }
  const k = opts.wind || 0;
  const grain = opts.grain ?? 0.2;
  const hatch = opts.hatch === false ? 0 : 0.16;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uPlayer = U.uPlayer; sh.uniforms.uPush = U.uPush; sh.uniforms.uSunK = U.uSunK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uTime; uniform vec3 uPlayer; uniform vec4 uPush;')
      .replace('#include <project_vertex>', projectGLSL(k, false));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL + '\nuniform float uSunK;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      {
        float dl = dot(reflectedLight.directDiffuse, vec3(0.3333));
        float base = max(dot(diffuseColor.rgb, vec3(0.3333)), 0.002);
        float lit = clamp(dl / (base * uSunK), 0.0, 1.0);
        vec3 c = gl_FragColor.rgb;
        vec3 sat = pow(max(c, vec3(0.0)), vec3(1.18)) * vec3(0.95, 0.9, 1.08);
        c = mix(sat, c, smoothstep(0.0, 0.4, lit));
        float n = tnoise(vWP*1.1)*0.6 + tnoise(vWP*3.7)*0.4;
        c *= (1.0 - ${(grain / 2).toFixed(3)}) + ${grain.toFixed(3)} * n;
        float hl = step(0.6, fract((gl_FragCoord.x - gl_FragCoord.y) * 0.17));
        c *= 1.0 - hl * ${hatch.toFixed(3)} * (1.0 - smoothstep(0.02, 0.22, lit));
        gl_FragColor.rgb = c;
      }`);
  };
  m.customProgramCacheKey = () => `toon_${k}_${grain}_${hatch}`;
  return m;
}

// Inverted-hull ink outline. Geometry must carry an `onormal` attribute (see addOutlineNormals).
const olCache = new Map();
export function outlineMat(w = 0.03, color = 0x101a16, wind = 0) {
  const key = w + '_' + color + '_' + wind;
  if (olCache.has(key)) return olCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uPlayer = U.uPlayer; sh.uniforms.uPush = U.uPush;
    sh.uniforms.uOW = { value: w };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 onormal;\nvarying vec3 vWP;\nuniform float uOW; uniform float uTime; uniform vec3 uPlayer; uniform vec4 uPush;')
      .replace('#include <project_vertex>', projectGLSL(wind, true));
  };
  m.customProgramCacheKey = () => 'ol_' + key;
  olCache.set(key, m);
  return m;
}

// Smooth, position-welded normals for outline extrusion (so hard edges don't crack the ink line).
export function addOutlineNormals(g) {
  if (g.attributes.onormal) return g;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, cnt = p.count;
  const map = new Map(), acc = [];
  const ids = new Int32Array(cnt);
  for (let i = 0; i < cnt; i++) {
    const k = Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
    let id = map.get(k);
    if (id === undefined) { id = acc.length / 3; map.set(k, id); acc.push(0, 0, 0); }
    ids[i] = id;
    acc[id * 3] += n.getX(i); acc[id * 3 + 1] += n.getY(i); acc[id * 3 + 2] += n.getZ(i);
  }
  const out = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) {
    const id = ids[i];
    let x = acc[id * 3], y = acc[id * 3 + 1], z = acc[id * 3 + 2];
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('onormal', new THREE.BufferAttribute(out, 3));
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
