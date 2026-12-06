// TERRÆ — The Wanderer: procedural rig built from the model sheet, plus procedural pose animation.
import { THREE, toon, outlineMat, addOutlineNormals, spikeCluster, merge, tint, rng, lerp, clamp } from './lib.js';

const YEL = 0xffc81a, GRN = 0x6cbd3c, GRN2 = 0x4fa431, GRN3 = 0x92cf45;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildHero() {
  const R = rng(7);
  const M = {
    yel: toon(YEL, { grain: 0.1 }),
    leaf: toon(0xffffff, { vc: true, grain: 0.15 }),
    blue: toon(0x4f97e6, { grain: 0.05 }),
    blade: toon(0xa9dcff, { grain: 0.02, emissive: 0x16324a }),
    gold: toon(0xf2c234, { grain: 0.05 }),
    pink: toon(0xea4f9c, { emissive: 0x5a1030, grain: 0 }),
    white: toon(0xffffff, { grain: 0, hatch: false }),
    ink: new THREE.MeshBasicMaterial({ color: 0x0c0f0c }),
  };
  const OL = outlineMat(0.022);
  const meshes = [];
  function part(geom, mat, parent, pos, ol = true) {
    addOutlineNormals(geom);
    const m = new THREE.Mesh(geom, mat);
    m.castShadow = true; m.receiveShadow = true;
    if (pos) m.position.copy(pos);
    parent.add(m);
    if (ol) { const o = new THREE.Mesh(geom, OL); o.castShadow = false; m.add(o); }
    meshes.push(m);
    return m;
  }
  const leafCol = () => [GRN, GRN2, GRN3, GRN][Math.floor(R() * 4)];
  // ring of spikes around an axis
  function ring(n, rad, len, wid, yOff, tiltOut, tiltDown, jitter = 0.25, phase = 0) {
    const items = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + phase + (R() - 0.5) * jitter;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const d = out.clone().multiplyScalar(Math.cos(tiltDown)).add(V(0, -Math.sin(tiltDown), 0)).normalize();
      d.lerp(out, tiltOut).normalize();
      items.push({ d, len: len * (0.75 + R() * 0.5), wid: wid * (0.8 + R() * 0.4), at: out.clone().multiplyScalar(rad).add(V(0, yOff + (R() - 0.5) * 0.04, 0)), col: leafCol() });
    }
    return items;
  }

  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 0.96; root.add(body);
  const pelvis = new THREE.Group(); body.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = 0.04; pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.36; spine.add(chest);
  const neck = new THREE.Group(); neck.position.y = 0.2; chest.add(neck);
  const head = new THREE.Group(); head.position.y = 0.1; neck.add(head);

  // torso
  part(new THREE.CapsuleGeometry(0.15, 0.22, 4, 10), M.yel, spine, V(0, 0.2, 0));
  part(new THREE.CapsuleGeometry(0.18, 0.12, 4, 10).scale(1.15, 1, 0.8), M.yel, chest, V(0, 0.02, 0));
  part(new THREE.CapsuleGeometry(0.135, 0.08, 4, 8).scale(1.2, 1, 0.9), M.yel, pelvis, V(0, -0.02, 0));
  // loincloth: leaf skirt
  part(spikeCluster(ring(11, 0.15, 0.3, 0.09, 0.02, 0.0, 1.15)), M.leaf, pelvis);
  // mantle / collar
  part(spikeCluster([...ring(13, 0.2, 0.32, 0.11, 0.08, 0.5, 0.75, 0.3), ...ring(9, 0.17, 0.24, 0.09, 0.14, 0.4, 0.45, 0.4, 0.3)]), M.leaf, chest);

  // head: dark hood interior, beak face, fangs, eyes, spiky hood
  part(new THREE.SphereGeometry(0.15, 10, 8), M.ink, head, V(0, 0.03, -0.05), false);
  const beakU = new THREE.ConeGeometry(0.2, 0.34, 4, 1); beakU.rotateX(Math.PI / 2); beakU.rotateZ(Math.PI / 4); beakU.scale(1, 0.72, 1);
  part(beakU, M.yel, head, V(0, 0.05, 0.16));
  const beakL = new THREE.ConeGeometry(0.16, 0.27, 4, 1); beakL.rotateX(Math.PI / 2); beakL.rotateZ(Math.PI / 4); beakL.scale(1, 0.5, 1);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.03, 0.11); head.add(jaw);
  part(beakL, M.yel, jaw, V(0, -0.02, 0.03));
  for (const s of [-1, 1]) {
    const f = new THREE.ConeGeometry(0.018, 0.06, 4); f.rotateX(Math.PI);
    part(f, M.white, head, V(s * 0.1, 0.0, 0.2), false);
    part(new THREE.SphereGeometry(0.019, 6, 4).scale(0.8, 1.3, 0.6), M.ink, head, V(s * 0.055, 0.115, 0.235), false);
  }
  {
    const items = [];
    for (let i = 0; i < 30; i++) {
      // directions over the sphere, leaving a window in front for the face
      let d;
      for (let k = 0; k < 20; k++) {
        d = V(R() * 2 - 1, R() * 1.4 - 0.3, R() * 2 - 1).normalize();
        if (!(d.z > 0.25 && d.y < 0.6)) break;
      }
      const up = Math.max(0, d.y);
      items.push({ d, len: 0.17 + R() * 0.13 + up * 0.16, wid: 0.085 + R() * 0.03, at: d.clone().multiplyScalar(0.15).add(V(0, 0.06, -0.04)), col: leafCol() });
    }
    // brim over the face
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      items.push({ d: V(Math.sin(a) * 0.6, 0.3, 1).normalize(), len: 0.16, wid: 0.08, at: V(Math.sin(a) * 0.12, 0.17, 0.04), col: leafCol(), twist: Math.PI / 2 });
    }
    part(spikeCluster(items), M.leaf, head);
  }

  // arms
  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.24, 0.08, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
    part(new THREE.CapsuleGeometry(0.06, 0.2, 3, 8), M.yel, sh, V(0, -0.15, 0));
    const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
    part(new THREE.CapsuleGeometry(0.055, 0.2, 3, 8), M.yel, el, V(0, -0.13, 0));
    const ha = new THREE.Group(); ha.position.y = -0.29; ha.rotation.order = 'YXZ'; el.add(ha);
    part(new THREE.SphereGeometry(0.075, 8, 6).scale(0.9, 1.05, 1), M.yel, ha, V(0, -0.03, 0));
    if (side < 0) {
      // right forearm: leaf wrap
      part(spikeCluster(ring(7, 0.06, 0.13, 0.06, -0.14, 0.2, 0.6, 0.4)), M.leaf, el);
    } else {
      // left forearm: blue band with gold rims
      part(new THREE.CylinderGeometry(0.072, 0.07, 0.14, 10), M.blue, el, V(0, -0.15, 0));
      part(new THREE.CylinderGeometry(0.078, 0.078, 0.025, 10), M.gold, el, V(0, -0.07, 0));
      part(new THREE.CylinderGeometry(0.076, 0.076, 0.025, 10), M.gold, el, V(0, -0.23, 0));
    }
    return { sh, el, ha };
  }
  const L = arm(1), Rr = arm(-1);

  // legs
  function leg(side) {
    const th = new THREE.Group(); th.position.set(side * 0.11, -0.04, 0); th.rotation.order = 'YXZ'; pelvis.add(th);
    part(new THREE.CapsuleGeometry(0.075, 0.28, 3, 8), M.yel, th, V(0, -0.2, 0));
    const kn = new THREE.Group(); kn.position.y = -0.43; th.add(kn);
    part(new THREE.CapsuleGeometry(0.065, 0.28, 3, 8), M.yel, kn, V(0, -0.2, 0));
    part(spikeCluster([...ring(9, 0.08, 0.15, 0.075, -0.12, 0.7, 0.3, 0.5), ...ring(8, 0.075, 0.14, 0.07, -0.3, 0.5, 0.7, 0.5, 0.4)]), M.leaf, kn);
    const ft = new THREE.Group(); ft.position.y = -0.42; kn.add(ft);
    const fg = new THREE.CapsuleGeometry(0.06, 0.15, 3, 8); fg.rotateX(Math.PI / 2); fg.scale(1.15, 0.65, 1);
    part(fg, M.yel, ft, V(0, -0.03, 0.06));
    return { th, kn, ft };
  }
  const LL = leg(1), RL = leg(-1);

  // sword in the right hand (blade along hand -Y)
  const sword = new THREE.Group(); Rr.ha.add(sword); sword.position.set(0, -0.05, 0);
  part(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 8), M.blue, sword, V(0, 0.06, 0));
  part(new THREE.SphereGeometry(0.048, 8, 6), M.blue, sword, V(0, 0.19, 0));
  part(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 10), M.gold, sword, V(0, -0.06, 0));
  const disc = new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14); disc.rotateX(Math.PI / 2);
  part(disc, M.gold, sword, V(0, -0.13, 0));
  const gem = new THREE.SphereGeometry(0.042, 10, 6); gem.scale(1, 1, 0.75);
  part(gem, M.pink, sword, V(0, -0.13, 0.01), false);
  part(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), M.gold, sword, V(0, -0.2, 0));
  const bl = new THREE.CylinderGeometry(0.036, 0.046, 0.78, 4, 1); bl.rotateY(Math.PI / 4); bl.scale(1, 1, 0.32);
  part(bl, M.blade, sword, V(0, -0.61, 0));
  const tip = new THREE.ConeGeometry(0.036, 0.16, 4); tip.rotateX(Math.PI); tip.rotateY(Math.PI / 4); tip.scale(1, 1, 0.32);
  part(tip, M.blade, sword, V(0, -1.08, 0));
  const swordBase = new THREE.Object3D(); swordBase.position.y = -0.3; sword.add(swordBase);
  const swordTip = new THREE.Object3D(); swordTip.position.y = -1.15; sword.add(swordTip);

  const J = { body, pelvis, spine, chest, neck, head, jaw, shL: L.sh, elL: L.el, haL: L.ha, shR: Rr.sh, elR: Rr.el, haR: Rr.ha, thL: LL.th, knL: LL.kn, ftL: LL.ft, thR: RL.th, knR: RL.kn, ftR: RL.ft };
  const cur = {}; for (const k in J) cur[k] = [0, 0, 0];
  const mats = [M.yel, M.leaf, M.blue, M.blade, M.gold, M.pink, M.white].map((m) => ({ m, c: m.color.clone() }));
  return { root, J, cur, sword, swordBase, swordTip, meshes, bodyY: 0.96, mats };
}


