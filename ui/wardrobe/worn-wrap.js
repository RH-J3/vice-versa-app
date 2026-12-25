// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only; not in official Save Garage): clothes over a body of another shape (used by worn.js, Body shape).
//
// The body's sliders move bones that lie under the skin. A garment's file seldom hangs on those: with a rounder hip or
// chest the skin came through the cloth. Here the cloth goes where the skin under it goes: each of its points knows the
// ten skin points nearest to it (as the files hold both, arms out), and takes their way from the plain body to the shaped
// one, less the way its own bones already make it go. Close to the skin all of it, further out less and less, so a wide
// skirt keeps its fall; and cloth doesn't shrink with the body under it: it hangs looser, so it always covers what it did. The file's own points are kept and come back with clear(); a plain body leaves every point alone.
// createWrap(THREE, view) -> {lay(pose), clear(), ms}: lay() sets the pose on the viewer3d.js view and lays what is worn
// over its body. No DOM; three.js comes in as an argument, so Node can import and test this file.
export const NAME = 'worn-wrap';
export const WRAP = Object.freeze({cell: 0.025, full: 0.035, far: 0.13, soft: 0.01, most: 10,      // metres: a cell to look in, up to where cloth goes all the way with the skin, from where on it stays, how soft the way between skin points is; how many of them
  over: 0.06, slack: 0.5, loose: 0.02});                                                                      // a body that grows pushes the cloth this much further; one that shrinks takes this share of the way along, and never more than this (metres)

// a body shape as the screen shows it. Every slider at one end at once adds up to bones turned inside out, and no cloth lies
// on that: a bone goes, turns and grows only so far from its rest (chest: what moves most). [how far in metres, turn in
// radians, least and most size]. Any one slider stays within it; what goes to the save is not touched
export const SANE = Object.freeze({chest: [0.05, 0.6, 0.6, 1.8], other: [0.11, 0.6, 0.5, 2.4]});
export function sane(pose, rest) {
  const bones = {};
  for (const [name, x] of Object.entries(pose?.bones || {})) {
    const z = rest?.get?.(name), [far, turn, least, most] = /Breast|Pectoralis|Cleavage/.test(name) ? SANE.chest : SANE.other, y = bones[name] = {...x};
    if (!z) continue;
    const [T, R, S] = z.map(v => v.toArray());
    if (x.t) { const d = x.t.map((v, i) => v - T[i]), k = Math.hypot(...d); if (k > far) y.t = d.map((v, i) => T[i] + v * far / k); }
    if (x.s) y.s = x.s.map((v, i) => S[i] * Math.min(most, Math.max(least, v / S[i])));
    if (x.r) {
      const dot = x.r.reduce((n, v, i) => n + v * R[i], 0), a = 2 * Math.acos(Math.min(1, Math.abs(dot)));
      if (a > turn) {                                                                    // the same way round, not as far
        const half = a / 2, u = Math.sin(half * (1 - turn / a)) / Math.sin(half), v = Math.sin(half * turn / a) / Math.sin(half) * (dot < 0 ? -1 : 1);
        y.r = x.r.map((c, i) => R[i] * u + c * v);
      }
    }
  }
  return {...pose, bones};
}

// points sorted into cells, to find who is near
export function cells(q, cell = WRAP.cell) {
  const n = q.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < q.length; i++) { const a = i % 3; if (q[i] < lo[a]) lo[a] = q[i]; if (q[i] > hi[a]) hi[a] = q[i]; }
  if (!n) return {q, cell, lo: [0, 0, 0], size: [0, 0, 0], at: new Uint32Array(1), items: new Uint32Array(0)};
  const size = lo.map((v, a) => Math.floor((hi[a] - v) / cell) + 1), at = new Uint32Array(size[0] * size[1] * size[2] + 1), own = new Uint32Array(n), items = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const c = own[i] = (Math.floor((q[i * 3 + 2] - lo[2]) / cell) * size[1] + Math.floor((q[i * 3 + 1] - lo[1]) / cell)) * size[0] + Math.floor((q[i * 3] - lo[0]) / cell);
    at[c + 1]++;
  }
  for (let c = 1; c < at.length; c++) at[c] += at[c - 1];
  const next = at.slice();
  for (let i = 0; i < n; i++) items[next[own[i]]++] = i;
  return {q, cell, lo, size, at, items};
}

