// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): hair that lies on the head.
//
// The game moves long hair with physics: that is what keeps it off the skin and lets it fall. The files hold it as it was
// before that. Some styles run in through the temple and out again at the jaw, and a few loose curls stand out in the air.
// headShape() makes a grid of distances to the character's skin (negative inside it); settleHair() moves the points of a
// style's strands with it: out of the skin, with what lay deeper still under what lay above, and down where a loose one floats.
// They also hold it as it lay with the arms held out: drape() lets long hair fall over the body as it stands.
export const FIT = Object.freeze({cell: 0.005, down: 0.44, pad: 0.035, reach: 3,      // the grid (metres; reach: cells a skin point tells about)
  low: 0.0008, spread: 0.0018, top: 0.0045, root: 0.02,                               // how high hair lies, up to where it is moved, and how soon it leaves its root
  long: 0.026, loose: 0.13, clear: 0.06, share: 0.2,                                  // the longest piece left whole; a floating strand: the length that hangs free, how far from the skin, and the share of a style that may
  ears: Object.freeze({cell: 0.0015, wide: 56, rise: 0.0025, flat: 0.2, over: 0.7}),  // the ears: how fine they are looked at, where they begin, how much of them is left under hair, and from what share covered on
  deep: 0.025,                                                                        // a strand that starts this far inside the head is a fault of the file (it would come out through the face)
  falls: 0.12, ahead: 0.06, lean: 0.3});                                              // long hair: from what length on, how far ahead its way is looked at, and how far off straight down it may hang (radians)

// the shape of the head, neck and shoulders of the character under root: {at(x, y, z), n} or null. at() answers the distance to
// the skin there (metres, negative inside) and leaves the way out in n. In the files' own space, which hair and body share;
// posed: as the character stands now, in the world. ears and flat: with these ears laid flat (findEars)
export async function headShape(THREE, root, isSkin, {cell = FIT.cell, reach = FIT.reach, posed = false, ears = null, flat = null, yieldFn = async () => {}} = {}) {
  const pts = [], p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  let top = -Infinity, high = -Infinity;
  const parts = [];
  root?.traverse(o => {
    const m = [].concat(o.material)[0], a = posed ? o.geometry?.getAttribute?.('position') : whole(o.geometry), b = o.geometry?.getAttribute?.('normal');
    if (!o.isSkinnedMesh || !a || !b || !isSkin(m)) return;
    parts.push([o, a, b]);
    if (posed) for (let i = 0; i < a.count; i += 7) high = Math.max(high, p.fromBufferAttribute(a, i).applyMatrix4(o.bindMatrix).y);
  });
  for (const [o, a, b] of parts) {
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i); q.fromBufferAttribute(b, i);
      if (posed) {
        if (q.dot(q) < 0.5 || r.copy(p).applyMatrix4(o.bindMatrix).y < high - FIT.down - 0.1) continue;      // (far below)
        moved(o, i, p, q);
      } else {
        p.applyMatrix4(o.bindMatrix); q.transformDirection(o.bindMatrix);
        if (flat && o === ears.mesh && ears.sides.some((e, k) => flat[k] && rise(e, p.x, p.y, p.z) > 0.0015)) continue;
      }
      pts.push(p.x, p.y, p.z, q.x, q.y, q.z);
      if (p.y > top) top = p.y;
    }
    await yieldFn();
  }
  if (flat) ears.sides.forEach((e, k) => { if (flat[k]) laid(e, pts); });
  const from = top - FIT.down, box = [Infinity, from, Infinity, -Infinity, top + FIT.pad, -Infinity], keep = [];
  for (let i = 0; i < pts.length; i += 6) {
    if (!(pts[i + 1] > from - cell * reach) || !(pts[i + 3] ** 2 + pts[i + 4] ** 2 + pts[i + 5] ** 2 > 0.5)) continue;
    keep.push(i);
    box[0] = Math.min(box[0], pts[i] - FIT.pad); box[2] = Math.min(box[2], pts[i + 2] - FIT.pad);
    box[3] = Math.max(box[3], pts[i] + FIT.pad); box[5] = Math.max(box[5], pts[i + 2] + FIT.pad);
  }
  if (keep.length < 500) return null;
  const nx = Math.ceil((box[3] - box[0]) / cell) + 1, ny = Math.ceil((box[4] - box[1]) / cell) + 1, nz = Math.ceil((box[5] - box[2]) / cell) + 1, row = nx, page = nx * ny, all = page * nz;
  if (!(all > 0 && all < 4e6)) return null;
  const D = new Float32Array(all).fill(NaN), B = new Float32Array(all).fill(Infinity), grid = {box, size: [nx, ny, nz], cell};
  for (let c = 0; c < keep.length; c++) { near(D, B, grid, pts, keep[c], reach); if (c % 2000 === 1999) await yieldFn(); }
  // further away: a step more than the neighbour nearest to the skin, on the same side of it
  const step = (at, by) => { const a = D[by]; if (Number.isNaN(a)) return; const b = a < 0 ? a - cell : a + cell; if (Number.isNaN(D[at]) || (B[at] === Infinity && Math.abs(b) < Math.abs(D[at]))) D[at] = b; };
  for (let turn = 0; turn < 2; turn++) {
    for (let k = 0, at = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let h = 0; h < nx; h++, at++) { if (B[at] < Infinity) continue; if (h) step(at, at - 1); if (j) step(at, at - row); if (k) step(at, at - page); }
    for (let k = nz - 1, at = all - 1; k >= 0; k--) for (let j = ny - 1; j >= 0; j--) for (let h = nx - 1; h >= 0; h--, at--) { if (B[at] < Infinity) continue; if (h < nx - 1) step(at, at + 1); if (j < ny - 1) step(at, at + row); if (k < nz - 1) step(at, at + page); }
    await yieldFn();
  }
  await even(D, B, grid, yieldFn);
  return shapeOf(D, grid);
}

// the same shape with clothes over it (meshes, on the same bones): hair lies on a strap, a collar and the back of a top too
export async function dressed(THREE, shape, meshes, {reach = FIT.reach, yieldFn = async () => {}} = {}) {
  const D = shape.D.slice(), B = new Float32Array(D.length).fill(Infinity), E = new Float32Array(D.length), {box} = shape, p = new THREE.Vector3(), q = new THREE.Vector3(), one = [0, 0, 0, 0, 0, 0];
  for (const o of meshes) {
    const a = o.geometry?.getAttribute?.('position'), b = o.geometry?.getAttribute?.('normal');
    if (!o.isSkinnedMesh || !a || !b) continue;
    for (let i = 0; i < a.count; i++) {
      if (i % 3000 === 2999) { await yieldFn(); if (!o.geometry?.getAttribute?.('skinIndex')) break; }      // (taken off meanwhile)
      moved(o, i, p.fromBufferAttribute(a, i), q.fromBufferAttribute(b, i));
      if (!(p.y > box[1])) continue;
      // (its outside only, and what lies on the body: not a lining, nor a bag on a strap)
      const d = shape.at(p.x, p.y, p.z);
      if (!(d > -0.015 && d < 0.08) || q.x * shape.n[0] + q.y * shape.n[1] + q.z * shape.n[2] < 0.2) continue;
      p.toArray(one, 0); q.toArray(one, 3);
      near(E, B, shape, one, 0, reach);
    }
  }
  for (let i = 0; i < D.length; i++) if (B[i] < Infinity && E[i] < D[i]) D[i] = E[i];
  await even(D, B, shape, yieldFn);
  return shapeOf(D, shape);
}

