// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// Tattoos on the 3D model's skin. The save names a character's tattoos, not where they sit: tattoo-spots.json has that
// for each of them, set by eye (extras-tools/gen_tattoo_spots.py says how to read it). A spot is a place on the chart
// of the skin, the flat map every body of the game shares: down the arm and round it, down the leg and round it, across
// and down the body. So a tattoo bends with the limb, meets itself behind it and never comes through on the far side.
// The ones a character has are drawn once, in the save's order, on a clear sheet of their own as big as they need, and the
// skin takes its colour from that sheet: it moves with the body and lies under the clothes, and the skin's own pictures
// stay as they are. The pictures are the game's own, by way of LeonidaPedia (CREDITS.md), and only the ones worn are loaded.

const UPPER = 'b4d9d470', LEGS = 'e0622b84', HEAD = 'head';
const STRIP = 0.4017, LEG = 0.485;                                         // how far round an arm and a leg are on the chart
// the parts of the chart. on: the mesh; n: which of its parts; box: where on the chart; round: the axis that runs round
// the limb, and how long it is; side: the side of the body, where two limbs share a stretch of the chart; right, down:
// the picture's own directions on the chart, the way a tattoo stands on a hanging arm; unit: about how many metres one
// step of the chart is
export const PARTS = Object.freeze({
  L: {on: UPPER, n: 0, box: [0, -0.007, 1, STRIP + 0.007], round: [1, STRIP], side: 1, right: [0, -1], down: [-1, 0], unit: [0.8, 0.7]},
  R: {on: UPPER, n: 1, box: [0, -0.007, 1, STRIP + 0.007], round: [1, STRIP], side: -1, right: [0, 1], down: [-1, 0], unit: [0.8, 0.7]},
  T: {on: UPPER, n: 2, box: [0, 0.409, 1, 1], round: [0, 1], cut: true, right: [1, 0], down: [0, 1], unit: [1, 1]},
  M: {on: LEGS, n: 0, box: [-0.0075, 0, 0.5, 1], round: [0, LEG], side: -1, right: [1, 0], down: [0, 1], unit: [0.95, 1.25]},
  K: {on: LEGS, n: 1, box: [0.5, 0, 1.0075, 1], round: [0, LEG], side: 1, right: [1, 0], down: [0, 1], unit: [0.95, 1.25]},
  H: {on: HEAD, n: 0, box: [0, 0, 1, 1], round: [0, 1], cut: true, right: [1, 0], down: [0, 1], unit: [0.5, 0.45]},
});
// the neck: where the head and the body meet, so its tattoos are laid on both as one. at: a point on its axis (metres
// from the hips), r: how thick it is
const NECK = {jason: {at: [0, 0.585, -0.005], r: 0.068}, lucia: {at: [0, 0.49, -0.001], r: 0.053}};
const DARK = 0.86;                                                         // how much of the ink shows

// ---- the data
let data = null, asking = null;
export const use = d => { data = d?.format === 1 ? d : null; return data; };
export const ready = () => (asking ||= fetch(new URL('./tattoo-spots.json' + new URL(import.meta.url).search, import.meta.url))
  .then(r => (r.ok ? r.json() : null)).then(use, () => null).then(d => { if (!d) asking = null; return d; }));
// a tattoo's picture and its marks: [part, u, v, height in metres, turn in degrees clockwise, a cut of the picture (left,
// top, right, bottom, 0 to 1; for a piece of a sheet also the least and most of x + y and of x - y) or 0, how much wider
// than the picture it is worn]. One mark for most, several for one that is spread over a limb
export function spotOf(id) {
  const s = data?.spots?.[id];
  return s ? {art: s[0], marks: Array.isArray(s[1]) ? s[1] : [s.slice(1)]} : null;
}
// the ones of a character's tattoos that can be drawn, in the order given
export const known = (who, ids) => (ids || []).filter(id => data?.spots?.[id]);

const pictures = new Map(), shape = new Map();
const picture = art => {
  if (!pictures.has(art)) pictures.set(art, new Promise(res => { const i = new Image(); i.onload = () => { shape.set(art, i.width / i.height); res(i); }; i.onerror = () => { pictures.delete(art); res(null); }; i.src = `art/tattoo/${art}.webp`; }));
  return pictures.get(art);
};
export const load = async (who, ids) => { await ready(); return new Map(await Promise.all(known(who, ids).map(async id => [id, await picture(spotOf(id).art)]))); };

