// TERRÆ — jungle test room. Movement, sword cutting, camera, effects, input.
import { THREE, U, toon, outlineMat, addOutlineNormals, clamp, lerp, smooth, damp, angDiff } from './lib.js';
import { buildWorld, height, KINDS, ROOM_R } from './world.js';
import { buildHero, poseHero } from './hero.js';
import { splitSolid, centerSolid, geometryFromSolid, transformSolid, hullSamples } from './cut.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const low = isTouch || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || params.has('low');
const quality = { low };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2500);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); sizeLines(); });

const world = buildWorld(scene, quality);
const colliders = world.colliders;

// ---------- tuning ----------
const DEF = { walk: 9, sprint: 25, accel: 30, jump: 12, thrust: 15, holdG: 8, riseG: 22, fallG: 17, floatG: 6, airCtl: 18, camDist: 6.4 };
const TUNE = Object.assign({}, DEF, (() => { try { return JSON.parse(localStorage.getItem('terrae-tune') || '{}'); } catch (e) { return {}; } })());

// ---------- hero ----------
const H = buildHero();
scene.add(H.root);

const P = {
  pos: V(0, height(0, 22), 22), vel: V(), face: Math.PI, mode: 'ground', speed: 0,
  quadK: 0, sprintCharge: 0, phase: 0, t: 0,
  jumpT: 0, jumpCut: false, coyote: 0, bigJump: false, airAttacks: 0,
  flip: 0, flipRate: 0, spin: 0, lean: 0, crouchK: 0, crouchT: 0, skid: 0,
  wall: null, wallT: 0, wallCD: 0, swing: null, swingCD: 0, lastAnchor: null,
  peakY: 0, attack: null, attackT: 0, attackDur: 0, hitDone: false, buffer: 0, combo: 0, glide: false,
  slamCD: 0, turnRate: 0,
};
const fwd = (yaw) => V(Math.sin(yaw), 0, Math.cos(yaw));

// ---------- collision ----------
function groundAt(x, z, y, r = 0.3) {
  let g = height(x, z);
  for (const c of colliders) {
    if (c.dead || c.y1 > y + 0.65 || c.y1 <= g) continue;
    const ddx = x - c.x, ddz = z - c.z, bb = c.br + 1; if (ddx * ddx + ddz * ddz > bb * bb) continue;
    if (c.type === 'cyl') { if (Math.hypot(x - c.x, z - c.z) < c.r + r * 0.5) g = c.y1; }
    else {
      const dx = x - c.x, dz = z - c.z, co = Math.cos(c.yaw), si = Math.sin(c.yaw);
      const lx = dx * co - dz * si, lz = dx * si + dz * co;
      if (Math.abs(lx) < c.hx + r * 0.5 && Math.abs(lz) < c.hz + r * 0.5) g = c.y1;
    }
  }
  return g;
}
function resolve(pos, r = 0.42, h = 1.8) {
  let hit = null;
  for (const c of colliders) {
    if (c.dead || pos.y + h < c.y0 || pos.y >= c.y1 - 0.08) continue;
    { const ddx = pos.x - c.x, ddz = pos.z - c.z, bb = c.br + r + 0.5; if (ddx * ddx + ddz * ddz > bb * bb) continue; }
    if (c.type === 'cyl') {
      let dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m) {
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const nx = dx / d, nz = dz / d; pos.x = c.x + nx * m; pos.z = c.z + nz * m;
        hit = { n: V(nx, 0, nz), c };
      }
    } else {
      const dx = pos.x - c.x, dz = pos.z - c.z, co = Math.cos(c.yaw), si = Math.sin(c.yaw);
      let lx = dx * co - dz * si, lz = dx * si + dz * co;
      const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
      const ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      let nlx = 0, nlz = 0;
      if (d > 1e-5 && d < r) { nlx = ex / d; nlz = ez / d; lx = qx + nlx * r; lz = qz + nlz * r; }
      else if (d <= 1e-5) {
        const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
        if (px < pz) { nlx = Math.sign(lx) || 1; lx = nlx * (c.hx + r); } else { nlz = Math.sign(lz) || 1; lz = nlz * (c.hz + r); }
      } else continue;
      pos.x = c.x + lx * co + lz * si; pos.z = c.z - lx * si + lz * co;
      hit = { n: V(nlx * co + nlz * si, 0, -nlx * si + nlz * co).normalize(), c };
    }
  }
  return hit;
}
function inside(p, pad = 0) {
  if (p.y < height(p.x, p.z) + 0.35) return true;
  for (const c of colliders) {
    if (c.dead || p.y < c.y0 || p.y > c.y1 + pad) continue;
    { const ddx = p.x - c.x, ddz = p.z - c.z, bb = c.br + pad + 0.5; if (ddx * ddx + ddz * ddz > bb * bb) continue; }
    if (c.type === 'cyl') { if (Math.hypot(p.x - c.x, p.z - c.z) < c.r + pad) return true; }
    else {
      const dx = p.x - c.x, dz = p.z - c.z, co = Math.cos(c.yaw), si = Math.sin(c.yaw);
      if (Math.abs(dx * co - dz * si) < c.hx + pad && Math.abs(dx * si + dz * co) < c.hz + pad) return true;
    }
  }
  return false;
}
function wallAhead(pos, n) {
  const p = pos.clone().addScaledVector(n, -0.75); p.y += 1.0;
  if (inside(p)) return true;
  p.y += 0.6; return inside(p);
}

// ---------- pieces (everything cuttable) ----------
const pieces = [];
const MAXDYN = low ? 90 : 170;
let cutCount = 0;
function makePiece(part, kind, anchored, collider) {
  const K = KINDS[kind];
  const g = geometryFromSolid(part.solid);
  const mesh = new THREE.Mesh(g, K.mats);
  mesh.castShadow = kind !== 'plant' || !low; mesh.receiveShadow = true;
  if (K.ol) mesh.add(new THREE.Mesh(g, outlineMat(K.ol)));
  mesh.position.copy(part.center);
  scene.add(mesh);
  const pc = { mesh, solid: part.solid, kind, anchored, radius: part.radius, minY: part.minY, maxY: part.maxY, size: part.size,
    vel: V(), ang: V(), samples: anchored ? null : hullSamples(part.solid), age: 0, sleep: 0, slideT: 0, slideDir: V(), collider, dead: false, shrink: 0, cutCD: 0 };
  pieces.push(pc);
  return pc;
}
for (const s of world.cutSpecs) {
  const part = centerSolid(s.solid);
  const pc = makePiece(part, s.kind, s.anchored, s.collider);
  if (!s.anchored) pc.sleep = 2;
}
function removePiece(pc) {
  pc.dead = true; scene.remove(pc.mesh); pc.mesh.geometry.dispose();
}

const _m4 = new THREE.Matrix4();
function splitPiece(pc, n, d, kick, power) {
  pc.mesh.updateMatrixWorld();
  const W = transformSolid(pc.solid, pc.mesh.matrixWorld);
  const K = KINDS[pc.kind];
  const res = splitSolid(W, n, d, K.solid, K.cap);
  if (!res) return null;
  const parts = res.map((s) => centerSolid(s));
  if (parts.some((p) => p.solid.m.length < 2)) return null;
  removePiece(pc);
  let rootIdx = -1;
  if (pc.anchored) rootIdx = parts[0].minY <= parts[1].minY ? 0 : 1;
  if (pc.collider) {
    if (rootIdx >= 0) pc.collider.y1 = parts[rootIdx].maxY;
    else pc.collider.dead = true;
  }
  const out = [];
  parts.forEach((part, i) => {
    const anchored = i === rootIdx;
    const np = makePiece(part, pc.kind, anchored, anchored ? pc.collider : null);
    np.cutCD = 0.12;
    if (!anchored) {
      const side = i === 0 ? 1 : -1;
      np.vel.copy(pc.vel).addScaledVector(n, side * 1.4).addScaledVector(kick, power * (0.55 + Math.random() * 0.5)).addScaledVector(UP, 1.2 + Math.random());
      np.ang.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5).add(V().crossVectors(UP, kick).multiplyScalar(power * 0.25));
      if (pc.anchored) {
        // the anime beat: hold, then slide off along the cut
        np.slideT = 0.22;
        const gdir = V(0, -1, 0); gdir.addScaledVector(n, -gdir.dot(n));
        if (gdir.lengthSq() < 0.05) gdir.copy(kick).multiplyScalar(0.3);
        np.slideDir.copy(gdir.normalize());
        np.vel.multiplyScalar(0.35);
      }
    }
    out.push(np);
  });
  cutCount++;
  return out;
}