// ---- hair made on another face
// No two people of the game have the same head: a beard or brows from someone else's file would stand a finger's breadth off the
// cheek or be under it. from and to: where the same places are on the one face and on the other. bend() answers how far any
// point near the first goes to be at the same place near the second: smooth, and exact at each of those places (a radial
// basis: as many equations as places, solved once). moveOnto() moves the strands of a file with it, onto the skin of the head
// itself: the root of each goes just under it, and no hair lies in it.
export function bend(from, to) {
  const n = from.length / 3, w = n + 1, A = new Float64Array(w * (w + 3));
  for (let i = 0; i < n; i++) {
    const r = i * (w + 3);
    for (let j = 0; j < n; j++) A[r + j] = Math.hypot(from[i * 3] - from[j * 3], from[i * 3 + 1] - from[j * 3 + 1], from[i * 3 + 2] - from[j * 3 + 2]);
    A[r + i] = -2e-5;
    A[r + n] = A[n * (w + 3) + i] = 1;
    for (let a = 0; a < 3; a++) A[r + w + a] = to[i * 3 + a] - from[i * 3 + a];
  }
  for (let c = 0; c < w; c++) {
    let best = c;
    for (let r = c + 1; r < w; r++) if (Math.abs(A[r * (w + 3) + c]) > Math.abs(A[best * (w + 3) + c])) best = r;
    const R = c * (w + 3), B = best * (w + 3);
    if (Math.abs(A[B + c]) < 1e-12) return null;
    if (best !== c) for (let k = c; k < w + 3; k++) { const t = A[R + k]; A[R + k] = A[B + k]; A[B + k] = t; }
    for (let r = c + 1; r < w; r++) {
      const Q = r * (w + 3), f = A[Q + c] / A[R + c];
      if (f) for (let k = c; k < w + 3; k++) A[Q + k] -= f * A[R + k];
    }
  }
  const W = new Float64Array(w * 3);
  for (let r = w - 1; r >= 0; r--) for (let a = 0; a < 3; a++) {
    let v = A[r * (w + 3) + w + a];
    for (let k = r + 1; k < w; k++) v -= A[r * (w + 3) + k] * W[k * 3 + a];
    W[r * 3 + a] = v / A[r * (w + 3) + r];
  }
  let low = Infinity;
  for (let i = 1; i < from.length; i += 3) low = Math.min(low, from[i]);
  return (x, y, z, out) => {
    // (the body is the same for everyone: what hangs down on it stays)
    const on = smooth((y - low + 0.09) / 0.1);
    let a = 0, b = 0, c = 0;
    if (on > 0) {
      a = W[n * 3]; b = W[n * 3 + 1]; c = W[n * 3 + 2];
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const dx = x - from[k], dy = y - from[k + 1], dz = z - from[k + 2], r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        a += W[k] * r; b += W[k + 1] * r; c += W[k + 2] * r;
      }
    }
    out[0] = a * on; out[1] = b * on; out[2] = c * on;
    return out;
  };
}
// the skin of the head under root, to ask how far a point is from it: at(x, y, z) metres (Infinity further off than a centimetre),
// the way out in n. By the nearest of its corners, which are up to a centimetre apart. P, N, T: those corners, the way out at each, its triangles. down: how far under the crown it goes
// inside(mesh): how far inside the hairline each of its corners is (viewer-look.js insideOf), kept in H
export function skinOf(THREE, root, isSkin, {down = 0.25, inside = null} = {}) {
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), turn = new THREE.Matrix3(), P = [], N = [], T = [], H = [], cells = new Map(), size = 0.01;
  const cell = (x, y, z) => (Math.floor(x / size) + 512) * 1048576 + (Math.floor(y / size) + 512) * 1024 + Math.floor(z / size) + 512;
  const parts = [];
  let low = -Infinity;
  root.traverse(o => {
    const pos = o.isMesh && isSkin([].concat(o.material)[0]) && o.geometry?.getAttribute('position'), nor = pos && o.geometry.getAttribute('normal');
    if (!nor) return;
    parts.push([o, pos, nor]);
    m.multiplyMatrices(back, o.matrixWorld);
    for (let i = 0; i < pos.count; i += 5) low = Math.max(low, v.fromBufferAttribute(pos, i).applyMatrix4(m).y - down);
  });
  for (const [o, pos, nor] of parts) {
    m.multiplyMatrices(back, o.matrixWorld); turn.getNormalMatrix(m);
    const mine = new Int32Array(pos.count).fill(-1), idx = o.geometry.index?.array || [], hair = inside?.(o);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.y < low) continue;
      const k = cell(v.x, v.y, v.z), at = mine[i] = P.length / 3;
      P.push(v.x, v.y, v.z); H.push(hair ? hair(i) : -1); v.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize(); N.push(v.x, v.y, v.z);
      (cells.get(k) || cells.set(k, []).get(k)).push(at);
    }
    for (let t = 0; t + 2 < idx.length; t += 3) if (mine[idx[t]] >= 0 && mine[idx[t + 1]] >= 0 && mine[idx[t + 2]] >= 0) T.push(mine[idx[t]], mine[idx[t + 1]], mine[idx[t + 2]]);
  }
  const n = [0, 0, 1], mid = [0, 0, 0];
  let far = 0;
  for (let i = 0; i < P.length; i++) mid[i % 3] += P[i] / (P.length / 3);
  for (let i = 0; i < P.length; i += 3) far = Math.max(far, (P[i] - mid[0]) ** 2 + (P[i + 1] - mid[1]) ** 2 + (P[i + 2] - mid[2]) ** 2);
  far = (Math.sqrt(far) + size) ** 2;
  return {n, count: P.length / 3, P, N, T, H, at(x, y, z) {
    if ((x - mid[0]) ** 2 + (y - mid[1]) ** 2 + (z - mid[2]) ** 2 > far) return Infinity;
    let best = -1, d = size * size;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of cells.get(cell(x + i * size, y + j * size, z + k * size)) || []) {
      const e = (P[q * 3] - x) ** 2 + (P[q * 3 + 1] - y) ** 2 + (P[q * 3 + 2] - z) ** 2;
      if (e < d) { d = e; best = q; }
    }
    if (best < 0) return Infinity;
    for (let a = 0; a < 3; a++) n[a] = N[best * 3 + a];
    return (x - P[best * 3]) * n[0] + (y - P[best * 3 + 1]) * n[1] + (z - P[best * 3 + 2]) * n[2];
  }};
}
// The hair of one of the game's people as it is on their head. root: the file; onto: {from, to}, or null when it is their own;
// head: skinOf them; index(line): its segments; kind(line): 'hair', 'beard', 'brows' or 'lashes'; full: a haircut that needs fill; loose: longer hair is only moved, somebody else lays it down (loose in the answer). Moved in place
export async function moveOnto(THREE, root, onto, head, index, kind, yieldFn = async () => {}, {full = false, loose = false} = {}) {
  const field = onto && bend(onto.from, onto.to), v = new THREE.Vector3(), D = [0, 0, 0], out = {strands: 0, in: 0};
  root.updateMatrixWorld(true);
  const rootBack = root.matrixWorld.clone().invert(), lines = [], sets = [];
  root.traverse(o => { if (o.isLine && o.geometry?.getAttribute('position')) lines.push(o); });
  for (const o of lines) {
    const what = kind(o);
    if (!field && what !== 'hair') continue;
    const pos = o.geometry.getAttribute('position'), idx = index(o), segs = idx.length >> 1, m = new THREE.Matrix4().multiplyMatrices(rootBack, o.matrixWorld), mine = [];
    let long = 0;
    for (let s = 1, start = 0; s <= segs; s++) {
      if (s < segs && idx[s * 2] === idx[s * 2 - 1]) continue;
      const at = new Uint32Array(s - start + 1), p = new Float32Array(at.length * 3);
      at[0] = idx[start * 2];
      for (let k = start; k < s; k++) at[k - start + 1] = idx[k * 2 + 1];
      let len = 0;
      for (let k = 0; k < at.length; k++) {
        v.fromBufferAttribute(pos, at[k]).applyMatrix4(m).toArray(p, k * 3);
        if (k) len += Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2], p[k * 3 + 2] - p[k * 3 - 1]);
      }
      // (a short one goes as it is, with its root)
      if (field) for (let k = 0; k < p.length; k += 3) { if (!k || len >= 0.02) field(p[k], p[k + 1], p[k + 2], D); p[k] += D[0]; p[k + 1] += D[1]; p[k + 2] += D[2]; }
      const d = field && head && what !== 'lashes' ? head.at(p[0], p[1], p[2]) : Infinity;
      if (Math.abs(d) < 0.0045) {                               // (some long beards start in the air: those stay so)
        const [x, y, z] = head.n, by = -0.0004 - d;
        for (let k = 0, run = 0; k < p.length; k += 3) {
          if (k) run += Math.hypot(p[k] - p[k - 3], p[k + 1] - p[k - 2], p[k + 2] - p[k - 1]);
          const w = len < 0.02 ? 1 : 1 - smooth(run / 0.03);
          p[k] += x * by * w; p[k + 1] += y * by * w; p[k + 2] += z * by * w;
        }
      }
      long += len;
      mine.push({at, p, r: ((Math.imul(start + 1, 2654435761) >>> 0) % 997) / 997});
      start = s;
    }
    if (mine.length) sets.push({o, what, mine, mean: long / mine.length, piece: long / segs, m});
    await yieldFn();
  }
  const hair = sets.filter(s => s.what === 'hair').map(s => s.mine);
  if (head) out.more = await thicken(hair, head, yieldFn) || await between(hair, yieldFn);
  if (head && full) out.full = await fill(hair, head, yieldFn);
  out.loose = loose && !!head && sets.some(s => s.what === 'hair' && s.mean > 0.045);
  for (const {o, what, mine, mean, piece, m} of sets) {
    if (out.loose && what === 'hair') { write(THREE, o, mine, 1, m.invert()); await yieldFn(); continue; }
    // a piece of three centimetres cuts through the curve of a head: hair combed back showed as a row of scales
    const lies = head && what === 'hair' && mean > 0.03, times = lies ? Math.max(1, Math.min(3, Math.ceil(piece / 0.012))) : 1;
    if (times > 1) for (const s of mine) s.p = finer(s.p, times);
    if (head && what !== 'lashes') for (let i = 0; i < mine.length; i += 700) { out.in += settleHair(mine.slice(i, i + 700), head, {fall: false, root: 0.006, under: 0.0004}).in; await yieldFn(); }
    out.strands += mine.length;
    write(THREE, o, mine, times, m.invert());
    await yieldFn();
  }
  return out;
}