// ---- where on the chart
const allOf = geo => geo.userData?.sgAll || geo.index?.array;
const charts = new WeakMap();
function chartOf(geo, map) {
  let c = charts.get(geo);
  if (c) return c;
  const uv = geo.getAttribute('uv'), n = uv.count;
  map.updateMatrix();
  const m = map.matrix.elements;
  c = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const u = uv.getX(i), v = uv.getY(i); c[i * 2] = m[0] * u + m[3] * v + m[6]; c[i * 2 + 1] = m[1] * u + m[4] * v + m[7]; }
  charts.set(geo, c);
  return c;
}
// is a point of the skin of this part? (two limbs share a stretch of the chart, and the arms' ends where the body's begins)
const within = (P, at, pos, i) => !(P.side && pos.getX(i) * P.side < 0) && (P.on !== UPPER || (at[i * 2 + 1] < 0.409) === !!P.side);
// how many metres of skin one step of the chart is at a place, across and down; for a long picture (h metres: a sleeve, a
// whole back) the middle over its length
export function measure(geo, at, P, u, v, h = 0, r = 0.045) {
  const pos = geo.getAttribute('position'), ix = allOf(geo), [ax, len] = P.round, p = i => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const lim = [r, r], along = P.side ? 1 - ax : 1;
  if (h > 0.3) lim[along] = Math.max(r, Math.min(0.36, 0.45 * h / P.unit[along]));
  let A = 0, X = 0, Y = 0;
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], d = [(at[a * 2] + at[b * 2] + at[c * 2]) / 3 - u, (at[a * 2 + 1] + at[b * 2 + 1] + at[c * 2 + 1]) / 3 - v];
    d[ax] -= Math.round(d[ax] / len) * len;
    if (Math.abs(d[0]) > lim[0] || Math.abs(d[1]) > lim[1] || !within(P, at, pos, a)) continue;
    const e = [at[b * 2] - at[a * 2], at[b * 2 + 1] - at[a * 2 + 1], at[c * 2] - at[a * 2], at[c * 2 + 1] - at[a * 2 + 1]], det = e[0] * e[3] - e[1] * e[2];
    if (Math.abs(det) < 1e-9) continue;
    const q = p(a), f = p(b).map((x, i) => x - q[i]), g = p(c).map((x, i) => x - q[i]);
    A += Math.abs(det); X += Math.hypot(...f.map((x, i) => x * e[3] - g[i] * e[1])); Y += Math.hypot(...f.map((x, i) => g[i] * e[0] - x * e[2]));
  }
  return A ? [X / A, Y / A] : P.unit;
}
const cutOf = (img, cut) => { const c = cut || [0, 0, 1, 1]; return [c[0] * img.width, c[1] * img.height, (c[2] - c[0]) * img.width, (c[3] - c[1]) * img.height]; };
// a piece of a sheet has slanted corners, so that its neighbours stay out of it: the rest of its outline
const cornersOf = (img, c) => (c?.length > 4 ? [[4, 6], [5, 6], [5, 7], [4, 7]].map(([p, q]) => [((c[p] + c[q]) / 2 - c[0]) * img.width, ((c[p] - c[q]) / 2 - c[1]) * img.height]) : null);
// a mark as the way its picture goes onto the chart: [a, b, c, d, e, f] as a canvas has it
export function onto(P, [mu, mv], [, u, v, h, turn = 0, , wide = 1], w, tall) {
  const a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), R = P.right, D = P.down, k = h / tall;
  const m = [(c * R[0] + s * D[0]) * k * wide / mu, (c * R[1] + s * D[1]) * k * wide / mv, (c * D[0] - s * R[0]) * k / mu, (c * D[1] - s * R[1]) * k / mv];
  return [...m, u - (m[0] * w + m[2] * tall) / 2, v - (m[1] * w + m[3] * tall) / 2];
}
const reach = (m, w, h) => { const x = [0, m[0] * w, m[2] * h, m[0] * w + m[2] * h].map(q => q + m[4]), y = [0, m[1] * w, m[3] * h, m[1] * w + m[3] * h].map(q => q + m[5]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };

// ---- the neck, and the collar under it: laid on the triangles there as seen from a side, wrapped round the neck ('N':
// degrees round it from the front towards their left, metres above its foot) or flat from the front ('C': metres to
// their left, metres above its foot)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const n = Math.hypot(...a) || 1; return a.map(x => x / n); };
export function neckFrame(who, [kind, x, y, h, turn = 0]) {
  const N = NECK[who] || NECK.jason, a = x * Math.PI / 180, wrap = kind === 'N', from = wrap ? [Math.sin(a), 0, Math.cos(a)] : [0, 0.8, 1];
  return {at: wrap ? [N.at[0], N.at[1] + y, N.at[2]] : [x, N.at[1] + y, 0.06], from, h, turn, y, round: wrap ? N.r : 0};
}
// a point of the skin -> [across, down] in metres from the picture's middle, and how squarely the skin faces it
export function facing(p, pos, nor) {
  const out = unit(p.from), right = unit(cross([0, 1, 0], out)), up = cross(out, right), d = pos.map((x, i) => x - p.at[i]);
  let x = dot(d, right), y = dot(d, up), face = dot(nor, out);
  if (p.round) { const z = dot(d, out); face = Math.hypot(x, z) < p.round * 2.1 ? 1 : -1; x = Math.atan2(x, z) * p.round; }
  const over = d[1] + p.y;                                                  // (the chin over it stays free)
  if (p.round ? over > -0.01 && pos[2] > 0.1 : over > 0.05 || (over > -0.02 && pos[2] > 0.07)) face = -1;
  const a = p.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, -(x * s + y * c), face];
}
// a picture on one triangle: q, its corners on the picture (in its pixels), d, on the chart -> how it is drawn there
function onTriangle(q, d) {
  const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
  if (Math.abs(det) < 1e-6) return null;
  const f = k => {
    const a = ((d[1][k] - d[0][k]) * (q[2][1] - q[0][1]) - (d[2][k] - d[0][k]) * (q[1][1] - q[0][1])) / det, b = ((d[2][k] - d[0][k]) * (q[1][0] - q[0][0]) - (d[1][k] - d[0][k]) * (q[2][0] - q[0][0])) / det;
    return [a, b, d[0][k] - a * q[0][0] - b * q[0][1]];
  };
  const [a, c, e] = f(0), [b, g, y] = f(1), xs = d.map(z => z[0]), ys = d.map(z => z[1]);
  return {m: [a, b, c, g, e, y], tri: d, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]};
}
const misses = (q, w, h) => q.every(z => z[0] < 0) || q.every(z => z[0] > w) || q.every(z => z[1] < 0) || q.every(z => z[1] > h);
function overNeck(geo, at, P, p, w, h, wide = 1) {
  const pos = geo.getAttribute('position'), nor = geo.userData.sgFace || geo.getAttribute('normal'), ix = allOf(geo), n = pos.count, S = new Float32Array(n * 3), k = h / p.h, out = [];
  for (let i = 0; i < n; i++) S.set(facing(p, [pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)]), i * 3);
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const T = [ix[t], ix[t + 1], ix[t + 2]], q = T.map(i => [S[i * 3] * k / wide + w / 2, S[i * 3 + 1] * k + h / 2]);
    if (T.some(i => S[i * 3 + 2] < 0.05) || misses(q, w, h)) continue;
    if (Math.max(...q.map(z => z[0])) - Math.min(...q.map(z => z[0])) > 0.6 * w) continue;                  // across the back of the wrap
    if (P.on === UPPER && T.some(i => at[i * 2 + 1] < 0.409)) continue;                                     // (an arm: the chart's other part)
    const d = onTriangle(q, T.map(i => [at[i * 2], at[i * 2 + 1]]));
    if (d) out.push(d);
  }
  return out;
}

