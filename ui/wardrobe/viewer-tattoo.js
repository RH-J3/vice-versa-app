// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// Tattoos on the 3D model's skin. The save names a character's tattoos, but not their picture or where they sit, so
// only the ones whose picture and place are known are drawn (PLACES); the others are left off, never guessed. Each
// is laid on the body as it stands in its file (arms out, y up, facing +z, metres from the hips) and drawn into a copy
// of the skin's picture, so it moves with the body and lies under the clothes. The pictures are the game's own, by way
// of LeonidaPedia (CREDITS.md).

const UPPER = 'b4d9d470', LEGS = 'e0622b84';
// at: the middle of the picture; from: the side it is seen from; h: its height, w: its width; turn: degrees clockwise
// round: wrapped round a limb of this radius rather than laid flat
export const PLACES = Object.freeze({
  jason: {
    c34a93fd: {art: 'e1a6445455d1f532', on: UPPER, at: [0, 0.39, 0.1], from: [0, 0.1, 1], w: 0.285, h: 0.288, turn: 38},   // Eagle, shaded: the chest
    '229a0ef7': {art: 'b9706d87ccbdfb1b', on: UPPER, at: [-0.105, 0.17, 0.05], from: [-0.45, 0, 1], w: 0.09, h: 0.168},                 // Target This: the right ribs
    '89afc761': {art: 'bfe26b48c4c52eb3', on: UPPER, at: [0, 0.28, -0.1], from: [0, 0, -1], w: 0.37, h: 0.445},                       // Eastern Dragon, shaded: the back
    '4ae56c89': {art: '45e03e32f8e2c8a5', on: LEGS, at: [-0.15, -0.7, -0.055], from: [0, 0, -1], w: 0.18, h: 0.374, round: 0.056},        // Pole Dance Macabre: the right calf
    '438efe82': {art: '49ba99c868698ecb', on: LEGS, at: [0.15, -0.71, -0.052], from: [0.3, 0, 1], w: 0.33, h: 0.4, round: 0.056},          // Irezumi Waves, shaded: the left lower leg
  },
  lucia: {},
});
// the ones of a character's tattoos that can be drawn
export const known = (who, ids) => (ids || []).filter(id => PLACES[who]?.[id]);

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const n = Math.hypot(...a) || 1; return a.map(x => x / n); };

// a point of the skin -> [across, down] of the picture (0 to 1 inside it), and how squarely the skin faces it
export function spot(p, pos, nor) {
  const out = unit(p.from), right = unit(cross([0, 1, 0], out)), up = cross(out, right);
  const d = pos.map((x, i) => x - p.at[i]);
  let x = dot(d, right), y = dot(d, up), face = dot(nor, out);
  if (p.round) { const z = dot(d, out); face = Math.hypot(x, z) < p.round * 1.75 ? 1 : -1; x = Math.atan2(x, z) * p.round; }        // that limb only, not the one beside it
  const a = (p.turn || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x / p.w + 0.5, 0.5 - y / p.h, face];
}

const pictures = new Map();
const picture = art => {
  if (!pictures.has(art)) pictures.set(art, new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => { pictures.delete(art); res(null); }; i.src = `art/tattoo/${art}.webp`; }));
  return pictures.get(art);
};
export const load = async (who, ids) => new Map(await Promise.all(known(who, ids).map(async id => [id, await picture(PLACES[who][id].art)])));