// The files hold a part of a cropped cut's hairs: on some heads they stand far apart, and on some whole places on top have none (in
// the game the skin under them is painted). More of them, each like one that grows close by: between two where they are few, on the
// skin itself where there are none inside the hairline. groups: the strands of each line object, added to; head: skinOf. Answers how many
export async function thicken(groups, head, yieldFn = async () => {}, {near = 0.008, want = 45, most = 3, long: upTo = 0.026} = {}) {
  const all = groups.flatMap((g, k) => g.map(s => ({s, k}))), size = near, cells = new Map(), {P, N} = head;
  const cell = (x, y, z) => (Math.floor(x / size) + 512) * 1048576 + (Math.floor(y / size) + 512) * 1024 + Math.floor(z / size) + 512;
  const length = p => { let l = 0; for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); return l; };
  if (all.length < 300) return 0;
  let on = 0, sum = 0;
  const some = all.filter((_, i) => i % Math.ceil(all.length / 800) === 0);
  for (const {s: {p}} of some) { sum += length(p); if (Math.abs(head.at(p[0], p[1], p[2])) < 0.005) on++; }
  if (sum / some.length > upTo || on < some.length * 0.8) return 0;                       // (long enough to cover the skin, or braids)
  for (const e of all) { const [x, y, z] = e.s.p, k = cell(x, y, z); (cells.get(k) || cells.set(k, []).get(k)).push(e); }
  const by = (x, y, z) => { const l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const e of cells.get(cell(x + a * size, y + b * size, z + c * size)) || []) { const q = e.s.p; if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < near * near) l.push(e); } return l; };
  const mid = some.map(({s: {p}}) => by(p[0], p[1], p[2]).length).sort((a, b) => a - b)[some.length >> 1];
  let seed = 1;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, add = [];
  // strand e again, with its root at (x, y, z) where the skin faces n, a little longer or shorter and turned about it
  const grow = (e, x, y, z, n) => {
    const q = e.s.p, d0 = head.at(q[0], q[1], q[2]), w = Number.isFinite(d0) ? [...head.n] : n, f = 0.84 + rnd() * 0.3, turn = (rnd() - 0.5) * 0.5, c = Math.cos(turn), o = Math.sin(turn);
    const ax = w[1] * n[2] - w[2] * n[1], ay = w[2] * n[0] - w[0] * n[2], az = w[0] * n[1] - w[1] * n[0], g = w[0] * n[0] + w[1] * n[1] + w[2] * n[2], h = 1 / (1 + Math.max(-0.9, g)), p = new Float32Array(q.length);
    for (let i = 0; i < q.length; i += 3) {
      let a = (q[i] - q[0]) * f, b = (q[i + 1] - q[1]) * f, v = (q[i + 2] - q[2]) * f;
      const l = (ax * a + ay * b + az * v) * h;                                                                    // (from the way out there to the way out here)
      [a, b, v] = [a * g + ay * v - az * b + ax * l, b * g + az * a - ax * v + ay * l, v * g + ax * b - ay * a + az * l];
      const u = (n[0] * a + n[1] * b + n[2] * v) * (1 - c);
      p[i] = x + a * c + (n[1] * v - n[2] * b) * o + n[0] * u; p[i + 1] = y + b * c + (n[2] * a - n[0] * v) * o + n[1] * u; p[i + 2] = z + v * c + (n[0] * b - n[1] * a) * o + n[2] * u;
    }
    add.push([e.k, {at: e.s.at, p, r: rnd()}]);
  };
  const times = Math.max(1, Math.min(most, Math.round(want / Math.max(1, mid))));
  if (times > 1) for (let q = 0; q < all.length; q++) {
    const e = all[q], [x, y, z] = e.s.p, l = by(x, y, z);
    if (q % 1500 === 1499) await yieldFn();
    for (let t = 1; t < times; t++) {
      const [X, Y, Z] = l[Math.floor(rnd() * l.length)].s.p, a = 0.25 + rnd() * 0.5, i = x + (X - x) * a + (rnd() - 0.5) * 0.001, j = y + (Y - y) * a + (rnd() - 0.5) * 0.001, k = z + (Z - z) * a + (rnd() - 0.5) * 0.001, d = head.at(i, j, k);
      if (Math.abs(d) < 0.004) { const n = [...head.n], b = -0.0004 - d; grow(e, i + n[0] * b, j + n[1] * b, k + n[2] * b, n); }
    }
  }
  // the skin on top, as dots three millimetres apart (its corners are a centimetre), and how many hairs start round each
  const dots = [], corners = new Map(), {T} = head;
  let top = -Infinity;
  for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  for (let t = 0; t + 2 < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]);
    if (Math.max(P[a + 1], P[b + 1], P[c + 1]) < top - 0.12) continue;
    const m = Math.min(12, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])) / 0.004)), area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 / (m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < 2 * (m - i) - 1; j++) {
      const f = (i + (j & 1 ? 2 : 1) / 3) / m, g = ((j >> 1) + (j & 1 ? 2 : 1) / 3) / m, p = [0, 1, 2].map(k => P[a + k] + u[k] * f + v[k] * g), up = N[a + 1] * (1 - f - g) + N[b + 1] * f + N[c + 1] * g, k = cell(...p);
      (corners.get(k) || corners.set(k, []).get(k)).push(dots.length);
      dots.push({p, up, area, has: by(...p).length, u: u.map(x => x / m), v: v.map(x => x / m), bare: false});
    }
  }
  await yieldFn();
  const beside = ({p: [x, y, z]}, r) => { const l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of corners.get(cell(x + a * size, y + b * size, z + c * size)) || []) { const q = dots[j].p; if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < r * r) l.push(dots[j]); } return l; };
  // the bare skin: the forehead and all below the crown without hair, and as far as that goes on. What is left is a hole in the cut
  const few = Math.max(1, mid * 0.12), todo = dots.filter(d => d.has < few && d.p[1] < top - 0.06);
  for (const d of todo) d.bare = true;
  while (todo.length) for (const d of beside(todo.pop(), 0.006)) if (!d.bare && d.has < few) { d.bare = true; todo.push(d); }
  const good = all.filter(({s: {p}}, i) => i % Math.ceil(all.length / 4000) === 0 && by(p[0], p[1], p[2]).length > mid * 0.5), round = Math.PI * near * near;
  await yieldFn();
  for (const d of good.length > 20 ? dots : []) {
    const lack = d.bare || d.has > mid * 0.6 ? 0 : (mid * 0.8 - d.has) * Math.max(0, Math.min(1, (d.up - 0.1) / 0.25)), wants = Math.floor(lack * times * d.area / round + rnd());
    if (!wants || beside(d, near).some(q => q.bare)) continue;                                                      // (at the hairline it thins out)
    const [x, y, z] = d.p, from = [];
    for (const e of good) {                                                                                      // (the fourteen that grow nearest)
      const l = (e.s.p[0] - x) ** 2 + (e.s.p[1] - y) ** 2 + (e.s.p[2] - z) ** 2;
      if (from.length === 14 && l >= from[13][0]) continue;
      let q = from.length; while (q && from[q - 1][0] > l) q--;
      from.splice(q, 0, [l, e]); if (from.length > 14) from.pop();
    }
    for (let t = 0; t < wants; t++) {
      const f = rnd() - 0.5, g = rnd() - 0.5, [i, j, k] = [0, 1, 2].map(a => d.p[a] + d.u[a] * f + d.v[a] * g), h = head.at(i, j, k);
      if (Math.abs(h) < 0.006) { const m = [...head.n], b = -0.0004 - h; grow(from[Math.floor(rnd() * from.length)][1], i + m[0] * b, j + m[1] * b, k + m[2] * b, m); }
    }
  }
  for (const [k, s] of add) groups[k].push(s);
  return add.length;
}

