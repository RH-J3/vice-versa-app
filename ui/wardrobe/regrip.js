// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS: two shapes of the 3D library hang on the wrong bones (Lucia's police shoulder holster had its straps on the
// feet, the helmet camera no bone of the head), so on a standing character they were drawn torn or beside their place.
// They take the grip of the body's nearest skin instead: each point moves as the skin under it does, a hard piece as one.
// Found by putting all 1,359 shapes the page can ask for on a standing character and measuring every triangle; three more
// can't be mended, their files don't say where they belong (NO_3D in engine/extras_gear.py: no preview of those).
export const NAME = 'regrip';
export const WRONG = /\/(camerahelmet_fr1_000|holstersshoulderpolice_fr1_000)_[a-z0-9_]+\.glb/;

const skins = root => { const out = []; root.traverse(o => { if (o.isSkinnedMesh) out.push(o); }); return out; };
// a mesh's own space -> the world, in the pose the file was made in
const restOf = (T, o) => new T.Matrix4().multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]);
const heaviest = (G, i) => { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = G.skinWeight.getComponent(i, k); if (x > w) { w = x; b = G.skinIndex.getComponent(i, k); } } return b; };

// the body's skin at rest: its points in cells of 6 cm, each with the bones it moves with (the face's own count as the head)
function skinOf(T, root) {
  const cells = new Map(), pts = [], v = new T.Vector3(), bones = new Map();
  for (const o of skins(root)) {
    const G = o.geometry.attributes, M = restOf(T, o), names = o.skeleton.bones.map(b => { bones.has(b.name) || bones.set(b.name, b); return /^(FB_|EarRig)/.test(b.name) ? 'SKEL_Head' : b.name; });
    for (let i = 0; i < G.position.count; i += 2) {
      v.fromBufferAttribute(G.position, i).applyMatrix4(M);
      const on = []; for (let k = 0; k < 4; k++) { const w = G.skinWeight.getComponent(i, k); if (w > 0.02) on.push([names[G.skinIndex.getComponent(i, k)], w]); }
      const key = `${Math.floor(v.x / .06)},${Math.floor(v.y / .06)},${Math.floor(v.z / .06)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(pts.length); pts.push([v.x, v.y, v.z, on]);
    }
  }
  return {cells, pts, bones};
}
// how the skin round a place moves: {bone: weight} of its four nearest points
function gripAt(S, x, y, z) {
  const near = [], [cx, cy, cz] = [x, y, z].map(a => Math.floor(a / .06));
  for (let r = 0; r < 8; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
      for (const n of S.cells.get(`${cx + i},${cy + j},${cz + k}`) || []) { const p = S.pts[n]; near.push([Math.hypot(p[0] - x, p[1] - y, p[2] - z), p[3]]); }
    }
    if (near.length >= 4 && r) break;               // (one ring more than the first find: a nearer one may be next door)
  }
  const on = new Map();
  for (const [d, ws] of near.sort((a, b) => a[0] - b[0]).slice(0, 4)) for (const [b, w] of ws) on.set(b, (on.get(b) || 0) + w / (d + .004));
  return on;
}
const top4 = on => { const a = [...on].sort((x, y) => y[1] - x[1]).slice(0, 4), s = a.reduce((n, x) => n + x[1], 0); return a.map(([b, w]) => [b, w / s]); };

// obj: a file just read, body: the character's body as its file has it, url: the file's. true when it got another grip
export function regrip(T, obj, body, url) {
  if (!body || !WRONG.test(decodeURIComponent(url))) return false;
  obj.updateWorldMatrix(true, true); body.updateWorldMatrix(true, true);
  const S = skinOf(T, body), v = new T.Vector3(), same = ['SKEL_Spine3', 'SKEL_Head', 'SKEL_Pelvis', 'SKEL_ROOT'].find(n => obj.getObjectByName(n) && S.bones.has(n));
  if (!same || S.pts.length < 500) return false;
  // each file stands round its own middle: from this one's place to the body's, by a bone both have
  const D = S.bones.get(same).matrixWorld.clone().multiply(obj.getObjectByName(same).matrixWorld.clone().invert());
  for (const o of skins(obj)) {
    const G = o.geometry.attributes, n = G.position.count, M = D.clone().multiply(restOf(T, o)), used = new Set(), grips = [];
    for (let i = 0; i < n; i++) used.add(heaviest(G, i));
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(G.position, i).applyMatrix4(M); grips.push(gripAt(S, v.x, v.y, v.z)); }
    if (used.size < 3) {                            // hard, on one bone: it stays hard
      const all = new Map(); for (const g of grips) for (const [b, w] of g) all.set(b, (all.get(b) || 0) + w);
      grips.fill(new Map([top4(all)[0] || ['SKEL_Spine3', 1]]));
    }
    const names = [], idx = new Uint16Array(n * 4), wts = new Float32Array(n * 4);
    grips.forEach((g, i) => top4(g).forEach(([b, w], k) => { let j = names.indexOf(b); if (j < 0) j = names.push(b) - 1; idx[i * 4 + k] = j; wts[i * 4 + k] = w; }));
    // bones of the body's names at the places they have there: putting the piece on (viewer3d.js bindToBase) takes the body's own
    const bones = names.map(name => { const b = new T.Bone(), at = S.bones.get(name); b.name = name; if (at) at.matrixWorld.decompose(b.position, b.quaternion, b.scale); obj.add(b); b.updateMatrixWorld(true); return b; });
    for (const x of ['joints_1', 'weights_1']) o.geometry.deleteAttribute(x);
    o.geometry.setAttribute('skinIndex', new T.BufferAttribute(idx, 4)); o.geometry.setAttribute('skinWeight', new T.BufferAttribute(wts, 4));
    o.bind(new T.Skeleton(bones, bones.map(b => b.matrixWorld.clone().invert().multiply(M))), new T.Matrix4());
  }
  return true;
}
