// TERRÆ — dynamic plane slicing of triangle "solids".
// A solid is { p: Float32Array (9 floats / tri), n: Float32Array (normals, 9 / tri), m: Uint8Array (material id / tri) }.
import { THREE, addOutlineNormals } from './lib.js';

export function solidFromGeometry(geom, matId = 0) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const tris = g.attributes.position.count / 3;
  const m = new Uint8Array(tris).fill(matId);
  const c = g.attributes.color ? Float32Array.from(g.attributes.color.array) : new Float32Array(tris * 9).fill(1);
  return { p: Float32Array.from(g.attributes.position.array), n: Float32Array.from(g.attributes.normal.array), c, m };
}

export function joinSolids(list) {
  let t = 0; for (const s of list) t += s.m.length;
  const p = new Float32Array(t * 9), n = new Float32Array(t * 9), c = new Float32Array(t * 9), m = new Uint8Array(t);
  let o = 0;
  for (const s of list) { p.set(s.p, o * 9); n.set(s.n, o * 9); c.set(s.c, o * 9); m.set(s.m, o); o += s.m.length; }
  return { p, n, c, m };
}

export function transformSolid(s, mat4) {
  const nm = new THREE.Matrix3().getNormalMatrix(mat4);
  const e = mat4.elements, f = nm.elements;
  const p = new Float32Array(s.p.length), n = new Float32Array(s.n.length);
  for (let i = 0; i < s.p.length; i += 3) {
    const x = s.p[i], y = s.p[i + 1], z = s.p[i + 2];
    p[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const a = s.n[i], b = s.n[i + 1], c = s.n[i + 2];
    let nx = f[0] * a + f[3] * b + f[6] * c, ny = f[1] * a + f[4] * b + f[7] * c, nz = f[2] * a + f[5] * b + f[8] * c;
    const l = Math.hypot(nx, ny, nz) || 1;
    n[i] = nx / l; n[i + 1] = ny / l; n[i + 2] = nz / l;
  }
  return { p, n, c: s.c, m: s.m };
}

// Split a solid by plane (N·x = d). solidMask[matId] says which materials are closed volumes that get a cap.
// Returns [front, back, capPoints] or null if the plane misses.
export function splitSolid(s, N, d, solidMask, capMat) {
  const A = { p: [], n: [], c: [], m: [] }, B = { p: [], n: [], c: [], m: [] };
  const capPts = [];
  const nx = N.x, ny = N.y, nz = N.z;
  const P = s.p, Nn = s.n, Cc = s.c;
  const vp = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], vn = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], vc = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], sd = [0, 0, 0];
  const WHITE = [1, 1, 1];
  const pushTri = (S, a, b, c, an, bn, cn, m, ac = WHITE, bc = WHITE, cc = WHITE) => {
    S.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    S.n.push(an[0], an[1], an[2], bn[0], bn[1], bn[2], cn[0], cn[1], cn[2]);
    S.c.push(ac[0], ac[1], ac[2], bc[0], bc[1], bc[2], cc[0], cc[1], cc[2]);
    S.m.push(m);
  };
  for (let t = 0; t < s.m.length; t++) {
    const o = t * 9;
    let pos = 0, neg = 0;
    for (let k = 0; k < 3; k++) {
      vp[k][0] = P[o + k * 3]; vp[k][1] = P[o + k * 3 + 1]; vp[k][2] = P[o + k * 3 + 2];
      vn[k][0] = Nn[o + k * 3]; vn[k][1] = Nn[o + k * 3 + 1]; vn[k][2] = Nn[o + k * 3 + 2];
      vc[k][0] = Cc[o + k * 3]; vc[k][1] = Cc[o + k * 3 + 1]; vc[k][2] = Cc[o + k * 3 + 2];
      sd[k] = vp[k][0] * nx + vp[k][1] * ny + vp[k][2] * nz - d;
      if (sd[k] >= 0) pos++; else neg++;
    }
    const mat = s.m[t];
    if (neg === 0) { pushTri(A, vp[0], vp[1], vp[2], vn[0], vn[1], vn[2], mat, vc[0], vc[1], vc[2]); continue; }
    if (pos === 0) { pushTri(B, vp[0], vp[1], vp[2], vn[0], vn[1], vn[2], mat, vc[0], vc[1], vc[2]); continue; }
    // clip
    const polyA = [], polyB = [], inter = [];
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3;
      const a = vp[k], b = vp[k2], an = vn[k], bn = vn[k2], ac = vc[k], bc = vc[k2];
      const sa = sd[k], sb = sd[k2];
      if (sa >= 0) polyA.push([a, an, ac.slice()]); else polyB.push([a, an, ac.slice()]);
      if ((sa >= 0) !== (sb >= 0)) {
        const tt = sa / (sa - sb);
        const ip = [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, a[2] + (b[2] - a[2]) * tt];
        let inx = an[0] + (bn[0] - an[0]) * tt, iny = an[1] + (bn[1] - an[1]) * tt, inz = an[2] + (bn[2] - an[2]) * tt;
        const l = Math.hypot(inx, iny, inz) || 1;
        const ino = [inx / l, iny / l, inz / l];
        const ic = [ac[0] + (bc[0] - ac[0]) * tt, ac[1] + (bc[1] - ac[1]) * tt, ac[2] + (bc[2] - ac[2]) * tt];
        polyA.push([ip, ino, ic]); polyB.push([ip, ino, ic]);
        inter.push(ip);
      }
    }
    for (const [poly, S] of [[polyA, A], [polyB, B]]) {
      for (let i = 1; i + 1 < poly.length; i++) pushTri(S, poly[0][0], poly[i][0], poly[i + 1][0], poly[0][1], poly[i][1], poly[i + 1][1], mat, poly[0][2], poly[i][2], poly[i + 1][2]);
    }
    if (solidMask[mat] && inter.length === 2) capPts.push(inter[0], inter[1]);
  }
  if (A.m.length === 0 || B.m.length === 0) return null;

  // Cap: dedupe points, sort by angle on the plane, fan-triangulate.
  if (capPts.length >= 6) {
    const pts = [];
    for (const q of capPts) {
      let dup = false;
      for (const r of pts) if (Math.abs(r[0] - q[0]) + Math.abs(r[1] - q[1]) + Math.abs(r[2] - q[2]) < 1e-4) { dup = true; break; }
      if (!dup) pts.push(q);
    }
    if (pts.length >= 3) {
      let cx = 0, cy = 0, cz = 0;
      for (const q of pts) { cx += q[0]; cy += q[1]; cz += q[2]; }
      cx /= pts.length; cy /= pts.length; cz /= pts.length;
      const u = new THREE.Vector3(), v = new THREE.Vector3(), Nv = new THREE.Vector3(nx, ny, nz);
      u.set(1, 0, 0); if (Math.abs(Nv.x) > 0.8) u.set(0, 1, 0);
      u.cross(Nv).normalize(); v.crossVectors(Nv, u);
      pts.sort((a, b) => {
        const aa = Math.atan2((a[0] - cx) * v.x + (a[1] - cy) * v.y + (a[2] - cz) * v.z, (a[0] - cx) * u.x + (a[1] - cy) * u.y + (a[2] - cz) * u.z);
        const bb = Math.atan2((b[0] - cx) * v.x + (b[1] - cy) * v.y + (b[2] - cz) * v.z, (b[0] - cx) * u.x + (b[1] - cy) * u.y + (b[2] - cz) * u.z);
        return aa - bb;
      });
      const c = [cx, cy, cz];
      const nA = [-nx, -ny, -nz], nB = [nx, ny, nz];
      for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
        // orientation: (p1-c)x(p2-c) points along +N (sorted CCW around N in u,v basis)
        pushTri(B, c, p1, p2, nB, nB, nB, capMat);
        pushTri(A, c, p2, p1, nA, nA, nA, capMat);
      }
    }
  }
  const pack = (S) => ({ p: Float32Array.from(S.p), n: Float32Array.from(S.n), c: Float32Array.from(S.c), m: Uint8Array.from(S.m) });
  return [pack(A), pack(B)];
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
  return { solid: { p, n: s.n, c: s.c, m: s.m }, center: new THREE.Vector3(cx, cy, cz), radius: Math.sqrt(r),
    size: new THREE.Vector3(maxx - minx, maxy - miny, maxz - minz), minY: miny, maxY: maxy };
}

