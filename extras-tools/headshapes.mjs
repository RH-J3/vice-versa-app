// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
//
// Reads the faces in the 3D files of the game's people and writes down what gen_morepeople.py (--shapes) needs of them:
//   places  where the same 160 places are on every face (millimetres). Hair made on one face is moved to another by them
//   sits    where the balls of its eyes belong, and how far its mouth has to go back. The files of the men have one man's eyes, at
//           one place, while the lids of a face are up to a centimetre from there: eyes stared or sank behind them. And the
//           bones that hold the teeth put some of them through the lips
//
//   node extras-tools/headshapes.mjs INDEX.json OUT.json [FOLDER]
//
// INDEX.json: the list of those files (<assets>/npc/index.json). FOLDER: where the parts read are kept for the next run; of each file only
// the head's points are asked for. Every head is one and the same mesh, only its points come in another order: they are put in the
// order of the player's own head by their place on the skin's picture.
import fs from 'node:fs';
import path from 'node:path';

const ASSETS = 'https://savegarage.dev/assets3d/', HERE = path.dirname(new URL(import.meta.url).pathname);
const HEAD = /cabdb7bff241a3ec|512d17003df0721d/, EYES = /8b77064d77daeedc|82d38ac5e3b9aa3d/, MOUTH = /d4688e960ba957d6|71d9c2337096a066/;
// picked one after the other among the points under hair, brows, beard and lashes, each where hair moved with the ones before it would
// still have been farthest off
const PLACES = {
  lucia: [
    5523, 3579, 7429, 1727, 8081, 3494, 2353, 2963, 7336, 7000, 2829, 1987, 1612, 5947, 8204, 3022, 2593, 2875, 2168, 1765,
    1430, 2666, 7473, 3326, 5657, 3460, 6868, 1967, 2398, 6134, 3230, 2932, 2653, 1846, 2222, 6230, 6332, 8103, 1678, 1903,
    2619, 3418, 6894, 7352, 3223, 2140, 2319, 2926, 2258, 7403, 2305, 5504, 7344, 2920, 1562, 2984, 1705, 2173, 7422, 2765,
    5531, 2864, 1860, 7347, 1854, 1952, 998, 3332, 3569, 2916, 7102, 6911, 5653, 2159, 3241, 1237, 1734, 3194, 2979, 1849,
    2678, 3227, 2852, 3411, 1697, 2250, 1572, 2670, 2313, 2300, 2869, 2658, 2442, 2323, 3483, 3220, 1297, 8090, 6188, 1621,
    3444, 2266, 3010, 1768, 7318, 1761, 2969, 2883, 6217, 857, 3423, 68, 2335, 6296, 2143, 2947, 2857, 2154, 1882, 3513,
    2924, 2682, 3246, 5789, 1688, 1143, 6237, 7435, 2437, 2280, 2845, 2418, 7363, 2176, 5546, 6980, 2961, 2728, 1947, 2955,
    3054, 2148, 2650, 3487, 1147, 2805, 2661, 3237, 2163, 6011, 2435, 3544, 2446, 1886, 6321, 2786, 1892, 5497, 1916, 2386],
  jason: [
    647, 6808, 1515, 98, 4071, 3007, 5225, 7139, 8034, 597, 1452, 5976, 1107, 5108, 3980, 830, 965, 2032, 4664, 446,
    5567, 3790, 2189, 3422, 2669, 6980, 523, 700, 344, 2018, 166, 1136, 4369, 3697, 881, 2171, 546, 4380, 6420, 2721,
    3199, 1297, 916, 2000, 1554, 1586, 370, 5336, 2181, 1173, 576, 800, 4193, 2514, 1994, 1503, 3252, 979, 2274, 1473,
    2020, 2024, 3189, 7034, 669, 2180, 6851, 5248, 3851, 475, 3785, 4205, 1946, 4719, 3907, 1984, 7259, 4254, 3988, 2134,
    2026, 6988, 852, 4425, 355, 382, 6595, 4042, 737, 3605, 3102, 784, 2872, 3183, 4737, 8395, 2635, 3648, 5337, 641,
    2279, 8359, 2806, 2488, 1148, 3159, 2035, 321, 2309, 4184, 5190, 4114, 2170, 2197, 2405, 4751, 1124, 7542, 2160, 6277,
    3572, 553, 4352, 2698, 2036, 2027, 6946, 3000, 4521, 5255, 8320, 1008, 2972, 4891, 2420, 4668, 4287, 336, 4120, 3186,
    3310, 2985, 3680, 5283, 4098, 2243, 1578, 6329, 514, 1015, 1457, 7109, 7009, 621, 251, 1054, 2544, 3657, 864, 2618],
};

