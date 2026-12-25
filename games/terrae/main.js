// TERRÆ — jungle test room. Movement, sword cutting, camera, effects, input.
import { THREE, U, toon, merge, outlineMat, addOutlineNormals, clamp, lerp, smooth, damp, angDiff } from './lib.js';
import { buildWorld, height, KINDS, ROOM_R } from './world.js';
import { loadCast, buildHero, buildDevil, buildDemon, freeDemon, copyPose, VARIANTS } from './cast.js';
import { poseHero, poseDemon, stride } from './anim.js';
import { splitSolid, centerSolid, geometryFromSolid, transformSolid, hullSamples, solidFromGeometry, joinSolids } from './cut.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const low = isTouch || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || params.has('low');
const film = params.has('film'), quality = { low, film };   // film: smooth edges and sharp shadows for trailer capture

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: !low || film, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2500);

const loadEl = document.getElementById('load');
const cast = await loadCast((k) => { if (loadEl) loadEl.style.setProperty('--k', k); });
const world = buildWorld(scene, quality, cast);
const scenery = scene.children.filter((o) => !o.isLight);   // everything that isn't an actor: stripped away in impact frames
const colliders = world.colliders;

// ---------- tuning ----------
const DEF = { walk: 9, sprint: 25, accel: 30, jump: 12, thrust: 15, holdG: 8, riseG: 22, fallG: 17, floatG: 6, airCtl: 18, camDist: 6.4 };
const TUNE = Object.assign({}, DEF, (() => { try { return JSON.parse(localStorage.getItem('terrae-tune') || '{}'); } catch (e) { return {}; } })());

// ---------- hero ----------
const HW = buildHero(cast), HD = buildDevil(cast);
let H = HW;
scene.add(HW.root); scene.add(HD.root); HD.root.visible = false;
const LUNGE = new Set(['run', 'pRun']), DIVE = new Set(['plunge', 'pDive']), PUNCH = new Set(['p1', 'p2', 'p3', 'pRun', 'pAir', 'pDiveEnd']);

const P = {
  pos: V(0, height(0, 22), 22), vel: V(), face: Math.PI, mode: 'ground', speed: 0,
  quadK: 0, sprintCharge: 0, phase: 0, t: 0,
  jumpT: 0, jumpCut: false, coyote: 0, bigJump: false, airAttacks: 0,
  flip: 0, flipRate: 0, spin: 0, lean: 0, crouchK: 0, crouchT: 0, skid: 0,
  wall: null, wallT: 0, wallCD: 0, swing: null, swingCD: 0, lastAnchor: null,
  peakY: 0, attack: null, attackT: 0, attackDur: 0, hitDone: false, buffer: 0, combo: 0, glide: false,
  slamCD: 0, turnRate: 0, form: 'wanderer', hp: 10, inv: 0, stunT: 0, calm: 0, down: 0, henshin: null,
};
const fwd = (yaw) => V(Math.sin(yaw), 0, Math.cos(yaw));

