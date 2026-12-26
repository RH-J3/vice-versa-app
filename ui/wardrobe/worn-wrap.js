// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only; not in official Save Garage): clothes over a body of another shape (used by viewer.js: another
// person's build, and the body sliders).
//
// The body's sliders move bones that lie under the skin. A garment's file seldom hangs on those: with a rounder hip or
// chest the skin came through the cloth. Here the cloth goes where the skin under it goes: each of its points knows the
// ten skin points nearest to it (as the files hold both, arms out; a sleeve asks the arm, a side the side), and takes their
// way from the plain body to the shaped one, less the way its own bones already make it go. Close to the skin all of it,
// further out less and less, so a wide skirt keeps its fall. Cloth slides on skin and spans its folds: it goes the way of
// the whole neighbourhood, evened out along the body, and is then held off the shaped skin as it was off the plain one (a
// good half of that at least); where something pushes it out, the cloth around is drawn along, and a loose shirt hangs
// straight down from there. And it doesn't shrink with the body under it: it hangs looser, so it always covers what it
// did. Then the light: the way every surface faces turns with it, cloth and skin alike, or a round belly would be lit like a
// flat one.
// A piece's file is many meshes, laid as the one cloth they are: what lies in one place goes one way, or it would gape.
// The file's own points are kept and come back with clear(); a plain body leaves every point alone. All of it is worked out
// in the files' own pose, so it holds however the body stands, and once for a piece and a shape. Skin that comes out all the
// same as the body stands (in the bend of an arm that hangs down) isn't drawn.
// createWrap(THREE, view) -> {lay(pose, word), prepare(root, yieldFn), room(), way(points), clear(), ms}: lay() sets the
// pose on the viewer3d.js view and lays what is worn over its body (word: a name for the shape); prepare() looks for a
// piece's skin before it is put on, a slice at a time; room() says how far the arms have to hang out beside this body; way()
// how far the skin near some points goes. No DOM; three.js comes in as an argument, so Node can import and test this file.
export const NAME = 'worn-wrap';
export const WRAP = Object.freeze({cell: 0.025, full: 0.035, far: 0.13, soft: 0.01, most: 10,      // metres: a cell to look in, up to where cloth goes all the way with the skin, from where on it stays, how soft the way between skin points is; how many of them
  over: 0.06, slack: 0.5, loose: 0.02,                                                                      // a body that grows pushes the cloth this much further; one that shrinks takes this share of the way along, and never more than this (metres)
  limb: 0.08,                                                                                                // the skin of another limb counts as this much further off (metres)
  patch: 0.02, even: Object.freeze([8, 32]), evenAt: Object.freeze([0.02, 0.045]),                          // the skin's way evened out: over patches this wide, after so many rounds (about 3.5 and 7 cm); up to how far off the skin cloth takes the first of them, and from where on the second
  keep: 0.6, hold: Object.freeze([0.03, 0.07]),                                                              // it keeps this share of its distance from the skin; cloth further off than the one, less and less up to the other
  under: Object.freeze({reach: 0.07, rim: 0.04, bare: 60, sure: 1000, ask: 24, open: 0.6, sight: 0.25, near: 0.008, least: -0.001, front: 0.03, behind: 0.03, loose: 0.15, clear: 0.01}),      // skin lies under a piece within this reach, and further than rim from where the piece is open: where so many points of it are bare and, unless they are sure to be, more than this share of those asked look out of the piece (no cloth in sight before them). Still this near its place there, it comes out from this high above it on; else cloth that faces as it does is looked for, up to this far before and behind it, and before it what hangs loose. Under the rim skin that has this much room before it can be seen from the side (metres)
  steep: 0.45, hang: 0.14, airy: Object.freeze([0.004, 0.014]), drawn: 16});                                // what is pushed out draws the cloth around along, less and less by this much for every metre away; below it that is much less where the cloth hangs this far off the skin (metres); so many rounds at the most

// a body shape as the screen shows it. Every slider at one end at once adds up to bones turned inside out, and no cloth lies
// on that: a bone goes, turns and grows only so far from its rest (chest: what moves most). [how far in metres, turn in
// radians, least and most size]. Any one slider stays within it; what goes to the save is not touched
export const SANE = Object.freeze({chest: [0.05, 0.6, 0.6, 1.8], other: [0.11, 0.6, 0.5, 2.4]});
// (somebody else's build, which the game does draw: only what no build of the game's comes near)
export const WIDE = Object.freeze({chest: [0.3, 2.6, 0.25, 3.4], other: [0.3, 2.6, 0.02, 3.4]});
export function sane(pose, rest, limits = SANE) {
  const bones = {};
  for (const [name, x] of Object.entries(pose?.bones || {})) {
    const z = rest?.get?.(name), [far, turn, least, most] = /Breast|Pectoralis|Cleavage/.test(name) ? limits.chest : limits.other, y = bones[name] = {...x};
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

// for each point of q: the skin points nearest to it (to), how much each counts (w), how far the cloth goes along (go, 0..1),
// which way is out of the body there (out, from skin.n, the skin's normals), how far off the skin it is (gap, metres) and how
// far out of its surface (over, metres; below 0 under it), and where on the skin that is (foot).
// l, skin.l: which limb a point belongs to (three numbers in metres, see limbs())
export function nearSkin(skin, q, o) { const f = seek(skin, q, o); f.on(0, q.length / 3); return f.near; }
// the same a piece at a time: on(from, to)
export function seek(skin, q, {full = WRAP.full, far = WRAP.far, soft = WRAP.soft, most = WRAP.most, l = null} = {}) {
  const n = q.length / 3, to = new Uint32Array(n * most), w = new Float32Array(n * most), go = new Float32Array(n), gap = new Float32Array(n), over = new Float32Array(n), foot = new Float32Array(n * 3), out = skin.n ? new Float32Array(n * 3) : null;
  const {cell, lo, size, at, items} = skin, S = skin.q, L = l && skin.l, rings = Math.ceil(far / cell), id = new Uint32Array(most), dist = new Float64Array(most);
  const on = (first, end) => { for (let j = first; j < end; j++) {
    const J = j * 3, x = q[J], y = q[J + 1], z = q[J + 2], a = Math.floor((x - lo[0]) / cell), b = Math.floor((y - lo[1]) / cell), c = Math.floor((z - lo[2]) / cell);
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
            const s = items[e], T = s * 3;
            let d = (S[T] - x) ** 2 + (S[T + 1] - y) ** 2 + (S[T + 2] - z) ** 2;
            if (d >= dist[most - 1]) continue;
            if (L && (d += (L[T] - l[J]) ** 2 + (L[T + 1] - l[J + 1]) ** 2 + (L[T + 2] - l[J + 2]) ** 2) >= dist[most - 1]) continue;
            let p = most - 1;
            while (p > 0 && dist[p - 1] > d) { dist[p] = dist[p - 1]; id[p] = id[p - 1]; p--; }
            dist[p] = d; id[p] = s; if (have < most) have++;
          }
        }
      }
    }
    if (!have) continue;
    const near = Math.hypot(S[id[0] * 3] - x, S[id[0] * 3 + 1] - y, S[id[0] * 3 + 2] - z);
    if (!(near < far)) continue;
    const t = Math.max(0, Math.min(1, (far - near) / (far - full)));
    go[j] = t * t * (3 - 2 * t);
    let sum = 0;
    for (let k = 0; k < have; k++) sum += w[j * most + k] = 1 / (dist[k] + soft * soft) ** 2;
    for (let k = 0; k < have; k++) { w[j * most + k] /= sum; to[j * most + k] = id[k]; }
    gap[j] = near;
    if (!out) continue;
    let X = x, Y = y, Z = z;
    for (let k = 0; k < have; k++) { const v = w[j * most + k], T = id[k] * 3; X -= v * S[T]; Y -= v * S[T + 1]; Z -= v * S[T + 2]; for (let e = 0; e < 3; e++) out[J + e] += v * skin.n[T + e]; }
    const long = Math.hypot(out[J], out[J + 1], out[J + 2]) || 1;
    for (let e = 0; e < 3; e++) out[J + e] /= long;
    over[j] = X * out[J] + Y * out[J + 1] + Z * out[J + 2];
    foot[J] = x - X; foot[J + 1] = y - Y; foot[J + 2] = z - Z;
    gap[j] = Math.max(Math.abs(over[j]), near - 0.006);                                    // (the skin's points lie a few millimetres apart)
  } };
  return {on, near: {to, w, go, most, out, gap, over, foot}};
}