// ---- reading
async function decoder() {
  const src = fs.readFileSync(path.join(HERE, '../ui/vendor/meshoptimizer/meshopt_decoder_reference.js'), 'utf8'), {MeshoptDecoder} = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  await MeshoptDecoder.ready;
  return MeshoptDecoder;
}
async function bytes(url, from, to) {
  let err;
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, to ? {headers: {Range: `bytes=${from}-${to - 1}`}} : {});
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { err = e; await new Promise(f => setTimeout(f, 1500 * (t + 1))); }
  }
  throw err;
}
const header = b => { const n = b.readUInt32LE(12); return {J: JSON.parse(b.subarray(20, 20 + n)), at: 20 + n + 8}; };
// the first node with a mesh of this name, by its own or a parent's
function find(J, name) {
  const up = new Map();
  J.nodes.forEach((n, k) => (n.children || []).forEach(c => up.set(c, k)));
  const own = k => { for (; k !== undefined; k = up.get(k)) if (name.test(J.nodes[k].name || '') || (J.nodes[k].mesh !== undefined && name.test(J.meshes[J.nodes[k].mesh].name || ''))) return true; return false; };
  const k = J.nodes.findIndex((n, i) => n.mesh !== undefined && own(i)), chain = [];
  if (k < 0) throw new Error('no such mesh');
  for (let q = k; q !== undefined; q = up.get(q)) chain.push(J.nodes[q]);
  return {prim: J.meshes[J.nodes[k].mesh].primitives[0], chain};
}
// one file: whole (a player's own) or its header and its head's points only, kept in the folder with nothing where the rest would be
async function part(url, file, whole) {
  if (file && fs.existsSync(file)) return fs.readFileSync(file);
  let b = await bytes(url, 0, whole ? 0 : 150000);
  if (!whole) {
    const need = 28 + b.readUInt32LE(12);
    if (b.length < need) b = Buffer.concat([b, await bytes(url, b.length, need)]);
    const {J, at} = header(b), {prim} = find(J, HEAD);
    for (const k of ['POSITION', 'TEXCOORD_0']) {
      const e = J.bufferViews[J.accessors[prim.attributes[k]].bufferView].extensions.EXT_meshopt_compression, o = at + (e.byteOffset || 0);
      if (o + e.byteLength <= b.length) continue;
      const got = await bytes(url, o, o + e.byteLength), all = Buffer.alloc(Math.max(b.length, o + e.byteLength));
      b.copy(all); got.copy(all, o); b = all;
    }
  }
  if (file) fs.writeFileSync(file, b);
  return b;
}
// what the bones of a file do to a point hung on them, as they stand in it: a joint's name -> twelve numbers (three columns, then the step),
// millimetres. inv: how the bones stood when the mesh was hung on them, by name; the same in all the files for the ones of the mouth
function stands(J, inv) {
  const up = new Map(), out = new Map();
  J.nodes.forEach((n, k) => (n.children || []).forEach(c => up.set(c, k)));
  J.nodes.forEach((n, k) => {
    if (!inv.has(n.name)) return;
    const I = inv.get(n.name), chain = [];
    for (let q = k; q !== undefined; q = up.get(q)) chain.push(J.nodes[q]);
    const at = p => { for (const x of chain) p = placed(x, p); return p; }, o = at([I[12], I[13], I[14]]);
    out.set(n.name, [0, 1, 2].flatMap(c => at([I[c * 4] + I[12], I[c * 4 + 1] + I[13], I[c * 4 + 2] + I[14]]).map((x, i) => x - o[i])).concat(o.map(x => x * 1000)));
  });
  return out;
}
const placed = ({translation: t = [0, 0, 0], scale: s = [1, 1, 1], rotation: [a, b, c, w] = [0, 0, 0, 1]}, p) => {
  const [x, y, z] = p.map((n, i) => n * s[i]), u = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
  return [x + w * u[0] + b * u[2] - c * u[1] + t[0], y + w * u[1] + c * u[0] - a * u[2] + t[1], z + w * u[2] + a * u[1] - b * u[0] + t[2]];
};
const KIND = {5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1]};
// a mesh's points in the space the files share (millimetres), their places on the picture and its triangles
function mesh(D, b, name, {triangles = false, hung = false} = {}) {
  const {J, at} = header(b), {prim, chain} = find(J, name);
  const acc = i => {
    const a = J.accessors[i], e = J.bufferViews[a.bufferView].extensions.EXT_meshopt_compression, raw = new Uint8Array(e.count * e.byteStride), [get, size, most] = KIND[a.componentType], N = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16}[a.type];
    D.decodeGltfBuffer(raw, e.count, e.byteStride, new Uint8Array(b.subarray(at + (e.byteOffset || 0), at + (e.byteOffset || 0) + e.byteLength)), e.mode, e.filter);
    const dv = new DataView(raw.buffer), out = new Float64Array(a.count * N);
    for (let v = 0; v < a.count; v++) for (let c = 0; c < N; c++) out[v * N + c] = dv[get](v * e.byteStride + (a.byteOffset || 0) + c * size, true) / (a.normalized ? most : 1);
    return out;
  };
  const P = acc(prim.attributes.POSITION);
  for (let v = 0; v < P.length; v += 3) {
    let p = [P[v], P[v + 1], P[v + 2]];
    for (const x of chain) p = placed(x, p);
    for (let i = 0; i < 3; i++) P[v + i] = p[i] * 1000;
  }
  const out = {P, UV: prim.attributes.TEXCOORD_0 === undefined ? null : acc(prim.attributes.TEXCOORD_0), I: triangles ? Uint32Array.from(acc(prim.indices)) : null};
  if (hung) {                                                                    // which bones each point hangs on, and those as they stood then
    const names = J.skins[0].joints.map(i => J.nodes[i].name), inv = acc(J.skins[0].inverseBindMatrices), on = acc(prim.attributes.JOINTS_0), w = acc(prim.attributes.WEIGHTS_0);
    Object.assign(out, {on: Array.from(on, i => names[i]), w, inv: new Map([...new Set(Array.from(on).filter((_, i) => w[i]))].map(i => [names[i], inv.subarray(i * 16, i * 16 + 16)]))});
  }
  return out;
}
// a head's points in the order of the player's own
function ordered(own, h) {
  const n = own.P.length / 3, cells = new Map(), out = new Float64Array(n * 3), F = 4096;
  for (let i = 0; i < h.P.length / 3; i++) { const k = `${Math.round(h.UV[i * 2] * F)},${Math.round(h.UV[i * 2 + 1] * F)}`; (cells.get(k) || cells.set(k, []).get(k)).push(i); }
  for (let i = 0; i < n; i++) {
    const u = own.UV[i * 2], v = own.UV[i * 2 + 1], a = Math.round(u * F), b = Math.round(v * F);
    let best = -1, d = Infinity;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (const j of cells.get(`${a + x},${b + y}`) || []) { const e = (h.UV[j * 2] - u) ** 2 + (h.UV[j * 2 + 1] - v) ** 2; if (e < d) { d = e; best = j; } }
    if (best < 0) throw new Error(`another head: no point at ${u.toFixed(4)}, ${v.toFixed(4)}`);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = h.P[best * 3 + c];
  }
  return out;
}

