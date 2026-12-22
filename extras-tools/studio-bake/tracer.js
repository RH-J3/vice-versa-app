// EXTRAS (Vice Versa only): the ray tracer that bakes the light of Vice Studio's garage. It runs inside the Vice Studio
// page itself (bake.mjs loads the page in a headless browser and adds this file), so it reads the very room the page
// builds: the same boxes, lamps, sky colours and layout of patches (BAKE.charts in ui/studio-next.js). Nothing to keep
// in step by hand. Plain JavaScript on the processor: no graphics card needed.
//
// What ends up in the picture, for every texel of every baked surface (irradiance, in the page's own light units):
//   the lamps    light strips, wall slits, the neon line and sign: sampled as glowing boxes, with soft shadows
//   the sky      what comes in through the open wall from the sky and the water
//   the bounce   all of that, and the sun's patch on the floor, reflected round the room a few times
// The sun's own direct light is NOT in the picture: the page keeps it live, so the car can cast a shadow in it.
window.bakeGarage = async function (tod, opt = {}) {
  const V = globalThis.ViceStudio, THREE = V.THREE, B = V.BAKE, T = V.TOD[tod];
  const O = Object.assign({rays: 256, lampRays: 256, bounces: 4, lamp: 1, sky: 1, sun: 1, bounce: 1, quality: 0.94, seed: 7}, opt);
  await V.setPlace('garage-' + tod);
  V.stage.garage.updateMatrixWorld(true);
  const say = m => console.log('[bake ' + tod + '] ' + m), t0 = performance.now();

  // ---- the room: boxes that block light, boxes that give light
  const lin = c => [c.r, c.g, c.b];
  const occ = [], occMesh = [], lamps = [];
  const skip = new Set(); V.stage.wardrobe.traverse(o => skip.add(o));
  const box3 = new THREE.Box3(), q = new THREE.Quaternion();
  V.stage.garage.traverse(o => {
    if (!o.isMesh || skip.has(o) || !o.visible) return;
    const m = o.material, type = o.geometry.type;
    if (!(m.isMeshStandardMaterial || m.isMeshStandardNodeMaterial) || m.transparent) return;
    if (type !== 'BoxGeometry' && type !== 'PlaneGeometry') return;
    const glow = m.emissive ? (m.emissive.r + m.emissive.g + m.emissive.b) * m.emissiveIntensity : 0;
    if (glow > 0.01) { lamps.push({o, Le: lin(m.emissive).map(v => v * m.emissiveIntensity * O.lamp)}); return; }
    o.getWorldQuaternion(q);
    const flatFloor = o === V.stage.gFloor;
    if (!flatFloor && Math.abs(Math.abs(q.w) - 1) > 1e-6) throw new Error('a turned box blocks light: ' + type + ' at ' + o.position.toArray());
    box3.setFromObject(o, true);
    occ.push(box3.min.x, box3.min.y - (flatFloor ? 0.02 : 0), box3.min.z, box3.max.x, box3.max.y, box3.max.z);
    occMesh.push(o);
  });
  const NB = occMesh.length, BX = new Float64Array(occ);
  say(NB + ' boxes block light, ' + lamps.length + ' lamps');

  // nearest box a ray enters: returns distance (Infinity: none); hitBox, hitFace (axis * 2 + (the face on the low side ? 1 : 0))
  let hitBox = -1, hitFace = 0;
  function trace(ox, oy, oz, dx, dy, dz, tmax) {
    let best = tmax; hitBox = -1;
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    for (let k = 0, p = 0; k < NB; k++, p += 6) {
      let t1 = (BX[p] - ox) * ix, t2 = (BX[p + 3] - ox) * ix, tn, tf, ax = 0;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      tn = t1; tf = t2;
      t1 = (BX[p + 1] - oy) * iy; t2 = (BX[p + 4] - oy) * iy;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) { tn = t1; ax = 1; }
      if (t2 < tf) tf = t2;
      if (tn > tf) continue;
      t1 = (BX[p + 2] - oz) * iz; t2 = (BX[p + 5] - oz) * iz;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) { tn = t1; ax = 2; }
      if (t2 < tf) tf = t2;
      if (tn > tf || tn <= 1e-6 || tn >= best) continue;
      best = tn; hitBox = k; hitFace = ax;
    }
    if (hitBox >= 0) { const d = hitFace === 0 ? dx : hitFace === 1 ? dy : dz; hitFace = hitFace * 2 + (d > 0 ? 1 : 0); }
    return hitBox >= 0 ? best : Infinity;
  }
  // is anything between two points? (the same test, stopping at the first box)
  function blocked(ox, oy, oz, dx, dy, dz, tmax) {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    for (let k = 0, p = 0; k < NB; k++, p += 6) {
      let t1 = (BX[p] - ox) * ix, t2 = (BX[p + 3] - ox) * ix, tn, tf;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      tn = t1; tf = t2;
      t1 = (BX[p + 1] - oy) * iy; t2 = (BX[p + 4] - oy) * iy;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) tn = t1;
      if (t2 < tf) tf = t2;
      if (tn > tf) continue;
      t1 = (BX[p + 2] - oz) * iz; t2 = (BX[p + 5] - oz) * iz;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) tn = t1;
      if (t2 < tf) tf = t2;
      if (tn <= tf && tf > 1e-6 && tn < tmax) return true;
    }
    return false;
  }
  const inside = (x, y, z) => { for (let p = 0; p < NB * 6; p += 6) if (x >= BX[p] && x <= BX[p + 3] && y >= BX[p + 1] && y <= BX[p + 4] && z >= BX[p + 2] && z <= BX[p + 5]) return true; return false; };

  // ---- how light each baked surface is (its colour times the average of its picture), for the bounce
  const avgCache = new Map();
  function average(tex) {
    if (!tex?.image) return [1, 1, 1];
    if (avgCache.has(tex)) return avgCache.get(tex);
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.drawImage(tex.image, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data, s = [0, 0, 0], f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    for (let i = 0; i < d.length; i += 4) { s[0] += f(d[i]); s[1] += f(d[i + 1]); s[2] += f(d[i + 2]); }
    const out = s.map(v => v / (d.length / 4)); avgCache.set(tex, out); return out;
  }
  // the concrete pictures load after the page starts: wait for them
  for (let i = 0; i < 200; i++) { if (V.stage.baked.every(m => { const t = m.material.userData.bakeMap || m.material.map; return !t || (t.image && t.image.width); })) break; await new Promise(r => setTimeout(r, 100)); }
  const albedoOf = m => {
    const mat = m.material, a = average(mat.userData.bakeMap || mat.map), k = mat.userData.bakeTint;
    return k ? a.map(v => v * k) : a.map((v, i) => v * lin(mat.color)[i]);
  };

  // ---- the texels
  const S = B.size, charts = B.charts, NC = charts.length;
  const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), m3 = new THREE.Matrix3();
  const face = new Int32Array(NB * 6).fill(-1);       // box, face -> chart
  const cInfo = [];
  let total = 0;
  for (let ci = 0; ci < NC; ci++) {
    const c = charts[ci], M = c.m.matrixWorld, local = (u, v) => { const p = [0, 0, 0]; p[c.a] = c.s * c.d / 2; p[c.b] = (u - 0.5) * c.w; p[c.c] = (v - 0.5) * c.h; return v3.set(p[0], p[1], p[2]).applyMatrix4(M).toArray(); };
    const o = local(0, 0), pu = local(1, 0), pv = local(0, 1), U = pu.map((x, i) => x - o[i]), W = pv.map((x, i) => x - o[i]);
    const nl = [0, 0, 0]; nl[c.a] = c.s;
    const n = n3.set(nl[0], nl[1], nl[2]).applyMatrix3(m3.getNormalMatrix(M)).normalize().toArray().map(x => Math.round(x));
    const ax = n.findIndex(x => x !== 0), k = occMesh.indexOf(c.m);
    if (k < 0 || ax < 0) throw new Error('a baked surface is not among the boxes');
    face[k * 6 + ax * 2 + (n[ax] < 0 ? 1 : 0)] = ci;
    cInfo.push({o, U, W, n, uu: U[0] * U[0] + U[1] * U[1] + U[2] * U[2], ww: W[0] * W[0] + W[1] * W[1] + W[2] * W[2], alb: albedoOf(c.m), first: total});
    total += c.nx * c.ny;
  }
  const px = new Float32Array(total * 3), ok = new Uint8Array(total), chartOf = new Uint16Array(total);
  let valid = 0;
  for (let ci = 0; ci < NC; ci++) {
    const c = charts[ci], I = cInfo[ci];
    for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) {
      // a texel on the rim of its face is taken a quarter of a texel in, so it is not on the neighbouring wall
      const u = Math.min(Math.max(i, 0.25), c.nx - 1.25) / (c.nx - 1), v = Math.min(Math.max(j, 0.25), c.ny - 1.25) / (c.ny - 1), t = I.first + j * c.nx + i;
      for (let k = 0; k < 3; k++) px[t * 3 + k] = I.o[k] + I.U[k] * u + I.W[k] * v + I.n[k] * 1e-3;
      chartOf[t] = ci;
      // inside another box (a wall behind a column, the floor under one): no light of its own, filled in from its neighbours later
      ok[t] = inside(px[t * 3], px[t * 3 + 1], px[t * 3 + 2]) ? 0 : 1;
      valid += ok[t];
    }
  }
  say(total + ' texels, ' + valid + ' in the open, ' + S + ' px picture');

  // ---- the sky, as the page draws it (skyColour in ui/studio-next.js), and the water under it
  const sk = V.sky, C = k => lin(sk[k].value), zen = C('zen'), mid = C('mid'), hor = C('hor'), low = C('low'), sunc = C('sun'), glow = sk.glow.value;
  const sd3 = sk.dir.value.clone().normalize(), sat = x => Math.min(1, Math.max(0, x)), mix = (a, b, t) => a + (b - a) * t;
  const out3 = [0, 0, 0];
  function skyAt(dx, dy, dz) {
    let k = O.sky;
    if (dy < 0) { dy = Math.max(-dy, 0.004); k *= 0.62; }       // the bay mirrors the sky, a little darker
    const s = Math.max(dx * sd3.x + dy * sd3.y + dz * sd3.z, 0), a = sat(dy * 7), b = Math.pow(sat((dy - 0.06) * 1.4), 0.6);
    const g = (Math.pow(s, 90) * 0.45 + Math.pow(s, 8) * 0.16) * glow;      // the glow round the sun; its disc is the live sun's business
    for (let i = 0; i < 3; i++) out3[i] = Math.min(6, (mix(mix(hor[i], mid[i], a), zen[i], b) + sunc[i] * g) * k + (k < O.sky ? low[i] * 0.25 * O.sky : 0));
    return out3;
  }

  // ---- the lamps: points spread evenly over each glowing box
  const rnd = (function () { let s = O.seed * 2654435761 >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  for (const L of lamps) {
    const g = L.o.geometry.parameters, d = [g.width, g.height, g.depth || 0], M = L.o.matrixWorld, nm = m3.getNormalMatrix(M).clone();
    const faces = [];
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const b = (a + 1) % 3, c = (a + 2) % 3; if (d[b] * d[c] > 0) faces.push({a, s, b, c, area: d[b] * d[c]}); }
    L.area = faces.reduce((x, f) => x + f.area, 0);
    // a point every two centimetres or so along a long lamp, laid in order along it: taking every n-th point then
    // spreads the rays evenly down its length
    const want = Math.min(4096, Math.max(256, Math.ceil(Math.max(...d) / 0.02) * 4)), p3 = [], n3s = [];
    for (const f of faces) {
      const nf = Math.max(1, Math.round(want * f.area / L.area)), long = d[f.b] >= d[f.c] ? f.b : f.c, short = long === f.b ? f.c : f.b;
      const n = [0, 0, 0]; n[f.a] = f.s; const nw = n3.set(n[0], n[1], n[2]).applyMatrix3(nm).normalize().toArray();
      for (let i = 0; i < nf; i++) {
        const p = [0, 0, 0]; p[f.a] = f.s * d[f.a] / 2; p[long] = ((i + 0.5) / nf - 0.5) * d[long]; p[short] = d[short] < 0.06 ? 0 : (halton(i + 1, 2) - 0.5) * d[short];     // a thin lamp: points down its middle (off the middle, the wall beside it came out blotchy)
        p3.push(...v3.set(p[0], p[1], p[2]).applyMatrix4(M).toArray()); n3s.push(...nw);
      }
    }
    L.p = new Float32Array(p3); L.n = new Float32Array(n3s); L.count = p3.length / 3;
    L.box = box3.setFromObject(L.o, true).clone();
  }

  // ---- pass 1: for every texel, the lamps' light, the sky's light, the sun's patch, and what each bounce ray lands on
  const N = O.rays, lampE = new Float32Array(total * 3), skyE = new Float32Array(total * 3), sunE = new Float32Array(total * 3), seen = new Int32Array(total * N).fill(-1);
  const dirs = new Float32Array(N * 3);                // spread over the half sphere, more of them near the normal (cosine weighted)
  for (let i = 0; i < N; i++) { const r = Math.sqrt((i + 0.5) / N), a = i * 2.399963229728653; dirs[i * 3] = r * Math.cos(a); dirs[i * 3 + 1] = r * Math.sin(a); dirs[i * 3 + 2] = Math.sqrt(1 - r * r); }
  const sunDir = T.top ? null : new THREE.Vector3(...T.dir).normalize(), sunCol = T.top ? null : lin(new THREE.Color(T.sunC)).map(v => v * T.sunI * O.sun);
  // a lamp counts as no nearer than this (squared metres): right against a lamp the few points that stand for it would
  // show as bright specks, and the glow at the lamp itself is drawn by the page anyway (bloom)
  const NEAR = 0.12 * 0.12;
  const want = new Float32Array(lamps.length), close = new Uint8Array(lamps.length);
  let last = performance.now();
  for (let t = 0; t < total; t++) {
    if (!ok[t]) continue;
    const I = cInfo[chartOf[t]], n = I.n, ox = px[t * 3], oy = px[t * 3 + 1], oz = px[t * 3 + 2];
    const ul = Math.sqrt(I.uu), wl = Math.sqrt(I.ww), tx = I.U[0] / ul, ty = I.U[1] / ul, tz = I.U[2] / ul, bx = I.W[0] / wl, by = I.W[1] / wl, bz = I.W[2] / wl;
    // the lamps: more rays to the ones that matter most here
    let sum = 0;
    for (let l = 0; l < lamps.length; l++) {
      const L = lamps[l], LP = L.count, hop = Math.max(1, LP >> 5); let e = 0, m = 0;
      // within a metre and a half of a lamp a few rays would mostly miss its near end and now and then hit it (specks):
      // there the lamp always gets plenty, spread down its length
      close[l] = L.box.distanceToPoint(v3.set(ox, oy, oz)) < 1.5 ? 1 : 0;
      for (let s = hop >> 1; s < LP; s += hop, m++) {
        const dx = L.p[s * 3] - ox, dy = L.p[s * 3 + 1] - oy, dz = L.p[s * 3 + 2] - oz, d2 = Math.max(dx * dx + dy * dy + dz * dz, NEAR), d = Math.sqrt(d2);
        const cr = (dx * n[0] + dy * n[1] + dz * n[2]) / d, ce = -(dx * L.n[s * 3] + dy * L.n[s * 3 + 1] + dz * L.n[s * 3 + 2]) / d;
        if (cr > 0 && ce > 0) e += cr * ce / d2;
      }
      want[l] = e / m * L.area * (L.Le[0] + L.Le[1] + L.Le[2]); sum += want[l];
    }
    if (sum > 0) for (let l = 0; l < lamps.length; l++) {
      if (want[l] <= sum * 0.002 && !close[l]) continue;
      const L = lamps[l], LP = L.count, k = Math.min(LP, Math.max(close[l] ? 192 : 4, Math.round(want[l] / sum * O.lampRays))), stride = LP / k, start = rnd() * stride;
      let e = 0;
      for (let j = 0; j < k; j++) {
        const s = Math.floor(start + j * stride) % LP;
        const dx = L.p[s * 3] - ox, dy = L.p[s * 3 + 1] - oy, dz = L.p[s * 3 + 2] - oz, r2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(r2), d2 = Math.max(r2, NEAR);
        const cr = (dx * n[0] + dy * n[1] + dz * n[2]) / d, ce = -(dx * L.n[s * 3] + dy * L.n[s * 3 + 1] + dz * L.n[s * 3 + 2]) / d;
        if (cr <= 0 || ce <= 0) continue;
        if (!blocked(ox, oy, oz, dx / d, dy / d, dz / d, d - 2e-3)) e += cr * ce / d2;
      }
      e *= L.area / k;
      for (let i = 0; i < 3; i++) lampE[t * 3 + i] += e * L.Le[i];
    }
    // the sun's patch (only used as a source of bounce light)
    if (sunDir) {
      const c = sunDir.x * n[0] + sunDir.y * n[1] + sunDir.z * n[2];
      if (c > 0 && !blocked(ox, oy, oz, sunDir.x, sunDir.y, sunDir.z, 1e9)) for (let i = 0; i < 3; i++) sunE[t * 3 + i] = sunCol[i] * c;
    }
    // the half sphere above the texel: sky where a ray gets out, else the texel it lands on
    const rot = rnd() * 6.283185307, ca = Math.cos(rot), sa = Math.sin(rot);
    let s0 = 0, s1 = 0, s2 = 0;
    for (let r = 0; r < N; r++) {
      const lx = dirs[r * 3] * ca - dirs[r * 3 + 1] * sa, ly = dirs[r * 3] * sa + dirs[r * 3 + 1] * ca, lz = dirs[r * 3 + 2];
      const dx = tx * lx + bx * ly + n[0] * lz || 1e-9, dy = ty * lx + by * ly + n[1] * lz || 1e-9, dz = tz * lx + bz * ly + n[2] * lz || 1e-9;
      const d = trace(ox, oy, oz, dx, dy, dz, 1e9);
      if (hitBox < 0) { const c = skyAt(dx, dy, dz); s0 += c[0]; s1 += c[1]; s2 += c[2]; seen[t * N + r] = -2; continue; }
      const ci = face[hitBox * 6 + hitFace];
      if (ci < 0) continue;                              // something dark that is not baked (the feature wall, a lamp's housing)
      const H = cInfo[ci], c = charts[ci], hx = ox + dx * d - H.o[0], hy = oy + dy * d - H.o[1], hz = oz + dz * d - H.o[2];
      const i = Math.min(c.nx - 1, Math.max(0, Math.round((hx * H.U[0] + hy * H.U[1] + hz * H.U[2]) / H.uu * (c.nx - 1))));
      const j = Math.min(c.ny - 1, Math.max(0, Math.round((hx * H.W[0] + hy * H.W[1] + hz * H.W[2]) / H.ww * (c.ny - 1))));
      seen[t * N + r] = H.first + j * c.nx + i;
    }
    skyE[t * 3] = s0 * Math.PI / N; skyE[t * 3 + 1] = s1 * Math.PI / N; skyE[t * 3 + 2] = s2 * Math.PI / N;
    if (performance.now() - last > 4000) { last = performance.now(); say(Math.round(t / total * 100) + '%'); await new Promise(r => setTimeout(r, 0)); }
  }
  say('rays done, ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s');

  // ---- smoothing inside a patch (never across its edge, never from a texel that is inside a wall)
  function blur(a, radius, times = 1) {
    const b = new Float32Array(a.length);
    for (let pass = 0; pass < times; pass++) for (const horizontal of [true, false]) {
      for (let ci = 0; ci < NC; ci++) {
        const c = charts[ci], f = cInfo[ci].first;
        for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) {
          const t = f + j * c.nx + i;
          if (!ok[t]) continue;
          let w = 0, s0 = 0, s1 = 0, s2 = 0;
          for (let k = -radius; k <= radius; k++) {
            const ii = horizontal ? i + k : i, jj = horizontal ? j : j + k;
            if (ii < 0 || jj < 0 || ii >= c.nx || jj >= c.ny) continue;
            const u = f + jj * c.nx + ii;
            if (!ok[u]) continue;
            const g = Math.exp(-k * k / (radius * radius * 0.5 + 0.01));
            w += g; s0 += a[u * 3] * g; s1 += a[u * 3 + 1] * g; s2 += a[u * 3 + 2] * g;
          }
          b[t * 3] = s0 / w; b[t * 3 + 1] = s1 / w; b[t * 3 + 2] = s2 / w;
        }
      }
      a.set(b);
    }
    return a;
  }
  blur(lampE, 2); blur(skyE, 2);

  // ---- pass 2: the bounces. Each round, a texel gathers what the texels it sees gave off the round before
  const alb = t => cInfo[chartOf[t]].alb;
  let give = new Float32Array(total * 3);              // what each texel receives in all (the source of the next bounce)
  for (let i = 0; i < total * 3; i++) give[i] = lampE[i] + skyE[i] + sunE[i];
  const ind = new Float32Array(total * 3);
  for (let b = 0; b < O.bounces; b++) {
    const next = new Float32Array(total * 3);
    for (let t = 0; t < total; t++) {
      if (!ok[t]) continue;
      let s0 = 0, s1 = 0, s2 = 0;
      for (let r = 0, p = t * N; r < N; r++, p++) {
        const u = seen[p];
        if (u < 0 || !ok[u]) continue;
        const a = alb(u);
        s0 += give[u * 3] * a[0]; s1 += give[u * 3 + 1] * a[1]; s2 += give[u * 3 + 2] * a[2];
      }
      next[t * 3] = s0 / N * O.bounce; next[t * 3 + 1] = s1 / N * O.bounce; next[t * 3 + 2] = s2 / N * O.bounce;
    }
    blur(next, 3);
    for (let i = 0; i < total * 3; i++) { ind[i] = next[i]; give[i] = lampE[i] + skyE[i] + sunE[i] + next[i]; }
    await new Promise(r => setTimeout(r, 0));
  }
  blur(ind, 3);
  const E = new Float32Array(total * 3);
  for (let i = 0; i < total * 3; i++) E[i] = lampE[i] + skyE[i] + ind[i];

  // ---- texels inside walls take the light of their neighbours in the open, so nothing dark leaks along an edge
  const filled = ok.slice();
  for (let round = 0; round < 64; round++) {
    let left = 0; const add = [];
    for (let ci = 0; ci < NC; ci++) {
      const c = charts[ci], f = cInfo[ci].first;
      for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) {
        const t = f + j * c.nx + i;
        if (filled[t]) continue;
        let w = 0, s0 = 0, s1 = 0, s2 = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= c.nx || jj >= c.ny) continue;
          const u = f + jj * c.nx + ii;
          if (filled[u]) { w++; s0 += E[u * 3]; s1 += E[u * 3 + 1]; s2 += E[u * 3 + 2]; }
        }
        if (w) add.push(t, s0 / w, s1 / w, s2 / w); else left++;
      }
    }
    for (let k = 0; k < add.length; k += 4) { const t = add[k]; filled[t] = 1; E[t * 3] = add[k + 1]; E[t * 3 + 1] = add[k + 2]; E[t * 3 + 2] = add[k + 3]; }
    if (!left || !add.length) break;
  }

  // ---- the picture: 8 bits, stored like a photo (sRGB curve) so the dark end keeps its steps; one brightness scale for the file
  const lum = [];
  for (let t = 0; t < total; t += 3) if (ok[t]) lum.push(Math.max(E[t * 3], E[t * 3 + 1], E[t * 3 + 2]));
  lum.sort((a, b) => a - b);
  const pc = p => lum[Math.min(lum.length - 1, Math.floor(lum.length * p))];
  const scale = O.scale || Math.max(0.5, Math.min(pc(0.998), pc(0.5) * 24));
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S), D = img.data, P = B.pad;
  const enc = v => { v = Math.min(1, Math.max(0, v / scale)); return (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255; };
  for (let i = 3; i < D.length; i += 4) D[i] = 255;
  for (let ci = 0; ci < NC; ci++) {
    const c = charts[ci], f = cInfo[ci].first;
    for (let y = -P; y < c.ny + P; y++) for (let x = -P; x < c.nx + P; x++) {       // the rim of a patch is repeated outward into the gap round it
      const t = f + Math.min(c.ny - 1, Math.max(0, y)) * c.nx + Math.min(c.nx - 1, Math.max(0, x)), o = ((c.y + y) * S + c.x + x) * 4;
      for (let k = 0; k < 3; k++) D[o + k] = Math.min(255, Math.max(0, Math.floor(enc(E[t * 3 + k]) + rnd())));     // a little noise instead of bands
    }
  }
  g.putImageData(img, 0, 0);
  const mean = k => { let s = 0, n = 0; for (let t = 0; t < total; t++) if (ok[t]) { s += k[t * 3] + k[t * 3 + 1] + k[t * 3 + 2]; n++; } return +(s / n / 3).toFixed(4); };
  const stats = {tod, size: S, texels: total, open: valid, scale: +scale.toFixed(4), seconds: +((performance.now() - t0) / 1000).toFixed(1),
    mean: {lamps: mean(lampE), sky: mean(skyE), sun: mean(sunE), bounce: mean(ind), all: mean(E)}, p50: +pc(0.5).toFixed(4), p99: +pc(0.99).toFixed(4), max: +pc(1).toFixed(2)};
  // how bright each big surface came out (to judge a change of the options by)
  stats.faces = charts.map((c, ci) => { let e = 0, l = 0, k = 0, b = 0, n = 0; for (let t = cInfo[ci].first; t < cInfo[ci].first + c.nx * c.ny; t++) if (ok[t]) { e += E[t * 3 + 1]; l += lampE[t * 3 + 1]; k += skyE[t * 3 + 1]; b += ind[t * 3 + 1]; n++; }
    return {at: c.m.position.toArray().map(v => +v.toFixed(1)).join(), n: cInfo[ci].n.join(''), area: +(c.w * c.h).toFixed(0), all: +(e / n).toFixed(3), lamps: +(l / n).toFixed(3), sky: +(k / n).toFixed(3), bounce: +(b / n).toFixed(3)}; }).filter(f => f.area >= 20);
  say(JSON.stringify(stats));
  return {stats, webp: cv.toDataURL('image/webp', O.quality), png: O.png ? cv.toDataURL('image/png') : null};
};
