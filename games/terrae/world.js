// TERRÆ — the jungle test room.
import { THREE, toon, outlineMat, addOutlineNormals, merge, tint, rng, smooth, clamp, lerp, U } from './lib.js';
import { solidFromGeometry, joinSolids } from './cut.js';
import { blade, plantGeo, clumpGeo, foliageMat, trunkGeo, branchGeo, archGeo, skyDome, waterfallMat, shaftMat, leafMat } from './flora.js';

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
  ground: toon(0xffffff, { vc: true, kind: 'ground' }),
  stone: toon(0xb9b08f, { kind: 'stone' }),
  stoneDark: toon(0x9a937a, { kind: 'stone' }),
  stoneCap: toon(0xe6dcb8),
  moss: toon(0x8fa62e),
  bark: toon(0x9a6238, { kind: 'bark' }),
  wood: toon(0xf3dca0),
  leaf: leafMat(0), leafW: leafMat(0.35),
  bamboo: toon(0xb5c84a), bambooCap: toon(0xf1f0c0),
  fruit: toon(0xf28a2a), flesh: toon(0xffd860, { emissive: 0x2a1400 }),
  mushStem: toon(0xeee0c4), mushCap: toon(0xb48ae0, { emissive: 0x1a0830 }), mushIn: toon(0xf8ecff, { emissive: 0x2a1a40 }),
  glyph: toon(0x5e5a4c),
};
const OL = outlineMat(0.04);
const OLs = outlineMat(0.03);

// Kinds of cuttable things: material list, which ids are closed volumes, cap material id.
export const KINDS = {
  bamboo: { mats: [MAT.bamboo, MAT.bambooCap, MAT.leafW], solid: [1, 1, 0], cap: 1, ol: 0.025, sfx: 'wood' },
  wood: { mats: [MAT.bark, MAT.wood, MAT.leaf, MAT.leaf], solid: [1, 1, 0, 0], cap: 1, ol: 0.03, sfx: 'wood' },
  stone: { mats: [MAT.stone, MAT.stoneCap, MAT.moss], solid: [1, 1, 1], cap: 1, ol: 0.04, sfx: 'stone' },
  fruit: { mats: [MAT.fruit, MAT.flesh, MAT.leaf], solid: [1, 1, 0], cap: 1, ol: 0.025, sfx: 'juice' },
  mush: { mats: [MAT.mushStem, MAT.mushIn, MAT.mushCap], solid: [1, 1, 1], cap: 1, ol: 0.03, sfx: 'juice' },
  demon: { mats: [toon(0xffffff, { vc: true, kind: 'char' }), toon(0x5a1a62, { emissive: 0x2a0030, kind: 'char' })], solid: [1, 1], cap: 1, ol: 0.014, sfx: 'juice' },
  plant: { mats: [MAT.leaf, MAT.leaf], solid: [0, 0], cap: 1, ol: 0, sfx: 'leaf' },
};

// leaf-material colour for a plain solid: across, along, hue
function tintLeaf(g, a, l, h) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = a; c[i * 3 + 1] = l; c[i * 3 + 2] = h; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function place(g, pos, rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])), V(scl[0], scl[1], scl[2]));
  g.applyMatrix4(m); return g;
}