// ---- the eyes
// the unknowns of a few equations, by least squares
function solve(rows, k) {
  const A = Array.from({length: k}, () => new Float64Array(k + 1));
  for (const r of rows) for (let i = 0; i < k; i++) for (let j = 0; j <= k; j++) A[i][j] += r[i] * r[j];
  for (let i = 0; i < k; i++) {
    let m = i; for (let j = i + 1; j < k; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]];
    for (let j = 0; j < k; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let c = i; c <= k; c++) A[j][c] -= f * A[i][c]; }
  }
  return A.map((r, i) => r[k] / r[i]);
}
const away = (P, i, c) => Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]);
// the player's own balls, left one first: the middle, the radius and the points of the lids that lie on them
function balls(head, eyes) {
  return [1, -1].map(side => {
    const rows = [];
    for (let i = 0; i < eyes.length; i += 3) if (eyes[i] * side > 0) rows.push([2 * eyes[i], 2 * eyes[i + 1], 2 * eyes[i + 2], 1, eyes[i] ** 2 + eyes[i + 1] ** 2 + eyes[i + 2] ** 2]);
    const [x, y, z, d] = solve(rows, 4), c = [x, y, z], r = Math.sqrt(d + x * x + y * y + z * z), lids = [];
    for (let i = 0; i < head.length / 3; i++) if (Math.abs(away(head, i, c) - r) < 1 && head[i * 3 + 2] > z + 2 && Math.abs(head[i * 3 + 1] - y) < 10 && Math.abs(head[i * 3] - x) < 14) lids.push([i, away(head, i, c)]);
    return {c, r, lids};
  });
}
// where the same ball is behind another face's lids: as far from each of those points as from the player's own
function behind(P, {c, lids}) {
  const at = [...c];
  for (let t = 0; t < 40; t++) {
    const step = solve(lids.map(([i, r]) => { const d = away(P, i, at); return [(at[0] - P[i * 3]) / d, (at[1] - P[i * 3 + 1]) / d, (at[2] - P[i * 3 + 2]) / d, r - d]; }), 3);
    for (let k = 0; k < 3; k++) at[k] += step[k];
    if (Math.max(...step.map(Math.abs)) < 1e-6) break;
  }
  return at;
}