const _q = new THREE.Quaternion(), _w = V(), _r = V();
function updatePieces(dt) {
  let dyn = 0;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const pc = pieces[i];
    if (pc.dead) { pieces.splice(i, 1); continue; }
    pc.cutCD -= dt;
    if (pc.anchored) continue;
    dyn++;
    pc.age += dt;
    if (pc.shrink > 0) {
      pc.shrink -= dt; const s = clamp(pc.shrink / 0.5, 0, 1); pc.mesh.scale.setScalar(s);
      if (pc.shrink <= 0) removePiece(pc);
      continue;
    }
    if (pc.sleep > 1.2) continue;
    const m = pc.mesh;
    if (pc.slideT > 0) { pc.slideT -= dt; pc.vel.addScaledVector(pc.slideDir, 10 * dt); m.position.addScaledVector(pc.vel, dt); continue; }
    pc.vel.y -= 24 * dt;
    m.position.addScaledVector(pc.vel, dt);
    const al = pc.ang.length();
    if (al > 1e-4) { _q.setFromAxisAngle(_w.copy(pc.ang).divideScalar(al), al * dt); m.quaternion.premultiply(_q); }
    // ground contact using hull samples
    let pen = 0, cp = null;
    for (const s of pc.samples) {
      _w.copy(s).applyQuaternion(m.quaternion).add(m.position);
      const gy = groundAt(_w.x, _w.z, _w.y + 0.4, 0.05);
      if (gy - _w.y > pen) { pen = gy - _w.y; cp = _r.copy(_w); }
    }
    if (pen > 0) {
      m.position.y += pen;
      if (pc.vel.y < 0) pc.vel.y = pc.vel.y < -3 ? -pc.vel.y * 0.22 : 0;
      const fr = Math.exp(-6 * dt); pc.vel.x *= fr; pc.vel.z *= fr;
      const rr = cp.sub(m.position);
      pc.ang.add(V().crossVectors(rr, UP).multiplyScalar(dt * 30 / (pc.radius + 0.3)));
      pc.ang.multiplyScalar(Math.exp(-4.5 * dt));
      if (pc.vel.lengthSq() < 0.3 && pc.ang.lengthSq() < 0.4) pc.sleep += dt; else pc.sleep = 0;
    } else pc.sleep = 0;
    // sides of static colliders
    const pp = m.position; const keepY = pp.y; const foot = V(pp.x, pp.y - pc.radius * 0.4, pp.z);
    const h = resolve(foot, pc.radius * 0.5, pc.radius * 0.8);
    if (h) { pp.x = foot.x; pp.z = foot.z; const vn = pc.vel.dot(h.n); if (vn < 0) pc.vel.addScaledVector(h.n, -vn * 1.3); }
    pp.y = keepY;
    if (Math.hypot(pp.x, pp.z) > ROOM_R + 8) { pc.vel.x -= pp.x * 0.5 * dt; pc.vel.z -= pp.z * 0.5 * dt; }
    if (pp.y < height(pp.x, pp.z) - 6) removePiece(pc);
  }
  // keep the count down: shrink the oldest dynamic bits
  if (dyn > MAXDYN) {
    let oldest = null;
    for (const pc of pieces) if (!pc.anchored && !pc.dead && pc.shrink <= 0 && (!oldest || pc.age > oldest.age)) oldest = pc;
    if (oldest) oldest.shrink = 0.5;
  }
}
function wake(pc) { pc.sleep = 0; }

// ---------- effects ----------
const FX = new THREE.Group(); scene.add(FX);
const puffGeo = new THREE.IcosahedronGeometry(1, 0); addOutlineNormals(puffGeo);
const puffMats = { dust: toon(0xf3e6c4, { grain: 0.1, hatch: false }), leaf: toon(0x6fb83e, { grain: 0.1 }), stone: toon(0xb8b29c, { grain: 0.2 }), juice: toon(0xffb43a, { emissive: 0x402000 }), wood: toon(0xf1d9a0) };
const puffs = [];
for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(puffGeo, puffMats.dust); m.add(new THREE.Mesh(puffGeo, outlineMat(0.08))); m.visible = false; FX.add(m); puffs.push({ m, life: 0, max: 1, vel: V(), s: 1 }); }
let puffI = 0;
function puff(p, vel, s, life = 0.6, mat = 'dust') {
  const o = puffs[puffI++ % puffs.length];
  o.m.visible = true; o.m.material = puffMats[mat]; o.m.position.copy(p); o.vel.copy(vel); o.s = s; o.life = life; o.max = life;
  o.m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
}
function dustRing(p, n, r, spd, s = 0.35) {
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; puff(V(p.x + Math.cos(a) * r, p.y + 0.15, p.z + Math.sin(a) * r), V(Math.cos(a) * spd, 1 + Math.random(), Math.sin(a) * spd), s * (0.7 + Math.random() * 0.6), 0.5 + Math.random() * 0.4); }
}
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const rings = [];
for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), ringMat.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; FX.add(m); rings.push({ m, life: 0, max: 1, r: 1 }); }
let ringI = 0;
function ring(p, r, life = 0.45) { const o = rings[ringI++ % rings.length]; o.m.visible = true; o.m.position.copy(p).add(V(0, 0.2, 0)); o.life = o.max = life; o.r = r; }
const wireGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
const wires = [];
for (let i = 0; i < 6; i++) { const m = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; FX.add(m); wires.push({ m, life: 0, max: 1, r: 1 }); }
let wireI = 0;
function wireBurst(p, r, life = 0.4) { const o = wires[wireI++ % wires.length]; o.m.visible = true; o.m.position.copy(p); o.life = o.max = life; o.r = r; o.m.rotation.set(Math.random() * 3, Math.random() * 3, 0); }
// speed-line sparks at cut points
const sparkGeo = (() => { const a = []; for (let i = 0; i < 14; i++) { const d = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); a.push(d.x * 0.3, d.y * 0.3, d.z * 0.3, d.x, d.y, d.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return g; })();
const sparks = [];
for (let i = 0; i < 8; i++) { const m = new THREE.LineSegments(sparkGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.visible = false; FX.add(m); sparks.push({ m, life: 0, max: 1, r: 1 }); }
let sparkI = 0;
function spark(p, r) { const o = sparks[sparkI++ % sparks.length]; o.m.visible = true; o.m.position.copy(p); o.life = o.max = 0.22; o.r = r; o.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); }
// the cut line flash
const flashes = [];
for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; FX.add(m); flashes.push({ m, life: 0, max: 1, s: 1 }); }
let flashI = 0;
function cutFlash(p, n, s, along) {
  const o = flashes[flashI++ % flashes.length]; o.m.visible = true; o.m.position.copy(p);
  o.m.quaternion.setFromUnitVectors(V(0, 0, 1), n); o.life = o.max = 0.16; o.s = s;
}
// sword trail ribbon
const TRAIL_N = 16;
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
{ const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trailGeo.setIndex(idx); }
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
trail.frustumCulled = false; scene.add(trail);
const trailPts = []; let trailOn = 0;
const _tb = V(), _tt = V();
function updateTrail(dt) {
  H.swordBase.getWorldPosition(_tb); H.swordTip.getWorldPosition(_tt);
  if (trailOn > 0) { trailPts.unshift([_tb.clone(), _tt.clone()]); trailOn -= dt; }
  else if (trailPts.length) trailPts.pop();
  while (trailPts.length > TRAIL_N) trailPts.pop();
  const pa = trailGeo.attributes.position.array, ca = trailGeo.attributes.color.array;
  for (let i = 0; i < TRAIL_N; i++) {
    const s = trailPts[Math.min(i, trailPts.length - 1)] || [_tb, _tt];
    const a = trailPts.length ? 1 - i / Math.max(1, trailPts.length) : 0;
    pa.set([s[0].x, s[0].y, s[0].z, s[1].x, s[1].y, s[1].z], i * 6);
    ca.set([0.2 * a, 0.5 * a, 0.9 * a, a, a, a], i * 6);
  }
  trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
}
// vine rope while swinging
const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5), toon(0x5d8a2a)); rope.visible = false; scene.add(rope);
// grab hint ring
const hint = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffee66, transparent: true, opacity: 0.85, depthTest: false })); hint.visible = false; scene.add(hint);
// blob shadow under the hero for depth reading mid-air
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); blob.rotation.x = -Math.PI / 2; scene.add(blob);

