// TERRÆ — demon soldiers (designs from itemnaut's red / blue / yellow sheets).
import { THREE, toon, outlineMat, addOutlineNormals, merge, tint, lerp, clamp } from './lib.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RED = 0xe3242b, BLUE = 0x1e8fe0, YEL = 0xffd21c, BLK = 0x16121a, GRNY = 0xc6e84a;

// One entry per drawing: body, armour, accent, horn shape/colour, shoulder style, chest motif.
export const VARIANTS = [
  // TYPE A: lean red, swept antler horns, blue face mask, blue diamonds, yellow forearms
  { name: 'A', b: RED, a: BLUE, c: YEL, horn: 'antler', hc: RED, mask: BLUE, sh: 'none', chest: 'diamond', hand: BLUE, fore: YEL, boot: BLUE },
  // TYPE B: blue torso, winged yellow/blue helmet, big red shoulder armour, red boots
  { name: 'B', b: RED, a: BLUE, c: YEL, horn: 'wing', hc: YEL, sh: 'big', sc: RED, chest: 'torso', hand: BLUE, upper: BLK, boot: RED },
  // TYPE C: blue body, huge yellow V horns, red spiked shoulders, yellow gauntlets
  { name: 'C', b: BLUE, a: RED, c: YEL, horn: 'v', hc: YEL, head: RED, sh: 'spike', sc: RED, chest: 'v', hand: YEL, fore: YEL, boot: RED, legs: RED },
  // TYPE D: muscular red, flat bat-wing head, blue/yellow pads, black thighs, yellow boots
  { name: 'D', b: RED, a: BLUE, c: YEL, horn: 'bat', hc: RED, sh: 'big', sc: BLUE, chest: 'belt', hand: RED, thigh: BLK, boot: YEL },
  // TYPE E: slender, tall curved yellow horns, blue torso, yellow thigh-high boots
  { name: 'E', b: RED, a: BLUE, c: YEL, horn: 'tall', hc: YEL, sh: 'pad', sc: BLUE, chest: 'torso', hand: BLUE, legs: YEL, slim: true },
  // TYPE F: muscular red, tall red horns, broad blue pads, yellow trunks, black thighs
  { name: 'F', b: RED, a: BLUE, c: YEL, horn: 'crescent', hc: RED, sh: 'big', sc: BLUE, chest: 'belt', hand: RED, thigh: BLK, boot: YEL },
];

const MAT = toon(0xffffff, { vc: true, grain: 0.12 });
export const DEMON_MAT = MAT;
const OL = outlineMat(0.028);

// a tapered segment from a to b
function limb(a, b, r0, r1, col, sides = 6) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, sides, 1);
  g.translate(0, L / 2, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())));
  g.translate(a.x, a.y, a.z);
  return tint(g, col);
}
function horn(pts, r0, col, flat = 1) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const f0 = i / (pts.length - 1), f1 = (i + 1) / (pts.length - 1);
    const g = limb(pts[i], pts[i + 1], r0 * (1 - f0 * 0.92), r0 * (1 - f1 * 0.92), col, 5);
    if (flat !== 1) g.scale(1, 1, flat);
    out.push(g);
  }
  return out;
}
const box = (sx, sy, sz, p, col, rot) => { const g = new THREE.BoxGeometry(sx, sy, sz); if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]); g.translate(p.x, p.y, p.z); return tint(g, col); };
const ball = (r, p, col, s = [1, 1, 1]) => { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(...s); g.translate(p.x, p.y, p.z); return tint(g, col); };