// for each point of q: the skin points nearest to it (to), how much each counts (w), how far the cloth goes along (go, 0..1)
// and which way is out of the body there (out, from skin.n, the skin's normals)
export function nearSkin(skin, q, {full = WRAP.full, far = WRAP.far, soft = WRAP.soft, most = WRAP.most} = {}) {
  const n = q.length / 3, to = new Uint32Array(n * most), w = new Float32Array(n * most), go = new Float32Array(n), out = skin.n ? new Float32Array(n * 3) : null;
  const {cell, lo, size, at, items} = skin, S = skin.q, rings = Math.ceil(far / cell), id = new Uint32Array(most), dist = new Float64Array(most);
  for (let j = 0; j < n; j++) {
    const x = q[j * 3], y = q[j * 3 + 1], z = q[j * 3 + 2], a = Math.floor((x - lo[0]) / cell), b = Math.floor((y - lo[1]) / cell), c = Math.floor((z - lo[2]) / cell);
    let have = 0;
    dist.fill(Infinity);
    for (let r = 0; r <= rings; r++) {
      if (have === most && dist[0] <= ((r - 1) * cell) ** 2) break;                    // (nothing further out can be the nearest)
      for (let k = Math.max(0, c - r); k <= Math.min(size[2] - 1, c + r); k++) for (let i = Math.max(0, b - r); i <= Math.min(size[1] - 1, b + r); i++) {
        const edge = Math.abs(k - c) === r || Math.abs(i - b) === r;                    // this ring only: inside it just the two ends of a row
        for (let h = a - r; h <= a + r; h += edge || !r ? 1 : 2 * r) {
          if (h < 0 || h >= size[0]) continue;
          const o = (k * size[1] + i) * size[0] + h;
          for (let e = at[o]; e < at[o + 1]; e++) {
            const s = items[e], d = (S[s * 3] - x) ** 2 + (S[s * 3 + 1] - y) ** 2 + (S[s * 3 + 2] - z) ** 2;
            if (d >= dist[most - 1]) continue;
            let p = most - 1;
            while (p > 0 && dist[p - 1] > d) { dist[p] = dist[p - 1]; id[p] = id[p - 1]; p--; }
            dist[p] = d; id[p] = s; if (have < most) have++;
          }
        }
      }
    }
    const near = Math.sqrt(dist[0]);
    if (!(near < far)) continue;
    const t = Math.max(0, Math.min(1, (far - near) / (far - full)));
    go[j] = t * t * (3 - 2 * t);
    let sum = 0;
    for (let k = 0; k < have; k++) sum += w[j * most + k] = 1 / (dist[k] + soft * soft) ** 2;
    for (let k = 0; k < have; k++) { w[j * most + k] /= sum; to[j * most + k] = id[k]; }
    if (!out) continue;
    for (let k = 0; k < have; k++) for (let a = 0; a < 3; a++) out[j * 3 + a] += w[j * most + k] * skin.n[id[k] * 3 + a];
    const long = Math.hypot(out[j * 3], out[j * 3 + 1], out[j * 3 + 2]) || 1;
    for (let a = 0; a < 3; a++) out[j * 3 + a] /= long;
  }
  return {to, w, go, most, out};
}

// how far each point goes when its bones go from A to B (sixteen numbers a bone, as three.js keeps them)
export function moves({q, si, sw}, A, B) {
  const n = q.length / 3, d = new Float32Array(Math.min(A.length, B.length)), still = new Uint8Array(d.length / 16), out = new Float32Array(n * 3);
  for (let b = 0; b < still.length; b++) {
    let m = 0;
    for (let k = b * 16; k < b * 16 + 16; k++) { d[k] = B[k] - A[k]; m = Math.max(m, Math.abs(d[k])); }
    still[b] = m < 1e-6 ? 1 : 0;
  }
  for (let i = 0; i < n; i++) {
    const X = q[i * 3], Y = q[i * 3 + 1], Z = q[i * 3 + 2];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = sw[k], b = si[k];
      if (!w || still[b]) continue;
      const o = b * 16;
      out[i * 3] += w * (d[o] * X + d[o + 4] * Y + d[o + 8] * Z + d[o + 12]);
      out[i * 3 + 1] += w * (d[o + 1] * X + d[o + 5] * Y + d[o + 9] * Z + d[o + 13]);
      out[i * 3 + 2] += w * (d[o + 2] * X + d[o + 6] * Y + d[o + 10] * Z + d[o + 14]);
    }
  }
  return out;
}