// The files of a few longer cuts have no hair at all where the game has it: on the crown, or between the hairline and where the rest
// starts. More of it there, each like one that starts close by: from its own place on the skin it runs over into that one's way.
// only to tell how much is missing: test. Answers how many
export async function fill(groups, head, yieldFn = async () => {}, {near = 0.008, high = 0.09, least = 2e-4, test = false} = {}) {
  const all = groups.flatMap((g, k) => g.map(s => ({s, k}))), {P, T, H} = head, size = near, cells = new Map(), length = p => { let l = 0; for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); return l; };
  const cell = (x, y, z) => (Math.floor(x / size) + 512) * 1048576 + (Math.floor(y / size) + 512) * 1024 + Math.floor(z / size) + 512;
  let top = -Infinity, seed = 5;
  for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  // (what counts is hair of the cut's own length that grows on the head: not the down along the hairline, not a loose bun)
  const up = all.filter(e => e.s.p[1] > top - high - 0.02).map(e => Object.assign(e, {l: length(e.s.p)})), mid = up.map(e => e.l).sort((a, b) => a - b)[up.length >> 1] || 0;
  const good = up.filter(({s: {p}, l}) => l > 0.55 * mid && Math.abs(head.at(p[0], p[1], p[2])) < 0.006);
  if (good.length < 300 || !H) return 0;
  for (const e of good) { const [x, y, z] = e.s.p, k = cell(x, y, z); (cells.get(k) || cells.set(k, []).get(k)).push(e); }
  const by = ([x, y, z]) => { let n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const e of cells.get(cell(x + a * size, y + b * size, z + c * size)) || []) { const q = e.s.p; if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < near * near) n++; } return n; };
  // hair combed over a place covers it as well: how many of them pass over it, seen from the middle of the head, in rings of three degrees
  const heart = [0, top - 0.1, -0.012], RINGS = 60, over = new Map(), spot = p => { const x = p[0] - heart[0], y = p[1] - heart[1], z = p[2] - heart[2], a = Math.floor(Math.acos(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) / Math.PI * RINGS), n = Math.max(1, Math.round(2 * RINGS * Math.sin((a + 0.5) / RINGS * Math.PI))); return [a, Math.floor((Math.atan2(x, z) / Math.PI + 1) / 2 * n) % n, n]; };
  for (const {s: {p}} of all) {
    let was = -1;
    for (let i = 0; i < p.length; i += 3) for (let t = 0, m = i + 3 < p.length ? Math.max(1, Math.ceil(Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]) / 0.004)) : 1; t < m; t++) {
      const q = [0, 1, 2].map(a => p[i + a] + (t ? (p[i + 3 + a] - p[i + a]) * t / m : 0));
      if (q[1] < top - high - 0.02) continue;
      const [a, b] = spot(q), k = a * 1000 + b;
      if (k !== was) over.set(k, (over.get(k) || 0) + 1);
      was = k;
    }
  }
  const lies = p => { const [a, b, n] = spot(p); let c = 0; for (const d of [-1, 0, 1]) c += over.get(a * 1000 + (b + d + n) % n) || 0; return c / 3; };
  // the skin that has hair in the game, on top of the head, as dots three millimetres apart
  const dots = [];
  for (let t = 0; t + 2 < T.length; t += 3) {
    const [i, j, k] = [T[t], T[t + 1], T[t + 2]], [a, b, c] = [i * 3, j * 3, k * 3];
    if (Math.min(H[i], H[j], H[k]) < 0.001 || Math.max(P[a + 1], P[b + 1], P[c + 1]) < top - high) continue;
    const u = [0, 1, 2].map(q => P[b + q] - P[a + q]), v = [0, 1, 2].map(q => P[c + q] - P[a + q]), m = Math.min(12, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])) / 0.004));
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 / (m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < 2 * (m - i) - 1; j++) { const f = (i + (j & 1 ? 2 : 1) / 3) / m, g = ((j >> 1) + (j & 1 ? 2 : 1) / 3) / m, p = [0, 1, 2].map(q => P[a + q] + u[q] * f + v[q] * g); dots.push({p, area, has: by(p), lies: lies(p), u: u.map(x => x / m), v: v.map(x => x / m)}); }
  }
  await yieldFn();
  const middle = k => { const l = dots.filter(d => d[k]).map(d => d[k]).sort((a, b) => a - b); return l[l.length >> 1] || 0; }, want = middle('has'), much = middle('lies'), bare = dots.filter(d => d.has < 0.2 * want && d.lies < 0.3 * much), gap = bare.reduce((a, d) => a + d.area, 0);
  if (test) return {gap: gap * 1e4, of: dots.reduce((a, d) => a + d.area, 0) * 1e4, want, much, mid: mid * 1000, strands: good.length, bare: bare.map(d => d.p)};
  if (gap < least) return 0;
  const add = [], round = Math.PI * near * near;
  for (const d of dots) {
    const open = Math.max(0, Math.min(1, 1.6 - d.lies / (0.35 * much))), lack = Math.max(0, 2.4 * want * open - d.has), wants = Math.floor(lack * d.area / round + rnd()), [x, y, z] = d.p, from = [];
    if (d.has > 0.6 * want || lack < 0.05 * want || !wants) continue;                                          // (nothing lies over it: it takes more of them to hide the skin)
    for (const e of good) {                                                                                      // (the nine that start nearest, sooner on the same side)
      const l = (e.s.p[0] - x) ** 2 * (e.s.p[0] * x < 0 ? 6 : 1) + (e.s.p[1] - y) ** 2 + (e.s.p[2] - z) ** 2;
      if (from.length === 9 && l >= from[8][0]) continue;
      let q = from.length; while (q && from[q - 1][0] > l) q--;
      from.splice(q, 0, [l, e]); if (from.length > 9) from.pop();
    }
    for (let t = 0; t < wants; t++) {
      const f = rnd() - 0.5, g = rnd() - 0.5, at = [0, 1, 2].map(a => d.p[a] + d.u[a] * f + d.v[a] * g), h = head.at(...at);
      if (!(Math.abs(h) < 0.006)) continue;
      const e = from[Math.floor(rnd() * from.length)][1], q = e.s.p, b = -0.0004 - h, off = at.map((a, i) => a + head.n[i] * b - q[i]), far = Math.max(0.03, 2.2 * Math.hypot(...off)), p = new Float32Array(q.length);
      for (let i = 0, run = 0; i < q.length; i += 3) {
        if (i) run += Math.hypot(q[i] - q[i - 3], q[i + 1] - q[i - 2], q[i + 2] - q[i - 1]);
        const w = 1 - smooth(run / far);
        for (let a = 0; a < 3; a++) p[i + a] = q[i + a] + off[a] * w;
      }
      add.push([e.k, {at: e.s.at, p, r: rnd()}]);
    }
    if (add.length % 200 > 190) await yieldFn();
  }
  for (const [k, s] of add) groups[k].push(s);
  return add.length;
}

// the haircuts that need it, by their drawing: two long ones with a parting, two pinned up
export const FULL = Object.freeze(new Set(['ea1885aab2f4e2a3', '2c16103bde9d60a6', '01e9fb6336ef3a76', '64fe148ea23cb310', '904a022bca4bb072']));
export const isBare = url => FULL.has(/_([0-9a-f]{16})(?:\.|$)/.exec(url)?.[1]);

