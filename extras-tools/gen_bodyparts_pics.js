// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* The pictures of eyes, eyebrows, lashes, beards and teeth on the Face and body page: this app's own 3D view, one part at a
   time on the head it belongs to, seen from close by (run inside the Outfit editor by a script that takes the pictures;
   window.__bp is the view's inside: template, instance, putBaseHair, M, view, base).
   Parts with a public 3D file are drawn from it. The others are made from the nearest one of their kind, with the length and
   the curl their name says, or bent to the shape it says; the page marks them. Metres, in the space the files share. */
(() => {
  const b = window.__bp, HOST = 'https://savegarage.dev/assets3d/';
  const smooth = (a, c, x) => { const t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t); };
  const dice = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const BP = window.BP = {on: [], at: null, aim: null};

  // ---- a file of strands, changed by make(strands) when given: strands = [{o, pts: [vertex numbers], pos}]
  async function read(path, v) {
    for (const tier of ['hd/', '']) {
      const r = await fetch(HOST + tier + path, {credentials: 'omit', referrerPolicy: 'no-referrer'}).catch(() => null);
      if (r?.ok) { BP.tier = tier ? 'hd' : 'web'; return v.parse(await r.arrayBuffer(), {meshopt: true}); }
    }
    throw new Error('no file ' + path);
  }
  function strands(root, H) {
    const out = [];
    root.traverse(o => {
      if (!o.isLineSegments && !o.isLine) return;
      const ix = H.lineIndex(o), pos = o.geometry.getAttribute('position'); let cur = null;
      for (let i = 0; i < ix.length; i += 2) { if (!cur || cur.pts[cur.pts.length - 1] !== ix[i]) out.push(cur = {o, pos, pts: [ix[i]], slot: H.slotOf(o)}); cur.pts.push(ix[i + 1]); }
    });
    return out;
  }
  const P = (s, i) => [s.pos.getX(s.pts[i]), s.pos.getY(s.pts[i]), s.pos.getZ(s.pts[i])], put = (s, i, p) => s.pos.setXYZ(s.pts[i], ...p);
  // the strands left out go from the file's list of lines
  function sift(all) {
    const by = new Map(); for (const s of all) { if (!by.has(s.o)) by.set(s.o, []); by.get(s.o).push(s); }
    for (const [o, list] of by) { if (!list.some(s => s.gone)) continue; const ix = []; for (const s of list) if (!s.gone) for (let i = 1; i < s.pts.length; i++) ix.push(s.pts[i - 1], s.pts[i]); if (ix.length) o.geometry.setIndex(ix); else o.parent.remove(o); }
  }

  BP.roots = new Map();
  BP.load = async (path, make = null, name = '') => {
    const M = b.M(), url = HOST + path + (name ? '#' + name : '');
    return b.template({url, meshopt: true, make: async v => {
      const o = await read(path, v);
      if (!make) return o;
      const all = strands(o, M.H), was = all.map(s => P(s, 0));
      make(all, o); sift(all);
      BP.roots.set(url, Float32Array.from(all.flatMap((s, i) => (s.gone || !(s.slot === 'brows' || was[i][1] > .7095) ? [] : [...was[i], ...P(s, 0)]))));
      o.traverse(x => { if (x.geometry?.attributes.position) x.geometry.attributes.position.needsUpdate = true; });
      return o;
    }}, 'hd', {});
  };
  // the head with these parts: [[path, only these kinds or null, make, name]]
  BP.wear = async list => {
    const got = [];
    for (const [i, [path, only, make, name]] of list.entries()) got.push({slot: 'bp' + i, entry: await BP.load(path, make, name), tier: 'hd', only: only || undefined, from: BP.roots.get(HOST + path + (name ? '#' + name : ''))});
    b.putBaseHair(got, {fade: false});
    if (b.view().slots.has('base-brow')) b.view().removeSlot('base-brow', false);
    // what the save has them wear of the same kinds stays out of the picture; a pair of brows is drawn finer from close by,
    // and the ones painted on the skin stay hidden where the real ones were
    for (const [k, slot] of b.view().slots) slot.root.traverse(o => {
      const kind = o.userData?.sgHair, mine = /^bp(\d)/.exec(k), at = mine && got[mine[1]], u = o.material?.uniforms, g = o.geometry;
      if (!kind) return;
      o.visible = !!at && (!at.only || at.only.includes(kind)); o.userData.sgHidden = !o.visible;
      if (!at || kind !== 'brows' || !u || g.userData.sgLod?.on) return;
      if (!g.userData.bpFine) { g.userData.bpFine = 1; u.sgTone.value = .78; u.sgWidth.value *= .7; }
      g.userData.sgBrow = 1; if (at.from?.length) g.userData.sgRoots = at.from;
    });
    if (b.view().base?.uniforms?.sgBrow || b.base?.()?.uniforms?.sgBrow) (b.base?.() || b.view().base).uniforms.sgBrow.value = 1;
    b.view().render();
    return got.map(x => x.entry.segs);
  };

  // ---- the camera: `to` is a point of the head as the files have it, `from` how far off it the eye is, `wide` metres across the picture
  function headMatrix() {
    const {THREE} = b.M(); let m = null;
    b.view().base.root.updateMatrixWorld(true);
    b.view().base.root.traverse(o => { if (m || !o.isSkinnedMesh) return; const i = o.skeleton.bones.findIndex(x => x.name === 'SKEL_Head'); if (i >= 0) m = new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[i].matrixWorld, o.skeleton.boneInverses[i]); });
    return m;
  }
  BP.cam = (to, from, wide) => {
    const {THREE} = b.M(), v = b.view(), m = headMatrix(), t = new THREE.Vector3(...to).applyMatrix4(m), c = v.camera, el = v.renderer.domElement;
    const dir = new THREE.Vector3(...from).transformDirection(m), px = el.clientHeight, fov = THREE.MathUtils.degToRad(c.fov);
    // (the picture is BP.size dots of the view's height)
    const far = wide * px / BP.size / (2 * Math.tan(fov / 2));
    v.controls.minDistance = 0.001; v.controls.enableDamping = false; c.near = 0.01; c.updateProjectionMatrix();
    v.controls.target.copy(t); c.position.copy(t).addScaledVector(dir, far); v.controls.update(); BP.aim = t; v.render();
    return [far, c.fov, px];
  };
  BP.size = 480;
  BP.box = () => { const v = b.view(), r = v.renderer.domElement.getBoundingClientRect(), q = BP.aim.clone().project(v.camera); return [r.x + (q.x + 1) / 2 * r.width - BP.size / 2, r.y + (1 - q.y) / 2 * r.height - BP.size / 2, BP.size, BP.size]; };
  BP.bare = () => { const s = document.createElement('style'); s.textContent = 'body *{visibility:hidden!important} canvas{visibility:visible!important}'; document.head.append(s); };
  BP.hide = names => { b.view().base.root.traverse(o => { if (o.isMesh && names.test(o.name)) o.visible = false; }); };
  BP.extent = async path => { const M = b.M(), o = await read(path, b.view()), all = strands(o, M.H), k = {}; for (const s of all) { const e = (k[s.slot] ||= {n: 0, lo: [9, 9, 9], hi: [-9, -9, -9], long: 0, pts: s.pts.length}), p = P(s, 0); e.n++; p.forEach((x, i) => { e.lo[i] = +Math.min(e.lo[i], x).toFixed(4); e.hi[i] = +Math.max(e.hi[i], x).toFixed(4); }); const q = P(s, s.pts.length - 1); e.long += Math.hypot(...q.map((x, i) => x - p[i])); } for (const e of Object.values(k)) e.long = +(e.long / e.n).toFixed(4); return {tier: BP.tier, k}; };

  // ---- changes: longer or shorter from the root, curled, only some of the roots, let down below the chin
  BP.makers = {
    long: k => all => { for (const s of all) { const r = P(s, 0); for (let i = 1; i < s.pts.length; i++) put(s, i, P(s, i).map((x, j) => r[j] + (x - r[j]) * k)); } },
    curl: (size, turns) => all => { const rnd = dice(4711); for (const s of all) { const a = rnd() * 6.283, way = rnd() < .5 ? -1 : 1, n = s.pts.length - 1; for (let i = 1; i <= n; i++) { const t = i / n, w = a + way * turns * 6.283 * t, r = size * Math.sqrt(t), p = P(s, i); put(s, i, [p[0] + Math.cos(w) * r, p[1] + Math.sin(w) * r, p[2] + Math.sin(w * .7 + a) * r * .6]); } } },
    keep: f => all => { for (const s of all) if (!f(P(s, 0), s)) s.gone = true; },
    drop: (f, down, narrow = 0) => all => { for (const s of all) { const r = P(s, 0), k = f(r); if (k <= 0) continue; const n = s.pts.length - 1; for (let i = 1; i <= n; i++) { const t = i / n, p = P(s, i); put(s, i, [p[0] * (1 - narrow * k * t), p[1] - down * k * t * t, p[2] + down * .1 * k * t]); } } },
    all: (...fs) => (all, o) => fs.forEach(f => f(all, o)),
    // eyebrows bent along another line: shape 'flat', 'round' or 'angle', k how long
    brow: (shape, k, thin = 1, is = s => s.slot === 'brows') => all => {
      for (const side of [-1, 1]) {
        const mine = all.filter(s => !s.gone && is(s) && Math.sign(P(s, 0)[0]) === side); if (!mine.length) continue;
        const xs = mine.map(s => Math.abs(P(s, 0)[0])).sort((x, y) => x - y), lo = xs[Math.floor(xs.length * .02)], hi = xs[Math.floor(xs.length * .98)], N = 24, sum = new Float64Array(N + 1), cnt = new Float64Array(N + 1);
        for (const s of mine) { const p = P(s, 0), j = Math.round(Math.min(1, Math.max(0, (Math.abs(p[0]) - lo) / (hi - lo))) * N); sum[j] += p[1]; cnt[j]++; }
        const mid = [...sum].map((x, i) => cnt[i] ? x / cnt[i] : NaN); for (let i = 1; i <= N; i++) if (Number.isNaN(mid[i])) mid[i] = mid[i - 1]; if (Number.isNaN(mid[0])) mid[0] = mid[1];
        const line = mid.map((_, i) => { let s = 0, n = 0; for (let d = -3; d <= 3; d++) if (mid[i + d] !== undefined) { s += mid[i + d]; n++; } return s / n; });
        const now = u => { const x = Math.min(N, Math.max(0, u * N)), i = Math.min(N - 1, Math.floor(x)); return line[i] + (line[i + 1] - line[i]) * (x - i); };
        const y0 = line[0], top = Math.max(...line) - y0, want = {flat: u => y0 + .0012 + .0012 * u - .0016 * smooth(.7, 1, u), round: u => y0 + top * .95 * Math.sin(Math.PI * Math.min(1, .06 + .82 * u)) - .0022 * smooth(.6, 1, u), angle: u => y0 + (u < .66 ? 1.2 * top * u / .66 : 1.2 * top * (1 - 1.5 * (u - .66)))}[shape];
        for (const s of mine) { const r = P(s, 0), u = (Math.abs(r[0]) - lo) / (hi - lo), dx = side * (lo + (Math.abs(r[0]) - lo) * k) - r[0], v = r[1] - now(u), dy = want(u) + v * thin - r[1], back = -.35 * Math.max(0, Math.abs(r[0] + dx) - Math.abs(r[0])) - .1 * dy; for (let i = 0; i < s.pts.length; i++) { const p = P(s, i); put(s, i, [p[0] + dx, p[1] + dy, p[2] + back]); } }
      }
    },
    // lashes swept out: short at the nose, long and turned outwards at the corner
    cat: all => { const m = {}; all = all.filter(s => !s.gone); for (const s of all) { const p = P(s, 0), k = Math.sign(p[0]); (m[k] ||= [9, -9]); m[k] = [Math.min(m[k][0], Math.abs(p[0])), Math.max(m[k][1], Math.abs(p[0]))]; } for (const s of all) { const r = P(s, 0), side = Math.sign(r[0]), [lo, hi] = m[side], u = (Math.abs(r[0]) - lo) / (hi - lo), k = .5 + .8 * u * u, n = s.pts.length - 1; for (let i = 1; i <= n; i++) { const t = i / n, q = P(s, i).map((x, j) => r[j] + (x - r[j]) * k); q[0] += side * .0042 * u * u * t; q[1] += .0006 * u * u * t * t; put(s, i, q); } } },
    // lashes: how much longer in the middle and at the corners
    lash: (middle, corner) => all => { const m = {}; all = all.filter(s => !s.gone); for (const s of all) { const p = P(s, 0), k = Math.sign(p[0]); (m[k] ||= [9, -9]); m[k] = [Math.min(m[k][0], Math.abs(p[0])), Math.max(m[k][1], Math.abs(p[0]))]; } for (const s of all) { const r = P(s, 0), [lo, hi] = m[Math.sign(r[0])], u = (Math.abs(r[0]) - lo) / (hi - lo), k = corner + (middle - corner) * Math.sin(Math.PI * u); for (let i = 1; i < s.pts.length; i++) put(s, i, P(s, i).map((x, j) => r[j] + (x - r[j]) * k)); } }};
  // ---- a mesh by itself (teeth): the person and what they wear out of sight
  BP.alone = async (path, on = true) => {
    const v = b.view(), M = b.M();
    for (const s of v.slots.values()) s.root.visible = !on;
    v.base.root.visible = !on;
    if (BP.solo) { v.scene.remove(BP.solo); BP.solo = null; }
    if (on) { const e = await BP.load(path); BP.solo = b.instance(e, M.L.pieceUniforms(M.THREE)); v.scene.add(BP.solo); BP.solo.updateMatrixWorld(true); const B3 = new M.THREE.Box3().setFromObject(BP.solo); v.render(); return [B3.min.toArray(), B3.max.toArray()]; }
    v.render();
  };
  // the camera on a point of the room
  BP.look = (to, from, wide) => { const {THREE} = b.M(), v = b.view(), c = v.camera, t = new THREE.Vector3(...to), far = wide * v.renderer.domElement.clientHeight / BP.size / (2 * Math.tan(THREE.MathUtils.degToRad(c.fov) / 2)); v.controls.minDistance = 0.001; c.near = 0.01; c.updateProjectionMatrix(); v.controls.target.copy(t); c.position.copy(t).addScaledVector(new THREE.Vector3(...from).normalize(), far); v.controls.update(); BP.aim = t; v.render(); };
  // ---- the pictures: [name, who, what is worn, the view]
  const K = BP.makers, J = 'wardrobe/jason/hair/', LU = 'wardrobe/lucia/hair/';
  // (his brows are in his lashes' file; the file called brows is the stubble of his head)
  const JL = [J + '5d08bce5_bf639a8546d0b208.glb', ['lashes']], JB = [JL[0], ['brows']], his = s => P(s, 0)[1] > .7095, JH = ['characters/jason/base_hair.glb', ['hair']];
  // the line of his jaw, from under the ear to the chin
  const jaw = p => .562 + Math.max(0, .108 - p[2]) / .1 * .083, lip = p => p[1] > .628 && Math.abs(p[0]) < .034;
  BP.VIEW = {beard: [[0, .574, .085], [.42, .04, 1], .2], brows: {jason: [[.034, .7035, .09], [.12, .02, 1], .066], lucia: [[.031, .6045, .088], [.12, .02, 1], .062]}, lashes: {jason: [[.034, .6995, .09], [.3, .1, 1], .046], lucia: [[.031, .599, .088], [.3, .1, 1], .046]}, eyes: {jason: [[.0325, .7015, .09], [.05, 0, 1], .04], lucia: [[.03, .601, .088], [.05, 0, 1], .04]}};
  BP.beard = async (file, make, name) => { await BP.wear([JH, JB, JL, ...(file ? [[J + file, null, make && make(K, jaw, lip), name]] : [])]); return BP.cam(...BP.VIEW.beard); };
  BP.jbrow = async (shape, k, thin) => { await BP.wear([JH, JL, [...JB, shape ? K.brow(shape, k, thin, his) : null, shape ? `brows ${shape} ${k}` : '']]); return BP.cam(...BP.VIEW.brows.jason); };
  BP.jlash = async (middle, corner) => { await BP.wear([JH, JB, [...JL, middle ? K.lash(middle, corner) : null, middle ? 'l' + middle : '']]); return BP.cam(...BP.VIEW.lashes.jason); };
  BP.her = async (list, view) => { await BP.wear([['characters/lucia/base_hair.glb', ['hair']], ...list.map(([f, m, n]) => [LU + f, null, m ? m(K) : null, n])]); return BP.cam(...BP.VIEW[view].lucia); };
  // teeth: the set by itself, a little from above
  BP.teeth = async (path, from = [.32, .2, 1], k = 1.32) => { const [lo, hi] = await BP.alone(path); BP.look(lo.map((x, i) => (x + hi[i]) / 2), from, k * Math.max(hi[0] - lo[0], hi[1] - lo[1])); return [lo, hi]; };
  return 'ok';
})();