let shockT = 0, shockR = 0, shockS = 0, shockP = V();
function shockwave(p, R, power) {
  shockT = 0.9; shockR = R; shockS = power; shockP.copy(p);
  ring(p, R); wireBurst(p.clone().add(V(0, 0.8, 0)), R * 0.5, 0.45);
  for (const pc of pieces) {
    if (pc.anchored || pc.dead) continue;
    const d = pc.mesh.position.distanceTo(p);
    if (d < R) { const dir = pc.mesh.position.clone().sub(p).setY(0).normalize(); const k = (1 - d / R) * power; pc.vel.addScaledVector(dir, k).addScaledVector(UP, k * 0.7); pc.ang.add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k)); wake(pc); }
  }
}
function updateFX(dt) {
  for (const o of puffs) if (o.life > 0) {
    o.life -= dt; const k = 1 - o.life / o.max;
    o.vel.multiplyScalar(Math.exp(-3 * dt)); o.vel.y += (o.m.material === puffMats.dust ? 0.6 : -6) * dt;
    o.m.position.addScaledVector(o.vel, dt);
    o.m.scale.setScalar(o.s * Math.sin(Math.min(1, k * 1.3) * Math.PI) + 0.001);
    if (o.life <= 0) o.m.visible = false;
  }
  for (const o of rings) if (o.life > 0) { o.life -= dt; const k = 1 - o.life / o.max; o.m.scale.setScalar(0.5 + o.r * k); o.m.material.opacity = (1 - k) * 0.9; if (o.life <= 0) o.m.visible = false; }
  for (const o of wires) if (o.life > 0) { o.life -= dt; const k = 1 - o.life / o.max; o.m.scale.setScalar(0.3 + o.r * Math.sqrt(k)); o.m.material.opacity = 1 - k; o.m.rotation.y += dt * 2; if (o.life <= 0) o.m.visible = false; }
  for (const o of sparks) if (o.life > 0) { o.life -= dt; const k = 1 - o.life / o.max; o.m.scale.setScalar(o.r * (0.4 + k * 1.4)); o.m.material.opacity = 1 - k; if (o.life <= 0) o.m.visible = false; }
  for (const o of flashes) if (o.life > 0) { o.life -= dt; const k = 1 - o.life / o.max; o.m.scale.set(o.s * (0.7 + k * 0.7), 0.025 + 0.07 * (1 - k), 1); o.m.material.opacity = 1 - k * k; if (o.life <= 0) o.m.visible = false; }
  if (shockT > 0) { shockT -= dt; const k = 1 - shockT / 0.9; U.uPush.value.set(shockP.x, shockP.z, shockR * 1.6 * k, shockS * 0.08 * (1 - k)); } else U.uPush.value.w = 0;
}

// ---------- audio (synth) ----------
let AC = null, noiseBuf = null, master = null;
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.6; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function noise(dur, f0, f1, q, vol, type = 'bandpass') {
  if (!AC) return; const t = AC.currentTime;
  const s = AC.createBufferSource(); s.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
function tone(dur, f0, f1, vol, type = 'sine') {
  if (!AC) return; const t = AC.currentTime;
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const SFX = {
  swoosh: () => noise(0.22, 600, 3200, 1.2, 0.35),
  bigSwoosh: () => { noise(0.35, 300, 2600, 0.9, 0.45); },
  jump: () => noise(0.2, 400, 1400, 0.8, 0.18),
  land: () => { tone(0.25, 120, 45, 0.5); noise(0.3, 900, 120, 0.7, 0.4, 'lowpass'); },
  slam: () => { tone(0.5, 90, 30, 0.8); noise(0.6, 1400, 80, 0.6, 0.6, 'lowpass'); },
  wood: () => { tone(0.12, 2100, 1300, 0.18, 'triangle'); noise(0.12, 1800, 700, 2, 0.4); },
  stone: () => { tone(0.18, 900, 500, 0.22, 'square'); noise(0.2, 2600, 400, 1, 0.45); tone(0.6, 3000, 2900, 0.05, 'sine'); },
  juice: () => { noise(0.2, 500, 200, 1.5, 0.5, 'lowpass'); tone(0.1, 1600, 800, 0.1, 'triangle'); },
  leaf: () => noise(0.18, 3000, 1500, 0.6, 0.3),
  grab: () => tone(0.12, 300, 500, 0.15, 'triangle'),
};

// ---------- comic SFX lettering ----------
const sfxLayer = document.getElementById('sfx');
function letter(text, p, cls = '') {
  const v = p.clone().project(camera); if (v.z > 1) return;
  const d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = text;
  d.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; d.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
  d.style.setProperty('--r', (Math.random() * 24 - 12) + 'deg');
  sfxLayer.appendChild(d); setTimeout(() => d.remove(), 700);
}

// ---------- speed lines overlay ----------
const lines = document.getElementById('lines'), lctx = lines.getContext('2d');
function sizeLines() { lines.width = Math.round(innerWidth / 2); lines.height = Math.round(innerHeight / 2); }
sizeLines();
let speedFX = 0;
function drawLines(k) {
  lctx.clearRect(0, 0, lines.width, lines.height);
  if (k < 0.05) return;
  const w = lines.width, h = lines.height, cx = w / 2, cy = h * 0.48, R = Math.hypot(w, h) * 0.6;
  lctx.strokeStyle = world.mood === 'primordial' ? 'rgba(20,0,4,' + (0.55 * k) + ')' : 'rgba(255,255,255,' + (0.55 * k) + ')';
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, r0 = R * (0.45 + Math.random() * 0.25) * (1.15 - k * 0.3);
    lctx.lineWidth = 0.5 + Math.random() * 2.2;
    lctx.beginPath(); lctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); lctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); lctx.stroke();
  }
}

// ---------- impact frames (80s OVA style: ink silhouettes on a flat colour) ----------
const inkOverride = new THREE.MeshBasicMaterial({ color: 0x050203, fog: false });
let impactFrames = 0;
function impactFrame(n = 3) { impactFrames = Math.max(impactFrames, n); }

// ---------- input ----------
const input = { x: 0, y: 0, jump: false, jumpPressed: false, attackPressed: false, sprint: false, camX: 0, camY: 0, manual: 0 };
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.repeat) return; keys.add(e.code); audioInit();
  if (e.code === 'Space') { input.jump = true; input.jumpPressed = true; e.preventDefault(); }
  if (['KeyJ', 'KeyK', 'Enter', 'KeyF'].includes(e.code)) input.attackPressed = true;
  if (e.code === 'KeyM') cycleMood();
  if (e.code === 'KeyT') toggleTune();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') input.jump = false; });