// ---------- collision ----------
// colliders filed by 8 m squares, so every query only looks at its own neighbourhood
const CELL = new Map(), cellKey = (i, j) => i * 4096 + j, NONE = [];
for (const c of colliders) { const b = c.br + 2.5; for (let i = Math.floor((c.x - b) / 8); i <= Math.floor((c.x + b) / 8); i++) for (let j = Math.floor((c.z - b) / 8); j <= Math.floor((c.z + b) / 8); j++) { const k = cellKey(i, j); (CELL.get(k) || CELL.set(k, []).get(k)).push(c); } }
const near = (x, z) => CELL.get(cellKey(Math.floor(x / 8), Math.floor(z / 8))) || NONE;
function groundAt(x, z, y, r = 0.3) {
  let g = height(x, z);
  for (const c of near(x, z)) {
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
  for (const c of near(pos.x, pos.z)) {
    if (c.dead || c.oneway || pos.y + h < c.y0 || pos.y >= c.y1 - 0.08) continue;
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
  for (const c of near(p.x, p.z)) {
    if (c.dead || c.oneway || p.y < c.y0 || p.y > c.y1 + pad) continue;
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
    if (pc.frag && pc.age > 7 && pc.shrink <= 0) pc.shrink = 0.5;
    if (pc.shrink > 0) {
      pc.shrink -= dt; const s = clamp(pc.shrink / 0.5, 0, 1); pc.mesh.scale.setScalar(s);
      if (pc.shrink <= 0) removePiece(pc);
      continue;
    }
    if (pc.launched) { flyPiece(pc, dt); continue; }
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
const cloudGeo = merge([[0, 0, 0, 0.72], [0.55, 0.05, 0.2, 0.5], [-0.5, 0.1, 0.25, 0.52], [0.05, 0.5, -0.1, 0.5], [0.1, 0, -0.6, 0.48], [-0.15, -0.35, 0.45, 0.45]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 9, 7).translate(x, y, z))); addOutlineNormals(cloudGeo);
const leafGeo = new THREE.OctahedronGeometry(1, 0).scale(0.55, 0.12, 1.25); addOutlineNormals(leafGeo);
const puffShape = { dust: cloudGeo, smoke: cloudGeo, fire: cloudGeo, fire2: cloudGeo, leaf: leafGeo };
const puffMats = { dust: toon(0xf3e6c4, { grain: 0.1, hatch: false }), leaf: toon(0x6fb83e, { grain: 0.1 }), stone: toon(0xb8b29c, { grain: 0.2 }), juice: toon(0xffb43a, { emissive: 0x402000 }), wood: toon(0xf1d9a0), ichor: toon(0x5a1a6a, { emissive: 0x2a0040 }),
  fire: toon(0xff8a1a, { emissive: 0xc04000, hatch: false }), fire2: toon(0xffe45a, { emissive: 0xa08000, hatch: false }), smoke: toon(0x4a3c44, { grain: 0.3 }) };
const puffs = [];
for (let i = 0; i < 130; i++) { const m = new THREE.Mesh(puffGeo, puffMats.dust); m.add(new THREE.Mesh(puffGeo, outlineMat(0.08))); m.visible = false; FX.add(m); puffs.push({ m, life: 0, max: 1, vel: V(), s: 1 }); }
let puffI = 0;
function puff(p, vel, s, life = 0.6, mat = 'dust') {
  const o = puffs[puffI++ % puffs.length];
  o.m.visible = true; o.m.material = puffMats[mat]; o.m.geometry = o.m.children[0].geometry = puffShape[mat] || puffGeo; o.m.position.copy(p); o.vel.copy(vel); o.s = s; o.life = life; o.max = life;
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
const TRAIL_N = 34;
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
{ const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trailGeo.setIndex(idx); }
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
trail.frustumCulled = false; scene.add(trail);
const trailPts = []; let trailOn = 0;
const _tb = V(), _tt = V(), _c1 = V();
function updateTrail(dt) {
  H.swordBase.getWorldPosition(_tb); H.swordTip.getWorldPosition(_tt);
  if (H.devil) { const f = P.attack === 'p2' ? H.fistL : P.attack === 'p3' || P.attack === 'pRun' || P.attack === 'pAir' ? H.B.toR : H.fistR; f.getWorldPosition(_tb); _tt.set(P.pos.x, _tb.y, P.pos.z).sub(_tb).setLength(0.34).add(_tb); _tb.y += 0.13; _tt.y -= 0.13; }
  if (P.attack && ATK[P.attack] && !PUNCH.has(P.attack) && !DIVE.has(P.attack)) { const h = ATK[P.attack].hit; trailOn = P.attackT > (P.attack === 'air' ? 0.1 : h - 0.17) && P.attackT < (P.attack === 'air' ? 0.9 : h + 0.14) ? 0.02 : 0; _tb.lerp(_tt, 0.3); }   // the arc only draws while the blade is really cutting
  if (trailOn > 0 && dt > 0) { const q = trailPts[0]; if (q) for (let k = 2; k >= 1; k--) { const f = k === 2 ? 1 / 3 : 2 / 3, b = q[0].clone().lerp(_tb, f), d = q[1].clone().sub(q[0]).lerp(_c1.copy(_tt).sub(_tb), f).setLength(_tt.distanceTo(_tb)); const m = b.clone().add(d); trailPts.unshift([b, m]); } trailPts.unshift([_tb.clone(), _tt.clone()]); trailOn -= dt; }
  else for (let k = 0; k < 4 && dt > 0; k++) trailPts.pop();
  while (trailPts.length > TRAIL_N) trailPts.pop();
  const pa = trailGeo.attributes.position.array, ca = trailGeo.attributes.color.array;
  for (let i = 0; i < TRAIL_N; i++) {
    const s = trailPts[Math.min(i, trailPts.length - 1)] || [_tb, _tt];
    const a = trailPts.length ? 1 - i / Math.max(1, trailPts.length) : 0;
    pa.set([s[0].x, s[0].y, s[0].z, s[1].x, s[1].y, s[1].z], i * 6);
    const hot = a * a; if (H.devil) ca.set([0.5 * hot, 0.05 * hot, 0.05 * hot, a, 0.55 * a, 0.2 * a], i * 6); else ca.set([0.02 * hot, 0.12 * hot, 0.25 * hot, 0.75 * a, 0.95 * a, a], i * 6);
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
const _bl = new THREE.PointLight(0xff8a30, 0, 22, 1.6); scene.add(_bl);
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
  updateBolts(dt);
  for (const o of puffs) if (o.life > 0) {
    o.life -= dt; const k = 1 - o.life / o.max;
    o.vel.multiplyScalar(Math.exp(-3 * dt)); const mt = o.m.material; o.vel.y += (mt === puffMats.dust ? 0.6 : mt === puffMats.smoke || mt === puffMats.fire || mt === puffMats.fire2 ? 2.5 : -6) * dt;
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
const music = new Audio('music.mp3'); music.loop = true; music.volume = 0.5; music.preload = 'auto';
let musicOn = (() => { try { return localStorage.getItem('terrae-music') !== 'off'; } catch (e) { return true; } })();
function syncMusic() { const b = document.getElementById('bMusic'); if (b) b.textContent = musicOn ? '♪ ON' : '♪ OFF'; if (musicOn && AC) music.play().catch(() => {}); else music.pause(); }
function audioInit() {
  if (musicOn && music.paused) music.play().catch(() => {});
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
  punch: () => { tone(0.16, 160, 50, 0.6); noise(0.12, 2400, 500, 1, 0.45); },
  boom: (s = 1) => { tone(0.6 + s * 0.2, 110, 28, 0.7); noise(0.8 + s * 0.3, 1800, 60, 0.5, 0.7, 'lowpass'); noise(0.25, 4000, 800, 0.6, 0.3); },
  hurt: () => { tone(0.25, 300, 90, 0.35, 'sawtooth'); noise(0.15, 1200, 300, 1, 0.3); },
  growl: () => tone(0.4, 90, 60, 0.18, 'sawtooth'),
  beam: () => { tone(1.6, 220, 660, 0.12, 'sine'); tone(1.6, 223, 670, 0.08, 'triangle'); },
  crackle: () => noise(0.06, 5000 + Math.random() * 3000, 2000, 2, 0.25),
  thunder: () => { noise(0.9, 3000, 80, 0.4, 0.7, 'lowpass'); tone(0.7, 70, 30, 0.6); noise(0.12, 6000, 3000, 1, 0.5); },
  charge: (up = true) => { tone(up ? 1.2 : 0.6, up ? 80 : 400, up ? 900 : 90, 0.25, 'sawtooth'); noise(0.8, 600, 6000, 2, 0.2); },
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
const input = { x: 0, y: 0, jump: false, jumpPressed: false, attackPressed: false, henshinPressed: false, sprint: false, camX: 0, camY: 0, manual: 0 };
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.repeat) return; keys.add(e.code); audioInit();
  if (e.code === 'Space') { input.jump = true; input.jumpPressed = true; e.preventDefault(); }
  if (['KeyJ', 'KeyK', 'Enter', 'KeyF'].includes(e.code)) input.attackPressed = true;
  if (e.code === 'KeyM') cycleMood();
  if (e.code === 'KeyC') { tcRoll.isOpen ? tcRoll.close() : tcRoll.open(); }
  if (e.code === 'KeyP') tcQ.push({ at: tcNow() + 0.05, ev: 'snap', hype: 2 });
  if (e.code === 'KeyR' || e.code === 'KeyH') input.henshinPressed = true;
  if (e.code === 'KeyT') toggleTune();
  if (e.code === 'Escape' && started) { if (tcRoll.isOpen) tcRoll.close(); else setPaused(!paused); }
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
holdBtn('bHenshin', () => { input.henshinPressed = true; });
// ---------- Xbox controller (any standard gamepad works the same way) ----------
// A jump · X/B attack · Y 変身 · RT/RB sprint · LT/R3 camera behind him · LB photo · View camera roll · Menu pause · d-pad up mood, left music, down tuning
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
let padIdx = -1, padPrev = [], padUsing = false, padNavT = 0, padBehind = 0, padFocus = null, rumbleT = 0;
const usePad = (on) => { if (on !== padUsing) { padUsing = on; document.body.classList.toggle('pad', on); if (!on) focusPad(null); } };
addEventListener('gamepadconnected', (e) => { padIdx = e.gamepad.index; usePad(true); });
addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index !== padIdx) return; padIdx = -1; padPrev = []; if (padJump) { padJump = false; input.jump = false; } if (padUsing && started && !paused) setPaused(true); usePad(false); });
addEventListener('pointerdown', () => usePad(false), true); addEventListener('keydown', () => usePad(false), true);
// every browser reports sticks and buttons its own way when it doesn't know the pad: bring them all to the standard layout
function padState(gp) {
  const down = (i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.35); }, ax = (i) => gp.axes[i] || 0; let on = [], rx = ax(2), ry = ax(3);
  if (gp.mapping === 'standard' || gp.axes.length < 6) for (let i = 0; i < 16; i++) on[i] = down(i);
  else { // raw Linux-style Xbox layout: triggers on axes 2 and 5, d-pad on axes 6 and 7
    on = [down(0), down(1), down(2), down(3), down(4), down(5), ax(2) > 0.1, ax(5) > 0.1, down(6), down(7), down(9), down(10), ax(7) < -0.5, ax(7) > 0.5, ax(6) < -0.5, ax(6) > 0.5]; rx = ax(3); ry = ax(4);
  }
  const round = (x, y) => { const l = Math.hypot(x, y); if (l < 0.18) return [0, 0]; const k = Math.min(1, (l - 0.18) / 0.74) / l; return [x * k, y * k]; }; // round dead zone, full tilt reached a little early
  return { on, l: round(ax(0), ax(1)), r: round(rx, ry) };
}
function rumble(a) { // big hits shake the pad
  const now = performance.now(); if (!padUsing || a < 0.1 || now < rumbleT) return; const gp = navigator.getGamepads()[padIdx], v = gp && gp.vibrationActuator; if (!v || !v.playEffect) return;
  rumbleT = now + 70; try { v.playEffect('dual-rumble', { duration: 70 + a * 230, strongMagnitude: clamp(a, 0, 1), weakMagnitude: clamp(a * 0.8, 0, 1) }).catch(() => {}); } catch (e) {}
}
function focusPad(el) { if (padFocus) padFocus.classList.remove('padfocus'); padFocus = el; if (el) { el.classList.add('padfocus'); el.scrollIntoView({ block: 'nearest' }); } }
function navPad(root, dx, dy) { // move the highlight to the nearest control in that direction
  const L = [...root.querySelectorAll('button, input')].filter((e) => e.offsetParent !== null || e.getClientRects().length); if (!L.length) return;
  if (!padFocus || !L.includes(padFocus)) return focusPad(root.querySelector('.cmt') || L[0]);
  if (padFocus.type === 'range' && dx) { dx > 0 ? padFocus.stepUp() : padFocus.stepDown(); padFocus.dispatchEvent(new Event('input')); return; }
  const c = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = c(padFocus); let best = null, bd = 1e9;
  for (const e of L) { if (e === padFocus) continue; const [a, b] = c(e), f = (a - x) * dx + (b - y) * dy, o = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (f < 4) continue; const d = f + o * 2.5; if (d < bd) { bd = d; best = e; } }
  if (best) focusPad(best);
}
function readPad(dt) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected !== false) : []; if (!pads.length) return null;
  // two pads plugged in: follow whichever one is being pressed
  const gp = pads.find((p) => p.buttons.some((b) => b.pressed)) || pads.find((p) => p.index === padIdx) || pads.find((p) => p.mapping === 'standard') || pads[0]; if (gp.index !== padIdx) { padIdx = gp.index; padPrev = padState(gp).on.map(() => false); }
  const S = padState(gp), on = S.on, hit = (n) => on[BTN[n]] && !padPrev[BTN[n]], any = on.some((v, i) => v && !padPrev[i]);
  if (any || S.l[0] || S.l[1] || S.r[0] || S.r[1]) usePad(true); if (any) audioInit();
  const nx = on[BTN.RIGHT] ? 1 : on[BTN.LEFT] ? -1 : 0, ny = on[BTN.DOWN] ? 1 : on[BTN.UP] ? -1 : 0, idle = { x: 0, y: 0, cx: 0, cy: 0, jump: false, sprint: false };
  const nav = (root, stick) => { let dx = nx, dy = ny; if (stick && !dx && !dy) { if (Math.abs(S.l[0]) > 0.6) dx = Math.sign(S.l[0]); else if (Math.abs(S.l[1]) > 0.6) dy = Math.sign(S.l[1]); } if (!dx && !dy) { padNavT = 0; return; } const first = padNavT === 0; padNavT -= dt; if (first || padNavT < 0) { padNavT = first ? 0.36 : 0.11; navPad(root, dx, dx ? 0 : dy); } };
  let out = idle;
  if (tcRoll.isOpen) {
    const W = document.getElementById('tcmW'), viewing = W.classList.contains('on'), root = viewing ? W : document.getElementById('tcmR');
    if (padFocus && (!root.contains(padFocus) || !padFocus.isConnected || (!viewing && W.contains(padFocus)))) focusPad(null);
    if (hit('VIEW')) { focusPad(null); tcRoll.close(); } else if (hit('B')) { focusPad(null); document.getElementById(viewing ? 'tcmC' : 'tcmX').click(); }
    else if (viewing && (hit('LB') || hit('RB'))) document.getElementById(hit('LB') ? 'tcmP' : 'tcmN').click();
    else if (hit('A')) { if (padFocus) padFocus.click(); else navPad(root, 0, 1); } else nav(root, true);
  } else if (!started || paused) { if (hit('A') || hit('MENU') || (paused && hit('B'))) hideTitle(); }
  else {
    const tuning = tuneEl.classList.contains('open');
    if (hit('MENU')) setPaused(true);
    else if (hit('VIEW')) tcRoll.open();
    else {
      if (hit('A')) input.jumpPressed = true;
      if (hit('X') || (hit('B') && !tuning)) input.attackPressed = true;
      if (hit('Y')) input.henshinPressed = true;
      if (hit('LB')) tcQ.push({ at: tcNow() + 0.05, ev: 'snap', hype: 2 });
      if (hit('R3')) padBehind = 0.45; if (on[BTN.LT]) padBehind = Math.max(padBehind, 0.12);
      if (tuning) { if (hit('B')) { focusPad(null); toggleTune(); } else nav(tuneEl, false); }
      else { if (hit('UP')) cycleMood(); if (hit('LEFT')) document.getElementById('bMusic').click(); if (hit('DOWN')) { toggleTune(); navPad(tuneEl, 0, 1); } }
      const q = Math.hypot(S.r[0], S.r[1]); out = { x: S.l[0], y: -S.l[1], cx: S.r[0] * (0.35 + 0.65 * q), cy: S.r[1] * (0.35 + 0.65 * q), jump: on[BTN.A], sprint: on[BTN.RB] || on[BTN.RT] };
    }
  }
  padPrev = on; return out;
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
  const gp = readPad(dt);
  input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (gp) {
    if (gp.x || gp.y) { x = gp.x; y = gp.y; }
    if (gp.cx || gp.cy) { input.camX += gp.cx * 3.2 * dt; input.camY += gp.cy * 2.1 * dt; input.manual = 1.2; padBehind = 0; }
    if (padBehind > 0) { padBehind -= dt; input.camX += angDiff(cam.yaw, P.face) * (1 - Math.exp(-11 * dt)); input.manual = 0; }
    if (gp.jump !== padJump) { padJump = gp.jump; input.jump = gp.jump || keys.has('Space'); }
    if (gp.sprint) input.sprint = true;
  }
  if (keys.has('KeyQ')) { input.camX -= 2.2 * dt; input.manual = 1.2; }
  if (keys.has('KeyE')) { input.camX += 2.2 * dt; input.manual = 1.2; }
  input.x = x; input.y = y;
}

// ---------- camera ----------
const cam = { yaw: Math.PI, pitch: 0.26, dist: TUNE.camDist, target: P.pos.clone().add(V(0, 1.4, 0)), shake: 0, roll: 0, fov: 62, drama: 0 };
function addShake(a) { rumble(a); cam.shake = Math.min(1.2, cam.shake + a); }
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
  if (DIVE.has(P.attack)) pitchWant = 0.75;
  if (P.henshin) pitchWant = -0.08;
  if (input.manual <= 0) cam.pitch += (pitchWant - cam.pitch) * (1 - Math.exp(-1.2 * rdt));
  const distWant = P.henshin ? 3.4 : TUNE.camDist + hs * 0.07 + clamp(airH / 6, 0, 2.5) + (P.mode === 'swing' ? 2 : 0);
  cam.dist = damp(cam.dist, distWant, 3, rdt);
  cam.fov = damp(cam.fov, 60 + clamp(hs - 6, 0, 22) * 0.75 + (DIVE.has(P.attack) ? 10 : 0), 4, rdt);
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
  p1: { dur: 0.3, hit: 0.32 }, p2: { dur: 0.3, hit: 0.32 }, p3: { dur: 0.46, hit: 0.38 }, pRun: { dur: 0.42, hit: 0.3 }, pAir: { dur: 0.42, hit: 0.42 }, pDive: { dur: 9, hit: 2 }, pDiveEnd: { dur: 0.42, hit: 0.02 }, henshin: { dur: 9, hit: 9 },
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
  trailOn = PUNCH.has(type) ? 0.14 : 0;
  if (type !== 'plunge' && type !== 'plungeEnd') (type === 'g3' || type === 'run' ? SFX.bigSwoosh : SFX.swoosh)();
  // aim: face the stick direction, or snap toward a nearby target
  const mv = moveDir();
  if (mv.l > 0.2 && P.mode === 'ground') P.face = Math.atan2(mv.x, mv.z);
  else { const t = nearestTarget(3.6, 1.0); if (t && P.mode === 'ground') P.face = Math.atan2(t.mesh.position.x - P.pos.x, t.mesh.position.z - P.pos.z); }
  if (type === 'g1') P.speed = Math.max(P.speed * 0.5, 3.5);
  if (type === 'g2') P.speed = Math.max(P.speed * 0.5, 3);
  if (type === 'g3') P.speed = Math.max(P.speed * 0.4, 5.5);
  if (type === 'air' || type === 'pAir') { P.vel.y = Math.max(P.vel.y, 2.5); P.airAttacks++; }
  if (type === 'p1' || type === 'p2') P.speed = Math.max(P.speed * 0.5, 3);
  if (type === 'p3') P.speed = Math.max(P.speed * 0.4, 4.5);
  if (type === 'pDive') { const f = fwd(P.face); P.vel.set(f.x * 14, -30, f.z * 14); P.flip = 0; P.flipRate = 0; SFX.bigSwoosh(); }
  if (type === 'plunge') { const f = fwd(P.face); P.vel.set(f.x * 7, -36, f.z * 7); P.flip = 0; P.flipRate = 0; SFX.bigSwoosh(); }
}
function attackPressed() {
  if (P.henshin || P.down > 0 || P.stunT > 0) return;
  if (P.form === 'devil') return devilAttack();
  if (P.mode === 'ground') {
    if (P.attack) { if (P.attack === 'g1' || P.attack === 'g2') P.buffer = 0.3; return; }
    if (P.quadK > 0.6 && P.speed > 14) startAttack('run');
    else startAttack('g1');
  } else {
    if (P.mode === 'wall' || P.mode === 'swing') { releaseToAir(0.6); }
    if (DIVE.has(P.attack)) return;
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
    default: return 0;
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
  let eh = 0;
  for (const e of enemies) {
    if (eh >= 6) break;
    if (e.state === 'launched' || e.state === 'spawn' || e.inv > 0) continue;
    const c = e.pos.clone().add(V(0, 1.1, 0));
    const dx = c.x - P.pos.x, dz = c.z - P.pos.z, dh = Math.hypot(dx, dz);
    if (dh - 0.5 > reach) continue;
    if (dh > 0.8 && sector < Math.PI && (dx * f.x + dz * f.z) / dh < Math.cos(sector)) continue;
    if (e.pos.y + 2.2 < y0 || e.pos.y > y1) continue;
    hits++; eh++;
    const kickDir = type === 'air' || type === 'plungeEnd' ? V(dx, 0, dz).normalize() : kick.clone();
    e.hp -= (type === 'g3' || type === 'run' || type === 'plungeEnd') ? 2 : 1; e.inv = 0.14;
    spark(c, 1.2);
    for (let i = 0; i < 5; i++) puff(c.clone(), V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(5), 0.1 + Math.random() * 0.1, 0.5, 'ichor');
    if (e.hp <= 0) {
      let pn = n, d;
      if (vertical) { if (type === 'plungeEnd' && dh > 0.1) pn = V(-dz, 0, dx).normalize(); d = pn.dot(c); }
      else d = pn.dot(V(c.x, clamp(planeY, e.pos.y + 0.6, e.pos.y + 1.9), c.z));
      e.cutQ = true; cutQueue.push([e, pn.clone(), d, kickDir.clone(), power + 2]);
      cutFlash(c, pn, 2.6);
    } else { e.state = 'stun'; e.st = 0; e.vel.copy(kickDir).multiplyScalar(6); SFX.juice(); }
  }
  if (hits) {
    hitstop = Math.max(hitstop, Math.min(0.13, 0.055 + hits * 0.015));
    addShake(0.18 + hits * 0.06);
    swingCuts += hits;
    cmEvent(hits >= 3 ? 'multicut' : 'cut', hits >= 3 ? 5 : 2 + hits * 0.5);
    if (hits >= 3) { impactFrame(2); letter('斬', P.pos.clone().add(V(0, 2.4, 0)), 'big'); }
    else letter(hits > 1 ? 'ZAN!!' : 'ZAN!', P.pos.clone().add(f.clone().multiplyScalar(1.4)).add(V(0, 1.8, 0)));
  }
  return hits;
}
// wrecking ball: galloping through soft things cuts them on contact
function bodySlam() {
  if (P.quadK < 0.7 || P.speed < 15 || P.mode !== 'ground') return;
  const f = fwd(P.face);
  for (const e of enemies) {
    if (e.state === 'launched' || e.state === 'spawn' || e.inv > 0) continue;
    if (Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) > 1.3 || Math.abs(e.pos.y - P.pos.y) > 1.6) continue;
    if (P.form === 'devil') launchEnemy(e, f.clone(), P.speed * 1.5, 0.15, 0);
    else { e.state = 'stun'; e.st = 0; e.inv = 0.3; e.vel.copy(f).multiplyScalar(P.speed * 0.6); e.hp -= 1; }
    addShake(0.25); hitstop = Math.max(hitstop, 0.05); SFX.punch();
  }
  if (P.form === 'devil') {
    for (const pc of pieces) {
      if (pc.dead || pc.launched || pc.cutCD > 0) continue;
      const c = pc.mesh.position, hr = pc.anchored ? Math.max(pc.size.x, pc.size.z) * 0.5 : pc.radius * 0.6;
      if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) - hr > 1.0) continue;
      if ((pc.anchored ? pc.maxY : c.y + pc.radius) < P.pos.y || (pc.anchored ? pc.minY : c.y - pc.radius) > P.pos.y + 2) continue;
      launchPiece(pc, f.clone(), P.speed * 1.4, 0.15, 0); P.speed *= 0.95; hitstop = Math.max(hitstop, 0.03); addShake(0.15); SFX.punch();
    }
    return;
  }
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
  if (P.stunT > 0 || P.down > 0 || P.henshin) return { x: 0, z: 0, l: 0, v: V() };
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
  if (groundY - height(P.pos.x, P.pos.z) > 8) cmEvent('treetop', 4);
  P.pos.y = groundY; P.mode = 'ground'; P.flip = 0; P.flipRate = 0; P.spin = 0; P.airAttacks = 0;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  P.speed = hs; if (hs > 0.5) P.face = Math.atan2(P.vel.x, P.vel.z);
  P.vel.y = 0;
  if (DIVE.has(P.attack)) {
    cmEvent(P.attack === 'pDive' ? 'divekick' : 'doom', 5);
    startAttack(P.attack === 'pDive' ? 'pDiveEnd' : 'plungeEnd'); P.crouchK = 1; P.crouchT = 0.35;
    shockwave(P.pos, 9, 16); addShake(1.0); SFX.slam(); impactFrame(3);
    dustRing(P.pos, 16, 1, 9, 0.6); letter('DOOM', P.pos.clone().add(V(0, 1, 0)), 'big');
    P.speed = 0;
    return;
  }
  if (P.attack === 'air' || P.attack === 'pAir') { P.attack = null; P.spin = 0; }
  if (impact > 19 || fall > 10) {
    const k = clamp((fall - 8) / 14, 0.3, 1);
    if (P.quadK > 0.5 && hs > 12) { P.crouchK = 0.3; P.crouchT = 0.08; }
    else { P.crouchK = 1; P.crouchT = 0.12 + k * 0.18; P.speed *= 0.4; }
    shockwave(P.pos, 4 + k * 6, 6 + k * 10); addShake(0.35 + k * 0.6); SFX.land(); cmEvent('impact', 4);
    dustRing(P.pos, 12, 0.7, 5 + k * 5, 0.45); if (k > 0.7) { letter('DON', P.pos.clone().add(V(0, 0.6, 0))); impactFrame(1); }
  } else if (impact > 6) { P.crouchK = 0.45; P.crouchT = 0.07; dustRing(P.pos, 6, 0.4, 2, 0.25); SFX.land(); }
}