// points that lie in one place (a seam has two or more, one for each side, and so has the edge between two meshes; the files
// round them, so half a millimetre is one place): for each point the first of them (at) and the first that faces its way (as)
export function twins({q, n}, near = 0.0006) {
  const N = q.length / 3, size = near * 2, book = new Map(), at = new Uint32Array(N), as = new Uint32Array(N), key = (x, y, z) => ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096;
  for (let i = 0; i < N; i++) {
    const a = i * 3, c = [q[a] / size, q[a + 1] / size, q[a + 2] / size], f = c.map(Math.floor), s = c.map((v, e) => (v - f[e] < 0.5 ? -1 : 1));
    let mine = -1, same = -1;
    for (let k = 0; k < 8 && same < 0; k++) for (const p of book.get(key(f[0] + (k & 1 ? s[0] : 0), f[1] + (k & 2 ? s[1] : 0), f[2] + (k & 4 ? s[2] : 0))) || []) {
      const b = p * 3;
      if ((q[a] - q[b]) ** 2 + (q[a + 1] - q[b + 1]) ** 2 + (q[a + 2] - q[b + 2]) ** 2 > near * near) continue;
      if (mine < 0) mine = at[p];
      if (!n || n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2] > 0.3) { same = as[p]; break; }
    }
    at[i] = mine < 0 ? i : mine; as[i] = same < 0 ? i : same;
    if (at[i] === i || as[i] === i) { const k = key(...f), l = book.get(k); if (l) l.push(i); else book.set(k, [i]); }
  }
  return {at, as};
}

// a surface in patches, each with the ones beside it on the surface: the two sides of a gap (under the arm, between the legs)
// look at each other and are no neighbours. of: the patch of each point, many: how many points it has, mid: its middle,
// beside: the patches round each patch, round(Q, U, V): those round any places (Q; U: how they face, V: their limb), to go
// softly from one to the next: {from, to, w}, the ones of place i are to[from[i]] up to to[from[i + 1]], w how much each counts
export function patches({q, n, l}, size = WRAP.patch, limb = WRAP.limb) {
  const N = q.length / 3, of = new Uint32Array(N), P = [], D = [], G = [], many = [], next = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < q.length; i++) { const e = i % 3; if (q[i] < lo[e]) lo[e] = q[i]; if (q[i] > hi[e]) hi[e] = q[i]; }
  // cells as wide as a patch, two more to every side; in each the patches that lie in it, one after the other
  const [sx, sy, sz] = lo.map((v, e) => (N ? Math.floor((hi[e] - v) / size) + 5 : 1)), first = new Int32Array(sx * sy * sz).fill(-1), c = (Q, a, e) => Math.floor((Q[a + e] - lo[e]) / size) + 2;
  // how much a patch belongs to the same limb as a place, and faces the same way: 1 all, 0 or less nothing
  const like = (p, V, i) => { let m = 0; for (let a = 0; V && a < 3; a++) m = Math.max(m, Math.abs(G[p * 3 + a] - V[i + a])); return 1 - m / limb; }, same = (p, U, i) => (U ? D[p * 3] * U[i] + D[p * 3 + 1] * U[i + 1] + D[p * 3 + 2] * U[i + 2] : 1);
  for (let i = 0; i < N; i++) {
    const a = i * 3, k = (c(q, a, 0) * sy + c(q, a, 1)) * sz + c(q, a, 2);
    let mine = first[k];
    while (mine >= 0 && !(same(mine, n, a) > 0.3 && like(mine, l, a) > 0.5)) mine = next[mine];
    if (mine < 0) { mine = many.length; next.push(first[k]); first[k] = mine; many.push(0); P.push(0, 0, 0); for (let e = 0; e < 3; e++) { D.push(n ? n[a + e] : 0); G.push(l ? l[a + e] : 0); } }
    of[i] = mine; many[mine]++;
    for (let e = 0; e < 3; e++) P[mine * 3 + e] += q[a + e];
  }
  const M = many.length, R = (1.9 * size) ** 2, turn = new Float32Array(M * 3);
  for (let i = 0; i < P.length; i++) P[i] /= many[Math.floor(i / 3)];
  if (n) { for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) turn[of[i] * 3 + e] += n[i * 3 + e]; for (let p = 0; p < M * 3; p += 3) { const k = Math.hypot(turn[p], turn[p + 1], turn[p + 2]) || 1; for (let e = 0; e < 3; e++) D[p + e] = turn[p + e] / k; } }
  // (all there are within reach, or it would jump from one place to the next)
  const round = (Q, U, V, self = false) => {
    const count = Q.length / 3, from = new Uint32Array(count + 1), to = [], w = [];
    for (let i = 0; i < count; i++) {
      const a = i * 3, start = to.length, x = c(Q, a, 0), y = c(Q, a, 1), z = c(Q, a, 2);
      let sum = 0;
      for (let h = Math.max(0, x - 2); h <= Math.min(sx - 1, x + 2); h++) for (let j = Math.max(0, y - 2); j <= Math.min(sy - 1, y + 2); j++) for (let k = Math.max(0, z - 2); k <= Math.min(sz - 1, z + 2); k++) for (let p = first[(h * sy + j) * sz + k]; p >= 0; p = next[p]) {
        if (self && p === i) continue;
        const o = p * 3, d = (P[o] - Q[a]) ** 2 + (P[o + 1] - Q[a + 1]) ** 2 + (P[o + 2] - Q[a + 2]) ** 2;
        if (d >= R) continue;
        const face = same(p, U, a), near = like(p, V, a);
        if (face > 0.05 && near > 0) { const v = (1 - d / R) ** 2 * (face - 0.05) * near; to.push(p); w.push(v); sum += v; }
      }
      if (!sum && self) { to.push(i); w.push(sum = 1); }
      for (let k = start; k < w.length; k++) w[k] /= sum;
      from[i + 1] = to.length;
    }
    return {from, to: Uint32Array.from(to), w: Float32Array.from(w)};
  };
  return {count: M, of, many: Uint32Array.from(many), mid: Float32Array.from(P), beside: round(P, n && D, l && G, true), round};
}

// what a table's places get of these values (three numbers a patch); half: a place keeps half of its own
function mixed({from, to, w}, x, half = false) {
  const n = from.length - 1, out = new Float32Array(n * 3);
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    let a = 0, b = 0, c = 0;
    for (let k = from[i]; k < from[i + 1]; k++) { const p = to[k] * 3, v = w[k]; a += v * x[p]; b += v * x[p + 1]; c += v * x[p + 2]; }
    out[o] = half ? (a + x[o]) / 2 : a; out[o + 1] = half ? (b + x[o + 1]) / 2 : b; out[o + 2] = half ? (c + x[o + 2]) / 2 : c;
  }
  return out;
}

// the way of the skin (three numbers a point) evened out along the body: for each patch, one answer for each number of rounds
export function evened(way, {count, of, many, beside}, rounds = WRAP.even) {
  let x = new Float32Array(count * 3), done = 0;
  for (let i = 0; i < of.length; i++) { const p = of[i] * 3, k = 1 / many[of[i]]; x[p] += way[i * 3] * k; x[p + 1] += way[i * 3 + 1] * k; x[p + 2] += way[i * 3 + 2] * k; }
  return rounds.map(r => { for (; done < r; done++) x = mixed(beside, x, true); return x; });
}