const cvs = renderer.domElement;
const touches = new Map();
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const stickEl = document.getElementById('stick'), knobEl = document.getElementById('knob');
cvs.addEventListener('pointerdown', (e) => {
  audioInit(); hideTitle();
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && stick.id === null) {
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
    stickEl.style.display = 'block'; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px'; knobEl.style.transform = 'translate(-50%,-50%)';
  } else touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), type: e.pointerType, btn: e.button });
  cvs.setPointerCapture(e.pointerId);
});
cvs.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const L = Math.hypot(dx, dy), M = 58;
    if (L > M) { dx *= M / L; dy *= M / L; }
    stick.x = dx / M; stick.y = -dy / M; knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    return;
  }
  const t = touches.get(e.pointerId); if (!t) return;
  const k = t.type === 'touch' ? 0.0075 : 0.0045;
  input.camX += (e.clientX - t.x) * k; input.camY += (e.clientY - t.y) * k * 0.8; input.manual = 1.6;
  t.x = e.clientX; t.y = e.clientY;
});
const endPtr = (e) => {
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.style.display = 'none'; return; }
  const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId);
  if (t.type === 'mouse' && t.btn === 0 && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) < 6 && performance.now() - t.t < 260) input.attackPressed = true;
};
cvs.addEventListener('pointerup', endPtr); cvs.addEventListener('pointercancel', endPtr);
cvs.addEventListener('contextmenu', (e) => e.preventDefault());
function holdBtn(id, down, up) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audioInit(); hideTitle(); el.classList.add('on'); down(); el.setPointerCapture(e.pointerId); });
  const u = (e) => { el.classList.remove('on'); up && up(); };
  el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
}
holdBtn('bJump', () => { input.jump = true; input.jumpPressed = true; }, () => { input.jump = false; });
holdBtn('bSlash', () => { input.attackPressed = true; });
let padPrev = {};
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && [...pads].find((p) => p);
  if (!gp) return null;
  const dz = (v) => Math.abs(v) < 0.15 ? 0 : v;
  const b = (i) => gp.buttons[i] && gp.buttons[i].pressed;
  if (b(0) && !padPrev[0]) input.jumpPressed = true;
  if ((b(2) || b(1)) && !(padPrev[2] || padPrev[1])) input.attackPressed = true;
  const r = { x: dz(gp.axes[0]), y: -dz(gp.axes[1]), cx: dz(gp.axes[2] || 0), cy: dz(gp.axes[3] || 0), jump: b(0), sprint: b(5) || b(7) };
  padPrev = { 0: b(0), 1: b(1), 2: b(2) };
  return r;
}
let padJump = false;
function gatherInput(dt) {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; if (!(keys.has('ShiftLeft') || keys.has('ShiftRight'))) { x *= 1; y *= 1; } }
  if (stick.id !== null) { x = stick.x; y = stick.y; }
  const gp = readPad();
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (gp) {
    if (gp.x || gp.y) { x = gp.x; y = gp.y; }
    if (gp.cx || gp.cy) { input.camX += gp.cx * 2.6 * dt; input.camY += gp.cy * 1.8 * dt; input.manual = 1.2; }
    if (gp.jump !== padJump) { padJump = gp.jump; input.jump = gp.jump || keys.has('Space'); }
    if (gp.sprint) input.sprint = true;
  }
  if (keys.has('KeyQ')) { input.camX -= 2.2 * dt; input.manual = 1.2; }
  if (keys.has('KeyE')) { input.camX += 2.2 * dt; input.manual = 1.2; }
  input.x = x; input.y = y;
}