function step(dt) {
  if (P.henshin) { updateHenshin(dt); return; }
  P.t += dt;
  P.inv -= dt; P.stunT -= dt; P.calm += dt;
  if (P.calm > 4 && P.hp < 10) { P.hp = Math.min(10, P.hp + dt / 4); }
  if (P.down > 0) { P.down -= dt; if (P.down <= 0) respawn(); }
  const mv = moveDir();
  P.wallCD -= dt; P.swingCD -= dt; P.buffer -= dt; P.coyote -= dt;
  // attack progress
  if (P.attack) {
    P.attackT += dt / P.attackDur;
    if (!P.hitDone && P.attackT >= ATK[P.attack].hit) { P.hitDone = true; if (PUNCH.has(P.attack)) doPunch(P.attack); else doCut(P.attack); if (P.attack === 'g3') { shockwave(P.pos.clone().add(fwd(P.face).multiplyScalar(1.6)), 3.5, 5); addShake(0.25); dustRing(P.pos.clone().add(fwd(P.face).multiplyScalar(1.6)), 6, 0.3, 3, 0.25); } }
    if (P.attack === 'air' || P.attack === 'pAir') P.spin = -P.attackT * Math.PI * 2;
    const NEXT = { g1: 'g2', g2: 'g3', p1: 'p2', p2: 'p3' };
    if (P.attackT >= 0.6 && P.buffer > 0 && NEXT[P.attack]) startAttack(NEXT[P.attack]);
    else if (P.attackT >= 1) { P.attack = null; P.spin = 0; }
  }
  if (input.attackPressed) { attackPressed(); input.attackPressed = false; }
  let jp = input.jumpPressed; input.jumpPressed = false;
  if (P.stunT > 0 || P.down > 0) jp = false;
  if (input.henshinPressed) { input.henshinPressed = false; startHenshin(); }

  if (P.mode === 'ground') {
    // --- run, momentum, quadruped sprint ---
    const att = P.attack && !LUNGE.has(P.attack);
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
    if (P.attack && !LUNGE.has(P.attack)) P.speed = Math.max(0, P.speed - 14 * dt);
    P.turnRate = angDiff(prevFace, P.face) / Math.max(dt, 1e-4);
    const f = fwd(P.face);
    P.vel.set(f.x * P.speed, 0, f.z * P.speed);
    P.quadK = damp(P.quadK, (P.speed > 13 && !(P.attack && !LUNGE.has(P.attack))) ? 1 : 0, P.speed > 13 ? 7 : 10, dt);
    P.phase += dt * Math.PI * 2 * P.speed / stride(P.speed, P.quadK);   // one stride's ground per cycle, so feet don't slide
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
      P.attack = LUNGE.has(P.attack) ? P.attack : null;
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
      if (DIVE.has(P.attack)) g = 0;
      if (P.attack === 'air' || P.attack === 'pAir') g *= 0.35;
      P.vel.y -= g * dt;
      const term = input.jump && !DIVE.has(P.attack) ? -8 : -34;
      if (P.vel.y < term && !DIVE.has(P.attack)) P.vel.y = damp(P.vel.y, term, 6, dt);
      P.glide = input.jump && !rising && !DIVE.has(P.attack);
      // big held jumps get an anime front flip near the top
      if (input.jump && !P.jumpCut && P.jumpT > 0.3 && P.flip === 0 && P.bigJump) { startFlip(1, 0.7); P.bigJump = false; cmEvent('leap', 4); }
      // air control keeps momentum
      if (!DIVE.has(P.attack)) {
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
      if (hit && P.wallCD <= 0 && !DIVE.has(P.attack)) {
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
  updateEnemies(dt);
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
  SFX.grab(); cmEvent('wallrun', 3);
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
  SFX.grab(); cmEvent('swing', 3); return true;
}
function swingStep(dt, jp, mv) {
  const S = P.swing, a = S.a.p;
  if (jp) {
    P.vel.multiplyScalar(1.12); P.vel.y = Math.max(P.vel.y + 7, 10);
    releaseToAir(); P.jumpT = 0; P.jumpCut = false; startFlip(P.vel.y > 14 ? 2 : 1, 0.75); SFX.jump(); cmEvent('release', 4); return;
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

// ---------- red form: punches that launch things until they hit something and explode ----------
function devilAttack() {
  if (P.mode === 'ground') {
    if (P.attack) { if (P.attack === 'p1' || P.attack === 'p2') P.buffer = 0.3; return; }
    if (P.quadK > 0.6 && P.speed > 14) startAttack('pRun'); else startAttack('p1');
  } else {
    if (P.mode === 'wall' || P.mode === 'swing') releaseToAir(0.6);
    if (DIVE.has(P.attack)) return;
    const above = P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y);
    if (above > 4.5) startAttack('pDive');
    else if (!P.attack && P.airAttacks < 2) startAttack('pAir');
  }
}
function doPunch(type) {
  const f = fwd(P.face);
  let reach = 2.1, sector = 0.95, power = 34, up = 0.1, radial = false, y0 = P.pos.y - 0.6, y1 = P.pos.y + 2.6;
  if (type === 'p3') { reach = 2.5; power = 42; }
  if (type === 'pRun') { reach = 2.9; power = 46; sector = 0.8; }
  if (type === 'pAir') { reach = 2.7; sector = Math.PI; radial = true; power = 32; y0 = P.pos.y - 1.5; }
  if (type === 'pDiveEnd') { reach = 4.4; sector = Math.PI; radial = true; power = 30; up = 0.4; y0 = P.pos.y - 1; y1 = P.pos.y + 3.5; }
  let hits = 0;
  const test = (cx, cz, hr, lo, hi) => {
    const dx = cx - P.pos.x, dz = cz - P.pos.z, dh = Math.hypot(dx, dz);
    if (dh - hr > reach || hi < y0 || lo > y1) return null;
    if (dh > 0.7 && sector < Math.PI && (dx * f.x + dz * f.z) / dh < Math.cos(sector)) return null;
    return radial && dh > 0.05 ? V(dx, 0, dz).normalize() : f.clone();
  };
  for (const pc of pieces.slice()) {
    if (hits >= 10) break;
    if (pc.dead || pc.launched || pc.radius < 0.1) continue;
    const c = pc.mesh.position, hr = pc.anchored ? Math.max(pc.size.x, pc.size.z) * 0.5 : pc.radius * 0.7;
    const dir = test(c.x, c.z, hr, pc.anchored ? pc.minY : c.y - pc.radius, pc.anchored ? pc.maxY : c.y + pc.radius);
    if (!dir) continue;
    launchPiece(pc, dir, power, up, 0); hits++;
  }
  for (const e of enemies) {
    if (hits >= 10) break;
    if (e.state === 'launched' || e.state === 'spawn') continue;
    const dir = test(e.pos.x, e.pos.z, 0.5, e.pos.y, e.pos.y + 2.2);
    if (!dir) continue;
    launchEnemy(e, dir, power, up + 0.05, 0); hits++;
  }
  const fist = V(); (P.attack === 'p2' ? H.fistL : P.attack === 'p3' || P.attack === 'pRun' || P.attack === 'pAir' ? H.B.toR : H.fistR || H.swordBase).getWorldPosition(fist);
  if (hits) {
    hitstop = Math.max(hitstop, Math.min(0.14, 0.07 + hits * 0.015)); addShake(0.25 + hits * 0.07);
    spark(fist, 1.6); wireBurst(fist, 1.2, 0.25); ring(fist.clone().setY(P.pos.y), 2.2, 0.25); SFX.punch();
    letter(['BAM!', 'DOKA!', 'POW!', 'ドカッ'][Math.floor(Math.random() * 4)], fist.clone().add(V(0, 0.6, 0)));
    if (hits >= 3) impactFrame(2);
    cmEvent('punch', 3 + Math.min(2, hits - 1));
  }
  if (type === 'pDiveEnd') { shockwave(P.pos, 9, 18); }
}
function launchPiece(pc, dir, power, up, gen) {
  if (pc.anchored) { pc.anchored = false; if (pc.collider) pc.collider.dead = true; pc.collider = null; pc.samples = hullSamples(pc.solid); }
  const k = clamp(1.3 / (pc.radius + 0.45), 0.45, 1.3);
  pc.launched = { t: 0, gen };
  pc.vel.copy(dir).multiplyScalar(power * k).add(V(0, power * k * up + 2.5, 0));
  pc.ang.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(10 + Math.random() * 8);
  pc.sleep = 0; pc.slideT = 0; pc.shrink = 0; pc.mesh.scale.setScalar(1);
}
const _fp = V();
function flyPiece(pc, dt) {
  const L = pc.launched, m = pc.mesh; L.t += dt;
  pc.vel.y -= 7 * dt;
  m.position.addScaledVector(pc.vel, dt);
  const al = pc.ang.length(); if (al > 1e-4) { _q.setFromAxisAngle(_w.copy(pc.ang).divideScalar(al), al * dt); m.quaternion.premultiply(_q); }
  if (Math.random() < dt * 30) puff(m.position.clone(), V(0, 0.5, 0), 0.12 + pc.radius * 0.15, 0.35, 'dust');
  let boom = L.t > 1.9;
  _fp.set(m.position.x, m.position.y - 0.3, m.position.z);
  if (!boom && resolve(_fp, pc.radius * 0.5, 0.6)) boom = true;
  if (!boom && L.t > 0.06 && m.position.y < groundAt(m.position.x, m.position.z, m.position.y + 0.3) + pc.radius * 0.3) boom = true;
  if (!boom && L.t > 0.04) {
    for (const o of pieces) {
      if (o === pc || o.dead || o.frag || o.launched) continue;
      const rr = o.radius * 0.7 + pc.radius * 0.6;
      if (o.mesh.position.distanceToSquared(m.position) < rr * rr) { boom = true; if (L.gen < 2) launchPiece(o, pc.vel.clone().normalize(), 20, 0.2, L.gen + 1); break; }
    }
    for (const e of enemies) {
      if (e.state === 'launched' || e.state === 'spawn') continue;
      if (_w.copy(e.pos).add(V(0, 1.1, 0)).distanceTo(m.position) < 0.9 + pc.radius * 0.5) { boom = true; launchEnemy(e, pc.vel.clone().setY(0).normalize(), 24, 0.25, L.gen + 1); }
    }
  }
  if (Math.hypot(m.position.x, m.position.z) > ROOM_R + 10) boom = true;
  if (boom) explodePiece(pc, L.gen);
}
const _rn = V();
function explodePiece(pc, gen = 0) {
  if (pc.dead) return;
  const at = pc.mesh.position.clone(), r = pc.radius, vel = pc.vel.clone();
  pc.mesh.updateMatrixWorld();
  const K = KINDS[pc.kind];
  let parts = [transformSolid(pc.solid, pc.mesh.matrixWorld)];
  const want = r > 1.2 ? 8 : r > 0.5 ? 6 : 4;
  for (let pass = 0; pass < 3 && parts.length < want; pass++) {
    const next = [];
    for (const sd of parts) {
      if (next.length + 2 > want + 1) { next.push(sd); continue; }
      const ci = centerSolid(sd);
      if (ci.radius < 0.18) { next.push(sd); continue; }
      _rn.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const res = splitSolid(sd, _rn, _rn.dot(ci.center) + (Math.random() - 0.5) * ci.radius * 0.3, K.solid, K.cap);
      if (res) next.push(res[0], res[1]); else next.push(sd);
    }
    parts = next;
  }
  removePiece(pc);
  for (const sd of parts) {
    const part = centerSolid(sd);
    if (part.solid.m.length < 2) continue;
    const np = makePiece(part, pc.kind, false, null);
    np.frag = true; np.cutCD = 0.25;
    const dir = part.center.clone().sub(at); dir.y = Math.abs(dir.y) + 0.4; dir.normalize();
    np.vel.copy(dir).multiplyScalar(7 + Math.random() * 9).addScaledVector(vel, 0.12);
    np.ang.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16);
  }
  boom(at, r, gen);
}
const boomLight = _bl;
function boom(at, r, gen) {
  const s = 0.5 + Math.min(r, 2) * 0.6;
  for (let i = 0; i < 9; i++) { const d = V(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize(); puff(at.clone().addScaledVector(d, s * 0.4), d.multiplyScalar(4 + s * 3), s * (0.5 + Math.random() * 0.5), 0.45 + Math.random() * 0.2, i % 3 ? 'fire' : 'fire2'); }
  for (let i = 0; i < 6; i++) { const d = V(Math.random() - 0.5, 0.6 + Math.random() * 0.4, Math.random() - 0.5).normalize(); puff(at.clone().addScaledVector(d, s * 0.6), d.multiplyScalar(2 + s), s * (0.7 + Math.random() * 0.5), 1.0 + Math.random() * 0.5, 'smoke'); }
  ring(at, 3 + s * 3, 0.4); wireBurst(at, 1.5 + s * 1.5, 0.35); spark(at, 2 + s);
  boomLight.position.copy(at).add(V(0, 0.6, 0)); boomLight.intensity = 60 + s * 50;
  addShake(0.3 + s * 0.25); hitstop = Math.max(hitstop, 0.04); SFX.boom(s);
  letter(['BOOM!', 'ドカーン', 'KA-BOOM'][Math.floor(Math.random() * 3)], at.clone().add(V(0, 1, 0)), s > 1 ? 'big' : '');
  if (s > 1.1) impactFrame(1);
  cmEvent('boom', s > 1 ? 5 : 4, { subj: at });
  // the blast shoves its neighbours, and can set off a chain
  const R = 3 + s * 2;
  for (const o of pieces) {
    if (o.dead || o.launched) continue;
    const d = o.mesh.position.distanceTo(at); if (d > R) continue;
    if (!o.frag && gen < 2 && d < R * 0.6 && o.radius < 1.6) { launchPiece(o, o.mesh.position.clone().sub(at).setY(0).normalize(), 16, 0.4, gen + 1); continue; }
    if (o.anchored) continue;
    const dir = o.mesh.position.clone().sub(at).normalize(); const k = (1 - d / R) * 12;
    o.vel.addScaledVector(dir, k).add(V(0, k * 0.6, 0)); wake(o);
  }
  for (const e of enemies) {
    if (e.state === 'launched' || e.state === 'spawn') continue;
    const d = e.pos.distanceTo(at); if (d > R) continue;
    if (gen < 2) launchEnemy(e, e.pos.clone().sub(at).setY(0).normalize(), 18, 0.35, gen + 1);
    else { e.state = 'stun'; e.st = 0; e.vel.copy(e.pos).sub(at).setY(0).normalize().multiplyScalar(8); }
  }
  U.uPush.value.set(at.x, at.z, 0, 0); shockT = 0.6; shockR = R; shockS = 8; shockP.copy(at);
}


// ---------- the saucer: hovers over the jungle and beams the crew down ----------
const ufo = (() => {
  const g = new THREE.Group();
  const metal = toon(0xb9c4dc, { kind: 'char' }), red = toon(0xc8262c, { kind: 'char' }), dark = toon(0x55607e, { grain: 0.15 }), glass = toon(0x8fe8ff, { emissive: 0x1a5a70, grain: 0.02 });
  const lightM = toon(0xffe45a, { emissive: 0xd0a000, hatch: false }), ol = outlineMat(0.12);
  const prof = [[0.2, -1.2], [7, -0.9], [11.5, -0.2], [12, 0.25], [9, 1.0], [4.5, 1.6], [0.2, 1.8]].map(([x, y]) => new THREE.Vector2(x, y));
  const add = (geo, m, y = 0) => { addOutlineNormals(geo); const me = new THREE.Mesh(geo, m); me.position.y = y; me.castShadow = true; me.add(new THREE.Mesh(geo, ol)); g.add(me); return me; };
  add(new THREE.LatheGeometry(prof, 24), metal);
  add(new THREE.CylinderGeometry(11.6, 11.6, 0.35, 32), dark, 0.05);
  add(new THREE.LatheGeometry([[4.2, 1.72], [4.6, 1.9], [4.6, 1.5], [4.2, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)), 24), red);
  { const L = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; L.push(new THREE.BoxGeometry(6.2, 0.1, 0.14).rotateZ(-0.16).translate(7.7, 1.17, 0).rotateY(a), new THREE.BoxGeometry(5.4, 0.1, 0.14).rotateZ(0.12).translate(7.6, -0.78, 0).rotateY(a + 0.17)); if (i % 3 === 0) L.push(new THREE.CylinderGeometry(0.7, 0.8, 0.3, 10).translate(8.6, 1.05, 0).rotateY(a + 0.17)); } const m = new THREE.Mesh(merge(L), dark); g.add(m); }
  for (const [r, y] of [[4.3, -1.12], [8.4, -0.85]]) add(new THREE.TorusGeometry(r, 0.28, 6, 28).rotateX(Math.PI / 2), dark, y);
  { const b = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.1, 5, 26).rotateX(Math.PI / 2), dark); b.position.y = 2.1; g.add(b); }
  add(new THREE.SphereGeometry(3.4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass, 1.6);
  const lights = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const l = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), lightM); l.position.set(Math.cos(a) * 11.7, 0.05, Math.sin(a) * 11.7); g.add(l); lights.push(l); }
  const hatch = new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshBasicMaterial({ color: 0xff7ae0, fog: false })); hatch.rotation.x = Math.PI / 2; hatch.position.y = -1.22; g.add(hatch);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xc23aa8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5.5, 1, 20, 1, true), beamMat); beam.visible = false; scene.add(beam);
  scene.add(g); g.position.set(40, 40, -30);
  return { g, beam, beamMat, lights, mode: 'idle', target: V(), t: 0, a: 0, queue: 0 };
})();
function ufoY(x, z) { return Math.max(34, height(x, z) + 34); }
function updateUfo(dt) {
  const U_ = ufo, g = U_.g;
  U_.t += dt; g.rotation.y += dt * 0.4;
  U_.lights.forEach((l, i) => l.scale.setScalar(0.7 + 0.5 * (Math.sin(U_.t * 6 + i * 0.9) > 0 ? 1 : 0)));
  let tx, tz;
  if (U_.mode === 'idle') { U_.a += dt * 0.07; tx = Math.cos(U_.a) * 40; tz = Math.sin(U_.a) * 30 - 6; }
  else { tx = U_.target.x; tz = U_.target.z; }
  const ty = ufoY(tx, tz) + Math.sin(U_.t * 0.8) * 1.2;
  const k = 1 - Math.exp(-(U_.mode === 'move' ? 1.6 : 0.6) * dt);
  g.position.x += (tx - g.position.x) * k; g.position.z += (tz - g.position.z) * k; g.position.y += (ty - g.position.y) * k;
  g.rotation.z = (tx - g.position.x) * -0.01; g.rotation.x = (tz - g.position.z) * 0.01;
  if (U_.mode === 'move' && Math.hypot(tx - g.position.x, tz - g.position.z) < 1.5) {
    U_.mode = 'beam'; U_.bt = 0;
    const e = spawnEnemy(U_.target.clone(), g.position.y - 2); SFX.beam(); cmEvent('ufo', 4, { subj: U_.target.clone().add(V(0, 1, 0)) });
  }
  if (U_.mode === 'beam') {
    U_.bt += dt;
    if (U_.bt > 1.9) { U_.mode = 'idle'; }
  }
  const on = U_.mode === 'beam' ? clamp(Math.min(U_.bt / 0.2, (1.9 - U_.bt) / 0.4), 0, 1) : 0;
  U_.beamMat.opacity = on * (0.32 + Math.sin(U_.t * 30) * 0.06);
  U_.beam.visible = on > 0.01;
  if (U_.beam.visible) {
    const top = g.position.y - 1.2, bot = height(g.position.x, g.position.z);
    U_.beam.scale.set(1, top - bot, 1); U_.beam.position.set(g.position.x, (top + bot) / 2, g.position.z);
  }
}

