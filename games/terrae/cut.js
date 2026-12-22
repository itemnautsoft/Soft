// TERRÆ — dynamic plane slicing of triangle "solids".
// A solid is { p: Float32Array (9 floats / tri), n: Float32Array (normals, 9 / tri), m: Uint8Array (material id / tri) }.
import { THREE, addOutlineNormals } from './lib.js';

const norm3 = (a, i) => { const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; };
// `o` holds the smooth outline directions. They travel with the triangles so a cut never has to weld the mesh again.
export function solidFromGeometry(geom, matId = 0) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const tris = g.attributes.position.count / 3;
  const m = new Uint8Array(tris).fill(matId);
  const c = g.attributes.color ? Float32Array.from(g.attributes.color.array) : new Float32Array(tris * 9).fill(1);
  const on = g.attributes.onormal; let o = null; if (on) { o = new Float32Array(tris * 9); for (let i = 0, k = on.itemSize; i < tris * 3; i++) { o[i * 3] = on.array[i * k]; o[i * 3 + 1] = on.array[i * k + 1]; o[i * 3 + 2] = on.array[i * k + 2]; } }
  return { p: Float32Array.from(g.attributes.position.array), n: Float32Array.from(g.attributes.normal.array), c, m, o };
}
function withOutline(s) { // weld once, on first use
  if (s.o) return s.o; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.n, 3)); addOutlineNormals(g);
  const a = g.attributes.onormal.array, o = s.o = new Float32Array(s.p.length); for (let i = 0, k = 0; k < o.length; i += 4) { o[k++] = a[i]; o[k++] = a[i + 1]; o[k++] = a[i + 2]; } return o;
}

export function joinSolids(list) {
  if (list.length === 1) return list[0];
  let t = 0; for (const s of list) t += s.m.length;
  const p = new Float32Array(t * 9), n = new Float32Array(t * 9), c = new Float32Array(t * 9), m = new Uint8Array(t);
  let k = 0;
  for (const s of list) { p.set(s.p, k * 9); n.set(s.n, k * 9); c.set(s.c, k * 9); m.set(s.m, k); k += s.m.length; }
  return { p, n, c, m, o: null };
}

export function transformSolid(s, mat4) {
  const e = mat4.elements, f = new THREE.Matrix3().getNormalMatrix(mat4).elements, src = withOutline(s);
  const L = s.p.length, p = new Float32Array(L), n = new Float32Array(L), o = new Float32Array(L);
  for (let i = 0; i < L; i += 3) {
    const x = s.p[i], y = s.p[i + 1], z = s.p[i + 2];
    p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    for (const [q, r] of [[s.n, n], [src, o]]) { const a = q[i], b = q[i + 1], c = q[i + 2]; r[i] = f[0] * a + f[3] * b + f[6] * c; r[i + 1] = f[1] * a + f[4] * b + f[7] * c; r[i + 2] = f[2] * a + f[5] * b + f[8] * c; norm3(r, i); }
  }
  return { p, n, c: s.c, m: s.m, o };
}