// ---------- camera ----------
const cam = { yaw: Math.PI, pitch: 0.26, dist: TUNE.camDist, target: P.pos.clone().add(V(0, 1.4, 0)), shake: 0, roll: 0, fov: 62, drama: 0 };
function addShake(a) { cam.shake = Math.min(1.2, cam.shake + a); }
const _cp = V(), _dir = V();
function updateCamera(dt, rdt) {
  cam.yaw += input.camX; cam.pitch = clamp(cam.pitch + input.camY, -0.5, 1.25); input.camX = input.camY = 0;
  input.manual -= rdt;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const want = P.pos.clone().add(V(0, 1.5 - P.quadK * 0.45, 0)).addScaledVector(P.vel, 0.06);
  cam.target.x = damp(cam.target.x, want.x, 12, rdt); cam.target.z = damp(cam.target.z, want.z, 12, rdt);
  cam.target.y = damp(cam.target.y, want.y, P.mode === 'ground' ? 9 : 4.5, rdt);
  if (input.manual <= 0 && hs > 2 && P.mode !== 'swing') {
    const rate = (P.mode === 'ground' ? 1.4 : 0.6) * clamp(hs / 8, 0.3, 1.6);
    cam.yaw += angDiff(cam.yaw, P.face) * (1 - Math.exp(-rate * rdt));
  }
  const airH = P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y);
  let pitchWant = 0.24 - P.quadK * 0.08 + clamp(airH / 30, 0, 0.35);
  if (P.attack === 'plunge') pitchWant = 0.75;
  if (input.manual <= 0) cam.pitch += (pitchWant - cam.pitch) * (1 - Math.exp(-1.2 * rdt));
  const distWant = TUNE.camDist + hs * 0.07 + clamp(airH / 6, 0, 2.5) + (P.mode === 'swing' ? 2 : 0);
  cam.dist = damp(cam.dist, distWant, 3, rdt);
  cam.fov = damp(cam.fov, 60 + clamp(hs - 6, 0, 22) * 0.75 + (P.attack === 'plunge' ? 10 : 0), 4, rdt);
  const turn = clamp(P.turnRate, -4, 4);
  cam.roll = damp(cam.roll, -turn * 0.025 * clamp(hs / 15, 0, 1) + (P.mode === 'wall' ? P.wallSide * 0.12 : 0), 5, rdt);
  _dir.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  // pull in to avoid walls/trees
  let d = cam.dist;
  for (let i = 1; i <= 16; i++) {
    const s = cam.dist * i / 16; _cp.copy(cam.target).addScaledVector(_dir, -s);
    if (inside(_cp, 0.25)) { d = Math.max(1.2, s - 0.5); break; }
  }
  camera.position.copy(cam.target).addScaledVector(_dir, -d);
  const gy = height(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < gy) camera.position.y = gy;
  camera.lookAt(cam.target);
  if (cam.shake > 0) {
    const s = cam.shake * cam.shake * 0.35;
    camera.position.add(V((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    cam.shake = Math.max(0, cam.shake - rdt * 1.8);
  }
  camera.rotateZ(cam.roll);
  camera.fov = cam.fov; camera.updateProjectionMatrix();
}

// ---------- combat ----------
let hitstop = 0;
const ATK = {
  g1: { dur: 0.36, hit: 0.4 }, g2: { dur: 0.36, hit: 0.38 }, g3: { dur: 0.52, hit: 0.42 },
  run: { dur: 0.42, hit: 0.34 }, air: { dur: 0.42, hit: 0.45 }, plunge: { dur: 9, hit: 2 }, plungeEnd: { dur: 0.42, hit: 0.02 },
};
function nearestTarget(range, cone) {
  let best = null, bd = 1e9; const f = fwd(P.face);
  for (const pc of pieces) {
    if (pc.dead) continue;
    const dx = pc.mesh.position.x - P.pos.x, dz = pc.mesh.position.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) continue;
    if (pc.maxY < P.pos.y - 0.3 || pc.minY > P.pos.y + 2.4) continue;
    if ((dx * f.x + dz * f.z) / d < Math.cos(cone)) continue;
    if (d < bd) { bd = d; best = pc; }
  }
  return best;
}
function startAttack(type) {
  P.attack = type; P.attackT = 0; P.attackDur = ATK[type].dur; P.hitDone = false; P.buffer = 0;
  trailOn = type === 'plunge' ? 0 : P.attackDur * 0.75;
  if (type !== 'plunge' && type !== 'plungeEnd') (type === 'g3' || type === 'run' ? SFX.bigSwoosh : SFX.swoosh)();
  // aim: face the stick direction, or snap toward a nearby target
  const mv = moveDir();
  if (mv.l > 0.2 && P.mode === 'ground') P.face = Math.atan2(mv.x, mv.z);
  else { const t = nearestTarget(3.6, 1.0); if (t && P.mode === 'ground') P.face = Math.atan2(t.mesh.position.x - P.pos.x, t.mesh.position.z - P.pos.z); }
  if (type === 'g1') P.speed = Math.max(P.speed * 0.5, 3.5);
  if (type === 'g2') P.speed = Math.max(P.speed * 0.5, 3);
  if (type === 'g3') P.speed = Math.max(P.speed * 0.4, 5.5);
  if (type === 'air') { P.vel.y = Math.max(P.vel.y, 2.5); P.airAttacks++; }
  if (type === 'plunge') { const f = fwd(P.face); P.vel.set(f.x * 7, -36, f.z * 7); P.flip = 0; P.flipRate = 0; SFX.bigSwoosh(); }
}
function attackPressed() {
  if (P.mode === 'ground') {
    if (P.attack) { if (P.attack === 'g1' || P.attack === 'g2') P.buffer = 0.3; return; }
    if (P.quadK > 0.6 && P.speed > 14) startAttack('run');
    else startAttack('g1');
  } else {
    if (P.mode === 'wall' || P.mode === 'swing') { releaseToAir(0.6); }
    if (P.attack === 'plunge') return;
    const above = P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y);
    if (above > 4.5) startAttack('plunge');
    else if (!P.attack && P.airAttacks < 2) startAttack('air');
  }
}
let swingCuts = 0;
function doCut(type) {
  const f = fwd(P.face), right = V(-f.z, 0, f.x);
  let n, sector, reach, y0 = P.pos.y - 0.4, y1 = P.pos.y + 2.6, planeY = P.pos.y + 1.05, vertical = false, power = 5;
  const tilt = (a) => UP.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a)).normalize();
  switch (type) {
    case 'g1': n = tilt(0.38 + (Math.random() - 0.5) * 0.15); sector = 1.5; reach = 2.9; power = 4; break;
    case 'g2': n = tilt(-0.32 + (Math.random() - 0.5) * 0.15); sector = 1.5; reach = 2.9; planeY = P.pos.y + 1.25; power = 4; break;
    case 'run': n = tilt((Math.random() - 0.5) * 0.3); sector = 1.2; reach = 3.6; planeY = P.pos.y + 0.85; power = 9; break;
    case 'air': n = tilt((Math.random() - 0.5) * 0.5); sector = Math.PI; reach = 3.3; planeY = P.pos.y + 0.95; y0 = P.pos.y - 1.4; power = 6; break;
    case 'g3': n = right.clone().addScaledVector(UP, 0.12).normalize(); sector = 0.75; reach = 3.1; vertical = true; y0 = P.pos.y - 1; y1 = P.pos.y + 3.2; power = 6; break;
    case 'plungeEnd': n = right.clone(); sector = Math.PI; reach = 3.8; vertical = true; y0 = P.pos.y - 1; y1 = P.pos.y + 4; power = 9; break;
  }
  const kick = f.clone();
  let hits = 0;
  const targets = pieces.filter((pc) => !pc.dead && pc.cutCD <= 0 && pc.radius > 0.13);
  for (const pc of targets) {
    if (hits >= 9) break;
    const c = pc.mesh.position;
    const dx = c.x - P.pos.x, dz = c.z - P.pos.z, dh = Math.hypot(dx, dz);
    const hr = pc.anchored ? Math.max(pc.size.x, pc.size.z) * 0.5 : pc.radius * 0.7;
    if (dh - hr > reach) continue;
    if (dh > 0.8 && sector < Math.PI) { const cosA = (dx * f.x + dz * f.z) / dh; if (cosA < Math.cos(sector)) continue; }
    const minY = pc.anchored ? pc.minY : c.y - pc.radius, maxY = pc.anchored ? pc.maxY : c.y + pc.radius;
    if (maxY < y0 || minY > y1) continue;
    let pn = n, d;
    if (vertical) {
      // vertical planes pivot around the hero so radial objects get split facing him
      const toObj = V(dx, 0, dz); if (type === 'plungeEnd' && toObj.lengthSq() > 0.01) pn = V(-dz, 0, dx).normalize();
      d = pn.dot(c) + (Math.random() - 0.5) * pc.radius * 0.3;
    } else {
      const h = maxY - minY;
      const qy = clamp(planeY, minY + Math.max(0.12, h * 0.12), maxY - Math.max(0.06, h * 0.08));
      const Q = V(c.x, pc.anchored ? qy : c.y + clamp(planeY - c.y, -pc.radius * 0.5, pc.radius * 0.5), c.z);
      d = pn.dot(Q);
    }
    const kickDir = type === 'air' || type === 'plungeEnd' ? V(dx, 0, dz).normalize() : kick;
    const res = splitPiece(pc, pn, d, kickDir, power);
    if (!res) continue;
    hits++;
    const sfx = KINDS[pc.kind].sfx;
    const hp = c.clone();
    spark(hp, 0.9 + pc.radius); cutFlash(hp, pn, pc.radius * 2.6 + 0.6);
    const pm = sfx === 'leaf' ? 'leaf' : sfx === 'stone' ? 'stone' : sfx === 'juice' ? 'juice' : 'wood';
    for (let i = 0; i < 4; i++) puff(hp.clone().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(pc.radius)), V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(4), 0.08 + Math.random() * 0.1, 0.5, pm);
    SFX[sfx]();
  }
  if (hits) {
    hitstop = Math.max(hitstop, Math.min(0.13, 0.055 + hits * 0.015));
    addShake(0.18 + hits * 0.06);
    swingCuts += hits;
    if (hits >= 3) { impactFrame(2); letter('斬', P.pos.clone().add(V(0, 2.4, 0)), 'big'); }
    else letter(hits > 1 ? 'ZAN!!' : 'ZAN!', P.pos.clone().add(f.clone().multiplyScalar(1.4)).add(V(0, 1.8, 0)));
  }
  return hits;
}
// wrecking ball: galloping through soft things cuts them on contact
function bodySlam() {
  if (P.quadK < 0.7 || P.speed < 15 || P.mode !== 'ground') return;
  const f = fwd(P.face);
  for (const pc of pieces) {
    if (pc.dead || pc.cutCD > 0 || pc.kind === 'stone') continue;
    const c = pc.mesh.position, dx = c.x - P.pos.x, dz = c.z - P.pos.z, dh = Math.hypot(dx, dz);
    const hr = pc.anchored ? Math.max(pc.size.x, pc.size.z) * 0.5 : pc.radius * 0.6;
    if (dh - hr > 0.9) continue;
    if (!pc.anchored) { pc.vel.addScaledVector(f, P.speed * 0.6).add(V(0, 4, 0)); pc.ang.add(V(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(8)); wake(pc); pc.cutCD = 0.3; continue; }
    if (pc.kind === 'wood' && pc.size.x > 1.5 && pc.maxY - pc.minY > 3 && pc.radius > 2.5) { /* young trees: cut low */ }
    const n = UP.clone().addScaledVector(V(-f.z, 0, f.x), (Math.random() - 0.5) * 0.6).normalize();
    const res = splitPiece(pc, n, n.dot(V(c.x, clamp(P.pos.y + 0.6, pc.minY + 0.15, pc.maxY - 0.1), c.z)), f, P.speed * 0.55);
    if (res) { P.speed *= 0.93; hitstop = Math.max(hitstop, 0.03); addShake(0.12); SFX[KINDS[pc.kind].sfx](); puff(c.clone(), f.clone().multiplyScalar(4), 0.2, 0.5, pc.kind === 'plant' || pc.kind === 'bamboo' ? 'leaf' : 'wood'); }
  }
}

// ---------- movement ----------
function moveDir() {
  const f = V(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)), r = V(-f.z, 0, f.x);
  const v = f.multiplyScalar(input.y).addScaledVector(r, input.x);
  const l = Math.min(1, Math.hypot(input.x, input.y));
  if (v.lengthSq() > 1e-6) v.normalize();
  return { x: v.x, z: v.z, l, v };
}
function doJump(vy, fwdBoost = 0) {
  P.mode = 'air'; P.vel.y = vy; P.jumpT = 0; P.jumpCut = false; P.bigJump = true; P.coyote = 0; P.airAttacks = 0;
  if (fwdBoost) { const f = fwd(P.face); P.vel.x += f.x * fwdBoost; P.vel.z += f.z * fwdBoost; }
  P.peakY = P.pos.y; SFX.jump();
  dustRing(P.pos, 6, 0.4, 2.5, 0.22);
}
function releaseToAir(boost = 1) {
  if (P.mode === 'swing') { rope.visible = false; P.swingCD = 0.35; }
  if (P.mode === 'wall') P.wallCD = 0.3;
  P.mode = 'air'; P.swing = null; P.wall = null; P.jumpT = 0.4; P.jumpCut = true; P.peakY = P.pos.y;
}
function startFlip(turns = 1, time = 0.6) { P.flip = 0.0001; P.flipRate = turns * Math.PI * 2 / time; }
function land(groundY) {
  P.mantle = null;
  const fall = P.peakY - groundY, impact = -P.vel.y;
  P.pos.y = groundY; P.mode = 'ground'; P.flip = 0; P.flipRate = 0; P.spin = 0; P.airAttacks = 0;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  P.speed = hs; if (hs > 0.5) P.face = Math.atan2(P.vel.x, P.vel.z);
  P.vel.y = 0;
  if (P.attack === 'plunge') {
    startAttack('plungeEnd'); P.crouchK = 1; P.crouchT = 0.35;
    shockwave(P.pos, 9, 16); addShake(1.0); SFX.slam(); impactFrame(3);
    dustRing(P.pos, 16, 1, 9, 0.6); letter('DOOM', P.pos.clone().add(V(0, 1, 0)), 'big');
    P.speed = 0;
    return;
  }
  if (P.attack === 'air') { P.attack = null; P.spin = 0; }
  if (impact > 19 || fall > 10) {
    const k = clamp((fall - 8) / 14, 0.3, 1);
    if (P.quadK > 0.5 && hs > 12) { P.crouchK = 0.3; P.crouchT = 0.08; }
    else { P.crouchK = 1; P.crouchT = 0.12 + k * 0.18; P.speed *= 0.4; }
    shockwave(P.pos, 4 + k * 6, 6 + k * 10); addShake(0.35 + k * 0.6); SFX.land();
    dustRing(P.pos, 12, 0.7, 5 + k * 5, 0.45); if (k > 0.7) { letter('DON', P.pos.clone().add(V(0, 0.6, 0))); impactFrame(1); }
  } else if (impact > 6) { P.crouchK = 0.45; P.crouchT = 0.07; dustRing(P.pos, 6, 0.4, 2, 0.25); SFX.land(); }
}