// ---------- demons ----------
const enemies = [];
const ENEMY_MAX = low ? 5 : 7;
let spawnT = 3, kills = 0, spawnCount = Math.floor(Math.random() * 6);
function spawnPoint() {
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2, d = 13 + Math.random() * 12;
    const x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > ROOM_R - 5) continue;
    const y = height(x, z);
    if (inside(V(x, y + 1, z), 0.6)) continue;
    return V(x, y, z);
  }
  return null;
}
function spawnEnemy(p, fromY = null, vi = null) {
  const D = buildDemon(cast, vi ?? (spawnCount++ % VARIANTS.length));
  D.root.position.copy(p); scene.add(D.root);
  const e = { D, pos: D.root.position, vel: V(), face: Math.atan2(P.pos.x - p.x, P.pos.z - p.z), state: 'spawn', st: 0, hp: 3, phase: Math.random() * 6, speed: 0, t: 0, inv: 0, cd: 1 + Math.random(), launched: null, y0: fromY ?? p.y, spawnT: fromY == null ? 0.6 : 1.6 };
  enemies.push(e);
  if (fromY == null) { ring(p, 3, 0.5); dustRing(p, 8, 0.6, 3, 0.35); }
  return e;
}
function removeEnemy(e) { scene.remove(e.D.root); const i = enemies.indexOf(e); if (i >= 0) { enemies.splice(i, 1); freeDemon(e.D); } }
function demonSolid(e) {
  return joinSolids(e.D.baked().map((g) => solidFromGeometry(g, 0)));
}
// a body about to be cut: triangles only, never drawn whole again, so nothing is uploaded for it
function demonPiece(e) {
  const part = centerSolid(demonSolid(e)), mesh = new THREE.Object3D(); mesh.position.copy(part.center); mesh.geometry = { dispose() {} };
  removeEnemy(e); kills++;
  return { mesh, part, solid: part.solid, kind: 'demon', anchored: false, radius: part.radius, minY: part.minY, maxY: part.maxY, size: part.size, vel: V(), ang: V(), samples: null, age: 0, sleep: 0, slideT: 0, slideDir: V(), collider: null, dead: false, shrink: 0, cutCD: 0 };
}
const cutQueue = [];   // one body per frame: a crowd falls in a quick ripple instead of one long hitch
function runCuts() { const q = cutQueue.shift(); if (q && enemies.includes(q[0])) sliceEnemy(...q); }
function sliceEnemy(e, n, d, kick, power) {
  const pc = demonPiece(e);
  const out = splitPiece(pc, n, d, kick, power);
  if (out) out.forEach((o) => { o.frag = true; o.vel.add(V(0, 3, 0)); }); else makePiece(pc.part, 'demon', false, null);
  letter('斬', e.pos.clone().add(V(0, 2.4, 0)), 'big');
  cmEvent('slice', 5);
}
function explodeEnemy(e, gen) {
  const vel = e.vel.clone(); const pc = demonPiece(e); pc.vel.copy(vel); explodePiece(pc, gen);
}
function launchEnemy(e, dir, power, up, gen) {
  if (e.state === 'launched') return;
  e.state = 'launched'; e.st = 0; e.launched = { t: 0, gen };
  e.vel.copy(dir).multiplyScalar(power * 0.8).add(V(0, power * up + 4, 0));
  e.spin = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(9);
}
function hurtPlayer(src, dmg = 1) {
  if (P.inv > 0 || P.henshin || P.down > 0) return;
  P.hp -= P.form === 'devil' ? dmg * 0.5 : dmg; P.inv = 1.0; P.hurt = true; P.calm = 0; P.stunT = 0.35;
  const dir = P.pos.clone().sub(src).setY(0).normalize();
  if (P.mode === 'swing') rope.visible = false;
  P.mode = 'air'; P.swing = null; P.wall = null; P.attack = null; P.spin = 0;
  P.vel.copy(dir).multiplyScalar(9).add(V(0, 7, 0)); P.peakY = P.pos.y; P.jumpCut = true;
  hitstop = Math.max(hitstop, 0.08); addShake(0.5); SFX.hurt(); letter('GUH!', P.pos.clone().add(V(0, 2.2, 0)));
  if (P.hp <= 0) { P.hp = 0; P.down = 1.8; impactFrame(3); letter('DOWN', P.pos.clone().add(V(0, 2, 0)), 'big'); }
}
function respawn() {
  P.pos.set(0, height(0, 22), 22); P.vel.set(0, 0, 0); P.mode = 'ground'; P.hp = 10; P.inv = 1.5; P.face = Math.PI; P.speed = 0;
  for (const e of enemies.slice()) if (e.pos.distanceTo(P.pos) < 12) { e.pos.addScaledVector(e.pos.clone().sub(P.pos).setY(0).normalize(), 10); }
}
function updateEnemies(dt) {
  spawnT -= dt;
  updateUfo(dt);
  if (started && spawnT <= 0 && enemies.length < ENEMY_MAX && ufo.mode === 'idle') { const p = spawnPoint(); if (p) { ufo.mode = 'move'; ufo.target.copy(p); } spawnT = 4 + Math.random() * 3; }
  for (const e of enemies.slice()) {
    if (e.cutQ) continue;
    e.t += dt; e.st += dt; e.inv -= dt; e.cd -= dt;
    if (e.state === 'launched') {
      const L = e.launched; L.t += dt;
      e.vel.y -= 7 * dt; e.pos.addScaledVector(e.vel, dt);
      e.D.root.rotation.x += e.spin.x * dt; e.D.root.rotation.z += e.spin.z * dt; e.face += e.spin.y * dt;
      if (Math.random() < dt * 30) puff(e.pos.clone().add(V(0, 1, 0)), V(0, 0.5, 0), 0.3, 0.4, 'dust');
      let hit = L.t > 1.9;
      _fp.set(e.pos.x, e.pos.y + 0.6, e.pos.z);
      if (!hit && resolve(_fp, 0.5, 0.8)) hit = true;
      if (!hit && L.t > 0.12 && e.pos.y + 0.6 < groundAt(e.pos.x, e.pos.z, e.pos.y + 1)) hit = true;
      if (!hit) for (const o of enemies) if (o !== e && o.state !== 'launched' && o.state !== 'spawn' && o.pos.distanceTo(e.pos) < 1.3) { hit = true; if (L.gen < 2) launchEnemy(o, e.vel.clone().setY(0).normalize(), 22, 0.25, L.gen + 1); }
      if (!hit && L.t > 0.05) for (const o of pieces) { if (o.dead || o.frag || o.launched) continue; const rr = o.radius * 0.7 + 0.6; if (o.mesh.position.distanceToSquared(_w.copy(e.pos).add(V(0, 1, 0))) < rr * rr) { hit = true; if (L.gen < 2) launchPiece(o, e.vel.clone().normalize(), 20, 0.2, L.gen + 1); break; } }
      if (Math.hypot(e.pos.x, e.pos.z) > ROOM_R + 10) hit = true;
      if (hit) { explodeEnemy(e, L.gen); continue; }
      e.D.root.rotation.y = e.face;
      poseDemon(e.D, { state: 'launched', t: e.t, phase: e.phase, speed: 0, k: 0 }, dt);
      continue;
    }
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz);
    const toFace = Math.atan2(dx, dz), alive = P.down <= 0 && !P.henshin;
    let want = 0;
    if (e.state === 'spawn') {
      const k = clamp(e.st / e.spawnT, 0, 1), gy = height(e.pos.x, e.pos.z);
      e.pos.y = lerp(e.y0, gy, 1 - Math.pow(1 - k, 2)); e.face += dt * 2.5 * (1 - k);
      if (k >= 1) { e.state = 'chase'; e.st = 0; ring(e.pos, 3, 0.4); dustRing(e.pos, 8, 0.6, 3, 0.3); SFX.land(); }
    } else if (e.state === 'chase') {
      e.face += angDiff(e.face, toFace) * (1 - Math.exp(-5 * dt));
      want = dist > 1.9 ? (dist > 30 ? 2.5 : 5.4) : 0;
      if (alive && dist < 2.4 && e.cd <= 0 && Math.abs(P.pos.y - e.pos.y) < 2) { e.state = 'windup'; e.st = 0; SFX.growl(); }
    } else if (e.state === 'windup') {
      e.face += angDiff(e.face, toFace) * (1 - Math.exp(-8 * dt));
      if (e.st > 0.5) { e.state = 'strike'; e.st = 0; e.vel.copy(fwd(e.face)).multiplyScalar(9); e.hitDone = false; SFX.swoosh(); }
    } else if (e.state === 'strike') {
      if (!e.hitDone && e.st > 0.08) {
        e.hitDone = true;
        const f = fwd(e.face), d2 = Math.hypot(dx, dz);
        if (alive && d2 < 2.2 && (dx * f.x + dz * f.z) / Math.max(d2, 0.01) > 0.3 && Math.abs(P.pos.y - e.pos.y) < 1.7) hurtPlayer(e.pos);
      }
      if (e.st > 0.35) { e.state = 'recover'; e.st = 0; }
    } else if (e.state === 'recover') {
      if (e.st > 0.5) { e.state = 'chase'; e.st = 0; e.cd = 1.1 + Math.random() * 1.2; }
    } else if (e.state === 'stun') {
      if (e.st > 0.45) { e.state = 'chase'; e.st = 0; e.cd = Math.max(e.cd, 0.6); }
      if (e.hp <= 0) { e.hp = 1; }
    }
    if (e.state !== 'spawn') {
      // steer + knockback
      const f = fwd(e.face);
      e.speed = damp(e.speed, want, 6, dt);
      if (e.state === 'strike' || e.state === 'stun') e.vel.multiplyScalar(Math.exp(-5 * dt));
      else e.vel.set(f.x * e.speed, 0, f.z * e.speed);
      // spread out instead of stacking up
      for (const o of enemies) { if (o === e || o.state === 'launched') continue; const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 1.4 && od > 0.01) { e.pos.x += ox / od * (1.4 - od) * 0.5; e.pos.z += oz / od * (1.4 - od) * 0.5; } }
      e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
      resolve(e.pos, 0.45, 2.0);
      const rr = Math.hypot(e.pos.x, e.pos.z); if (rr > ROOM_R) { e.pos.x *= ROOM_R / rr; e.pos.z *= ROOM_R / rr; }
      e.pos.y = damp(e.pos.y, groundAt(e.pos.x, e.pos.z, e.pos.y + 0.3), 14, dt);
      e.phase += dt * Math.PI * 2 * e.speed / (stride(e.speed, 0) * 1.14);
    }
    e.D.root.rotation.set(0, e.face, 0);
    poseDemon(e.D, { state: e.state, t: e.t, phase: e.phase, speed: e.speed, st: e.st, k: clamp(e.st / (e.state === 'spawn' ? e.spawnT : 0.5), 0, 1) }, dt);
  }
}