// how far each point goes when its bones go from A to B (sixteen numbers a bone, as three.js keeps them); without A: where it is
export function moves({q, si, sw}, A, B) {
  const n = q.length / 3, d = new Float32Array(A ? Math.min(A.length, B.length) : B.length), still = new Uint8Array(d.length / 16), out = new Float32Array(n * 3);
  for (let b = 0; b < still.length; b++) {
    let m = 0;
    for (let k = b * 16; k < b * 16 + 16; k++) { d[k] = B[k] - (A ? A[k] : 0); m = Math.max(m, Math.abs(d[k])); }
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

// what pushes single points out (push, three numbers each) draws the cloth around them along (web: the cloth's own patches,
// about: those round each of its points; gap: how far off the skin each point is): a slope to every side instead of a ledge,
// and below it a loose cloth hangs down. Answers the way of every point; null when nothing pushes
export function drawn(push, web, gap, {steep = WRAP.steep, hang = WRAP.hang, airy = WRAP.airy, drawn: rounds = WRAP.drawn} = {}) {
  const {count, of, many, mid, beside, about} = web, L = new Float32Array(count), air = new Float32Array(count);
  let V = new Float32Array(count * 3), any = false;
  for (let i = 0; i < of.length; i++) { const a = i * 3, k = Math.hypot(push[a], push[a + 1], push[a + 2]), p = of[i]; if (gap) air[p] += gap[i] / many[p]; if (k > L[p]) { any = true; L[p] = k; V[p * 3] = push[a]; V[p * 3 + 1] = push[a + 1]; V[p * 3 + 2] = push[a + 2]; } }
  if (!any) return null;
  for (let p = 0; p < count; p++) air[p] = Math.max(0, Math.min(1, (air[p] - airy[0]) / (airy[1] - airy[0])));
  const free = air.slice();
  for (let p = 0; p < count; p++) for (let k = beside.from[p]; k < beside.from[p + 1]; k++) free[p] = Math.max(free[p], air[beside.to[k]]);
  for (let r = 0, more = true; more && r < rounds; r++) {
    more = false;
    for (let j = 0; j < count; j++) {
      const p = r & 1 ? count - 1 - j : j, a = p * 3;                                       // (there and back: it gets further in a round)
      for (let k = beside.from[p]; k < beside.from[p + 1]; k++) {
        const o = beside.to[k], b = o * 3;
        if (L[o] <= L[p]) continue;
        const down = mid[b + 1] - mid[a + 1], far = Math.hypot(mid[a] - mid[b], down, mid[a + 2] - mid[b + 2]) || 1e-6, l = L[o] - far * (down > 0 ? steep + (hang - steep) * down / far * free[p] : steep);
        if (l <= L[p] + 1e-5) continue;
        const f = l / L[o];
        L[p] = l; V[a] = V[b] * f; V[a + 1] = V[b + 1] * f; V[a + 2] = V[b + 2] * f; more = true;
      }
    }
  }
  for (let r = 0; r < 2; r++) V = mixed(beside, V, true);
  return mixed(about, V);
}

// a point's bones as in M, mixed as the graphics card mixes them (their turn and size only), after bind: nine numbers into m
function turnOf({si, sw}, j, M, bind, m) {
  let m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0;
  for (let k = j * 4; k < j * 4 + 4; k++) {
    const v = sw[k], o = si[k] * 16;
    if (!v) continue;
    m0 += v * M[o]; m1 += v * M[o + 1]; m2 += v * M[o + 2]; m3 += v * M[o + 4]; m4 += v * M[o + 5]; m5 += v * M[o + 6]; m6 += v * M[o + 8]; m7 += v * M[o + 9]; m8 += v * M[o + 10];
  }
  if (!bind) { m[0] = m0; m[1] = m1; m[2] = m2; m[3] = m3; m[4] = m4; m[5] = m5; m[6] = m6; m[7] = m7; m[8] = m8; return m; }
  for (let c = 0; c < 3; c++) { const x = bind[c * 4], y = bind[c * 4 + 1], z = bind[c * 4 + 2]; m[c * 3] = m0 * x + m3 * y + m6 * z; m[c * 3 + 1] = m1 * x + m4 * y + m7 * z; m[c * 3 + 2] = m2 * x + m5 * y + m8 * z; }
  return m;
}
// back through it: x, y, z into out at a; false where it is flat. long: how long the answer is to be (a direction)
function back(m, x, y, z, out, a, long = 0) {
  const c0 = m[4] * m[8] - m[7] * m[5], c1 = m[7] * m[2] - m[1] * m[8], c2 = m[1] * m[5] - m[4] * m[2], det = m[0] * c0 + m[3] * c1 + m[6] * c2;
  if (!(Math.abs(det) > 1e-9)) return false;
  let u = (c0 * x + (m[6] * m[5] - m[3] * m[8]) * y + (m[3] * m[7] - m[6] * m[4]) * z) / det, v = (c1 * x + (m[0] * m[8] - m[6] * m[2]) * y + (m[6] * m[1] - m[0] * m[7]) * z) / det,
    t = (c2 * x + (m[3] * m[2] - m[0] * m[5]) * y + (m[0] * m[4] - m[3] * m[1]) * z) / det;
  if (long) { const k = long / (Math.hypot(u, v, t) || 1); u *= k; v *= k; t *= k; out[a] = out[a + 1] = out[a + 2] = 0; }
  out[a] += u; out[a + 1] += v; out[a + 2] += t;
  return true;
}

// which triangle of the cloth lies over each point of the skin, in the files' own pose: the nearest that faces out, or none.
// For each such point: s, the skin's point, t the triangle, u and v where on it, d how deep under it the skin is (metres),
// side: 1, or -1 where the triangle's points go round the other way (sides: that for every triangle). With the skin's triangles
// (index; one: what of it lies in one place, twins()) only what lies well inside(), the rest of it as rim, and edge: 1 for each
// point of the skin where the piece ends or that it leaves bare. A slice at a time
export function* covers(skin, {q, n, l, index}, {under: {reach, sight}, cell, limb} = WRAP) {
  const {q: S, n: N, l: L} = skin;
  const many = index.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], face = new Float32Array(many * 3), side = new Int8Array(many), box = new Int32Array(many * 6), got = {s: [], t: [], u: [], v: [], d: [], side: []};
  for (let i = 0; i < q.length; i++) { const e = i % 3; if (q[i] < lo[e]) lo[e] = q[i]; if (q[i] > hi[e]) hi[e] = q[i]; }
  if (!many || !N || !n) return null;
  const size = lo.map((v, e) => Math.floor((hi[e] - v) / cell) + 1), first = new Uint32Array(size[0] * size[1] * size[2] + 1), into = (o, f) => { for (let x = box[o]; x <= box[o + 3]; x++) for (let y = box[o + 1]; y <= box[o + 4]; y++) for (let z = box[o + 2]; z <= box[o + 5]; z++) f((x * size[1] + y) * size[2] + z); };
  for (let t = 0; t < many; t++) {
    const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3, u = q[b] - q[a], v = q[b + 1] - q[a + 1], w = q[b + 2] - q[a + 2], d = q[c] - q[a], e = q[c + 1] - q[a + 1], f = q[c + 2] - q[a + 2];
    const x = v * f - w * e, y = w * d - u * f, z = u * e - v * d, long = Math.hypot(x, y, z);
    if (!(long > 1e-9)) continue;
    const k = side[t] = x * (n[a] + n[b] + n[c]) + y * (n[a + 1] + n[b + 1] + n[c + 1]) + z * (n[a + 2] + n[b + 2] + n[c + 2]) < 0 ? -1 : 1;
    face[t * 3] = x * k / long; face[t * 3 + 1] = y * k / long; face[t * 3 + 2] = z * k / long;
    for (let g = 0; g < 3; g++) { box[t * 6 + g] = Math.floor((Math.min(q[a + g], q[b + g], q[c + g]) - lo[g]) / cell); box[t * 6 + g + 3] = Math.floor((Math.max(q[a + g], q[b + g], q[c + g]) - lo[g]) / cell); }
    into(t * 6, k => { first[k + 1]++; });
  }
  for (let k = 1; k < first.length; k++) first[k] += first[k - 1];
  const next = first.slice(), items = new Uint32Array(first[first.length - 1]), seen = new Int32Array(many).fill(-1);
  for (let t = 0; t < many; t++) if (side[t]) into(t * 6, k => { items[next[k]++] = t; });
  for (let i = 0; i < S.length / 3; i++) {
    if (i % 2000 === 1999) yield;
    const o = i * 3, x = S[o], y = S[o + 1], z = S[o + 2];
    if (x < lo[0] - reach || y < lo[1] - reach || z < lo[2] - reach || x > hi[0] + reach || y > hi[1] + reach || z > hi[2] + reach) continue;
    const X = Math.floor((x - lo[0]) / cell), Y = Math.floor((y - lo[1]) / cell), Z = Math.floor((z - lo[2]) / cell);
    let best = reach, won = -1, U = 0, V = 0, D = 0;
    for (let r = 0; (r - 1) * cell < best; r++) for (let f = Math.max(0, X - r); f <= Math.min(size[0] - 1, X + r); f++) for (let g = Math.max(0, Y - r); g <= Math.min(size[1] - 1, Y + r); g++) {
      const edge = Math.abs(f - X) === r || Math.abs(g - Y) === r;
      for (let h = Z - r; h <= Z + r; h += edge || !r ? 1 : 2 * r) {
        if (h < 0 || h >= size[2]) continue;
        const k = (f * size[1] + g) * size[2] + h;
        for (let j = first[k]; j < first[k + 1]; j++) {
          const t = items[j], T = t * 3;
          if (seen[t] === i) continue;
          seen[t] = i;
          if (face[T] * N[o] + face[T + 1] * N[o + 1] + face[T + 2] * N[o + 2] < 0.2) continue;
          const a = index[T] * 3, b = index[T + 1] * 3, c = index[T + 2] * 3, px = x - q[a], py = y - q[a + 1], pz = z - q[a + 2], deep = -(px * face[T] + py * face[T + 1] + pz * face[T + 2]);
          if (!(deep > -0.0005 && deep < best)) continue;
          const ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], wx = q[c] - q[a], wy = q[c + 1] - q[a + 1], wz = q[c + 2] - q[a + 2];
          const uu = ux * ux + uy * uy + uz * uz, ww = wx * wx + wy * wy + wz * wz, uw = ux * wx + uy * wy + uz * wz, pu = px * ux + py * uy + pz * uz, pw = px * wx + py * wy + pz * wz, det = uu * ww - uw * uw;
          const m = (ww * pu - uw * pw) / det, w = (uu * pw - uw * pu) / det;                       // (right over the skin, or it is not over it)
          if (!(m > -0.02 && w > -0.02 && m + w < 1.02)) continue;
          if (L && l && Math.max(Math.abs(L[o] - l[a]), Math.abs(L[o + 1] - l[a + 1]), Math.abs(L[o + 2] - l[a + 2])) > limb / 2) continue;
          best = deep; won = t; U = m; V = w; D = Math.max(0, deep);
        }
      }
    }
    if (won >= 0) { got.s.push(i); got.t.push(won); got.u.push(U); got.v.push(V); got.d.push(D); got.side.push(side[won]); }
  }
  let edge = null, rim = null;
  const say = x => ({s: Uint32Array.from(x.s), t: Uint32Array.from(x.t), u: Float32Array.from(x.u), v: Float32Array.from(x.v), d: Float32Array.from(x.d), side: Int8Array.from(x.side), sides: side});
  if (skin.index && got.s.length) {
    yield;
    const has = new Uint8Array(S.length / 3);
    for (const i of got.s) has[i] = 1;
    const x = inside(skin, has, i => clothAt(q, index, null, S[i * 3], S[i * 3 + 1], S[i * 3 + 2], [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], sight, 0) !== 1), stay = got.s.map(i => x.well[i]);
    edge = x.edge;
    rim = say(Object.fromEntries(Object.entries(got).map(([k, l]) => [k, l.filter((y, e) => !stay[e])])));
    for (const k of Object.keys(got)) got[k] = got[k].filter((y, e) => stay[e]);
  }
  return {...say(got), edge, rim};
}

