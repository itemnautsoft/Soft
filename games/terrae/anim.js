// TERRÆ — animation. Poses are written the way an animator thinks: where the hips, hands, feet and blade ARE, not joint angles.
// Space: +Z forward, +Y up, +X his left, metres for the Wanderer's body (standing hip 0.98, shoulder 1.375). Rigs scale it to their size.
import { lerp, clamp } from './lib.js';
const S = Math.sin, C = Math.cos, PI = Math.PI, TAU = PI * 2;
const CH = [['hip', 3], ['hipR', 3], ['sp', 3], ['ch', 3], ['hd', 3], ['jaw', 1], ['sq', 1], ['hL', 3], ['hR', 3], ['eL', 3], ['eR', 3], ['wL', 3], ['wR', 3], ['fL', 3], ['fR', 3], ['lL', 3], ['lR', 3], ['aL', 4], ['aR', 4], ['kL', 3], ['kR', 3]];
const OFF = {}; let N = 0; for (const [n, l] of CH) { OFF[n] = [N, l]; N += l; }
const BASE = { hip: [0, -0.025, 0], hipR: [0, 0, 0], sp: [0.02, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0], jaw: [0], sq: [1], hL: [0.33, 0.9, 0.05], hR: [-0.33, 0.9, 0.05], eL: [0.5, 0, -1], eR: [-0.5, 0, -1], wL: [0.55, -0.62, 0.55], wR: [0.15, 0, 1], fL: [0, 0, 0], fR: [0, 0, 0],
  lL: [0.17, 0.12, 0.03], lR: [-0.17, 0.12, -0.03], aL: [0, 0.12, 0, 0], aR: [0, -0.12, 0, 0], kL: [0.25, 0, 1], kR: [-0.25, 0, 1] };