// ---------- lightning ----------
const bolts = [];
const boltMat = new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
for (let i = 0; i < 10; i++) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 2 * 3), 3));
  const idx = []; for (let k = 0; k < 13; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(idx);
  const m = new THREE.Mesh(g, boltMat.clone()); m.frustumCulled = false; m.visible = false; scene.add(m); bolts.push({ m, life: 0, max: 1 });
}
let boltI = 0;
const _bv = V(), _bs = V(), _bp = V();
function bolt(a, b, width = 0.12, life = 0.12) {
  const o = bolts[boltI++ % bolts.length]; o.m.visible = true; o.life = o.max = life;
  const arr = o.m.geometry.attributes.position.array, dir = b.clone().sub(a), L = dir.length();
  _bv.copy(camera.position).sub(a).normalize();
  _bs.crossVectors(dir, _bv).normalize();
  for (let k = 0; k < 14; k++) {
    const t = k / 13; _bp.copy(a).addScaledVector(dir, t);
    if (k > 0 && k < 13) _bp.add(V((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(L * 0.12));
    const w = width * (1 - t * 0.6);
    arr.set([_bp.x + _bs.x * w, _bp.y + _bs.y * w, _bp.z + _bs.z * w, _bp.x - _bs.x * w, _bp.y - _bs.y * w, _bp.z - _bs.z * w], k * 6);
  }
  o.m.geometry.attributes.position.needsUpdate = true;
}
function updateBolts(dt) { for (const o of bolts) if (o.life > 0) { o.life -= dt; o.m.material.opacity = Math.max(0, o.life / o.max); if (o.life <= 0) o.m.visible = false; } if (boomLight) boomLight.intensity *= Math.exp(-9 * dt); }

// ---------- transformation (変身) ----------
const setTone = (HH, k) => HH.tone(k);
const flashEl = document.getElementById('flash');
function whiteFlash() { flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
function startHenshin() {
  if (P.henshin || P.down > 0) return;
  const to = P.form === 'devil' ? 'wanderer' : 'devil';
  if (P.mode === 'swing' || P.mode === 'wall') releaseToAir();
  P.henshin = { t: 0, to, dur: to === 'devil' ? 1.75 : 1.05, flashed: false, swapped: false };
  P.attack = 'henshin'; P.attackT = 0; P.spin = 0; P.flip = 0; P.flipRate = 0; trailOn = 0;
  SFX.charge(to === 'devil');
  if (to === 'devil' && tcRoll.CFG.clips && tcRoll.CFG.auto && !tcClip) tcClipStart('henshin', 6, 'orbit');
}
function updateHenshin(rdt) {
  const Hs = P.henshin; Hs.t += rdt;
  const T = Hs.t, D = Hs.dur, swapAt = D * 0.4;
  P.attackT = clamp(T / D, 0, 1);
  const c = P.pos.clone().add(V(0, 1.1, 0));
  if (T < swapAt + D * 0.08 && Math.random() < 0.9) {
    for (let i = 0; i < (T < swapAt * 0.6 ? 2 : 4); i++) {
      const a = V(Math.random() - 0.5, Math.random() * 0.9 - 0.2, Math.random() - 0.5).normalize();
      bolt(c.clone().addScaledVector(a, 0.3), c.clone().addScaledVector(a, 1.8 + Math.random() * 2.6 * (T / swapAt + 0.3)), 0.05 + Math.random() * 0.06, 0.08);
    }
    if (Math.random() < 0.25) SFX.crackle();
    addShake(0.04);
  }
  if (!Hs.flashed && T >= swapAt * 0.75) {
    Hs.flashed = true; setTone(H, 0); whiteFlash(); impactFrame(2);
    ring(P.pos, 7, 0.6); wireBurst(c, 3, 0.5); dustRing(P.pos, 14, 0.8, 7, 0.5); SFX.thunder(); addShake(0.6);
    bolt(c.clone().add(V(0, 40, 0)), c.clone(), 0.5, 0.3);
  }
  if (!Hs.swapped && T >= swapAt) {
    Hs.swapped = true; setTone(H, 1); H.root.visible = false;
    const next = Hs.to === 'devil' ? HD : HW;
    copyPose(H, next);
    H = next; H.root.visible = true; P.form = Hs.to; setTone(H, 0);
    letter(Hs.to === 'devil' ? '変身!' : '解除', P.pos.clone().add(V(0, 2.8, 0)), 'big');
    if (Hs.to === 'devil') { shockwave(P.pos, 10, 14); }
  }
  if (Hs.swapped) {
    const k = clamp((T - swapAt - D * 0.12) / (D * 0.3), 0, 1);
    setTone(H, k * k);
    H.root.scale.setScalar(lerp(0.88, 1, Math.min(1, (T - swapAt) / (D * 0.25))));
  }
  if (T >= D) { if (Hs.to === 'devil') cmEvent('henshin', 6);
    setTone(H, 1); H.root.scale.setScalar(1); P.henshin = null; P.attack = null; P.inv = Math.max(P.inv, 0.4); P.hurt = false; }
}

/* ---------- cameraman core: storage + Camera roll (shared across Itemnaut games) ---------- */
function makeCamRoll(o) {
  const $i = id => document.getElementById(id), P = o.prefix, CFG = { auto: true, clips: true, big: false };
  try { Object.assign(CFG, JSON.parse(localStorage.getItem(P + '_cfg') || '{}')); } catch (e) {}
  const saveCfg = () => { try { localStorage.setItem(P + '_cfg', JSON.stringify(CFG)); } catch (e) {} };
  let db = null, list = [], cur = -1, urls = [], dirty = false, isOpen = false;
  const openDB = () => db ? Promise.resolve(db) : new Promise((ok, no) => { const r = indexedDB.open(P + '_cam', 1); r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'id' }); r.onsuccess = () => { db = r.result; ok(db); }; r.onerror = () => no(r.error); });
  const tx = (mode, fn) => openDB().then(d => new Promise((ok, no) => { const t = d.transaction('shots', mode), out = fn(t.objectStore('shots')); t.oncomplete = () => ok(out && 'result' in out ? out.result : undefined); t.onerror = () => no(t.error); }));
  const all = () => tx('readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.t - x.t)).catch(() => []);
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  async function put(rec) {
    rec.id = rec.id || id(); rec.t = rec.t || Date.now();
    try {
      await tx('readwrite', s => s.put(rec)); const a = await all(), del = [];
      [['photo', 48], ['clip', 12]].forEach(([k, cap]) => { const L = a.filter(r => r.kind === k && !r.fav); if (L.length > cap) { L.sort((x, y) => (x.hype - y.hype) || (x.t - y.t)); del.push(...L.slice(0, L.length - cap)); } });
      if (del.length) await tx('readwrite', s => { del.forEach(r => s.delete(r.id)); });
      flash(rec);
    } catch (e) {}
  }
  function flash(rec) { const f = $i(P + 'F'); if (!f) return; f.textContent = (rec.kind === 'clip' ? '🎬 ' : '📸 ') + (rec.tag || ''); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
  const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  function sync() { $i(P + 'A').textContent = 'Auto photos: ' + (CFG.auto ? 'on' : 'off'); $i(P + 'V').textContent = 'Clips: ' + (CFG.clips ? 'on' : 'off'); $i(P + 'Z').textContent = 'Size: ' + (CFG.big ? 'Poster 4K' : 'Phone'); }
  async function show() {
    free(); list = await all(); const g = $i(P + 'G'); g.innerHTML = '';
    if (!list.length) { g.innerHTML = '<p class="cme">' + o.empty + '</p>'; return; }
    list.forEach((r, i) => {
      const d = document.createElement('button'); d.className = 'cmt';
      if (r.thumb) { const im = new Image(); im.src = url(r.thumb); d.append(im); }
      const t = document.createElement('span'); t.className = 'tag'; t.textContent = (r.kind === 'clip' ? '▶ ' : '') + (r.tag || '') + (r.kind === 'clip' && r.dur ? ' ' + r.dur + 's' : ''); d.append(t);
      if (r.fav) { const s = document.createElement('span'); s.className = 'fav'; s.textContent = '★'; d.append(s); }
      d.onclick = () => view(i); g.append(d);
    });
  }
  function view(i) {
    cur = (i + list.length) % list.length; const r = list[cur], m = $i(P + 'M'); m.innerHTML = '';
    if (r.kind === 'clip') { const v = document.createElement('video'); v.src = url(r.blob); v.controls = v.loop = v.autoplay = v.muted = v.playsInline = true; v.setAttribute('playsinline', ''); m.append(v); }
    else { const im = new Image(); im.src = url(r.blob); m.append(im); }
    if (r.cap) { const c = document.createElement('p'); c.className = 'cmc'; c.textContent = r.cap; m.append(c); }
    $i(P + 'K').textContent = r.fav ? '★ Kept' : '☆ Keep'; $i(P + 'W').classList.add('on');
  }
  const file = r => { const ty = r.blob.type || '', ext = ty.includes('png') ? 'png' : ty.includes('mp4') ? 'mp4' : ty.includes('webm') ? 'webm' : 'jpg'; return new File([r.blob], o.fileBase + '-' + (r.ev || 'shot') + '-' + r.id + '.' + ext, { type: ty }); };
  function dl(r) { const f = file(r), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); }
  async function share(r) { const f = file(r); if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: o.title, text: r.cap || '' }); } catch (e) {} } else dl(r); }
  function open() { isOpen = true; o.onOpen && o.onOpen(); sync(); $i(P + 'R').classList.add('on'); show(); }
  function close() { isOpen = false; $i(P + 'W').classList.remove('on'); $i(P + 'R').classList.remove('on'); $i(P + 'M').innerHTML = ''; free(); }
  const closeView = () => { $i(P + 'W').classList.remove('on'); $i(P + 'M').innerHTML = ''; if (dirty) { dirty = false; show(); } };
  // markup
  const root = document.createElement('div'); root.id = P + 'R'; root.className = 'cmr';
  root.innerHTML = `<div class="cmh"><b>Camera roll</b><button id="${P}S" class="cms">📸 Snap now</button><button id="${P}A"></button><button id="${P}V"></button><button id="${P}Z"></button></div><button id="${P}X" class="cmx">✕</button><div id="${P}G" class="cmg"></div><div id="${P}W" class="cmv"><div id="${P}M" class="cmvm"></div><div class="cmvb"><button id="${P}P">‹</button><button id="${P}K">☆ Keep</button><button id="${P}H">Share</button><button id="${P}D">Save</button><button id="${P}Q">Delete</button><button id="${P}N">›</button><button id="${P}C">✕</button></div></div>`;
  (o.mount || document.body).append(root);
  if (!$i(P + 'F')) { const f = document.createElement('div'); f.id = P + 'F'; f.className = 'cmf'; (o.flashMount || document.body).append(f); }
  $i(P + 'X').onclick = close;
  $i(P + 'A').onclick = () => { CFG.auto = !CFG.auto; saveCfg(); sync(); };
  $i(P + 'V').onclick = () => { CFG.clips = !CFG.clips; saveCfg(); sync(); };
  $i(P + 'Z').onclick = () => { CFG.big = !CFG.big; saveCfg(); sync(); };
  $i(P + 'S').onclick = () => { close(); o.onSnap && o.onSnap(); };
  $i(P + 'C').onclick = closeView;
  $i(P + 'P').onclick = () => view(cur - 1); $i(P + 'N').onclick = () => view(cur + 1);
  $i(P + 'H').onclick = () => share(list[cur]); $i(P + 'D').onclick = () => dl(list[cur]);
  $i(P + 'K').onclick = async () => { const r = list[cur]; r.fav = !r.fav; await tx('readwrite', s => s.put(r)); $i(P + 'K').textContent = r.fav ? '★ Kept' : '☆ Keep'; dirty = true; };
  $i(P + 'Q').onclick = async () => { const r = list[cur]; await tx('readwrite', s => s.delete(r.id)); closeView(); await show(); if (list.length) view(Math.min(cur, list.length - 1)); };
  return { CFG, put, all, open, close, get isOpen() { return isOpen; } };
}
/* shared helpers */
const cmBlob = (c, t, q) => new Promise(ok => c.toBlob(ok, t, q));
function cmShrink(c, w) { const h = Math.round(c.height * w / c.width), k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(c, 0, 0, w, h); return k; }
function cmMime() { if (!window.MediaRecorder) return ''; return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || ''; }
/* comic speech bubble drawn into a capture (x,y = speaker's head in canvas px) */
function cmBubble(x2, x, y, text, s, font) {
  x2.save(); x2.font = '800 ' + Math.round(34 * s) + 'px ' + font; const w = x2.measureText(text).width + 34 * s, h = 58 * s, W = x2.canvas.width;
  let bx = Math.max(12 * s, Math.min(W - w - 12 * s, x - w / 2)), by = Math.max(12 * s, y - h - 46 * s);
  x2.lineWidth = 4 * s; x2.strokeStyle = '#1d1d24'; x2.fillStyle = '#fff';
  const r = 18 * s; x2.beginPath(); x2.moveTo(bx + r, by); x2.arcTo(bx + w, by, bx + w, by + h, r); x2.arcTo(bx + w, by + h, bx, by + h, r);
  const tx = Math.max(bx + 24 * s, Math.min(bx + w - 24 * s, x)); x2.lineTo(tx + 12 * s, by + h); x2.lineTo(Math.max(bx, Math.min(bx + w, x)), Math.min(y - 8 * s, by + h + 30 * s)); x2.lineTo(tx - 12 * s, by + h);
  x2.arcTo(bx, by + h, bx, by, r); x2.arcTo(bx, by, bx + w, by, r); x2.closePath(); x2.fill(); x2.stroke();
  x2.fillStyle = '#1d1d24'; x2.textBaseline = 'middle'; x2.fillText(text, bx + 17 * s, by + h / 2 + 1 * s); x2.restore();
}