// ---------- the red form (from the transformation sheet) ----------
export function buildDevil() {
  const RED = 0xe8202a, BLU = 0x2a8ee0, YL = 0xffd21a, GY = 0xc4e84a;
  const mk = (c, o = {}) => toon(c, { grain: 0.08, ...o });
  const M = { red: mk(RED), blue: mk(BLU), yel: mk(YL), eye: mk(GY, { emissive: 0x4a6a00 }), star: mk(YL, { emissive: 0x6a5000, hatch: false }) };
  const OL = outlineMat(0.022);
  const meshes = [];
  const part = (geom, mat, parent, pos, ol = true) => {
    addOutlineNormals(geom);
    const m = new THREE.Mesh(geom, mat); m.castShadow = true; m.receiveShadow = true;
    if (pos) m.position.copy(pos); parent.add(m);
    if (ol) m.add(new THREE.Mesh(geom, OL));
    meshes.push(m); return m;
  };
  const seg = (a, b, r0, r1, sides = 7) => {
    const d = b.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, sides); g.translate(0, L / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())));
    g.translate(a.x, a.y, a.z); return g;
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 1.08; root.add(body);
  const pelvis = new THREE.Group(); body.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = 0.04; pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.42; spine.add(chest);
  const neck = new THREE.Group(); neck.position.y = 0.22; chest.add(neck);
  const head = new THREE.Group(); head.position.y = 0.12; neck.add(head);
  const jaw = new THREE.Group(); head.add(jaw);
  // torso: narrow waist, broad chest, blue ribbing, glowing pecs
  part(seg(V(0, -0.1, 0), V(0, 0.12, 0), 0.12, 0.11), M.red, pelvis);
  part(seg(V(0, 0, 0), V(0, 0.46, 0), 0.1, 0.21), M.red, spine);
  for (let i = 0; i < 4; i++) part(new THREE.BoxGeometry(0.2 - i * 0.025, 0.03, 0.05), M.blue, spine, V(0, 0.06 + i * 0.07, 0.12 - i * 0.005));
  part(new THREE.BoxGeometry(0.03, 0.3, 0.04), M.blue, spine, V(0, 0.15, 0.13));
  for (const sx of [-1, 1]) part(new THREE.SphereGeometry(0.065, 8, 6).scale(1.3, 0.8, 0.5), M.eye, chest, V(sx * 0.09, -0.06, 0.13));
  part(new THREE.BoxGeometry(0.36, 0.07, 0.2), M.blue, chest, V(0, 0.06, 0));
  // head: narrow devil mask, slit eyes, crescent horns, star
  part(seg(V(0, 0.16, 0.02), V(0, -0.14, 0.09), 0.12, 0.05, 6), M.red, head);
  for (const sx of [-1, 1]) {
    const e = new THREE.BoxGeometry(0.075, 0.022, 0.03); e.rotateZ(-sx * 0.4); part(e, M.yel, head, V(sx * 0.05, 0.06, 0.11), false);
    const pts = [V(sx * 0.09, 0.14, 0), V(sx * 0.32, 0.26, 0), V(sx * 0.37, 0.52, 0.01), V(sx * 0.26, 0.78, 0.01), V(sx * 0.16, 0.86, 0)];
    for (let i = 0; i < pts.length - 1; i++) part(seg(pts[i], pts[i + 1], 0.07 * (1 - i * 0.22), 0.07 * (1 - (i + 1) * 0.22) + 0.004, 5), M.red, head);
  }
  part(seg(V(0, 0.14, 0), V(0, 0.36, -0.02), 0.06, 0.01, 5), M.red, head);
  {
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.045 : 0.1; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false }); g.translate(0, 0, -0.017);
    part(g, M.star, head, V(0, 0.98, 0));
  }
  // arms: thin red, blue segmented forearms, big red fists with yellow plates
  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.27, 0.04, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
    part(new THREE.SphereGeometry(0.09, 8, 6).scale(1.1, 0.9, 1), M.blue, sh, V(0, 0.02, 0));
    part(seg(V(0, 0, 0), V(0, -0.33, 0), 0.055, 0.05), M.red, sh);
    const el = new THREE.Group(); el.position.y = -0.33; sh.add(el);
    part(seg(V(0, 0, 0), V(0, -0.29, 0), 0.055, 0.065), M.red, el);
    for (let i = 0; i < 3; i++) part(new THREE.CylinderGeometry(0.075, 0.072, 0.06, 7), M.blue, el, V(0, -0.06 - i * 0.085, 0));
    const ha = new THREE.Group(); ha.position.y = -0.3; ha.rotation.order = 'YXZ'; el.add(ha);
    part(new THREE.BoxGeometry(0.16, 0.17, 0.15), M.red, ha, V(0, -0.07, 0.01));
    part(new THREE.BoxGeometry(0.1, 0.11, 0.03), M.yel, ha, V(0, -0.07, 0.085));
    return { sh, el, ha };
  }
  const L = arm(1), Rr = arm(-1);
  function leg(side) {
    const th = new THREE.Group(); th.position.set(side * 0.1, -0.06, 0); th.rotation.order = 'YXZ'; pelvis.add(th);
    part(seg(V(0, 0, 0), V(0, -0.47, 0), 0.08, 0.06), M.red, th);
    const kn = new THREE.Group(); kn.position.y = -0.47; th.add(kn);
    part(seg(V(0, 0, 0), V(0, -0.44, 0), 0.06, 0.07), M.red, kn);
    for (let i = 0; i < 3; i++) part(new THREE.BoxGeometry(0.1, 0.05, 0.06), M.blue, kn, V(0, -0.08 - i * 0.1, 0.05));
    const ft = new THREE.Group(); ft.position.y = -0.44; kn.add(ft);
    part(seg(V(0, -0.03, -0.04), V(0, -0.06, 0.3), 0.075, 0.01, 5), M.yel, ft);
    part(seg(V(0, 0.08, 0), V(0, -0.04, 0), 0.08, 0.085, 7), M.blue, ft);
    return { th, kn, ft };
  }
  const LL = leg(1), RL = leg(-1);
  // tail: a chain of segments with an arrow tip
  const tail = [];
  let par = pelvis, at = V(0, -0.04, -0.12);
  for (let i = 0; i < 7; i++) {
    const t = new THREE.Group(); t.position.copy(at); par.add(t);
    part(seg(V(0, 0, 0), V(0, 0, -0.22), 0.035 - i * 0.003, 0.032 - i * 0.003, 5), M.red, t, null, i % 2 === 0);
    tail.push(t); par = t; at = V(0, 0, -0.22);
  }
  const tip = new THREE.ConeGeometry(0.06, 0.16, 4); tip.rotateX(-Math.PI / 2); tip.scale(1, 0.35, 1);
  part(tip, M.red, tail[tail.length - 1], V(0, 0, -0.3));
  const swordBase = new THREE.Object3D(); Rr.ha.add(swordBase); swordBase.position.y = -0.02;
  const swordTip = new THREE.Object3D(); Rr.ha.add(swordTip); swordTip.position.y = -0.16;
  const J = { body, pelvis, spine, chest, neck, head, jaw, shL: L.sh, elL: L.el, haL: L.ha, shR: Rr.sh, elR: Rr.el, haR: Rr.ha, thL: LL.th, knL: LL.kn, ftL: LL.ft, thR: RL.th, knR: RL.kn, ftR: RL.ft };
  const cur = {}; for (const k in J) cur[k] = [0, 0, 0];
  const mats = Object.values(M).map((m) => ({ m, c: m.color.clone() }));
  return { root, J, cur, sword: null, swordBase, swordTip, meshes, bodyY: 1.08, tail, mats, devil: true };
}