// Split a solid by plane (N·x = d). solidMask[matId] says which materials are closed volumes that get a cap.
// Returns [front, back] or null if the plane misses.
export function splitSolid(s, N, d, solidMask, capMat) {
  const nx = N.x, ny = N.y, nz = N.z, P = s.p, T = s.m.length, O = withOutline(s), side = new Uint8Array(T); let na = 0, nb = 0, nc = 0;
  for (let t = 0, k = 0; t < T; t++, k += 9) {
    const a = P[k] * nx + P[k + 1] * ny + P[k + 2] * nz >= d, b = P[k + 3] * nx + P[k + 4] * ny + P[k + 5] * nz >= d, c = P[k + 6] * nx + P[k + 7] * ny + P[k + 8] * nz >= d;
    if (a && b && c) { side[t] = 1; na++; } else if (a || b || c) { side[t] = 2; nc++; } else nb++;
  }
  if (na + nc === 0 || nb + nc === 0) return null;
  const extra = { A: { p: [], n: [], c: [], o: [], m: [] }, B: { p: [], n: [], c: [], o: [], m: [] } }, A = extra.A, B = extra.B, capPts = [];
  const push = (S, a, b, c, m) => { for (const v of [a, b, c]) { S.p.push(v[0], v[1], v[2]); S.n.push(v[3], v[4], v[5]); S.c.push(v[6], v[7], v[8]); S.o.push(v[9], v[10], v[11]); } S.m.push(m); };
  const pushTri = (S, a, b, c, na1, _b, _c, m) => { const v = (q) => [q[0], q[1], q[2], na1[0], na1[1], na1[2], 1, 1, 1, na1[0], na1[1], na1[2]]; push(S, v(a), v(b), v(c), m); };
  for (let t = 0; t < T; t++) {
    if (side[t] !== 2) continue; const k = t * 9, V3 = [0, 3, 6].map((q) => { const i = k + q; return [P[i], P[i + 1], P[i + 2], s.n[i], s.n[i + 1], s.n[i + 2], s.c[i], s.c[i + 1], s.c[i + 2], O[i], O[i + 1], O[i + 2]]; }), sd = V3.map((v) => v[0] * nx + v[1] * ny + v[2] * nz - d), pa = [], pb = [], inter = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; (sd[i] >= 0 ? pa : pb).push(V3[i]); if ((sd[i] >= 0) !== (sd[j] >= 0)) { const u = sd[i] / (sd[i] - sd[j]), v = V3[i].map((x, q) => x + (V3[j][q] - x) * u); norm3(v, 3); norm3(v, 9); pa.push(v); pb.push(v); inter.push(v); } }
    for (const [poly, S] of [[pa, A], [pb, B]]) for (let i = 1; i + 1 < poly.length; i++) push(S, poly[0], poly[i], poly[i + 1], s.m[t]);
    if (solidMask[s.m[t]] && inter.length === 2) capPts.push(inter[0], inter[1]);
  }

  // Cap: chain the cut edges into closed loops (one per limb the blade went through) and fill each one.
  if (capPts.length >= 6) {
    const u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3(), Nv = new THREE.Vector3(nx, ny, nz); if (Math.abs(nx) > 0.8) u.set(0, 1, 0);
    u.cross(Nv).normalize(); v.crossVectors(Nv, u);
    const ids = new Map(), pts = [], adj = [], Q = (x) => Math.round(x * 5000);
    const id = (q) => { const k = Q(q[0]) + ',' + Q(q[1]) + ',' + Q(q[2]); let i = ids.get(k); if (i === undefined) { i = pts.length; ids.set(k, i); pts.push(q); adj.push([]); } return i; };
    for (let i = 0; i < capPts.length; i += 2) { const a = id(capPts[i]), b = id(capPts[i + 1]); if (a !== b) { adj[a].push(b); adj[b].push(a); } }
    const seen = new Uint8Array(pts.length), nA = [-nx, -ny, -nz], nB = [nx, ny, nz];
    for (let st = 0; st < pts.length; st++) {
      if (seen[st]) continue; const L = [st]; seen[st] = 1;
      for (let c = st; ;) { const n = adj[c].find((k) => !seen[k]); if (n === undefined) break; seen[n] = 1; L.push(n); c = n; }
      if (L.length < 3) continue;
      const P2 = L.map((i) => { const q = pts[i]; return new THREE.Vector2(q[0] * u.x + q[1] * u.y + q[2] * u.z, q[0] * v.x + q[1] * v.y + q[2] * v.z); });
      if (THREE.ShapeUtils.isClockWise(P2)) { P2.reverse(); L.reverse(); }
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P2, [])) { const A1 = pts[L[a]], B1 = pts[L[b]], C1 = pts[L[c]]; pushTri(B, A1, B1, C1, nB, nB, nB, capMat); pushTri(A, A1, C1, B1, nA, nA, nA, capMat); }
    }
  }
  const pack = (S, want, count) => {
    const e = S.m.length, L = (count + e) * 9, r = { p: new Float32Array(L), n: new Float32Array(L), c: new Float32Array(L), o: new Float32Array(L), m: new Uint8Array(count + e) }; let k = 0;
    for (let t = 0; t < T; t++) { if (side[t] !== want) continue; const q = t * 9, w = k * 9; for (let i = 0; i < 9; i++) { r.p[w + i] = P[q + i]; r.n[w + i] = s.n[q + i]; r.c[w + i] = s.c[q + i]; r.o[w + i] = O[q + i]; } r.m[k++] = s.m[t]; }
    r.p.set(S.p, k * 9); r.n.set(S.n, k * 9); r.c.set(S.c, k * 9); r.o.set(S.o, k * 9); r.m.set(S.m, k); return r;
  };
  return [pack(A, 1, na), pack(B, 0, nb)];
}

