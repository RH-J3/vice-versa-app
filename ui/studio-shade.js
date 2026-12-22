// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): Vice Studio's CAR SHADE, how open each spot in and
// around a car is to the room's light.
//
// WHY. The room's big lamps (soft boxes, ceiling strips) are area lights, and area lights in three.js throw no shadow.
// So they would light the cabin straight through the roof, and the wheel arches and the space under the car. In a real
// car the roof, doors and body block most of that light.
//
// HOW. Once per car, the space around it is cut into small boxes (about 8 cm). From the middle of each box a fixed set
// of rays is cast in every direction (more weight upwards, where the room's lamps are) against the car's own triangles
// (in workers, several at once: studio-shade-worker.js; on the page with three-mesh-bvh where there are none), and the share that gets out is kept:
// 1 in the open, low in the cabin, under the car and deep in the arches. A box that sits inside a solid part (most of
// its rays meet the back of a face) takes the value of the boxes around it. The result is one small 3D picture
// (one byte a box). The materials read it where each pixel is, a little way out along the surface, and dim the light
// they take by it. Costs one picture read a pixel. The bake runs off the page, so the page never waits for it, and is
// kept per car in the browser, so a car seen before has its shade at once (?shadework=0: on the page).
// Glass, lamps and see-through pieces are left out of the bake: light comes in through a window as it does in life.
import * as THREE from 'three/webgpu';
import {MeshBVH} from 'three-mesh-bvh';

const kept = new Map();           // car fingerprint -> {data, dims, min, size, cell}
let workersOk = null;             // false once the page's rules refused a worker: not tried again this visit

// KEPT BETWEEN VISITS. A car's shade is stored in the browser (IndexedDB, about 30 KB a car), so a car seen before
// gets its shade at once, also after the page or the app was opened again
const DB = 'vv-studio-shade', STORE = 'shade', V = 'w1|';
let dbP = null;
function db() {
  dbP ||= new Promise(res => {
    try {
      const q = indexedDB.open(DB, 1);
      q.onupgradeneeded = () => q.result.createObjectStore(STORE);
      q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null);
    } catch { res(null); }
  });
  return dbP;
}
async function stored(key) {
  const d = await db();
  if (!d) return null;
  return new Promise(res => {
    try { const q = d.transaction(STORE).objectStore(STORE).get(V + key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch { res(null); }
  });
}
async function store(key, got) {
  const d = await db();
  if (!d) return;
  try { d.transaction(STORE, 'readwrite').objectStore(STORE).put({data: got.data, dims: got.dims, min: got.min.toArray(), size: got.size.toArray(), cell: got.cell, cells: got.cells, rays: got.rays}, V + key); } catch { /* full or private: kept for this visit only */ }
}

// THE RAYS IN WORKERS (studio-shade-worker.js): the boxes are cut into bands along the car, one band a worker, all at
// once. A promise of {open, back} for every box, or null when stale() says the car was swapped meanwhile
function castInWorkers(tri, box, c, nx, ny, nz, dirs, far, stale) {
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1, nz));
  const flat = new Float32Array(dirs.length * 4);
  dirs.forEach(({d, w}, i) => flat.set([d.x, d.y, d.z, w], i * 4));
  const open = new Float32Array(nx * ny * nz), back = new Uint8Array(nx * ny * nz), workers = [];
  return new Promise((res, rej) => {
    let left = n, done = false;
    const end = v => { if (done) return; done = true; clearInterval(watch); for (const w of workers) w.terminate(); v instanceof Error ? rej(v) : res(v); };
    const watch = setInterval(() => { if (stale()) end(null); }, 100);
    for (let k = 0; k < n; k++) {
      const z0 = Math.floor(nz * k / n), z1 = Math.floor(nz * (k + 1) / n);
      let w;
      try { w = new Worker(new URL('./studio-shade-worker.js', import.meta.url), {type: 'module'}); } catch (e) { end(e); return; }
      workers.push(w);
      w.onerror = e => end(new Error(e.message || 'shade worker failed'));
      w.onmessage = ({data: r}) => {
        if (r.error) { end(new Error(r.error)); return; }
        open.set(r.open, r.z0 * nx * ny); back.set(r.back, r.z0 * nx * ny);
        if (!--left) end({open, back});
      };
      w.postMessage({tri, min: [box.min.x, box.min.y, box.min.z], c, nx, ny, nz, z0, z1, dirs: flat, far});
    }
  });
}