// ---------- poses ----------
const P0 = () => ({});
const S = Math.sin, C = Math.cos, PI = Math.PI;

function idle(t) {
  const b = S(t * 2.2) * 0.02;
  return {
    spine: [0.04 + b, 0, 0], chest: [-0.02 - b, 0, 0], head: [-0.03, S(t * 0.5) * 0.15, 0],
    shL: [0.05, 0, 0.16], elL: [-0.25, 0, 0], shR: [-0.15, 0, -0.18], elR: [-0.45, 0, 0], haR: [-0.55, 0, 0.1],
    thL: [0.02, 0, 0.06], thR: [-0.04, 0, -0.06], knL: [0.06, 0, 0], knR: [0.1, 0, 0],
    _y: -0.01 + b * 0.5,
  };
}

function run(ph, speed) {
  const s = clamp(speed / 9, 0, 1.3), a = 0.35 + s * 0.6;
  const sl = S(ph), sr = S(ph + PI);
  const ninja = clamp((speed - 6) / 3, 0, 1);
  return {
    spine: [0.12 + s * 0.32, S(ph) * 0.1, 0], chest: [0.02, -S(ph) * 0.12, 0], head: [-0.15 - s * 0.25, 0, 0],
    thL: [-sl * a, 0, 0.03], thR: [-sr * a, 0, -0.03],
    knL: [Math.max(0, C(ph)) * (0.4 + s * 1.2) + 0.15, 0, 0], knR: [Math.max(0, C(ph + PI)) * (0.4 + s * 1.2) + 0.15, 0, 0],
    ftL: [0.2 * sl, 0, 0], ftR: [0.2 * sr, 0, 0],
    shL: [sl * a * 0.9 * (1 - ninja * 0.3), 0, 0.2], elL: [-0.5 - s * 0.6, 0, 0],
    shR: [lerp(sr * a * 0.8, 0.9, ninja), 0, -0.2 - ninja * 0.15], elR: [lerp(-0.6, -0.2, ninja), 0, 0], haR: [lerp(-0.4, 1.9, ninja), 0, 0],
    _y: -Math.abs(S(ph)) * 0.05 - s * 0.08 + 0.03,
  };
}