// Centre a solid on its vertex centroid; returns {solid, center:Vector3, radius}
export function centerSolid(s) {
  let cx = 0, cy = 0, cz = 0; const nv = s.p.length / 3;
  let minx = 1e9, miny = 1e9, minz = 1e9, maxx = -1e9, maxy = -1e9, maxz = -1e9;
  for (let i = 0; i < s.p.length; i += 3) {
    const x = s.p[i], y = s.p[i + 1], z = s.p[i + 2];
    if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; if (z < minz) minz = z; if (z > maxz) maxz = z;
  }
  cx = (minx + maxx) / 2; cy = (miny + maxy) / 2; cz = (minz + maxz) / 2;
  const p = new Float32Array(s.p.length);
  let r = 0;
  for (let i = 0; i < s.p.length; i += 3) {
    p[i] = s.p[i] - cx; p[i + 1] = s.p[i + 1] - cy; p[i + 2] = s.p[i + 2] - cz;
    const l = p[i] * p[i] + p[i + 1] * p[i + 1] + p[i + 2] * p[i + 2]; if (l > r) r = l;
  }
  return { solid: { p, n: s.n, c: s.c, m: s.m, o: s.o }, center: new THREE.Vector3(cx, cy, cz), radius: Math.sqrt(r),
    size: new THREE.Vector3(maxx - minx, maxy - miny, maxz - minz), minY: miny, maxY: maxy };
}

// Build BufferGeometry with one group per material id.
export function geometryFromSolid(s) {
  const T = s.m.length, O = withOutline(s), cnt = new Uint32Array(17); for (let t = 0; t < T; t++) cnt[s.m[t] + 1]++;
  const g = new THREE.BufferGeometry(); for (let i = 0; i < 16; i++) { if (cnt[i + 1]) g.addGroup(cnt[i] * 3, cnt[i + 1] * 3, i); cnt[i + 1] += cnt[i]; }
  const L = T * 9, p = new Float32Array(L), n = new Float32Array(L), c = new Float32Array(L), o = new Float32Array(T * 12);
  for (let t = 0; t < T; t++) { const w = cnt[s.m[t]]++, a = w * 9, b = t * 9; for (let i = 0; i < 9; i++) { p[a + i] = s.p[b + i]; n[a + i] = s.n[b + i]; c[a + i] = s.c[b + i]; } for (let v = 0; v < 3; v++) for (let i = 0; i < 3; i++) o[w * 12 + v * 4 + i] = O[b + v * 3 + i]; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('onormal', new THREE.BufferAttribute(o, 4));
  g.computeBoundingSphere();
  return g;
}

// Extreme points of a solid along 26 directions (for cheap ground contact).
const DIRS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize());
export function hullSamples(s) {
  const out = [];
  const st = 3 * Math.max(1, Math.floor(s.p.length / 9000));
  for (const d of DIRS) {
    let best = -1e9, bi = 0;
    for (let i = 0; i < s.p.length; i += st) {
      const v = s.p[i] * d.x + s.p[i + 1] * d.y + s.p[i + 2] * d.z;
      if (v > best) { best = v; bi = i; }
    }
    const q = new THREE.Vector3(s.p[bi], s.p[bi + 1], s.p[bi + 2]);
    if (!out.some((o) => o.distanceToSquared(q) < 1e-4)) out.push(q);
  }
  return out;
}