// Longer hair of few strands is a handful of thick locks: more of them, each somewhere between two that start side by side and go
// the same way, as the game does it. groups: the strands of each line object, added to. Answers how many
export async function between(groups, yieldFn = async () => {}, {want = 10000, most = 6, near = 0.012, long: from = 0.02} = {}) {
  const n = groups.reduce((a, g) => a + g.length, 0), times = Math.min(most, Math.round(want / Math.max(1, n)));
  let seed = 7, more = 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, chord = p => Math.hypot(p[p.length - 3] - p[0], p[p.length - 2] - p[1], p[p.length - 1] - p[2]);
  if (times < 2 || n < 600) return 0;                                                                             // (a few loose strands: plates)
  for (const g of groups) {
    if (g.reduce((a, s) => a + chord(s.p), 0) / g.length < from) continue;
    const cells = new Map(), at = x => Math.floor(x / near) + 512, cell = (x, y, z) => at(x) * 1048576 + at(y) * 1024 + at(z), add = [];
    for (const s of g) { const k = cell(s.p[0], s.p[1], s.p[2]); (cells.get(k) || cells.set(k, []).get(k)).push(s); }
    for (let i = 0; i < g.length; i++) {
      if (i % 400 === 399) await yieldFn();
      const {p} = g[i], best = [];
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const t of cells.get(cell(p[0] + a * near, p[1] + b * near, p[2] + c * near)) || []) {
        const q = t.p, start = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        if (t === g[i] || q.length !== p.length || start > near) continue;
        let d = 0;
        for (let k = 3; k < p.length; k += 3) d += Math.hypot(q[k] - p[k], q[k + 1] - p[k + 1], q[k + 2] - p[k + 2]);
        d /= p.length / 3 - 1;
        if (d > 0.006 + 1.6 * start) continue;                                                                    // (another lock)
        let k = best.length; while (k && best[k - 1][0] > d) k--;
        best.splice(k, 0, [d, q]); if (best.length > 6) best.pop();
      }
      for (let t = 1; t < times && best.length; t++) {
        const q = best[Math.floor(rnd() * best.length)][1], a = 0.12 + rnd() * 0.76, x = [rnd(), rnd(), rnd()].map(r => (r - 0.5) * 0.0012), next = new Float32Array(p.length);
        for (let k = 0; k < p.length; k++) next[k] = p[k] + (q[k] - p[k]) * a + x[k % 3];
        add.push({at: g[i].at, p: next, r: rnd()});
      }
    }
    for (const s of add) g.push(s);
    more += add.length;
  }
  return more;
}

// ---- the ears
//
// Long hair in the files hangs straight down through them: the game lays them flat under it. An ear is found on the mesh of
// the head itself: from what stands out furthest at that side, as far as it rises from the skull, which goes on under it as
// smooth as it is round it.
const whole = g => g?.userData?.sgWas || g?.getAttribute?.('position');            // (as the file has it, also while an ear lies flat)

// both ears of the character under root: {mesh, sides: [left, right]} or null. A side: pictures from there, wide dots each way,
// of how far out the head is (H), how far out the skull is (B), which dots are the ear (seen), and the same with a soft rim (soft)
export async function findEars(THREE, root, isSkin, {yieldFn = async () => {}} = {}) {
  const {cell: C, wide: N, rise: least} = FIT.ears, p = new THREE.Vector3(), sides = [];
  let mesh = null, top = -Infinity;
  root?.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry?.index || !isSkin([].concat(o.material)[0])) return;
    const a = whole(o.geometry);
    for (let i = 0; i < a.count; i += 3) { const y = p.fromBufferAttribute(a, i).applyMatrix4(o.bindMatrix).y; if (y > top) { top = y; mesh = o; } }
  });
  if (!mesh) return null;
  const a = whole(mesh.geometry), I = mesh.geometry.index.array, P = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) p.fromBufferAttribute(a, i).applyMatrix4(mesh.bindMatrix).toArray(P, i * 3);
  for (const side of [1, -1]) {
    await yieldFn();
    let k = 0;
    for (let i = 0; i < P.length; i += 3) if (P[i] * side > P[k] * side) k = i;
    const y0 = P[k + 1] - N * C / 2 - 0.011, z0 = P[k + 2] - N * C / 2 + 0.011, H = new Float32Array(N * N).fill(-1);
    for (let t = 0; t + 2 < I.length; t += 3) {
      const A = I[t] * 3, D = I[t + 1] * 3, E = I[t + 2] * 3;
      if (P[A] * side < 0.03 || P[D] * side < 0.03 || P[E] * side < 0.03) continue;
      const u0 = (P[A + 2] - z0) / C, v0 = (P[A + 1] - y0) / C, u1 = (P[D + 2] - z0) / C - u0, v1 = (P[D + 1] - y0) / C - v0, u2 = (P[E + 2] - z0) / C - u0, v2 = (P[E + 1] - y0) / C - v0, det = u1 * v2 - u2 * v1;
      if (Math.abs(det) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(u0 + Math.min(0, u1, u2))), x1 = Math.min(N - 1, Math.floor(u0 + Math.max(0, u1, u2))), t0 = Math.max(0, Math.floor(v0 + Math.min(0, v1, v2))), t1 = Math.min(N - 1, Math.floor(v0 + Math.max(0, v1, v2)));
      for (let y = t0; y <= t1; y++) for (let x = x0; x <= x1; x++) {
        const ex = x + 0.5 - u0, ey = y + 0.5 - v0, b = (ex * v2 - u2 * ey) / det, c = (u1 * ey - ex * v1) / det;
        if (b < -0.01 || c < -0.01 || b + c > 1.01) continue;
        const h = side * (P[A] + b * (P[D] - P[A]) + c * (P[E] - P[A])); if (h > H[y * N + x]) H[y * N + x] = h;
      }
    }
    // (at first all of a round spot may be ear; then only what is, and a rim round it)
    const from = Math.floor((P[k + 1] - y0) / C) * N + Math.floor((P[k + 2] - z0) / C);
    let mask = new Uint8Array(N * N).map((_, i) => (Math.hypot(i % N - N / 2, Math.floor(i / N) - N / 2) < N / 2 - 2 ? 1 : 0)), B = under(H, mask, N), seen = null;
    for (const by of [0.004, least]) {
      const todo = [from]; seen = new Uint8Array(N * N); seen[from] = 1;
      while (todo.length) { const i = todo.pop(); for (const j of [i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < N * N && Math.abs(j % N - i % N) < 2 && !seen[j] && mask[j] && H[j] - B[j] > by) { seen[j] = 1; todo.push(j); } }
      mask = grown(seen, N, 3); B = under(H, mask, N);
    }
    const soft = Float32Array.from(mask);
    for (let turn = 0; turn < 3; turn++) for (const s of [1, N]) for (let i = N, was = soft.slice(); i < N * N - N; i++) soft[i] = (was[i - s] + 2 * was[i] + was[i + s]) / 4;
    sides.push({side, y0, z0, C, N, H, B, seen, soft});
  }
  return {mesh, sides};
}
// the skull goes on where the mask is, as smooth as it is round it
function under(H, mask, N) {
  const B = H.slice(), at = [];
  let sum = 0, n = 0;
  for (let i = 0; i < B.length; i++) if (mask[i]) at.push(i); else if (B[i] > 0) { sum += B[i]; n++; }
  for (const i of at) B[i] = sum / Math.max(1, n);
  for (let turn = 0; turn < 240; turn++) for (const i of at) { const x = i % N; if (x && x < N - 1 && i >= N && i < N * N - N) B[i] += ((B[i - 1] + B[i + 1] + B[i - N] + B[i + N]) / 4 - B[i]) * 1.8; }
  return B;
}
function grown(seen, N, r) {
  const out = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) if (seen[i]) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const x = i % N + a, y = Math.floor(i / N) + b; if (a * a + b * b <= r * r + 1 && x >= 0 && y >= 0 && x < N && y < N) out[y * N + x] = 1; }
  return out;
}
// one of a side's pictures, read between its dots
function look({y0, z0, C, N}, A, y, z) {
  const u = (z - z0) / C - 0.5, v = (y - y0) / C - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * N + i;
  if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return 0;
  return (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + N] * (1 - a) + A[o + N + 1] * a) * b;
}
// how far a point of the head rises from the skull there, where the ear is (metres)
function rise(e, x, y, z) {
  if (x * e.side < 0.03) return 0;
  const w = look(e, e.soft, y, z);
  return w > 0 ? Math.max(0, x * e.side - look(e, e.B, y, z)) * w : 0;
}
// the outside of an ear that lies flat, as points and the way they face
function laid(e, pts) {
  const {y0, z0, C, N, H, B, seen, side} = e, h = i => B[i] + Math.max(0, H[i] - B[i]) * FIT.ears.flat * e.soft[i];
  for (let y = 2; y < N - 2; y += 2) for (let x = 2; x < N - 2; x += 2) {
    const i = y * N + x;
    if (!(e.soft[i] > 0)) continue;
    const dz = (h(i + 2) - h(i - 2)) / (4 * C), dy = (h(i + 2 * N) - h(i - 2 * N)) / (4 * C), l = Math.hypot(1, dy, dz);
    pts.push(h(i) * side, y0 + (y + 0.5) * C, z0 + (x + 0.5) * C, side / l, -dy / l, -dz / l);
  }
}
// which ears a style hangs over: [left, right], 0 or 1. lines: its line objects of scalp hair, index(line) their segments
export function overEars(THREE, lines, ears, index) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), count = ears.sides.map(e => new Uint8Array(e.N * e.N));
  for (const o of lines) {
    const pos = o.geometry?.getAttribute('position'), idx = pos && index(o);
    for (let s = 0; idx && s + 1 < idx.length; s += 2) {
      a.fromBufferAttribute(pos, idx[s]).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, idx[s + 1]).applyMatrix4(o.matrixWorld);
      ears.sides.forEach((e, k) => {
        if ((a.x * e.side < 0.03 && b.x * e.side < 0.03) || Math.max(a.y, b.y) < e.y0 || Math.min(a.y, b.y) > e.y0 + e.N * e.C) return;
        const n = Math.max(1, Math.ceil(a.distanceTo(b) / e.C));
        for (let i = 0; i < n; i++) {
          const t = i / n, x = Math.floor((a.z + (b.z - a.z) * t - e.z0) / e.C), y = Math.floor((a.y + (b.y - a.y) * t - e.y0) / e.C), at = y * e.N + x;
          if (x >= 0 && y >= 0 && x < e.N && y < e.N && e.seen[at] && count[k][at] < 9 && (a.x + (b.x - a.x) * t) * e.side > e.B[at] - 0.004) count[k][at]++;
        }
      });
    }
  }
  return ears.sides.map((e, k) => { let all = 0, over = 0; for (let i = 0; i < e.seen.length; i++) if (e.seen[i]) { all++; if (count[k][i] > 2) over++; } return over > all * FIT.ears.over ? 1 : 0; });
}
// the ears of the model itself: flat or as they are. Answers whether anything moved
export function layEars(THREE, ears, flat) {
  const o = ears.mesh, g = o.geometry, key = flat.join('');
  if (ears.now === key) return false;
  const was = g.userData.sgWas ||= g.getAttribute('position');
  let next = was;
  if (flat.some(Boolean)) {
    next = (ears.made ||= {})[key];
    if (!next) {
      const P = new Float32Array(was.count * 3), p = new THREE.Vector3(), back = new THREE.Matrix4().copy(o.bindMatrix).invert();
      for (let i = 0; i < was.count; i++) {
        p.fromBufferAttribute(was, i).applyMatrix4(o.bindMatrix);
        ears.sides.forEach((e, k) => { if (flat[k]) p.x -= e.side * rise(e, p.x, p.y, p.z) * (1 - FIT.ears.flat); });
        p.applyMatrix4(back).toArray(P, i * 3);
      }
      next = ears.made[key] = new THREE.BufferAttribute(P, 3);
    }
  }
  ears.now = key;
  if (g.getAttribute('position') === next) return false;
  g.setAttribute('position', next);
  return true;
}

