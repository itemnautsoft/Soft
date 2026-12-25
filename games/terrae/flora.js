// TERRÆ — drawn plants, trunks, arches and sky, built to look like the jungle pages: lime where the sun lands, teal underneath, ink around it.
import { THREE, U, toon, merge, lerp, clamp, addOutlineNormals } from './lib.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;

export const leafMat = (wind) => toon(0xffffff, { vc: true, kind: 'leaf', wind, side: THREE.DoubleSide });

// One arching leaf. yaw 0 grows toward +Z, elev is the starting angle above the horizon, droop how far it curls over.
// Vertex colour = (across, along, hue) for the leaf paint: hue 0 = plain green, 0.6 = lime, 1 = red flame.
export function blade({ L = 1, w = 0.2, elev = 0.8, droop = 1.2, yaw = 0, hue = 0.3, segs = 5, keel = 0.35, shape = 0, taper = 0.12 }) {
  const P = [], N = [], C = [], pt = []; let y = 0, z = 0; const st = L / segs;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = elev - droop * t * t; if (i) { const am = elev - droop * (t - 0.5 / segs) ** 2; y += Math.sin(am) * st; z += Math.cos(am) * st; }
    const prof = shape === 1 ? Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.92 + 0.08 * (1 - t) : Math.min(1, taper + t * 3.2) * Math.pow(Math.max(0, 1 - t), 0.62) * 1.12;
    pt.push({ y, z, a, t, w: i === segs ? 0 : w * prof });
  }
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const put = (p, s, side) => { // s: -1 left, 0 rib, 1 right
    const lift = Math.abs(s) * p.w * keel, ny = Math.cos(p.a), nz = -Math.sin(p.a), x = s * p.w, yy = p.y + ny * lift, zz = p.z + nz * lift;
    P.push(x * co + zz * si, yy, -x * si + zz * co); const nx = -side * 0.42, l = Math.hypot(nx, 1); N.push((nx * co + nz * si) / l, ny / l, (-nx * si + nz * co) / l); C.push((s + 1) / 2, p.t, hue);
  };
  for (let i = 0; i < segs; i++) { const a = pt[i], b = pt[i + 1]; for (const s of [-1, 1]) { const q = s < 0 ? [[a, s], [b, s], [a, 0], [a, 0], [b, s], [b, 0]] : [[a, 0], [b, 0], [a, s], [a, s], [b, 0], [b, s]]; for (const [p, k] of q) put(p, k, s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const paintTube = (g, hue) => { const ng = g.toNonIndexed(), n = ng.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = 0.72; c[i * 3 + 1] = 0.5; c[i * 3 + 2] = hue; } ng.setAttribute('color', new THREE.BufferAttribute(c, 3)); return ng; };

export function plantGeo(kind, RV, s = 1) {
  const rv = (a, b) => a + RV() * (b - a), out = [], ring = (n, f) => { const o = RV() * TAU; for (let i = 0; i < n; i++) f(o + i / n * TAU + rv(-0.2, 0.2), i); };
  if (kind === 'banana') ring(9, (yaw, i) => out.push(blade({ L: rv(1.5, 2.1) * s, w: rv(0.2, 0.29) * s, elev: i % 3 ? rv(0.85, 1.15) : rv(1.25, 1.45), droop: rv(1.5, 2.1), yaw, hue: rv(0.12, 0.6), segs: 7, shape: 1 })));
  else if (kind === 'agave') ring(13, (yaw, i) => out.push(blade({ L: rv(1.0, 1.5) * s, w: rv(0.1, 0.14) * s, elev: i % 2 ? rv(0.5, 0.8) : rv(1.0, 1.3), droop: rv(0.7, 1.4), yaw, hue: rv(0.2, 0.7), segs: 5 })));
  else if (kind === 'fern') ring(7, (yaw) => { // fronds: a rib with paired leaflets
    const L = rv(0.95, 1.35) * s, elev = rv(0.8, 1.1), droop = rv(1.2, 1.7), hue = rv(0.2, 0.6), K = 7; let y = 0, z = 0; out.push(blade({ L, w: 0.025 * s, elev, droop, yaw, hue: hue * 0.6, segs: 4 }));
    for (let k = 1; k <= K; k++) { const t = k / K, a = elev - droop * (t - 0.5 / K) ** 2; y += Math.sin(a) * L / K; z += Math.cos(a) * L / K; const l = (0.46 * Math.sin(Math.PI * (0.18 + t * 0.78)) + 0.05) * s; for (const q of [-1, 1]) out.push(blade({ L: l, w: 0.065 * s, elev: a * 0.4, droop: 0.7, yaw: yaw + q * 1.1, hue, segs: 2, keel: 0.2 }).translate(Math.sin(yaw) * z, y, Math.cos(yaw) * z)); }
  });
  else if (kind === 'flame') { // the red bromeliad from the clearing page
    ring(9, (yaw) => out.push(blade({ L: rv(1.2, 1.7) * s, w: 0.17 * s, elev: rv(0.6, 1.0), droop: rv(1.4, 1.9), yaw, hue: rv(0.15, 0.6), segs: 6, shape: 1 })));
    out.push(paintTube(new THREE.CylinderGeometry(0.03 * s, 0.045 * s, 1.2 * s, 5).translate(0, 0.6 * s, 0), 0.9));
    for (let k = 0; k < 15; k++) { const t = k / 15; out.push(blade({ L: lerp(0.62, 0.34, t) * s, w: 0.085 * s, elev: lerp(0.5, 1.35, t), droop: -0.25, yaw: k * 2.4, hue: 1, segs: 3 }).translate(0, lerp(0.62, 1.28, t) * s, 0)); }
  } else if (kind === 'grass' || kind === 'grassLite') ring(kind === 'grass' ? 8 : 6, (yaw) => out.push(blade({ L: rv(0.26, 0.55) * s, w: 0.034 * s, elev: rv(1.0, 1.4), droop: rv(0.5, 1.2), yaw, hue: rv(0.25, 0.75), segs: kind === 'grass' ? 3 : 2 }).translate(rv(-0.16, 0.16), 0, rv(-0.16, 0.16))));
  else if (kind === 'sprout') ring(6, (yaw) => out.push(blade({ L: rv(0.35, 0.6) * s, w: 0.12 * s, elev: rv(0.5, 1.0), droop: rv(0.8, 1.5), yaw, hue: rv(0.2, 0.7), segs: 4, shape: 1 })));
  else if (kind === 'palm') { ring(13, (yaw, i) => { const L = rv(0.85, 1.1) * s, elev = i % 2 ? 0.55 : 0.95, hue = rv(0.1, 0.55); out.push(blade({ L, w: 0.13 * s, elev, droop: rv(1.7, 2.3), yaw, hue, segs: 6, keel: -0.5 })); }); }
  else if (kind === 'creeper') { // hangs from its origin, facing +Z
    let y = 0, x = 0; const n = Math.max(3, Math.round(s * 1.7)); for (let k = 0; k < n; k++) { const x1 = x + rv(-0.14, 0.14), dy = s / n; const g = new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(dy, x1 - x), 4, 1, true); g.rotateZ(Math.atan2(x1 - x, dy)); g.translate((x + x1) / 2, y - dy / 2, 0.06); out.push(paintTube(g, 0.45)); y -= dy; x = x1; for (let q = 0; q < 2; q++) out.push(blade({ L: rv(0.35, 0.6), w: rv(0.16, 0.24), elev: rv(-0.8, 0.1), droop: 0.8, yaw: rv(-1.2, 1.2), hue: rv(0.2, 0.65), segs: 3, shape: 1 }).translate(x, y + rv(0, dy), 0.06)); }
  }
  return out;
}

// ---------- canopies ----------
let clusterTex;
function leafCluster() { // one hand-inked spray of leaves: alpha = shape, red = ink (dark) or not, green = tone of that leaf
  if (clusterTex) return clusterTex; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const leaf = (cx, cy, L, w, a, tone) => { x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w * 1.1, L * 0.18, w * 0.9, L * 0.62, 0, L); x.bezierCurveTo(-w * 0.9, L * 0.62, -w * 1.1, L * 0.18, 0, 0); x.closePath(); x.fillStyle = `rgb(255,${tone},255)`; x.fill(); x.lineWidth = 5.5; x.lineJoin = 'round'; x.strokeStyle = `rgb(70,${tone},255)`; x.stroke(); x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, L * 0.08); x.lineTo(0, L * 0.78); x.stroke(); x.restore(); };
  // back row to front row, each row lower leaves first, all drooping from the crown of the spray
  for (const [n, y0, L, spread, t0] of [[9, 118, 118, 1.55, 105], [8, 88, 112, 1.35, 165], [7, 58, 100, 1.25, 235]]) for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, k = i % 2 ? 1 : 0.86; leaf(128 + u * 62, y0 - 18 + u * u * 26, L * k * (1 - Math.abs(u) * 0.12), 25, -u * spread + (r() - 0.5) * 0.25, clamp(t0 - Math.abs(u) * 18 + (r() - 0.5) * 34, 0, 255) | 0); }
  clusterTex = new THREE.CanvasTexture(c); clusterTex.colorSpace = THREE.NoColorSpace; clusterTex.anisotropy = 4; clusterTex.minFilter = THREE.LinearMipmapLinearFilter; return clusterTex;
}
export function foliageMat() { const m = toon(0xffffff, { kind: 'foliage', wind: 0.35, side: THREE.DoubleSide }); m.map = leafCluster(); m.alphaTest = 0.42; return m; }
// A ball of sprays with a dark heart. Normals come from the ball, so light rolls over the whole mass instead of flickering card by card.
export function clumpGeo(n, size) {
  const P = [], N = [], T = [], K = [], q = V(), up = V(), rt = V(), I = new THREE.IcosahedronGeometry(0.7, 1), ip = I.attributes.position;
  for (let i = 0; i < ip.count; i++) { q.fromBufferAttribute(ip, i); P.push(q.x, q.y, q.z); q.normalize(); N.push(q.x, q.y, q.z); T.push(0.5, 0.62); K.push(-0.35); }
  for (let i = 0; i < n; i++) {
    const u = 1 - (i + 0.5) / n * 1.62, a = i * 2.39996, s = Math.sqrt(Math.max(0, 1 - u * u)), d = V(Math.cos(a) * s, u, Math.sin(a) * s), f = d.clone(); f.y = f.y * 0.55 + 0.32; f.normalize(); // sprays lean back to face the sky a little
    rt.set(-Math.sin(a), 0, Math.cos(a)); up.crossVectors(rt, f).normalize(); if (up.y < 0) up.negate(); const c = d.clone().multiplyScalar(0.8), k = size * (0.85 + 0.3 * ((i * 7) % 5) / 4), tw = ((i * 13) % 7 / 7 - 0.5) * 0.7, R = rt.clone().multiplyScalar(Math.cos(tw)).addScaledVector(up, Math.sin(tw)), W = up.clone().multiplyScalar(Math.cos(tw)).addScaledVector(rt, -Math.sin(tw));
    const co = [[-0.5, 0.45], [-0.5, -0.55], [0.5, -0.55], [0.5, 0.45]].map(([x, y]) => c.clone().addScaledVector(R, x * k).addScaledVector(W, y * k).addScaledVector(d, y > 0 ? -0.06 : 0.1)), uv = [[0, 1], [0, 0], [1, 0], [1, 1]];
    for (const j of [0, 1, 2, 0, 2, 3]) { P.push(...co[j].toArray()); const nn = co[j].clone().lerp(d, 0.45).normalize(); N.push(nn.x, nn.y, nn.z); T.push(...uv[j]); K.push(((i * 11) % 9) / 9 * 0.3 - 0.12); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(K, 1)); return g;
}

// ---------- wood ----------
function tubeAlong(pts, rad, sides, rough, RV) { // closed tube with lumpy, twisting ridges
  const P = [], ph = RV() * TAU, tw = (RV() - 0.5) * 1.6, F = []; let nrm = null;
  for (let i = 0; i < pts.length; i++) { const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); if (!nrm) { nrm = Math.abs(t.y) > 0.8 ? V(1, 0, 0) : V(0, 1, 0); } nrm.addScaledVector(t, -nrm.dot(t)).normalize(); const b = V().crossVectors(t, nrm), k = i / (pts.length - 1), r = rad(k), row = []; for (let j = 0; j < sides; j++) { const a = j / sides * TAU, m = r * (1 + rough * (Math.sin(a * 3 + ph + k * tw * 3) * 0.6 + Math.sin(a * 5 - ph + k * 2) * 0.4)); row.push(pts[i].clone().addScaledVector(nrm, Math.cos(a) * m).addScaledVector(b, Math.sin(a) * m)); } F.push(row); }
  const tri = (a, b, c) => P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i + 1 < F.length; i++) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; tri(F[i][j], F[i][k], F[i + 1][j]); tri(F[i][k], F[i + 1][k], F[i + 1][j]); }
  for (let j = 1; j + 1 < sides; j++) { tri(F[0][0], F[0][j + 1], F[0][j]); const e = F[F.length - 1]; tri(e[0], e[j], e[j + 1]); }
  return P;
}
function weld(P) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); addOutlineNormals(g); const o = g.attributes.onormal, n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, o.getX(i), o.getY(i), o.getZ(i)); g.deleteAttribute('onormal'); return g; }
export function branchGeo(start, dir, L, r0, r1, RV, bend = 0.035) {
  const side = V(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); const n = 8, b = (RV() - 0.5) * 2 * bend * L, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(start.clone().addScaledVector(dir, L * t).addScaledVector(side, Math.sin(t * Math.PI) * b + Math.sin(t * 9) * r1 * 0.25)); }
  let P = tubeAlong(pts, (t) => lerp(r0, r1, t) * (1 + 0.5 * Math.pow(1 - t, 8)), 8, 0.12, RV);
  if (Math.abs(dir.y) < 0.6) for (let k = 0; k < 3; k++) { const t = 0.45 + k * 0.2, s = pts[Math.round(t * n)], d = dir.clone().addScaledVector(side, k % 2 ? 0.9 : -0.9).add(V(0, 0.5, 0)).normalize(), q = []; for (let i = 0; i <= 3; i++) q.push(s.clone().addScaledVector(d, i * 0.6).add(V(0, i * i * 0.05, 0))); P = P.concat(tubeAlong(q, (u) => lerp(r1 * 0.55, 0.05, u), 5, 0.08, RV)); }
  return weld(P);
}
export function trunkGeo(r, h, RV) { // base at the origin: fluted trunk, buttress roots running into the ground, strangler vines wrapped round
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(V(Math.sin(t * 5 + r * 9) * 0.12, t * h - 0.4, Math.cos(t * 4 + r * 7) * 0.12)); }
  let P = tubeAlong(pts, (t) => r * (0.74 + 0.2 * (1 - t) + 0.34 * Math.exp(-t * h / 2.2) + 0.12 * Math.max(0, t - 0.85) * 6), 14, 0.13, RV); const nr = 6, o = RV() * TAU;
  for (let i = 0; i < nr; i++) { const a = o + i / nr * TAU + (RV() - 0.5) * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = r * (1.3 + RV() * 0.7), H = r * (1.3 + RV() * 1.3), b = (RV() - 0.5) * 0.9, q = []; for (let k = 0; k <= 6; k++) { const t = k / 6; q.push(d.clone().multiplyScalar(r * 0.62 + L * t * t * 0.95 + L * t * 0.1).addScaledVector(s, Math.sin(t * 3) * b * t).add(V(0, H * Math.pow(1 - t, 1.7) + 0.18 - t * 0.5, 0))); } P = P.concat(tubeAlong(q, (t) => r * lerp(0.4, 0.16, t), 7, 0.1, RV)); }
  for (let i = 0; i < 3; i++) { const q = [], a0 = RV() * TAU, turn = (RV() - 0.5) * 5; for (let k = 0; k <= 14; k++) { const t = k / 14, a = a0 + turn * t, rr = r * (0.84 + 0.2 * (1 - t) + 0.34 * Math.exp(-t * h / 2.2)) + 0.03; q.push(V(Math.cos(a) * rr, t * h * 0.95, Math.sin(a) * rr)); } P = P.concat(tubeAlong(q, (t) => lerp(0.17, 0.09, t) * (0.7 + r * 0.25), 5, 0.1, RV)); }
  return weld(P);
}
export function archGeo({ bays, bay, pier, y0, top, depth }) {
  const W = bays * bay + pier, r = (bay - pier) / 2, s = new THREE.Shape(); s.moveTo(-W / 2, y0); s.lineTo(-W / 2, top); s.lineTo(W / 2, top); s.lineTo(W / 2, y0); s.lineTo(W / 2 - pier, y0);
  for (let i = bays - 1; i >= 0; i--) { const cx = -W / 2 + pier / 2 + bay * (i + 0.5); s.absarc(cx, y0, r, 0, Math.PI, false); s.lineTo(cx - r - pier, y0); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -depth / 2);
}