// draws the triangles of one body mesh that lie under the picture
function lay(g, W, H, map, geo, p, img) {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal'), uv = geo.getAttribute('uv'), ix = geo.userData?.sgAll || geo.index?.array;
  if (!pos || !nor || !uv || !ix) return 0;
  const n = pos.count, S = new Float32Array(n * 3), m = map.matrix.elements, at = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    S.set(spot(p, [pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)]), i * 3);
    const u = uv.getX(i), v = uv.getY(i);
    at[i * 2] = m[0] * u + m[3] * v + m[6]; at[i * 2 + 1] = m[1] * u + m[4] * v + m[7];
  }
  let laid = 0;
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const T = [ix[t], ix[t + 1], ix[t + 2]], s = T.map(i => [S[i * 3], S[i * 3 + 1]]);
    if (T.some(i => S[i * 3 + 2] < 0.05)) continue;
    if ([0, 1].some(k => s.every(q => q[k] < 0) || s.every(q => q[k] > 1))) continue;
    if (Math.max(...s.map(q => q[0])) - Math.min(...s.map(q => q[0])) > 0.6) continue;                     // across the seam of a wrap
    const off = [0, 1].map(k => Math.floor((at[T[0] * 2 + k] + at[T[1] * 2 + k] + at[T[2] * 2 + k]) / 3));
    const d = T.map(i => [(at[i * 2] - off[0]) * W, (map.flipY ? 1 - (at[i * 2 + 1] - off[1]) : at[i * 2 + 1] - off[1]) * H]), q = s.map(x => [x[0] * img.width, x[1] * img.height]);
    const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (Math.abs(det) < 1e-6) continue;
    const f = k => {
      const a = ((d[1][k] - d[0][k]) * (q[2][1] - q[0][1]) - (d[2][k] - d[0][k]) * (q[1][1] - q[0][1])) / det;
      const b = ((d[2][k] - d[0][k]) * (q[1][0] - q[0][0]) - (d[1][k] - d[0][k]) * (q[2][0] - q[0][0])) / det;
      return [a, b, d[0][k] - a * q[0][0] - b * q[0][1]];
    };
    const [a, c, e] = f(0), [b, h, y] = f(1), mx = (d[0][0] + d[1][0] + d[2][0]) / 3, my = (d[0][1] + d[1][1] + d[2][1]) / 3;
    g.save(); g.beginPath();
    // a little past the triangle, or a hairline of bare skin shows between two
    d.forEach(([X, Y], i) => { const l = Math.hypot(X - mx, Y - my) || 1, k = 1 + 0.35 / l; g[i ? 'lineTo' : 'moveTo'](mx + (X - mx) * k, my + (Y - my) * k); });
    g.closePath(); g.clip(); g.setTransform(a, b, c, h, e, y); g.drawImage(img, 0, 0); g.restore();
    laid++;
  }
  return laid;
}

// the body's skin with the tattoos on it: pics from load(). One picture is made per skin and list, kept while the
// skin's own is
const made = new WeakMap();
export function ink(THREE, root, layerOf, who, pics) {
  let n = 0;
  if (!pics?.size) return 0;
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material?.map?.image?.width) return;
    const layer = layerOf(o), map = o.material.map, mine = [...pics].filter(([id, img]) => img && PLACES[who][id].on === layer);
    if (!mine.length) return;
    const key = mine.map(x => x[0]).join(), had = made.get(map);
    if (had?.key === key) { o.material.map = had.tex; n++; return; }
    try {
      const W = Math.max(1024, map.image.width), H = Math.round(W * map.image.height / map.image.width), c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.drawImage(map.image, 0, 0, W, H);
      map.updateMatrix();
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.86; g.imageSmoothingQuality = 'high';
      let laid = 0;
      for (const [id, img] of mine) laid += lay(g, W, H, map, o.geometry, PLACES[who][id], img);
      if (!laid) return;
      const tex = new THREE.CanvasTexture(c);
      for (const k of ['colorSpace', 'flipY', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'channel', 'rotation', 'generateMipmaps', 'matrixAutoUpdate']) tex[k] = map[k];
      tex.repeat.copy(map.repeat); tex.offset.copy(map.offset); tex.center.copy(map.center); tex.matrix.copy(map.matrix); tex.needsUpdate = true;
      made.set(map, {key, tex}); o.material.map = tex; n++;
    } catch { /* the skin as it is */ }
  });
  return n;
}