// ---- the shoulder: an arm's part of the chart ends at the seam over it, a sleeve doesn't. The skin of the body round the
// seam gets places on the arm's chart as if the arm went on: as far along as it is from the seam, as far round as the
// seam next to it
const CAP = 0.15, caps = new WeakMap();                                    // metres past the seam
function capOf(geo, at, P) {
  let c = caps.get(geo);
  if (!c) caps.set(geo, c = {});
  if (c[P.side]) return c[P.side];
  const pos = geo.getAttribute('position'), n = pos.count, key = i => [pos.getX(i), pos.getY(i), pos.getZ(i)].map(x => Math.round(x * 5000)).join(), body = new Map(), rim = [];
  for (let i = 0; i < n; i++) if (at[i * 2 + 1] >= 0.409 && pos.getX(i) * P.side > 0) body.set(key(i), i);
  for (let i = 0; i < n; i++) if (at[i * 2 + 1] < 0.409 && pos.getX(i) * P.side > 0 && at[i * 2] > 0.8 && body.has(key(i))) rim.push(i);
  const S = new Float32Array(n * 2).fill(NaN), mu = measure(geo, at, P, 0.95, 0.12)[0];
  if (rim.length > 5) for (let i = 0; i < n; i++) {
    if (at[i * 2 + 1] < 0.409 || pos.getX(i) * P.side <= 0) continue;
    let near = 9, sum = 0, u = 0, s = 0, k = 0;
    for (const j of rim) {
      const d = Math.hypot(pos.getX(i) - pos.getX(j), pos.getY(i) - pos.getY(j), pos.getZ(i) - pos.getZ(j)), g = 1 / (d ** 3 + 1e-9), a = at[j * 2 + 1] / STRIP * 2 * Math.PI;
      near = Math.min(near, d); sum += g; u += at[j * 2] * g; s += Math.sin(a) * g; k += Math.cos(a) * g;
    }
    if (near < CAP) { S[i * 2] = u / sum + near / mu; S[i * 2 + 1] = Math.atan2(s, k) / 2 / Math.PI * STRIP; }
  }
  return (c[P.side] = S);
}
function overShoulder(geo, at, P, m, w, h) {
  const S = capOf(geo, at, P), ix = allOf(geo), det = m[0] * m[3] - m[1] * m[2], out = [];
  const back = (u, v) => { const x = u - m[4], y = v - m[5]; return [(m[3] * x - m[2] * y) / det, (m[0] * y - m[1] * x) / det]; };
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const T = [ix[t], ix[t + 1], ix[t + 2]];
    if (T.some(i => !(S[i * 2] > 0))) continue;
    const v0 = S[T[0] * 2 + 1], V = T.map(i => { const v = S[i * 2 + 1]; return v - Math.round((v - v0) / STRIP) * STRIP; });
    for (const j of [-1, 0, 1, 2]) {
      const q = T.map((i, x) => back(S[i * 2], V[x] + j * STRIP));
      if (misses(q, w, h)) continue;
      const d = onTriangle(q, T.map(i => [at[i * 2], at[i * 2 + 1]]));
      if (d) out.push(d);
    }
  }
  return out;
}