// ---------- sky and light ----------
function cloudTex(RV) { // painted cumulus: red = sunlit, green = body, alpha = there is a cloud
  const W = 2048, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), rv = (a, b) => a + RV() * (b - a);
  const puff = (cx, cy, S) => { const L = []; const n = 13; for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1; L.push([cx + u * S * 1.7, cy - (1 - u * u) * S * rv(0.35, 0.95), S * rv(0.26, 0.5) * (1.05 - Math.abs(u) * 0.55)]); }
    for (const [dx, dy, k, col] of [[0, 0, 1, 'rgb(0,60,0)'], [-0.1, -0.12, 0.86, 'rgb(0,170,0)'], [-0.2, -0.26, 0.68, 'rgb(255,255,0)']]) for (const o of [-W, 0, W]) { x.fillStyle = col; x.save(); x.beginPath(); x.rect(cx - S * 3 + o, 0, S * 6, cy + S * 0.12); x.clip(); x.beginPath(); for (const [a, b, r] of L) { x.moveTo(a + o + dx * r + r * k, b); x.arc(a + o + dx * r, b + dy * r, r * k, 0, TAU); } x.fill(); x.restore(); } };
  for (let i = 0; i < 26; i++) { const cy = H * rv(0.42, 0.86); puff(rv(0, W), cy, lerp(74, 34, 1 - cy / H) * rv(0.6, 1.5)); } for (let i = 0; i < 22; i++) puff(i / 22 * W + rv(-20, 20), H * 0.97, rv(40, 80));
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
export function skyDome(RV) {
  const C = (h) => ({ value: new THREE.Color(h) }), skyU = { top: C(0x3a7fc4), hor: C(0xcbeee6), cloud: C(0xffffff), cloudS: C(0xb9c6e8), swirl: { value: 0.3 }, drift: { value: 0 }, map: { value: cloudTex(RV) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, hor, cloud, cloudS; uniform float swirl, drift; uniform sampler2D map;
      void main(){ vec3 n = normalize(d); float el = n.y; vec3 c = mix(hor, top, smoothstep(0.0, 0.55, el + 0.02*sin(n.x*9.0)));
        // the signal draws the sky into rings around itself
        if (el > 0.12) { vec2 p = n.xz/el*330.0 - vec2(150.0,-520.0); float r = length(p), a = atan(p.y, p.x); float w = sin(r*0.062 - drift*260.0 + sin(a*2.0 + r*0.012)*0.9*smoothstep(20.0,130.0,r)); float gap = (sin(a*3.0 + r*0.045)*0.5 + sin(a*7.0 - r*0.03)*0.35)*smoothstep(30.0,150.0,r); float f = exp(-r/230.0)*swirl*1.6; c = mix(c, cloudS*0.9, clamp(f*0.7,0.0,0.8)); c = mix(c, mix(cloudS, cloud, 0.6), smoothstep(0.1,0.16,w + gap*0.55)*clamp(f*1.2,0.0,0.75)); c = mix(c, cloud, smoothstep(0.62,0.68,w + gap*0.45)*clamp(f*1.4,0.0,0.95)); }
        vec2 uv = vec2(atan(n.z,n.x)/6.2831853 + drift, el/0.62); vec4 k = textureGrad(map, vec2(uv.x, uv.y), vec2(0.0005,0.0), vec2(0.0,0.001));
        if (uv.y < 1.0) { vec3 cc = mix(cloudS*0.92, mix(cloudS, cloud, 0.55), smoothstep(0.35,0.5,k.g)); cc = mix(cc, cloud, smoothstep(0.4,0.6,k.r)); c = mix(c, mix(cc, hor, 0.35*(1.0-smoothstep(0.0,0.3,el))), smoothstep(0.35,0.65,k.a)); }
        gl_FragColor = vec4(c,1.0); #include <colorspace_fragment>
      }`.replace('#include <colorspace_fragment>', '\n#include <colorspace_fragment>\n') }));
  sky.frustumCulled = false; sky.renderOrder = -10; return { sky, skyU };
}
export function waterfallMat(tex) {
  const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, fog: false, uniforms: { t: U.uTime, lit: U.uLit },
    vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix*vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec2 u; varying vec3 w; uniform float t; uniform vec3 lit; float h(float x){ return fract(sin(x*127.1)*43758.5); }
      void main(){ float cx = floor(w.x*2.2), y = w.y*0.09 + t*(0.75+h(cx)*0.35) + h(cx+9.0)*7.0; float s = step(0.55, fract(y + sin(w.x*3.0)*0.08)); float s2 = step(0.7, fract(w.y*0.05 + t*0.6 + h(floor(w.x*5.0))*3.0));
        vec3 c = mix(vec3(0.46,0.72,0.86), vec3(0.78,0.92,0.97), s); c = mix(c, vec3(1.0), s2); float e = min(u.x,1.0-u.x)*2.0; float a = step(0.10+0.10*h(floor(w.y*1.4+t*7.0)), e); gl_FragColor = vec4(c*lit, a*0.95);
        #include <colorspace_fragment>
      }` });
  return m;
}
export function shaftMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, uniforms: { t: U.uTime, lit: U.uLit },
    vertexShader: `varying vec2 u; varying float f; void main(){ u = uv; vec3 o = (modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz, ax = normalize((modelMatrix*vec4(0.0,1.0,0.0,0.0)).xyz), vw = normalize(cameraPosition - o), s = normalize(cross(ax, vw)); vec3 p = o + ax*position.y + s*position.x; f = smoothstep(4.0, 16.0, distance(cameraPosition.xz, p.xz)); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `varying vec2 u; varying float f; uniform float t; uniform vec3 lit; void main(){ float e = sin(u.x*3.14159); float b = 0.6 + 0.4*sin(u.x*17.0 + t*0.3); gl_FragColor = vec4(vec3(1.0,0.95,0.66)*lit, e*e*b*f*0.17*smoothstep(0.0,0.35,u.y)*smoothstep(1.0,0.7,u.y)); }` });
}