export const pose = (o = {}, base = BASE) => { const v = new Float32Array(N); for (const [n, l] of CH) { const a = o[n] ?? (base instanceof Float32Array ? null : base[n]), k = OFF[n][0]; if (typeof a === 'number') v[k] = a; else if (a) for (let i = 0; i < l; i++) v[k + i] = a[i] ?? 0; else if (base instanceof Float32Array) for (let i = 0; i < l; i++) v[k + i] = base[k + i]; } return v; };
const open = (v, o = {}) => { for (const [n, l] of CH) { const k = OFF[n][0]; o[n] = l === 1 ? v[k] : v.subarray(k, k + l); } return o; };
const mix = (a, b, k, out = new Float32Array(N)) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };
const set = (v, n, ...x) => { const k = OFF[n][0]; for (let i = 0; i < x.length; i++) if (x[i] !== null) v[k + i] = x[i]; return v; };
const add = (v, n, ...x) => { const k = OFF[n][0]; for (let i = 0; i < x.length; i++) v[k + i] += x[i]; return v; };
// mirrored copy of a pose (left <-> right)
const PAIR = { hL: 'hR', eL: 'eR', wL: 'wR', fL: 'fR', lL: 'lR', aL: 'aR', kL: 'kR' };
const mirror = (v) => { const o = v.slice(); for (const n of ['hip']) o[OFF[n][0]] *= -1; for (const n of ['hipR', 'sp', 'ch', 'hd']) { o[OFF[n][0] + 1] *= -1; o[OFF[n][0] + 2] *= -1; } for (const a in PAIR) { const p = OFF[a][0], q = OFF[PAIR[a]][0], l = OFF[a][1]; for (let i = 0; i < l; i++) { const f = (l === 4 ? (i === 1 || i === 2) : i === 0) ? -1 : 1; o[p + i] = v[q + i] * f; o[q + i] = v[p + i] * f; } } return o; };
// looping curve through [t, ...values] keys (Catmull-Rom)
function loop(keys, t) { t -= Math.floor(t); const n = keys.length; let i = 0; while (i < n - 1 && keys[i + 1][0] <= t) i++; if (t < keys[0][0]) i = -1; const g = (j) => { const w = Math.floor(j / n), k = keys[j - w * n]; return [k[0] + w, k]; }; const [t0, a] = g(i), [t1, b] = g(i + 1), [tm, m] = g(i - 1), [t2, d] = g(i + 2); const h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u, r = [];
  for (let c = 1; c < a.length; c++) { const ma = (b[c] - m[c]) / (t1 - tm) * h, mb = (d[c] - a[c]) / (t2 - t0) * h; r.push((2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * mb); } return r; }
const EASE = { l: (u) => u, i: (u) => u * u, o: (u) => 1 - (1 - u) ** 3, io: (u) => u * u * (3 - 2 * u), x: (u) => 1 - (1 - u) ** 5 };
// one-shot clip: [[time, pose, easing into this key], …]; each key inherits from the one before it
const clip = (...keys) => { let prev = BASE; return keys.map(([t, o, e = 'io']) => { const p = pose(o, prev); prev = p; return [t, p, EASE[e]]; }); };
const play = (c, t, out) => { if (t <= c[0][0]) return out.set(c[0][1]), out; for (let i = 1; i < c.length; i++) if (t <= c[i][0]) return mix(c[i - 1][1], c[i][1], c[i][2]((t - c[i - 1][0]) / (c[i][0] - c[i - 1][0])), out); return out.set(c[c.length - 1][1]), out; };

// ---------- locomotion ----------
// distance covered by one full cycle, so feet never slide: the game advances the phase by speed / stride
export const stride = (v, quad) => lerp(lerp(1.25, 3.5, clamp((v - 1.5) / 7, 0, 1)), 7.6 + clamp((v - 14) / 14, 0, 1) * 1.8, quad);
//            t    y     z     pitch toe
const WALK = [[0, .13, .33, -.35, 0], [.08, .12, .24, 0, 0], [.3, .12, -.05, 0, 0], [.5, .14, -.3, .35, -.35], [.6, .22, -.36, .8, -.2], [.75, .24, -.02, .35, 0], [.9, .17, .32, -.2, 0]];
const RUN = [[0, .13, .4, -.2, 0], [.1, .12, .1, 0, 0], [.21, .15, -.33, .55, -.45], [.33, .42, -.68, 1.35, -.2], [.48, .66, -.42, 1.25, .1], [.64, .6, .12, .55, 0], [.8, .42, .52, .05, 0], [.92, .22, .54, -.25, 0]];
function walk(ph, v, st, o) {
  const t = ph / TAU, a = clamp(v / 2.6, 0.25, 1.1), L = loop(WALK, t), R = loop(WALK, t + 0.5), b = C(t * TAU * 2 + 0.5), sw = C(t * TAU);
  o.set(st); set(o, 'hip', S(t * TAU) * -0.02, -0.035 - b * 0.018, 0.02); set(o, 'hipR', 0.04, sw * -0.16 * a, S(t * TAU) * 0.05); set(o, 'sp', 0.07, sw * 0.13 * a, 0); set(o, 'ch', 0.03, sw * 0.13 * a, 0); set(o, 'hd', 0.02, 0, 0);
  set(o, 'lL', 0.12, lerp(.12, L[0], a), L[1] * a); set(o, 'aL', L[2] * a, 0.08, 0, L[3]); set(o, 'lR', -0.12, lerp(.12, R[0], a), R[1] * a); set(o, 'aR', R[2] * a, -0.08, 0, R[3]);
  add(o, 'hR', 0, S(t * TAU * 2) * 0.015, sw * 0.17 * a); add(o, 'hL', 0, 0, -sw * 0.1 * a); return o;
}
function run(ph, v, st, o, D) { // upright sprint: torso driven forward, blade arm trailing behind, big floating strides
  const t = ph / TAU, a = clamp(v / 9, 0.45, 1.12), L = loop(RUN, t), R = loop(RUN, t + 0.5), sw = C(t * TAU), up = C((t - 0.36) * TAU * 2), nin = clamp((v - 5) / 3, 0, 1);
  o.set(st); set(o, 'hip', 0, -0.09 + up * 0.055, 0.05); set(o, 'hipR', 0.2 + 0.1 * a, sw * -0.24, S(t * TAU) * 0.06); set(o, 'sp', 0.16 + 0.12 * nin, sw * 0.24, 0); set(o, 'ch', 0.1 + 0.08 * nin, sw * 0.24, 0); set(o, 'hd', 0.1, 0, 0);
  set(o, 'lL', 0.085, lerp(.12, L[0], a), L[1] * a - 0.02); set(o, 'aL', L[2], 0.05, 0, L[3]); set(o, 'lR', -0.085, lerp(.12, R[0], a), R[1] * a - 0.02); set(o, 'aR', R[2], -0.05, 0, R[3]); set(o, 'kL', 0.12, 0, 1); set(o, 'kR', -0.12, 0, 1);
  // free arm pumps with a bent elbow; the sword arm trails, ninja style
  const pump = (s) => [0.3 - 0.08 * s, 1.08 + 0.2 * s + 0.1 * s * s, 0.12 + 0.34 * s], r = pump(sw);
  set(o, 'hR', -r[0], r[1], r[2]); set(o, 'eR', -0.7, -0.1, -1); set(o, 'wR', 0.35, 0.8, 0.5);
  if (D) { const l = pump(-sw); set(o, 'hL', l[0], l[1], l[2]); set(o, 'eL', 0.7, -0.1, -1); set(o, 'wL', -0.35, 0.8, 0.5); }
  else { const l = pump(-sw * 0.7); set(o, 'hL', lerp(l[0], 0.42, nin), lerp(l[1], 1.0 + up * 0.03, nin), lerp(l[2], -0.36 - sw * 0.05, nin)); set(o, 'eL', 0.9, 0.35, -0.6); set(o, 'wL', lerp(0.3, 0.22, nin), lerp(0.3, 0.12 + up * 0.05, nin), lerp(0.8, -1, nin)); }
  return o;
}
// bounding gallop: fore limbs strike (0.02, 0.10), gathered flight, hind limbs drive (0.48, 0.55), long stretched flight
const FORE = [[0, .1, .74, -.3], [.1, .08, .36, 0], [.24, .1, -.22, .5], [.36, .34, -.34, 1.3], [.55, .5, .12, .9], [.75, .46, .72, .2], [.9, .28, .92, -.3]];
const HIND = [[0, .13, .34, -.2], [.1, .12, 0, 0], [.23, .15, -.66, .8], [.36, .42, -1.12, 1.7], [.52, .6, -.72, 1.7], [.72, .46, .02, .7], [.9, .24, .4, -.1]];
function gallop(ph, v, st, o, D) {
  const t = ph / TAU, s = clamp((v - 12) / 13, 0, 1), fl = loop(FORE, t), fr = loop(FORE, t + 0.09), hl = loop(HIND, t + 0.52), hr = loop(HIND, t + 0.44), g = C((t - 0.36) * TAU), air = C((t - 0.86) * TAU * 1) * 0.5 + 0.5; // g: +1 gathered, -1 stretched
  o.set(st); const y = -0.36 + 0.07 * C((t - 0.33) * TAU * 2) + 0.1 * air * s;
  set(o, 'hip', 0, y, -0.3 + g * 0.05); set(o, 'hipR', 0.98 - g * 0.34, S(t * TAU) * 0.05, 0); set(o, 'sp', 0.12 + g * 0.42, 0, 0); set(o, 'ch', 0.1 + g * 0.2, 0, S(t * TAU) * 0.06); set(o, 'hd', 0.16 - g * 0.12, 0, 0); set(o, 'jaw', 0.12 + 0.12 * air);
  const k = lerp(0.85, 1.08, s); set(o, 'hL', 0.2, fl[0] + 0.02 + y * 0.12 + 0.05, fl[1] * k); set(o, 'hR', -0.2, fr[0] + 0.02 + y * 0.12 + 0.05, fr[1] * k); set(o, 'eL', 0.5, 0.2, -1); set(o, 'eR', -0.5, 0.2, -1);
  set(o, 'fR', -0.1, -0.35 - fr[2] * 0.4, 0.8 - fr[2] * 0.9); set(o, 'wR', 1, 0.1, 0.1); if (D) { set(o, 'fL', 0.1, -0.35 - fl[2] * 0.4, 0.8 - fl[2] * 0.9); set(o, 'wL', -1, 0.1, 0.1); } else { set(o, 'wL', 0.5, 0.3, -0.9); set(o, 'fL', 0, -1, 0.2); }
  set(o, 'lL', 0.15, hl[0], hl[1] * k - 0.12); set(o, 'aL', hl[2], 0.1, 0, hl[2] > 0.3 ? -0.4 : 0); set(o, 'lR', -0.15, hr[0], hr[1] * k - 0.12); set(o, 'aR', hr[2], -0.1, 0, hr[2] > 0.3 ? -0.4 : 0); set(o, 'kL', 0.35, 0.1, 1); set(o, 'kR', -0.35, 0.1, 1);
  set(o, 'sq', 1 - g * 0.03); return o;
}
// ---------- stances ----------
const HERO = pose({ hip: [0.02, -0.05, 0], hipR: [0, 0.06, -0.03], sp: [0, -0.05, 0.02], ch: [-0.04, -0.04, 0.02], hL: [0.42, 0.93, 0.1], hR: [-0.36, 0.93, 0.03], wL: [0.5, -0.6, 0.62], lL: [0.24, 0.12, 0.05], lR: [-0.22, 0.12, -0.04], aL: [0, 0.45, 0, 0], aR: [0, -0.4, 0, 0] });
const WSTAND = pose({ hL: [0.36, 0.95, -0.02], wL: [0.35, -0.45, 0.85], hR: [-0.33, 0.93, 0.05] });
const DSTAND = pose({ hip: [0, -0.02, 0], sp: [-0.06, 0, 0], ch: [-0.08, 0, 0], hL: [0.47, 0.98, 0.08], hR: [-0.47, 0.98, 0.08], eL: [1, 0.1, -0.7], eR: [-1, 0.1, -0.7], wL: [0, 0.1, 1], wR: [0, 0.1, 1], lL: [0.2, 0.12, 0.03], lR: [-0.2, 0.12, -0.02], aL: [0, 0.35, 0, 0], aR: [0, -0.35, 0, 0] });
const GUARD = pose({ hip: [0, -0.16, 0], hipR: [0.1, -0.3, 0], sp: [0.12, 0.1, 0], hd: [0.05, 0.05, 0], hL: [0.36, 1.02, 0.24], wL: [-0.15, 0.55, 0.85], hR: [-0.28, 1.16, 0.3], wR: [0.3, 0.8, 0.4], lL: [0.2, 0.12, -0.24], lR: [-0.2, 0.12, 0.24], aL: [0, 0.6, 0, 0], aR: [0, -0.1, 0, 0] });
function idle(t, D, o) {
  o.set(D ? DSTAND : HERO); const b = S(t * 2.1), sh = S(t * 0.55); add(o, 'hip', sh * 0.012, b * 0.008, 0); add(o, 'ch', -b * 0.025, 0, 0); add(o, 'sp', b * 0.01, 0, sh * 0.015); add(o, 'hL', 0, b * 0.012, 0); add(o, 'hR', 0, b * 0.014, 0);
  // looks around every few seconds instead of swaying forever
  const q = t * 0.23, look = clamp(S(q * TAU) * 3, -1, 1) * clamp(S(q * 0.37 * TAU) * 3, 0, 1); set(o, 'hd', -0.02 + b * 0.012, look * 0.7, look * 0.06); add(o, 'ch', 0, look * 0.12, 0); return o;
}
// ---------- airborne ----------
const RISE = pose({ hip: [0, 0.02, 0], hipR: [0.12, -0.12, 0], sp: [-0.08, 0, 0], ch: [-0.12, 0.1, 0], hd: [-0.25, 0, 0], hL: [0.46, 0.98, -0.34], eL: [0.9, 0.2, -0.7], wL: [0.35, -0.55, -0.9], hR: [-0.22, 1.62, 0.32], eR: [-0.9, -0.2, -0.2], wR: [0.3, 0.6, 0.4], lL: [0.12, 0.62, 0.3], aL: [0.7, 0, 0, -0.2], lR: [-0.11, 0.1, -0.34], aR: [1.15, 0, 0, -0.3] });
const APEX = pose({ hip: [0, 0.06, 0], hipR: [0.25, 0, 0], sp: [0.14, 0, 0], hd: [0.05, 0, 0], hL: [0.6, 1.36, -0.12], eL: [0.4, 0.2, -1], wL: [0.8, 0.2, -0.6], hR: [-0.56, 1.4, 0.08], eR: [-0.4, 0.2, -1], lL: [0.14, 0.58, 0.16], aL: [0.6, 0, 0, 0], lR: [-0.13, 0.42, -0.24], aR: [1.0, 0, 0, 0] });
const FALL = pose({ hip: [0, 0.03, 0], hipR: [0.2, 0.1, 0], sp: [0.1, 0, 0], ch: [0.05, 0, 0], hd: [0.32, 0, 0], hL: [0.58, 1.62, -0.1], eL: [0.6, -0.3, -0.8], wL: [0.45, 0.85, -0.4], hR: [-0.56, 1.58, 0.06], eR: [-0.6, -0.3, -0.8], lL: [0.17, 0.34, 0.22], aL: [0.3, 0.1, 0, 0], lR: [-0.16, 0.24, -0.16], aR: [0.6, -0.1, 0, 0] });
const GLIDE = pose({ hip: [0, 0.1, -0.15], hipR: [0.75, 0, 0], sp: [0.12, 0, 0], ch: [-0.12, 0, 0], hd: [0.12, 0, 0], hL: [0.66, 1.36, 0.16], eL: [0.1, -0.1, -1], wL: [0.9, 0.05, -0.35], hR: [-0.66, 1.36, 0.16], eR: [-0.1, -0.1, -1], fR: [-0.8, -0.1, 0], wR: [0.2, 0, 1], lL: [0.22, 0.5, -0.62], aL: [1.5, 0, 0, 0], lR: [-0.22, 0.42, -0.72], aR: [1.6, 0, 0, 0] });
const TUCK = pose({ hip: [0, 0.02, -0.05], hipR: [0.55, 0, 0], sp: [0.75, 0, 0], ch: [0.55, 0, 0], hd: [1.5, 0, 0], hL: [0.3, 0.98, 0.34], eL: [0.8, 0, -0.5], wL: [0.7, 0.3, -0.7], hR: [-0.2, 0.86, 0.44], eR: [-0.8, 0, -0.5], lL: [0.13, 0.78, 0.2], aL: [0.9, 0, 0, 0], lR: [-0.13, 0.76, 0.18], aR: [0.9, 0, 0, 0], kL: [0.3, 0.6, 1], kR: [-0.3, 0.6, 1] });
const CROUCH = pose({ hip: [0, -0.48, -0.1], hipR: [0.6, 0, 0], sp: [0.35, 0, 0], ch: [0.15, 0, 0], hd: [0.02, 0, 0], hL: [0.62, 0.8, -0.2], eL: [0.6, 0.6, -0.6], wL: [0.75, 0.12, -0.7], hR: [-0.2, 0.2, 0.42], eR: [-0.8, 0.3, -0.4], fR: [0, -0.8, 0.3], lL: [0.3, 0.12, 0.12], aL: [0, 0.6, 0, 0], lR: [-0.26, 0.14, -0.2], aR: [0.55, -0.35, 0, -0.5], kL: [0.7, 0.2, 1], kR: [-0.6, 0.1, 1] });
const DCROUCH = pose({ hL: [0.55, 0.45, 0.1], wL: [0, 0.2, 1], fL: [0.2, -0.8, 0.2], hR: [-0.4, 0.2, 0.42] }, CROUCH);
const SKID = pose({ hip: [0, -0.24, -0.22], hipR: [-0.3, 0.55, 0], sp: [0.18, -0.1, 0], ch: [0.1, -0.1, 0], hd: [0.05, -0.1, 0], hL: [0.55, 1.18, -0.3], wL: [0.5, 0.3, -0.85], hR: [-0.3, 0.72, 0.2], fR: [-0.2, -0.9, 0.3], lL: [0.16, 0.12, -0.28], aL: [0.1, 0.7, 0, -0.1], lR: [-0.14, 0.14, 0.52], aR: [-0.35, 0.2, 0, 0] });
const HANG = (k, o) => { o.set(pose({ hip: [0, 0.12, -k * 0.08], hipR: [-k * 0.4, 0.2, 0], sp: [-0.08, -0.05, 0], ch: [-0.08, -0.1, 0], hd: [0.05, 0, 0], hR: [-0.03, 1.87, 0.05], eR: [-1, 0, -0.3], fR: [0, 1, 0], wR: [0, 0, 1], hL: [0.52, 1.02, -0.2], eL: [0.9, 0.1, -0.5], wL: [0.55, -0.4, -0.75], lL: [0.12, 0.3, 0.12 + k * 0.42], aL: [0.5 - k * 0.3, 0, 0, 0], lR: [-0.12, 0.42, -0.2 + k * 0.5], aR: [0.9 - k * 0.3, 0, 0, 0] })); return o; };
// ---------- attacks (time 0..1) ----------
const TAUl = (a) => a;
const CLIPS = {
  // left-high to right-low
  g1: clip([0, { hip: [0, -0.1, -0.04], hipR: [0.05, 0.35, 0], sp: [0, 0.25, 0], ch: [-0.05, 0.2, 0], hd: [0, 0, 0], hL: [0.46, 1.55, -0.2], eL: [0.9, 0.2, -0.6], wL: [0.3, 0.8, -0.55], hR: [-0.18, 1.22, 0.4], eR: [-1, -0.2, -0.2], lL: [0.2, 0.12, -0.26], lR: [-0.18, 0.12, 0.16], aL: [0, 0.6, 0, 0], aR: [0, 0, 0, 0] }],
    [.17, { hip: [-0.02, -0.12, -0.1], hipR: [-0.03, 0.55, 0], sp: [-0.05, 0.35, 0], ch: [-0.08, 0.25, 0], hL: [0.42, 1.68, -0.32], wL: [0.1, 0.65, -0.9] }, 'o'],
    [.27, { hip: [0, -0.18, 0.08], hipR: [0.12, 0.1, 0], sp: [0.12, 0.1, 0], ch: [0.05, 0.05, 0], hd: [0.05, 0, 0], hL: [0.5, 1.5, 0.22], wL: [0.8, 0.45, 0.45], hR: [-0.3, 1.15, 0.1], lR: [-0.2, 0.16, 0.42], jaw: 0.45 }, 'i'],
    [.34, { hip: [0, -0.22, 0.16], hipR: [0.18, -0.25, 0], sp: [0.18, -0.2, 0], ch: [0.08, -0.15, 0], hL: [0.1, 1.24, 0.56], wL: [0.1, -0.1, 1], hR: [-0.42, 1.05, -0.12], lR: [-0.2, 0.12, 0.5] }, 'l'],
    [.43, { hipR: [0.2, -0.5, 0], sp: [0.2, -0.35, 0], ch: [0.1, -0.3, 0], hL: [-0.3, 1.0, 0.36], wL: [-0.9, -0.35, 0.3], hR: [-0.48, 1.0, -0.28], aL: [0.45, 0.4, 0, -0.45] }, 'l'],
    [.58, { hip: [0, -0.24, 0.2], hipR: [0.22, -0.58, 0], hL: [-0.38, 0.95, 0.14], eL: [0.6, 0.6, 0.4], wL: [-0.75, -0.32, -0.6] }, 'x'], [1, { hip: [0, -0.2, 0.17], hL: [-0.36, 0.98, 0.16], jaw: 0.1 }]),
  // returns right-high to left-low
  g2: clip([0, { hip: [0, -0.2, 0.05], hipR: [0.15, -0.5, 0], sp: [0.1, -0.3, 0], ch: [0, -0.25, 0], hL: [-0.32, 1.2, 0.2], eL: [0.6, 0.3, 0.4], wL: [-0.8, 0.3, -0.4], hR: [-0.45, 1.0, -0.2], eR: [-1, 0, -0.5], lL: [0.18, 0.12, -0.2], aL: [0.2, 0.4, 0, -0.2], lR: [-0.2, 0.12, 0.34], aR: [0, -0.1, 0, 0] }],
    [.17, { hip: [0, -0.12, 0], hipR: [0.0, -0.65, 0], sp: [-0.05, -0.38, 0], hL: [-0.2, 1.66, 0.08], eL: [0.8, 0, 0.5], wL: [-0.35, 0.8, -0.6], lL: [0.18, 0.2, 0.05] }, 'o'],
    [.27, { hip: [0, -0.18, 0.12], hipR: [0.12, -0.2, 0], sp: [0.12, -0.12, 0], ch: [0.05, -0.05, 0], hL: [-0.08, 1.5, 0.46], wL: [-0.7, 0.45, 0.6], lL: [0.18, 0.15, 0.44], jaw: 0.45 }, 'i'],
    [.34, { hip: [0, -0.23, 0.2], hipR: [0.18, 0.2, 0], sp: [0.18, 0.15, 0], ch: [0.08, 0.12, 0], hL: [0.28, 1.24, 0.54], eL: [0.9, 0, -0.5], wL: [0.1, -0.05, 1], hR: [-0.35, 1.12, 0.14], lL: [0.18, 0.12, 0.52] }, 'l'],
    [.43, { hipR: [0.2, 0.5, 0], sp: [0.2, 0.3, 0], ch: [0.1, 0.25, 0], hL: [0.6, 1.02, 0.24], wL: [0.9, -0.35, 0.25], hR: [-0.2, 1.18, 0.34], lR: [-0.2, 0.14, -0.2], aR: [0.45, -0.4, 0, -0.45] }, 'l'],
    [.58, { hip: [0, -0.25, 0.23], hipR: [0.22, 0.6, 0], hL: [0.62, 0.95, -0.06], wL: [0.6, -0.28, -0.75] }, 'x'], [1, { hip: [0, -0.2, 0.2], hL: [0.58, 0.98, -0.02], jaw: 0.1 }]),
  // two-handed overhead, leaving the ground, buried in the floor
  g3: clip([0, { hip: [0, -0.16, 0], hipR: [0.1, 0.2, 0], hL: [0.4, 1.3, 0.1], wL: [0.3, 0.8, 0.2], hR: [-0.1, 1.2, 0.3], lL: [0.18, 0.12, 0.15], lR: [-0.18, 0.12, -0.15] }],
    [.2, { hip: [0, 0.18, 0.02], hipR: [-0.2, 0, 0], sp: [-0.28, 0, 0], ch: [-0.25, 0, 0], hd: [0.05, 0, 0], jaw: 0.3, hL: [0.07, 1.98, -0.06], eL: [1, 0.3, 0.2], wL: [0, 0.3, -1], hR: [-0.06, 1.9, -0.12], eR: [-1, 0.3, 0.2], wR: [0, 0.3, -1], lL: [0.16, 0.42, -0.22], aL: [1, 0, 0, 0], lR: [-0.16, 0.56, -0.05], aR: [0.8, 0, 0, 0], sq: 1.06 }, 'o'],
    [.32, { hip: [0, 0.1, 0.1], hipR: [0.15, 0, 0], sp: [0.1, 0, 0], ch: [0.1, 0, 0], hL: [0.05, 1.78, 0.4], wL: [0, 0.75, 0.6], hR: [-0.03, 1.72, 0.33], lL: [0.18, 0.3, 0.3], aL: [0.1, 0, 0, 0] }, 'i'],
    [.42, { hip: [0, -0.36, 0.18], hipR: [0.45, 0, 0], sp: [0.42, 0, 0], ch: [0.25, 0, 0], hd: [0.3, 0, 0], jaw: 0.6, hL: [0.04, 0.88, 0.62], eL: [1, 0.2, -0.3], wL: [0, -0.5, 0.85], hR: [-0.03, 0.96, 0.52], eR: [-1, 0.2, -0.3], wR: [0, -0.5, 0.85], lL: [0.22, 0.12, 0.46], aL: [0, 0.2, 0, 0], lR: [-0.2, 0.15, -0.42], aR: [0.5, -0.3, 0, -0.5], sq: 0.93 }, 'l'],
    [.55, { hip: [0, -0.4, 0.18], hL: [0.04, 0.8, 0.6], sq: 1.0 }, 'x'], [.8, { hip: [0, -0.38, 0.17], jaw: 0.2 }], [1, { hip: [0, -0.22, 0.08], hipR: [0.2, 0, 0], sp: [0.15, 0, 0], ch: [0.05, 0, 0], hL: [0.3, 1.0, 0.3], hR: [-0.3, 1.05, 0.2], wL: [0.3, -0.2, 0.9] }]),
  run: clip([0, { hip: [0, -0.36, -0.1], hipR: [0.6, 0.5, 0], sp: [0.2, 0.3, 0], ch: [0, 0.25, 0], hd: [0.1, 0, 0], hL: [0.5, 1.0, -0.42], eL: [0.8, 0.5, -0.4], wL: [0.5, 0.25, -0.85], hR: [-0.2, 0.9, 0.5], lL: [0.18, 0.3, -0.5], aL: [1, 0, 0, 0], lR: [-0.16, 0.2, 0.3] }],
    [.2, { hL: [0.62, 1.0, 0.0], wL: [0.95, 0.15, -0.2], hipR: [0.5, 0.3, 0], lR: [-0.16, 0.14, 0.62], aR: [-0.2, 0, 0, 0], jaw: 0.5 }, 'i'],
    [.3, { hip: [0, -0.46, 0.05], hipR: [0.4, -0.2, 0], sp: [0.25, -0.2, 0], ch: [0.1, -0.2, 0], hL: [0.24, 0.86, 0.6], wL: [0.2, 0, 1], hR: [-0.5, 0.95, 0.0], lL: [0.2, 0.18, -0.72], aL: [1.1, 0.2, 0, -0.5] }, 'l'],
    [.4, { hipR: [0.35, -0.55, 0], sp: [0.25, -0.35, 0], ch: [0.1, -0.3, 0], hL: [-0.34, 0.88, 0.4], wL: [-0.95, 0.1, 0.2], hR: [-0.6, 1.0, -0.3] }, 'l'],
    [.6, { hip: [0, -0.48, 0.06], hL: [-0.42, 0.95, 0.12], eL: [0.6, 0.5, 0.4], wL: [-0.7, 0.25, -0.65] }, 'x'], [1, { hip: [0, -0.4, 0.0], jaw: 0.1 }]),
  air: clip([0, { hip: [0, 0.05, 0], hipR: [0.3, 0.3, 0], sp: [0.1, 0.2, 0], hd: [0.1, 0.3, 0], hL: [0.6, 1.3, -0.1], eL: [0.4, 0.2, -1], wL: [0.9, 0.05, -0.4], hR: [-0.5, 1.45, 0.1], lL: [0.14, 0.66, 0.12], aL: [0.8, 0, 0, 0], lR: [-0.13, 0.5, -0.16], aR: [1, 0, 0, 0] }],
    [.25, { hL: [0.68, 1.36, 0.08], wL: [1, 0, 0.1], hR: [-0.62, 1.36, 0.0], fR: [-0.8, 0, 0], jaw: 0.5 }, 'o'], [.75, { hL: [0.68, 1.34, 0.1], wL: [1, 0, 0.25] }], [1, { hL: [0.55, 1.4, 0], jaw: 0.1 }]),
  plunge: clip([0, { hip: [0, 0.1, -0.05], hipR: [0.1, 0, 0], sp: [-0.2, 0, 0], ch: [-0.2, 0, 0], hd: [0.45, 0, 0], jaw: 0.6, hL: [0.06, 1.66, 0.36], eL: [1, 0.4, 0], wL: [0, -1, 0.12], hR: [-0.05, 1.76, 0.34], eR: [-1, 0.4, 0], wR: [0, -1, 0.12], fL: [0, 0, 1], fR: [0, 0, 1], lL: [0.16, 0.6, -0.36], aL: [1.4, 0, 0, 0], lR: [-0.16, 0.72, -0.3], aR: [1.4, 0, 0, 0], kL: [0.5, 0, 1], kR: [-0.5, 0, 1] }], [.02, {}]),
  plungeEnd: clip([0, { hip: [0, -0.5, -0.04], hipR: [0.55, 0, 0], sp: [0.4, 0, 0], ch: [0.2, 0, 0], hd: [0.45, 0, 0], jaw: 0.5, hL: [0.06, 0.92, 0.4], eL: [1, 0.3, -0.2], wL: [0, -1, 0.15], hR: [-0.05, 1.02, 0.38], eR: [-1, 0.3, -0.2], wR: [0, -1, 0.15], fL: [0, 0, 1], fR: [0, 0, 1], lL: [0.28, 0.12, 0.2], aL: [0, 0.5, 0, 0], lR: [-0.24, 0.16, -0.26], aR: [0.7, -0.3, 0, -0.6], kL: [0.7, 0.2, 1], kR: [-0.5, 0, 1], sq: 0.86 }],
    [.12, { sq: 1.03 }, 'o'], [.6, { hip: [0, -0.46, -0.04], hd: [0.1, 0, 0], jaw: 0.1, sq: 1 }], [1, { hip: [0, -0.3, 0], hipR: [0.25, 0, 0], sp: [0.15, 0, 0], ch: [0, 0, 0], hL: [0.3, 1.05, 0.3], wL: [0.2, -0.2, 0.9], fL: [0, 0, 0], fR: [0, 0, 0], hR: [-0.3, 1.0, 0.15] }]),
  // ---- red form ----
  p1: clip([0, { hip: [0, -0.18, -0.06], hipR: [0.05, -0.5, 0], sp: [0.05, -0.3, 0], ch: [0, -0.2, 0], hd: [0.05, 0, 0], hR: [-0.34, 1.2, -0.26], eR: [-0.7, 0.3, -1], wR: [0.2, 0.9, 0.2], fR: [0, 0, 1], hL: [0.2, 1.42, 0.4], eL: [0.9, -0.4, 0], wL: [-0.3, 0.9, 0.2], lL: [0.2, 0.12, 0.26], lR: [-0.2, 0.12, -0.3], aR: [0, -0.7, 0, 0], aL: [0, 0, 0, 0] }],
    [.2, { hip: [0, -0.2, -0.1], hipR: [0, -0.7, 0], hR: [-0.38, 1.24, -0.36] }, 'o'], [.32, { hip: [0, -0.24, 0.2], hipR: [0.15, 0.45, 0], sp: [0.12, 0.35, 0], ch: [0.05, 0.35, 0], hR: [-0.02, 1.4, 0.78], eR: [-1, 0.1, -0.2], hL: [0.42, 1.2, -0.1], jaw: 0.5, lL: [0.2, 0.12, 0.44], aR: [0.5, -0.5, 0, -0.5], sq: 0.97 }, 'i'], [.5, { hip: [0, -0.25, 0.23], hR: [0.0, 1.4, 0.8], sq: 1 }, 'x'], [1, { hip: [0, -0.2, 0.1], hipR: [0.1, 0.1, 0], sp: [0.08, 0.1, 0], ch: [0, 0.05, 0], hR: [-0.28, 1.28, 0.34], hL: [0.3, 1.28, 0.3], jaw: 0 }]),
  p3: clip([0, { hip: [0, -0.2, 0], hipR: [0.05, -0.5, 0], sp: [0.05, -0.2, 0], hd: [0.05, 0, 0], hL: [0.36, 1.25, 0.2], hR: [-0.36, 1.2, 0.1], wL: [-0.3, 0.9, 0.2], wR: [0.3, 0.9, 0.2], lL: [0.14, 0.12, 0.12], lR: [-0.16, 0.2, -0.3], aL: [0, 0.6, 0, 0] }],
    [.22, { hip: [0.03, -0.06, 0], hipR: [-0.1, 0.1, 0.1], lR: [-0.18, 0.92, 0.06], aR: [0.6, 0, 0, 0], kR: [-0.4, 0.5, 1], hL: [0.42, 1.45, 0.0] }, 'o'], [.38, { hip: [0.05, -0.03, 0.12], hipR: [-0.45, 0.75, 0.25], sp: [-0.25, 0.1, 0], ch: [-0.15, 0, 0], hd: [0.05, 0, 0], jaw: 0.6, lR: [-0.05, 1.38, 0.86], aR: [-0.5, 0, 0, 0], hL: [0.55, 1.1, -0.3], hR: [-0.52, 1.05, -0.2], aL: [0.3, 1.1, 0, -0.3] }, 'i'],
    [.58, { lR: [-0.05, 1.42, 0.88] }, 'x'], [.8, { hip: [0, -0.1, 0.12], hipR: [0, 0.3, 0], sp: [0, 0, 0], ch: [0, 0, 0], lR: [-0.18, 0.55, 0.46], jaw: 0.1 }], [1, { hip: [0, -0.18, 0.15], lR: [-0.2, 0.12, 0.4], aR: [0, 0, 0, 0], hL: [0.3, 1.28, 0.3], hR: [-0.3, 1.25, 0.2] }]),
  pRun: clip([0, { hip: [0, 0.02, 0], hipR: [0.4, 0, 0], sp: [0.2, 0, 0], hd: [0.1, 0, 0], hL: [0.5, 1.2, -0.3], hR: [-0.34, 1.2, -0.3], wL: [-0.2, 0.9, 0.2], wR: [0.2, 0.9, 0.2], lL: [0.14, 0.3, -0.5], aL: [1.2, 0, 0, 0], lR: [-0.12, 0.6, 0.1] }],
    [.3, { hip: [0, 0.16, 0.2], hipR: [-0.15, 0.3, 0], sp: [-0.1, 0.1, 0], jaw: 0.6, lR: [-0.08, 0.72, 0.38], aR: [1.2, 0, 0, 0], kR: [0, 0.9, 1], lL: [0.14, 0.26, -0.62], hR: [-0.1, 1.3, 0.55], hL: [0.6, 1.15, -0.3], sq: 1.05 }, 'i'], [.7, { sq: 1 }], [1, { hip: [0, -0.1, 0], hipR: [0.2, 0, 0], lR: [-0.16, 0.2, 0.3], aR: [0, 0, 0, 0], jaw: 0.1 }]),
  pAir: clip([0, { hip: [0, 0.06, 0], hipR: [0, 0, 0.3], sp: [0, 0, 0.2], hL: [0.5, 1.4, 0], hR: [-0.5, 1.2, 0], lL: [0.12, 0.62, 0.04], aL: [0.9, 0, 0, 0], lR: [-0.5, 0.85, 0.1], aR: [0.2, 0, 0, 0], jaw: 0.5 }], [.25, { hipR: [0, 0, 0.55], sp: [0, 0, 0.25], lR: [-0.9, 1.05, 0.1], kR: [0, 0.4, 1], hL: [0.62, 1.2, -0.1], hR: [-0.3, 1.5, 0.3] }, 'o'], [.75, {}], [1, { hipR: [0.1, 0, 0], sp: [0, 0, 0], lR: [-0.2, 0.5, 0], jaw: 0.1 }]),
  pDive: clip([0, { hip: [0, 0.05, -0.1], hipR: [-0.55, 0.35, 0], sp: [0.25, 0.1, 0], ch: [0.15, 0, 0], hd: [0.35, 0, 0], jaw: 0.6, lR: [-0.06, 0.18, 0.62], aR: [0.25, 0, 0, 0], lL: [0.14, 0.72, 0.12], aL: [0.9, 0, 0, 0], kL: [0.3, 0.6, 1], hL: [0.6, 1.5, -0.3], hR: [-0.5, 1.2, -0.35], wL: [0, 0.9, 0.2], wR: [0, 0.9, 0.2] }], [.02, {}]),
};
CLIPS.p2 = CLIPS.p1.map(([t, p, e]) => [t, mirror(p), e]); CLIPS.pDiveEnd = clip([0, { ...{ hip: [0, -0.52, -0.05], hipR: [0.5, 0.2, 0], sp: [0.3, 0, 0], ch: [0.1, 0, 0], hd: [0.05, 0, 0], jaw: 0.5, hR: [-0.1, 0.16, 0.42], eR: [-1, 0.4, 0], fR: [0, -1, 0], hL: [0.62, 1.15, -0.35], eL: [0.6, 0.4, -0.6], wL: [0, 0.9, 0.3], lL: [0.32, 0.12, 0.18], aL: [0, 0.6, 0, 0], lR: [-0.26, 0.15, -0.34], aR: [0.7, -0.3, 0, -0.6], kL: [0.8, 0.2, 1], kR: [-0.6, 0, 1], sq: 0.86 } }], [.12, { sq: 1.03 }, 'o'], [.6, { sq: 1, jaw: 0.1 }], [1, { hip: [0, -0.25, 0], hipR: [0.2, 0, 0], sp: [0.1, 0, 0], hR: [-0.35, 1.0, 0.1], fR: [0, 0, 0], hL: [0.42, 1.05, 0] }]);
// 変身: curls in on himself, then bursts open
const CURL = { hip: [0, -0.34, -0.05], hipR: [0.35, 0, 0], sp: [0.45, 0, 0], ch: [0.35, 0, 0], hd: [0.75, 0, 0], jaw: 0.1, hL: [-0.06, 1.12, 0.3], eL: [1, -0.1, 0.2], hR: [0.08, 1.2, 0.27], eR: [-1, -0.1, 0.2], wL: [-0.2, 0.9, 0.2], wR: [0.2, 0.9, 0.2], lL: [0.24, 0.12, 0.08], lR: [-0.24, 0.12, -0.06], aL: [0, 0.4, 0, 0], aR: [0, -0.4, 0, 0], kL: [0.6, 0, 1], kR: [-0.6, 0, 1] };
CLIPS.henshin = clip([0, { hip: [0, -0.08, 0], hL: [0.4, 1.0, 0.1], hR: [-0.4, 1.0, 0.1] }], [.14, CURL, 'o'], [.36, { hip: [0, -0.4, -0.05], sq: 0.94 }, 'i'], [.46, { hip: [0, 0.06, 0], hipR: [-0.12, 0, 0], sp: [-0.3, 0, 0], ch: [-0.3, 0, 0], hd: [-0.5, 0, 0], jaw: 0.7, hL: [0.6, 1.3, -0.18], eL: [0.6, -0.8, -0.5], fL: [0.5, 0.6, 0.2], hR: [-0.6, 1.3, -0.18], eR: [-0.6, -0.8, -0.5], fR: [-0.5, 0.6, 0.2], lL: [0.28, 0.12, 0.04], lR: [-0.28, 0.12, -0.04], sq: 1.08 }, 'x'], [.75, { sq: 1.0 }], [1, { hip: [0, -0.02, 0], hipR: [0, 0, 0], sp: [-0.06, 0, 0], ch: [-0.08, 0, 0], hd: [0, 0, 0], jaw: 0, hL: [0.47, 0.98, 0.08], hR: [-0.47, 0.98, 0.08], fL: [0, 0, 0], fR: [0, 0, 0], eL: [1, 0.1, -0.7], eR: [-1, 0.1, -0.7] }]);

const LAST = Symbol(); const tmpA = new Float32Array(N), tmpB = new Float32Array(N), tmpC = new Float32Array(N);
// Keeps motion continuous when the state changes: the difference to the new pose fades out instead of popping.
function settle(R, T, tag, dt, half) {
  if (!R.an) R.an = { out: T.slice(), off: new Float32Array(N), tag, o: {} }; const A = R.an;
  if (tag !== A.tag) { for (let i = 0; i < N; i++) A.off[i] = A.out[i] - T[i]; A.tag = tag; A.half = half; }
  const d = Math.pow(0.5, dt / (A.half || 0.05)); for (let i = 0; i < N; i++) { A.off[i] *= d; A.out[i] = T[i] + A.off[i]; } return open(A.out, A.o);
}
export function copyPose(from, to) { if (from.an) { to.an = { out: from.an.out.slice(), off: new Float32Array(N), tag: from.an.tag, o: {} }; } }

// st: { mode, speed, phase, vy, glide, t, attack, attackT, crouchK, skid, swingPhase, wallSide, wallV, quadK, flip, spin, lean, foot(x,z) }
export function poseHero(R, st, dt) {
  const D = R.devil, T = tmpC; let tag, half = 0.045;
  if (st.mode === 'ground') {
    const v = st.speed; tag = 'g';
    if (v < 0.35) { idle(st.t, D, T); tag = 'idle'; half = 0.08; }
    else {
      const stand = D ? DSTAND : WSTAND, wr = clamp((v - 2.8) / 1.8, 0, 1);
      if (wr < 1) walk(st.phase, v, stand, tmpA); if (wr > 0) run(st.phase, v, stand, tmpB, D); mix(wr < 1 ? tmpA : tmpB, wr > 0 ? tmpB : tmpA, wr, T);
      if (st.quadK > 0.01) { gallop(st.phase, v, stand, tmpA, D); const q = st.quadK * st.quadK * (3 - 2 * st.quadK); mix(T, tmpA, q, T); add(T, 'hip', 0, S(q * PI) * 0.08, 0); }
      if (st.lean) { add(T, 'hd', 0, -st.lean * 0.5, st.lean * 0.5); }
    }
    if (st.skid > 0.3) { T.set(SKID); tag = 'skid'; }
  } else if (st.mode === 'swing') { HANG(st.swingPhase, T); tag = 'swing'; half = 0.06; }
  else if (st.mode === 'wall') {
    run(st.phase, 9, D ? DSTAND : WSTAND, T, D); tag = 'wall'; half = 0.05;
    if (st.wallV) { set(T, 'hd', -0.5, 0, 0); } else { const s = st.wallSide > 0 ? 'R' : 'L', x = s === 'L' ? 1 : -1; if (s === 'R' || D) { set(T, 'h' + s, 0.6 * x, 1.3, 0.12 + S(st.phase) * 0.12); set(T, 'f' + s, 0.8 * x, 0.3, 0.3); } }
  } else {
    const v = st.vy; tag = 'air'; half = 0.07;
    if (v > 3) mix(APEX, RISE, clamp((v - 3) / 7, 0, 1), T); else if (st.glide) mix(APEX, GLIDE, clamp((3 - v) / 6, 0, 1), T); else mix(APEX, FALL, clamp((3 - v) / 11, 0, 1), T);
    const fl = S(st.t * 9); if (st.glide) { add(T, 'hL', 0, fl * 0.02, 0); add(T, 'hR', 0, -fl * 0.02, 0); add(T, 'lL', 0, fl * 0.03, 0); add(T, 'lR', 0, -fl * 0.03, 0); } else if (v < -8) { add(T, 'lL', 0, 0, fl * 0.05); add(T, 'lR', 0, 0, -fl * 0.05); }
    if (st.flip) { const k = clamp(S(clamp(st.flip / TAU, 0, 1) * PI) * 2.2, 0, 1); mix(T, TUCK, k, T); }
    if (D && !st.flip) set(T, 'wL', 0, 0.2, 1);
  }
  if (st.crouchK > 0.02 && !st.attack) { mix(T, D ? DCROUCH : CROUCH, st.crouchK, T); if (st.crouchK > 0.6) { tag = 'land'; half = 0.018; } }
  if (st.attack && CLIPS[st.attack]) {
    const loc = tmpB; loc.set(T); play(CLIPS[st.attack], st.attackT, T); const hold = st.attack === 'air' || st.attack === 'pAir' || st.attack === 'plunge' || st.attack === 'pDive' || st.attack === 'henshin';
    const out = hold ? 0 : clamp((st.attackT - 0.7) / 0.3, 0, 1); if (out > 0) mix(T, loc, out * out * (3 - 2 * out), T); tag = 'a:' + st.attack; half = 0.02;
  }
  const p = settle(R, T, tag, dt, half);
  // stand on uneven ground: each foot finds its own height, hips follow the lower one
  if (st.foot && st.mode === 'ground' && st.speed < 1.2 && !st.quadK) { const f = clamp(1 - st.speed, 0, 1), l = clamp(st.foot(p.lL[0], p.lL[2]), -0.3, 0.3) * f, r = clamp(st.foot(p.lR[0], p.lR[2]), -0.3, 0.3) * f; p.lL[1] += l; p.lR[1] += r; p.hip[1] += Math.min(l, r, 0) * 0.9; }
  R.apply(p, dt);
  // whole-body flips, spins and leans, around the belly
  const b = R.body, cy = 1.0; b.rotation.set((st.flip || 0) + (st.wallV ? -1.12 : 0), st.spin || 0, st.lean || 0, 'YXZ'); b.position.set(0, st.wallV ? 0.1 : cy, 0); const c = st.wallV ? [0, -0.1, 0.34] : [0, -cy, 0];
  const v = b.position, e = b.quaternion, x = c[0], y = c[1], z = c[2], qx = e.x, qy = e.y, qz = e.z, qw = e.w, ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  const ox = ix * qw + iw * -qx + iy * -qz - iz * -qy, oy = iy * qw + iw * -qy + iz * -qx - ix * -qz, oz = iz * qw + iw * -qz + ix * -qy - iy * -qx; if (st.wallV) { v.y += y; v.z += z; } else { v.x += ox; v.y += oy; v.z += oz; }
}

// ---------- UFO crew ----------
const STALK = pose({ hip: [0, -0.12, 0], hipR: [0.14, 0, 0], sp: [0.14, 0, 0], ch: [0.08, 0, 0], hd: [0.02, 0, 0], hL: [0.42, 1.02, 0.18], hR: [-0.42, 1.02, 0.18], eL: [1, 0.2, -0.5], eR: [-1, 0.2, -0.5], wL: [-0.2, 0.3, 1], wR: [0.2, 0.3, 1], fL: [-0.1, -0.5, 0.5], fR: [0.1, -0.5, 0.5] });
const POISE = pose({ hip: [0.03, -0.03, 0], hipR: [0, 0, -0.07], sp: [-0.04, 0, 0.05], hL: [0.36, 0.98, -0.02], hR: [-0.36, 0.98, 0.04], wL: [0, 0.2, 1], wR: [0, 0.2, 1] }), BRAWN = pose({ hip: [0, -0.08, 0], sp: [0.08, 0, 0], ch: [0.06, 0, 0], hL: [0.5, 1.0, 0.1], hR: [-0.5, 1.0, 0.1], eL: [1, 0.2, -0.4], eR: [-1, 0.2, -0.4], wL: [-0.3, 0.2, 1], wR: [0.3, 0.2, 1], lL: [0.25, 0.12, 0.03], lR: [-0.25, 0.12, -0.03] });
const STANCE = { A: STALK, B: BRAWN, C: POISE, D: BRAWN, E: POISE, F: STALK };
const WIND = { claw: pose({ hip: [0, -0.2, -0.14], hipR: [-0.08, -0.6, 0], sp: [-0.05, -0.35, 0], ch: [-0.1, -0.25, 0], hd: [0.05, 0.05, 0], hR: [-0.44, 1.72, -0.3], eR: [-0.8, 0, -0.8], fR: [-0.1, 0.9, 0.2], wR: [0.6, 0, 0.6], hL: [0.22, 1.25, 0.42], fL: [0, 0.2, 0.7], lL: [0.2, 0.12, 0.26], lR: [-0.2, 0.12, -0.32], aR: [0, -0.6, 0, 0] }),
  kick: pose({ hip: [0.04, -0.08, -0.08], hipR: [-0.1, -0.5, 0.1], sp: [0, -0.1, 0], hL: [0.4, 1.35, 0.25], hR: [-0.4, 1.3, 0.2], fL: [0, 0.6, 0.3], fR: [0, 0.6, 0.3], lL: [0.12, 0.12, 0.05], lR: [-0.2, 0.85, 0.05], aR: [0.8, 0, 0, 0], kR: [-0.5, 0.6, 1] }),
  smash: pose({ hip: [0, 0.0, -0.1], hipR: [-0.22, 0, 0], sp: [-0.25, 0, 0], ch: [-0.2, 0, 0], hd: [0.1, 0, 0], hL: [0.12, 1.85, -0.12], hR: [-0.12, 1.85, -0.12], eL: [1, 0.2, 0.2], eR: [-1, 0.2, 0.2], fL: [0, 0.6, -0.6], fR: [0, 0.6, -0.6], lL: [0.22, 0.12, 0.2], lR: [-0.22, 0.14, -0.24] }) };
const HIT = { claw: clip([0, WIND.claw], [.22, { hip: [0, -0.26, 0.24], hipR: [0.25, 0.4, 0], sp: [0.25, 0.3, 0], ch: [0.1, 0.25, 0], hR: [-0.02, 1.15, 0.68], eR: [-1, 0.2, 0], fR: [0.2, -0.5, 0.6], hL: [0.5, 1.1, -0.2], lL: [0.2, 0.12, 0.5], aR: [0.5, -0.4, 0, -0.5] }, 'i'], [.5, { hR: [0.3, 0.9, 0.42], hipR: [0.28, 0.65, 0] }, 'x'], [1, {}]),
  kick: clip([0, WIND.kick], [.22, { hip: [0.05, -0.02, 0.12], hipR: [-0.35, 0.7, 0.25], sp: [-0.2, 0.1, 0], hd: [0, 0, 0], lR: [-0.05, 1.3, 0.9], aR: [-0.3, 0, 0, 0], hL: [0.55, 1.1, -0.25], hR: [-0.5, 1.1, -0.2], aL: [0.3, 1, 0, -0.3] }, 'i'], [.6, {}], [1, { lR: [-0.2, 0.3, 0.45], hipR: [0, 0.3, 0] }]),
  smash: clip([0, WIND.smash], [.24, { hip: [0, -0.34, 0.2], hipR: [0.45, 0, 0], sp: [0.4, 0, 0], ch: [0.2, 0, 0], hL: [0.1, 0.78, 0.66], hR: [-0.1, 0.78, 0.66], eL: [1, 0.2, -0.2], eR: [-1, 0.2, -0.2], fL: [0, -0.8, 0.4], fR: [0, -0.8, 0.4], lL: [0.24, 0.12, 0.4] }, 'i'], [1, { hip: [0, -0.38, 0.2] }, 'x']) };
const STYLE = { A: 'claw', B: 'smash', C: 'kick', D: 'smash', E: 'kick', F: 'claw' };
const HURT = pose({ hip: [0, -0.1, -0.18], hipR: [-0.35, 0.3, 0], sp: [-0.35, 0.1, 0.1], ch: [-0.25, 0, 0], hd: [-0.55, 0.2, 0], hL: [0.6, 1.5, 0.25], hR: [-0.55, 1.35, 0.35], eL: [0.6, -0.6, -0.5], eR: [-0.6, -0.6, -0.5], lL: [0.24, 0.12, 0.3], lR: [-0.2, 0.14, -0.4], aL: [-0.2, 0.2, 0, 0], aR: [0.4, -0.2, 0, -0.4] });
const FLUNG = pose({ hip: [0, 0.05, -0.1], hipR: [-0.3, 0, 0], sp: [0.4, 0, 0], ch: [0.35, 0, 0], hd: [0.5, 0, 0], hL: [0.5, 1.4, 0.55], hR: [-0.45, 1.25, 0.6], lL: [0.24, 0.55, 0.62], lR: [-0.2, 0.4, 0.55], aL: [0.2, 0, 0, 0], aR: [0.5, 0, 0, 0] });
const BEAM = pose({ hip: [0, 0.03, 0], sp: [-0.12, 0, 0], ch: [-0.12, 0, 0], hd: [-0.15, 0, 0], hL: [0.56, 1.05, 0.05], hR: [-0.56, 1.05, 0.05], fL: [0.4, -0.5, 0.3], fR: [-0.4, -0.5, 0.3], eL: [0.4, -0.2, -1], eR: [-0.4, -0.2, -1], lL: [0.09, 0.02, 0.0], lR: [-0.1, 0.1, -0.1], aL: [1.1, 0, 0, 0], aR: [1.25, 0, 0, 0] });
export function poseDemon(R, st, dt) {
  const ty = R.type, base = STANCE[ty], sty = STYLE[ty], T = tmpC; let tag = st.state, half = 0.06;
  if (st.state === 'windup') { const k = 1 - (1 - clamp(st.k * 1.6, 0, 1)) ** 3; mix(base, WIND[sty], k, T); add(T, 'hip', 0, -0.05 * clamp(st.k * 3 - 2, 0, 1), 0); half = 0.05; }
  else if (st.state === 'strike') { play(HIT[sty], clamp(st.st / 0.35, 0, 1), T); half = 0.012; }
  else if (st.state === 'recover') { mix(HIT[sty][HIT[sty].length - 1][1], base, clamp(st.st / 0.5, 0, 1), T); tag = 'strike'; }
  else if (st.state === 'stun') { mix(HURT, base, clamp(st.st / 0.45 - 0.35, 0, 1), T); half = 0.012; }
  else if (st.state === 'launched') { T.set(FLUNG); const f = S(st.t * 26) * 0.08; add(T, 'hL', 0, f, 0); add(T, 'hR', 0, -f, 0); add(T, 'lL', 0, -f, 0); half = 0.02; }
  else if (st.state === 'spawn') { T.set(BEAM); add(T, 'hL', 0, S(st.t * 3) * 0.03, 0); add(T, 'hR', 0, S(st.t * 3 + 1) * 0.03, 0); if (st.k > 0.9) mix(T, CROUCH, (st.k - 0.9) * 6, T); }
  else {
    const v = st.speed; tag = 'move'; const wr = clamp((v - 2.6) / 1.6, 0, 1);
    if (v < 0.3) { T.set(base); const b = S(st.t * 2.4 + R.id); add(T, 'ch', b * 0.03, 0, 0); add(T, 'hL', 0, b * 0.02, 0); add(T, 'hR', 0, b * 0.015, 0); add(T, 'hd', 0, S(st.t * 0.9 + R.id) * 0.25, 0.08 * S(st.t * 0.6 + R.id)); }
    else { walk(st.phase, v, base, tmpA); if (wr > 0) { run(st.phase, v, base, tmpB, true); if (ty === 'A' || ty === 'F') { set(tmpB, 'hL', 0.4, 0.9, -0.3); set(tmpB, 'hR', -0.4, 0.9, -0.3); add(tmpB, 'sp', 0.15, 0, 0); } mix(tmpA, tmpB, wr, T); } else T.set(tmpA); }
  }
  R.apply(settle(R, T, tag, dt, half), dt);
}
