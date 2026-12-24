// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): Lucia and Jason the way the game shows them. This puts the parts together for viewer.js:
//   viewer-lamps.js  the light: lamps with a size, every one of them with a soft shadow
//   viewer-coat.js   what skin, eyes and clothes do with that light (viewer-cloth.js: the threads), viewer-hair.js the hair
//   viewer-film.js   the picture: every frame added to the ones before it
// and decides, frame by frame, how much of it the machine draws:
// - THE LAMPS LOOK ONLY AT WHAT IS IN VIEW (see), so a face gets shadows as fine as its size asks for.
// - WHILE THE VIEW TURNS the lamps turn with it and their shadows are made again, all of them on a quick card, a few a
//   frame on a slow one. While the character only breathes, two a frame. While all stands still the lamps wander over the
//   light they stand for, so the picture ends as if lit by one smooth light, and then nothing is drawn at all.
// - A PICTURE FOR THE PAGE (picture) is drawn beside the view, in passes, without touching it.
// three.js comes in as an argument.
export const NAME = 'viewer-live';
const GOLD = 0.61803398875, frac = x => x - Math.floor(x);
export const PICTURE = Object.freeze({hd: 28, web: 20, phone: 16});       // the passes of a picture
// Not on Simple, nor with a driver that draws in software (unless the 'still' preference asks for it), nor on a card that
// can't keep light in 16 bits: those draw as they always did
export function canLive(v, pref = null) {
  const x = v?.renderer?.extensions;
  if (!x || pref === false || !(x.has('EXT_color_buffer_float') || x.has('EXT_color_buffer_half_float'))) return false;
  return pref === true || (v.quality !== 'simple' && !v.software);
}