// a fixed spread of directions over the whole sphere (a Fibonacci spiral), each with its weight
function directions(n) {
  const out = [], g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = g * i;
    out.push({d: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), w: 0.3 + Math.max(0, y)});
  }
  return out;
}

// the car's solid triangles in the car's own space; skip(material) leaves a material's triangles out
function triangles(root, skip) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), parts = [];
  let total = 0;
  root.traverse(o => {
    // the game's cars come skinned (doors, bonnet and wheels hang on bones): each corner is put where its bones hold it
    if (!o.isMesh || !o.visible || o.isInstancedMesh) return;
    const g = o.geometry, p = g.attributes.position;
    if (!p) return;
    const mats = [].concat(o.material), idx = g.index, all = idx ? idx.count : p.count;
    const groups = (Array.isArray(o.material) && g.groups.length ? g.groups : [{start: 0, count: all, materialIndex: 0}]).filter(gr => !skip(mats[gr.materialIndex] || mats[0]));
    if (!groups.length) return;
    if (o.isSkinnedMesh) o.skeleton?.update();
    m.multiplyMatrices(inv, o.matrixWorld);
    const at = new Float32Array(p.count * 3), e = m.elements, plain = !o.isSkinnedMesh && !g.morphAttributes?.position;
    for (let i = 0; i < p.count; i++) {
      if (plain) {
        // the plain case without a Vector3 per corner: a car has a million of them
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
        at[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; at[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; at[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      } else { o.getVertexPosition(i, v).applyMatrix4(m); at[i * 3] = v.x; at[i * 3 + 1] = v.y; at[i * 3 + 2] = v.z; }
    }
    for (const gr of groups) {
      const end = Math.min(all, gr.start + gr.count), n = Math.max(0, Math.floor((end - gr.start) / 3)) * 3;
      if (n) { parts.push({at, idx, s: gr.start, n}); total += n; }
    }
  });
  const out = new Float32Array(total * 3);
  let w = 0;
  for (const {at, idx, s, n} of parts) for (let i = s; i < s + n; i++) {
    const j = (idx ? idx.getX(i) : i) * 3;
    out[w++] = at[j]; out[w++] = at[j + 1]; out[w++] = at[j + 2];
  }
  return out;
}

// a quick fingerprint of the triangles (count and a few sums), so the same car is baked once a visit
function printOf(t) {
  let h = t.length;
  for (let i = 0; i < t.length; i += 97) h = (Math.imul(h, 31) + Math.round(t[i] * 1000)) | 0;
  return String(h);
}

// bake(root, {skip, cell, rays, budget, stale}): a promise of {tex, min, size, cell, ms, cells, rays} or null when
// stale() says the car was swapped meanwhile. budget: milliseconds of work per slice
// the boxes around the car for a box size c: their count each way and where they start
function gridOf(tri, cell) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < tri.length; i += 3) {
    const x = tri[i], y = tri[i + 1], z = tri[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).expandByScalar(cell * 1.5), size = box.getSize(new THREE.Vector3());
  // at most about 32 000 boxes: a long car gets slightly bigger ones
  let c = cell;
  while (Math.ceil(size.x / c) * Math.ceil(size.y / c) * Math.ceil(size.z / c) > 32000) c *= 1.1;
  return {box, c, nx: Math.ceil(size.x / c), ny: Math.ceil(size.y / c), nz: Math.ceil(size.z / c), far: size.length() * 1.5};
}

// the share of each box's rays that gets out, and whether the box is inside a solid part. On the page, in short slices
// between frames, with the general-purpose tree (three-mesh-bvh: on the page it was quicker than the workers' own)
async function castOnPage({box, c, nx, ny, nz, far}, rays, bvh, budget, stale) {
  const dirs = directions(rays), wsum = dirs.reduce((s, x) => s + x.w, 0), n = nx * ny * nz;
  const open = new Float32Array(n), inside = new Uint8Array(n), ray = new THREE.Ray();
  let slice = performance.now();
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    const ox = box.min.x + (x + 0.5) * c, oy = box.min.y + (y + 0.5) * c, oz = box.min.z + (z + 0.5) * c;
    let out = 0, back = 0;
    for (const {d, w} of dirs) {
      ray.origin.set(ox, oy, oz); ray.direction.copy(d);
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, far);
      if (!hit) out += w; else if (hit.face && hit.face.normal.dot(d) > 0) back++;
    }
    open[i] = out / wsum;
    inside[i] = back > rays * 0.45 ? 1 : 0;
    if (performance.now() - slice > budget) {
      await new Promise(r => setTimeout(r, 0));
      if (stale()) return null;
      slice = performance.now();
    }
  }
  return {open, inside};
}