function step(dt) {
  P.t += dt;
  const mv = moveDir();
  P.wallCD -= dt; P.swingCD -= dt; P.buffer -= dt; P.coyote -= dt;
  // attack progress
  if (P.attack) {
    P.attackT += dt / P.attackDur;
    if (!P.hitDone && P.attackT >= ATK[P.attack].hit) { P.hitDone = true; doCut(P.attack); if (P.attack === 'g3') { shockwave(P.pos.clone().add(fwd(P.face).multiplyScalar(1.6)), 3.5, 5); addShake(0.25); dustRing(P.pos.clone().add(fwd(P.face).multiplyScalar(1.6)), 6, 0.3, 3, 0.25); } }
    if (P.attack === 'air') P.spin = -P.attackT * Math.PI * 2;
    if (P.attackT >= 0.6 && P.buffer > 0 && (P.attack === 'g1' || P.attack === 'g2')) { const nx = P.attack === 'g1' ? 'g2' : 'g3'; startAttack(nx); }
    else if (P.attackT >= 1) { P.attack = null; P.spin = 0; }
  }
  if (input.attackPressed) { attackPressed(); input.attackPressed = false; }
  const jp = input.jumpPressed; input.jumpPressed = false;

  if (P.mode === 'ground') {
    // --- run, momentum, quadruped sprint ---
    const att = P.attack && P.attack !== 'run';
    let target = 0;
    const sprinting = (mv.l > 0.85 && P.speed > TUNE.walk * 0.8) || (input.sprint && mv.l > 0.3);
    P.sprintCharge = sprinting ? Math.min(1, P.sprintCharge + dt / (input.sprint ? 0.25 : 0.6)) : Math.max(0, P.sprintCharge - dt * 1.6);
    if (mv.l > 0.05) target = mv.l < 0.85 && !input.sprint ? mv.l / 0.85 * TUNE.walk : lerp(TUNE.walk, TUNE.sprint, P.sprintCharge);
    if (att) target = 0;
    const prevFace = P.face;
    if (mv.l > 0.05 && !att) {
      const tgt = Math.atan2(mv.x, mv.z), d = angDiff(P.face, tgt);
      if (P.speed > 11 && Math.abs(d) > 2.2) { P.skid = 1; }
      if (P.skid > 0.5) { P.speed = Math.max(0, P.speed - 40 * dt); if (P.speed < 2.5) { P.face = tgt; P.skid = 0; } if (Math.random() < 0.5) puff(P.pos.clone().add(V(0, 0.1, 0)), V((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2), 0.25, 0.5); }
      else { const rate = lerp(16, 4.2, clamp(P.speed / TUNE.sprint, 0, 1)); P.face += clamp(d, -rate * dt, rate * dt); }
    }
    P.skid = Math.max(0, P.skid - dt * 2.5);
    if (P.skid < 0.5) {
      if (target > P.speed) P.speed = Math.min(target, P.speed + TUNE.accel * (P.speed < TUNE.walk ? 1 : 0.45) * dt);
      else P.speed = Math.max(target, P.speed - (mv.l > 0.05 ? 16 : 24) * dt);
    }
    if (P.attack && P.attack !== 'run') P.speed = Math.max(0, P.speed - 14 * dt);
    P.turnRate = angDiff(prevFace, P.face) / Math.max(dt, 1e-4);
    const f = fwd(P.face);
    P.vel.set(f.x * P.speed, 0, f.z * P.speed);
    P.quadK = damp(P.quadK, (P.speed > 13 && !(P.attack && P.attack !== 'run')) ? 1 : 0, P.speed > 13 ? 7 : 10, dt);
    P.phase += dt * (P.quadK > 0.5 ? 3.2 + P.speed * 0.42 : 2 + P.speed * 1.05);
    P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
    const hit = resolve(P.pos);
    // sprinting into a wall: run up it
    if (hit && P.speed > 12 && !P.attack) {
      const into = -(f.x * hit.n.x + f.z * hit.n.z);
      const along = V(f.x, 0, f.z).addScaledVector(hit.n, into);
      if (into > 0.75) startWall(hit.n, true);
      else if (into > 0.2 && along.length() > 0.5) { P.vel.y = 4; startWall(hit.n, false); }
    } else if (hit) P.speed *= Math.max(0, 1 - Math.abs(f.dot(hit.n)) * 0.6);
    if (P.mode === 'ground') {
      const g = groundAt(P.pos.x, P.pos.z, P.pos.y);
      if (P.pos.y - g > 0.55) { P.mode = 'air'; P.coyote = 0.12; P.vel.y = 0; P.jumpT = 9; P.jumpCut = true; P.peakY = P.pos.y; }
      else P.pos.y = g;
    }
    if (jp && (P.mode === 'ground' || P.coyote > 0)) {
      P.attack = P.attack === 'run' ? P.attack : null;
      doJump(TUNE.jump + P.quadK * 1.5, P.quadK * 2);
    }
    if (P.crouchT > 0) P.crouchT -= dt; else P.crouchK = damp(P.crouchK, 0, 12, dt);
    bodySlam();
    if (P.quadK > 0.6 && P.speed > 16 && Math.random() < dt * 7) puff(P.pos.clone().addScaledVector(f, -0.6).add(V((Math.random() - 0.5) * 0.6, 0.1, (Math.random() - 0.5) * 0.6)), V(-f.x * 1.5, 2.2, -f.z * 1.5), 0.17, 0.4);
  } else if (P.mode === 'air') {
    P.jumpT += dt;
    if (P.coyote > 0 && jp) { doJump(TUNE.jump); }
    else if (jp && P.swingCD <= 0) tryGrab();
    if (P.mode === 'air') {
      const rising = P.vel.y > 0;
      if (!input.jump && rising && !P.jumpCut && P.jumpT < 1.5) { P.vel.y *= 0.72; P.jumpCut = true; }
      if (input.jump && rising && !P.jumpCut && P.jumpT < 0.36) P.vel.y += TUNE.thrust * dt;
      let g = rising ? (input.jump && !P.jumpCut ? TUNE.holdG : TUNE.riseG) : (input.jump ? TUNE.floatG : TUNE.fallG);
      if (P.attack === 'plunge') g = 0;
      if (P.attack === 'air') g *= 0.35;
      P.vel.y -= g * dt;
      const term = input.jump && P.attack !== 'plunge' ? -8 : -34;
      if (P.vel.y < term && P.attack !== 'plunge') P.vel.y = damp(P.vel.y, term, 6, dt);
      P.glide = input.jump && !rising && P.attack !== 'plunge';
      // big held jumps get an anime front flip near the top
      if (input.jump && !P.jumpCut && P.jumpT > 0.3 && P.flip === 0 && P.bigJump) { startFlip(1, 0.7); P.bigJump = false; }
      // air control keeps momentum
      if (P.attack !== 'plunge') {
        const hs = Math.hypot(P.vel.x, P.vel.z), cap = Math.max(TUNE.walk, hs);
        const tx = mv.x * mv.l * cap, tz = mv.z * mv.l * cap;
        let dx = tx - P.vel.x, dz = tz - P.vel.z; const dl = Math.hypot(dx, dz), mx = TUNE.airCtl * dt * (mv.l > 0.05 ? 1 : 0.15);
        if (dl > mx) { dx *= mx / dl; dz *= mx / dl; }
        P.vel.x += dx; P.vel.z += dz;
        if (hs > 1.5 && !P.attack) { const tgt = Math.atan2(P.vel.x, P.vel.z); const prev = P.face; P.face += angDiff(P.face, tgt) * (1 - Math.exp(-6 * dt)); P.turnRate = angDiff(prev, P.face) / dt; }
      }
      P.pos.addScaledVector(P.vel, dt);
      if (P.pos.y > P.peakY) P.peakY = P.pos.y;
      const hit = resolve(P.pos);
      if (hit && P.wallCD <= 0 && P.attack !== 'plunge') {
        const vh = V(P.vel.x, 0, P.vel.z), into = -vh.dot(hit.n), along = vh.clone().addScaledVector(hit.n, into);
        if (along.length() > 4 && into > -1) startWall(hit.n, false);
        else if (into > 4 || (mv.l > 0.5 && -(mv.x * hit.n.x + mv.z * hit.n.z) > 0.7)) startWall(hit.n, true);
        else { const vn = P.vel.dot(hit.n); if (vn < 0) P.vel.addScaledVector(hit.n, -vn); }
      } else if (hit) { const vn = P.vel.dot(hit.n); if (vn < 0) P.vel.addScaledVector(hit.n, -vn); }
      if (P.mantle) { P.mantle.t -= dt; if (!hit) { P.vel.x = P.mantle.dir.x * 5; P.vel.z = P.mantle.dir.z * 5; } if (P.mantle.t <= 0) P.mantle = null; }
      const g2 = groundAt(P.pos.x, P.pos.z, P.pos.y);
      if (P.pos.y <= g2 && P.vel.y <= 0) land(g2);
      // ceiling bonk under platforms
    }
  } else if (P.mode === 'wall') {
    wallStep(dt, jp, mv);
  } else if (P.mode === 'swing') {
    swingStep(dt, jp, mv);
  }
  // flip / lean
  if (P.flipRate) { P.flip += P.flipRate * dt; if (P.flip >= Math.PI * 2) { P.flip = 0; P.flipRate = 0; } }
  const leanWant = P.mode === 'ground' ? clamp(-P.turnRate * 0.06 * clamp(P.speed / 12, 0, 1.2), -0.5, 0.5) : P.mode === 'wall' ? -P.wallSide * 0.45 : 0;
  P.lean = damp(P.lean, leanWant, 10, dt);
  // keep inside the room
  const rr = Math.hypot(P.pos.x, P.pos.z);
  if (rr > ROOM_R) { P.pos.x *= ROOM_R / rr; P.pos.z *= ROOM_R / rr; const n = V(-P.pos.x, 0, -P.pos.z).normalize(); const vn = P.vel.dot(n); if (vn < 0) P.vel.addScaledVector(n, -vn); }
  if (P.pos.y < height(P.pos.x, P.pos.z) - 2) { P.pos.y = height(P.pos.x, P.pos.z); P.vel.y = 0; }

  // kick loose pieces
  for (const pc of pieces) {
    if (pc.anchored || pc.dead || pc.slideT > 0) continue;
    const d = pc.mesh.position.distanceTo(_w.copy(P.pos).add(V(0, 0.6, 0)));
    if (d < pc.radius + 0.55) {
      const sp = Math.hypot(P.vel.x, P.vel.z);
      if (sp > 2) { pc.vel.x += P.vel.x * 0.5 * dt * 10; pc.vel.z += P.vel.z * 0.5 * dt * 10; pc.vel.y += sp * 0.2; wake(pc); }
    }
  }
  updatePieces(dt);
  world.update(dt, P.t, P.pos);
}

function startWall(n, vertical) {
  P.mode = 'wall'; P.wall = { n: n.clone(), vertical }; P.attack = null; P.spin = 0;
  P.wallT = vertical ? 0.85 : 1.35; P.jumpCut = true;
  const vh = V(P.vel.x, 0, P.vel.z); const along = vh.clone().addScaledVector(n, -vh.dot(n));
  if (!vertical) {
    P.wall.dir = along.lengthSq() > 0.01 ? along.normalize() : V(-n.z, 0, n.x);
    P.wall.speed = Math.max(12, vh.length());
    P.vel.y = Math.max(P.vel.y, 3);
    P.wallSide = Math.sign(V().crossVectors(P.wall.dir, n).y) || 1;
    P.face = Math.atan2(P.wall.dir.x, P.wall.dir.z);
  } else {
    P.vel.y = Math.max(P.vel.y, 13); P.wallSide = 0;
    P.face = Math.atan2(-n.x, -n.z);
  }
  SFX.grab();
}
function wallStep(dt, jp, mv) {
  const W = P.wall; P.wallT -= dt; P.phase += dt * 16;
  if (jp) {
    const n = W.n;
    P.vel.set(n.x * 10, TUNE.jump + 2, n.z * 10);
    if (!W.vertical) P.vel.addScaledVector(W.dir, W.speed * 0.8);
    else P.vel.addScaledVector(n, 2);
    releaseToAir(); P.jumpT = 0; P.jumpCut = false; P.bigJump = false; P.wallCD = 0.35; startFlip(1, 0.55); SFX.jump(); dustRing(P.pos, 5, 0.3, 2, 0.2);
    P.face = Math.atan2(P.vel.x, P.vel.z);
    return;
  }
  if (W.vertical) { P.vel.set(-W.n.x * 1.5, P.vel.y - 9 * dt, -W.n.z * 1.5); }
  else { P.vel.x = W.dir.x * W.speed; P.vel.z = W.dir.z * W.speed; P.vel.y -= 5 * dt; P.vel.addScaledVector(W.n, -2); }
  P.pos.addScaledVector(P.vel, dt);
  const hit = resolve(P.pos);
  if (hit) { W.n.lerp(hit.n, 0.5).normalize(); if (!W.vertical) { const d = W.dir.clone().addScaledVector(W.n, -W.dir.dot(W.n)); if (d.lengthSq() > 0.01) W.dir.copy(d.normalize()); P.face = Math.atan2(W.dir.x, W.dir.z); } }
  if (Math.random() < dt * 20) puff(P.pos.clone().addScaledVector(W.n, -0.4).add(V(0, 0.3, 0)), W.n.clone().multiplyScalar(1.5), 0.18, 0.4);
  const still = wallAhead(P.pos, W.n);
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y);
  if (!still) {
    if (W.vertical) { P.vel.set(-W.n.x * 2, 11, -W.n.z * 2); startFlip(1, 0.5); releaseToAir(); P.mantle = { dir: W.n.clone().negate(), t: 0.7 }; return; } // vault over the top
    releaseToAir(); return;
  }
  if (P.pos.y <= g && P.vel.y <= 0) { P.mode = 'air'; land(g); return; }
  if (P.wallT <= 0) { P.vel.addScaledVector(W.n, 4); releaseToAir(); }
}
function findAnchor() {
  let best = null, bd = 1e9;
  const hand = P.pos.clone().add(V(0, 1.7, 0));
  for (const a of world.anchors) {
    if (a === P.lastAnchor && P.swingCD > -0.4) continue;
    if (a.p.y < P.pos.y + 1.2) continue;
    const d = a.p.distanceTo(hand);
    if (d > a.len + 3 || Math.hypot(a.p.x - P.pos.x, a.p.z - P.pos.z) > 9) continue;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}
function tryGrab() {
  const a = findAnchor(); if (!a) return false;
  const hand = P.pos.clone().add(V(0, 1.7, 0));
  P.mode = 'swing'; P.swing = { a, L: clamp(a.p.distanceTo(hand), 2.5, a.len + 0.5) }; P.lastAnchor = a; P.attack = null; P.spin = 0; P.flip = 0; P.flipRate = 0;
  // keep momentum, convert some downward speed into the swing
  const hs = Math.hypot(P.vel.x, P.vel.z); if (hs > 1) { const k = Math.min(-P.vel.y, 10) * 0.4; if (k > 0) { P.vel.x += P.vel.x / hs * k; P.vel.z += P.vel.z / hs * k; } }
  SFX.grab(); return true;
}
function swingStep(dt, jp, mv) {
  const S = P.swing, a = S.a.p;
  if (jp) {
    P.vel.multiplyScalar(1.12); P.vel.y = Math.max(P.vel.y + 7, 10);
    releaseToAir(); P.jumpT = 0; P.jumpCut = false; startFlip(P.vel.y > 14 ? 2 : 1, 0.75); SFX.jump(); return;
  }
  P.vel.y -= 24 * dt;
  P.vel.x += mv.x * mv.l * 11 * dt; P.vel.z += mv.z * mv.l * 11 * dt;
  const hand = P.pos.clone().add(V(0, 1.7, 0)).addScaledVector(P.vel, dt);
  const d = hand.clone().sub(a); const L = d.length();
  if (S.L > 2.6 && input.jump === false && mv.l < 0.1) S.L = S.L; // hold length
  if (L > S.L) { d.multiplyScalar(1 / L); hand.copy(a).addScaledVector(d, S.L); const vr = P.vel.dot(d); if (vr > 0) P.vel.addScaledVector(d, -vr); }
  P.pos.copy(hand).sub(V(0, 1.7, 0));
  resolve(P.pos);
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (hs > 1) P.face += angDiff(P.face, Math.atan2(P.vel.x, P.vel.z)) * (1 - Math.exp(-5 * dt));
  P.swingPhase = clamp((P.vel.x * Math.sin(P.face) + P.vel.z * Math.cos(P.face)) / 12, -1, 1);
  P.peakY = P.pos.y;
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y);
  if (P.pos.y <= g) { rope.visible = false; P.swing = null; P.mode = 'air'; land(g); return; }
  // rope
  const hp = P.pos.clone().add(V(0, 1.85, 0));
  rope.visible = true; rope.position.copy(a).add(hp).multiplyScalar(0.5);
  rope.scale.set(1, a.distanceTo(hp), 1); rope.quaternion.setFromUnitVectors(UP, a.clone().sub(hp).normalize());
}

