// TERRÆ — the jungle test room.
import { THREE, toon, outlineMat, addOutlineNormals, merge, tint, spike, spikeCluster, rng, smooth, clamp, U } from './lib.js';
import { solidFromGeometry, joinSolids } from './cut.js';
import { DEMON_MAT } from './enemy.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const R = rng(1987);
const rr = (a, b) => a + R() * (b - a);

export function height(x, z) {
  const r = Math.hypot(x, z);
  let h = 0.55 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06) + 0.35 * Math.sin(x * 0.15 + z * 0.11) + 0.22 * Math.sin(z * 0.23 - x * 0.05);
  h *= smooth(7, 22, r);
  h += smooth(58, 74, r) * 14 + smooth(72, 100, r) * 26;
  return h;
}
export const ROOM_R = 64;

// ---------- materials ----------
export const MAT = {
  ground: toon(0xffffff, { vc: true, grain: 0.28 }),
  stone: toon(0xa9a28c, { grain: 0.38 }),
  stoneDark: toon(0x857f6c, { grain: 0.38 }),
  stoneCap: toon(0xd8d0b4, { grain: 0.2 }),
  moss: toon(0x93c23a, { grain: 0.3 }),
  bark: toon(0x8a5a36, { grain: 0.35 }),
  barkDark: toon(0x6b4a33, { grain: 0.35 }),
  wood: toon(0xf1d9a0, { grain: 0.15 }),
  leaf: toon(0xffffff, { vc: true, grain: 0.22, side: THREE.DoubleSide }),
  leafW: toon(0xffffff, { vc: true, grain: 0.22, side: THREE.DoubleSide, wind: 0.35 }),
  canopy: toon(0xffffff, { grain: 0.3, wind: 0.02 }),
  bush: toon(0x5aa336, { grain: 0.3 }),
  bamboo: toon(0xa8c845, { grain: 0.18 }),
  bambooCap: toon(0xeef0b8, { grain: 0.1 }),
  fruit: toon(0xf2852a, { grain: 0.15 }),
  flesh: toon(0xffd25a, { grain: 0.1, emissive: 0x3a1a00 }),
  mushStem: toon(0xe9dcc4, { grain: 0.15 }),
  mushCap: toon(0xb88ee8, { grain: 0.15, emissive: 0x2a1048 }),
  mushIn: toon(0xf6e9ff, { grain: 0.05, emissive: 0x3a2a50 }),
  glyph: toon(0x5e5a4c, { grain: 0.2 }),
  vine: toon(0x5d8a2a, { grain: 0.2 }),
};
const OL = outlineMat(0.045);
const OLs = outlineMat(0.03);
const OLleaf = outlineMat(0.025, 0x101a16, 0.35);

// Kinds of cuttable things: material list, which ids are closed volumes, cap material id.
export const KINDS = {
  bamboo: { mats: [MAT.bamboo, MAT.bambooCap, MAT.leafW], solid: [1, 1, 0], cap: 1, ol: 0.025, sfx: 'wood' },
  wood: { mats: [MAT.bark, MAT.wood, MAT.leaf, MAT.bush], solid: [1, 1, 0, 1], cap: 1, ol: 0.035, sfx: 'wood' },
  stone: { mats: [MAT.stone, MAT.stoneCap, MAT.moss], solid: [1, 1, 1], cap: 1, ol: 0.04, sfx: 'stone' },
  fruit: { mats: [MAT.fruit, MAT.flesh, MAT.leaf], solid: [1, 1, 0], cap: 1, ol: 0.025, sfx: 'juice' },
  mush: { mats: [MAT.mushStem, MAT.mushIn, MAT.mushCap], solid: [1, 1, 1], cap: 1, ol: 0.03, sfx: 'juice' },
  demon: { mats: [DEMON_MAT, toon(0x3a0c34, { emissive: 0x2a0030, grain: 0.1 })], solid: [1, 1], cap: 1, ol: 0.028, sfx: 'juice' },
  plant: { mats: [MAT.leaf, MAT.leaf], solid: [0, 0], cap: 1, ol: 0, sfx: 'leaf' },
};

function place(g, pos, rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])), V(scl[0], scl[1], scl[2]));
  g.applyMatrix4(m); return g;
}