// the cloth's own points (p) for bones as in B, so that it goes with the skin (skinWay: moves() of the skin); into out
export function laid(g, near, skinWay, A, B, bind, out) {
  const {p, si, sw} = g, own = moves(g, A, B), n = p.length / 3, {to, w, go, most, out: way} = near;
  let any = false;
  for (let j = 0; j < n; j++) {
    const a = j * 3, f = go[j];
    out[a] = p[a]; out[a + 1] = p[a + 1]; out[a + 2] = p[a + 2];
    if (!f) continue;
    let x = 0, y = 0, z = 0;
    for (let k = j * most; k < j * most + most; k++) { const s = to[k] * 3, v = w[k]; x += v * skinWay[s]; y += v * skinWay[s + 1]; z += v * skinWay[s + 2]; }
    if (way && x * x + y * y + z * z > 1e-10) {
      const X = way[a], Y = way[a + 1], Z = way[a + 2];
      let u = 0, v = 0, t = 0;                                                           // out of the body, as it stands
      for (let k = j * 4; k < j * 4 + 4; k++) { const c = sw[k], o = si[k] * 16; if (c) { u += c * (A[o] * X + A[o + 4] * Y + A[o + 8] * Z); v += c * (A[o + 1] * X + A[o + 5] * Y + A[o + 9] * Z); t += c * (A[o + 2] * X + A[o + 6] * Y + A[o + 10] * Z); } }
      const long = Math.hypot(u, v, t) || 1, s = ((x - own[a]) * u + (y - own[a + 1]) * v + (z - own[a + 2]) * t) / long;
      const more = (s > 0 ? s * WRAP.over : -s - Math.min(-s * WRAP.slack, WRAP.loose)) / long;
      x += u * more; y += v * more; z += t * more;
    }
    x = f * (x - own[a]); y = f * (y - own[a + 1]); z = f * (z - own[a + 2]);
    if (x * x + y * y + z * z < 1e-10) continue;
    // back through what its bones do to this point: their turn and size, mixed as the graphics card mixes them
    let m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0;
    for (let k = j * 4; k < j * 4 + 4; k++) {
      const v = sw[k], o = si[k] * 16;
      if (!v) continue;
      m0 += v * B[o]; m1 += v * B[o + 1]; m2 += v * B[o + 2]; m3 += v * B[o + 4]; m4 += v * B[o + 5]; m5 += v * B[o + 6]; m6 += v * B[o + 8]; m7 += v * B[o + 9]; m8 += v * B[o + 10];
    }
    if (bind) {
      const col = h => [m0 * bind[h] + m3 * bind[h + 1] + m6 * bind[h + 2], m1 * bind[h] + m4 * bind[h + 1] + m7 * bind[h + 2], m2 * bind[h] + m5 * bind[h + 1] + m8 * bind[h + 2]];
      [[m0, m1, m2], [m3, m4, m5], [m6, m7, m8]] = [col(0), col(4), col(8)];
    }
    const c0 = m4 * m8 - m7 * m5, c1 = m7 * m2 - m1 * m8, c2 = m1 * m5 - m4 * m2, det = m0 * c0 + m3 * c1 + m6 * c2;
    if (!(Math.abs(det) > 1e-9)) continue;
    out[a] += (c0 * x + (m6 * m5 - m3 * m8) * y + (m3 * m7 - m6 * m4) * z) / det;
    out[a + 1] += (c1 * x + (m0 * m8 - m6 * m2) * y + (m6 * m1 - m0 * m7) * z) / det;
    out[a + 2] += (c2 * x + (m3 * m2 - m0 * m5) * y + (m0 * m4 - m3 * m1) * z) / det;
    any = true;
  }
  return any;
}