export function buildDemon(vi) {
  const v = VARIANTS[vi % VARIANTS.length];
  const meshes = [];
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 1.08; root.add(body);
  const pelvis = new THREE.Group(); body.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = 0.04; pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.42; spine.add(chest);
  const head = new THREE.Group(); head.position.y = 0.34; chest.add(head);
  const J = { body, pelvis, spine, chest, head };
  const finish = (grp, list) => {
    const g = merge(list); addOutlineNormals(g);
    const m = new THREE.Mesh(g, MAT); m.castShadow = true; m.receiveShadow = true;
    m.add(new THREE.Mesh(g, OL)); grp.add(m); meshes.push(m);
  };
  const legCol = v.legs ?? v.b;
  // pelvis + belt
  finish(pelvis, [
    limb(V(0, -0.08, 0), V(0, 0.12, 0), 0.13, 0.12, v.b),
    v.chest === 'belt' ? box(0.34, 0.08, 0.24, V(0, 0.02, 0), v.c) : box(0.3, 0.06, 0.22, V(0, 0.04, 0), v.a),
    ...(v.chest === 'belt' || v.chest === 'v' ? [box(0.22, 0.16, 0.05, V(0, -0.06, 0.11), v.c, [0, 0, Math.PI / 4])] : []),
    ...(v.chest === 'belt' ? [limb(V(0, -0.1, 0), V(0, 0.04, 0), 0.135, 0.13, v.c)] : []),
  ]);
  // torso: lean, narrow waist, wide chest
  const torso = [limb(V(0, 0, 0), V(0, 0.44, 0), 0.11, 0.2, v.chest === 'torso' ? v.a : v.b, 7)];
  if (v.chest === 'star') { torso.push(box(0.14, 0.2, 0.05, V(0, 0.24, 0.13), v.a, [0, 0, Math.PI / 4])); torso.push(box(0.1, 0.1, 0.05, V(0, 0.08, 0.1), v.a, [0, 0, Math.PI / 4])); }
  if (v.chest === 'v') torso.push(box(0.12, 0.34, 0.05, V(0, 0.22, 0.13), v.c, [0, 0, 0]));
  if (v.chest === 'stripe') torso.push(box(0.08, 0.4, 0.05, V(0.04, 0.22, 0.13), v.c, [0, 0, 0.35]));
  if (v.chest === 'side') { torso.push(box(0.06, 0.34, 0.2, V(0.15, 0.22, 0.02), v.a)); torso.push(box(0.06, 0.34, 0.2, V(-0.15, 0.22, 0.02), v.a)); }
  if (v.chest === 'diamond') { torso.push(box(0.12, 0.12, 0.05, V(0, 0.24, 0.13), v.a, [0, 0, Math.PI / 4])); torso.push(box(0.09, 0.09, 0.05, V(0, 0.06, 0.1), v.a, [0, 0, Math.PI / 4])); }
  if (v.chest === 'collar') torso.push(box(0.36, 0.08, 0.26, V(0, 0.42, 0), v.a));
  // ribbed chevrons + glowing pecs (the transformed Wanderer's motif, shared by the demons)
  for (let i = 0; i < 3; i++) torso.push(box(0.16 - i * 0.03, 0.025, 0.04, V(0, 0.08 + i * 0.06, 0.12), v.a));
  torso.push(ball(0.06, V(0.08, 0.34, 0.13), GRNY, [1.2, 0.8, 0.5]), ball(0.06, V(-0.08, 0.34, 0.13), GRNY, [1.2, 0.8, 0.5]));
  finish(spine, torso);
  // head + horns
  const hc = v.head ?? v.b;
  const hd = [
    limb(V(0, 0.18, 0.02), V(0, -0.12, 0.08), 0.13, 0.06, hc, 6),
    box(0.07, 0.025, 0.03, V(0.05, 0.08, 0.1), YEL, [0, 0, -0.35]), box(0.07, 0.025, 0.03, V(-0.05, 0.08, 0.1), YEL, [0, 0, 0.35]),
    limb(V(0, 0.16, 0.02), V(0, 0.28, 0.0), 0.07, 0.02, hc, 5),
  ];
  if (v.mask) hd.push(limb(V(0, 0.12, 0.07), V(0, -0.1, 0.12), 0.1, 0.045, v.mask, 6));
  for (const s of [-1, 1]) {
    let pts;
    if (v.horn === 'crescent') pts = [V(s * 0.1, 0.14, 0), V(s * 0.34, 0.3, 0), V(s * 0.38, 0.6, 0.02), V(s * 0.24, 0.86, 0.02)];
    else if (v.horn === 'tall') pts = [V(s * 0.07, 0.16, 0), V(s * 0.14, 0.45, 0), V(s * 0.2, 0.78, -0.02), V(s * 0.26, 1.0, -0.04)];
    else if (v.horn === 'bull') pts = [V(s * 0.1, 0.12, 0), V(s * 0.38, 0.14, 0), V(s * 0.5, 0.36, 0), V(s * 0.44, 0.62, 0)];
    else if (v.horn === 'antler') pts = [V(s * 0.08, 0.16, 0), V(s * 0.3, 0.36, -0.02), V(s * 0.5, 0.72, -0.04), V(s * 0.4, 1.04, 0)];
    else if (v.horn === 'wing') pts = [V(s * 0.12, 0.1, 0.02), V(s * 0.3, 0.28, -0.12), V(s * 0.42, 0.52, -0.32), V(s * 0.44, 0.7, -0.5)];
    else if (v.horn === 'v') pts = [V(s * 0.05, 0.14, 0.02), V(s * 0.28, 0.42, 0.02), V(s * 0.52, 0.78, 0), V(s * 0.64, 0.98, 0)];
    else if (v.horn === 'bat') pts = [V(s * 0.08, 0.12, 0), V(s * 0.3, 0.18, 0), V(s * 0.42, 0.34, 0), V(s * 0.48, 0.52, 0)];
    else pts = [V(s * 0.06, 0.16, 0), V(s * 0.22, 0.5, 0), V(s * 0.36, 0.86, 0), V(s * 0.44, 1.06, 0)];
    const thick = { bunny: 0.09, v: 0.11, wing: 0.11, bat: 0.12, antler: 0.07 }[v.horn] ?? 0.065;
    const flat = { bunny: 0.45, v: 0.5, wing: 0.4, bat: 0.3 }[v.horn] ?? 1;
    hd.push(...horn(pts, thick, v.hc, flat));
    if (v.horn === 'antler') hd.push(...horn([V(s * 0.3, 0.36, -0.02), V(s * 0.24, 0.6, 0)], 0.035, YEL));
    if (v.horn === 'wing') hd.push(...horn([V(s * 0.1, 0.16, 0.04), V(s * 0.26, 0.36, -0.06), V(s * 0.3, 0.5, -0.2)], 0.07, BLUE, 0.4));
  }
  finish(head, hd);
  // shoulders
  const shCol = v.sc ?? v.c;
  const shoulders = [];
  for (const s of [-1, 1]) {
    if (v.sh === 'wing') shoulders.push(box(0.3, 0.05, 0.2, V(s * 0.3, 0.12, 0), v.a, [0, 0, s * 0.45]));
    else if (v.sh === 'big') { shoulders.push(ball(0.15, V(s * 0.3, 0.1, 0), shCol, [1.4, 0.75, 1.15])); shoulders.push(box(0.12, 0.03, 0.2, V(s * 0.36, 0.17, 0), v.c, [0, 0, s * 0.3])); }
    else if (v.sh === 'spike') { shoulders.push(ball(0.12, V(s * 0.28, 0.1, 0), shCol, [1.2, 0.8, 1])); shoulders.push(limb(V(s * 0.3, 0.12, 0), V(s * 0.52, 0.3, 0), 0.07, 0.01, shCol, 4)); }
    else if (v.sh === 'pad') shoulders.push(ball(0.11, V(s * 0.27, 0.1, 0), shCol, [1.2, 0.8, 1]));
  }
  finish(chest, shoulders);
  // arms
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.27, 0.06, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
    finish(sh, [limb(V(0, 0, 0), V(0, -0.34, 0), 0.055, 0.05, v.upper ?? v.b)]);
    const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
    finish(el, [limb(V(0, 0, 0), V(0, -0.3, 0), 0.06, 0.07, v.fore ?? v.a), ...[0, 1].map((i) => box(0.13, 0.03, 0.13, V(0, -0.08 - i * 0.1, 0), v.c)),
      box(0.13, 0.16, 0.12, V(0, -0.38, 0.01), v.hand ?? v.a), ...[0, 1, 2].map((i) => limb(V((i - 1) * 0.04, -0.45, 0.04), V((i - 1) * 0.05, -0.55, 0.09), 0.018, 0.005, v.hand ?? v.a, 4))]);
    J['sh' + k] = sh; J['el' + k] = el;
  }
  // legs
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const th = new THREE.Group(); th.position.set(s * 0.1, -0.06, 0); th.rotation.order = 'YXZ'; pelvis.add(th);
    finish(th, [limb(V(0, 0, 0), V(0, -0.5, 0), 0.075, 0.06, v.thigh ?? legCol)]);
    const kn = new THREE.Group(); kn.position.y = -0.5; th.add(kn);
    finish(kn, [limb(V(0, 0, 0), V(0, -0.46, 0), 0.06, 0.07, v.shin ?? v.a),
      limb(V(0, -0.46, -0.02), V(0, -0.5, 0.26), 0.07, 0.01, v.boot ?? legCol, 5)]);
    J['th' + k] = th; J['kn' + k] = kn;
  }
  if (v.slim) { spine.scale.set(0.88, 1, 0.9); }
  const cur = {}; for (const k in J) cur[k] = [0, 0, 0];
  return { root, J, cur, meshes, variant: v };
}

