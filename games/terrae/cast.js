// TERRÆ — the cast: loads the sculpted models and gives each its cloth, hair and tail behaviour.
import { THREE, toon } from './lib.js';
import { loadModel, Rig } from './rig.js';
import { copyPose } from './anim.js';
const V = () => new THREE.Vector3();
export const VARIANTS = ['A', 'B', 'C', 'D', 'E', 'F'];
export async function loadCast(onProgress = () => {}) {
  const names = ['wanderer', 'devil', 'face', 'saur', ...VARIANTS.map((l) => 'crew_' + l.toLowerCase())], M = {}; let done = 0;
  await Promise.all(names.map(async (n) => { M[n] = await loadModel(`./${n}.glb`); onProgress(++done / names.length); }));
  M.rig = (m, ol) => new Rig(m, { ol }); return M;
}
function marker(R, bone, p) { const o = new THREE.Object3D(); o.position.set(...p); R.B[bone].add(o); return o; }
export function buildHero(M) {
  const R = new Rig(M.wanderer); R.devil = false;
  R.addSpring('hoodA', [0, 1, -0.35], { stiff: 210, damp: 13, max: 0.3 }); R.addSpring('hoodB', [0, 0.5, -1], { stiff: 120, damp: 9, max: 0.5 });
  for (const [n, d] of [['colL', [1, -0.7, 0]], ['colR', [-1, -0.7, 0]], ['colF', [0, -0.8, 0.7]], ['colB', [0, -0.8, -0.7]]]) R.addSpring(n, d, { stiff: 150, damp: 10, max: 0.45 });
  for (const [n, d] of [['skL', [0.4, -1, 0]], ['skR', [-0.4, -1, 0]], ['skF', [0, -1, 0.3]], ['skB', [0, -1, -0.3]]]) R.addSpring(n, d, { stiff: 110, damp: 9, max: 0.6 });
  R.swordBase = marker(R, 'sword', [0, 0, 0.16]); R.swordTip = marker(R, 'sword', [0, 0, 1.17]); R.fistL = marker(R, 'haL', [0, -0.12, 0]); R.fistR = marker(R, 'haR', [0, -0.12, 0]); return R;
}
export function buildDevil(M) {
  const R = new Rig(M.devil); R.devil = true; for (let i = 0; i < 7; i++) R.addSpring('tail' + i, [0, -0.32, -1], { stiff: 62 - i * 5, damp: 6, max: 0.42 });
  R.addSpring('hairL', [0.5, -1, 0], { stiff: 90, damp: 8, max: 0.6 }); R.addSpring('hairR', [-0.5, -1, 0], { stiff: 90, damp: 8, max: 0.6 }); R.addSpring('hairB', [0, -1, -0.4], { stiff: 90, damp: 8, max: 0.6 }); R.addSpring('star', [0, 1, 0], { stiff: 130, damp: 5, max: 0.7 });
  R.addSpring('colL', [1, -0.7, 0], { stiff: 170, damp: 11, max: 0.4 }); R.addSpring('colR', [-1, -0.7, 0], { stiff: 170, damp: 11, max: 0.4 });
  R.fistL = marker(R, 'haL', [0, -0.15, 0]); R.fistR = marker(R, 'haR', [0, -0.15, 0]); R.swordBase = R.fistR; R.swordTip = marker(R, 'elR', [0, 0, 0]); return R;
}
let ids = 0; const pool = {};
export function buildDemon(M, vi) {
  const type = VARIANTS[vi % 6], R = (pool[type] ||= []).pop() || (() => { const r = new Rig(M['crew_' + type.toLowerCase()], { ol: 0.013 }); r.type = type; r.id = ids++; r.addSpring('colL', [1, -0.4, 0], { stiff: 170, damp: 12, max: 0.35 }); r.addSpring('colR', [-1, -0.4, 0], { stiff: 170, damp: 12, max: 0.35 }); return r; })();
  R.an = null; R.springs.forEach((s) => { s.p = null; s.v.set(0, 0, 0); }); R.root.rotation.set(0, 0, 0); R.tone(1); return R;
}
export function freeDemon(R) { (pool[R.type] ||= []).push(R); }
export { copyPose };