// skin that is meant to be seen, and what of it lies near: skin (as in covers(), index: its triangles) and has, 1 for each point under
// the piece. well: these less what lies under it no further than rim from bare skin: there the piece ends, and as the body stands
// its edge lies somewhere else. edge: that and the bare skin. A few bare points on their own are a fold in the cloth, no opening, and
// so is any place that has cloth before it: looks(i) says whether a point looks out of the piece
export function inside({q, index, one, lo, size, at, items, cell}, has, looks = null, {rim, bare, sure, ask, open: share} = WRAP.under) {
  const n = has.length, up = new Int32Array(n).fill(-1), top = i => { if (one) i = one[i]; while (up[i] >= 0) { if (up[up[i]] >= 0) up[i] = up[up[i]]; i = up[i]; } return i; };      // (below 0: how many there are)
  for (let t = 0; t < index.length; t++) { const a = index[t], b = index[t % 3 === 2 ? t - 2 : t + 1]; if (has[a] || has[b]) continue; const x = top(a), y = top(b); if (x !== y) { up[x] += up[y]; up[y] = x; } }
  const open = new Uint8Array(n), well = has.slice(), r = Math.ceil(rim / cell), group = new Map();
  for (let i = 0; i < n; i++) { const k = has[i] ? -1 : top(i); if (k >= 0 && -up[k] >= bare) { const g = group.get(k); if (g) g.push(i); else group.set(k, [i]); } }
  for (const g of group.values()) {
    if (looks && g.length < sure) { const some = g.filter((x, k) => k % Math.ceil(g.length / ask) === 0); if (!(some.filter(looks).length > some.length * share)) continue; }
    for (const i of g) open[i] = 1;
  }
  const edge = open.slice();
  for (let i = 0; i < n; i++) {
    if (!has[i]) continue;
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], [X, Y, Z] = [x, y, z].map((v, e) => Math.floor((v - lo[e]) / cell));
    look: for (let c = Math.max(0, Z - r); c <= Math.min(size[2] - 1, Z + r); c++) for (let b = Math.max(0, Y - r); b <= Math.min(size[1] - 1, Y + r); b++) for (let a = Math.max(0, X - r); a <= Math.min(size[0] - 1, X + r); a++) {
      const k = (c * size[1] + b) * size[0] + a;
      for (let j = at[k]; j < at[k + 1]; j++) { const o = items[j] * 3; if (open[items[j]] && (q[o] - x) ** 2 + (q[o + 1] - y) ** 2 + (q[o + 2] - z) ** 2 < rim * rim) { well[i] = 0; edge[i] = 1; break look; } }
    }
  }
  return {well, edge};
}

// what of the skin under a piece comes out of it as the body stands. cloth, skin: where their points are then; faceOf(i, into): how
// the skin's point faces. Into out, a number a point of the skin: 1 where it lies under the piece, 2 where it comes out of it
// (viewer3d.js cull() leaves a triangle out that lies under one and comes out: the cloth is there in its place, or a dark fold),
// 3 where there is no cloth near any more (islands() says what those are). rim: for the skin under the piece's rim, 8, or 4 where it
// stands free of it now or has some room before it: that is drawn even where the game's masks take it for covered
export function comesOut({s, t, u, v, d, side, sides}, cloth, skin, index, out, faceOf, rim = false, {near, least, front, behind, loose, clear} = WRAP.under) {
  const f = [0, 0, 1];
  let many = 0;
  for (let e = 0; e < s.length; e++) {
    const T = t[e] * 3, a = index[T] * 3, b = index[T + 1] * 3, c = index[T + 2] * 3, k = s[e] * 3, m = u[e], w = v[e];
    const ux = cloth[b] - cloth[a], uy = cloth[b + 1] - cloth[a + 1], uz = cloth[b + 2] - cloth[a + 2], wx = cloth[c] - cloth[a], wy = cloth[c + 1] - cloth[a + 1], wz = cloth[c + 2] - cloth[a + 2];
    const x = (uy * wz - uz * wy) * side[e], y = (uz * wx - ux * wz) * side[e], z = (ux * wy - uy * wx) * side[e], long = Math.hypot(x, y, z) || 1;
    const rx = skin[k] - cloth[a] - m * ux - w * wx, ry = skin[k + 1] - cloth[a + 1] - m * uy - w * wy, rz = skin[k + 2] - cloth[a + 2] - m * uz - w * wz, up = (rx * x + ry * y + rz * z) / long;
    let is = rim ? (up < -clear ? 3 : 1) : up > least ? 2 : 1;
    if (rx * rx + ry * ry + rz * rz - up * up > near * near) { faceOf(s[e], f); is = clothAt(cloth, index, sides, skin[k], skin[k + 1], skin[k + 2], f, rim ? clear : front + d[e], behind, rim ? 0 : loose); }      // (it slid: whatever lies over it now)
    if (rim) is = is === 3 ? 4 : 8;
    out[s[e]] = is;
    if (is > 1) many++;
  }
  return many;
}
// cloth that faces as f does (without sides whichever way it faces): 1 where it lies before a place, up to front away, else 2 where it
// lies up to behind behind it, else 3; but 1 as well where the first cloth before it, up to loose away, is of that kind: it hangs
// loose there. (Seen from outside, a sleeve faces the other way first)
function clothAt(q, index, sides, px, py, pz, [x, y, z], front, behind, loose = 0) {
  const most = Math.max(front, loose), far = (Math.max(most, behind) + 0.06) ** 2;         // (no triangle of the clothes is longer than that)
  let back = 3, first = loose, like = false;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, ax = q[a] - px, ay = q[a + 1] - py, az = q[a + 2] - pz;
    if (ax * ax + ay * ay + az * az > far) continue;
    const b = index[t + 1] * 3, c = index[t + 2] * 3, ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], wx = q[c] - q[a], wy = q[c + 1] - q[a + 1], wz = q[c + 2] - q[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, on = nx * x + ny * y + nz * z;
    if (!(Math.abs(on) > 0.1 * Math.hypot(nx, ny, nz))) continue;
    const d = (ax * nx + ay * ny + az * nz) / on, same = !sides || on * sides[t / 3] > 0;                                                  // how far before it, and whether it faces that way
    if (d > most || d < -behind || (d <= 0 && (!same || back === 2)) || (d > (same ? front : 0) && d >= first)) continue;
    const ex = d * x - ax, ey = d * y - ay, ez = d * z - az, uu = ux * ux + uy * uy + uz * uz, ww = wx * wx + wy * wy + wz * wz, uw = ux * wx + uy * wy + uz * wz, eu = ex * ux + ey * uy + ez * uz, ew = ex * wx + ey * wy + ez * wz, det = uu * ww - uw * uw;
    const m = (ww * eu - uw * ew) / det, w = (uu * ew - uw * eu) / det;
    if (!(m >= -0.01 && w >= -0.01 && m + w <= 1.01)) continue;
    if (d <= 0) back = 2; else if (same && d <= front) return 1; else { first = d; like = same; }
  }
  return back === 3 && like ? 1 : back;
}
// skin that has no cloth near any more (3 in out): bare skin where that goes on to where the piece ends (edge): an open jacket stands
// wider open on this body, or a hem higher up. It is drawn (4). Closed in by the piece it is a fold, and isn't (2). index: the
// skin's triangles, at: what of it lies in one place (twins())
export function islands(out, edge, index, at) {
  const up = new Int32Array(out.length).fill(-1), top = i => { while (up[i] >= 0) { if (up[up[i]] >= 0) up[i] = up[up[i]]; i = up[i]; } return i; }, side = f => { for (let t = 0; t < index.length; t++) f(index[t], index[t % 3 === 2 ? t - 2 : t + 1]); };
  const open = new Uint8Array(out.length);
  side((a, b) => { if (out[a] !== 3 || out[b] !== 3) return; const x = top(at[a]), y = top(at[b]); if (x !== y) { up[x] += up[y]; up[y] = x; } });
  side((a, b) => { if (out[a] === 3 && edge[b]) open[top(at[a])] = 1; if (out[b] === 3 && edge[a]) open[top(at[b])] = 1; });
  for (let i = 0; i < out.length; i++) if (out[i] === 3) out[i] = open[top(at[i])] ? 4 : 2;
}