// a point of a model and the way it faces, moved by its bones into the world, as the card does it
function moved(o, i, p, q) {
  q.multiplyScalar(0.01).add(p);
  o.applyBoneTransform(i, p); o.applyBoneTransform(i, q);
  p.applyMatrix4(o.matrixWorld); q.applyMatrix4(o.matrixWorld).sub(p).normalize();
}

// near a surface: the distance to the plane of its nearest point. pts[i..]: the point and the way it faces; B: how near the nearest one was
function near(D, B, {box, size: [nx, ny, nz], cell}, pts, i, reach) {
  const x = (pts[i] - box[0]) / cell, y = (pts[i + 1] - box[1]) / cell, z = (pts[i + 2] - box[2]) / cell, u = pts[i + 3], v = pts[i + 4], w = pts[i + 5];
  const x0 = Math.max(0, Math.ceil(x - reach)), x1 = Math.min(nx - 1, Math.floor(x + reach)), y0 = Math.max(0, Math.ceil(y - reach)), y1 = Math.min(ny - 1, Math.floor(y + reach)), z0 = Math.max(0, Math.ceil(z - reach)), z1 = Math.min(nz - 1, Math.floor(z + reach));
  for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let h = x0, at = (k * ny + j) * nx + x0; h <= x1; h++, at++) {
    const dx = h - x, dy = j - y, dz = k - z, e = dx * dx + dy * dy + dz * dz;
    if (e < B[at]) { B[at] = e; D[at] = (dx * u + dy * v + dz * w) * cell; }
  }
}

// evened out, so hair that lies on it lies smooth (B: room to work in)
async function even(D, B, {size: [nx, ny, nz]}, yieldFn) {
  const all = nx * ny * nz;
  for (const s of [1, nx, nx * ny]) {
    for (let at = s; at < all - s; at++) B[at] = (D[at - s] + 2 * D[at] + D[at + s]) / 4;
    for (let at = s; at < all - s; at++) D[at] = B[at];
    await yieldFn();
  }
}

// the grid, read between its points
function shapeOf(D, {box, size, cell}) {
  const [nx, ny, nz] = size, row = nx, page = nx * ny, n = new Float32Array(3);
  const at = (x, y, z) => {
    const fx = (x - box[0]) / cell, fy = (y - box[1]) / cell, fz = (z - box[2]) / cell, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) { n[0] = n[1] = n[2] = 0; return Infinity; }
    const a = fx - i, b = fy - j, c = fz - k, o = k * page + j * row + i;
    const p000 = D[o], p100 = D[o + 1], p010 = D[o + row], p110 = D[o + row + 1], p001 = D[o + page], p101 = D[o + page + 1], p011 = D[o + page + row], p111 = D[o + page + row + 1];
    const y00 = p000 + (p100 - p000) * a, y10 = p010 + (p110 - p010) * a, y01 = p001 + (p101 - p001) * a, y11 = p011 + (p111 - p011) * a, z0 = y00 + (y10 - y00) * b, z1 = y01 + (y11 - y01) * b;
    const gx = ((p100 - p000) * (1 - b) + (p110 - p010) * b) * (1 - c) + ((p101 - p001) * (1 - b) + (p111 - p011) * b) * c, gy = (y10 - y00) * (1 - c) + (y11 - y01) * c, gz = z1 - z0, l = Math.hypot(gx, gy, gz) || 1;
    n[0] = gx / l; n[1] = gy / l; n[2] = gz / l;
    return z0 + (z1 - z0) * c;
  };
  return {at, n, D, box, size, cell};
}

const smooth = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// strands: [{p: Float32Array of points (x, y, z from the root on), r: 0 to 1, its own height}] in the files' space, moved in place.
// root and under: how soon it leaves its root, and how deep that is. Answers {in: points that were in the skin, fell: strands that were let down}
export function settleHair(strands, head, {fall = true, root = FIT.root, under = 0.001} = {}) {
  const fell = fall ? letDown(strands, head) : 0;
  let inside = 0, U = new Float32Array(96);
  for (const {p, r} of strands) {
    const n = p.length / 3, low = FIT.low + FIT.spread * r;
    if (U.length < p.length) U = new Float32Array(p.length * 2);
    for (let turn = 0; turn < 3; turn++) {
      let any = false, run = 0;
      U.fill(0, 0, p.length);
      for (let i = 1; i < n; i++) {
        const q = i * 3;
        run += Math.hypot(p[q] - p[q - 3], p[q + 1] - p[q - 2], p[q + 2] - p[q - 1]);
        const d = head.at(p[q], p[q + 1], p[q + 2]);
        if (!(d < FIT.top)) continue;
        if (!turn && d < -0.0005 && run > root) inside++;
        // at its root hair is under the skin; from there on what lies lowest lies at `low`, and the rest over it in the same order
        const from = -under + (low + under) * smooth(run / root), room = FIT.top - from, by = (turn ? from : from + room * Math.exp((d - FIT.top) / room)) - d;
        if (by < 1e-5) continue;
        U[q] = head.n[0] * by; U[q + 1] = head.n[1] * by; U[q + 2] = head.n[2] * by;
        any = true;
      }
      if (!any) break;
      // the points beside a moved one go some of the way with it: no kink where a strand comes out
      for (let i = n - 1; i > 0; i--) {
        const q = i * 3, z = Math.min(n - 1, i + 1) * 3;
        for (let a = 0; a < 3; a++) p[q + a] += turn < 2 ? U[q + a] * 0.6 + (U[q - 3 + a] + U[z + a]) * 0.2 : U[q + a];
      }
    }
  }
  return {in: inside, fell};
}