// ---- the sheet of one mesh
// what is drawn on each part of its chart: {part letter: [{img, cut, m, tri?, box, fine: pixels of the picture per metre}]}
export function drawsOf(on, geo, map, who, pics) {
  const at = chartOf(geo, map), by = {};
  for (const [id, img] of pics) {
    const s = img && spotOf(id);
    for (const mark of s?.marks || []) {
      const [sx, sy, sw, sh] = cutOf(img, mark[5]), neck = mark[0] === 'N' || mark[0] === 'C';
      const k = neck ? {[HEAD]: 'H', [UPPER]: 'T'}[on] : mark[0], P = PARTS[k];
      if (P?.on !== on) continue;
      const what = {img, cut: [sx, sy, sw, sh], slant: cornersOf(img, mark[5]), fine: sh / mark[3]}, put = d => (by[k] ||= []).push({...what, ...d});
      if (neck) { overNeck(geo, at, P, neckFrame(who, mark), sw, sh, mark[6]).forEach(put); continue; }
      const m = onto(P, measure(geo, at, P, mark[1], mark[2], mark[3]), mark, sw, sh), [ax, len] = P.round;
      for (const j of [-1, 0, 1]) { const c = [...m]; c[4 + ax] += j * len; put({m: c, box: reach(c, sw, sh)}); }
      if (on === UPPER && P.side && reach(m, sw, sh)[2] > 0.96) for (const d of overShoulder(geo, at, P, m, sw, sh)) (by.T ||= []).push({...what, ...d});
    }
  }
  return by;
}
const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// where each part's drawings go on the sheet: only as much of the chart as they cover, no finer than the pictures are
export function pack(by, most) {
  const parts = Object.entries(by).map(([k, all]) => {
    const P = PARTS[k];
    const best = (P.cut ? [0, 0.5] : [0]).map(cut => {
      const list = [];
      // (a whole picture is there once for each turn round the body already, a triangle isn't)
      for (const d of all) for (const j of cut && d.tri ? [0, -1] : [0]) {
        const b = [d.box[0] + cut + j, d.box[1], d.box[2] + cut + j, d.box[3]];
        if (meets(b, P.box)) list.push({...d, box: b, m: [...d.m.slice(0, 4), d.m[4] + cut + j, d.m[5]], tri: d.tri?.map(q => [q[0] + cut + j, q[1]])});
      }
      const b = list.reduce((a, d) => [Math.min(a[0], d.box[0]), Math.min(a[1], d.box[1]), Math.max(a[2], d.box[2]), Math.max(a[3], d.box[3])], [9, 9, -9, -9]);
      const box = [Math.max(b[0], P.box[0]), Math.max(b[1], P.box[1]), Math.min(b[2], P.box[2]), Math.min(b[3], P.box[3])];
      return {k, P, cut, list, box, size: (box[2] - box[0]) * (box[3] - box[1])};
    }).filter(x => x.list.length).sort((a, b) => a.size - b.size)[0];
    if (best) best.fine = Math.min(6500, Math.max(1600, ...best.list.map(d => d.fine)));
    return best;
  }).filter(Boolean);
  if (!parts.length) return null;
  const GAP = 8;
  let s = 1, W = 0, H = 0;
  for (let go = 0; go < 12; go++) {
    W = 0; H = GAP;
    for (const p of parts) {
      p.w = Math.max(4, Math.ceil((p.box[2] - p.box[0]) * p.P.unit[0] * p.fine * s)); p.h = Math.max(4, Math.ceil((p.box[3] - p.box[1]) * p.P.unit[1] * p.fine * s));
      p.x = GAP; p.y = H; W = Math.max(W, p.w + GAP * 2); H += p.h + GAP;
    }
    if (W * H <= most && W <= 4096 && H <= 4096) break;
    s *= Math.min(0.97, Math.sqrt(most / (W * H)), 4096 / W, 4096 / H);
  }
  return {W, H, parts};
}
function paint(sheet) {
  const c = document.createElement('canvas');
  c.width = sheet.W; c.height = sheet.H;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.globalAlpha = DARK;
  for (const p of sheet.parts) {
    const kx = p.w / (p.box[2] - p.box[0]), ky = p.h / (p.box[3] - p.box[1]), X = u => p.x + (u - p.box[0]) * kx, Y = v => p.y + (v - p.box[1]) * ky;
    g.save(); g.beginPath(); g.rect(p.x, p.y, p.w, p.h); g.clip();
    for (const d of p.list) {
      g.save();
      if (d.tri) {
        // a little past the triangle, or a hairline of bare skin shows between two
        const q = d.tri.map(z => [X(z[0]), Y(z[1])]), mx = (q[0][0] + q[1][0] + q[2][0]) / 3, my = (q[0][1] + q[1][1] + q[2][1]) / 3;
        g.beginPath();
        q.forEach(([x, y], i) => { const l = Math.hypot(x - mx, y - my) || 1, k = 1 + 0.35 / l; g[i ? 'lineTo' : 'moveTo'](mx + (x - mx) * k, my + (y - my) * k); });
        g.closePath(); g.clip();
      }
      const m = d.m;
      g.setTransform(m[0] * kx, m[1] * ky, m[2] * kx, m[3] * ky, X(m[4]), Y(m[5]));
      if (d.slant) { g.beginPath(); d.slant.forEach((z, i) => g[i ? 'lineTo' : 'moveTo'](...z)); g.closePath(); g.clip(); }
      g.drawImage(d.img, ...d.cut, 0, 0, d.cut[2], d.cut[3]);
      g.restore();
    }
    g.restore();
  }
  return c;
}

