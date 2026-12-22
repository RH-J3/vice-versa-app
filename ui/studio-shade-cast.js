// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): Vice Studio's CAR SHADE rays, in plain JavaScript.
//
// A box tree over the car's triangles and a ray that finds the nearest face it meets. Used by the shade bake on the page
// and in its workers (studio-shade-worker.js). Plain numbers in typed arrays, nothing made per ray: about twice as quick
// as the general-purpose tree it replaces here (three-mesh-bvh), which made an object for every hit.

const LEAF = 4;

// a box tree over the triangles: each node keeps its box (6 numbers), and either two children or a run of triangles
export function build(tri) {
  const n = tri.length / 9, ids = new Uint32Array(n), cen = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    ids[i] = i;
    const o = i * 9;
    cen[i * 3] = (tri[o] + tri[o + 3] + tri[o + 6]) / 3;
    cen[i * 3 + 1] = (tri[o + 1] + tri[o + 4] + tri[o + 7]) / 3;
    cen[i * 3 + 2] = (tri[o + 2] + tri[o + 5] + tri[o + 8]) / 3;
  }
  const cap = Math.max(1, 2 * Math.ceil(n / LEAF) * 2);
  let box = new Float32Array(cap * 6), left = new Int32Array(cap), start = new Uint32Array(cap), count = new Uint32Array(cap);
  let used = 0;
  const grow = () => {
    const nb = new Float32Array(box.length * 2); nb.set(box); box = nb;
    const nl = new Int32Array(left.length * 2); nl.set(left); left = nl;
    const ns = new Uint32Array(start.length * 2); ns.set(start); start = ns;
    const nc = new Uint32Array(count.length * 2); nc.set(count); count = nc;
  };
  const todo = [[0, n, -1, 0]];
  while (todo.length) {
    const [s, e, parent, side] = todo.pop();
    if (used >= left.length) grow();
    const id = used++;
    // an inner node keeps its left child in left and its right child in start; a leaf has left -1
    if (parent >= 0) (side === 1 ? left : start)[parent] = id;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let k = s; k < e; k++) {
      const t = ids[k], o = t * 9;
      for (let j = 0; j < 9; j += 3) {
        const a = tri[o + j], b = tri[o + j + 1], c = tri[o + j + 2];
        if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (c < z0) z0 = c; if (c > z1) z1 = c;
      }
      const a = cen[t * 3], b = cen[t * 3 + 1], c = cen[t * 3 + 2];
      if (a < cx0) cx0 = a; if (a > cx1) cx1 = a; if (b < cy0) cy0 = b; if (b > cy1) cy1 = b; if (c < cz0) cz0 = c; if (c > cz1) cz1 = c;
    }
    box[id * 6] = x0; box[id * 6 + 1] = y0; box[id * 6 + 2] = z0; box[id * 6 + 3] = x1; box[id * 6 + 4] = y1; box[id * 6 + 5] = z1;
    const dx = cx1 - cx0, dy = cy1 - cy0, dz = cz1 - cz0;
    if (e - s <= LEAF || Math.max(dx, dy, dz) < 1e-6) { left[id] = -1; start[id] = s; count[id] = e - s; continue; }
    const ax = dx >= dy && dx >= dz ? 0 : dy >= dz ? 1 : 2, mid = ax === 0 ? cx0 + dx / 2 : ax === 1 ? cy0 + dy / 2 : cz0 + dz / 2;
    let i = s, j = e - 1;
    while (i <= j) {
      if (cen[ids[i] * 3 + ax] < mid) i++;
      else { const t = ids[i]; ids[i] = ids[j]; ids[j] = t; j--; }
    }
    let m = i;
    if (m === s || m === e) m = (s + e) >> 1;
    count[id] = 0;
    // the right half is pushed first, so the left one is made next
    todo.push([m, e, id, 2], [s, m, id, 1]);
  }
  // put the triangles in tree order, so a leaf reads one run
  const out = new Float32Array(tri.length);
  for (let k = 0; k < n; k++) out.set(tri.subarray(ids[k] * 9, ids[k] * 9 + 9), k * 9);
  return {box, left, start, count, tri: out};
}

// the nearest face a ray meets before far: 0 none, 1 its front, 2 its back
const stack = new Int32Array(256);
export function cast(T, ox, oy, oz, dx, dy, dz, far) {
  const {box, left, start, count, tri} = T, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let best = far, hit = 0, sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const id = stack[--sp], b = id * 6;
    let t0 = (box[b] - ox) * ix, t1 = (box[b + 3] - ox) * ix;
    let tmin = t0 < t1 ? t0 : t1, tmax = t0 < t1 ? t1 : t0;
    t0 = (box[b + 1] - oy) * iy; t1 = (box[b + 4] - oy) * iy;
    tmin = Math.max(tmin, t0 < t1 ? t0 : t1); tmax = Math.min(tmax, t0 < t1 ? t1 : t0);
    t0 = (box[b + 2] - oz) * iz; t1 = (box[b + 5] - oz) * iz;
    tmin = Math.max(tmin, t0 < t1 ? t0 : t1); tmax = Math.min(tmax, t0 < t1 ? t1 : t0);
    if (tmax < Math.max(tmin, 0) || tmin > best) continue;
    const l = left[id];
    if (l >= 0) { stack[sp++] = start[id]; stack[sp++] = l; continue; }
    for (let k = start[id], e = k + count[id]; k < e; k++) {
      const o = k * 9;
      const ax = tri[o], ay = tri[o + 1], az = tri[o + 2];
      const e1x = tri[o + 3] - ax, e1y = tri[o + 4] - ay, e1z = tri[o + 5] - az;
      const e2x = tri[o + 6] - ax, e2y = tri[o + 7] - ay, e2z = tri[o + 8] - az;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az;
      const u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t <= 0 || t >= best) continue;
      best = t;
      // the face's normal (e1 x e2) against the ray: along it = the back of the face
      hit = (e1y * e2z - e1z * e2y) * dx + (e1z * e2x - e1x * e2z) * dy + (e1x * e2y - e1y * e2x) * dz > 0 ? 2 : 1;
    }
  }
  return hit;
}