function gallop(ph, speed) {
  const s = clamp((speed - 10) / 14, 0, 1);
  const f = S(ph), g = S(ph + PI * 0.85);
  const flex = S(ph + 0.6);
  return {
    pelvis: [0.55, 0, 0], spine: [0.75 + flex * 0.16, 0, 0], chest: [0.12 + flex * 0.08, 0, 0], head: [-1.35, 0, 0],
    shL: [-1.55 + f * (0.8 + s * 0.3), 0, 0.12], elL: [-0.3 - Math.max(0, -f) * 0.9, 0, 0], haL: [0.6, 0, 0],
    shR: [-1.55 + S(ph + 0.35) * (0.8 + s * 0.3), 0, -0.12], elR: [-0.3 - Math.max(0, -S(ph + 0.35)) * 0.9, 0, 0], haR: [2.3, 0, 0],
    thL: [-0.55 + g * (0.95 + s * 0.3), 0, 0.08], knL: [0.9 + Math.max(0, C(ph + PI * 0.85)) * 0.9, 0, 0], ftL: [0.5, 0, 0],
    thR: [-0.55 + S(ph + PI * 0.85 + 0.3) * (0.95 + s * 0.3), 0, -0.08], knR: [0.9 + Math.max(0, C(ph + PI * 0.85 + 0.3)) * 0.9, 0, 0], ftR: [0.5, 0, 0],
    _y: -0.3 + Math.abs(f) * 0.1 + s * 0.02,
  };
}

