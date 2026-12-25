// Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): clothes that follow the body's shape in the 3D views.
//
// A body slider moves the body's own small bones (BM_..., MH_...). Most clothes hang on rig bones of their own (GM_...),
// which the game drives along and the slider files don't name: a skirt stayed where it was and the skin came through.
// So every cloth vertex looks once, in the pose the pieces were modelled in, which skin lies next to it, and takes
// over how far that skin moves at each change of the shape. The game's own shape is left exactly as it was. Skin that
// lies well under cloth is marked as covered as well (the viewer's sgCover), so a coarse edge can never show it.
//
// Pure maths over three.js objects; three comes in from the caller, nothing is loaded here.
export const FIT = {cell: .03, wide: .1, near: .02, far: .125, loose: .6, gap: .005, slack: .12, k: 6, cover: .085, step: .009, close: .009, hem: .013, neck: .024};

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// points in a box of cells: near(x, y, z, r, visit) calls visit(index, squared distance) for those within r (r <= size)
function cells(P, n, size, step = 1) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n * 3; i++) { const c = i % 3; if (P[i] < low[c]) low[c] = P[i]; if (P[i] > high[c]) high[c] = P[i]; }
  const [X, Y, Z] = low.map((v, c) => Math.min(400, Math.floor((high[c] - v) / size) + 1)), first = new Int32Array(X * Y * Z).fill(-1), next = new Int32Array(n);
  const at = (v, c, top) => Math.min(top - 1, Math.floor((v - low[c]) / size));
  for (let i = 0; i < n; i += step) { const k = (at(P[i * 3], 0, X) * Y + at(P[i * 3 + 1], 1, Y)) * Z + at(P[i * 3 + 2], 2, Z); next[i] = first[k]; first[k] = i; }
  return (x, y, z, r, visit) => {
    const rr = r * r, a = Math.floor((x - low[0]) / size), b = Math.floor((y - low[1]) / size), c = Math.floor((z - low[2]) / size);
    for (let i = Math.max(0, a - 1), I = Math.min(X - 1, a + 1); i <= I; i++) for (let j = Math.max(0, b - 1), J = Math.min(Y - 1, b + 1); j <= J; j++) for (let k = Math.max(0, c - 1), K = Math.min(Z - 1, c + 1); k <= K; k++) {
      for (let v = first[(i * Y + j) * Z + k]; v >= 0; v = next[v]) {
        const dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d <= rr && visit(v, d) === false) return;
      }
    }
  };
}

const meshes = (root, test = () => true) => { const out = []; root.traverse(o => { if (o.isSkinnedMesh && o.geometry?.attributes.skinIndex && o.geometry.attributes.position && test(o)) out.push(o); }); return out; };

// a mesh's vertices in the pose it was modelled in, with normals, joints and weights as plain arrays
function read(THREE, o) {
  const {position, normal, skinIndex, skinWeight} = o.geometry.attributes, n = position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  const p = new THREE.Vector3(), m = o.bindMatrix, nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(m).toArray(P, i * 3);
    if (normal) p.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
    let sum = 0;
    for (let k = 0; k < 4; k++) { I[i * 4 + k] = skinIndex.getComponent(i, k); sum += W[i * 4 + k] = skinWeight.getComponent(i, k); }
    if (sum > 0 && Math.abs(sum - 1) > 1e-4) for (let k = 0; k < 4; k++) W[i * 4 + k] /= sum;
  }
  return {o, n, P, N, I, W};
}