// the cloth's own points (p) for bones as in B, so that it goes with the skin; into out. skin: way, how far each of its points
// goes (moves()), and, when they are known, even: that way evened() out, a value a patch (near.about: the patches round each
// point of the cloth), at: where they are without the shape, face: how
// they face with it. all: how far each point of the cloth goes in the end, its own bones' part as well. bind: each mesh's own
// matrix, for its points up to the given one: [[matrix or null, end], ...]; g.twin: what lies in one place (twins())
export function laid(g, near, skin, A, B, bind, out, all = null) {
  const {p, sw, si} = g, {way: raw, even = null, at = null, face = null} = skin, own = moves(g, A, B), n = p.length / 3, {to, w, go, gap, over, most, out: way, web, about} = near, twin = g.twin?.at, m = new Float64Array(9), take = new Float32Array(n * 3);
  const mine = at && face && moves(g, null, A), least = mine && new Float32Array(n * 4), push = mine && web && new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    const a = j * 3, first = j * most, last = first + most;
    if (!go[j] || (twin && twin[j] !== j)) continue;
    let x = 0, y = 0, z = 0;
    for (let k = first; k < last; k++) { const s = to[k] * 3, v = w[k]; x += v * raw[s]; y += v * raw[s + 1]; z += v * raw[s + 2]; }
    let u = x, v = y, t = z;                                                             // the way the skin under it goes, and the way it takes
    if (even && about.from[j + 1] > about.from[j]) {
      const [lo, hi] = even, e = Math.max(0, Math.min(1, (gap[j] - WRAP.evenAt[0]) / (WRAP.evenAt[1] - WRAP.evenAt[0])));
      u = v = t = 0;
      for (let k = about.from[j]; k < about.from[j + 1]; k++) { const s = about.to[k] * 3, c = about.w[k] * (1 - e), d = about.w[k] * e; u += c * lo[s] + d * hi[s]; v += c * lo[s + 1] + d * hi[s + 1]; t += c * lo[s + 2] + d * hi[s + 2]; }
    }
    if (way && u * u + v * v + t * t > 1e-10) {
      const i = way[a], l = way[a + 1], o = way[a + 2];
      let X = 0, Y = 0, Z = 0;                                                           // out of the body, as it stands
      for (let k = j * 4; k < j * 4 + 4; k++) { const c = sw[k], b = si[k] * 16; if (c) { X += c * (A[b] * i + A[b + 4] * l + A[b + 8] * o); Y += c * (A[b + 1] * i + A[b + 5] * l + A[b + 9] * o); Z += c * (A[b + 2] * i + A[b + 6] * l + A[b + 10] * o); } }
      const long = Math.hypot(X, Y, Z) || 1, s = ((u - own[a]) * X + (v - own[a + 1]) * Y + (t - own[a + 2]) * Z) / long, more = (s > 0 ? s * WRAP.over : -s - Math.min(-s * WRAP.slack, WRAP.loose)) / long;
      u += X * more; v += Y * more; t += Z * more;
    }
    take[a] = u; take[a + 1] = v; take[a + 2] = t;
    const hold = mine ? 1 - Math.max(0, Math.min(1, (gap[j] - WRAP.hold[0]) / (WRAP.hold[1] - WRAP.hold[0]))) : 0;
    if (!hold) continue;
    // the skin under it as it is shaped: where, and how it faces. least: a direction and how far that way it goes at the least
    let X = 0, Y = 0, Z = 0, fx = x, fy = y, fz = z;
    for (let k = first; k < last; k++) { const s = to[k] * 3, c = w[k]; X += c * face[s]; Y += c * face[s + 1]; Z += c * face[s + 2]; fx += c * at[s]; fy += c * at[s + 1]; fz += c * at[s + 2]; }
    const long = Math.hypot(X, Y, Z);
    if (long < 0.3) continue;
    X /= long; Y /= long; Z /= long;
    const has = u * X + v * Y + t * Z, wants = (fx - mine[a]) * X + (fy - mine[a + 1]) * Y + (fz - mine[a + 2]) * Z + (over[j] > 0 ? over[j] * WRAP.keep : over[j]);
    least[j * 4] = X; least[j * 4 + 1] = Y; least[j * 4 + 2] = Z; least[j * 4 + 3] = has + (wants - has) * hold;
    if (push && wants > has) { const c = (wants - has) * hold; push[a] = X * c; push[a + 1] = Y * c; push[a + 2] = Z * c; }
  }
  const along = push && drawn(push, web, gap);
  let any = false, part = 0;
  if (all) all.set(own);
  for (let j = 0; j < n; j++) {
    const a = j * 3, f = go[j];
    out[a] = p[a]; out[a + 1] = p[a + 1]; out[a + 2] = p[a + 2];
    if (!f) continue;
    const i = twin ? twin[j] : j, o = i * 3;                                                  // (all points in one place go one way: a seam stays shut)
    let u = take[o], v = take[o + 1], t = take[o + 2];
    if (along) { u += along[o]; v += along[o + 1]; t += along[o + 2]; }
    if (least) { const k = i * 4, c = least[k + 3] - (u * least[k] + v * least[k + 1] + t * least[k + 2]); if (c > 0) { u += least[k] * c; v += least[k + 1] * c; t += least[k + 2] * c; } }
    u = f * (u - own[a]); v = f * (v - own[a + 1]); t = f * (t - own[a + 2]);
    if (u * u + v * v + t * t < 1e-10) continue;
    // back through what its bones do to this point
    while (bind && j >= bind[part][1]) part++;
    if (!back(turnOf(g, j, B, bind && bind[part][0], m), u, v, t, out, a)) continue;
    if (all) { all[a] += u; all[a + 1] += v; all[a + 2] += t; }
    any = true;
  }
  return any;
}