function air(vy, glide) {
  const up = clamp(vy / 12, -1, 1);
  if (up > 0) return {
    spine: [0.25, 0, 0], head: [-0.2, 0, 0],
    thL: [-1.1, 0, 0.15], knL: [1.7, 0, 0], thR: [-0.5, 0, -0.1], knR: [1.3, 0, 0],
    shL: [0.6, 0, 0.6], elL: [-0.8, 0, 0], shR: [0.7, 0, -0.5], elR: [-0.3, 0, 0], haR: [1.6, 0, 0],
    _y: 0,
  };
  const sp = glide ? 1.45 : 0.9 + (-up) * 0.3;
  return {
    spine: [glide ? 0.35 : 0.1, 0, 0], head: [glide ? -0.4 : -0.1, 0, 0],
    thL: [-0.35, 0, 0.18], knL: [0.6, 0, 0], thR: [0.15, 0, -0.18], knR: [0.4, 0, 0],
    shL: [glide ? -0.2 : 0, 0, sp], elL: [-0.2, 0, 0], shR: [glide ? -0.2 : 0, 0, -sp], elR: [-0.15, 0, 0], haR: [glide ? 1.4 : 0.3, 0, 0],
    _y: 0,
  };
}

function crouch(k) {
  return {
    pelvis: [0.15 * k, 0, 0], spine: [0.55 * k, 0, 0], head: [-0.5 * k, 0, 0],
    thL: [-1.1 * k, 0, 0.3 * k], knL: [1.9 * k, 0, 0], ftL: [-0.7 * k, 0, 0],
    thR: [-1.1 * k, 0, -0.3 * k], knR: [1.9 * k, 0, 0], ftR: [-0.7 * k, 0, 0],
    shL: [0.3, 0, 1.1 * k], elL: [-0.4, 0, 0], shR: [0.2, 0, -1.2 * k], elR: [-0.2, 0, 0], haR: [1.2, 0, 0],
    _y: -0.42 * k,
  };
}