export function buildWorld(scene, quality) {
  const colliders = [];   // {type:'box', x,z,hx,hz,yaw,y0,y1} | {type:'cyl', x,z,r,y0,y1}
  const anchors = [];     // vine swing points {p:Vector3, len, mesh}
  const cutSpecs = [];    // {solid (world space), kind, anchored, collider}
  const statics = {};     // material key -> geometries
  const addStatic = (key, g) => { (statics[key] ||= []).push(g); };
  const box = (cx, cy, cz, sx, sy, sz, key = 'stone', yaw = 0, collide = true) => {
    addStatic(key, place(new THREE.BoxGeometry(sx, sy, sz), V(cx, cy, cz), [0, yaw, 0]));
    if (collide) colliders.push({ type: 'box', x: cx, z: cz, hx: sx / 2, hz: sz / 2, yaw, y0: cy - sy / 2, y1: cy + sy / 2 });
  };

  // ---------- terrain ----------
  {
    const S = 220, N = quality.low ? 110 : 150;
    const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position; const col = new Float32Array(p.count * 3);
    const cG = new THREE.Color(0x3f7f2c), cG2 = new THREE.Color(0x79b13a), cD = new THREE.Color(0xcdb47a), cR = new THREE.Color(0x7d8a62), cM = new THREE.Color(0x3f7a2c), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i); const y = height(x, z); p.setY(i, y);
      const n = Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) * 0.5 + 0.5;
      c.copy(cG).lerp(cG2, n * 0.7);
      const path = Math.max(1 - Math.abs(x + Math.sin(z * 0.12) * 3) / 3.2, 0) * smooth(30, 10, z) * smooth(-42, -30, z);
      const clearing = smooth(9, 4, Math.hypot(x, z - 6));
      c.lerp(cD, clamp(path + clearing * 0.75, 0, 0.85));
      c.lerp(cM, smooth(0.4, 0.9, Math.sin(x * 0.09) * Math.cos(z * 0.11)) * 0.4);
      c.lerp(cR, smooth(60, 80, Math.hypot(x, z)) * 0.5).multiplyScalar(1 - smooth(62, 90, Math.hypot(x, z)) * 0.35);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, MAT.ground); m.receiveShadow = true; scene.add(m);
  }

  // ---------- ruins: aqueduct with arches ----------
  const AZ = -42;
  for (let i = 0; i < 5; i++) {
    const x = -38 + i * 9;
    box(x, 7, AZ, 3.2, 14, 4.4);
    box(x, 0.5, AZ, 4.2, 1, 5.2, 'stoneDark');
  }
  box(-20, 15.6, AZ, 40, 3.2, 4.6);
  box(-20, 17.6, AZ, 41, 0.8, 5.2, 'stoneDark');
  for (let i = 0; i < 4; i++) {
    const x = -33.5 + i * 9;
    box(x, 13.1, AZ, 5.8, 1.6, 4.4, 'stone', 0, false);
    box(x - 2.2, 12.0, AZ, 1.4, 1.2, 4.4, 'stone', 0, false);
    box(x + 2.2, 12.0, AZ, 1.4, 1.2, 4.4, 'stone', 0, false);
  }
  // second, broken tier
  for (let i = 0; i < 3; i++) box(-34 + i * 11, 21.5, AZ, 3, 7, 3.6);
  box(-28.5, 25.4, AZ, 14, 1.8, 3.8);
  // moss: caps and drips
  addStatic('moss', place(new THREE.BoxGeometry(41.5, 0.35, 5.6), V(-20, 18.1, AZ)));
  for (let i = 0; i < 70; i++) {
    const x = rr(-40, 0), side = R() < 0.5 ? -1 : 1, len = rr(0.8, 4.5);
    addStatic('moss', place(new THREE.BoxGeometry(rr(0.2, 0.5), len, 0.2), V(x, 18 - len / 2, AZ + side * 2.65)));
  }
  for (let i = 0; i < 26; i++) {
    const x = -38 + Math.floor(R() * 5) * 9 + rr(-1.6, 1.6), len = rr(1, 5);
    addStatic('moss', place(new THREE.BoxGeometry(0.3, len, 0.25), V(x, rr(6, 14), AZ + 2.25)));
  }
  // glyph slab
  box(-6, 2.2, -33, 5, 4.4, 1.2, 'stone', 0.15);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
    addStatic('glyph', place(new THREE.TorusGeometry(0.45, 0.09, 4, 12), V(-7.4 + i * 1.35 + Math.sin(0.15) * 0, 1.3 + j * 1.6, -32.35), [0, 0.15, 0]));

  // ---------- the giant head ----------
  {
    const hx = 17, hz = -40;
    box(hx, 2, hz, 9, 4, 7, 'stoneDark');
    box(hx, 10, hz, 7.4, 12, 6.4);
    box(hx, 13.6, hz + 3.0, 7.8, 1.6, 1.6);           // brow
    box(hx, 16.4, hz, 7.0, 1.2, 6.0, 'stone', 0, true); // crown
    box(hx - 4.2, 10, hz, 1.2, 4.5, 2.4);             // ears
    box(hx + 4.2, 10, hz, 1.2, 4.5, 2.4);
    addStatic('stone', place(new THREE.BoxGeometry(1.8, 4.6, 2.2), V(hx, 10.2, hz + 3.6), [-0.25, 0, 0])); // nose
    addStatic('stoneDark', place(new THREE.BoxGeometry(2.2, 0.8, 1.4), V(hx - 1.6, 12.2, hz + 3.0)));       // eye sockets
    addStatic('stoneDark', place(new THREE.BoxGeometry(2.2, 0.8, 1.4), V(hx + 1.6, 12.2, hz + 3.0)));
    addStatic('stone', place(new THREE.BoxGeometry(4.6, 0.7, 1.3), V(hx, 7.2, hz + 3.2)));                  // lips
    addStatic('stone', place(new THREE.BoxGeometry(4.0, 0.6, 1.1), V(hx, 6.3, hz + 3.1)));
    addStatic('stoneDark', place(new THREE.BoxGeometry(6.6, 0.4, 0.6), V(hx, 5.0, hz + 3.0)));
    addStatic('moss', place(new THREE.BoxGeometry(7.6, 0.5, 6.6), V(hx, 17.05, hz)));
    for (let i = 0; i < 24; i++) { const len = rr(1, 6); addStatic('moss', place(new THREE.BoxGeometry(rr(0.2, 0.45), len, 0.25), V(hx + rr(-3.6, 3.6), 16.8 - len / 2, hz + (R() < 0.7 ? 3.25 : -3.25)))); }
  }

  // steps & platforms to play on
  box(-9, 1, -26, 3, 2, 3, 'stone', 0.3);
  box(-13, 2, -29, 3, 4, 3, 'stone', 0.1);
  box(-17.5, 3.5, -33, 3, 7, 3);
  box(27, 1.2, -18, 6, 2.4, 2.2, 'stone', 0.6);     // fallen lintel
  box(29, 3.5, -21, 2, 7, 2, 'stone', 0.6);
  // dais in the clearing
  addStatic('stone', place(new THREE.CylinderGeometry(4.2, 4.6, 1.6, 12), V(-22, 0.8 + height(-22, -6) - 0.2, -6)));
  addStatic('moss', place(new THREE.CylinderGeometry(4.25, 4.25, 0.15, 12), V(-22, 1.62 + height(-22, -6) - 0.2, -6)));
  colliders.push({ type: 'cyl', x: -22, z: -6, r: 4.3, y0: -2, y1: 1.6 + height(-22, -6) - 0.2 });
  box(-22, height(-22, -6) + 3.6, -6, 1.2, 4.4, 1.2, 'stoneDark');

  // ---------- big trees ----------
  const canopy = [];   // {pos, s, col}
  const trees = [[-40, -12, 1.7, 25], [40, -24, 1.5, 22], [-32, 28, 1.8, 26], [35, 31, 1.6, 23], [-50, 8, 1.4, 21], [50, 6, 1.5, 22], [2, 46, 1.7, 24], [-14, 30, 1.2, 19], [22, 12, 1.25, 20]];
  const leafCols = [0x4f9a34, 0x6bb33c, 0x8cc63f, 0x3e8530, 0xa7cf45];
  for (const [x, z, r, h] of trees) {
    const y0 = height(x, z) - 0.5;
    addStatic('bark', place(new THREE.CylinderGeometry(r * 0.7, r * 1.15, h, 9, 3), V(x, y0 + h / 2, z)));
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2 + R();
      addStatic('barkDark', place(new THREE.BoxGeometry(0.5, 3.2, r * 2.2), V(x + Math.cos(a) * r * 1.1, y0 + 1.2, z + Math.sin(a) * r * 1.1), [0.0, -a + Math.PI / 2, 0.35]));
    }
    colliders.push({ type: 'cyl', x, z, r: r * 1.0, y0: y0 - 1, y1: y0 + h + 2.4, tree: true });
    // land on top of the crown (one-way: you pass through from below and the side)
    colliders.push({ type: 'cyl', x, z, r: 5.2, y0: y0 + h + 0.4, y1: y0 + h + 2.4, oneway: true });
    // branches with hanging vines
    const nb = 3;
    for (let b = 0; b < nb; b++) {
      const a = b / nb * Math.PI * 2 + R() * 1.5, by = y0 + h * rr(0.55, 0.78), L = rr(7, 10);
      const dir = V(Math.cos(a), 0.28, Math.sin(a)).normalize();
      const mid = V(x, by, z).addScaledVector(dir, L / 2 + r * 0.5);
      const g = new THREE.CylinderGeometry(0.28, 0.55, L, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)));
      g.translate(mid.x, mid.y, mid.z);
      addStatic('bark', g);
      const end = V(x, by, z).addScaledVector(dir, L + r * 0.4);
      // walkable branch: a row of one-way footholds along the limb, plus the leafy clump at its end
      for (let sI = r * 0.9; sI < L + r * 0.4; sI += 0.7) {
        const f = sI / (L + r * 0.5), rad = 0.55 + (0.28 - 0.55) * f, q = V(x, by, z).addScaledVector(dir, sI);
        colliders.push({ type: 'cyl', x: q.x, z: q.z, r: 0.75, y0: q.y - 1, y1: q.y + rad * 0.85, oneway: true });
      }
      colliders.push({ type: 'cyl', x: end.x, z: end.z, r: 2.6, y0: end.y, y1: end.y + 2.1, oneway: true });
      for (let c = 0; c < 4; c++) canopy.push({ pos: end.clone().add(V(rr(-2.5, 2.5), rr(0, 2.5), rr(-2.5, 2.5))), s: rr(2.2, 3.4), col: leafCols[Math.floor(R() * 5)] });
      // vine anchor along the branch
      const ap = V(x, by, z).addScaledVector(dir, L * 0.8 + r * 0.4); ap.y -= 0.3;
      anchors.push({ p: ap, len: Math.min(rr(7, 10), ap.y - height(ap.x, ap.z) - 2.2) });
    }
    for (let c = 0; c < 9; c++) canopy.push({ pos: V(x + rr(-5, 5), y0 + h + rr(-2, 3), z + rr(-5, 5)), s: rr(3, 5), col: leafCols[Math.floor(R() * 5)] });
  }
  // vines also hang from the aqueduct arches
  for (let i = 0; i < 4; i++) anchors.push({ p: V(-33.5 + i * 9, 12.2, AZ + 1.6), len: 7 });
  anchors.push({ p: V(-28.5, 24.4, AZ + 1.8), len: 9 });

  // vine meshes
  const vineGeo = [];
  for (const a of anchors) {
    const g = new THREE.CylinderGeometry(0.06, 0.05, a.len, 5); g.translate(a.p.x, a.p.y - a.len / 2, a.p.z);
    vineGeo.push(g);
    for (let k = 0; k < 5; k++) {
      const s = spike(0.35, 0.12); s.rotateZ(rr(-2, -1)); s.rotateY(rr(0, 6.28));
      s.translate(a.p.x, a.p.y - rr(0.5, a.len), a.p.z); vineGeo.push(tint(s, 0x6aa838));
    }
  }
  const vineMesh = new THREE.Mesh(merge(vineGeo.map((g) => g.attributes.color ? g : tint(g, 0x557d2a))), MAT.leaf);
  addOutlineNormals(vineMesh.geometry); vineMesh.add(new THREE.Mesh(vineMesh.geometry, OLs));
  scene.add(vineMesh);

  // ---------- cuttables ----------
  const addCut = (geos, kind, anchored = true, coll = null) => {
    const solid = joinSolids(geos.map(([g, id]) => solidFromGeometry(g, id)));
    if (coll) colliders.push(coll);
    cutSpecs.push({ solid, kind, anchored, collider: coll });
  };
  const bambooAt = (x, z, h) => {
    const y = height(x, z) - 0.2, r = rr(0.1, 0.14), lean = [rr(-0.08, 0.08), 0, rr(-0.08, 0.08)];
    const parts = [];
    const segs = Math.round(h / 1.2);
    const stem = new THREE.CylinderGeometry(r, r * 1.08, h, 7, segs, false); stem.translate(0, h / 2, 0);
    // node rings: pinch every segment
    const p = stem.attributes.position;
    for (let i = 0; i < p.count; i++) { const yy = p.getY(i); const f = Math.abs(((yy / (h / segs)) % 1)) < 0.01 ? 1.12 : 1; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
    stem.computeVertexNormals();
    parts.push([place(stem, V(x, y, z), lean), 0]);
    const leaves = [];
    for (let k = 0; k < 7; k++) leaves.push({ d: V(rr(-1, 1), rr(-0.2, 0.6), rr(-1, 1)), len: rr(0.7, 1.2), wid: 0.12, at: V(0, h * rr(0.65, 1), 0), col: [0x7fbf3a, 0x9fd14a, 0x5e9e30][k % 3], flat: 0.15 });
    parts.push([place(spikeCluster(leaves), V(x, y, z), lean), 2]);
    addCut(parts, 'bamboo', true, null);
  };
  const groves = [[-26, 12, 18, 6], [30, 18, 16, 5.5], [-8, -16, 9, 3.5], [44, -6, 10, 4]];
  for (const [gx, gz, n, rad] of groves) for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * rad; bambooAt(gx + Math.cos(a) * d, gz + Math.sin(a) * d, rr(5, 9)); }

  // practice posts in the clearing
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.3, x = Math.cos(a) * 7, z = 6 + Math.sin(a) * 7, y = height(x, z) - 0.2, h = rr(1.8, 2.4);
    const g = new THREE.CylinderGeometry(0.22, 0.25, h, 8, 3); g.translate(x, y + h / 2, z);
    const band = new THREE.CylinderGeometry(0.255, 0.255, 0.12, 8); band.translate(x, y + h * 0.62, z);
    addCut([[g, 0], [band, 2]], 'wood', true, { type: 'cyl', x, z, r: 0.25, y0: y - 1, y1: y + h, cut: true });
  }
  // young trees
  const youngs = [[-12, 14], [14, -8], [-30, -24], [10, 26], [-42, 34], [26, -32], [44, 20], [-6, 30]];
  for (const [x, z] of youngs) {
    const y = height(x, z) - 0.3, h = rr(4.5, 6.5), r = rr(0.22, 0.3);
    const parts = [[place(new THREE.CylinderGeometry(r * 0.7, r, h, 8, 4), V(x, y + h / 2, z)), 0]];
    for (let k = 0; k < 5; k++) {
      const g = new THREE.IcosahedronGeometry(rr(1.0, 1.6), 0);
      parts.push([place(g, V(x + rr(-1.2, 1.2), y + h + rr(-0.6, 0.8), z + rr(-1.2, 1.2))), 3]);
    }
    addCut(parts, 'wood', true, { type: 'cyl', x, z, r: r + 0.05, y0: y - 1, y1: y + h, cut: true });
  }
  // stone pillars + blocks
  const pillars = [[-2, -30], [3, -34], [8, -28], [-28, -28], [34, -10], [-36, -32]];
  for (const [x, z] of pillars) {
    const y = height(x, z) - 0.2, h = rr(3.2, 5);
    addCut([[place(new THREE.CylinderGeometry(0.55, 0.62, h, 8, 3), V(x, y + h / 2, z)), 0], [place(new THREE.CylinderGeometry(0.6, 0.6, 0.25, 8), V(x, y + h + 0.1, z)), 2]],
      'stone', true, { type: 'cyl', x, z, r: 0.62, y0: y - 1, y1: y + h + 0.2, cut: true });
  }
  for (let i = 0; i < 9; i++) {
    const x = rr(-30, 32), z = rr(-34, -20), s = rr(0.9, 1.6), y = height(x, z);
    addCut([[place(new THREE.BoxGeometry(s, s * rr(0.7, 1.1), s), V(x, y + s * 0.4, z), [0, R() * 3, 0]), 0], [place(new THREE.BoxGeometry(s * 1.02, 0.12, s * 1.02), V(x, y + s * 0.4 + s * 0.45, z), [0, R() * 3, 0]), 2]],
      'stone', true, { type: 'box', x, z, hx: s / 2, hz: s / 2, yaw: 0, y0: y - 1, y1: y + s * 0.85, cut: true });
  }
  // fruit
  for (let i = 0; i < 14; i++) {
    const a = R() * 6.28, d = rr(3, 40), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8 + 4, y = height(x, z), rad = rr(0.28, 0.42);
    const g = new THREE.SphereGeometry(rad, 10, 7); g.scale(1, 0.85, 1); g.translate(x, y + rad * 0.8, z);
    const leaf = spike(0.25, 0.08); leaf.rotateZ(-1.0); leaf.translate(x, y + rad * 1.55, z);
    addCut([[g, 0], [leaf, 2]], 'fruit', false, null);
  }
  // luminspore mushrooms
  for (let i = 0; i < 8; i++) {
    const a = R() * 6.28, d = rr(14, 48), x = Math.cos(a) * d, z = Math.sin(a) * d, y = height(x, z) - 0.1, h = rr(1.2, 2.6), rc = rr(0.9, 1.6);
    const st = new THREE.CylinderGeometry(0.18, 0.28, h, 7); st.translate(x, y + h / 2, z);
    const cap = new THREE.SphereGeometry(rc, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.55, 1); cap.translate(x, y + h - 0.05, z);
    const under = new THREE.CircleGeometry(rc, 10); under.rotateX(Math.PI / 2); under.translate(x, y + h - 0.05, z);
    addCut([[st, 0], [cap, 2], [under, 1]], 'mush', true, null);
  }
  // big-leaf plants (cuttable foliage)
  for (let i = 0; i < 40; i++) {
    let x, z; do { x = rr(-58, 58); z = rr(-36, 58); } while (Math.hypot(x, z - 6) < 10 || Math.hypot(x, z) > 60);
    const y = height(x, z) - 0.05, items = [], n = 6 + Math.floor(R() * 4), sc = rr(0.8, 1.5);
    for (let k = 0; k < n; k++) { const a = k / n * 6.28 + R(); items.push({ d: V(Math.cos(a), rr(0.6, 1.5), Math.sin(a)), len: rr(1.2, 2) * sc, wid: rr(0.25, 0.38) * sc, col: [0x4a9a32, 0x67b43a, 0x8cc642, 0x3d8a2e][k % 4], flat: 0.08, twist: a + Math.PI / 2 }); }
    // red flame flower from the art on some
    if (R() < 0.3) for (let k = 0; k < 6; k++) items.push({ d: V(rr(-0.4, 0.4), 1, rr(-0.4, 0.4)), len: rr(0.6, 1.0), wid: 0.12, col: 0xe0402a, at: V(0, 0.3, 0), flat: 0.3 });
    addCut([[place(spikeCluster(items), V(x, y, z)), 0]], 'plant', true, null);
  }

  // ---------- statics: merge per material ----------
  const matFor = { stone: MAT.stone, stoneDark: MAT.stoneDark, moss: MAT.moss, bark: MAT.bark, barkDark: MAT.barkDark, glyph: MAT.glyph };
  for (const key in statics) {
    const g = merge(statics[key]); addOutlineNormals(g);
    const m = new THREE.Mesh(g, matFor[key]); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (key !== 'glyph') m.add(new THREE.Mesh(g, OL));
  }

  // ---------- canopy (instanced) + distant jungle walls ----------
  for (let i = 0; i < 150; i++) {
    const a = R() * Math.PI * 2, d = rr(66, 92), x = Math.cos(a) * d, z = Math.sin(a) * d;
    canopy.push({ pos: V(x, height(x, z) + rr(0, 7), z), s: rr(4, 8), col: leafCols[Math.floor(R() * 5)], far: true });
  }
  for (let i = 0; i < 70; i++) {
    const a = i / 70 * Math.PI * 2 + R() * 0.1, d = rr(82, 120);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    canopy.push({ pos: V(x, height(x, z) + rr(4, 16), z), s: rr(7, 13), col: leafCols[Math.floor(R() * 5)], far: true });
    if (R() < 0.6) canopy.push({ pos: V(x * 1.1, height(x, z) + rr(16, 30), z * 1.1), s: rr(8, 14), col: leafCols[Math.floor(R() * 5)], far: true });
  }
  {
    const g = new THREE.IcosahedronGeometry(1, 1); addOutlineNormals(g);
    const im = new THREE.InstancedMesh(g, MAT.canopy, canopy.length);
    const io = new THREE.InstancedMesh(g, outlineMat(0.05, 0x101a16, 0.02), canopy.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    canopy.forEach((b, i) => {
      q.setFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3));
      m.compose(b.pos, q, V(b.s, b.s * 0.72, b.s)); im.setMatrixAt(i, m); io.setMatrixAt(i, m);
      im.setColorAt(i, c.set(b.col));
    });
    im.castShadow = true; im.receiveShadow = true; scene.add(im); scene.add(io);
  }

  // ---------- decor: grass tufts and ferns (instanced, wind) ----------
  {
    const blade = new THREE.BufferGeometry();
    const bp = [], bc = [];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1, cx = Math.cos(a) * 0.08, cz = Math.sin(a) * 0.08, tx = Math.cos(a) * 0.25, tz = Math.sin(a) * 0.25, w = 0.06;
      bp.push(cx - w * Math.sin(a), 0, cz + w * Math.cos(a), cx + w * Math.sin(a), 0, cz - w * Math.cos(a), tx, 0.55 + k * 0.08, tz);
      bc.push(0.16, 0.36, 0.1, 0.16, 0.36, 0.1, 0.5, 0.72, 0.2);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    blade.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
    blade.computeVertexNormals();
    const nG = quality.low ? 2200 : 4200;
    const gm = toon(0xffffff, { vc: true, side: THREE.DoubleSide, wind: 0.9, grain: 0.15, hatch: false });
    const im = new THREE.InstancedMesh(blade, gm, nG);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    let n = 0;
    for (let i = 0; i < nG * 3 && n < nG; i++) {
      const x = rr(-62, 62), z = rr(-40, 62);
      if (Math.hypot(x, z) > 63) continue;
      if (Math.abs(x + 20) < 21 && Math.abs(z - AZ) < 3.5) continue;
      q.setFromAxisAngle(V(0, 1, 0), R() * 6.28); const s = rr(0.5, 1.15);
      m.compose(V(x, height(x, z) - 0.05, z), q, V(s, s * rr(0.8, 1.4), s)); im.setMatrixAt(n++, m);
    }
    im.count = n; im.receiveShadow = true; scene.add(im);

    const fern = spikeCluster(Array.from({ length: 7 }, (_, k) => ({ d: V(Math.cos(k * 0.9), 0.7, Math.sin(k * 0.9)), len: 0.9, wid: 0.2, col: [0x3f8a2c, 0x5aa636, 0x78b93e][k % 3], flat: 0.1, twist: k * 0.9 + 1.57 })));
    addOutlineNormals(fern);
    const nF = quality.low ? 260 : 480;
    const fm = new THREE.InstancedMesh(fern, MAT.leafW, nF), fo = new THREE.InstancedMesh(fern, OLleaf, nF);
    let f = 0;
    for (let i = 0; i < nF * 4 && f < nF; i++) {
      const x = rr(-64, 64), z = rr(-40, 64);
      if (Math.hypot(x, z) > 66 || Math.hypot(x, z - 6) < 9) continue;
      q.setFromAxisAngle(V(0, 1, 0), R() * 6.28); const s = rr(0.8, 2.0);
      m.compose(V(x, height(x, z) - 0.1, z), q, V(s, s, s)); fm.setMatrixAt(f, m); fo.setMatrixAt(f, m); f++;
    }
    fm.count = f; fm.castShadow = true; fm.receiveShadow = true; scene.add(fm);
  }

  // ---------- backdrop: waterfall cliff ----------
  const waterTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#8fd4f0'; x.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 3 ? '#e9fbff' : '#4fa6d6'; x.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 4, 20 + Math.random() * 60); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  {
    const cx = -6, cz = -78, ch = height(cx, cz);
    const cliff = new THREE.Mesh(place(new THREE.BoxGeometry(70, 50, 10), V(cx, ch + 18, cz - 6)), MAT.stoneDark);
    addOutlineNormals(cliff.geometry); cliff.add(new THREE.Mesh(cliff.geometry, OL)); cliff.receiveShadow = true; scene.add(cliff);
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(9, 44), new THREE.MeshBasicMaterial({ map: waterTex }));
    wf.position.set(cx, ch + 20, cz - 0.9); scene.add(wf);
    const wf2 = wf.clone(); wf2.scale.set(0.5, 0.8, 1); wf2.position.set(cx + 16, ch + 24, cz - 0.9); scene.add(wf2);
  }

  // ---------- sky, clouds, signal ----------
  const skyU = { top: { value: new THREE.Color(0x3a7fc4) }, hor: { value: new THREE.Color(0xcbeee6) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vp; void main(){ float h = clamp(vp.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.55)); c = mix(c, hor*0.85, step(vp.y,0.0)); gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
  }));
  sky.renderOrder = -10; scene.add(sky);
  const cloudMat = toon(0xffffff, { grain: 0.1, hatch: false }); cloudMat.fog = false;
  const clouds = new THREE.Group(); scene.add(clouds);
  {
    const g = new THREE.IcosahedronGeometry(1, 1); addOutlineNormals(g);
    const ol = outlineMat(0.04, 0x2a4a6a); ol.fog = false;
    for (let i = 0; i < 16; i++) {
      const a = R() * 6.28, d = rr(380, 600), cg = new THREE.Group();
      cg.position.set(Math.cos(a) * d, rr(90, 200), Math.sin(a) * d);
      for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(g, cloudMat); m.scale.set(rr(18, 34), rr(10, 16), rr(14, 24)); m.position.set(rr(-40, 40), rr(-4, 8), rr(-14, 14)); m.add(new THREE.Mesh(g, ol)); cg.add(m); }
      cg.lookAt(0, cg.position.y, 0); clouds.add(cg);
    }
  }
  const signal = new THREE.Group(); signal.position.set(150, 0, -520); scene.add(signal);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1400, 8, 1, true), beamMat); beam.position.y = 300; signal.add(beam);
  const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1400, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); beamCore.position.y = 300; signal.add(beamCore);
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const rm = new THREE.Mesh(new THREE.RingGeometry(40 + i * 34, 46 + i * 34, 48), new THREE.MeshBasicMaterial({ color: 0xc45ce8, transparent: true, opacity: 0.35 - i * 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    rm.rotation.x = -Math.PI / 2; rm.position.y = 330 + i * 6; signal.add(rm); rings.push(rm);
  }

  // ---------- distant creatures ----------
  const creatures = new THREE.Group(); scene.add(creatures);
  const pteros = [];
  {
    const wm = toon(0xd98a5a, { grain: 0.1, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group();
      const bodyG = new THREE.ConeGeometry(0.35, 3, 5); bodyG.rotateX(Math.PI / 2);
      p.add(new THREE.Mesh(bodyG, wm));
      const wl = new THREE.Group(), wr = new THREE.Group();
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.6, 0, 0, -0.8, 4.5, 0, -0.6], 3)); wg.computeVertexNormals();
      const wgo = wg.clone(); wgo.scale(-1, 1, 1);
      wl.add(new THREE.Mesh(wg, wm)); wr.add(new THREE.Mesh(wgo, wm)); p.add(wl, wr);
      p.userData = { wl, wr, a: R() * 6.28, r: rr(50, 90), y: rr(34, 60), sp: rr(0.08, 0.14) * (R() < 0.5 ? -1 : 1) };
      creatures.add(p); pteros.push(p);
    }
  }
  // a sauropod grazing beyond the treeline
  {
    const sm = toon(0x9c86b8, { grain: 0.3 });
    const s = new THREE.Group(); const parts = [];
    const add = (g, p, r = [0, 0, 0]) => parts.push(place(g, p, r));
    add(new THREE.SphereGeometry(4, 12, 8).scale(1.6, 1, 1), V(0, 7, 0));
    add(new THREE.CylinderGeometry(0.9, 1.8, 14, 8), V(8.5, 14, 0), [0, 0, -0.7]);
    add(new THREE.SphereGeometry(1.2, 8, 6).scale(1.6, 0.9, 1), V(13.5, 19.5, 0));
    add(new THREE.CylinderGeometry(1.6, 0.25, 16, 8), V(-12, 5, 0), [0, 0, -1.25]);
    for (const [lx, lz] of [[3.5, 2], [3.5, -2], [-3.5, 2], [-3.5, -2]]) add(new THREE.CylinderGeometry(1, 1.1, 6, 8), V(lx, 3, lz));
    const g = merge(parts); addOutlineNormals(g);
    const m = new THREE.Mesh(g, sm); m.add(new THREE.Mesh(g, outlineMat(0.12))); s.add(m);
    s.position.set(-70, height(-70, -70) - 1, -70); s.rotation.y = 0.8; s.scale.setScalar(1.3);
    creatures.add(s); s.userData.saur = true;
  }

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xa8ccff, 0x3d5a2c, 1.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1cf, 3.4);
  sun.castShadow = true;
  const sm = quality.low ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun); scene.add(sun.target);
  scene.fog = new THREE.Fog(0x9fcdc6, 40, 230);

  // ---------- moods ----------
  const MOODS = {
    terrae: { label: 'TERRÆ DAY', top: 0x2f72b8, hor: 0xbfe4dc, fog: 0x8fbfc0, fn: 30, ff: 210, sun: 0xfff0c8, si: 3.3, sd: [0.5, 0.9, 0.25], hs: 0xa6c6f2, hg: 0x6a5a3a, hi: 1.35, beam: 0.85, ring: 0.35, cloud: 0xffffff, ol: 0x101a16, ink: 1.0 },
    signal: { label: 'THE SIGNAL', top: 0x3c1d78, hor: 0xf3a6d8, fog: 0xa98cc8, fn: 30, ff: 200, sun: 0xffd8f0, si: 2.8, sd: [0.6, 0.7, -0.5], hs: 0xc8a0ff, hg: 0x2c3a4a, hi: 1.6, beam: 1.0, ring: 0.6, cloud: 0xffd8f4, ol: 0x14102a, ink: 1.0 },
    primordial: { label: 'PRIMORDIAL', top: 0x2a0a26, hor: 0xff5a22, fog: 0x8c3226, fn: 32, ff: 185, sun: 0xffb478, si: 4.4, sd: [-0.55, 0.6, -0.45], hs: 0xe07a8a, hg: 0x4a2448, hi: 1.75, beam: 1.0, ring: 0.5, cloud: 0x5a2030, ol: 0x0a0306, ink: 1.6 },
  };
  let moodName = 'terrae';
  const sunDir = V(0.45, 1, 0.3).normalize();
  function setMood(name) {
    const M = MOODS[name]; moodName = name;
    skyU.top.value.set(M.top); skyU.hor.value.set(M.hor);
    scene.fog.color.set(M.fog); scene.fog.near = M.fn; scene.fog.far = M.ff;
    sun.color.set(M.sun); sun.intensity = M.si; sunDir.set(...M.sd).normalize();
    hemi.color.set(M.hs); hemi.groundColor.set(M.hg); hemi.intensity = M.hi;
    beamMat.opacity = M.beam; rings.forEach((r, i) => r.material.opacity = M.ring - i * 0.06);
    cloudMat.color.set(M.cloud);
    U.uSunK.value = M.si / Math.PI;
    return M;
  }
  setMood('terrae');

  function update(dt, t, focus) {
    waterTex.offset.y -= dt * 1.6;
    sun.position.copy(focus).addScaledVector(sunDir, 90);
    sun.target.position.copy(focus);
    rings.forEach((r, i) => { r.rotation.z += dt * (0.05 + i * 0.03) * (i % 2 ? -1 : 1); });
    clouds.rotation.y += dt * 0.003;
    for (const p of pteros) {
      const u = p.userData; u.a += u.sp * dt;
      p.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * 0.4 + u.r) * 3, Math.sin(u.a) * u.r - 20);
      p.rotation.set(0, -u.a + (u.sp > 0 ? 0 : Math.PI), Math.sin(t) * 0.2);
      const f = Math.sin(t * 3 + u.r) * 0.5; u.wl.rotation.z = f; u.wr.rotation.z = -f;
    }
  }

  for (const c of colliders) c.br = c.type === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
  return { colliders, anchors, cutSpecs, update, setMood, MOODS, get mood() { return moodName; }, sun, hemi, sky, signal };
}