// ---- the mouth
// where its points are in a file, by the bones of that file
function hang(M, J) {
  const by = stands(J, M.inv), out = new Float64Array(M.P.length);
  for (let i = 0; i < M.P.length / 3; i++) for (let k = 0; k < 4; k++) {
    const w = M.w[i * 4 + k], m = w && by.get(M.on[i * 4 + k]);
    if (m) for (let c = 0; c < 3; c++) out[i * 3 + c] += w * (m[c] * M.P[i * 3] + m[3 + c] * M.P[i * 3 + 1] + m[6 + c] * M.P[i * 3 + 2] + m[9 + c]);
  }
  return out;
}
// how far forward a mesh is, looked at from the front: one number a square millimetre round the mouth (low: how low that reaches)
const W = 90, H = 76, X0 = -45;
function front(P, I, low, from) {
  const y0 = low - 12, Z = new Float64Array(W * H).fill(-1e9);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = P[a] - X0, ay = P[a + 1] - y0, bx = P[b] - X0, by = P[b + 1] - y0, cx = P[c] - X0, cy = P[c + 1] - y0, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (P[a + 2] < from || Math.abs(D) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.max(ax, bx, cx)); x++) {
      const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D, v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D;
      if (u >= 0 && v >= 0 && u + v <= 1) Z[y * W + x] = Math.max(Z[y * W + x], P[a + 2] + (P[b + 2] - P[a + 2]) * u + (P[c + 2] - P[a + 2]) * v);
    }
  }
  return Z;
}
// how far back the mouth has to go to be a millimetre behind the skin everywhere (0: it is already). The lips part along a line, where
// the skin goes in between them: at most two squares in a hundred may be nearer than that
function back(face, mouth) {
  const near = [];
  for (let i = 0; i < face.length; i++) if (face[i] > -1e8 && mouth[i] > -1e8) near.push(mouth[i] - face[i] + 1);
  near.sort((a, b) => b - a);
  return Math.max(0, near[Math.floor(near.length * 0.02)] ?? 0);
}