// the strands that float in the air are let down, unless they are the style itself (an afro). Answers how many were
export function letDown(strands, head) {
  const loose = [];
  for (const s of strands) { const k = floats(s.p, head); if (k >= 0) loose.push([s, k]); }
  if (!loose.length || loose.length > Math.max(12, strands.length * FIT.share)) return 0;
  for (const [s, k] of loose) drop(s.p, k);
  return loose.length;
}

// where a strand leaves the head for good, if what comes after hangs in the air: -1 when it doesn't
function floats(p, head) {
  const n = p.length / 3;
  let k = 0, run = 0;
  for (let i = 0; i < n; i++) { const d = head.at(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (d < 0.02) k = i; }
  for (let i = k + 1; i < n; i++) run += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
  if (run < FIT.loose) return -1;
  const e = (n - 1) * 3, dx = p[e] - p[k * 3], dy = p[e + 1] - p[k * 3 + 1], dz = p[e + 2] - p[k * 3 + 2], l = Math.hypot(dx, dy, dz) || 1;
  if (dy / l < -0.72) return -1;                       // it hangs down as it is
  return head.at(p[e], p[e + 1], p[e + 2]) > FIT.clear ? k : -1;
}

// a loose strand let down: turned at the place it leaves the head, more and more over its first third, until it hangs
function drop(p, k) {
  const n = p.length / 3, o = k * 3, e = (n - 1) * 3, ox = p[o], oy = p[o + 1], oz = p[o + 2];
  const dx = p[e] - ox, dy = p[e + 1] - oy, dz = p[e + 2] - oz, flat = Math.hypot(dx, dz) || 1e-6, l = Math.hypot(flat, dy);
  // the turn: about a level line across the way it points, from where it points to nearly straight down
  const ax = dz / flat, az = -dx / flat, now = Math.acos(Math.max(-1, Math.min(1, -dy / l))), turn = Math.max(0, now - 0.16);
  let run = 0, total = 0;
  for (let i = k + 1; i < n; i++) total += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
  const src = p.slice(), way = [0, 0, 0];
  for (let i = k + 1; i < n; i++) {
    const q = i * 3;
    way[0] = src[q] - src[q - 3]; way[1] = src[q + 1] - src[q - 2]; way[2] = src[q + 2] - src[q - 1];
    run += Math.hypot(way[0], way[1], way[2]);
    const a = turn * smooth(run / (total * 0.35)), c = Math.cos(a), s = Math.sin(a), dot = (ax * way[0] + az * way[2]) * (1 - c);
    // (Rodrigues, about (ax, 0, az))
    p[q] = p[q - 3] + way[0] * c - az * way[1] * s + ax * dot;
    p[q + 1] = p[q - 2] + way[1] * c + (az * way[0] - ax * way[2]) * s;
    p[q + 2] = p[q - 1] + way[2] * c + ax * way[1] * s + az * dot;
  }
}

// a long strand as it falls: p, its points in the world from the root on, moved in place; body, the shape of the character as it
// stands; from there on down (below, a height) what has nothing under it turns until it hangs, and what would go into the
// body lies on it. Every piece turns with the stretch it is part of, so a curl stays a curl. r: 0 to 1, its own height
let was = new Float32Array(192);
export function drape(p, body, below, r = 0.5) {
  const n = p.length / 3, low = 0.0015 + 0.006 * r;
  let k = 1;
  while (k < n && p[k * 3 + 1] > below) k++;
  if (k > n - 2) return false;
  if (was.length < p.length) was = new Float32Array(p.length * 2);
  was.set(p);
  const long = i => Math.hypot(was[i * 3] - was[i * 3 - 3], was[i * 3 + 1] - was[i * 3 - 2], was[i * 3 + 2] - was[i * 3 - 1]);
  let turned = 0, run = 0;
  for (let i = k; i < n; i++) {
    const q = i * 3, l = long(i);
    let x = was[q] - was[q - 3], y = was[q + 1] - was[q - 2], z = was[q + 2] - was[q - 1], j = i, far = l;
    run += l;
    while (j < n - 1 && far < FIT.ahead) far += long(++j);
    // the way the next stretch of it goes: how far off straight down, and how curly it is
    const cx = was[j * 3] - was[q - 3], cy = was[j * 3 + 1] - was[q - 2], cz = was[j * 3 + 2] - was[q - 1], c = Math.hypot(cx, cy, cz) || 1e-6, flat = Math.hypot(cx, cz);
    const free = smooth((body.at(p[q - 3], p[q - 2], p[q - 1]) - 0.008) / 0.02), lean = Math.acos(Math.max(-1, Math.min(1, -cy / c)));
    turned += (Math.max(0, lean - FIT.lean - 2.5 * (1 - c / Math.max(c, far))) * free * smooth(run / 0.05) - turned) * Math.min(1, l / 0.02);
    if (turned > 0.002 && flat > 1e-6) {
      // (Rodrigues, about the level line across its way)
      const ax = cz / flat, az = -cx / flat, co = Math.cos(turned), si = Math.sin(turned), dot = (ax * x + az * z) * (1 - co), X = x, Y = y, Z = z;
      x = X * co - az * Y * si + ax * dot; y = Y * co + (az * X - ax * Z) * si; z = Z * co + ax * Y * si + az * dot;
    }
    for (let turn = 0; turn < 2; turn++) {
      const d = body.at(p[q - 3] + x, p[q - 2] + y, p[q - 1] + z);
      if (!(d < low)) break;
      const by = low - Math.max(d, -0.02);
      x += body.n[0] * by; y += body.n[1] * by; z += body.n[2] * by;
      const s = l / (Math.hypot(x, y, z) || 1);
      x *= s; y *= s; z *= s;
    }
    p[q] = p[q - 3] + x; p[q + 1] = p[q - 2] + y; p[q + 2] = p[q - 1] + z;
  }
  return true;
}

// points between the points of a strand, along the smooth curve through them (as viewer-hair.js draws it): times as many pieces
function finer(p, times) {
  const n = p.length / 3, out = new Float32Array(((n - 1) * times + 1) * 3);
  for (let i = 0, o = 0; i < n - 1; i++) for (let k = 0; k < times; k++) {
    const t = k / times, tt = t * t, ttt = tt * t;
    for (let a = 0; a < 3; a++) {
      const b = p[i * 3 + a], c = p[i * 3 + 3 + a], l = i ? p[i * 3 - 3 + a] : 2 * b - c, r = i + 2 < n ? p[i * 3 + 6 + a] : 2 * c - b;
      out[o++] = 0.5 * (2 * b + (c - l) * t + (2 * l - 5 * b + 4 * c - r) * tt + (3 * b - l - 3 * c + r) * ttt);
    }
  }
  for (let a = 0; a < 3; a++) out[out.length - 3 + a] = p[(n - 1) * 3 + a];
  return out;
}

// the strands of a line object, moved: [{at: the file's points of it, p: where they are now, in `times` as many pieces}]; back: into
// the object's own space. It gets a geometry of its own: other lines of the file may share the old one. A strand with a broken
// number in it is left out: the size and the pieces of all the others are worked out from every one of them
export function write(THREE, o, every, times, back) {
  const mine = every.filter(({p}) => { let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i]; return Number.isFinite(sum); });
  const g = o.geometry, col = g.getAttribute('color'), size = col?.itemSize || 0, n = mine.reduce((a, s) => a + s.p.length / 3, 0), v = new THREE.Vector3();
  const a = new Float32Array(n * 3), c = size ? new Float32Array(n * size) : null, ix = new Uint32Array((n - mine.length) * 2);
  let i = 0, q = 0;
  for (const {at, p} of mine) for (let k = 0; k < p.length / 3; k++, i++) {
    v.fromArray(p, k * 3).applyMatrix4(back).toArray(a, i * 3);
    if (k) { ix[q++] = i - 1; ix[q++] = i; }
    if (!c) continue;
    const h = Math.floor(k / times), t = k / times - h, x = at[h], y = at[Math.min(at.length - 1, h + 1)];
    for (let e = 0; e < size; e++) { const l = col.getComponent(x, e); c[i * size + e] = l + (col.getComponent(y, e) - l) * t; }
  }
  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.BufferAttribute(a, 3));
  if (c) next.setAttribute('color', new THREE.BufferAttribute(c, size));
  next.setIndex(new THREE.BufferAttribute(ix, 1));
  next.userData = {...g.userData};
  o.geometry = next;
  o.isLineSegments = true;
}