// ---- on the skin
const HEAD_VERT = 'varying vec3 vSgInk;\n', HEAD_FRAG = 'uniform sampler2D sgInk; uniform vec4 sgInkA[ 3 ]; uniform vec4 sgInkB[ 3 ]; uniform vec3 sgInkS; varying vec3 vSgInk;\n';
const VERT = `#include <uv_vertex>
  #ifdef USE_SKINNING
  vSgInk = vec3( vMapUv, ( bindMatrix * vec4( position, 1.0 ) ).x );
  #else
  vSgInk = vec3( vMapUv, position.x );
  #endif`;
const WHICH = {[UPPER]: 'vSgInk.y > 0.409 ? 2 : vSgInk.z < 0.0 ? 1 : 0', [LEGS]: 'vSgInk.x > 0.5 ? 1 : 0', [HEAD]: '0'};
const FRAG = on => `{
    int sgI = ${WHICH[on]};
    vec2 sgQ = ( vec2( sgInkS[ sgI ] > 0.0 ? fract( vSgInk.x + sgInkS[ sgI ] ) : vSgInk.x, vSgInk.y ) - sgInkA[ sgI ].xy ) * sgInkA[ sgI ].zw;
    vec2 sgE = step( vec2( 0.0 ), sgQ ) * step( sgQ, vec2( 1.0 ) ), sgK = sgInkA[ sgI ].zw * sgInkB[ sgI ].zw;
    vec4 sgC = textureGrad( sgInk, sgInkB[ sgI ].xy + clamp( sgQ, 0.0, 1.0 ) * sgInkB[ sgI ].zw, dFdx( vSgInk.xy ) * sgK, dFdy( vSgInk.xy ) * sgK ) * ( sgE.x * sgE.y );
    // the sheet has its colours times their share, so that nothing dark or light comes in at the edges, and as the picture
    // has them, so that thin lines keep their colour from afar; seen through the skin
    vec3 sgSkin = diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.001 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, pow( min( sgC.rgb / max( sgC.a, 0.004 ), vec3( 1.0 ) ), vec3( 2.2 ) ) * mix( vec3( 1.0 ), sgSkin, 0.5 ), sgC.a );
  }
  #include <color_fragment>`;