function skid() {
  return {
    spine: [-0.35, 0, 0], head: [0.2, 0, 0], thL: [-0.9, 0, 0.1], knL: [0.5, 0, 0], thR: [-0.2, 0, -0.1], knR: [0.9, 0, 0],
    shL: [-0.6, 0, 0.8], shR: [-0.3, 0, -1.0], haR: [1.0, 0, 0], _y: -0.18,
  };
}

function swing(swingPhase) {
  return {
    spine: [-0.1, 0, 0], head: [-0.1, 0, 0],
    shL: [-3.0, 0, 0.15], elL: [-0.1, 0, 0],
    shR: [0.2, 0, -1.2], elR: [-0.2, 0, 0], haR: [1.5, 0, 0],
    thL: [-0.4 - swingPhase * 0.6, 0, 0.05], knL: [0.5, 0, 0], thR: [-0.2 - swingPhase * 0.6, 0, -0.05], knR: [0.7, 0, 0],
    _y: 0,
  };
}

function wallrun(ph, side) {
  const p = run(ph, 12);
  p.shL = [0.4, 0, 0.9 * (side > 0 ? 1 : 0.4)]; p.shR = [0.6, 0, -0.9 * (side < 0 ? 1 : 0.4)];
  return p;
}

// Attack keys: wind-up -> strike -> follow-through, t in [0,1]
function attackPose(type, t) {
  const e = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  if (type === 'g1' || type === 'run') {
    const k = ease(e(0.18, 0.42, t));
    const low = type === 'run' ? 0.35 : 0;
    return {
      pelvis: [low * 0.4, lerp(-0.4, 0.5, k), 0], spine: [0.15 + low, lerp(-0.55, 0.7, k), 0], chest: [0, lerp(-0.3, 0.4, k), 0], head: [-0.15 - low, lerp(0.5, -0.6, k), 0],
      shR: [lerp(-1.25, -1.45, k), lerp(-2.3, 1.6, k), 0], elR: [lerp(-0.6, 0, k), 0, 0], haR: [0, 0, lerp(0.3, -0.2, k)],
      shL: [0.3, 0, lerp(0.4, 1.0, k)], elL: [-0.6, 0, 0],
      thL: [-0.7 - low, 0, 0.2], knL: [0.7 + low, 0, 0], thR: [0.35, 0, -0.2], knR: [0.5 + low, 0, 0],
      _y: -0.14 - low * 0.25,
    };
  }
  if (type === 'g2') {
    const k = ease(e(0.15, 0.4, t));
    return {
      spine: [0.2, lerp(0.6, -0.7, k), 0], chest: [0, lerp(0.3, -0.35, k), 0], head: [-0.15, lerp(-0.4, 0.5, k), 0],
      shR: [lerp(-1.1, -1.9, k), lerp(1.5, -2.0, k), 0], elR: [lerp(-1.4, -0.1, k), 0, 0], haR: [0, 0, lerp(-0.4, 0.4, k)],
      shL: [-0.2, 0, lerp(1.0, 0.4, k)], elL: [-0.6, 0, 0],
      thL: [0.3, 0, 0.2], knL: [0.5, 0, 0], thR: [-0.8, 0, -0.2], knR: [0.8, 0, 0],
      _y: -0.16,
    };
  }
  if (type === 'g3' || type === 'plungeEnd') {
    const k = ease(e(0.2, 0.42, t));
    const low = type === 'plungeEnd' ? 0.3 : 0;
    return {
      pelvis: [0.1 + low, 0, 0], spine: [lerp(-0.35, 0.75, k), 0, 0], chest: [lerp(-0.2, 0.25, k), 0, 0], head: [lerp(0.15, -0.7, k), 0, 0],
      shR: [lerp(-3.4, -0.55, k), 0.1, 0], elR: [lerp(-0.7, 0, k), 0, 0], haR: [lerp(0.6, -0.15, k), 0, 0],
      shL: [lerp(-3.2, -0.7, k), -0.25, 0], elL: [lerp(-0.9, -0.2, k), 0, 0],
      thL: [-1.0 - low, 0, 0.15], knL: [1.1 + low, 0, 0], thR: [0.4, 0, -0.15], knR: [0.9 + low, 0, 0],
      _y: lerp(0, -0.32 - low * 0.2, k),
    };
  }
  if (type === 'air') {
    return {
      spine: [0.1, 0, 0], head: [-0.1, 0, 0],
      shR: [-1.45, -1.6, 0], elR: [0, 0, 0], haR: [0, 0, -0.1],
      shL: [-0.3, 0, 1.3], elL: [-0.2, 0, 0],
      thL: [-1.2, 0, 0.2], knL: [1.5, 0, 0], thR: [-0.4, 0, -0.2], knR: [1.2, 0, 0],
      _y: 0,
    };
  }
  if (type === 'plunge') {
    return {
      spine: [0.5, 0, 0], head: [-0.6, 0, 0],
      shR: [-3.0, 0, 0], elR: [-0.6, 0, 0], haR: [0.5, 0, 0],
      shL: [-3.0, -0.2, 0], elL: [-0.8, 0, 0],
      thL: [-1.4, 0, 0.1], knL: [2.0, 0, 0], thR: [-1.2, 0, -0.1], knR: [2.0, 0, 0],
      _y: 0,
    };
  }
  if (type === 'p1' || type === 'p2') {
    const k = ease(e(0.12, 0.36, t)), s = type === 'p1' ? 1 : -1;
    const P = { spine: [0.18, -0.45 * s * (1 - k) + 0.5 * s * k, 0], chest: [0, 0.3 * s * k, 0], head: [-0.15, -0.3 * s * k, 0],
      thL: [-0.6, 0, 0.15], knL: [0.6, 0, 0], thR: [0.35, 0, -0.15], knR: [0.5, 0, 0], _y: -0.16 };
    const punchArm = [lerp(-0.6, -1.55, k), lerp(-0.2, 0.15, k) * s, 0], guard = [-1.1, 0.35 * s, 0];
    if (s > 0) { P.shR = punchArm; P.elR = [lerp(-1.8, -0.05, k), 0, 0]; P.shL = guard; P.elL = [-1.9, 0, 0]; }
    else { P.shL = [punchArm[0], -punchArm[1], 0]; P.elL = [lerp(-1.8, -0.05, k), 0, 0]; P.shR = [-1.1, -0.35, 0]; P.elR = [-1.9, 0, 0]; }
    return P;
  }
  if (type === 'p3') {
    const k = ease(e(0.15, 0.4, t));
    return { spine: [lerp(0.1, -0.45, k), lerp(0, 0.5, k), 0], head: [0.2, -0.3, 0],
      thR: [lerp(-0.4, -1.75, k), 0, lerp(0, -0.25, k)], knR: [lerp(1.6, 0.05, k), 0, 0], ftR: [0.4, 0, 0],
      thL: [0.2, 0, 0.1], knL: [0.25, 0, 0], shL: [-0.9, 0, 0.9], elL: [-1.2, 0, 0], shR: [0.4, 0, -0.9], elR: [-1.0, 0, 0], _y: 0.02 };
  }
  if (type === 'pRun') {
    const k = ease(e(0.1, 0.35, t));
    return { spine: [0.35, 0, 0], head: [-0.4, 0, 0], thR: [-1.8, 0, 0], knR: [lerp(1.2, 2.2, k), 0, 0], thL: [0.5, 0, 0], knL: [0.6, 0, 0],
      shR: [lerp(-0.5, -1.6, k), 0, 0], elR: [lerp(-1.2, -0.05, k), 0, 0], shL: [0.6, 0, 0.7], elL: [-0.8, 0, 0], _y: 0.05 };
  }
  if (type === 'pAir') {
    return { spine: [-0.1, 0, 0.1], thR: [-1.5, 0, -0.5], knR: [0.05, 0, 0], thL: [-0.4, 0, 0.2], knL: [1.6, 0, 0],
      shL: [-0.4, 0, 1.3], shR: [-0.6, 0, -1.2], elL: [-0.3, 0, 0], elR: [-0.3, 0, 0], _y: 0 };
  }
  if (type === 'pDive') {
    return { spine: [-0.25, 0, 0], head: [-0.5, 0, 0], thR: [-1.25, 0, 0], knR: [0.05, 0, 0], ftR: [0.6, 0, 0], thL: [-0.4, 0, 0], knL: [2.2, 0, 0],
      shL: [-0.2, 0, 1.0], shR: [0.3, 0, -1.0], elL: [-0.5, 0, 0], elR: [-0.5, 0, 0], _y: 0 };
  }
  if (type === 'pDiveEnd') {
    const k = ease(e(0, 0.3, t));
    return { pelvis: [0.2, 0, 0], spine: [0.6 * k, 0, 0], head: [-0.6, 0, 0], thL: [-1.2, 0, 0.35], knL: [2.0, 0, 0], ftL: [-0.7, 0, 0], thR: [-0.2, 0, -0.5], knR: [1.4, 0, 0],
      shR: [-0.4, 0, -0.2], elR: [-0.2, 0, 0], haR: [0, 0, 0], shL: [-0.3, 0, 1.3], _y: -0.5 * k };
  }
  if (type === 'henshin') {
    const k = ease(e(0.0, 1.0, t));
    return { spine: [lerp(0.6, -0.15, k), 0, 0], head: [lerp(0.4, -0.25, k), 0, 0], shL: [lerp(-0.3, -0.5, k), 0, lerp(0.3, 1.2, k)], shR: [lerp(-0.3, -0.5, k), 0, lerp(-0.3, -1.2, k)],
      elL: [-1.2, 0, 0], elR: [-1.2, 0, 0], thL: [lerp(-1.0, -0.1, k), 0, 0.25], knL: [lerp(1.8, 0.2, k), 0, 0], thR: [lerp(-1.0, -0.1, k), 0, -0.25], knR: [lerp(1.8, 0.2, k), 0, 0], _y: lerp(-0.45, 0, k) };
  }
  return {};
}