// how a surface faces once its points have gone their way (all): what each point's file says (n) turns as the triangles
// round it do. Answered as the file would have to say it for bones as in B; without those as it is
export function turned(g, all, index, A, B, bind, out) {
  const {q, n} = g, N = q.length / 3, at = moves(g, null, A), one = g.twin?.as, was = new Float32Array(N * 3), now = new Float32Array(N * 3), m = new Float64Array(9);
  let part = 0;
  const face = (P, Q, into) => { for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, X = P[a] + (Q ? Q[a] : 0), Y = P[a + 1] + (Q ? Q[a + 1] : 0), Z = P[a + 2] + (Q ? Q[a + 2] : 0);
    const u = P[b] + (Q ? Q[b] : 0) - X, v = P[b + 1] + (Q ? Q[b + 1] : 0) - Y, w = P[b + 2] + (Q ? Q[b + 2] : 0) - Z, d = P[c] + (Q ? Q[c] : 0) - X, e = P[c + 1] + (Q ? Q[c + 1] : 0) - Y, f = P[c + 2] + (Q ? Q[c + 2] : 0) - Z;
    const x = v * f - w * e, y = w * d - u * f, z = u * e - v * d;
    for (let e = 0; e < 3; e++) { const i = one ? one[index[t + e]] * 3 : index[t + e] * 3; into[i] += x; into[i + 1] += y; into[i + 2] += z; }
  } };
  face(at, null, was); face(at, all, now);
  for (let i = 0; i < N; i++) {
    const a = i * 3, o = one ? one[i] * 3 : a, l0 = Math.hypot(was[o], was[o + 1], was[o + 2]), l1 = Math.hypot(now[o], now[o + 1], now[o + 2]);
    let [x, y, z] = [n[a], n[a + 1], n[a + 2]];
    turnOf(g, i, A, null, m);
    [x, y, z] = [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
    if (l0 > 1e-12 && l1 > 1e-12) {
      const u = was[o] / l0, v = was[o + 1] / l0, w = was[o + 2] / l0, d = now[o] / l1, e = now[o + 1] / l1, f = now[o + 2] / l1, cos = u * d + v * e + w * f;
      if (cos > -0.9) {                                                                  // the shortest turn from the one to the other
        const p = v * f - w * e, r = w * d - u * f, s = u * e - v * d, k = (p * x + r * y + s * z) / (1 + cos);
        [x, y, z] = [x * cos + r * z - s * y + p * k, y * cos + s * x - p * z + r * k, z * cos + p * y - r * x + s * k];
      }
    }
    while (bind && i >= bind[part][1]) part++;
    if (!B) { const k = Math.hypot(x, y, z) || 1; out[a] = x / k; out[a + 1] = y / k; out[a + 2] = z / k; } else if (!back(turnOf(g, i, B, bind && bind[part][0], m), x, y, z, out, a, 1)) { out[a] = n[a]; out[a + 1] = n[a + 1]; out[a + 2] = n[a + 2]; }
  }
  return out;
}

// how far the arms of a standing body have to hang out for its sides (radians): the whole arm from the shoulder and, back in
// again, the forearm from the elbow, so that the hands don't stick out. arm: points {at: x, y, z ..., low: 1 below the elbow},
// side: points of the rest, joint, elbow: where those are, sign: +1 or -1, the arm's side in x; y is up. want: the room
// there has to be (metres)
export const ARMS = Object.freeze({cell: 0.02, step: 0.015, most: 0.75, back: 0.55, room: 0.035, up: 0.06});
export function wall(side, sign, cell = ARMS.cell) {
  const w = new Map();
  for (let i = 0; i < side.length; i += 3) { const x = side[i] * sign, k = Math.floor(side[i + 1] / cell) * 4096 + Math.floor(side[i + 2] / cell); if (x > 0 && !(w.get(k) >= x)) w.set(k, x); }
  return (y, z) => { let m = -Infinity; const a = Math.floor(y / cell), b = Math.floor(z / cell); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const v = w.get((a + i) * 4096 + b + j); if (v > m) m = v; } return m; };
}
export function gapOf(arm, over, {joint, elbow, sign}, a = 0, b = 0) {
  const c = Math.cos(a), s = Math.sin(a) * sign, C = Math.cos(a - b), S = Math.sin(a - b) * sign, ex = joint[0] + (elbow[0] - joint[0]) * c - (elbow[1] - joint[1]) * s, ey = joint[1] + (elbow[0] - joint[0]) * s + (elbow[1] - joint[1]) * c;
  let least = Infinity;
  for (let i = 0; i < arm.low.length; i++) {
    const x = arm.at[i * 3], y = arm.at[i * 3 + 1], z = arm.at[i * 3 + 2], low = arm.low[i], u = x - (low ? elbow[0] : joint[0]), v = y - (low ? elbow[1] : joint[1]);
    const X = low ? ex + u * C - v * S : joint[0] + u * c - v * s, Y = low ? ey + u * S + v * C : joint[1] + u * s + v * c, g = X * sign - over(Y, z);
    if (g < least) least = g;
  }
  return least;
}
export function armsOut(arm, side, at, want) {
  const over = wall(side, at.sign);
  if (gapOf(arm, over, at) >= want) return null;
  const least = back => { for (let a = ARMS.step; a <= ARMS.most; a += ARMS.step) if (gapOf(arm, over, at, a, a * back) >= want) return a; return ARMS.most; };
  const bent = least(ARMS.back), straight = bent > ARMS.step ? least(0) : bent;
  return bent <= straight * 1.6 ? [bent, bent * ARMS.back] : [straight, 0];
}

// which skin a piece (r, points() below) lies on, a slice at a time. body: {cells: the skin, patches: made once}
function* fitting(body, r) {
  const f = seek(body.cells, r.q, {l: r.l}), n = r.q.length / 3;
  for (let i = 0; i < n; i += 3000) { f.on(i, Math.min(n, i + 3000)); yield; }
  const x = f.near;
  if (!body.patches?.round) body.patches = patches(body.cells);
  x.about = body.patches.round(x.foot, x.out, r.l); x.foot = null; yield;
  x.web = patches(r); x.web.about = x.web.round(r.q, r.n, r.l); yield;
  if (r.index && r.n && body.cells.n) x.under = yield* covers(body.cells, r);
  return x;
}
// the same at one go beside the page (off-page.js), as plain arrays. first: the body's patches come along
const said = ({round, ...rest}) => rest;
export function fitOn(body, {first, ...r}) {
  const f = fitting(body, r);
  let x; do x = f.next(); while (!x.done);
  const out = {...x.value, web: said(x.value.web)};
  if (first) out.patches = said(body.patches);
  return out;
}