/* ---------- TERRÆ cameraman: a second camera that catches the big moments ----------
   The game reports events (cuts, kills, explosions, 変身, leaps, wall runs, swings, treetops, the saucer).
   Each gets a hype score; the cameraman picks a theme and an angle, checks the hero is in plain view,
   and renders a clean portrait photo from his own camera. Big moments also get a short clip from a
   second camera (chase, side, orbit or roadside). The player's view never moves. 🎞 opens the roll. */
const TCM_TAG = { cut: 'ZAN!', multicut: '斬 MULTI-CUT', slice: '斬 CUT DOWN', doom: 'DOOM', divekick: 'DIVE KICK', punch: 'BAM!', boom: 'BOOM', henshin: '変身', leap: 'LEAP', wallrun: 'WALL RUN', swing: 'VINE', release: 'LET GO', treetop: 'TREETOP', impact: 'IMPACT', ufo: 'THE SAUCER', gallop: 'ALL FOURS', vista: 'TERRÆ', snap: 'SNAP' };
const TCM_THEMES = { vista: 'wonderful', ufo: 'wonderful', treetop: 'wonderful', henshin: 'heroic', leap: 'heroic', release: 'heroic', swing: 'heroic', impact: 'heroic' };
const tcTheme = (ev) => ev === 'snap' ? ['heroic', 'exciting', 'wonderful'][(Math.random() * 3) | 0] : (TCM_THEMES[ev] || 'exciting');
const TCM_ANG = { exciting: ['impact', 'low', 'dutch', 'side', 'close'], heroic: ['hero', 'low', 'sky', 'close'], wonderful: ['vista', 'wide', 'top'] };
const TCM_DELAY = { cut: 0.03, multicut: 0.03, slice: 0.05, doom: 0.06, divekick: 0.06, punch: 0.03, boom: 0.08, leap: 0.3, wallrun: 0.35, swing: 0.5, release: 0.25, treetop: 0.2, impact: 0.06, ufo: 0.5, gallop: 0, vista: 0, henshin: 0.05 };
const tcRoll = makeCamRoll({ prefix: 'tcm', title: 'TERRÆ', fileBase: 'terrae',
  empty: 'Nothing yet. The cameraman catches cuts, explosions, leaps, wall runs and 変身 on his own. Tap 📸 Snap now for a shot from his angle.',
  onOpen: () => { tcQ.length = 0; if (tcClip) tcClipStop(false); }, onSnap: () => tcQ.push({ at: tcNow() + 0.15, ev: 'snap', hype: 2 }) });