// ---------- UI ----------
const titleEl = document.getElementById('title');
let started = params.has('play');
function hideTitle() { if (!started) { started = true; titleEl.classList.add('gone'); } }
if (started) titleEl.classList.add('gone');
titleEl.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); hideTitle(); });
const moodOrder = ['terrae', 'signal', 'primordial'];
const moodBtn = document.getElementById('bMood');
function cycleMood() {
  const i = (moodOrder.indexOf(world.mood) + 1) % moodOrder.length;
  const M = world.setMood(moodOrder[i]); moodBtn.textContent = M.label;
  document.body.dataset.mood = moodOrder[i];
}
moodBtn.addEventListener('click', (e) => { e.stopPropagation(); cycleMood(); });
const tuneEl = document.getElementById('tune');
function toggleTune() { tuneEl.classList.toggle('open'); }
document.getElementById('bTune').addEventListener('click', (e) => { e.stopPropagation(); toggleTune(); });
{
  const SPEC = [['walk', 'Run speed', 4, 16, 0.5], ['sprint', 'All-fours speed', 12, 40, 0.5], ['accel', 'Acceleration', 8, 80, 1], ['jump', 'Jump launch', 6, 22, 0.5], ['thrust', 'Hold thrust', 0, 40, 1],
    ['holdG', 'Gravity (holding, rising)', 2, 30, 0.5], ['riseG', 'Gravity (released, rising)', 8, 60, 1], ['fallG', 'Gravity (falling)', 4, 50, 0.5], ['floatG', 'Gravity (holding, falling)', 1, 30, 0.5], ['airCtl', 'Air control', 2, 50, 1], ['camDist', 'Camera distance', 3, 14, 0.2]];
  const body = tuneEl.querySelector('.rows');
  for (const [k, label, mn, mx, st] of SPEC) {
    const row = document.createElement('label');
    row.innerHTML = `<span>${label}</span><input type="range" min="${mn}" max="${mx}" step="${st}" value="${TUNE[k]}"><b>${TUNE[k]}</b>`;
    const inp = row.querySelector('input'), b = row.querySelector('b');
    inp.addEventListener('input', () => { TUNE[k] = parseFloat(inp.value); b.textContent = inp.value; localStorage.setItem('terrae-tune', JSON.stringify(TUNE)); });
    body.appendChild(row);
  }
  tuneEl.querySelector('.reset').addEventListener('click', () => { localStorage.removeItem('terrae-tune'); Object.assign(TUNE, DEF); body.querySelectorAll('label').forEach((row, i) => { const k = SPEC[i][0]; row.querySelector('input').value = TUNE[k]; row.querySelector('b').textContent = TUNE[k]; }); });
  tuneEl.querySelector('.close').addEventListener('click', toggleTune);
  tuneEl.addEventListener('pointerdown', (e) => e.stopPropagation());
}
const cutEl = document.getElementById('cuts');
document.body.classList.toggle('touch', isTouch);