export function createWrap(THREE, view) {
  const read = new WeakMap(), fits = new WeakMap(), kept = new Map(), v = new THREE.Vector3();
  let body = null;
  const me = {view, ms: 0, lay, clear};
  // a mesh's points as its file has them (p), in the space all files share (q), and the bones each hangs on
  function points(o, out = false) {
    const g = o.geometry, N = g.getAttribute('normal'), a = kept.get(g)?.was || g.getAttribute('position'), had = read.get(g);
    if (had?.of === a) return had;
    const n = a.count, I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), r = {of: a, p: new Float32Array(n * 3), q: new Float32Array(n * 3), si: new Uint16Array(n * 4), sw: new Float32Array(n * 4), n: out && N ? new Float32Array(n * 3) : null};
    for (let i = 0; i < n; i++) {
      v.set(a.getX(i), a.getY(i), a.getZ(i)).toArray(r.p, i * 3);
      v.applyMatrix4(o.bindMatrix).toArray(r.q, i * 3);
      if (r.n) v.set(N.getX(i), N.getY(i), N.getZ(i)).transformDirection(o.bindMatrix).toArray(r.n, i * 3);
      const w = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)], sum = w[0] + w[1] + w[2] + w[3] || 1;
      r.si.set([I.getX(i), I.getY(i), I.getZ(i), I.getW(i)], i * 4);
      r.sw.set(w.map(x => x / sum), i * 4);
    }
    read.set(g, r);
    return r;
  }
  const skinned = (o, out) => { if (o.isSkinnedMesh && o.skeleton && o.geometry?.getAttribute('skinIndex')) out.push(o); };
  function parts() {
    const cloth = [], skin = [], worn = new Set();
    for (const s of view.slots.values()) { s.root.traverse(o => worn.add(o)); if (s.bound && s.root.visible) s.root.traverse(o => skinned(o, cloth)); }
    view.base.root.traverse(o => { if (!worn.has(o)) skinned(o, skin); });
    return {cloth, skin};
  }
  function putBack(g) { const k = kept.get(g); if (!k) return; kept.delete(g); if (g.getAttribute('position') === k.now) g.setAttribute('position', k.was); }
  function clear() { for (const g of [...kept.keys()]) putBack(g); }
  function lay(pose) {
    const t = performance.now(), base = view.base;
    if (!base) return false;
    const {cloth, skin} = parts(), rigs = [...new Set([...skin, ...cloth].map(o => o.skeleton))];
    const stand = p => { view.setPose(p, false); base.root.updateMatrixWorld(true); return new Map(rigs.map(s => { s.update(); return [s, s.boneMatrices.slice()]; })); };
    const A = stand(null), B = stand(pose);
    if (!pose || !skin.length) { clear(); return true; }
    if (body?.base !== base || body.of.length !== skin.length || skin.some((o, i) => o.geometry !== body.of[i])) {
      const list = skin.map(o => points(o, true)), q = new Float32Array(list.reduce((n, r) => n + r.q.length, 0)), n = new Float32Array(q.length);
      let at = 0;
      for (const r of list) { q.set(r.q, at); if (r.n) n.set(r.n, at); at += r.q.length; }
      body = {base, of: skin.map(o => o.geometry), list, cells: {...cells(q), n}};
    }
    const way = new Float32Array(body.cells.q.length);
    let at = 0;
    skin.forEach((o, i) => { const m = moves(body.list[i], A.get(o.skeleton), B.get(o.skeleton)); way.set(m, at); at += m.length; });
    const now = new Set();
    for (const o of cloth) {
      const g = o.geometry;
      if (now.has(g)) continue;
      now.add(g);
      const r = points(o);
      let near = fits.get(g);
      if (near?.body !== body) { near = nearSkin(body.cells, r.q); near.body = body; fits.set(g, near); }
      const k = kept.get(g) || {was: g.getAttribute('position'), now: new THREE.BufferAttribute(new Float32Array(r.p.length), 3)};
      const e = o.bindMatrix.elements, plain = e.every((x, i) => Math.abs(x - (i % 5 ? 0 : 1)) < 1e-9);
      if (!laid(r, near, way, A.get(o.skeleton), B.get(o.skeleton), plain ? null : e, k.now.array)) { putBack(g); continue; }
      k.now.needsUpdate = true;
      if (!kept.has(g)) { kept.set(g, k); g.setAttribute('position', k.now); }
    }
    for (const g of [...kept.keys()]) if (!now.has(g)) putBack(g);
    me.ms = performance.now() - t;
    return true;
  }
  return me;
}