// where every bone stands for a body shape alone, without the standing pose or the idle: the same sums as the viewer's
// posed() and poseGrafted(), from the figure's own rest
function stand(THREE, base, shape) {
  const done = new Map(), list = shape?.bones || {}, ok = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  const local = b => {
    const own = base.bones.get(b.name) === b, r = base.rest.get(b.name), x = list[b.name];
    const [p, q, s] = (own ? r : b.userData.sgRest) || [b.position, b.quaternion, b.scale], P = p.clone(), Q = q.clone(), S = s.clone();
    if (x && own) {
      if (ok(x.t, 3)) P.fromArray(x.t);
      if (ok(x.r, 4)) Q.fromArray(x.r).normalize();
      if (ok(x.s, 3)) S.fromArray(x.s);
    } else if (x && r && b.userData.sgRest) {
      if (ok(x.t, 3)) P.add(new THREE.Vector3().fromArray(x.t).sub(r[0]));
      if (ok(x.r, 4)) Q.premultiply(new THREE.Quaternion().fromArray(x.r).normalize().multiply(r[1].clone().invert()));
      if (ok(x.s, 3)) S.multiply(new THREE.Vector3().fromArray(x.s).divide(r[2]));
    }
    return new THREE.Matrix4().compose(P, Q, S);
  };
  const world = b => {
    if (!b || b === base.root) return null;
    if (!done.has(b)) { const up = world(b.parent), m = local(b); done.set(b, up ? m.premultiply(up) : m); }
    return done.get(b);
  };
  // a skeleton's matrices for that shape, three rows of four numbers for each joint
  return skeleton => {
    const {bones, boneInverses} = skeleton, out = new Float32Array(bones.length * 12), m = new THREE.Matrix4();
    bones.forEach((b, j) => {
      const w = world(b);
      if (w) m.multiplyMatrices(w, boneInverses[j]); else m.copy(boneInverses[j]);
      const e = m.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[j * 12 + r * 4 + c] = e[c * 4 + r];
    });
    return out;
  };
}

// one vertex's blended matrix
function blend(J, I, W, i, out) {
  out.fill(0);
  for (let k = 0; k < 4; k++) {
    const w = W[i * 4 + k];
    if (w) { const j = I[i * 4 + k] * 12; for (let c = 0; c < 12; c++) out[c] += w * J[j + c]; }
  }
  return out;
}

// vertices that share a place (seams): the first one's number for each
function weld(P, n) {
  const seen = new Map(), out = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(P[i * 3] * 5e3) + ',' + Math.round(P[i * 3 + 1] * 5e3) + ',' + Math.round(P[i * 3 + 2] * 5e3);
    if (!seen.has(k)) seen.set(k, i);
    out[i] = seen.get(k);
  }
  return out;
}

function faceNormals(P, n, index, same) {
  const N = new Float32Array(n * 3);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) { const s = same[index[t + k]] * 3; N[s] += x; N[s + 1] += y; N[s + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const s = i * 3, l = Math.hypot(N[s], N[s + 1], N[s + 2]); if (l > 0) { N[s] /= l; N[s + 1] /= l; N[s + 2] /= l; } }
  return N;
}

const indexOf = g => g.userData.sgAll || g.index?.array || Uint32Array.from({length: g.attributes.position.count}, (_, i) => i);
const seeThrough = m => !!m && (m.transparent || m.alphaTest > 0 || m.alphaToCoverage || m.alphaHash);