const SKIN = 40000;                                                          // so many points of the skin are enough
// which limb a bone belongs to: 0 an arm, 1 and 2 the legs, -1 the rest; and whether it is below the elbow
const JOINT = /^SKEL_(L|R)_(UpperArm|Forearm|Thigh)$/;
export function limbs(bones) {
  return bones.map(b => { let low = 0; for (let x = b; x; x = x.parent) { const m = JOINT.exec(x.name || ''); if (!m) continue; if (m[2] === 'Forearm') { low = 1; continue; } return {limb: m[2] === 'Thigh' ? (m[1] === 'L' ? 1 : 2) : 0, low, left: m[1] === 'L'}; } return {limb: -1, low: 0, left: false}; });
}
export function createWrap(THREE, view, away = null) {
  const read = new WeakMap(), fits = new WeakMap(), done = new WeakMap(), kept = new Map(), v = new THREE.Vector3(), m = new THREE.Matrix4();
  let body = null, ways = {word: null, skin: null};
  const me = {view, ms: 0, lay, prepare, ahead, room, way, clear};
  const flat = g => g.userData?.sgFlat || g.getAttribute('position'), facing = g => g.userData?.sgFace || g.getAttribute('normal'), skinned = o => !!(o.isSkinnedMesh && o.skeleton && o.geometry?.getAttribute('skinIndex') && o.geometry.getAttribute('position'));
  const meshes = root => { const out = [], seen = new Set(); root.traverse(o => { if (skinned(o) && !seen.has(flat(o.geometry))) { seen.add(flat(o.geometry)); out.push(o); } }); return out; };
  const bare = () => { const worn = new Set([...view.slots.values()].map(s => s.root)), out = [], walk = o => { if (worn.has(o)) return; if (skinned(o)) out.push(o); for (const c of o.children) walk(c); }; walk(view.base.root); return out; };
  // a piece's meshes as one: its points as the files have them (p), in the space all files share (q), which way they face
  // there (n), the bones each hangs on, its limb (l), the triangles (index), what lies in one place (twin), and each mesh's
  // own matrix and last point (bind). every: one point in so many
  function points(list, every = 1) {
    const key = flat(list[0].geometry), had = every === 1 && read.get(key);
    if (had && had.of.length === list.length && list.every((o, i) => flat(o.geometry) === had.of[i])) return had;
    const count = list.map(o => Math.ceil(flat(o.geometry).count / every)), n = count.reduce((a, b) => a + b, 0), all = list.map(o => o.geometry.userData?.sgAll || o.geometry.index?.array), faces = list.every((o, i) => facing(o.geometry) && all[i]);
    const r = {of: list.map(o => flat(o.geometry)), p: new Float32Array(n * 3), q: new Float32Array(n * 3), si: new Uint16Array(n * 4), sw: new Float32Array(n * 4), n: list.every(o => facing(o.geometry)) ? new Float32Array(n * 3) : null, l: new Float32Array(n * 3), arm: new Int8Array(n), bind: [], index: faces && every === 1 ? new Uint32Array(all.reduce((k, x) => k + x.length, 0)) : null};
    let i = 0, first = 0, t = 0;
    list.forEach((o, h) => {
      const g = o.geometry, a = r.of[h], N = facing(g), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), of = limbs(o.skeleton.bones), e = o.bindMatrix.elements, start = i;
      for (let k = 0; k < a.count; i++, k += every) {
        v.set(a.getX(k), a.getY(k), a.getZ(k)).toArray(r.p, i * 3);
        v.applyMatrix4(o.bindMatrix).toArray(r.q, i * 3);
        if (r.n) v.set(N.getX(k), N.getY(k), N.getZ(k)).transformDirection(o.bindMatrix).toArray(r.n, i * 3);
        const w = [W.getX(k), W.getY(k), W.getZ(k), W.getW(k)], b = [I.getX(k), I.getY(k), I.getZ(k), I.getW(k)], sum = w[0] + w[1] + w[2] + w[3] || 1;
        let up = 0, low = 0;
        for (let c = 0; c < 4; c++) {
          const y = r.sw[i * 4 + c] = w[c] / sum, x = y && of[b[c]];
          r.si[i * 4 + c] = first + b[c];
          if (!x || x.limb < 0) continue;
          r.l[i * 3 + x.limb] += y * WRAP.limb;
          if (!x.limb) { const side = x.left ? y : -y; if (x.low) low += side; else up += side; }
        }
        r.arm[i] = Math.abs(low) > 0.5 ? 2 * Math.sign(low) : Math.abs(up + low) > 0.85 ? Math.sign(up) : Math.abs(up + low) > 0.1 ? 3 : 0;
      }
      if (r.index) for (const k of all[h]) r.index[t++] = start + k;
      r.bind.push([e.every((x, j) => Math.abs(x - (j % 5 ? 0 : 1)) < 1e-9) ? null : e.slice(), i]);
      first += o.skeleton.bones.length;
    });
    if (every === 1) { r.twin = twins(r); read.set(key, r); }
    return r;
  }
  // the body as it was first read: its finer files are the same skin
  function skin() {
    const base = view.base;
    if (!base) return null;
    if (body?.base === base) return body.cells ? body : null;
    const list = bare();
    // (somebody whose clothes were looked at before they came: ahead())
    if (coming && coming.r && list.length === coming.r.of.length && list.every((o, i) => flat(o.geometry) === coming.r.of[i])) {
      body = coming; coming = null; body.base = base; body.rig = rigOf(list);
      ways = {word: null, skin: null};
      return body;
    }
    body = bodyOf(list, base);
    ways = {word: null, skin: null};
    return body.cells ? body : null;
  }
  function bodyOf(list, base) {
    const r = list.length ? points(list, Math.max(1, Math.round(list.reduce((n, o) => n + flat(o.geometry).count, 0) / SKIN))) : null;
    return {base, r, rig: r && rigOf(list), cells: r?.q.length ? {...cells(r.q), n: r.n, l: r.l, index: r.index, one: r.twin?.at} : null, patches: null};
  }
  // somebody is on the way (root: their body, not on the stage yet) and these pieces with them: all of it is looked at before they come
  let coming = null;
  async function ahead(root, pieces, yieldFn = async () => {}) {
    const list = []; root.traverse(o => { if (skinned(o)) list.push(o); });
    if (!list.length) return;
    const mine = coming = bodyOf(list, null);
    if (mine.cells) await Promise.all(pieces.map(x => settle(mine, meshes(x), yieldFn)));
  }
  // one piece (its meshes) on that body: beside the page where that can be, else a slice at a time
  async function settle(mine, list, yieldFn) {
    if (!list.length) return;
    const r = points(list), now = () => body === mine || coming === mine;
    if (fits.get(r)?.body === mine) return;
    if (away?.on) try {
      const {q, n, l, index} = r, first = !mine.asked;
      mine.asked = true;
      const x = await away.run('wrap', {body: {key: away.keyOf(mine), data: () => ({cells: mine.cells})}, piece: {q, n, l, index, first}}, ['body']);
      if (x.patches) { mine.patches ||= x.patches; delete x.patches; }
      x.body = mine;
      if (now()) fits.set(r, x);
      return;
    } catch { /* on the page, then */ }
    await yieldFn();
    if (!mine.patches?.round) { mine.patches = patches(mine.cells); await yieldFn(); }                     // (all of it once for a body)
    for (const f = fit(r, mine); now() && !f.next().done;) await yieldFn();
  }
  // the bones of these meshes, one after the other, and where they stand
  const rigOf = list => ({bones: list.flatMap(o => o.skeleton.bones), inv: list.flatMap(o => o.skeleton.boneInverses.map(x => x.clone()))});
  const matrices = ({bones, inv}, from = null) => { const out = new Float32Array(bones.length * 16); bones.forEach((b, i) => { m.multiplyMatrices(b.matrixWorld, inv[i]); if (from) m.premultiply(from); m.toArray(out, i * 16); }); return out; };
  function putBack(g) {
    const k = kept.get(g);
    if (!k) return;
    kept.delete(g);
    if (k.now) { delete g.userData.sgFlat; if (g.getAttribute('position') === k.now) g.setAttribute('position', k.was); }
    if (k.face) { delete g.userData.sgFace; if (g.getAttribute('normal') === k.face) g.setAttribute('normal', k.faced); }
  }
  function clear() { for (const g of [...kept.keys()]) putBack(g); }
  // which skin a piece lies on, a slice at a time
  function* fit(r, mine = body) {
    const x = yield* fitting(mine, r);
    x.body = mine;
    fits.set(r, x);
    return x;
  }
  function near(r) { const had = fits.get(r); if (had?.body === body) return had; const f = fit(r); let x; do x = f.next(); while (!x.done); return x.value; }
  async function prepare(root, yieldFn = async () => {}) {
    const s = skin();
    if (s) await settle(s, meshes(root), yieldFn);
  }
  // the bones as the files have them, without a pose (A) and with this one (B): each of the rigs' matrices
  function both(pose, rigs) {
    // (as seen from the person, not from the room: high heels lift them, and what was read before that and after it is compared)
    const base = view.base, {stance, heel} = base; let home = null;
    const stand = p => { view.setPose(p, false); base.root.updateMatrixWorld(true); home ||= base.root.matrixWorld.clone().invert(); return rigs.map(rig => matrices(rig, home)); };
    base.stance = null; base.heel = 0;
    try { return [stand(null), stand(pose)]; } finally { base.stance = stance; base.heel = heel; view.setPose(pose, false); base.root.updateMatrixWorld(true); }
  }
  // answers how many pieces were laid (the body itself, whose light turns with its shape, is one of them)
  function lay(pose, word = '', moving = false) {
    const t = performance.now(), base = view.base, todo = [], now = new Set();
    if (!base) return 0;
    if (!pose || !skin()) { clear(); view.setPose(pose || null, false); hideOut(''); return 0; }
    const ask = (list, own) => {
      if (!list.length) return;
      for (const o of list) now.add(o.geometry);
      if (word && list.every(o => kept.get(o.geometry)?.word === word)) return;
      const had = done.get(flat(list[0].geometry));
      if (word && had?.word === word && had.body === body && had.parts.length === list.length) { list.forEach((o, i) => put(o.geometry, had.parts[i], word)); return; }                 // (it had this shape already)
      todo.push({list, own});
    };
    for (const s of view.slots.values()) if (s.bound && s.root.visible) ask(meshes(s.root), false);
    const skins = bare();
    for (const o of skins) if (o.userData.sgOld) now.add(o.geometry);                       // (fading out behind its finer files: it stays as it is)
    ask(skins.filter(o => !o.userData.sgOld), true);
    for (const g of [...kept.keys()]) if (!now.has(g)) putBack(g);
    const known = !!word && ways.word === word;
    if (!todo.length && known) { if (base.pose !== pose) view.setPose(pose, false); if (!moving) hideOut(word); return 0; }
    const [A, B] = both(pose, [...(known ? [] : [body.rig]), ...todo.map(x => rigOf(x.list))]), at = known ? 0 : 1;
    if (!known) {
      const {r} = body, way = moves(r, A[0], B[0]), whole = r.index && r.n;
      ways = {word: word || null, skin: {way, even: evened(way, body.patches ||= patches(body.cells)), ...(whole ? {at: moves(r, null, A[0]), face: turned(r, way, r.index, A[0], null, null, new Float32Array(way.length))} : {})}};
    }
    todo.forEach(({list, own}, i) => {
      const r = points(list), x = A[at + i], y = B[at + i], key = flat(list[0].geometry), size = r.q.length, old = done.get(key), light = r.index && r.n;
      const parts = old?.parts.length === list.length ? old.parts : list.map((o, h) => { const n = r.of[h].count * 3, fresh = () => new THREE.BufferAttribute(new Float32Array(n), 3); return {was: r.of[h], faced: facing(o.geometry), now: own ? null : fresh(), face: light ? fresh() : null}; });
      let all, at3 = null;
      if (own) all = moves(r, x, y); else { all = new Float32Array(size); at3 = new Float32Array(size); laid(r, near(r), ways.skin, x, y, r.bind, at3, all); }
      const face = light && turned(r, all, r.index, x, y, r.bind, new Float32Array(size));
      let k = 0;
      parts.forEach((q, h) => { const end = r.bind[h][1] * 3; if (q.now) { q.now.array.set(at3.subarray(k, end)); q.now.needsUpdate = true; } if (q.face) { q.face.array.set(face.subarray(k, end)); q.face.needsUpdate = true; } k = end; put(list[h].geometry, q, word); });
      done.set(key, {word, body, parts});
    });
    if (!moving) hideOut(word);
    me.ms = performance.now() - t;
    return todo.length;
  }
  // skin that the files have under a piece and that comes out of it as the body stands now isn't drawn: in the bend of an arm
  // that hangs down a heavy body's did (comesOut(), viewer3d.js cull()). Not under cloth one can see through
  const FIRST = [0, 3, 4, 0, 1, 0, 0, 0, 2];                                                 // (of what two pieces say of a point: what comes out of one, lies under one, or under its rim, is not free)
  const standing = ({stance, heel}) => (!stance ? '' : [heel || 0, ...Object.entries(stance.bones || {}).map(([n, x]) => [n, ...[...(x?.r || []), ...(x?.t || [])].map(y => Math.round(y * 1e4))].join())].join(';'));
  const sheer = o => [].concat(o.material || []).some(x => x && (x.transparent || x.alphaTest > 0 || x.opacity < 1));
  function hideOut(word) {
    const base = view.base, skins = bare().filter(o => !o.userData.sgOld), r = body?.base === base ? body.r : null;
    let all = null, there = null, bones = null, k = 0, changed = false;
    const faceOf = (i, into) => {
      let x = 0, y = 0, z = 0;
      const a = r.n[i * 3], b = r.n[i * 3 + 1], c = r.n[i * 3 + 2];
      for (let j = i * 4; j < i * 4 + 4; j++) { const w = r.sw[j], e = r.si[j] * 16; if (w) { x += w * (bones[e] * a + bones[e + 4] * b + bones[e + 8] * c); y += w * (bones[e + 1] * a + bones[e + 5] * b + bones[e + 9] * c); z += w * (bones[e + 2] * a + bones[e + 6] * b + bones[e + 10] * c); } }
      const long = Math.hypot(x, y, z) || 1;
      into[0] = x / long; into[1] = y / long; into[2] = z / long;
    };
    if (base.pose && r?.index && skins.length === r.of.length && skins.every((o, i) => flat(o.geometry).count === r.of[i].count)) {
      const now = `${word}|${standing(base)}`;
      for (const s of view.slots.values()) {
        const list = s.bound && s.root.visible ? meshes(s.root) : [], had = list.length && !list.some(sheer) && done.get(flat(list[0].geometry));
        if (!had) continue;
        const g = points(list), {under} = near(g);
        if (!under) continue;
        if (!word || had.now !== now) {
          if (!there) { base.root.updateMatrixWorld(true); bones = matrices(body.rig); there = moves(r, null, bones); }
          const q = new Float32Array(g.q.length);
          let i = 0;
          for (const o of list) { const a = o.geometry.getAttribute('position'); for (let j = 0; j < a.count; j++, i += 3) v.fromBufferAttribute(a, j).applyMatrix4(o.bindMatrix).toArray(q, i); }
          had.now = now; had.out = new Uint8Array(r.q.length / 3);
          const cloth = moves({q, si: g.si, sw: g.sw}, null, matrices(rigOf(list)));
          comesOut(under, cloth, there, g.index, had.out, faceOf);
          if (under.edge) islands(had.out, under.edge, r.index, r.twin.at);
          if (under.rim) comesOut(under.rim, cloth, there, g.index, had.out, faceOf, true);
        }
        if (all) had.out.forEach((x, i) => { if (FIRST[x] > FIRST[all[i]]) all[i] = x; }); else all = had.out.slice();
      }
    }
    for (const o of skins) {
      const n = flat(o.geometry).count, part = all?.subarray(k, k + n), out = part?.includes(2) || part?.includes(4) ? part.slice() : null, was = o.userData.sgOut || null;
      k += n;
      if (was === out || (was && out && was.every((x, i) => x === out[i]))) continue;
      o.userData.sgOut = out; changed = true;
    }
    if (changed) view.cull(false);
  }
  function put(g, x, word) {
    kept.set(g, {...x, word});
    if (x.now) { g.userData.sgFlat = x.was; if (g.getAttribute('position') !== x.now) g.setAttribute('position', x.now); }
    if (x.face) { g.userData.sgFace = x.faced; if (g.getAttribute('normal') !== x.face) g.setAttribute('normal', x.face); }
  }
  // how far the arms have to hang out for this body's sides, as the bones stand now: [[the upper arm's name, the forearm's,
  // out, back in], ...] in radians round the axis that points to the front; nothing when it needs no more room than a plain body
  function room() {
    const base = view.base, pose = base?.pose;
    if (!pose || !skin()) return [];
    const {r, rig} = body, back = new THREE.Matrix4();
    const stand = p => {
      view.setPose(p, false); base.root.updateMatrixWorld(true); back.copy(base.root.matrixWorld).invert();
      const joint = n => v.setFromMatrixPosition(base.bones.get(n).matrixWorld).applyMatrix4(back).toArray(), out = {arms: {1: {at: [], low: []}, '-1': {at: [], low: []}}, side: [], joints: {1: ['SKEL_L_UpperArm', 'SKEL_L_Forearm'].map(joint), '-1': ['SKEL_R_UpperArm', 'SKEL_R_Forearm'].map(joint)}};
      const at = moves(r, null, matrices(rig));
      for (let i = 0; i < r.arm.length; i++) {
        const k = r.arm[i], a = i * 3;
        if (k === 3) continue;
        v.fromArray(at, a).applyMatrix4(back);
        if (!k) { out.side.push(v.x, v.y, v.z); continue; }
        const s = Math.sign(k), x = out.arms[s];
        if (Math.abs(k) === 2 || v.y < out.joints[s][1][1] + ARMS.up) { x.at.push(v.x, v.y, v.z); x.low.push(Math.abs(k) === 2 ? 1 : 0); }
      }
      return out;
    };
    if (['L', 'R'].some(s => !base.bones.get(`SKEL_${s}_UpperArm`) || !base.bones.get(`SKEL_${s}_Forearm`))) return [];
    let plain, own;
    try { plain = stand(null); } finally { own = stand(pose); }
    return [1, -1].flatMap(s => {
      const J = own.joints[s], sign = Math.sign(J[0][0]) || s, before = gapOf(plain.arms[s], wall(plain.side, sign), {joint: plain.joints[s][0], elbow: plain.joints[s][1], sign});
      const x = own.arms[s].low.length && armsOut(own.arms[s], own.side, {joint: J[0], elbow: J[1], sign}, Math.min(before, ARMS.room));
      return x ? [[s > 0 ? 'SKEL_L_UpperArm' : 'SKEL_R_UpperArm', s > 0 ? 'SKEL_L_Forearm' : 'SKEL_R_Forearm', x[0] * sign, x[1] * sign]] : [];
    });
  }
  // how far the skin near these points goes in the shape laid last (points and answer: three numbers each, in the space the
  // files share); null when nothing is laid. near: what this gave before for the same points
  function way(q, near = null) {
    if (!ways.skin || !body?.cells) return null;
    const f = near?.body === body ? near : Object.assign(nearSkin(body.cells, q, {most: 4}), {body}), n = q.length / 3, out = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) for (let k = j * f.most; f.go[j] && k < j * f.most + f.most; k++) for (let a = 0; a < 3; a++) out[j * 3 + a] += f.go[j] * f.w[k] * ways.skin.way[f.to[k] * 3 + a];
    return {way: out, near: f};
  }
  return me;
}
