// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): somebody's face on the head of another person's 3D file (used by viewer.js as soon as that file is read).
//
// Some 180 of the game's people are in none of the public 3D files. Their heads are public all the same: a plainer model of nearly each one
// in the 3D library (engine/extras_more.py) and the picture of their skin in its collection (engine/extras_skins.py). Every head of
// the game is one and the same mesh with its points in other places, on one and the same layout of the picture. So a file with the
// right body lends its head: each point goes as far as it is from that person's model to theirs, the neck stays on the body, and
// their skin goes on. face, as viewer.js is told about somebody, says what comes from where:
//   skin {url}                the picture of their skin
//   to, from {url, meshopt}   the library's model of their head, and of the head this file has
//   head {url, meshopt}       or another file, with a body of its own, that has their very head
//   places {from, to}         or where the same places are on the two faces (metres; viewer-fit.js bend): there is no model of theirs, or it can't be had
// No DOM but for the picture; three.js, the reader and bend come as arguments, so that Node can test it.
export const NAME = 'viewer-face';
const HEAD = /_379efcef$/;                                                  // the game's shader for the skin of a face
const INSIDE = /_210fbc6a$/;                                                // ... and the one for the inside of the mouth (the body's too)
const NECK = 0.06, UNDER = 0.025, ONE = 5e4;                                // how far up the neck gives way; what is under the jaw; points this near (a 50th of a millimetre) are one
export const SIZE = 1024;                                                   // the picture's side: most of these are 256 wide, and a face is looked at from near by

const matOf = o => [].concat(o?.material || [])[0];
export function headOf(root) {
  let head = null;
  root?.traverse(o => { if (!head && o.isSkinnedMesh && HEAD.test(matOf(o)?.name || '') && o.geometry?.getAttribute('uv') && o.geometry.index) head = o; });
  return head;
}

// for a place on the picture: which triangle of a mesh is there and how much of each of its corners, [a, b, c, how much of a, of b, of c].
// UV: two numbers a point, I: the triangles. Where none is, the nearest one round there is taken, at its edge
export function finder(UV, I, N = 256) {
  const cells = new Map(), cell = x => Math.max(0, Math.min(N - 1, Math.floor(x * N)));
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 2, I[t + 1] * 2, I[t + 2] * 2];
    const x0 = cell(Math.min(UV[a], UV[b], UV[c])), x1 = cell(Math.max(UV[a], UV[b], UV[c])), y0 = cell(Math.min(UV[a + 1], UV[b + 1], UV[c + 1])), y1 = cell(Math.max(UV[a + 1], UV[b + 1], UV[c + 1]));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * N + x, l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]); }
  }
  return (u, v) => {
    const cx = cell(u), cy = cell(v);
    let best = null, off = Infinity;
    for (let r = 0; r < 4 && off > 1e-9; r++) for (let y = Math.max(0, cy - r); y <= Math.min(N - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(N - 1, cx + r); x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      for (const t of cells.get(y * N + x) || []) {
        const a = I[t] * 2, b = I[t + 1] * 2, c = I[t + 2] * 2, bx = UV[b] - UV[a], by = UV[b + 1] - UV[a + 1], cx1 = UV[c] - UV[a], cy1 = UV[c + 1] - UV[a + 1], D = bx * cy1 - cx1 * by;
        if (Math.abs(D) < 1e-14) continue;
        let p = ((u - UV[a]) * cy1 - cx1 * (v - UV[a + 1])) / D, q = (bx * (v - UV[a + 1]) - (u - UV[a]) * by) / D, s = 1 - p - q;
        const low = Math.min(p, q, s), d = low >= -1e-6 ? 0 : -low;
        if (d >= off) continue;
        if (d) { p = Math.max(0, p); q = Math.max(0, q); s = Math.max(0, s); const k = p + q + s; p /= k; q /= k; s /= k; }
        off = d; best = [I[t], I[t + 1], I[t + 2], s, p, q];
      }
    }
    return best;
  };
}
const put = (P, hit, out, i, sign) => { for (let k = 0; k < 3; k++) out[i * 3 + k] += sign * (P[hit[0] * 3 + k] * hit[3] + P[hit[1] * 3 + k] * hit[4] + P[hit[2] * 3 + k] * hit[5]); };

