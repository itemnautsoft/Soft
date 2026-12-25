// TERRÆ — skinned characters: a small GLB loader for the forge's models, a rig with limb solving, planted feet and leaf springs.
import { THREE, toon, outlineMat, INKMAT, lerp, clamp } from './lib.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function loadModel(url) {
  const buf = await (await fetch(url)).arrayBuffer(), dv = new DataView(buf), jl = dv.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8;
  const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, T = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const acc = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = N[a.type]; return new THREE.BufferAttribute(new T[a.componentType](buf.slice(bin + v.byteOffset, bin + v.byteOffset + v.byteLength)), n, !!a.normalized); };
  const prims = g.meshes[0].primitives.map((p) => {
    const G = new THREE.BufferGeometry(), A = p.attributes; G.setIndex(acc(p.indices));
    G.setAttribute('position', acc(A.POSITION)); G.setAttribute('normal', acc(A.NORMAL)); G.setAttribute('color', acc(A.COLOR_0)); G.setAttribute('onormal', acc(A._ONORMAL));
    if (A.JOINTS_0 !== undefined) { G.setAttribute('skinIndex', acc(A.JOINTS_0)); G.setAttribute('skinWeight', acc(A.WEIGHTS_0)); }
    G.boundingSphere = new THREE.Sphere(V(0, 1.1, 0), 3);
    return { G, mat: g.materials[p.material].name };
  });
  const joints = g.skins ? g.skins[0].joints.map((i) => ({ name: g.nodes[i].name, t: g.nodes[i].translation, ch: g.nodes[i].children || [] })) : [];
  return { prims, joints, ibm: g.skins ? acc(g.skins[0].inverseBindMatrices).array : null };
}