const [INDEX, OUT, FOLDER] = process.argv.slice(2);
if (!INDEX || !OUT) { console.log('node extras-tools/headshapes.mjs INDEX.json OUT.json [FOLDER]'); process.exit(2); }
const D = await decoder(), index = JSON.parse(fs.readFileSync(INDEX)), result = {places: {}, sits: {}}, one = x => Math.round(x * 100) / 100;
if (FOLDER) fs.mkdirSync(FOLDER, {recursive: true});
for (const who of ['lucia', 'jason']) {
  const file = id => (FOLDER ? path.join(FOLDER, `${who}__${id}.part`) : null), b = await part(`${ASSETS}characters/${who}/base.glb`, FOLDER && path.join(FOLDER, `${who}.glb`), true);
  const own = mesh(D, b, HEAD, {triangles: true}), two = balls(own.P, mesh(D, b, EYES).P), M = mesh(D, b, MOUTH, {triangles: true, hung: true}), low = Math.min(...M.P.filter((_, i) => i % 3 === 1));
  const places = result.places[who] = {}, sits = result.sits[who] = {}, looks = Object.entries(index.looks[who]).filter(([, x]) => x.base?.file).sort(([a], [c]) => (a < c ? -1 : 1));
  const faces = new Map(), mouths = new Map([['own', hang(M, header(b).J)]]);
  let bad = 0;
  const line = [...looks];
  await Promise.all(Array.from({length: 6}, async () => {
    for (let x; (x = line.shift());) try { const f = await part(ASSETS + x[1].base.file, file(x[0])); faces.set(x[0], ordered(own, mesh(D, f, HEAD))); mouths.set(x[0], hang(M, header(f).J)); } catch (e) { bad++; console.log(who, x[0], String(e.message || e).slice(0, 120)); }
  }));
  for (const [id, P] of [['own', own.P], ...faces]) {
    places[id] = PLACES[who].flatMap(i => [0, 1, 2].map(k => one(P[i * 3 + k])));
    const go = back(front(P, own.I, low, 50), front(mouths.get(id), M.I, low, 50));
    if (id === 'own') console.log(`${who}: the own mouth is ${go ? go.toFixed(1) + ' mm too far forward' : 'behind the lips'}`);
    else sits[id] = [...two.flatMap(e => behind(P, e)), 0, 0, -go].map(one);
  }
  const step = (k, n = null) => { const s = Object.values(sits).map(x => Math.hypot(...[0, 1, 2].map(i => x[k + i] - (n ? n[i] : 0)))).sort((a, c) => a - c); return `${s[s.length >> 1].toFixed(1)}, at most ${s.at(-1).toFixed(1)}`; };
  console.log(`${who}: ${Object.keys(sits).length} faces, ${bad} not read. From the player's own: eyes ${step(0, two[0].c)} mm. Mouths that go back: ${Object.values(sits).filter(x => x[8]).length}, by ${step(6)} mm`);
  result.places[who] = Object.fromEntries(Object.entries(places).sort(([a], [c]) => (a < c ? -1 : 1))); result.sits[who] = Object.fromEntries(Object.entries(sits).sort(([a], [c]) => (a < c ? -1 : 1)));
}
fs.writeFileSync(OUT, JSON.stringify(result));