const slots = new WeakMap();                                               // a skin material -> its sheet's uniforms
function patch(THREE, m, on) {
  let u = slots.get(m);
  if (u) return u;
  const v4 = () => [0, 1, 2].map(() => new THREE.Vector4());
  u = {sgInk: {value: null}, sgInkA: {value: v4()}, sgInkB: {value: v4()}, sgInkS: {value: new THREE.Vector3()}};
  slots.set(m, u);
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    if (!sh.vertexShader.includes('#include <uv_vertex>') || !sh.fragmentShader.includes('#include <color_fragment>')) return;
    Object.assign(sh.uniforms, u);
    sh.vertexShader = HEAD_VERT + sh.vertexShader.replace('#include <uv_vertex>', VERT);
    sh.fragmentShader = HEAD_FRAG + sh.fragmentShader.replace('#include <color_fragment>', FRAG(on));
  };
  m.customProgramCacheKey = () => `${key.call(m)}ink${on}`;
  m.needsUpdate = true;
  return u;
}
// the sheets made last: the same body in more detail, or a body taken up again, uses them as they are
// (up to 6 of them, fewer when they are big: each point of a sheet costs about 9 bytes of memory)
const made = new Map(), KEEP = 6, POINTS = 8e6;
function sheetOf(THREE, key, make) {
  let s = made.get(key);
  if (s) { made.delete(key); made.set(key, s); return s; }
  const plan = make();
  if (!plan) return null;
  const tex = new THREE.CanvasTexture(paint(plan));
  tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.premultiplyAlpha = true; tex.anisotropy = 8;
  // (a part without a tattoo reads the clear rim of the sheet)
  s = {tex, plan, A: [0, 1, 2].map(() => new THREE.Vector4()), B: [0, 1, 2].map(() => new THREE.Vector4(2 / plan.W, 2 / plan.H, 0, 0)), S: new THREE.Vector3()};
  for (const p of plan.parts) {
    s.A[p.P.n].set(p.box[0], p.box[1], 1 / (p.box[2] - p.box[0]), 1 / (p.box[3] - p.box[1]));
    s.B[p.P.n].set(p.x / plan.W, p.y / plan.H, p.w / plan.W, p.h / plan.H);
    s.S.setComponent(p.P.n, p.cut);
  }
  made.set(key, s);
  let all = [...made.values()].reduce((n, x) => n + x.plan.W * x.plan.H, 0);
  for (const [k, x] of made) { if (made.size <= 3 || (made.size <= KEEP && all <= POINTS)) break; made.delete(k); all -= x.plan.W * x.plan.H; x.tex.dispose(); }              // (still shown somewhere: loaded again by itself)
  return s;
}
let none = null;
const blank = THREE => { if (!none) { none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; } return none; };
// (a picture that is on the graphics card already may have let its canvas go: 0 wide, but it is there)
const partOf = (o, layerOf) => { const m = Array.isArray(o.material) ? null : o.material; return !o.isMesh || !m?.map?.image ? '' : layerOf(o) || (/_379efcef/.test(m.name || '') && o.geometry.getAttribute('position').count > 2000 ? HEAD : ''); };
// the tattoos of pics (from load()) on the skin of a body; called again with others they change in place. small: for a
// phone or a slow machine
export function ink(THREE, root, layerOf, who, pics, {small = false} = {}) {
  let n = 0;
  root?.traverse(o => {
    const on = partOf(o, layerOf);
    if (!on) return;
    try {
      const ids = [...(pics || [])].filter(([, img]) => img).map(x => x[0]), had = slots.get(o.material);
      const s = ids.length ? sheetOf(THREE, `${who}|${on}|${small}|${ids.join()}`, () => pack(drawsOf(on, o.geometry, o.material.map, who, pics), small ? 1.6e6 : 5e6)) : null;
      if (!s && !had) return;
      const u = had || patch(THREE, o.material, on);
      u.sgInk.value = s ? s.tex : blank(THREE);
      for (let i = 0; i < 3; i++) { if (s) { u.sgInkA.value[i].copy(s.A[i]); u.sgInkB.value[i].copy(s.B[i]); } else { u.sgInkA.value[i].set(0, 0, 0, 0); u.sgInkB.value[i].set(0.5, 0.5, 0, 0); } }
      if (s) { u.sgInkS.value.copy(s.S); n++; } else u.sgInkS.value.set(0, 0, 0);
    } catch { /* the skin as it is */ }
  });
  return n;
}