// some straight styles have a few wavy strands laid over all the others: drawn as strong as those they make the whole head
// look crimped. Such a group is combed: each of its strands goes most of the way to the straight one that grows beside it
// and falls most like it. groups: the strands of each line object. Answers how many were combed
export async function comb(groups, yieldFn = async () => {}) {
  const bend = groups.map(l => {
    let turn = 0, run = 0;
    for (const {p} of l) for (let k = 3; k + 3 < p.length; k += 3) {
      const ax = p[k] - p[k - 3], ay = p[k + 1] - p[k - 2], az = p[k + 2] - p[k - 1], bx = p[k + 3] - p[k], by = p[k + 4] - p[k + 1], bz = p[k + 5] - p[k + 2], a = Math.hypot(ax, ay, az), b = Math.hypot(bx, by, bz);
      if (a * b > 1e-12) { turn += Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (a * b)))); run += b; }
    }
    return run ? turn / run : 0;
  });
  const total = groups.reduce((a, l) => a + l.length, 0);
  let n = 0;
  for (let i = 0; i < groups.length; i++) {
    const l = groups[i], rest = groups.map((x, k) => [x, bend[k]]).filter(([x, b], k) => k !== i && x.length && b * COMB.over < bend[i]), all = rest.reduce((a, [x]) => a + x.length, 0);
    if (!l.length || l.length > total * COMB.share || all < total * 0.6 || rest.reduce((a, [x, b]) => a + x.length * b, 0) / all > COMB.straight) continue;
    // the straight ones by where they grow
    const roots = new Map(), lines = new Map(), at = s => { let q = lines.get(s); if (!q) lines.set(s, q = spaced(s.p)); return q; };
    const cell = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, C = COMB.cell;
    for (const [x] of rest) for (const s of x) { const k = cell(Math.floor(s.p[0] / C), Math.floor(s.p[1] / C), Math.floor(s.p[2] / C)), q = roots.get(k); if (q) q.push(s); else roots.set(k, [s]); }
    for (const s of l) {
      const {p} = s, near = [], [cx, cy, cz] = [0, 1, 2].map(e => Math.floor(p[e] / C)), own = spaced(p);
      for (let r = 0; r < 4 && near.length < COMB.near; r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
        for (const g of roots.get(cell(cx + x, cy + y, cz + z)) || []) near.push([(g.p[0] - p[0]) ** 2 + (g.p[1] - p[1]) ** 2 + (g.p[2] - p[2]) ** 2, g]);
      }
      if (near.length > COMB.near) { near.sort((a, b) => a[0] - b[0]); near.length = COMB.near; }
      let best = null, least = Infinity;
      for (const [, g] of near) { const q = at(g); let d = 0; for (const k of [4, 8, 12, 16]) d += Math.hypot(q[k * 3] - own[k * 3], q[k * 3 + 1] - own[k * 3 + 1], q[k * 3 + 2] - own[k * 3 + 2]); if (d < least) { least = d; best = q; } }
      if (!best) continue;
      // (as far along it as its own length goes: a short hair stays short)
      const m = p.length / 3 - 1, o = [p[0] - best[0], p[1] - best[1], p[2] - best[2]], far = Math.min(1, stretch(p) / (stretch(best) || 1));
      for (let k = 1; k <= m; k++) {
        const t = k / m * 16 * far, h = Math.min(15, Math.floor(t)), f = t - h, go = (1 - COMB.keep) * smooth(k / m * 5);
        for (let e = 0; e < 3; e++) { const x = best[h * 3 + e] + (best[h * 3 + 3 + e] - best[h * 3 + e]) * f + o[e]; p[k * 3 + e] += (x - p[k * 3 + e]) * go; }
      }
      if ((++n & 255) === 0) await yieldFn();
    }
  }
  return n;
}
const COMB = Object.freeze({over: 1.7, share: 0.15, straight: 13, cell: 0.004, near: 8, keep: 0.22});      // how much wavier than the rest (which turns less than `straight` radians a metre), at most what share, and how much of its waves stays
// how far a strand reaches from its root
const stretch = p => { const n = p.length; return Math.hypot(p[n - 3] - p[0], p[n - 2] - p[1], p[n - 1] - p[2]); };
// seventeen points along a strand, evenly spread
function spaced(p) {
  const n = p.length / 3, run = new Float32Array(n), out = new Float32Array(51);
  for (let i = 1; i < n; i++) run[i] = run[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
  for (let k = 0, i = 0; k <= 16; k++) {
    const d = run[n - 1] * k / 16;
    while (i < n - 2 && run[i + 1] < d) i++;
    const f = run[i + 1] > run[i] ? Math.min(1, (d - run[i]) / (run[i + 1] - run[i])) : 0;
    for (let e = 0; e < 3; e++) out[k * 3 + e] = p[i * 3 + e] + (p[i * 3 + 3 + e] - p[i * 3 + e]) * f;
  }
  return out;
}

// the same for a file's strands, before they are built (viewer-hair.js buildAll): lines, its line objects of scalp hair under
// root; index(line) their segments. The points move in the space all files share, in slices. A strand with few points gets more
// between them (FIT.long): five centimetres in one piece cut through the curve of a head
// long, most: the longest piece, and how many a file's piece may become (a style with waves needs short ones). wear(groups,
// head) dresses the strands of each line object before they settle (viewer.js). skin: skinOf the head, for a haircut that needs fill
export async function settleLines(THREE, root, lines, head, index, yieldFn = async () => {}, {long: piece = FIT.long, most = 3, wear = null, skin = null} = {}) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), back = new THREE.Matrix4(), out = {in: 0, fell: 0, points: 0, combed: 0}, all = [], done = [];
  for (const o of lines) {
    const pos = o.geometry?.getAttribute('position'), idx = pos && index(o), segs = idx ? idx.length >> 1 : 0, mine = [];
    if (!segs) continue;
    let from = 0, long = 0;
    for (let s = 1; s <= segs; s++) {
      if (s < segs && idx[s * 2] === idx[s * 2 - 1]) continue;
      const at = new Uint32Array(s - from + 1), p = new Float32Array((s - from + 1) * 3);
      at[0] = idx[from * 2];
      for (let k = from; k < s; k++) at[k - from + 1] = idx[k * 2 + 1];
      for (let k = 0; k < at.length; k++) v.fromBufferAttribute(pos, at[k]).applyMatrix4(o.matrixWorld).toArray(p, k * 3);
      for (let k = 3; k < p.length; k += 3) long += Math.hypot(p[k] - p[k - 3], p[k + 1] - p[k - 2], p[k + 2] - p[k - 1]);
      if (head.at(p[0], p[1], p[2]) > -FIT.deep) mine.push({at, p, r: ((Math.imul(from + 1, 2654435761) >>> 0) % 997) / 997});
      from = s;
    }
    const times = Math.max(1, Math.min(most, Math.ceil(long / segs / piece)));
    if (times > 1) for (const s of mine) s.p = finer(s.p, times);
    for (const s of mine) { all.push(s); out.points += s.p.length / 3; }
    done.push([o, mine, times]);
    await yieldFn();
  }
  const groups = done.map(d => d[1]);
  if (skin) out.full = await fill(groups, skin, yieldFn);
  out.combed = await comb(groups, yieldFn);
  // (it may leave strands out and put others in)
  if (wear) Object.assign(out, await wear(groups, head));
  const again = () => { all.length = 0; for (const mine of groups) for (const s of mine) all.push(s); };
  if (wear || skin) again();
  await yieldFn();
  // which strands float is a question for the whole style; the rest goes strand by strand
  out.fell = letDown(all, head);
  if (out.last) { out.few += out.last(); delete out.last; again(); }
  for (let i = 0; i < all.length; i += 1500) { out.in += settleHair(all.slice(i, i + 1500), head, {fall: false}).in; await yieldFn(); }
  for (const [o, mine, times] of done) {
    write(THREE, o, mine, times, back.copy(o.matrixWorld).invert());
    await yieldFn();
  }
  return out;
}