export function buildWorld(scene, quality, models) {
  const RV = rng(77), rv = (a, b) => a + RV() * (b - a);   // looks only: never moves a collider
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
    const cG = new THREE.Color(0x86a044), cG2 = new THREE.Color(0xb9bd58), cD = new THREE.Color(0xf0dc98), cR = new THREE.Color(0x5a8a50), cM = new THREE.Color(0x5f8a48), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i); const y = height(x, z); p.setY(i, y);
      const n = Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) * 0.5 + 0.5;
      c.copy(cG).lerp(cG2, n * 0.7);
      const path = Math.max(1 - Math.abs(x + Math.sin(z * 0.12) * 3) / 5.5, 0) * 1.5 * smooth(34, 14, z) * smooth(-42, -30, z);
      const clearing = smooth(15, 5, Math.hypot(x, z - 6));
      c.lerp(cD, clamp(path + clearing * 0.85, 0, 0.92));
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
  colliders.push({ type: 'box', x: -20, z: AZ, hx: 20, hz: 2.3, yaw: 0, y0: 14, y1: 17.2 }); 
  addStatic('stone', archGeo({ bays: 4, bay: 9, pier: 3.2, y0: 8.6, top: 17.2, depth: 4.5 }).translate(-20, 0, AZ));
  box(-20, 17.6, AZ, 41, 0.8, 5.2, 'stoneDark');
  // second, broken tier
  for (let i = 0; i < 3; i++) box(-34 + i * 11, 21.5, AZ, 3, 7, 3.6);
  colliders.push({ type: 'box', x: -28.5, z: AZ, hx: 7, hz: 1.9, yaw: 0, y0: 24.5, y1: 26.3 });
  addStatic('stone', archGeo({ bays: 1, bay: 11, pier: 3, y0: 19.6, top: 26.3, depth: 3.7 }).translate(-28.5, 0, AZ));
  // hanging moss and creepers
  const hang = [];
  const curtain = (x, y, z, w, len, nz) => { for (let k = 0; k < Math.ceil(w * 5); k++) { const L = len * rv(0.35, 1); hang.push(blade({ L, w: rv(0.12, 0.26), elev: -1.45, droop: 0.1, yaw: nz > 0 ? rv(-0.5, 0.5) : Math.PI + rv(-0.5, 0.5), hue: rv(0.05, 0.5), segs: 3 }).translate(x + rv(-w / 2, w / 2), y, z + nz * rv(0, 0.12))); } };
  for (let i = 0; i < 26; i++) { const side = RV() < 0.75 ? 1 : -1; curtain(rv(-40, 0), 18.05, AZ + side * 2.62, rv(0.5, 1.6), rv(1, 4.6), side); }
  for (let i = 0; i < 14; i++) curtain(-38 + Math.floor(RV() * 5) * 9 + rv(-1.2, 1.2), rv(7, 14), AZ + 2.25, rv(0.4, 1), rv(1, 4), 1);
  // glyph slab
  box(-6, 2.2, -33, 5, 4.4, 1.2, 'stone', 0.15);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
    addStatic('glyph', place(new THREE.TorusGeometry(0.45, 0.09, 4, 12), V(-7.4 + i * 1.35 + Math.sin(0.15) * 0, 1.3 + j * 1.6, -32.35), [0, 0.15, 0]));

  // ---------- the great stone face ----------
  {
    const hx = 17, hz = -40, C = (cx, cy, cz, sx, sy, sz) => colliders.push({ type: 'box', x: cx, z: cz, hx: sx / 2, hz: sz / 2, yaw: 0, y0: cy - sy / 2, y1: cy + sy / 2 });
    C(hx, 2, hz, 8.6, 4, 6.8); C(hx, 10, hz, 7.4, 12, 6.4); C(hx, 13.6, hz + 3.0, 7, 1.6, 1.4); C(hx, 16.2, hz, 6.6, 1.6, 5.6); C(hx - 4.1, 10.6, hz - 0.5, 0.9, 5, 2.2); C(hx + 4.1, 10.6, hz - 0.5, 0.9, 5, 2.2);
    const g = models.face.prims[0].G.clone().translate(hx, 0, hz); const m = new THREE.Mesh(g, toon(0xffffff, { vc: true, kind: 'stone' })); m.castShadow = m.receiveShadow = true; m.add(new THREE.Mesh(g, OL)); scene.add(m);
    for (let i = 0; i < 13; i++) { const a = rv(-1, 1); curtain(hx + a * 3.2, 16.9 - a * a * 1.2, hz + 1.9 - a * a * 0.6, 0.8, rv(1.2, i % 3 ? 3 : 7), 1); }
    for (let i = 0; i < 6; i++) curtain(hx + rv(-3, 3), 16.6, hz - 3.1, 0.9, rv(2, 7), -1);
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
    addStatic('bark', trunkGeo(r, h + 1.5, RV).translate(x, y0, z));
    colliders.push({ type: 'cyl', x, z, r: r * 1.0, y0: y0 - 1, y1: y0 + h + 2.4, tree: true });
    // land on top of the crown (one-way: you pass through from below and the side)
    colliders.push({ type: 'cyl', x, z, r: 5.2, y0: y0 + h + 0.4, y1: y0 + h + 2.4, oneway: true });
    // branches with hanging vines
    const nb = 3;
    for (let b = 0; b < nb; b++) {
      const a = b / nb * Math.PI * 2 + R() * 1.5, by = y0 + h * rr(0.55, 0.78), L = rr(7, 10);
      const dir = V(Math.cos(a), 0.28, Math.sin(a)).normalize();
      addStatic('bark', branchGeo(V(x, by, z).addScaledVector(dir, -r * 0.2), dir, L + r * 0.6, 0.62, 0.24, RV));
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
    for (let c = 0; c < 9; c++) canopy.push({ pos: V(x + rr(-5, 5), y0 + h + rr(-2, 1.2), z + rr(-5, 5)), s: rr(3, 4.6), col: leafCols[Math.floor(R() * 5)] });
    for (let c = 0; c < 7; c++) { const a = c / 7 * 6.28; canopy.push({ pos: V(x + Math.cos(a) * 4.4, y0 + h + rv(-1, 0.4), z + Math.sin(a) * 4.4), s: rv(2.6, 3.6), col: 0 }); }
    // aerial roots and creepers down the trunk
    for (let c = 0; c < 5; c++) { const a = RV() * 6.28, rr0 = r * 0.86; hang.push(...plantGeo('creeper', RV, rv(5, h * 0.6)).map((g) => g.rotateY(-a + Math.PI / 2).translate(x + Math.cos(a) * rr0, y0 + h * rv(0.6, 0.85), z + Math.sin(a) * rr0))); }
  }
  // vines also hang from the aqueduct arches
  for (let i = 0; i < 4; i++) anchors.push({ p: V(-33.5 + i * 9, 12.2, AZ + 1.6), len: 7 });
  anchors.push({ p: V(-28.5, 24.4, AZ + 1.8), len: 9 });

  // vine meshes
  for (const a of anchors) {
    const g = tint(new THREE.CylinderGeometry(0.055, 0.045, a.len, 5).translate(a.p.x, a.p.y - a.len / 2, a.p.z), 0x7f0d40); hang.push(tintLeaf(g, 0.75, 0.5, 0.35));
    for (let k = 0; k < a.len * 1.6; k++) hang.push(blade({ L: rv(0.3, 0.55), w: rv(0.18, 0.28), elev: rv(-0.9, -0.1), droop: 0.6, yaw: RV() * 6.28, hue: rv(0.2, 0.6), segs: 3 }).translate(a.p.x, a.p.y - rv(0.2, a.len), a.p.z));
  }
  { const m = new THREE.Mesh(merge(hang), MAT.leaf); m.castShadow = true; m.receiveShadow = true; scene.add(m); }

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
    const leaves = []; for (let k = 0; k < 7; k++) { rr(0, 1); rr(0, 1); rr(0, 1); rr(0, 1); rr(0, 1); }
    for (let k = 0; k < 6; k++) { const at = h * rv(0.5, 1), yaw = RV() * 6.28; for (let q = 0; q < 3; q++) leaves.push(blade({ L: rv(0.7, 1.25), w: 0.15, elev: rv(-0.2, 0.7), droop: 1.1, yaw: yaw + (q - 1) * 0.5, hue: rv(0.2, 0.7), segs: 3 }).translate(0, at, 0)); }
    parts.push([place(merge(leaves), V(x, y, z), lean), 2]);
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
      const cr = rr(1.0, 1.6), cx = x + rr(-1.2, 1.2), cy = y + h + rr(-0.6, 0.8), cz = z + rr(-1.2, 1.2), L = [];
      for (let q = 0; q < 34; q++) { const u = rv(-0.35, 1), a = q * 2.4, s = Math.sqrt(1 - u * u); L.push(blade({ L: rv(0.7, 1.1), w: rv(0.2, 0.28), shape: 1, elev: rv(-0.5, 0.3), droop: 0.7, yaw: Math.PI / 2 - a, hue: 0.22 + 0.5 * (u * 0.5 + 0.5) + rv(-0.05, 0.05), segs: 3 }).translate(Math.cos(a) * s * cr * 0.75, u * cr * 0.62, Math.sin(a) * s * cr * 0.75)); }
      parts.push([place(merge(L), V(cx, cy, cz)), 3]);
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
    const leaf = merge([blade({ L: 0.34, w: 0.2, elev: 0.5, droop: 1, yaw: 1, hue: 0.4, segs: 3 }), blade({ L: 0.3, w: 0.18, elev: 0.5, droop: 1, yaw: 3.4, hue: 0.4, segs: 3 })]); leaf.translate(x, y + rad * 1.5, z);
    addCut([[g, 0], [leaf, 2]], 'fruit', false, null);
  }
  // luminspore mushrooms
  for (let i = 0; i < 8; i++) {
    const a = R() * 6.28, d = rr(14, 48), x = Math.cos(a) * d, z = Math.sin(a) * d, y = height(x, z) - 0.1, h = rr(1.2, 2.6), rc = rr(0.9, 1.6);
    const st = new THREE.CylinderGeometry(0.18, 0.28, h, 7); st.translate(x, y + h / 2, z);
    const cap = new THREE.SphereGeometry(rc, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.55, 1); cap.translate(x, y + h - 0.05, z);
    const under = new THREE.CircleGeometry(rc, 10); under.rotateX(Math.PI / 2); under.translate(x, y + h - 0.05, z);
    const spots = []; for (let k = 0; k < 8; k++) { const pa = k * 2.4, ph = 0.25 + (k % 4) * 0.3, q = new THREE.SphereGeometry(rc * rv(0.1, 0.17), 7, 5); q.scale(1, 0.45, 1); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(Math.sin(ph) * Math.cos(pa), Math.cos(ph) / 0.55, Math.sin(ph) * Math.sin(pa)).normalize())); q.translate(x + Math.sin(ph) * Math.cos(pa) * rc, y + h - 0.05 + Math.cos(ph) * rc * 0.55, z + Math.sin(ph) * Math.sin(pa) * rc); spots.push([q, 1]); }
    addCut([[st, 0], [cap, 2], [under, 1], ...spots], 'mush', true, null);
  }
  // big-leaf plants (cuttable foliage)
  for (let i = 0; i < (quality.low ? 56 : 84); i++) {
    let x, z; do { x = rr(-58, 58); z = rr(-36, 58); } while (Math.hypot(x, z - 6) < 10 || Math.hypot(x, z) > 60);
    const y = height(x, z) - 0.05, sc = rr(0.9, 1.5), kind = ['banana', 'agave', 'fern', 'flame'][i % 4];
    addCut([[place(merge(plantGeo(kind, RV, sc)), V(x, y, z)), 0]], 'plant', true, null);
  }

  // ---------- statics: merge per material ----------
  const matFor = { stone: MAT.stone, stoneDark: MAT.stoneDark, moss: MAT.moss, bark: MAT.bark, glyph: MAT.glyph };
  for (const key in statics) {
    const g = merge(statics[key]); addOutlineNormals(g);
    const m = new THREE.Mesh(g, matFor[key]); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (key !== 'glyph') m.add(new THREE.Mesh(g, OL));
  }

  // ---------- canopy (instanced) + distant jungle walls ----------
  for (let i = 0; i < 210; i++) {   // the jungle wall: rising banks of foliage
    const a = RV() * Math.PI * 2, d = rv(65, 90), x = Math.cos(a) * d, z = Math.sin(a) * d;
    canopy.push({ pos: V(x, height(x, z) + rv(0, 6), z), s: rv(3.6, 6.5), far: 1 });
  }
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * Math.PI * 2 + RV() * 0.1, d = rv(88, 122), x = Math.cos(a) * d, z = Math.sin(a) * d;
    canopy.push({ pos: V(x, height(x, z) + rv(2, 12), z), s: rv(7, 12), far: 1 });
  }
  // understory: banks of bushes between the clearings and up the slopes
  { const open = (x, z, r) => { if (Math.abs(x + Math.sin(z * 0.12) * 3) < 4.5 && z > -40 && z < 36) return false; if (Math.hypot(x, z - 6) < 15) return false; for (const c of colliders) { if (c.oneway || c.tree || c.y1 < height(x, z) + 0.2) continue; const q = c.type === 'cyl' ? c.r : Math.max(c.hx, c.hz); if (Math.hypot(x - c.x, z - c.z) < Math.min(q, 6) + r) return false; } return true; };
    const n0 = quality.low ? 120 : 190; for (let i = 0, k = 0; k < n0 && i < 3000; i++) { const a = RV() * 6.28, d = 14 + 50 * Math.pow(RV(), 0.6), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.sin(x * 0.16 + 2) + Math.sin(z * 0.14 - x * 0.05) + d * 0.022 < 0.75) continue; const s = rv(0.8, 1.5) * lerp(0.8, 1.5, d / 64); if (!open(x, z, s) || (z < -37 && x > -44 && x < 24)) continue; k++; canopy.push({ pos: V(x, height(x, z) + s * 0.12, z), s, bush: 1 }); }
    for (let i = 0; i < (quality.low ? 150 : 240); i++) { const a = RV() * 6.28, d = rv(62, 84), x = Math.cos(a) * d, z = Math.sin(a) * d; canopy.push({ pos: V(x, height(x, z) + 0.6, z), s: rv(2.2, 4), far: 1 }); }
    for (const [x, z] of [[-58, -52], [58, 44], [50, 56]]) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; canopy.push({ pos: V(x + Math.cos(a) * 6 * rv(0.8, 1.3), height(x, z) + rv(0.5, 2.5), z + Math.sin(a) * 6 * rv(0.8, 1.3)), s: rv(3, 4.6), far: 1 }); } }
  {
    const near = canopy.filter((c) => !c.far && !c.bush), bush = canopy.filter((c) => c.bush), far = canopy.filter((c) => c.far), fm = foliageMat();
    for (const [L, n, sz] of [[near, 34, 0.98], [bush, 24, 0.95], [far, quality.low ? 62 : 86, 0.6]]) {
      const im = new THREE.InstancedMesh(clumpGeo(n, sz), fm, L.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      L.forEach((b, i) => { q.setFromAxisAngle(V(0, 1, 0), RV() * 6.28); m.compose(b.pos, q, V(b.s, b.s * 0.7, b.s)); im.setMatrixAt(i, m); const w = RV(), k = rv(0.8, 1.05); im.setColorAt(i, c.setRGB(k * (w < 0.3 ? 1.16 : w > 0.75 ? 0.82 : 1), k, k * (w > 0.75 ? 1.15 : 0.95))); });
      im.castShadow = L !== far; im.receiveShadow = false; im.frustumCulled = false; scene.add(im);
    }
  }
  // tall palms and leaning trunks against the sky
  { const bk = [], lf = [];
    for (let i = 0; i < 16; i++) { const a = RV() * 6.28, d = rv(66, 80), x = Math.cos(a) * d, z = Math.sin(a) * d, h = rv(15, 26), y = height(x, z) - 1, dir = V(rv(-0.25, 0.25), 1, rv(-0.25, 0.25)).normalize(); bk.push(branchGeo(V(x, y, z), dir, h, 0.5, 0.3, RV, 0.06)); const t = V(x, y, z).addScaledVector(dir, h); for (const g of plantGeo('palm', RV, rv(4.4, 6))) lf.push(g.translate(t.x, t.y, t.z)); }
    const B = merge(bk); addOutlineNormals(B); const m = new THREE.Mesh(B, MAT.bark); m.add(new THREE.Mesh(B, OL)); scene.add(m); scene.add(new THREE.Mesh(merge(lf), MAT.leaf)); }

  // ---------- decor: grass, ferns, broad leaves (instanced, wind) ----------
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    const scatter = (geo, n, s0, s1, ok, tall = [0.9, 1.2]) => { const im = new THREE.InstancedMesh(geo, MAT.leafW, n); let k = 0; for (let i = 0; i < n * 6 && k < n; i++) { const x = rv(-65, 65), z = rv(-41, 65); if (Math.hypot(x, z) > 66 || !ok(x, z)) continue; if (x > -41 && x < 1 && Math.abs(z - AZ) < 3.5) continue; q.setFromAxisAngle(V(0, 1, 0), RV() * 6.28); const s = rv(s0, s1); m.compose(V(x, height(x, z) - 0.04, z), q, V(s, s * rv(...tall), s)); im.setMatrixAt(k++, m); } im.count = k; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im; };
    const path = (x, z) => Math.abs(x + Math.sin(z * 0.12) * 3) < 2.4 && z < 26 && z > -36, clear = (x, z, r) => Math.hypot(x, z - 6) > r;
    const L = quality.low ? 0.55 : 1, clumpy = (x, z) => Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) + Math.sin(z * 0.27 - x * 0.11) + RV() * 1.8 > 0.3;
    scatter(merge(plantGeo(quality.low ? 'grassLite' : 'grass', RV, 1)), Math.round(5200 * L), 0.8, 1.7, (x, z) => !path(x, z) && clumpy(x, z) && (clear(x, z, 7) || RV() < 0.12));
    scatter(merge(plantGeo('fern', RV, 1)), Math.round(420 * L), 0.7, 1.5, (x, z) => !path(x, z) && clear(x, z, 9.5)).castShadow = !quality.low;
    scatter(merge(plantGeo('banana', RV, 1)), Math.round(190 * L), 0.7, 1.5, (x, z) => !path(x, z) && Math.hypot(x, z) > 30 && clumpy(z, x)).castShadow = true;
    scatter(merge(plantGeo('sprout', RV, 1)), Math.round(420 * L), 0.7, 1.4, (x, z) => clear(x, z, 6));
  }
  // light shafts through the canopy
  const shafts = []; { const sm = shaftMat(); for (const [x, z, w] of [[-14, 6, 3.4], [12, -12, 4.2], [-24, -20, 5], [26, 22, 4], [4, 26, 3], [-34, 14, 4.5], [32, -4, 3.6]]) { const g = new THREE.PlaneGeometry(w, 46); const m1 = new THREE.Mesh(g, sm); m1.position.set(x, 15, z); m1.rotation.set(0, 0, 0.42); m1.renderOrder = 5; scene.add(m1); shafts.push(m1); } }

  // ---------- backdrop: waterfall cliff ----------
  const hangFar = [];
  const waterTex = { offset: { y: 0 } };
  {
    const cx = -6, cz = -78, ch = height(cx, cz), wm = waterfallMat(waterTex);
    const cl = []; for (let i = 0; i < 17; i++) { const w = rv(5, 9), h = rv(34, 52), x = cx - 38 + i * 4.8; cl.push(new THREE.BoxGeometry(w, h, 9 + rv(0, 3), 1, 6, 1).rotateY(rv(-0.2, 0.2)).translate(x, ch - 8 + h / 2, cz - 6.5 - Math.abs(i - 8) * rv(0.1, 0.5))); }
    const g = merge(cl), m = new THREE.Mesh(addOutlineNormals(g), MAT.stoneDark); m.add(new THREE.Mesh(g, OL)); scene.add(m);
    for (const [x, y, w, h] of [[cx, 19, 7, 46], [cx + 11, 22, 3, 38], [cx - 10, 17, 2.4, 40]]) { const wf = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wm); wf.position.set(x, ch + y - 2, cz - 0.2); scene.add(wf); }
    for (let i = 0; i < 26; i++) { const x = cx + rv(-40, 40); if (Math.abs(x - cx) < 4.5) continue; for (let k = 0; k < 5; k++) hangFar.push(blade({ L: rv(4, 12), w: rv(0.8, 1.8), elev: -1.45, droop: 0.1, yaw: rv(-0.4, 0.4), hue: rv(0, 0.5), segs: 3 }).translate(x + rv(-1, 1), ch + rv(16, 34), cz - 0.6)); }
    scene.add(new THREE.Mesh(merge(hangFar), MAT.leaf));
  }

  // ---------- sky, clouds, signal ----------
  const { sky, skyU } = skyDome(RV); scene.add(sky);
  const signal = new THREE.Group(); signal.position.set(150, 0, -520); scene.add(signal);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1400, 8, 1, true), beamMat); beam.position.y = 300; signal.add(beam);
  const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1400, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); beamCore.position.y = 300; signal.add(beamCore);
  // ---------- distant creatures ----------
  const creatures = new THREE.Group(); scene.add(creatures);
  const pteros = [];
  {
    const wm = toon(0xe59a5c, { side: THREE.DoubleSide, kind: 'char' });
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group();
      const bodyG = merge([new THREE.ConeGeometry(0.34, 2.2, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.6), new THREE.ConeGeometry(0.2, 1.7, 5).rotateX(Math.PI / 2).translate(0, 0.32, 2.0), new THREE.ConeGeometry(0.16, 1.2, 4).rotateX(-Math.PI / 2 - 0.3).translate(0, 0.62, 0.75), new THREE.CylinderGeometry(0.15, 0.3, 1.1, 6).rotateX(Math.PI / 2 - 0.35).translate(0, 0.12, 0.8)]); addOutlineNormals(bodyG);
      p.add(new THREE.Mesh(bodyG, wm), new THREE.Mesh(bodyG, OL));
      const wl = new THREE.Group(), wr = new THREE.Group();
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.8, 0, 0, -1.0, 1.9, 0.25, 0.9, 1.9, 0.25, 0.9, 0, 0, -1.0, 2.1, 0.15, -0.5, 1.9, 0.25, 0.9, 2.1, 0.15, -0.5, 5.2, -0.1, -0.7], 3)); wg.computeVertexNormals();
      const wgo = wg.clone(); wgo.scale(-1, 1, 1);
      wl.add(new THREE.Mesh(wg, wm)); wr.add(new THREE.Mesh(wgo, wm)); p.add(wl, wr);
      p.userData = { wl, wr, a: R() * 6.28, r: rr(50, 90), y: rr(34, 60), sp: rr(0.08, 0.14) * (R() < 0.5 ? -1 : 1) };
      creatures.add(p); pteros.push(p);
    }
  }
  // long-necks grazing at the treeline
  const saurs = [];
  for (const [x, z, ry, k] of [[-58, -52, 0.9, 1.1], [58, 44, -2.4, 0.95], [50, 56, -2.0, 0.6]]) { const r = models.rig(models.saur, 0.16); r.root.position.set(x, height(x, z) - 4 * k, z); r.root.rotation.y = ry; r.root.scale.setScalar(k); creatures.add(r.root); saurs.push(r); }

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xa8ccff, 0x3d5a2c, 1.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1cf, 3.4);
  sun.castShadow = true;
  const sm = quality.low && !quality.film ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun); scene.add(sun.target);
  scene.fog = new THREE.Fog(0x9fcdc6, 40, 230);

  // ---------- moods ----------
  const MOODS = {
    terrae: { label: 'TERRÆ DAY', top: 0x3f7fc8, hor: 0xbfe0e6, fog: 0x66a8a4, fn: 26, ff: 150, sun: 0xffffff, si: 3.1, sd: [0.5, 0.9, 0.35], hs: 0xffffff, hg: 0xffffff, hi: 0.2, beam: 0.6, ring: 0.16, cloud: 0xffffff, cloudS: 0xb9c6e8, ol: 0x10170f, lit: [1.02, 1.0, 0.94], shade: [0.42, 0.52, 0.62], cshade: [0.66, 0.6, 0.62], fol: [0xd6d556, 0x5f9f43, 0x1c5650] },
    signal: { label: 'THE SIGNAL', top: 0x4a3aa8, hor: 0xeaa2dc, fog: 0x5a68a8, fn: 22, ff: 170, sun: 0xffffff, si: 3.1, sd: [0.6, 0.75, -0.4], hs: 0xffffff, hg: 0xffffff, hi: 0.2, beam: 1.0, ring: 1.0, cloud: 0xffd9f2, cloudS: 0xa07ad0, ol: 0x120f24, lit: [1.0, 0.92, 0.95], shade: [0.38, 0.4, 0.72], cshade: [0.6, 0.52, 0.8], fol: [0xd8cf5a, 0x4f8f5c, 0x20406e] },
    primordial: { label: 'PRIMORDIAL', top: 0x3a0f2e, hor: 0xff6a2a, fog: 0x8a3428, fn: 22, ff: 160, sun: 0xffffff, si: 3.1, sd: [-0.55, 0.62, 0.42], hs: 0xffffff, hg: 0xffffff, hi: 0.2, beam: 1.0, ring: 0.5, cloud: 0xff9a4a, cloudS: 0x7a2038, ol: 0x0c0307, lit: [1.06, 0.84, 0.68], shade: [0.5, 0.28, 0.44], cshade: [0.62, 0.42, 0.58], fol: [0xe8a83a, 0x7a6a34, 0x3e1a3a] },
  };
  let moodName = 'terrae';
  const sunDir = V(0.45, 1, 0.3).normalize();
  function setMood(name) {
    const M = MOODS[name]; moodName = name;
    skyU.top.value.set(M.top); skyU.hor.value.set(M.hor);
    scene.fog.color.set(M.fog); scene.fog.near = M.fn; scene.fog.far = M.ff;
    sun.color.set(M.sun); sun.intensity = M.si; sunDir.set(...M.sd).normalize();
    hemi.color.set(M.hs); hemi.groundColor.set(M.hg); hemi.intensity = M.hi;
    beamMat.opacity = M.beam; skyU.cloud.value.set(M.cloud); skyU.cloudS.value.set(M.cloudS); U.uLit.value.setRGB(...M.lit); U.uShade.value.setRGB(...M.shade); U.uCharShade.value.setRGB(...M.cshade); U.uInk.value.set(M.ol); M.fol.forEach((c, i) => U['uFol' + i].value.set(c)); skyU.swirl.value = M.ring;
    U.uSunK.value = M.si / Math.PI;
    return M;
  }
  setMood('terrae');

  function update(dt, t, focus) {
    waterTex.offset.y -= dt * 1.6;
    sun.position.copy(focus).addScaledVector(sunDir, 90);
    sun.target.position.copy(focus);
    skyU.drift.value += dt * 0.0006; 
    saurs.forEach((r, i) => { for (let k = 0; k < 5; k++) { r.B['n' + k].rotation.set(Math.sin(t * 0.35 + i * 2 - k * 0.5) * 0.07, Math.sin(t * 0.23 + i - k * 0.4) * 0.09, 0); if (k < 4) r.B['t' + k].rotation.y = Math.sin(t * 0.6 + i - k * 0.6) * 0.1; } });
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