const tcCam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 2500);
const tcNow = () => performance.now() / 1000;
const tcQ = [], tcHist = [], tcLast = {};
let tcShotT = -9, tcClip = null, tcClipT = -99, tcWhim = tcNow() + 45, tcGallopT = 0, tcEnabled = true;
function cmEvent(ev, hype, o = {}) {
  if (!tcEnabled || !tcRoll.CFG.auto || tcRoll.isOpen) return;
  const now = tcNow();
  if (hype < 5 && now - (tcLast[ev] || -99) < 7) return;
  tcLast[ev] = now;
  tcQ.push({ at: now + (TCM_DELAY[ev] ?? 0.05), ev, hype, subj: o.subj ? o.subj.clone() : null });
  if (tcRoll.CFG.clips && !tcClip && hype >= (o.clipAt ?? 5) && now - tcClipT > 18) tcClipStart(ev, hype, o.mode);
}
const tcHero = () => P.pos.clone().add(V(0, P.form === 'devil' ? 1.15 : 1.0, 0));
const tcHead = () => H.B.head.getWorldPosition(V());
const _ty = V(0, 1, 0);
function tcRot(v, a) { return v.clone().applyAxisAngle(_ty, a); }
function tcGround(p, lift) { const g = groundAt(p.x, p.z, p.y + 0.5) + lift; if (p.y < g) p.y = g; return p; }
function tcFrame(v, q) {
  const f = fwd(P.face), r = V(-f.z, 0, f.x), side = Math.random() < 0.5 ? -1 : 1;
  const c = q.subj ? q.subj.clone().lerp(tcHero(), q.subj.distanceTo(tcHero()) < 7 ? 0.45 : 0) : tcHero(), hd = tcHead();
  let pos, look = c.clone(), fov = 45, roll = 0;
  if (q.ev === 'ufo') {
    const u = ufo.g.position, d = u.clone().sub(c).setY(0).normalize();
    pos = tcGround(c.clone().addScaledVector(d, -3.2).addScaledVector(r, side * 1.2), 0.4); look = c.clone().lerp(u, 0.55); fov = 66; return { pos, look, fov, roll: side * 0.06 };
  }
  switch (v) {
    case 'impact': pos = tcGround(c.clone().addScaledVector(tcRot(f, side * 0.5), 2.7).setY(-99), 0.22); look = c.clone().add(V(0, 0.25, 0)); fov = 82; roll = side * 0.12; break;
    case 'low': pos = tcGround(c.clone().addScaledVector(tcRot(f, side * 0.75), 3.8).setY(-99), 0.45); look = c.clone().add(V(0, 0.45, 0)); fov = 50; break;
    case 'dutch': pos = c.clone().addScaledVector(tcRot(f, side * 1.15), 4.2).add(V(0, 0.6, 0)); fov = 48; roll = side * (0.22 + Math.random() * 0.1); break;
    case 'side': pos = c.clone().addScaledVector(r, side * 5).add(V(0, 0.3, 0)); fov = 42; roll = side * 0.05; break;
    case 'close': pos = hd.clone().addScaledVector(tcRot(f, side * 0.45), 2.7).add(V(0, 0.05, 0)); look = hd.clone().add(V(0, -0.35, 0)); fov = 40; break;
    case 'hero': pos = c.clone().addScaledVector(tcRot(f, side * 0.5), 3.3).add(V(0, -0.25, 0)); look = c.clone().add(V(0, 0.35, 0)); fov = 42; break;
    case 'sky': pos = tcGround(P.pos.clone().addScaledVector(f, -2.6).addScaledVector(r, side * 1.8).setY(-99), 0.35); look = c; fov = 64; roll = side * 0.08; break;
    case 'top': pos = c.clone().add(V(0, 10, 0)).addScaledVector(f, 1.6); fov = 45; break;
    case 'wide': pos = c.clone().addScaledVector(tcRot(f, side * 0.9), 13).add(V(0, 3.5, 0)); look = c.clone().add(V(0, 0.5, 0)); fov = 45; break;
    case 'vista': pos = c.clone().addScaledVector(f, -7).addScaledVector(r, side * 2.2).add(V(0, 2.8, 0)); look = c.clone().addScaledVector(f, 35).add(V(0, 6, 0)); fov = 55; break;
  }
  tcGround(pos, 0.2);
  return { pos, look, fov, roll };
}
function tcBlocked(a, b) {
  const d = b.clone().sub(a), L = d.length(); if (L < 0.8) return false;
  for (let i = 1; i < 14; i++) { const t = (0.35 + (L - 0.75) * i / 14) / L; if (inside(a.clone().addScaledVector(d, t))) return true; }
  return false;
}
function tcClear(fr, q) {
  if (inside(fr.pos, 0.25)) return false;
  const c = tcHero();
  if (tcBlocked(fr.pos, c) && !q.subj) return false;
  if (q.subj && tcBlocked(fr.pos, q.subj)) return false;
  return true;
}
function tcAim(cam, fr, aspect) {
  cam.position.copy(fr.pos); cam.fov = fr.fov; cam.aspect = aspect; cam.up.set(0, 1, 0);
  cam.lookAt(fr.look); if (fr.roll) cam.rotateZ(fr.roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
function tcGrade(c, theme) {
  const x = c.getContext('2d'), W = c.width, Hh = c.height;
  x.save();
  if (theme === 'exciting') {
    x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.3; x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.strokeStyle = world.mood === 'primordial' ? 'rgba(20,0,6,.22)' : 'rgba(255,255,255,.2)';
    const R = Math.hypot(W, Hh) * 0.6;
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, r0 = R * (0.5 + Math.random() * 0.25); x.lineWidth = (0.6 + Math.random() * 2.4) * W / 1080; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * r0, Hh * 0.47 + Math.sin(a) * r0); x.lineTo(W / 2 + Math.cos(a) * R, Hh * 0.47 + Math.sin(a) * R); x.stroke(); }
  } else if (theme === 'heroic') {
    const k = cmShrink(c, Math.round(W / 8)); x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.22; x.filter = 'blur(' + Math.round(W / 140) + 'px)'; x.drawImage(k, 0, 0, W, Hh); x.filter = 'none';
    x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.2; x.fillStyle = '#ffcf8a'; x.fillRect(0, 0, W, Hh);
  } else {
    x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.25; x.fillStyle = '#ffd98a'; x.fillRect(0, 0, W, Hh);
    x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.12; const g = x.createLinearGradient(0, 0, 0, Hh * 0.5); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const v = x.createRadialGradient(W / 2, Hh / 2, Hh * 0.3, W / 2, Hh / 2, Hh * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,4,' + (theme === 'exciting' ? 0.45 : 0.3) + ')');
  x.fillStyle = v; x.fillRect(0, 0, W, Hh); x.restore();
}
function tcRenderTo(cam, W, Hh) {
  // the photo world: hide helpers, turn the hero's head toward the lens (feet stay planted)
  const hv = hint.visible, rv = rope.visible, tv = trail.visible; hint.visible = false; trail.visible = false;
  const head = H.B.head, hq = head.quaternion.clone(), local = Math.atan2(cam.position.x - P.pos.x, cam.position.z - P.pos.z) - P.face;
  if (P.quadK < 0.3 && !P.flip) head.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, clamp(Math.atan2(Math.sin(local), Math.cos(local)), -0.8, 0.8) * 0.8));
  const pr = renderer.getPixelRatio(), sz = renderer.getSize(V2());
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  try { renderer.setPixelRatio(1); renderer.setSize(W, Hh, false); renderer.render(scene, cam); c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, Hh); }
  finally { head.quaternion.copy(hq); hint.visible = hv; rope.visible = rv; trail.visible = tv; renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false); }
  return c;
}
const V2 = () => new THREE.Vector2();
function tcShoot(q) {
  const now = tcNow();
  if (!started || tcRoll.isOpen || document.hidden || (q.ev !== 'snap' && q.hype < 5 && now - tcShotT < 1.8)) return null;
  const theme = tcTheme(q.ev), list = TCM_ANG[theme];
  let v, fr = null;
  for (let i = 0; i < 12 && !fr; i++) {
    v = list[(Math.random() * list.length) | 0];
    if (v === 'sky' && P.mode === 'ground') continue;
    fr = tcFrame(v, q);
    if ((v === 'hero' || v === 'close') && Math.abs(angDiff(P.face, Math.atan2(fr.pos.x - P.pos.x, fr.pos.z - P.pos.z))) > 1.9) fr = null;
    else if (!tcClear(fr, q)) fr = null;
  }
  if (!fr) return null;
  const key = q.ev + ':' + v, score = q.hype + (tcHist.slice(-12).includes(key) ? 0 : 2);
  if (q.ev !== 'snap' && score < 4) return null;
  tcHist.push(key); if (tcHist.length > 40) tcHist.shift(); tcShotT = now;
  const big = tcRoll.CFG.big, wide = window.TERRAE && TERRAE.wide, S0 = big ? 2160 : 1080, L0 = big ? 3840 : 1920, W = wide ? L0 : S0, Hh = wide ? S0 : L0;
  tcAim(tcCam, fr, W / Hh);
  const c = tcRenderTo(tcCam, W, Hh);
  renderer.render(scene, camera);
  tcGrade(c, theme);
  const tag = TCM_TAG[q.ev] || q.ev.toUpperCase();
  const cap = 'TERRÆ — ' + tag + ' · ' + (P.form === 'devil' ? 'the red form' : 'the Wanderer') + ' · ' + world.MOODS[world.mood].label.toLowerCase();
  const tags = { theme, form: P.form, mood: world.mood, enemies: enemies.length, at: Date.now() };
  const rec = { kind: 'photo', ev: q.ev, v, hype: score, tag, cap, w: W, h: Hh, tags };
  if (window.TERRAE && TERRAE.onPhoto) TERRAE.onPhoto(c, rec);
  Promise.all([cmBlob(c, big ? 'image/png' : 'image/jpeg', 0.92), cmBlob(cmShrink(c, 270), 'image/jpeg', 0.8)]).then(([blob, thumb]) => { if (blob) tcRoll.put(Object.assign(rec, { blob, thumb })); });
  return c;
}
/* clips: a second camera films the moment for a few seconds */
function tcClipStart(ev, hype, mode) {
  const mt = cmMime(), k = document.createElement('canvas'); if (!mt || !k.captureStream) return;
  const bs = renderer.getDrawingBufferSize(V2()), pr = renderer.getPixelRatio();
  let ch = Math.min(tcRoll.CFG.big ? 1920 : 1280, bs.y, Math.floor(bs.x * 16 / 9)); ch -= ch % (2 * Math.ceil(pr)); const cw = Math.round(ch * 9 / 16 / 2) * 2; if (ch < 320) return;
  k.width = cw; k.height = ch;
  mode = mode || (ev === 'gallop' ? 'roadside' : ev === 'henshin' ? 'orbit' : ev === 'leap' ? 'chase' : ['side', 'orbit', 'chase'][(Math.random() * 3) | 0]);
  try {
    const rec = new MediaRecorder(k.captureStream(30), { mimeType: mt, videoBitsPerSecond: tcRoll.CFG.big ? 12e6 : 6e6 }), chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); }; rec.start(500);
    const f = fwd(P.face);
    tcClip = { ev, hype, mode, rec, chunks, mt, k, x2: k.getContext('2d'), t0: tcNow(), dur: mode === 'orbit' ? 7 : 6, pos: P.pos.clone().addScaledVector(f, -4).add(V(0, 1.6, 0)), look: tcHero(), a: P.face + Math.PI * 0.7, side: Math.random() < 0.5 ? -1 : 1, road: null, thumb: null,
      cap: 'TERRÆ — ' + (TCM_TAG[ev] || ev) + ' · ' + world.MOODS[world.mood].label.toLowerCase() };
  } catch (e) { tcClip = null; }
}
// where the clip camera wants to be this frame (also used to film the trailer)
function tcClipCam(C, dt) {
  const f = fwd(P.face), r = V(-f.z, 0, f.x), c = tcHero();
  let want;
  if (C.mode === 'chase') want = P.pos.clone().addScaledVector(f, -4.6).add(V(0, 1.7, 0));
  else if (C.mode === 'side') want = P.pos.clone().addScaledVector(r, C.side * 5.2).add(V(0, 1.1, 0));
  else if (C.mode === 'orbit') { C.a += dt * 0.55; want = P.pos.clone().add(V(Math.sin(C.a) * 5, 1.3, Math.cos(C.a) * 5)); }
  else {
    if (!C.road || P.pos.clone().sub(C.road).dot(f) > 2 || C.road.distanceTo(P.pos) > 30) C.road = tcGround(P.pos.clone().addScaledVector(f, 15 + Math.hypot(P.vel.x, P.vel.z) * 0.3).addScaledVector(r, C.side * 3).setY(-99), 0.6);
    want = C.road;
  }
  tcGround(want, 0.3);
  for (let i = 0; i < 6 && inside(want, 0.2); i++) want.y += 1.2;
  const kk = 1 - Math.exp(-(C.mode === 'roadside' ? 99 : 4) * dt);
  C.pos.lerp(want, kk); C.look.lerp(c, 1 - Math.exp(-8 * dt));
  return { pos: C.pos, look: C.look, fov: C.mode === 'roadside' ? 40 : 52, roll: C.mode === 'side' ? C.side * 0.04 : 0 };
}
function tcClipFrame(dt) {
  const C = tcClip, t = tcNow() - C.t0;
  tcAim(tcCam, tcClipCam(C, dt), C.k.width / C.k.height);
  const pr = renderer.getPixelRatio(), bs = renderer.getDrawingBufferSize(V2()), vp = renderer.getViewport(new THREE.Vector4()), w = C.k.width, h = C.k.height;
  const hv = hint.visible, tv = trail.visible; hint.visible = false; trail.visible = false;
  renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr); renderer.setScissorTest(true);
  try { renderer.render(scene, tcCam); C.x2.drawImage(renderer.domElement, 0, bs.y - h, w, h, 0, 0, w, h); }
  finally { renderer.setScissorTest(false); renderer.setViewport(vp); hint.visible = hv; trail.visible = tv; }
  if (!C.thumb && t > C.dur * 0.4) C.thumb = cmShrink(C.k, 270);
  if (t > C.dur) tcClipStop(true);
}
function tcClipStop(keep) {
  const C = tcClip; tcClip = null; tcClipT = tcNow(); if (!C) return;
  C.rec.onstop = () => { if (window.TERRAE && TERRAE.debug) console.warn('clipstop', keep, C.chunks.length); if (!keep || !C.chunks.length) return; const blob = new Blob(C.chunks, { type: C.mt.split(';')[0] });
    (C.thumb ? cmBlob(C.thumb, 'image/jpeg', 0.8) : Promise.resolve(null)).then((thumb) => tcRoll.put({ kind: 'clip', ev: C.ev, v: C.mode, hype: C.hype, tag: TCM_TAG[C.ev] || C.ev, cap: C.cap, blob, thumb, dur: Math.round(tcNow() - C.t0) })); };
  try { C.rec.stop(); } catch (e) {}
}
function tcBefore(dt) { if (tcClip) { if (!started || paused || tcRoll.isOpen) tcClipStop(false); else try { tcClipFrame(dt); } catch (e) { console.warn('clip', e.message); tcClipStop(false); } } }
function tcAfter() {
  if (!started || paused || tcRoll.isOpen) return;
  const now = tcNow();
  if (tcRoll.CFG.auto && now > tcWhim && P.mode === 'ground' && !P.attack) { tcWhim = now + 55 + Math.random() * 30; cmEvent('vista', 3); }
  if (tcRoll.CFG.auto && P.quadK > 0.9 && P.speed > 21 && now > tcGallopT) { tcGallopT = now + 40; cmEvent('gallop', 4, { clipAt: 4 }); }
  for (let i = 0; i < tcQ.length; i++) if (now >= tcQ[i].at) { const q = tcQ.splice(i, 1)[0]; tcShoot(q); break; }
}