// a head as numbers: P its points (metres), UV where they are on the picture, I its triangles, of: for each point the first one at that place.
// The library's models stand where their bones put them (bones true), the files' points are in the space every file shares as they are
export function read(THREE, o, bones = false) {
  const g = o.geometry, p = g.getAttribute('position'), map = matOf(o).map || matOf(o).normalMap, m = o.bindMatrix.clone(), v = new THREE.Vector3(), w = new THREE.Vector2(), at = new Map();
  if (bones) { let top = o; while (top.parent) top = top.parent; top.updateMatrixWorld(true); const s = o.skeleton; m.premultiply(s.boneInverses[0]).premultiply(s.bones[0].matrixWorld); }
  const uv = g.getAttribute(map?.channel ? `uv${map.channel}` : 'uv'), n = p.count, P = new Float64Array(n * 3), UV = new Float64Array(n * 2), of = new Uint32Array(n);
  map?.updateMatrix();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, i * 3);
    w.fromBufferAttribute(uv, i); if (map) w.applyMatrix3(map.matrix); w.toArray(UV, i * 2);
    const k = `${Math.round(v.x * ONE)},${Math.round(v.y * ONE)},${Math.round(v.z * ONE)}`;
    if (!at.has(k)) at.set(k, i);
    of[i] = at.get(k);
  }
  return {P, UV, I: Array.from(g.index.array), of};
}

// how far each point of the head a goes when the model `from` becomes the model `to`: both are asked at the point's place on the picture
export function step(a, to, from) {
  const D = new Float64Array(a.P.length), t = finder(to.UV, to.I), f = finder(from.UV, from.I);
  for (let i = 0; i < D.length / 3; i++) {
    const u = a.UV[i * 2], v = a.UV[i * 2 + 1], x = t(u, v), y = f(u, v);
    if (x && y) { put(to.P, x, D, i, 1); put(from.P, y, D, i, -1); }
  }
  return D;
}
// ... when it becomes b, which is the same mesh with its points in another order: the one at the same place on the picture
export function swap(a, b) {
  const D = new Float64Array(a.P.length), N = 4096, cells = new Map();
  for (let i = 0; i < b.P.length / 3; i++) { const k = Math.round(b.UV[i * 2] * N) * 8192 + Math.round(b.UV[i * 2 + 1] * N), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  for (let i = 0; i < D.length / 3; i++) {
    const u = a.UV[i * 2], v = a.UV[i * 2 + 1], x = Math.round(u * N), y = Math.round(v * N);
    let best = -1, d = Infinity;
    for (let r = -1; r < 2; r++) for (let s = -1; s < 2; s++) for (const j of cells.get((x + r) * 8192 + y + s) || []) { const e = (b.UV[j * 2] - u) ** 2 + (b.UV[j * 2 + 1] - v) ** 2; if (e < d) { d = e; best = j; } }
    if (best >= 0) for (let k = 0; k < 3; k++) D[i * 3 + k] = b.P[best * 3 + k] - a.P[i * 3 + k];
  }
  return D;
}

// the points along the open edge of the neck: where an edge belongs to one triangle only, under the jaw
export function rimOf({P, I, of}) {
  const n = P.length / 3, edges = new Map(), rim = new Set(), ys = new Float64Array(n);
  for (let i = 0; i < n; i++) ys[i] = P[i * 3 + 1];
  const jaw = ys.sort()[n >> 1] - UNDER;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = of[I[t + k]], b = of[I[t + (k + 1) % 3]], e = a < b ? a * n + b : b * n + a; edges.set(e, (edges.get(e) || 0) + 1); }
  for (const [e, times] of edges) if (times === 1) for (const i of [Math.floor(e / n), e % n]) if (P[i * 3 + 1] < jaw) rim.add(i);
  return [...rim];
}
// D so that the head stays on the body: all of it takes one step, so that the rim is on the whole where it was, and what is left there
// is let go little by little over the lowest six centimetres
export function holdNeck(P, D, rim) {
  if (!rim.length) return D;
  const by = [0, 1, 2].map(k => rim.reduce((s, i) => s + D[i * 3 + k], 0) / rim.length);
  for (let i = 0; i < D.length; i++) D[i] -= by[i % 3];
  const at = rim.map(i => [0, 1, 2].map(k => P[i * 3 + k] + D[i * 3 + k])), left = rim.map(i => [0, 1, 2].map(k => D[i * 3 + k])), top = Math.max(...at.map(a => a[1])) + NECK;
  for (let i = 0; i < D.length / 3; i++) {
    const x = P[i * 3] + D[i * 3], y = P[i * 3 + 1] + D[i * 3 + 1], z = P[i * 3 + 2] + D[i * 3 + 2], s = [0, 0, 0];
    if (y > top) continue;
    let near = Infinity, sum = 0;
    for (let e = 0; e < at.length; e++) {
      const d = (x - at[e][0]) ** 2 + (y - at[e][1]) ** 2 + (z - at[e][2]) ** 2, g = 1 / (d + 1e-8);
      near = Math.min(near, d); sum += g;
      for (let k = 0; k < 3; k++) s[k] += g * left[e][k];
    }
    const t = Math.max(0, 1 - Math.sqrt(near) / NECK), f = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) D[i * 3 + k] -= f * s[k] / sum;
  }
  return D;
}