// blend helpers
function mix(a, b, k) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (key === '_y') { out._y = lerp(a._y || 0, b._y || 0, k); continue; }
    const x = a[key] || [0, 0, 0], y = b[key] || [0, 0, 0];
    out[key] = [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)];
  }
  return out;
}

// Pose the hero from the gameplay state. st: { mode, speed, phase, vy, glide, t, attack, attackT, crouchK, skid, swingPhase, wallSide, quadK, flip, spin, lean }
export function poseHero(H, st, dt) {
  let P;
  const grounded = st.mode === 'ground';
  if (grounded) {
    const runP = st.speed > 0.3 ? mix(idle(st.t), run(st.phase, st.speed), clamp(st.speed / 2, 0, 1)) : idle(st.t);
    P = st.quadK > 0 ? mix(runP, gallop(st.phase, st.speed), st.quadK) : runP;
    if (st.skid > 0) P = mix(P, skid(), st.skid);
  } else if (st.mode === 'swing') P = swing(st.swingPhase);
  else if (st.mode === 'wall') P = wallrun(st.phase, st.wallSide);
  else P = air(st.vy, st.glide);
  if (st.crouchK > 0) P = mix(P, crouch(st.crouchK), st.crouchK);
  let rate = 16;
  if (st.attack) {
    const A = attackPose(st.attack, st.attackT);
    const w = ['air', 'plunge', 'pAir', 'pDive', 'henshin'].includes(st.attack) ? 1 : clamp(Math.min(st.attackT * 8, (1 - st.attackT) * 3.5), 0, 1);
    P = mix(P, A, w);
    rate = 34;
  }
  const J = H.J, cur = H.cur;
  const k = 1 - Math.exp(-rate * dt);
  for (const key in J) {
    const tgt = P[key] || [0, 0, 0];
    const c = cur[key];
    c[0] += (tgt[0] - c[0]) * k; c[1] += (tgt[1] - c[1]) * k; c[2] += (tgt[2] - c[2]) * k;
    if (key === 'body') continue;
    J[key].rotation.set(c[0], c[1], c[2]);
  }
  H.yOff = (H.yOff ?? 0) + (((P._y) || 0) - (H.yOff ?? 0)) * k;
  J.body.position.y = H.bodyY + H.yOff;
  // whole-body flips, spins and leans (driven directly, not blended)
  J.body.rotation.set(st.flip || 0, st.spin || 0, st.lean || 0, 'YXZ');
  J.jaw.rotation.x = st.attack ? 0.25 : 0;
  if (H.tail) {
    const sp = clamp((st.speed || 0) / 20, 0, 1), air = st.mode !== 'ground';
    H.tail.forEach((t, i) => {
      t.rotation.x = (i === 0 ? -0.6 - sp * 0.3 : 0.18 - sp * 0.1) + Math.sin(st.t * 3 - i * 0.7) * (0.08 + (air ? 0.12 : 0));
      t.rotation.y = Math.sin(st.t * 2.2 - i * 0.6) * (0.25 + sp * 0.1) - (st.lean || 0) * 0.3;
    });
  }
}