// Build BufferGeometry with one group per material id.
export function geometryFromSolid(s) {
  const tris = s.m.length;
  const order = Array.from({ length: tris }, (_, i) => i).sort((a, b) => s.m[a] - s.m[b]);
  const p = new Float32Array(tris * 9), n = new Float32Array(tris * 9), c = new Float32Array(tris * 9);
  const g = new THREE.BufferGeometry();
  let cur = -1, start = 0;
  for (let i = 0; i < tris; i++) {
    const t = order[i];
    p.set(s.p.subarray(t * 9, t * 9 + 9), i * 9);
    n.set(s.n.subarray(t * 9, t * 9 + 9), i * 9);
    c.set(s.c.subarray(t * 9, t * 9 + 9), i * 9);
    if (s.m[t] !== cur) {
      if (cur >= 0) g.addGroup(start * 3, (i - start) * 3, cur);
      cur = s.m[t]; start = i;
    }
  }
  if (cur >= 0) g.addGroup(start * 3, (tris - start) * 3, cur);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  addOutlineNormals(g);
  g.computeBoundingSphere();
  return g;
}

// Extreme points of a solid along 26 directions (for cheap ground contact).
const DIRS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize());
export function hullSamples(s) {
  const out = [];
  for (const d of DIRS) {
    let best = -1e9, bi = 0;
    for (let i = 0; i < s.p.length; i += 3) {
      const v = s.p[i] * d.x + s.p[i + 1] * d.y + s.p[i + 2] * d.z;
      if (v > best) { best = v; bi = i; }
    }
    const q = new THREE.Vector3(s.p[bi], s.p[bi + 1], s.p[bi + 2]);
    if (!out.some((o) => o.distanceToSquared(q) < 1e-4)) out.push(q);
  }
  return out;
}