// the way out at each point, by the triangles round it
function outOf(P, {I, of}) {
  const N = new Float64Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(i => i * 3), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[of[i / 3] * 3 + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; for (let k = 0; k < 3; k++) N[i + k] /= l; }
  return N;
}
// the points moved by D. The normals the file has are turned by as much as the skin turned there; a file that has none (viewer-look.js
// newNormals) gets them later, all of them
export function move(THREE, o, a, D) {
  const g = o.geometry, n = a.P.length / 3, was = g.getAttribute('normal'), Q = a.P.map((x, i) => x + D[i]), back = o.bindMatrix.clone().invert(), v = new THREE.Vector3(), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) v.fromArray(Q, i * 3).applyMatrix4(back).toArray(out, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));                   // (whole numbers in some files, with no room for a step)
  g.boundingBox = g.boundingSphere = null;
  if (!was) return;
  const A = outOf(a.P, a), B = outOf(Q, a), N = new Float32Array(n * 3);
  let same = 0, along = 0;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(was, i).toArray(N, i * 3);
    along += Math.sign(v.x * A[a.of[i] * 3] + v.y * A[a.of[i] * 3 + 1] + v.z * A[a.of[i] * 3 + 2]);
    if (i) same += Math.abs(N[i * 3] - N[i * 3 - 3]) + Math.abs(N[i * 3 + 1] - N[i * 3 - 2]) + Math.abs(N[i * 3 + 2] - N[i * 3 - 1]) < 1e-4;
  }
  if (same * 2 > n) return;
  const way = along < 0 ? -1 : 1;                                                  // (triangles wound the other way round)
  for (let i = 0; i < n; i++) { const c = a.of[i] * 3, k = i * 3; v.set(N[k] + way * (B[c] - A[c]), N[k + 1] + way * (B[c + 1] - A[c + 1]), N[k + 2] + way * (B[c + 2] - A[c + 2])).normalize().toArray(N, k); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
}