// the boxes inside solid parts take the average of their open neighbours, a few rounds outwards; then one byte a box
function finish({open, inside}, {box, c, nx, ny, nz}, rays) {
  const n = nx * ny * nz;
  for (let round = 0; round < 4; round++) {
    let left = 0;
    for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
      if (!inside[i]) continue;
      let s = 0, k = 0;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const X = x + dx, Y = y + dy, Z = z + dz;
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const j = X + nx * (Y + ny * Z);
        if (inside[j] !== 1) { s += open[j]; k++; }
      }
      if (k) { open[i] = s / k; inside[i] = 2; } else left++;
    }
    for (let i = 0; i < n; i++) if (inside[i] === 2) inside[i] = 0;
    if (!left) break;
  }
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) data[i] = Math.round(Math.min(1, Math.max(0, open[i])) * 255);
  return {data, dims: [nx, ny, nz], min: box.min.clone(), size: new THREE.Vector3(nx * c, ny * c, nz * c), cell: c, cells: n, rays: n * rays};
}

function textureOf(got) {
  const tex = new THREE.Data3DTexture(got.data, ...got.dims);
  tex.format = THREE.RedFormat; tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// bake(root, {skip, cell, rays, budget, stale, work, keep, early}): a promise of {tex, min, size, cell, ms, cells, rays,
// from} or null when stale() says the car was swapped meanwhile. budget: milliseconds of work per slice.
// work: the fast way (workers where the page may start them, else on the page with a rough shade first);
// keep: stored in the browser between visits. early(rough): the rough shade, given while the full one is made
export async function bakeShade(root, {skip = () => false, cell = 0.08, rays = 32, budget = 8, stale = () => false, work = true, keep = true, early = null} = {}) {
  const t0 = performance.now();
  const tri = triangles(root, skip);
  if (tri.length < 9) return null;
  const key = printOf(tri) + '|' + cell + '|' + rays;
  let got = kept.get(key), from = got ? 'visit' : 'kept';
  if (!got && keep) {
    const was = await stored(key);
    if (was) { got = {...was, min: new THREE.Vector3().fromArray(was.min), size: new THREE.Vector3().fromArray(was.size)}; kept.set(key, got); }
    if (stale()) return null;
  }
  if (!got) {
    const G = gridOf(tri, cell);
    let res = null;
    if (work && typeof Worker !== 'undefined' && workersOk !== false) {
      // several at once off the page, where the app's page rules allow it (else they fail at once and the page does it)
      try {
        const r = await castInWorkers(tri, G.box, G.c, G.nx, G.ny, G.nz, directions(rays), G.far, stale);
        if (r === null) return null;
        const inside = new Uint8Array(r.back.length);
        for (let i = 0; i < inside.length; i++) inside[i] = r.back[i] > rays * 0.45 ? 1 : 0;
        res = {open: r.open, inside}; from = 'workers'; workersOk = true;
      } catch (e) { workersOk = false; console.info('Vice Studio: car shade on the page (no workers here):', e?.message || e); }
    }
    if (!res) {
      // on the page, in short slices between frames. With work, a ROUGH SHADE FIRST: boxes twice the size and half the
      // rays (a sixteenth of the work), shown at once, so the car looks finished while the full one is made
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(tri, 3));
      const bvh = new MeshBVH(g), tb = performance.now();
      if (work && early) {
        const R = gridOf(tri, cell * 2), rr = await castOnPage(R, Math.max(8, rays >> 1), bvh, budget, stale);
        if (!rr) { g.dispose(); return null; }
        const rough = finish(rr, R, Math.max(8, rays >> 1));
        early({tex: textureOf(rough), min: rough.min, size: rough.size, cell: rough.cell, ms: Math.round(performance.now() - tb)});
      }
      res = await castOnPage(G, rays, bvh, budget, stale);
      g.dispose();
      if (!res) return null;
      from = 'page';
    }
    got = finish(res, G, rays);
    kept.set(key, got);
    if (keep) store(key, got);
  }
  return {tex: textureOf(got), min: got.min, size: got.size, cell: got.cell, cells: got.cells, rays: got.rays, from, ms: Math.round(performance.now() - t0)};
}