// ---- where a tattoo is on the body as it stands now: {at, out, up} (world), its size in metres, and whether the skin
// there is drawn at all or cut away under clothes; null when it isn't known. Of a tattoo in several pieces: the biggest
export function whereIs(THREE, root, layerOf, who, id) {
  const s = spotOf(id), mark = s && [...s.marks].sort((a, b) => b[3] - a[3])[0];
  if (!mark) return null;
  const neck = mark[0] === 'N' || mark[0] === 'C', P = PARTS[neck ? 'H' : mark[0]], meshes = [];
  root.updateMatrixWorld?.(true);
  root.traverse(o => { const on = partOf(o, layerOf); if (on && (neck ? on !== LEGS : on === P.on)) meshes.push(o); });
  // the triangle of the skin next to a place
  const next = (x, y) => {
    const f = neck && neckFrame(who, [mark[0], x, y, ...mark.slice(3)]);
    let best = null;
    for (const o of meshes) {
      const geo = o.geometry, pos = geo.getAttribute('position'), nor = geo.userData.sgFace || geo.getAttribute('normal'), ix = allOf(geo), at = chartOf(geo, o.material.map), [ax, len] = P.round;
      for (let t = 0; t + 2 < ix.length; t += 3) {
        const T = [ix[t], ix[t + 1], ix[t + 2]];
        let d;
        if (neck) {
          const q = T.map(i => facing(f, [pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)]));
          if (q.some(z => z[2] < 0.05)) continue;
          d = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3];
        } else {
          d = [(at[T[0] * 2] + at[T[1] * 2] + at[T[2] * 2]) / 3 - x, (at[T[0] * 2 + 1] + at[T[1] * 2 + 1] + at[T[2] * 2 + 1]) / 3 - y];
          d[ax] -= Math.round(d[ax] / len) * len;
          if (!within(P, at, pos, T[0])) continue;
        }
        const far = Math.hypot(...d);
        if (!best || far < best.far) best = {far, o, T, at};
      }
    }
    return best;
  };
  const point = b => {
    const {o, T} = b, p = T.map(i => { const v = new THREE.Vector3(); if (o.getVertexPosition) o.getVertexPosition(i, v); else v.fromBufferAttribute(o.geometry.getAttribute('position'), i); return v.applyMatrix4(o.matrixWorld); });
    const e = p[1].clone().sub(p[0]), g = p[2].clone().sub(p[0]);
    return {at: p[0].clone().add(p[1]).add(p[2]).divideScalar(3), out: e.clone().cross(g).normalize(), bare: shown(o.geometry, T), e, g};
  };
  const best = next(mark[1], mark[2]);
  if (!best) return null;
  const {at, T, o} = best, {e, g, ...mid} = point(best), up = new THREE.Vector3(0, 1, 0), ends = [];
  if (!neck) {
    const [a, b, c] = T, du1 = at[b * 2] - at[a * 2], dv1 = at[b * 2 + 1] - at[a * 2 + 1], du2 = at[c * 2] - at[a * 2], dv2 = at[c * 2 + 1] - at[a * 2 + 1], det = du1 * dv2 - dv1 * du2;
    if (Math.abs(det) > 1e-9) {
      const pu = e.clone().multiplyScalar(dv2 / det).addScaledVector(g, -dv1 / det).normalize(), pv = g.clone().multiplyScalar(du1 / det).addScaledVector(e, -du2 / det).normalize();
      up.set(0, 0, 0).addScaledVector(pu, -P.down[0]).addScaledVector(pv, -P.down[1]).normalize();
    }
    const m = onto(P, measure(o.geometry, at, P, mark[1], mark[2], mark[3]), mark, 1, 1);
    for (const y of [0.2, 0.8]) { const b = next(m[0] / 2 + m[2] * y + m[4], m[1] / 2 + m[3] * y + m[5]); if (b) { const {at: where, out, bare} = point(b); ends.push({at: where, out, bare}); } }
  }
  const c = mark[5] || [0, 0, 1, 1], w = mark[3] * (mark[6] || 1) * (shape.get(s.art) || 1) * (c[2] - c[0]) / (c[3] - c[1]);
  return {...mid, up, size: Math.max(mark[3], w, 0.05), ends, arm: P.on === UPPER && !!P.side};
}
// The side to look at a place from: as straight on as can be with nothing of the body in between (never from right under
// it or right above). The body is taken as its points, that is close enough and quick. -> {dir, seen: 0..1}
export function sideOf(THREE, root, layerOf, {at, out, size}, far) {
  const near = [], p = new THREE.Vector3(), wide = Math.min(0.12, Math.max(0.03, size * 0.4));
  root.traverse(o => {
    if (!partOf(o, layerOf)) return;
    const n = o.geometry.getAttribute('position').count, step = Math.max(1, Math.round(n / 9000));
    for (let i = 0; i < n; i += step) {
      if (o.getVertexPosition) o.getVertexPosition(i, p); else p.fromBufferAttribute(o.geometry.getAttribute('position'), i);
      p.applyMatrix4(o.matrixWorld).sub(at);
      if (p.lengthSq() > 0.0002 && p.lengthSq() < far * far) near.push(p.x, p.y, p.z);
    }
  });
  let best = null;
  const full = Math.max(2, Math.min(12, Math.round(near.length / 1200)));       // a light body has few points: two in the way are something in the way
  const look = (x, y, z, plus) => {
    // straight on, nothing of the limb itself is in front, so what lies close to it counts (the hip beside a wrist)
    const straight = x * out.x + y * out.y + z * out.z, from = 0.04 - 0.028 * Math.max(0, straight);
    let n = 0;
    for (let i = 0; i < near.length && n < full; i += 3) {
      const a = near[i], b = near[i + 1], c = near[i + 2], t = a * x + b * y + c * z, w = wide * (1 - t / far);
      if (t > from && a * a + b * b + c * c - t * t < w * w) n++;
    }
    const seen = straight * (1 - Math.min(1, n / full)), score = seen - 0.08 * Math.abs(y) + plus;
    if (!best || score > best.score) best = {score, seen, dir: new THREE.Vector3(x, y, z)};
  };
  const d = out.clone();
  d.y = Math.max(-0.3, Math.min(0.5, d.y)); d.normalize();
  look(d.x, d.y, d.z, 0.06);
  for (let e = -0.28; e < 0.7; e += 0.24) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, h = Math.sqrt(1 - e * e); look(Math.sin(a) * h, e, Math.cos(a) * h, 0); }
  return best;
}
function shown(geo, T) {
  const all = geo.userData?.sgAll, ix = geo.index?.array;
  if (!all || !ix || all === ix) return true;
  const from = geo.drawRange?.start || 0, n = Math.min(ix.length, geo.drawRange?.count === Infinity ? ix.length : from + geo.drawRange.count);
  for (let t = from; t + 2 < n; t += 3) if (ix[t] === T[0] && ix[t + 1] === T[1] && ix[t + 2] === T[2]) return true;
  return false;
}