// Procedural poses for the demons. st: { state, t, phase, speed, k (0..1 within a timed state) }
export function poseDemon(D, st, dt) {
  const S = Math.sin, P = {};
  const ph = st.phase, sp = clamp(st.speed / 6, 0, 1.4);
  // stalking walk, hunched like the Devilman demons
  P.spine = [0.25 + sp * 0.15, S(ph) * 0.12, 0]; P.chest = [0.1, -S(ph) * 0.15, 0]; P.head = [-0.3, S(st.t * 1.3) * 0.25, 0];
  P.thL = [-S(ph) * 0.7 * sp, 0, 0.05]; P.thR = [S(ph) * 0.7 * sp, 0, -0.05];
  P.knL = [0.2 + Math.max(0, Math.cos(ph)) * 1.1 * sp, 0, 0]; P.knR = [0.2 + Math.max(0, -Math.cos(ph)) * 1.1 * sp, 0, 0];
  P.shL = [S(ph) * 0.6 * sp, 0, 0.35]; P.shR = [-S(ph) * 0.6 * sp, 0, -0.35]; P.elL = [-0.6, 0, 0]; P.elR = [-0.6, 0, 0];
  let y = -Math.abs(S(ph)) * 0.05 * sp - 0.06;
  if (st.state === 'windup') {
    const k = st.k;
    P.spine = [0.05, -0.6 * k, 0]; P.shR = [-2.6 * k, -0.3, -0.4]; P.elR = [-1.2, 0, 0]; P.shL = [-0.6, 0.4, 0.6]; P.head = [-0.2, 0.3, 0];
    P.thL = [-0.5, 0, 0.1]; P.knL = [0.6, 0, 0]; P.thR = [0.3, 0, -0.1]; P.knR = [0.4, 0, 0]; y = -0.18 * k;
  } else if (st.state === 'strike') {
    P.spine = [0.55, 0.6, 0]; P.shR = [-0.9, 0.5, 0]; P.elR = [-0.1, 0, 0]; P.shL = [0.6, 0, 0.6]; P.head = [-0.5, -0.3, 0];
    P.thL = [-0.9, 0, 0.1]; P.knL = [0.5, 0, 0]; P.thR = [0.6, 0, -0.1]; P.knR = [0.3, 0, 0]; y = -0.25;
  } else if (st.state === 'stun') {
    P.spine = [-0.5, 0, 0.2]; P.head = [0.4, 0, 0]; P.shL = [-1.2, 0, 0.9]; P.shR = [-1.2, 0, -0.9]; y = -0.1;
  } else if (st.state === 'launched') {
    P.spine = [-0.7, 0, 0]; P.head = [0.6, 0, 0]; P.shL = [-2.4, 0, 0.6]; P.shR = [-2.4, 0, -0.6]; P.thL = [-0.6, 0, 0.3]; P.thR = [0.4, 0, -0.3];
  } else if (st.state === 'spawn') {
    const k = st.k; P.spine = [0.9 * (1 - k), 0, 0]; P.head = [0.5 * (1 - k), 0, 0]; P.shL = [0, 0, 1.2 * k]; P.shR = [0, 0, -1.2 * k];
  }
  const kk = 1 - Math.exp(-(st.state === 'strike' ? 30 : 14) * dt);
  for (const key in D.J) {
    if (key === 'body') continue;
    const t = P[key] || [0, 0, 0], c = D.cur[key];
    c[0] += (t[0] - c[0]) * kk; c[1] += (t[1] - c[1]) * kk; c[2] += (t[2] - c[2]) * kk;
    D.J[key].rotation.set(c[0], c[1], c[2]);
  }
  D.J.body.position.y = 1.08 + y;
}