// The channels a pose can set. Everything is in the character's own space: +Z forward, +Y up, +X his left, feet at y = 0.
// hip offset from standing, torso angles, hand and foot targets, elbow poles, blade direction.
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _a = V(), _b = V(), _c = V(), _d = V(), _p = V();
function frame(out, dir, pole) { // quaternion whose -Y is dir and whose +Z leans toward pole
  _y.copy(dir).normalize().negate(); _z.copy(pole).addScaledVector(_y, -pole.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0.01, 0, 1).addScaledVector(_y, -_y.z); _z.normalize(); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
export class Rig {
  constructor(model, { ol = 0.014, mats = null } = {}) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.B = {}; this.rest = {}; this.restQ = {};
    const bones = model.joints.map((j) => { const b = new THREE.Bone(); b.name = j.name; b.position.fromArray(j.t); return b; });
    model.joints.forEach((j, i) => { j.ch.forEach((c) => bones[i].add(bones[c])); this.B[j.name] = bones[i]; });
    this.body.add(bones[0]); this.bones = bones; bones[0].updateMatrixWorld(true);
    for (const b of bones) this.rest[b.name] = b.getWorldPosition(V());
    const sk = new THREE.Skeleton(bones, bones.map((_, i) => new THREE.Matrix4().fromArray(model.ibm, i * 16)));
    this.mat = mats ? mats.main : toon(0xffffff, { vc: true, kind: 'char' }); this.glow = mats ? mats.glow : new THREE.MeshBasicMaterial({ vertexColors: true }); this.meshes = []; this.skel = sk;
    for (const { G, mat } of model.prims) {
      const add = (m, sh) => { const s = new THREE.SkinnedMesh(G, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = sh; s.receiveShadow = sh; this.body.add(s); return s; };
      if (mat === 'main') { this.meshes.push(add(this.mat, true)); add(outlineMat(ol), false); } else add(mat === 'ink' ? INKMAT : this.glow, false);
    }
    const R = this.rest; this.seg = {};
    for (const s of (this.B.shL ? 'LR' : '')) {
      this.seg['arm' + s] = [R['sh' + s].distanceTo(R['el' + s]), R['el' + s].distanceTo(R['ha' + s])]; this.seg['leg' + s] = [R['th' + s].distanceTo(R['kn' + s]), R['kn' + s].distanceTo(R['ft' + s])];
      const f = (a, b, p) => frame(new THREE.Quaternion(), _a.copy(R[b]).sub(R[a]), p).invert();
      const back = V(0, 0, -1), fw = V(0, 0, 1);
      this.restQ['sh' + s] = f('sh' + s, 'el' + s, back); this.restQ['el' + s] = f('el' + s, 'ha' + s, back); this.restQ['th' + s] = f('th' + s, 'kn' + s, fw); this.restQ['kn' + s] = f('kn' + s, 'ft' + s, fw);
    }
    this.springs = []; this.G = {}; for (const b of bones) this.G[b.name] = new THREE.Quaternion(); this.GP = {}; for (const b of bones) this.GP[b.name] = V();
  }
  addSpring(name, dir, { stiff = 90, damp = 9, mass = 1, max = 0.7 } = {}) { this.springs.push({ name, dir: V(...dir).normalize(), stiff, damp, mass, max, p: null, v: V() }); }
  // global (character-space) orientation setter
  setG(name, qG) { const b = this.B[name], p = b.parent.name; this.G[name].copy(qG); b.quaternion.copy(_q2.copy(this.G[p] || _q2.identity()).invert().multiply(qG)); this.pos(name); }
  setL(name, q) { const b = this.B[name], p = b.parent.name; b.quaternion.copy(q); this.G[name].copy(this.G[p]).multiply(q); this.pos(name); }
  pos(name) { const b = this.B[name], p = b.parent.name; this.GP[name].copy(b.position).applyQuaternion(this.G[p]).add(this.GP[p]); return this.GP[name]; }
  limb(up, lo, end, L, target, pole) {
    const o = this.pos(up); _a.copy(target).sub(o); let d = _a.length(); const mx = (L[0] + L[1]) * 0.995, mn = Math.abs(L[0] - L[1]) + 0.03; d = clamp(d, mn, mx); _a.normalize();
    const ca = clamp((L[0] * L[0] + d * d - L[1] * L[1]) / (2 * L[0] * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _b.copy(pole).addScaledVector(_a, -pole.dot(_a)); if (_b.lengthSq() < 1e-6) _b.set(0, 0, 1); _b.normalize();
    _c.copy(_a).multiplyScalar(ca).addScaledVector(_b, sa); // upper direction
    _d.copy(_a).multiplyScalar(d).addScaledVector(_c, -L[0]).normalize(); // lower direction
    // hinge-consistent frames: the pole side stays the same along the limb
    _p.copy(_b); const ud = _c.clone(), ld = _d.clone(), pl = _p.clone();
    this.setG(up, frame(_q, ud, pl).multiply(this.restQ[up])); this.setG(lo, frame(_q, ld, pl).multiply(this.restQ[lo])); this.pos(end); return ld;
  }
  apply(p, dt, o = {}) {
    const B = this.B, G = this.G, GP = this.GP, R = this.rest, k = R.pelvis.y / 0.98; // foot/hand targets are authored for the Wanderer and scaled to this body
    const eul = (r, ord = 'YXZ') => _q.setFromEuler(_e.set(r[0], r[1], r[2], ord));
    G.root.identity(); GP.root.set(0, 0, 0);
    B.pelvis.position.set(p.hip[0] * k, R.pelvis.y + p.hip[1] * k, p.hip[2] * k);
    this.setL('pelvis', eul(p.hipR)); this.setL('spine', eul(p.sp)); this.setL('chest', eul(p.ch)); 
    // head looks where the pose says in character space, the neck takes half
    const hq = new THREE.Quaternion().setFromEuler(_e.set(p.hd[0], p.hd[1], p.hd[2], 'YXZ')); this.setG('neck', G.chest.clone().slerp(hq, 0.4)); this.setG('head', hq);
    if (B.jaw) this.setL('jaw', eul([p.jaw, 0, 0]));
    const ka = this.armK || k;
    for (const s of (this.B.shL ? 'LR' : '')) {
      const x = s === 'L' ? 1 : -1, h = p['h' + s], el = p['e' + s], sh = 'sh' + s;
      // hand targets are relative to the resting shoulder height so tall bodies reach the same way
      _a.set(h[0] * ka, (h[1] - 1.375) * ka + R.shL.y, h[2] * ka); const tgt = _a.clone();
      const ld = this.limb(sh, 'el' + s, 'ha' + s, this.seg['arm' + s], tgt, _b.set(el[0], el[1], el[2]).clone());
      // hand: fingers follow the forearm unless told otherwise; the thumb side (+Z) follows the blade / thumb channel
      const w = p['w' + s], f = p['f' + s], fin = ld.clone().multiplyScalar(Math.max(0, 1 - Math.hypot(f[0], f[1], f[2]))).add(_c.set(f[0], f[1], f[2])), th = V(w[0], w[1], w[2]);
      if (th.lengthSq() < 1e-4) th.set(0, 0, 1); th.normalize();
      // build the frame from the thumb/blade axis first so the sword points exactly where the pose says
      _z.copy(th); _y.copy(fin).negate(); _y.addScaledVector(_z, -_y.dot(_z)); if (_y.lengthSq() < 0.02) { _y.set(el[0], el[1], el[2]); _y.addScaledVector(_z, -_y.dot(_z)); } _y.normalize(); _x.crossVectors(_y, _z);
      this.setG('ha' + s, _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
    }
    for (const s of (this.B.shL ? 'LR' : '')) {
      const x = s === 'L' ? 1 : -1, f = p['l' + s], a = p['a' + s];
      _a.set(f[0] * k, f[1] * k + R.ftL.y - 0.12 * k, f[2] * k); const t = _a.clone(), kp = p['k' + s];
      this.limb('th' + s, 'kn' + s, 'ft' + s, this.seg['leg' + s], t, _b.set(kp[0], kp[1], kp[2]).clone());
      this.setG('ft' + s, _q.setFromEuler(_e.set(a[0], a[1], a[2], 'YXZ')).clone());
      if (B['to' + s]) this.setL('to' + s, eul([a[3] || 0, 0, 0]));
    }
    if (B.sword) this.setL('sword', _q.identity());
    this.body.scale.set(1 / Math.sqrt(p.sq), p.sq, 1 / Math.sqrt(p.sq));
    // collar pieces lift with the arms so they never cut through the shoulders
    this.lift = this.lift || { L: 0, R: 0 };
    for (const s of 'LR') if (B['col' + s]) { const up = clamp((GP['el' + s].y - GP['sh' + s].y) / this.seg['arm' + s][0] + 0.75, 0, 1.7); this.lift[s] = up; }
    this.body.updateMatrixWorld(true);
    this.stepSprings(dt);
  }
  stepSprings(dt) {
    if (!this.springs.length) return; const bq = this.body.getWorldQuaternion(new THREE.Quaternion());
    for (const S of this.springs) {
      const b = this.B[S.name], pq = b.parent.getWorldQuaternion(_q).clone(), o = b.getWorldPosition(V());
      let rx = 0, rz = 0; if (S.name === 'colL') rz = this.lift.L * 0.42; if (S.name === 'colR') rz = -this.lift.R * 0.42;
      const base = new THREE.Quaternion().setFromEuler(_e.set(rx, 0, rz)); const want = S.dir.clone().applyQuaternion(base).applyQuaternion(pq); // rest direction in the world
      if (!S.p || S.p.distanceToSquared(o) > 4 || dt <= 0 && !S.p) { S.p = o.clone().add(want); S.v.set(0, 0, 0); }
      const n = Math.min(4, Math.ceil(dt / 0.012)), h = dt / Math.max(1, n);
      for (let i = 0; i < n; i++) { const tx = _a.copy(o).add(want).sub(S.p).multiplyScalar(S.stiff); S.v.addScaledVector(tx, h).multiplyScalar(Math.exp(-S.damp * h)); S.v.y -= S.mass * 2 * h; S.p.addScaledVector(S.v, h); }
      const cur = _b.copy(S.p).sub(o).normalize(), ang = cur.angleTo(want); if (ang > S.max) cur.lerpVectors(want, cur, S.max / ang).normalize();
      S.p.copy(o).add(cur);
      const dq = new THREE.Quaternion().setFromUnitVectors(want, cur), pinv = pq.clone().invert(); b.quaternion.copy(pinv.multiply(dq).multiply(pq).multiply(base)); b.updateMatrixWorld(true);
    }
  }
  tone(k) { (this.mat.userData.tone || (this.mat.userData.tone = { value: 1 })).value = k; this.glow.color.setScalar(k); }
  // the current pose as plain world-space triangles (for the sword to cut)
  baked() {
    this.root.updateMatrixWorld(true); this.skel.update(); const M = this.skel.boneMatrices, out = [];
    for (const m of this.meshes) {
      const A = m.geometry.attributes, n = A.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), O = new Float32Array(n * 3), C = new Float32Array(n * 3), si = A.skinIndex, sw = A.skinWeight, e = new Float32Array(12);
      for (let i = 0; i < n; i++) {
        e.fill(0); let tw = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (!w) continue; tw += w; const b = si.getComponent(i, j) * 16; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) e[c * 3 + r] += M[b + c * 4 + r] * w; }
        const k = i * 3, x = A.position.getX(i), y = A.position.getY(i), z = A.position.getZ(i), q = 1 / (tw || 1);
        const nx = A.normal.getX(i), ny = A.normal.getY(i), nz = A.normal.getZ(i), ox = A.onormal.getX(i), oy = A.onormal.getY(i), oz = A.onormal.getZ(i);
        for (let r = 0; r < 3; r++) { P[k + r] = (e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r]) * q; N[k + r] = e[r] * nx + e[3 + r] * ny + e[6 + r] * nz; O[k + r] = e[r] * ox + e[3 + r] * oy + e[6 + r] * oz; }
        C[k] = A.color.getX(i); C[k + 1] = A.color.getY(i); C[k + 2] = A.color.getZ(i);
      }
      const g = new THREE.BufferGeometry(); g.setIndex(m.geometry.index); for (const [a, d] of [['position', P], ['normal', N], ['onormal', O], ['color', C]]) g.setAttribute(a, new THREE.BufferAttribute(d, 3)); out.push(g);
    }
    return out;
  }
}