// ---------- loop ----------
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
const tmpV = V();
function frame(now) {
  if (window.TERRAE && TERRAE.paused) { last = now; render(0); requestAnimationFrame(frame); return; }
  const rdt = Math.min(0.1, (now - last) / 1000); last = now;
  gatherInput(rdt);
  U.uTime.value += rdt;
  if (hitstop > 0) { hitstop -= rdt; input.jumpPressed = input.jumpPressed; }
  else {
    acc += rdt; let n = 0;
    while (acc >= STEP && n < 5) { step(STEP); acc -= STEP; n++; updateFX(STEP); }
    if (n === 5) acc = 0;
  }
  render(rdt);
  requestAnimationFrame(frame);
}
function render(rdt) {
  // hero pose + placement
  H.root.position.copy(P.pos); H.root.rotation.y = P.face;
  poseHero(H, { mode: P.mode, speed: P.mode === 'ground' ? P.speed : 0, phase: P.phase, vy: P.vel.y, glide: P.glide, t: P.t, attack: P.attack, attackT: clamp(P.attackT, 0, 1), crouchK: P.crouchK, skid: P.skid, swingPhase: P.swingPhase || 0, wallSide: P.wallSide || 0, quadK: P.quadK, flip: P.flip, spin: P.spin, lean: P.lean }, hitstop > 0 ? 0 : rdt);
  U.uPlayer.value.copy(P.pos);
  updateTrail(hitstop > 0 ? 0 : rdt);
  updateCamera(hitstop > 0 ? 0 : rdt, rdt);
  // blob shadow + grab hint
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.1);
  blob.position.set(P.pos.x, g + 0.04, P.pos.z); const hh = P.pos.y - g; blob.visible = hh > 0.4; blob.scale.setScalar(clamp(1 - hh / 30, 0.3, 1)); blob.material.opacity = 0.3 * clamp(1 - hh / 30, 0.2, 1);
  const a = P.mode === 'air' ? findAnchor() : null;
  hint.visible = !!a; if (a) { hint.position.copy(a.p).add(V(0, -Math.min(2, a.len * 0.3), 0)); hint.lookAt(camera.position); hint.scale.setScalar(1 + Math.sin(P.t * 10) * 0.15); }
  // speed lines
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const sp = Math.max(clamp((hs - 15) / 12, 0, 1), clamp((-P.vel.y - 18) / 14, 0, 1), P.attack === 'plunge' ? 1 : 0, hitstop > 0 ? 0.6 : 0);
  speedFX = damp(speedFX, sp, 8, rdt); drawLines(speedFX);
  cutEl.textContent = '斬 ' + cutCount;
  if (impactFrames > 0) {
    impactFrames--;
    const bg = scene.background; world.sky.visible = false;
    scene.background = new THREE.Color(impactFrames % 2 ? 0xf4ecd8 : (world.mood === 'primordial' ? 0xffd040 : 0xe0202c));
    scene.overrideMaterial = inkOverride; const fog = scene.fog; scene.fog = null;
    renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; world.sky.visible = true;
    return;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// ---------- debug / test hooks ----------
window.TERRAE = {
  P, cam, input, pieces, TUNE, world, camera, renderer,
  step(n = 1, dt = STEP) { for (let i = 0; i < n; i++) { step(dt); updateFX(dt); } render(dt); },
  cut(type) { return doCut(type); },
  attack() { attackPressed(); },
  mood(m) { const M = world.setMood(m); moodBtn.textContent = M.label; document.body.dataset.mood = m; },
  impact() { impactFrame(3); },
  info() { return { pieces: pieces.length, dyn: pieces.filter((p) => !p.anchored).length, cuts: cutCount, mode: P.mode, pos: P.pos.toArray().map((v) => +v.toFixed(2)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
};