// base: the viewer's figure ({root, bones, rest}); garments: the worn pieces, bound to it already; covers(piece, number):
// whether skin under it may go. Returns {shape(pose), skin}: shape() lays the clothes over the body's new shape (null:
// its own), skin counts what is covered. followBody does it at once, followSoon in slices, so that a phone stays awake
export function followBody(...args) {
  const run = follow(...args);
  for (;;) { const {done, value} = run.next(); if (done) return value; }
}
export async function followSoon(THREE, base, garments, options = {}, {slice = 12, rest = () => new Promise(done => setTimeout(done))} = {}) {
  const run = follow(THREE, base, garments, options);
  for (let from = performance.now();;) {
    const {done, value} = run.next();
    if (done) return value;
    if (performance.now() - from > slice) { await rest(); options.signal?.throwIfAborted(); from = performance.now(); }
  }
}
function* follow(THREE, base, garments, {isSkin, covers = () => true} = {}) {
  const at = stand(THREE, base, null);
  const body = meshes(base.root, o => ![...garments].some(g => within(o, g)) && [].concat(o.material).some(isSkin))
    .map(o => read(THREE, o)).filter(m => { let low = Infinity; for (let i = 0; i < m.n; i++) low = Math.min(low, m.P[i * 3 + 1]); return low < .4; });
  const total = body.reduce((s, m) => s + m.n, 0), from = [];
  if (!total) return null;
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), owner = new Uint8Array(total);
  let z = 0;
  body.forEach((m, b) => { from.push(z); P.set(m.P, z * 3); N.set(m.N, z * 3); owner.fill(b, z, z + m.n); z += m.n; m.J = at(m.o.skeleton); });
  const close = cells(P, total, FIT.cell), far = cells(P, total, FIT.wide, 3), hit = new Uint8Array(total), used = new Uint8Array(total);
  const A = new Float64Array(12), ks = new Int32Array(FIT.k), kd = new Float64Array(FIT.k);
  let kn = 0;
  const keep = (v, d) => {
    if (kn === FIT.k && d >= kd[kn - 1]) return;
    let i = kn < FIT.k ? kn++ : kn - 1;
    while (i > 0 && kd[i - 1] > d) { kd[i] = kd[i - 1]; ks[i] = ks[i - 1]; i--; }
    kd[i] = d; ks[i] = v;
  };
  const touch = (x, y, zz) => {                                                    // the one skin point next to a place on the cloth
    let best = FIT.cover * FIT.cover;
    ks[0] = -1;
    const take = (v, d) => { if (d < best) { best = d; ks[0] = v; } };
    close(x, y, zz, FIT.cell, take);
    if (ks[0] < 0) far(x, y, zz, FIT.wide, take);
    return ks[0];
  };
  const nearest = (x, y, zz) => {
    kn = 0;
    close(x, y, zz, FIT.cell, keep);
    if (kn < 3) { kn = 0; far(x, y, zz, FIT.wide, keep); }
    return kn;
  };
  const cloth = [], hides = new Set([...garments].filter(covers));
  const S = [], SN = [], SK = [];                                                  // places all over the cloth, the way each lies, the skin next to it
  for (const g of garments) for (const o of meshes(g)) {
    const m = read(THREE, o), index = indexOf(o.geometry), solid = hides.has(g) && ![].concat(o.material).some(seeThrough);
    m.J = at(o.skeleton);
    m.near = new Int32Array(m.n * FIT.k).fill(-1); m.part = new Float32Array(m.n * FIT.k); m.f = new Float32Array(m.n);
    m.Q = new Float32Array(m.n * 3); m.O = new Float32Array(m.n * 3); m.R = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) {
      if (!(i % 256)) yield;
      const s = i * 3, x = m.P[s], y = m.P[s + 1], w = m.P[s + 2];
      blend(m.J, m.I, m.W, i, A);
      for (let r = 0; r < 3; r++) {
        m.Q[s + r] = A[r * 4] * x + A[r * 4 + 1] * y + A[r * 4 + 2] * w + A[r * 4 + 3];
        m.R[s + r] = A[r * 4] * m.N[s] + A[r * 4 + 1] * m.N[s + 1] + A[r * 4 + 2] * m.N[s + 2];
      }
      if (!nearest(x, y, w)) continue;
      const d = Math.sqrt(kd[0]);
      m.f[i] = d >= FIT.far ? 0 : 1 - FIT.loose * smooth(FIT.near, FIT.far, d);
      let sum = 0;
      for (let k = 0; k < kn; k++) sum += 1 / (kd[k] + 4e-5);
      for (let k = 0; k < kn; k++) { m.near[i * FIT.k + k] = ks[k]; m.part[i * FIT.k + k] = 1 / (kd[k] + 4e-5) / sum; used[ks[k]] = 1; }
    }
    // every triangle in steps of under a centimetre, so that the skin between two thin straps still counts as bare
    if (solid) for (let t = 0; t < index.length; t += 3) {
      if (!(t % 768)) yield;
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, V = m.P, side = (u, v) => Math.hypot(V[u] - V[v], V[u + 1] - V[v + 1], V[u + 2] - V[v + 2]);
      const n = Math.min(6, Math.ceil(Math.max(side(a, b), side(b, c), side(c, a)) / FIT.step));
      const ax = V[b] - V[a], ay = V[b + 1] - V[a + 1], az = V[b + 2] - V[a + 2], bx = V[c] - V[a], by = V[c + 1] - V[a + 1], bz = V[c + 2] - V[a + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz);
      if (l) for (let q = 0; q < n; q++) for (let r = 0; r < n - q; r++) {
        const v = (q + 1 / 3) / n, w = (r + 1 / 3) / n, u = 1 - v - w;
        const x = u * V[a] + v * V[b] + w * V[c], y = u * V[a + 1] + v * V[b + 1] + w * V[c + 1], zz = u * V[a + 2] + v * V[b + 2] + w * V[c + 2], k = touch(x, y, zz);
        if (k >= 0) { S.push(x, y, zz); SN.push(nx / l, ny / l, nz / l); SK.push(k); }
      }
    }
    yield;
    m.index = index; m.same = weld(m.P, m.n); m.N0 = faceNormals(m.Q, m.n, index, m.same);
    cloth.push(m);
  }
  // the skin next to the cloth as the body stands at its own shape: where it is and which way it faces
  const B = new Float32Array(total * 3), F = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) if (used[i]) {
    const m = body[owner[i]], v = i - from[owner[i]], s = i * 3;
    blend(m.J, m.I, m.W, v, A);
    for (let r = 0; r < 3; r++) { B[s + r] = A[r * 4] * P[s] + A[r * 4 + 1] * P[s + 1] + A[r * 4 + 2] * P[s + 2] + A[r * 4 + 3]; F[s + r] = A[r * 4] * N[s] + A[r * 4 + 1] * N[s + 1] + A[r * 4 + 2] * N[s + 2]; }
    const l = Math.hypot(F[s], F[s + 1], F[s + 2]) || 1;
    F[s] /= l; F[s + 1] /= l; F[s + 2] /= l;
  }
  for (const m of cloth) for (let i = 0; i < m.n; i++) {
    let a = 0, b = 0, c = 0;
    for (let k = 0; k < FIT.k; k++) { const v = m.near[i * FIT.k + k] * 3; if (v < 0) break; const p = m.part[i * FIT.k + k]; a += p * F[v]; b += p * F[v + 1]; c += p * F[v + 2]; }
    const l = Math.hypot(a, b, c), s = i * 3;
    if (l) { m.O[s] = a / l; m.O[s + 1] = b / l; m.O[s + 2] = c / l; }
  }
  let covered = 0;
  if (SK.length) {
    // skin lies under the cloth when the nearest place on it is straight above: across the cloth there, and outwards from
    // the skin around (the way 3 cm of it face together: a hollow opens outwards too). Beside a hem it is neither
    const next = cells(S, SK.length, FIT.cell), wide = cells(S, SK.length, FIT.wide, 3);
    for (let i = 0; i < total; i++) {
      if (!(i % 512)) yield;
      const x = P[i * 3], y = P[i * 3 + 1], w = P[i * 3 + 2];
      let best = FIT.cover * FIT.cover, c = -1;
      const take = (v, d) => { if (d < best) { best = d; c = v; } };
      next(x, y, w, FIT.cell, take);
      if (c < 0) wide(x, y, w, FIT.wide, take);
      if (c < 0) continue;
      const d = Math.sqrt(best), a = S[c * 3] - x, b = S[c * 3 + 1] - y, e = S[c * 3 + 2] - w, up = a * SN[c * 3] + b * SN[c * 3 + 1] + e * SN[c * 3 + 2], k = SK[c] * 3;
      if (d < .012) { hit[i] = 1; continue; }
      if (Math.sqrt(Math.max(0, best - up * up)) > Math.min(.024, .009 + .3 * d) || a * N[k] + b * N[k + 1] + e * N[k + 2] <= 0) continue;
      let nx = 0, ny = 0, nz = 0;
      close(x, y, w, FIT.cell, v => { nx += N[v * 3]; ny += N[v * 3 + 1]; nz += N[v * 3 + 2]; });
      if (a * nx + b * ny + e * nz > .6 * d * Math.hypot(nx, ny, nz)) hit[i] = 1;
    }
    // small gaps closed first, then back from every hem and waistband, further from a neckline: one looks into that
    const grow = (mask, r, value, low = r) => {
      const out = mask.slice();
      for (let i = 0; i < total; i++) if (mask[i] !== value) close(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], r, (v, d) => {
        if (mask[v] !== value || (d > low * low && P[v * 3 + 1] < P[i * 3 + 1])) return true;
        out[i] = value;
        return false;
      });
      return out;
    };
    const step = mask => {                                                         // (at least one row of points, however coarse the skin is)
      const out = grow(mask, FIT.neck, 0, FIT.hem);
      body.forEach((m, b) => {
        const T = indexOf(m.o.geometry), z0 = from[b];
        for (let t = 0; t < T.length; t += 3) if (!mask[z0 + T[t]] || !mask[z0 + T[t + 1]] || !mask[z0 + T[t + 2]]) out[z0 + T[t]] = out[z0 + T[t + 1]] = out[z0 + T[t + 2]] = 0;
      });
      return out;
    };
    const mask = step(step(grow(hit, FIT.close, 1)));
    body.forEach((m, b) => {
      const mine = mask.slice(from[b], from[b] + m.n), old = m.o.userData.sgCover;
      if (old?.length === m.n) for (let i = 0; i < m.n; i++) if (old[i]) mine[i] = 1;
      for (const v of mine) covered += v;
      m.o.userData.sgCover = mine;
    });
  }
  const moved = new Float32Array(total * 3), T = new Float32Array(3);
  let shaped = false;
  function floats(m) {
    if (m.pos) return;
    const g = m.o.geometry, back = m.o.bindMatrix.clone().invert(), p = new THREE.Vector3();
    m.back = back.equals(new THREE.Matrix4()) ? null : back; m.p = p;
    m.first = {position: g.attributes.position, normal: g.attributes.normal};
    m.pos = new THREE.BufferAttribute(new Float32Array(m.n * 3), 3); m.pos.setUsage(THREE.DynamicDrawUsage);
    if (g.attributes.normal) { m.nrm = new THREE.BufferAttribute(new Float32Array(m.n * 3), 3); m.nrm.setUsage(THREE.DynamicDrawUsage); }
  }
  // neighbours on the cloth move alike, or a corner folds over and leaves a hole: three rounds of each point's move
  // drawn halfway to its neighbours', less beside a hem, where the skin next to it is still drawn
  function even(m, Q, went) {
    if (!m.give) {
      m.give = new Float32Array(m.n);
      for (let i = 0; i < m.n; i++) { const v = m.near[i * FIT.k]; if (v >= 0) m.give[i] = body[owner[v]].o.userData.sgCover?.[v - from[owner[v]]] ? .5 : .2; }
      // a piece can be sewn from several meshes: what lies on an open edge keeps its own move, so that no seam opens
      const edges = new Map(), T = m.index, same = m.same;
      for (let t = 0; t < T.length; t++) { const a = same[T[t]], b = same[T[t % 3 === 2 ? t - 2 : t + 1]], k = a < b ? a * m.n + b : b * m.n + a; edges.set(k, (edges.get(k) || 0) + 1); }
      for (const [k, uses] of edges) if (uses < 2) m.give[Math.floor(k / m.n)] = m.give[k % m.n] = 0;
    }
    const D = m.D3 ||= new Float32Array(m.n * 3), S3 = m.S3 ||= new Float32Array(m.n * 4), {index: T, same} = m;
    for (let i = 0; i < m.n * 3; i++) D[i] = Q[i] - m.Q[i];
    for (let round = 0; round < 3; round++) {
      S3.fill(0);
      for (let t = 0; t < T.length; t++) {
        const a = same[T[t]] * 4, b = same[T[t % 3 === 2 ? t - 2 : t + 1]], c = same[T[t % 3 ? t - 1 : t + 2]];
        for (let r = 0; r < 3; r++) S3[a + r] += D[b * 3 + r] + D[c * 3 + r];
        S3[a + 3] += 2;
      }
      for (let i = 0; i < m.n; i++) {
        const k = same[i] * 4, by = S3[k + 3], g = m.give[same[i]];
        if (by && went[i] && g) for (let r = 0; r < 3; r++) D[i * 3 + r] += g * (S3[k + r] / by - D[i * 3 + r]);
      }
    }
    for (let i = 0; i < m.n * 3; i++) Q[i] = m.Q[i] + D[i];
  }
  // what lifts one point lifts the cloth around it as well, less and less, like a tent over its pole: never a thorn
  function tent(m, lift) {
    const {index: T, same} = m, top = m.top ||= new Float32Array(m.n);
    top.fill(0);
    for (let i = 0; i < m.n; i++) if (lift[i] > top[same[i]]) top[same[i]] = lift[i];
    for (let round = 0; round < 3; round++) for (let t = 0; t < T.length; t += 3) {
      const a = same[T[t]], b = same[T[t + 1]], c = same[T[t + 2]], most = .66 * Math.max(top[a], top[b], top[c]);
      if (most > top[a]) top[a] = most;
      if (most > top[b]) top[b] = most;
      if (most > top[c]) top[c] = most;
    }
    for (let i = 0; i < m.n; i++) lift[i] = top[same[i]];
  }
  function shape(pose) {
    const any = pose && Object.keys(pose.bones || {}).length > 0;
    if (!any) {
      if (shaped) for (const m of cloth) if (m.pos) { m.o.geometry.setAttribute('position', m.first.position); if (m.nrm) m.o.geometry.setAttribute('normal', m.first.normal); }
      shaped = false;
      return 0;
    }
    const now = stand(THREE, base, pose);
    for (const m of body) { const J = now(m.o.skeleton); m.D = J.map((v, i) => v - m.J[i]); }
    for (let i = 0; i < total; i++) if (used[i]) {
      const m = body[owner[i]], v = i - from[owner[i]], s = i * 3;
      blend(m.D, m.I, m.W, v, A);
      for (let r = 0; r < 3; r++) moved[s + r] = A[r * 4] * P[s] + A[r * 4 + 1] * P[s + 1] + A[r * 4 + 2] * P[s + 2] + A[r * 4 + 3];
    }
    let count = 0;
    for (const m of cloth) {
      const J = now(m.o.skeleton), still = new Uint8Array(J.length / 12);
      for (let j = 0; j < still.length; j++) { let d = 0; for (let c = 0; c < 12; c++) d = Math.max(d, Math.abs(J[j * 12 + c] - m.J[j * 12 + c])); still[j] = d < 1e-6 ? 1 : 0; }
      floats(m);
      const out = m.pos.array, Q = m.now ||= new Float32Array(m.n * 3), inv = m.inv ||= new Float32Array(m.n * 9), went = m.went ||= new Uint8Array(m.n);
      let n = 0;
      for (let i = 0; i < m.n; i++) {
        const s = i * 3;
        T[0] = T[1] = T[2] = 0;
        for (let k = 0; k < FIT.k; k++) { const v = m.near[i * FIT.k + k]; if (v < 0) break; const p = m.part[i * FIT.k + k]; T[0] += p * moved[v * 3]; T[1] += p * moved[v * 3 + 1]; T[2] += p * moved[v * 3 + 2]; }
        let rests = Math.abs(T[0]) + Math.abs(T[1]) + Math.abs(T[2]) < 1e-5;
        if (rests) for (let k = 0; k < 4; k++) if (m.W[i * 4 + k] && !still[m.I[i * 4 + k]]) { rests = false; break; }
        went[i] = rests ? 0 : 1;
        const f = m.f[i];
        for (let r = 0; r < 3; r++) Q[s + r] = m.Q[s + r] + f * T[r];
      }
      even(m, Q, went);
      const lift = m.lift ||= new Float32Array(m.n);
      for (let i = 0; i < m.n; i++) {
        lift[i] = 0;
        if (!went[i]) continue;
        // never closer to any skin next to it than it was, down to a small gap that grows with the move
        const s = i * 3;
        for (let r = 0; r < 3; r++) T[r] = Q[s + r] - m.Q[s + r];
        const grown = Math.max(0, T[0] * m.O[s] + T[1] * m.O[s + 1] + T[2] * m.O[s + 2]), room = FIT.gap + FIT.slack * grown;
        for (let k = 0; k < FIT.k; k++) {
          const v = m.near[i * FIT.k + k] * 3;
          if (v < 0) break;
          const share = Math.min(1, 2 * m.part[i * FIT.k + k] / m.part[i * FIT.k]);
          const was = (m.Q[s] - B[v]) * F[v] + (m.Q[s + 1] - B[v + 1]) * F[v + 1] + (m.Q[s + 2] - B[v + 2]) * F[v + 2];
          const now0 = (Q[s] - B[v] - moved[v]) * F[v] + (Q[s + 1] - B[v + 1] - moved[v + 1]) * F[v + 1] + (Q[s + 2] - B[v + 2] - moved[v + 2]) * F[v + 2];
          lift[i] = Math.max(lift[i], share * (Math.min(was, room) - now0));
        }
      }
      tent(m, lift);
      for (let i = 0; i < m.n; i++) {
        const s = i * 3;
        if (!went[i]) { out[s] = m.P[s]; out[s + 1] = m.P[s + 1]; out[s + 2] = m.P[s + 2]; continue; }
        n++;
        const push = lift[i];
        if (push > 0) for (let r = 0; r < 3; r++) Q[s + r] += push * m.O[s + r];
        blend(J, m.I, m.W, i, A);
        const [a, b, c, tx, d, e, g, ty, h, u, l, tz] = A, C0 = e * l - g * u, C1 = g * h - d * l, C2 = d * u - e * h, det = a * C0 + b * C1 + c * C2;
        const x = Q[s] - tx, y = Q[s + 1] - ty, w = Q[s + 2] - tz, q = i * 9;
        if (!(Math.abs(det) > 1e-6)) { out[s] = m.P[s]; out[s + 1] = m.P[s + 1]; out[s + 2] = m.P[s + 2]; went[i] = 0; continue; }
        inv[q] = C0 / det; inv[q + 1] = (c * u - b * l) / det; inv[q + 2] = (b * g - c * e) / det;
        inv[q + 3] = C1 / det; inv[q + 4] = (a * l - c * h) / det; inv[q + 5] = (c * d - a * g) / det;
        inv[q + 6] = C2 / det; inv[q + 7] = (b * h - a * u) / det; inv[q + 8] = (a * e - b * d) / det;
        for (let r = 0; r < 3; r++) out[s + r] = inv[q + r * 3] * x + inv[q + r * 3 + 1] * y + inv[q + r * 3 + 2] * w;
      }
      const g = m.o.geometry;
      if (!n) { g.setAttribute('position', m.first.position); if (m.nrm) g.setAttribute('normal', m.first.normal); continue; }
      count += n;
      if (m.nrm) {
        // the cloth's light follows its new shape: its own normals turned by as much as its faces turned
        const N1 = faceNormals(Q, m.n, m.index, m.same), to = m.nrm.array;
        for (let i = 0; i < m.n; i++) {
          const s = i * 3, w = m.same[i] * 3, q = i * 9;
          if (!went[i]) { to[s] = m.N[s]; to[s + 1] = m.N[s + 1]; to[s + 2] = m.N[s + 2]; continue; }
          const l0 = Math.hypot(m.R[s], m.R[s + 1], m.R[s + 2]) || 1, side = m.R[s] * m.N0[w] + m.R[s + 1] * m.N0[w + 1] + m.R[s + 2] * m.N0[w + 2] < 0 ? -1 : 1;
          const x = m.R[s] / l0 + side * (N1[w] - m.N0[w]), y = m.R[s + 1] / l0 + side * (N1[w + 1] - m.N0[w + 1]), v = m.R[s + 2] / l0 + side * (N1[w + 2] - m.N0[w + 2]);
          for (let r = 0; r < 3; r++) to[s + r] = inv[q + r * 3] * x + inv[q + r * 3 + 1] * y + inv[q + r * 3 + 2] * v;
          const l = Math.hypot(to[s], to[s + 1], to[s + 2]) || 1;
          to[s] /= l; to[s + 1] /= l; to[s + 2] /= l;
        }
        if (m.back) { const nm = new THREE.Matrix3().getNormalMatrix(m.back); for (let i = 0; i < m.n; i++) m.p.fromArray(to, i * 3).applyMatrix3(nm).normalize().toArray(to, i * 3); }
        g.setAttribute('normal', m.nrm); m.nrm.needsUpdate = true;
      }
      if (m.back) for (let i = 0; i < m.n; i++) m.p.fromArray(out, i * 3).applyMatrix4(m.back).toArray(out, i * 3);
      g.setAttribute('position', m.pos); m.pos.needsUpdate = true;
    }
    shaped = true;
    return count;
  }
  return {shape, skin: {all: total, covered}, cloth, body};
}

function within(o, root) { while (o) { if (o === root) return true; o = o.parent; } return false; }
