// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): Lucia's eyebrows. The files paint them on the skin as short dark stubble, which the game covers
// with hairs of their own; the files leave those out, so her brows were a grey smudge. Here they are grown again:
// - WHERE: over the painted stubble, as thick as it is dark, so the shape is the one the game draws.
// - WHICH WAY: up from the inner end, then out along the brow; the upper hairs lean down and the lower ones up, so they meet
//   along its middle, as brow hair grows.
// - ON THE SKIN: each hair starts in the skin, stands off it a little and lies down again.
// They come out as strands like every other hair (drawn as such, posed with the head). Everything
// here is in metres in the space the files share. three.js comes in as an argument.
export const BROW = Object.freeze({x: [0.008, 0.064], y: [0.6, 0.64], hairs: 480, points: 6, long: [0.0054, 0.0080, 0.0050], wide: 0.000095, colour: [0.0195, 0.0123, 0.0083]});
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// evenly spread, the same every time: brows must not change from one visit to the next
const dice = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

// the skin of the brows: its triangles, looked up by where they are seen from the front. Answers {at(x, y): {p, n, u, v} or null, map}
function skinOf(THREE, root, isSkin) {
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), p = new THREE.Vector3(), tri = [], C = 0.004, cells = new Map();
  let map = null;
  root.traverse(o => {
    const mat = [].concat(o.material || []).find(x => isSkin(x) && x.map), g = o.geometry, pos = g?.getAttribute?.('position'), uv = g?.getAttribute?.('uv'), ix = g?.index;
    if (!o.isSkinnedMesh || !mat || !pos || !uv || !ix) return;
    m.multiplyMatrices(back, o.matrixWorld).multiply(o.bindMatrix);
    const at = new Map(), get = i => { let a = at.get(i); if (!a) { p.fromBufferAttribute(pos, i).applyMatrix4(m); at.set(i, a = [p.x, p.y, p.z, uv.getX(i), uv.getY(i)]); } return a; };
    const near = i => { const x = pos.getX(i), y = pos.getY(i); return Math.abs(x) < BROW.x[1] + 0.012 && y > BROW.y[0] - 0.012 && y < BROW.y[1] + 0.012; };
    for (let t = 0; t < ix.count; t += 3) {
      const i = ix.getX(t), j = ix.getX(t + 1), k = ix.getX(t + 2);
      if (!near(i) && !near(j) && !near(k)) continue;
      const a = get(i), b = get(j), c = get(k);
      if (Math.min(a[2], b[2], c[2]) < 0.06) continue;                                // (the back of the head)
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (nz <= 1e-10) continue;                                                      // (seen edge on, or the inside of a lid)
      const id = tri.push([a, b, c, nz]) - 1;
      for (let x = Math.floor(Math.min(a[0], b[0], c[0]) / C); x <= Math.floor(Math.max(a[0], b[0], c[0]) / C); x++) for (let y = Math.floor(Math.min(a[1], b[1], c[1]) / C); y <= Math.floor(Math.max(a[1], b[1], c[1]) / C); y++) { const key = `${x},${y}`; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(id); }
      map = mat.map;
    }
  });
  function at(x, y) {
    let best = null;
    for (const id of cells.get(`${Math.floor(x / C)},${Math.floor(y / C)}`) || []) {
      const [a, b, c, nz] = tri[id], v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / nz, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / nz, u = 1 - v - w;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
      const z = a[2] * u + b[2] * v + c[2] * w;
      if (best && z <= best.p[2]) continue;
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
      best = {p: [x, y, z], n: n.map(q => q / l), u: a[3] * u + b[3] * v + c[3] * w, v: a[4] * u + b[4] * v + c[4] * w};
    }
    return best;
  }
  return map ? {at, map} : null;
}
// the dots of a picture from (x, y) on, w x h of them, four numbers each
function dotsOf(map, x, y, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(map.image, x, y, w, h, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

// root: the character's own body. Answers the hairs as a line object, or null when the skin has no painted brows
export async function growBrows(THREE, root, isSkin, {dots = dotsOf, yieldFn = async () => {}} = {}) {
  const S = skinOf(THREE, root, isSkin), W = S?.map.image?.width, H = S?.map.image?.height;
  if (!W || !H) return null;
  const uv = s => [(s.u * S.map.repeat.x + S.map.offset.x) * W, (s.v * S.map.repeat.y + S.map.offset.y) * H], STEP = 0.0005, nx = Math.round((BROW.x[1] - BROW.x[0]) / STEP), ny = Math.round((BROW.y[1] - BROW.y[0]) / STEP), hairs = [];
  await yieldFn();
  for (const side of [-1, 1]) {
    // the skin round one brow, a look every half millimetre, and how dark the picture is there
    const spots = []; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = S.at(side * (BROW.x[0] + (i + 0.5) * STEP), BROW.y[0] + (j + 0.5) * STEP);
      if (s) { const [a, b] = uv(s); s.a = a; s.b = b; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
      spots.push(s);
    }
    x0 = Math.max(0, Math.floor(x0) - 4); y0 = Math.max(0, Math.floor(y0) - 4); x1 = Math.min(W, Math.ceil(x1) + 5); y1 = Math.min(H, Math.ceil(y1) + 5);
    const w = x1 - x0, h = y1 - y0;
    if (w < 8 || h < 8 || w > W / 2 || h > H / 2) return null;
    const px = dots(S.map, x0, y0, w, h), lum = new Float32Array(w * h), soft = new Float32Array(w * h), R = Math.max(2, Math.round(W / 340));
    for (let i = 0; i < lum.length; i++) lum[i] = px[i * 4] * 0.35 + px[i * 4 + 1] * 0.45 + px[i * 4 + 2] * 0.2;
    // (the stubble is dots: how thick it stands is their mean over a few)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (i * i + j * j > R * R + 1 || x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue; s += lum[(y + j) * w + x + i]; n++; } soft[y * w + x] = s / n; }
    const dark = spots.map(s => (s ? soft[Math.min(h - 1, Math.round(s.b - y0)) * w + Math.min(w - 1, Math.round(s.a - x0))] : 255)), row = (i, f) => { for (let j = 0; j < ny; j++) f(j, dark[j * nx + i]); };
    // against the skin over and under it, column by column: the brow is what is darker than both
    const thick = new Float32Array(nx * ny), mid = new Float32Array(nx), half = new Float32Array(nx), low = new Array(nx).fill(-1), high = new Array(nx).fill(-1);
    for (let i = 0; i < nx; i++) {
      const top = [], all = []; row(i, (j, d) => { if (spots[j * nx + i]) { all.push(d); if (j > ny * 0.62) top.push(d); } });
      if (top.length < 6) continue;
      const skin = top.sort((a, b) => a - b)[top.length >> 1];
      row(i, (j, d) => { if (spots[j * nx + i] && j > ny * 0.2) thick[j * nx + i] = smooth(0.09, 0.3, 1 - d / skin); });
      // (the lids are dark as well, lower down: only the topmost dark band counts)
      let hi = ny - 1; while (hi > 0 && thick[hi * nx + i] < 0.3) hi--;
      let lo = hi; while (lo > 0 && thick[lo * nx + i] >= 0.05) lo--;
      if (hi - lo >= 3) { low[i] = lo; high[i] = hi; }
    }
    // (one brow is one band: from its middle outwards for as long as it goes on, its edges as its neighbours have them)
    const near = (a, i) => { const l = []; for (let k = -7; k <= 7; k++) if (low[i + k] >= 0) l.push(a[i + k]); return l.sort((x, y) => x - y)[l.length >> 1]; };
    let c = 0; for (let i = 0; i < nx; i++) if (low[i] >= 0 && Math.abs(i / nx - 0.4) < Math.abs(c / nx - 0.4)) c = i;
    let from = c, to = c;
    const next = (i, d) => { for (let k = 1; k <= 4; k++) if (low[i + d * k] >= 0 && Math.abs(near(high, i + d * k) - near(high, i)) < 5) return i + d * k; return -1; };
    for (let i = c; i >= 0; i = next(i, -1)) from = i;
    for (let i = c; i >= 0; i = next(i, 1)) to = i;
    if ((to - from) * STEP < 0.02) return null;
    for (let i = 0; i < nx; i++) {
      const lo = i < from || i > to ? 1 : low[i] < 0 ? 1 : near(low, i) - 2, hi = i < from || i > to || low[i] < 0 ? 0 : near(high, i) + 1;
      let s = 0, m = 0; for (let j = 0; j < ny; j++) if (j < lo || j > hi) thick[j * nx + i] = 0; else { s += thick[j * nx + i]; m += thick[j * nx + i] * j; }
      if (s > 0) { mid[i] = m / s; half[i] = (hi - lo) / 2; } else if (i > from && i <= to) { mid[i] = mid[i - 1]; half[i] = half[i - 1]; }
    }
    const even = a => { const o = a.slice(); for (let i = from; i <= to; i++) { let s = 0, n = 0; for (let k = -5; k <= 5; k++) if (i + k >= from && i + k <= to) { s += a[i + k]; n++; } o[i] = s / n; } return o; }, line = even(even(mid)), tall = even(half);
    await yieldFn();
    // the hairs: spread over the brow, no two from one spot
    const rnd = dice(side > 0 ? 77123 : 41999), put = [], cell = new Map(), gap = 0.00042, spot = [];
    for (let i = from; i <= to; i++) for (let j = 0; j < ny; j++) if (thick[j * nx + i] > 0) spot.push([i, j]);
    for (let n = 0; n < BROW.hairs * 40 && put.length < BROW.hairs && spot.length; n++) {
      const [i, j] = spot[Math.floor(rnd() * spot.length)];
      if (rnd() > thick[j * nx + i]) continue;
      const X = BROW.x[0] + (i + rnd()) * STEP, y = BROW.y[0] + (j + rnd()) * STEP, a = Math.floor(X / gap), b = Math.floor(y / gap);
      let taken = false; for (let k = -1; k <= 1 && !taken; k++) for (let l = -1; l <= 1 && !taken; l++) for (const [u, v] of cell.get(`${a + k},${b + l}`) || []) if (Math.hypot(u - X, v - y) < gap) { taken = true; break; }
      if (taken) continue;
      const key = `${a},${b}`; if (!cell.has(key)) cell.set(key, []); cell.get(key).push([X, y]); put.push([X, y, i, j]);
    }
    for (const [X, y, i, j] of put) {
      const u = (i - from) / (to - from), v = Math.max(-1.2, Math.min(1.2, (j - line[i]) / Math.max(2, tall[i]))), k = Math.min(to - 3, Math.max(from + 3, i)), along = Math.atan2(line[k + 3] - line[k - 3], 6);
      // which way: up at the inner end, along the brow further out; towards its middle line from both sides
      let a = along + (1.12 * (1 - smooth(0.02, 0.42, u)) + 0.16) - v * (0.12 + 0.42 * smooth(0.1, 0.55, u)) + (rnd() - 0.5) * 0.3;
      const long = (u < 0.35 ? BROW.long[0] + (BROW.long[1] - BROW.long[0]) * smooth(0, 0.35, u) : BROW.long[1] + (BROW.long[2] - BROW.long[1]) * smooth(0.45, 1, u)) * (0.78 + 0.4 * rnd()), bend = (a - along) * 0.5, n = BROW.points, pts = [], off = 0.00034 + 0.0003 * rnd();
      let x = X, q = y, ok = true;
      for (let s = 0; s < n; s++) {
        const at = S.at(side * x, q);
        if (!at) { ok = s > 3; break; }
        const t = s / (n - 1), up = s ? off * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)) + 0.00008 : -0.0002;
        pts.push(at.p.map((c, d) => c + at.n[d] * up));
        // (a step as long on the skin as it should be: less across where the face turns away)
        const step = long / (n - 1), flat = Math.max(0.35, Math.hypot(at.n[2], at.n[1]));
        x += Math.cos(a) * step * flat; q += Math.sin(a) * step; a -= bend / (n - 1);
      }
      if (ok && pts.length > 3) hairs.push({pts, shade: 0.7 + 0.6 * rnd(), wide: 0.8 + 0.4 * rnd()});
    }
    await yieldFn();
  }
  if (hairs.length < 60) return null;
  const count = hairs.reduce((s, x) => s + x.pts.length, 0), P = new Float32Array(count * 3), C = new Float32Array(count * 4), I = [];
  let n = 0;
  for (const {pts, shade, wide} of hairs) pts.forEach((q, i) => {
    P.set(q, n * 3); C.set([...BROW.colour.map(c => c * shade), Math.min(1, BROW.wide * wide * (1 - 0.6 * smooth(0.4, 1, i / (pts.length - 1))) / 0.002)], n * 4);
    if (i) I.push(n - 1, n);
    n++;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setIndex(I);
  const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial()); o.name = 'brows_own'; o.userData = {slot: 'brows', width_in_colour_alpha_max_m: 0.002};
  const out = new THREE.Group(); out.add(o);
  return out;
}