// v: the Viewer; parts: the modules above; shared: the hair's uniforms of this view; stage(): the lighting's stage object
export function createLive(THREE, v, {La, Fi, Cl, Co, H, L}, {phone = false, shared, stage = () => null, redraw = () => {}} = {}) {
  const r = v.renderer, kind = phone ? 'phone' : v.quality === 'hd' ? 'hd' : 'web';
  const lamps = La.createLamps(THREE, r, {phone, hd: kind === 'hd'}), film = Fi.createFilm(THREE, r, {kind}), trail = Fi.createTrail(THREE), tiles = Cl.tiles(THREE, r);
  const coat = Co.createCoat(THREE, {lamps: {U: lamps.U, PARS: La.PARS, LOOP: La.LOOP, AFTER: La.AFTER}, tick: shared.sgTick, look: L, cloth: Cl, tiles, skinWrap: L.SKIN_WRAP});
  lamps.hair = o => H.castMaterial(THREE, o, {deep: lamps.deep, res: lamps.res, end: La.CAST_END});
  v.vvLamps = lamps;                                    // (lighting.js puts the mood's lights in them)
  if (v.ground) { v.ground.material.dispose(); v.ground.material = lamps.floor; v.ground.receiveShadow = false; v.ground.onBeforeRender = lamps.floorNow; }
  if (v.lights) v.lights.visible = false;

  // ---- the part of the character in view, in the camera's own turn: across, up, towards it
  const V = {o: new THREE.Vector3(), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 1, 0), f: new THREE.Vector3(0, 0, 1), s: new THREE.Vector3(1, 1, 1)}, names = [...new Set(Fi.BODY.flat().filter(x => typeof x === 'string')), 'SKEL_L_Toe0', 'SKEL_R_Toe0', 'SKEL_L_Finger20', 'SKEL_R_Finger20'];
  const p = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(), PAD = [[0.15, 0.13, 0.17], [0.15, 0.2, 0.17]];
  let kept = null, shrinkAt = 0;                        // {lo, hi, yaw}
  function see(camera, now, exact = false) {
    camera.getWorldDirection(d);
    const yaw = Math.hypot(d.x, d.z) > 0.02 ? Math.atan2(-d.x, -d.z) : kept?.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    V.r.set(cs, 0, -sn); V.f.set(sn, 0, cs);
    const add = q => [q.dot(V.r), q.y, q.dot(V.f)].forEach((x, i) => { if (x < lo[i]) lo[i] = x; if (x > hi[i]) hi[i] = x; });
    for (const n of names) { const b = v.base?.bones.get(n); if (b) add(p.setFromMatrixPosition(b.matrixWorld)); }
    if (lo[0] > hi[0]) return null;
    for (let i = 0; i < 3; i++) { lo[i] -= PAD[0][i]; hi[i] += PAD[1][i]; }
    // cut to what the camera sees at the body's front and at its back
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1), e = camera.matrixWorld.elements, c = [camera.position.dot(V.r), camera.position.y, camera.position.dot(V.f)], see1 = [[1e9, 1e9], [-1e9, -1e9]];
    side.set(e[0], e[1], e[2]).multiplyScalar(t * camera.aspect); top.set(e[4], e[5], e[6]).multiplyScalar(t);
    let whole = false;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      p.copy(d).addScaledVector(side, x).addScaledVector(top, y);
      const ray = [p.dot(V.r), p.y, p.dot(V.f)];
      for (const z of [lo[2], hi[2]]) {
        const k = (z - c[2]) / ray[2];
        if (!(k > 0) || !Number.isFinite(k)) { whole = true; continue; }
        for (let i = 0; i < 2; i++) { const q = c[i] + ray[i] * k; see1[0][i] = Math.min(see1[0][i], q); see1[1][i] = Math.max(see1[1][i], q); }
      }
    }
    if (!whole) for (let i = 0; i < 2; i++) {
      const a = Math.max(lo[i], see1[0][i] - 0.05), b = Math.min(hi[i], see1[1][i] + 0.05);
      if (b - a > 0.05) { lo[i] = a; hi[i] = b; }
    }
    // what was looked at a moment ago serves on while it holds what is in view: every new part means new shadows
    if (!exact && kept && Math.abs(kept.yaw - yaw) < 0.004) {
      const inside = lo.every((x, i) => x >= kept.lo[i] - 0.004) && hi.every((x, i) => x <= kept.hi[i] + 0.004), much = kept.hi.some((x, i) => (x - kept.lo[i]) > (hi[i] - lo[i]) * 1.12 + 0.02);
      if (!inside || !much) shrinkAt = now + 140;
      if (inside && (!much || now < shrinkAt)) { put(kept.lo, kept.hi); return V; }
      if (!inside) for (let i = 0; i < 2; i++) { const g = (hi[i] - lo[i]) * 0.06; lo[i] -= g; hi[i] += g; }   // (the view is moving out: a little ahead of it)
    }
    if (!exact) kept = {lo, hi, yaw};
    put(lo, hi);
    return V;
  }
  function put(lo, hi) {
    const m = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2);
    V.o.set(0, 0, 0).addScaledVector(V.r, m[0]).addScaledVector(V.f, m[2]); V.o.y = m[1];
    V.s.set((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2);
  }

  // ---- a frame of the view
  const was = new THREE.Matrix4(), LIVE = [1, 1, 0.8, 0.6, 0.45];
  let seen = -1, hot = 0, movedAt = 0, slow = 0, sparse = false;
  const before = (i, w, h) => { shared.sgRes.value.set(w, h); shared.sgTick.value = frac(i * GOLD); };
  // posed: the character moved by itself (breathing). want: the milliseconds a frame may take
  function draw(scene, camera, {posed = false, fading = false, want = 11} = {}) {
    if (!v.base) return null;                           // nobody there yet: an ordinary frame
    const now = performance.now();
    v.root.updateMatrixWorld(); camera.updateMatrixWorld();
    stage()?.ready?.(r, camera);                        // the room for this camera, and its lamps turned with it
    const turned = !camera.matrixWorld.elements.every((x, i) => Math.abs(x - was.elements[i]) < 1e-6);
    if (turned) { was.copy(camera.matrixWorld); movedAt = now; }
    if (fading || (v.changedAt !== seen && !turned)) hot = 3; else if (hot) hot--;
    seen = v.changedAt;
    const S = stage()?.film?.() || {}, ms = film.watch.ms, quick = ms > 0 && ms < want * 0.6, still = !turned && !posed && !hot;
    // a card that stays slow with the smallest picture gets fewer lamps
    if (film.level >= Fi.SCALES.length - 1 && ms > want * 1.3) { if (++slow > 40 && !sparse) { sparse = true; lamps.set(undefined, 8); } } else slow = 0;
    if (still && !lamps.waiting && film.count > 8 && !film.done) lamps.spin(lamps.spun + 1);
    const budget = turned || hot ? (quick ? La.MAX : phone ? 3 : 4) : posed ? 2 : quick ? 4 : 2;
    shared.sgLive.value = LIVE[film.level];
    return film.frame(scene, camera, {passes: quick && still && film.count < 24 ? 2 : 1, changed: hot > 0, segments: () => trail.step(v.base, film.uniforms), before, want, ...S,
      first: () => lamps.frame([v.root], camera, see(camera, now), {budget, moved: posed || hot > 0})});
  }
  // whether another frame would still make the picture better
  const better = () => !film.done || lamps.waiting > 0;

  // ---- a picture beside the view: w x h dots seen by cam, passes frames of it averaged. around(f): runs f with what the
  // picture needs set for a moment (no room behind it). Answers a canvas, or null when the view is gone meanwhile
  let apart = null;
  async function picture(scene, cam, w, h, {passes = PICTURE[kind], around = f => f(), rest = () => new Promise(q => setTimeout(q, 0)), alive = () => true} = {}) {
    const mine = apart = Fi.createFilm(THREE, r, {kind, size: {w, h}});
    const out = new THREE.WebGLRenderTarget(w, h, {depthBuffer: false}), px = new Uint8Array(w * h * 4);
    try {
      let S = {};
      cam.updateMatrixWorld();
      for (let n = 0; n < passes;) {
        if (!alive() || !v.renderer || v.lost) return null;
        around(() => {
          v.root.updateMatrixWorld();
          stage()?.ready?.(r, cam); S = stage()?.film?.() || {};
          lamps.spin(n >> 2);
          const k = Math.min(4, passes - n);
          mine.frame(scene, cam, {passes: k, before, want: 1e9, ...S, silent: true, first: () => lamps.frame([v.root], cam, see(cam, 0, true), {budget: La.MAX, moved: n === 0})});
          n += k;
        });
        await rest();
      }
      if (!alive() || !v.renderer || v.lost) return null;
      const t = r.getRenderTarget(), auto = r.autoClear;
      try { mine.develop(out, S); } finally { r.setRenderTarget(t); r.autoClear = auto; }
      if (r.readRenderTargetPixelsAsync) await r.readRenderTargetPixelsAsync(out, 0, 0, w, h, px); else r.readRenderTargetPixels(out, 0, 0, w, h, px);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'), img = g.createImageData(w, h), row = w * 4;
      for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);      // (the card's rows run bottom up)
      // the colours came out times their share: a picture wants them whole
      for (let i = 0; i < img.data.length; i += 4) { const a = img.data[i + 3]; if (a > 0 && a < 255) for (let j = 0; j < 3; j++) img.data[i + j] = Math.min(255, img.data[i + j] * 255 / a); }
      g.putImageData(img, 0, 0);
      return c;
    } finally { mine.dispose(); out.dispose(); if (apart === mine) apart = null; kept = null; seen = -1; }
  }

  return {lamps, film, tiles, draw, better, picture, see,
    paint: (o, m, U, how) => coat.coat(o, m, U, {...how, redraw}),
    // the shaders of a model made ready before it is shown, as this view draws them. how: as paint
    async ready(obj, camera, scene, how = {}) {
      const U = L.pieceUniforms(THREE, {scalp: !!how.base});
      obj.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && !m.isShaderMaterial) coat.coat(o, m, U, how); });
      const t = r.getRenderTarget();
      let done = null;
      r.setRenderTarget(film.target);
      try { done = r.compileAsync(obj, camera, scene); } finally { r.setRenderTarget(t); }
      await done;
    },
    // one pass of somebody else's picture (photo.js): the lamps for its camera, the hair's own share of it
    pass(cam, i, w, h) { v.root.updateMatrixWorld(); lamps.spin(i >> 1); lamps.frame([v.root], cam, see(cam, 0, true), {budget: La.MAX}); before(i, w, h); kept = null; },
    get idleMs() { return film.watch.ms; }, get movedAt() { return movedAt; }, get sparse() { return sparse; },
    dispose() { if (v.vvLamps === lamps) v.vvLamps = null; lamps.dispose(); film.dispose(); apart?.dispose(); tiles.dispose(); }};
}