// ---------- UI ----------
const titleEl = document.getElementById('title');
let started = params.has('play'), paused = false;
function setPaused(v) { // the cover comes back as the pause screen
  paused = v; titleEl.classList.toggle('gone', !v); titleEl.classList.toggle('paused', v); music.volume = v ? 0.18 : 0.5;
  input.jumpPressed = input.attackPressed = input.henshinPressed = false; last = performance.now();
}
function hideTitle() { if (!started) { started = true; titleEl.classList.add('gone'); } else if (paused) setPaused(false); }
if (started) titleEl.classList.add('gone');
titleEl.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); hideTitle(); });
document.getElementById('bRoll').addEventListener('click', (e) => { e.stopPropagation(); tcRoll.open(); });
document.getElementById('bMusic').addEventListener('click', (e) => { e.stopPropagation(); audioInit(); musicOn = !musicOn; try { localStorage.setItem('terrae-music', musicOn ? 'on' : 'off'); } catch (err) {} syncMusic(); });
syncMusic();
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
const hpEl = document.getElementById('hpfill');
document.body.classList.toggle('touch', isTouch);

// ---------- loop ----------
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
const tmpV = V();
// run the cutter a few times before play so the first real cut doesn't stutter
{ const D = buildDemon(cast, 3); for (let i = 0; i < 3; i++) { const w = transformSolid(centerSolid(solidFromGeometry(D.baked()[0], 0)).solid, new THREE.Matrix4()); for (const h of splitSolid(w, UP, 0.05 * i, [1, 1], 1) || []) { const c = centerSolid(h); geometryFromSolid(c.solid).dispose(); hullSamples(c.solid); } } freeDemon(D); }
let slow = 0.017, frames = 0, resK = 1; const baseRatio = Math.min(devicePixelRatio, low ? 1.5 : 2);
function frame(now) {
  if (params.has('still')) return;   // tests step the game by hand
  if (window.TERRAE && TERRAE.paused) { last = now; if (!window.__cam) render(0); requestAnimationFrame(frame); return; }
  const rdt = Math.min(0.1, (now - last) / 1000); last = now;
  // keep it fluid: if frames run long, draw fewer pixels
  slow = slow * 0.97 + rdt * 0.03; if ((frames = frames + 1) > 90 && slow > 0.024 && resK > 0.6) { resK -= 0.13; frames = 0; slow = 0.017; renderer.setPixelRatio(baseRatio * resK); renderer.setSize(innerWidth, innerHeight); }
  gatherInput(rdt);
  U.uTime.value += rdt;
  if (tcRoll.isOpen || paused) { }
  else if (P.henshin) { updateFX(rdt); }
  else if (hitstop > 0) { hitstop -= rdt; }
  else {
    acc += rdt; let n = 0;
    while (acc >= STEP && n < 5) { step(STEP); acc -= STEP; n++; updateFX(STEP); }
    if (n === 5) acc = 0;
  }
  render(paused ? 0 : rdt);
  requestAnimationFrame(frame);
}
const footAt = (x, z) => { const c = Math.cos(P.face), s = Math.sin(P.face), wx = P.pos.x + x * c + z * s, wz = P.pos.z - x * s + z * c; return groundAt(wx, wz, P.pos.y + 0.1, 0.05) - P.pos.y; };
function render(rdt) {
  runCuts();
  // hero pose + placement
  if (P.henshin) updateHenshin(rdt);
  H.root.position.copy(P.pos); H.root.rotation.y = P.face;
  H.root.visible = !(P.inv > 0 && P.hurt && Math.floor(P.t * 24) % 2) && P.down <= 0.0;
  for (const e of enemies) e.D.root.position.copy(e.pos);
  poseHero(H, { mode: P.mode, speed: P.mode === 'ground' ? P.speed : 0, phase: P.phase, vy: P.vel.y, glide: P.glide, t: P.t, attack: P.attack, attackT: clamp(P.attackT, 0, 1), crouchK: P.crouchK, skid: P.skid, swingPhase: P.swingPhase || 0, wallSide: P.wallSide || 0, quadK: P.quadK, flip: P.flip, spin: P.spin, lean: P.lean, wallV: P.mode === 'wall' && P.wall && P.wall.vertical, foot: footAt }, hitstop > 0 ? 0 : rdt);
  U.uPlayer.value.copy(P.pos);
  updateTrail(hitstop > 0 ? 0 : rdt);
  if (window.TERRAE && TERRAE.camHook) TERRAE.camHook(camera, rdt, hitstop > 0); else updateCamera(hitstop > 0 ? 0 : rdt, rdt);
  // blob shadow + grab hint
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.1);
  blob.position.set(P.pos.x, g + 0.04, P.pos.z); const hh = P.pos.y - g; blob.visible = hh > 0.4; blob.scale.setScalar(clamp(1 - hh / 30, 0.3, 1)); blob.material.opacity = 0.3 * clamp(1 - hh / 30, 0.2, 1);
  const a = P.mode === 'air' ? findAnchor() : null;
  hint.visible = !!a; if (a) { hint.position.copy(a.p).add(V(0, -Math.min(2, a.len * 0.3), 0)); hint.lookAt(camera.position); hint.scale.setScalar(1 + Math.sin(P.t * 10) * 0.15); }
  // speed lines
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const sp = Math.max(P.henshin ? 0.9 : 0, clamp((hs - 15) / 12, 0, 1), clamp((-P.vel.y - 18) / 14, 0, 1), DIVE.has(P.attack) ? 1 : 0, hitstop > 0 ? 0.6 : 0);
  speedFX = damp(speedFX, sp, 8, rdt); drawLines(speedFX);
  cutEl.textContent = '斬 ' + cutCount + '   鬼 ' + kills;
  hpEl.style.width = (P.hp * 10) + '%'; hpEl.parentNode.classList.toggle('devil', P.form === 'devil');
  if (window.TERRAE && TERRAE.quiet) { impactFrames = 0; return; }   // tests: move without drawing
  if (impactFrames > 0) {
    impactFrames--;
    const bg = scene.background, hid = scenery.filter((o) => o.visible); hid.forEach((o) => { o.visible = false; });
    scene.background = new THREE.Color(impactFrames % 2 ? 0xf4ecd8 : (world.mood === 'primordial' ? 0xffd040 : 0xe0202c));
    scene.overrideMaterial = inkOverride; const fog = scene.fog; scene.fog = null;
    renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; hid.forEach((o) => { o.visible = true; });
    return;
  }
  tcBefore(rdt);
  renderer.render(scene, camera);
  tcAfter();
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); sizeLines(); });
dispatchEvent(new Event('resize'));
loadEl?.classList.add('ok');
requestAnimationFrame(frame);

// ---------- debug / test hooks ----------
window.TERRAE = {
  P, cam, input, pieces, TUNE, world, camera, renderer,
  tick(fdt = 1 / 30) {
    U.uTime.value += fdt;
    if (P.henshin) updateFX(fdt);
    else if (hitstop > 0) hitstop -= fdt;
    else { step(fdt / 2); updateFX(fdt / 2); step(fdt / 2); updateFX(fdt / 2); }
    render(fdt);
  },
  get H() { return H; }, get started() { return started; }, get isPaused() { return paused; }, pad(dt = 1 / 60) { gatherInput(dt); },
  set spawnT(v) { spawnT = v; }, height,
  setForm(f) { H.root.visible = false; H = f === 'devil' ? HD : HW; H.root.visible = true; P.form = f; setTone(H, 1); }, spawnAt(x, z, fromY = null, vi = null) { return spawnEnemy(V(x, height(x, z), z), fromY, vi); },
  bolt(a, b, w, l) { bolt(a, b, w, l); }, shake(a) { addShake(a); }, impactFrame(n) { impactFrame(n); }, V,
  step(n = 1, dt = STEP) { for (let i = 0; i < n; i++) { step(dt); updateFX(dt); } render(dt); },
  cut(type) { return doCut(type); },
  enemies, ufo, tcRoll, tcQ, shoot(ev = 'snap', hype = 6, subj = null) { return tcShoot({ ev, hype, subj }); }, set cmOn(v) { tcEnabled = v; },
  get hitstop() { return hitstop; }, set hitstop(v) { hitstop = v; }, get impactFrames() { return impactFrames; },
  lens(v, ev = 'snap', subj = null) { const q = { ev, subj }; for (let i = 0; i < 8; i++) { const f = tcFrame(v, q); if (tcClear(f, q)) return f; } return tcFrame(v, q); },   // one of the cameraman's angles, checked for a clear view
  clipCam(mode, side = 1, a = null) { const f = fwd(P.face); return { mode, side, a: a ?? P.face + Math.PI * 0.7, road: null, pos: P.pos.clone().addScaledVector(f, -4).add(V(0, 1.6, 0)), look: tcHero(), step(dt) { return tcClipCam(this, dt); } }; },
  clip(ev = 'snap', mode) { tcClipStart(ev, 6, mode); return !!tcClip; },
  henshin() { startHenshin(); }, spawn(n = 1) { for (let i = 0; i < n; i++) { const p = spawnPoint(); if (p) spawnEnemy(p); } return enemies.length; },
  attack() { attackPressed(); }, start(a) { startAttack(a); },
  mood(m) { const M = world.setMood(m); moodBtn.textContent = M.label; document.body.dataset.mood = m; },
  impact() { impactFrame(3); },
  info() { return { enemies: enemies.length, kills, form: P.form, hp: +P.hp.toFixed(1), pieces: pieces.length, dyn: pieces.filter((p) => !p.anchored).length, cuts: cutCount, mode: P.mode, pos: P.pos.toArray().map((v) => +v.toFixed(2)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
};