// how far each of these points goes when it goes with the skin round it (its points near, D: how far they go; soft: how evenly, metres squared)
function along(at, P, D, near, soft) {
  const E = new Float64Array(at.length);
  for (let i = 0; i < at.length; i += 3) {
    let sum = 0;
    for (const j of near) {
      const d = (at[i] - P[j]) ** 2 + (at[i + 1] - P[j + 1]) ** 2 + (at[i + 2] - P[j + 2]) ** 2 + soft, g = 1 / (d * d);
      sum += g; E[i] += g * D[j]; E[i + 1] += g * D[j + 1]; E[i + 2] += g * D[j + 2];
    }
    for (let k = 0; k < 3 && sum; k++) E[i + k] /= sum;
  }
  return E;
}
const boxOf = P => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } return [lo, hi]; };
const nearBox = (P, [lo, hi], R, every, not = () => false) => { const out = []; for (let i = 0; i < P.length; i += 3 * every) if ([0, 1, 2].every(k => P[i + k] > lo[k] - R && P[i + k] < hi[k] + R) && !not(i / 3)) out.push(i); return out; };
// the pocket of skin behind the lips has a corner of the picture to itself. The plain models have it in other places than the files, so it
// came out through a small chin: it goes with the lips and the chin in front of it
const POCKET = (u, v) => v > 0.95 && u > 0.12 && u < 0.24;
export function tuckIn(a, D) {
  const mine = [], is = i => POCKET(a.UV[i * 2], a.UV[i * 2 + 1]);
  for (let i = 0; i < a.P.length / 3; i++) if (is(i)) mine.push(i);
  if (!mine.length) return D;
  const at = Float64Array.from(mine.flatMap(i => [a.P[i * 3], a.P[i * 3 + 1], a.P[i * 3 + 2]])), E = along(at, a.P, D, nearBox(a.P, boxOf(at), 0.02, 1, is), 1e-6);
  mine.forEach((i, n) => { for (let k = 0; k < 3; k++) D[i * 3 + k] = E[n * 3 + k]; });
  return D;
}
// teeth, gums and tongue stay behind the lips: each point of them goes as far as the skin right in front of it
export function follow(THREE, root, o, a, D) {
  const all = [];
  root.traverse(m => { if (m !== o && m.isSkinnedMesh && INSIDE.test(matOf(m)?.name || '') && m.geometry?.index && m.geometry.getAttribute('uv')) all.push(m); });
  for (const m of all) {
    const b = read(THREE, m), box = boxOf(b.P), [lo, hi] = box;
    if (hi[0] - lo[0] > 0.12 || hi[1] - lo[1] > 0.09) continue;              // (the body)
    const near = nearBox(a.P, box, 0.02, 2);
    if (near.length) move(THREE, m, b, along(b.P, a.P, D, near, 2e-5));
  }
}

// the picture of one texture on the place of another
const like = (THREE, t, source, colour) => { const n = t.clone(); n.source = source; n.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; n.mipmaps = []; n.needsUpdate = true; return n; };
// the picture of a skin in the size a face is drawn with, made larger softly
function large(im, most) {
  const c = document.createElement('canvas'), side = Math.min(most || SIZE, Math.max(SIZE, im.width));
  c.width = c.height = side;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, side, side);
  return c;
}

// the head of the file under root becomes the one of face. open(src): another file, read; picture(src): a picture; free(root): one that isn't needed
// any more; most: the largest side a picture may have. What can't be had is made up for where that leaves them as they are: a model by the
// places, the picture of the skin by the one their model comes with. Otherwise it fails like a file that didn't come
export async function giveFace(THREE, root, face, {open, picture, bend, free = () => {}, most = SIZE, yieldFn = async () => {}}) {
  const o = headOf(root);
  if (!o || !face) return false;
  let err = null;
  const get = (f, src) => (src ? f(src).catch(e => { if (e?.name === 'AbortError') throw e; err ||= e; return null; }) : null);
  const [skin, to, from, other] = await Promise.all([get(picture, face.skin), get(open, face.to), get(open, face.from), get(open, face.head)]);
  const m = matOf(o), a = read(THREE, o), t = headOf(to), f = headOf(from), h = headOf(other);
  await yieldFn();
  let D = null;
  if (t && f) D = tuckIn(a, step(a, read(THREE, t, true), read(THREE, f, true)));
  else if (h) D = swap(a, read(THREE, h));
  else if (face.places) {
    const by = bend(face.places.from, face.places.to), p = [0, 0, 0];
    D = new Float64Array(a.P.length);
    if (by) for (let i = 0; i < D.length; i += 3) { by(a.P[i], a.P[i + 1], a.P[i + 2], p); D.set(p, i); }
  }
  const im = skin || matOf(t)?.map?.image || matOf(h)?.map?.image;
  if (!im?.width || (!D && (face.to || face.head))) { [to, from, other].forEach(x => x && free(x)); throw err || new Error('no face'); }
  await yieldFn();
  if (D) { holdNeck(a.P, D, rimOf(a)); follow(THREE, root, o, a, D); move(THREE, o, a, D); }
  await yieldFn();
  // the fine shape of the skin is theirs too. The library's pictures of it have green up, the files' down (viewer-look.js fixNormals)
  const bumps = matOf(t)?.normalMap || matOf(h)?.normalMap;
  if (bumps) {
    m.normalMap = like(THREE, m.normalMap || m.map, bumps.source, false);
    if (t) m.userData.sgNormalFixed = true;
  }
  m.map = like(THREE, m.map, new THREE.Source(large(im, most)), true);
  m.needsUpdate = true;
  skin?.close?.();
  for (const x of [to, from, other]) if (x) free(x);
  return true;
}
