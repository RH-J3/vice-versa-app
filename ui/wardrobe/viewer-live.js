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
// - THE EYES look at whoever looks at them (gaze), as far as eyes turn by themselves.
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
  const turnedBy = {value: [new THREE.Vector2(), new THREE.Vector2()]};
  const bodyTone = {value: new THREE.Vector4(1, 1, 1, 0)};
  const coat = Co.createCoat(THREE, {lamps: {U: lamps.U, PARS: La.PARS, LOOP: La.LOOP, AFTER: La.AFTER}, tick: shared.sgTick, look: L, cloth: Cl, tiles, skinWrap: L.COAT_WRAP, gaze: turnedBy, body: bodyTone});
  lamps.hair = o => H.castMaterial(THREE, o, {deep: lamps.deep, res: lamps.res, end: La.CAST_END});
  v.vvLamps = lamps;                                    // (lighting.js puts the mood's lights in them)
  if (v.ground) { v.ground.material.dispose(); v.ground.material = lamps.floor; v.ground.receiveShadow = false; v.ground.onBeforeRender = (r2, s, c) => { lamps.stand(v.base?.bones, v.ground.position.y); lamps.floorNow(r2, s, c); }; }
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

  // ---- the eyes. Each turns on its own towards the camera, so close up the two meet, and rests straight ahead when that is
  // too far round. Their bones are in the body's file and carry nothing else; a new pose puts them back, which is their
  // rest again. An eye turns about its own middle, which in a person's file is not where the bone is (viewer-look.js seat).
  // ease: a glance takes a moment. Answers whether they are still on their way
  const LOOK = {side: 0.4, up: 0.2, down: 0.11, ms: 80}, eyes = {base: null, list: [], at: 0}, D = new THREE.Matrix4(), qd = new THREE.Quaternion(), qp = new THREE.Quaternion(), qe = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), to = new THREE.Vector3(), off = new THREE.Vector3(), scale = new THREE.Vector3(), hold = (x, a, b) => Math.max(a, Math.min(b, x));
  function gaze(camera, now, ease = true) {
    const b = v.base;
    if (eyes.base !== b) {
      eyes.base = b; eyes.list = []; eyes.inv = null;
      const mesh = b?.meshes?.find?.(m => m.isSkinnedMesh && m.skeleton?.bones.some(x => x.name === 'SKEL_Head')) || null; let own = mesh;
      if (!own) b?.root?.traverse(o => { if (!own && o.isSkinnedMesh && o.skeleton?.bones.some(x => x.name === 'SKEL_Head')) own = o; });
      const i = own ? own.skeleton.bones.findIndex(x => x.name === 'SKEL_Head') : -1;
      if (i >= 0) { eyes.head = own.skeleton.bones[i]; eyes.inv = own.skeleton.boneInverses[i]; eyes.list = ['L', 'R'].map((s, k) => ({k, bone: b.bones.get(`FB_${s}_Eyeball`), rest: null, put: null, x: 0, y: 0, off: null})).filter(e => e.bone?.parent); }
      let ball = null; b?.root?.traverse(o => { if (!ball && o.isSkinnedMesh && Co.isEye([].concat(o.material)[0])) ball = o; });
      if (ball) { const two = L.eyeballs(THREE, ball); for (const e of eyes.list) { const j = ball.skeleton.bones.findIndex(x => x?.name === e.bone.name); if (j >= 0) { p.setFromMatrixPosition(D.copy(ball.skeleton.boneInverses[j]).invert()); const by = new THREE.Vector3(two[e.k].x, two[e.k].y, two[e.k].z).sub(p); if (by.length() > 2e-4) e.off = by; } } }
    }
    if (!eyes.list.length) return false;
    const dt = Math.min(60, Math.max(0, now - eyes.at)), share = ease ? 1 - Math.exp(-dt / LOOK.ms) : 1; let on = false;
    if (ease) eyes.at = now;
    // the head's turn since the files' own pose, in which it faces straight ahead (+z)
    qd.setFromRotationMatrix(D.extractRotation(D.multiplyMatrices(eyes.head.matrixWorld, eyes.inv)));
    for (const e of eyes.list) {
      if (!e.put || !e.bone.quaternion.equals(e.put)) e.rest = e.bone.quaternion.clone();
      if (e.off) { if (!e.at || !e.bone.position.equals(e.at)) e.from = e.bone.position.clone(); e.bone.position.copy(e.from); e.bone.updateMatrixWorld(true); }
      p.setFromMatrixPosition(e.bone.matrixWorld);
      if (e.off) { off.copy(e.off).applyQuaternion(qd); p.add(off); }
      to.copy(camera.position).sub(p).applyQuaternion(qe.copy(qd).invert());
      const side2 = Math.atan2(to.x, to.z), high = Math.atan2(to.y, Math.hypot(to.x, to.z)), near = 1 - THREE.MathUtils.smoothstep(Math.abs(side2), 1.15, 1.75);
      const tx = hold(side2, -LOOK.side, LOOK.side) * near, ty = hold(high, -LOOK.down, LOOK.up) * near;
      let x = tx, y = ty;
      if (ease) { x = e.x + (tx - e.x) * share; y = e.y + (ty - e.y) * share; if (Math.abs(tx - x) + Math.abs(ty - y) < 0.0015) { x = tx; y = ty; } else on = true; e.x = x; e.y = y; }
      e.bone.parent.getWorldQuaternion(qp);
      qe.setFromEuler(eu.set(-y, x, 0)).premultiply(qd).multiply(qd.clone().invert());          // the turn, in the world
      e.bone.quaternion.copy(qp).invert().multiply(qe).multiply(qp).multiply(e.rest).normalize(); e.put = e.bone.quaternion.clone();
      if (e.off) { p.copy(off).applyQuaternion(qe); off.sub(p).applyQuaternion(qp.invert()).divide(e.bone.parent.getWorldScale(scale)); e.bone.position.add(off); e.at = e.bone.position.clone(); }
      e.bone.updateMatrixWorld(true);
      turnedBy.value[e.k].set(x, y);
    }
    return on;
  }

  // ---- a frame of the view
  let glance = false;
  const was = new THREE.Matrix4(), LIVE = [1, 1, 0.8, 0.6, 0.45];
  let jump = false, seen = -1, hot = 0, movedAt = 0, slow = 0, sparse = false, fine = kind === 'hd', swap = 0;
  const before = (i, w, h) => { shared.sgRes.value.set(w, h); shared.sgTick.value = frac(i * GOLD); shared.sgTurn.value = frac(i * 0.7548776662); };
  // the part of the canvas inside the window: [left, right], 0 to 1, or null for all of it
  let part = null, askedAt = -1e9;
  function inWindow(now) {
    if (now - askedAt < 300) return part;
    askedAt = now;
    const b = r.domElement.getBoundingClientRect?.(), W = globalThis.innerWidth || 0;
    if (!b?.width || !W) return part = null;
    const a = Math.max(0, -b.left / b.width - 0.01), z = Math.min(1, (W - b.left) / b.width + 0.01);
    return part = z - a > 0.97 || z <= a ? null : [a, z];
  }
  // posed: the character moved by itself (breathing). want: the milliseconds a frame may take
  function draw(scene, camera, {posed = false, fading = false, want = 11} = {}) {
    if (!v.base) return null;                           // nobody there yet: an ordinary frame
    const now = performance.now();
    v.root.updateMatrixWorld(); camera.updateMatrixWorld();
    stage()?.ready?.(r, camera);                        // the room for this camera, and its lamps turned with it
    glance = gaze(camera, now);
    const turned = !camera.matrixWorld.elements.every((x, i) => Math.abs(x - was.elements[i]) < 1e-6);
    if (turned) { was.copy(camera.matrixWorld); movedAt = now; if (jump) film.restart(); }
    jump = false;
    if (fading || (v.changedAt !== seen && !turned)) hot = 3; else if (hot) hot--;
    seen = v.changedAt;
    const S = stage()?.film?.() || {}, ms = film.watch.ms, quick = ms > 0 && ms < want * 0.6, still = !turned && !posed && !hot && !glance, lv = film.plan(still), all = still && film.count >= 5;
    // a card that stays slow with the smallest picture gets fewer lamps
    if (film.level >= Fi.SCALES.length - 1 && ms > want * 1.3) { if (++slow > 40 && !sparse) { sparse = true; lamps.set(undefined, 8); } } else slow = 0;
    if (still && !lamps.waiting && film.count > 8 && !film.done) lamps.spin(lamps.spun + 1);
    const budget = turned || hot ? (quick ? La.MAX : phone ? 3 : 4) : posed ? 2 : quick ? 4 : 2;
    // a quick card draws every strand as thin as it is, any other fewer and wider ones
    if (fine ? film.level > 0 || ms > want * 0.95 : film.level === 0 && film.watch.seen > 20 && ms < want * 0.55) { if (++swap > (fine ? 6 : 24)) { fine = !fine; swap = 0; } } else swap = 0;
    shared.sgLive.value = LIVE[lv]; shared.sgThin.value = fine || all ? 0.28 : H.LOD.px;
    return film.frame(scene, camera, {passes: quick && still && film.count < 24 ? 2 : 1, changed: hot > 0 || glance, segments: () => trail.step(v.base, film.uniforms), before, want, part: inWindow(now), ...S,
      first: () => lamps.frame([v.root], camera, see(camera, now), {budget, moved: posed || hot > 0})});
  }
  // the camera stands somewhere else at once: nothing of the picture before it is taken along (a pale second outline)
  const cut = () => { jump = true; };
  // whether another frame would still make the picture better
  const better = () => !film.done || lamps.waiting > 0 || glance;

  // ---- a picture beside the view: w x h dots seen by cam, passes frames of it averaged. around(f): runs f with what the
  // picture needs set for a moment (no room behind it). Answers a canvas, or null when the view is gone meanwhile.
  // For a picture larger than a card can draw at once (photo.js): view: which part of it this is (viewer-film.js frame), glow:
  // the whole one's spill() and where in it this part lies, mono: grey, note(n): n more passes are done
  let apart = null;
  const nap = () => new Promise(q => setTimeout(q, 0)), gone = () => !v.renderer || v.lost;
  async function expose(mine, scene, cam, {passes, around = f => f(), rest = nap, alive = () => true, view = null, note = null}) {
    let S = {};
    cam.updateMatrixWorld();
    for (let n = 0; n < passes;) {
      if (!alive() || gone()) return null;
      const k = Math.min(4, passes - n);
      around(() => {
        const was = [shared.sgLive.value, shared.sgThin.value];
        shared.sgLive.value = 1; if (passes >= 24) shared.sgThin.value = 0.28;          // every strand, as thin as it is
        try {
          v.root.updateMatrixWorld(); gaze(cam, 0, false);
          stage()?.ready?.(r, cam); S = stage()?.film?.() || {};
          lamps.spin(n >> 2);
          mine.frame(scene, cam, {passes: k, before, want: 1e9, ...S, silent: true, view, first: () => lamps.frame([v.root], cam, see(cam, 0, true), {budget: La.MAX, moved: n === 0})});
        } finally { [shared.sgLive.value, shared.sgThin.value] = was; }
      });
      n += k; note?.(k);
      await rest();
    }
    return alive() && !gone() ? S : null;
  }
  const over = mine => { mine.dispose(); if (apart === mine) apart = null; kept = null; seen = -1; };
  const kindly = f => { const t = r.getRenderTarget(), auto = r.autoClear; try { return f(); } finally { r.setRenderTarget(t); r.autoClear = auto; } };
  async function picture(scene, cam, w, h, {passes = PICTURE[kind], glow = null, mono = false, ...how} = {}) {
    const mine = apart = Fi.createFilm(THREE, r, {kind, size: {w, h}});
    const out = new THREE.WebGLRenderTarget(w, h, {depthBuffer: false}), px = new Uint8Array(w * h * 4);
    try {
      const S = await expose(mine, scene, cam, {passes, ...how});
      if (!S) return null;
      kindly(() => mine.develop(out, {...S, mono, from: glow, whole: true}));
      if (r.readRenderTargetPixelsAsync) await r.readRenderTargetPixelsAsync(out, 0, 0, w, h, px); else r.readRenderTargetPixels(out, 0, 0, w, h, px);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'), img = g.createImageData(w, h), row = w * 4;
      for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);      // (the card's rows run bottom up)
      g.putImageData(img, 0, 0);
      return c;
    } finally { over(mine); out.dispose(); }
  }
  // what a whole picture spills over from its bright parts, from a small one of w x h dots: {texture, dispose}, or null
  async function spill(scene, cam, w, h, {passes = 12, ...how} = {}) {
    const mine = apart = Fi.createFilm(THREE, r, {kind, size: {w, h}});
    const S = await expose(mine, scene, cam, {passes, ...how}).catch(e => { over(mine); throw e; });
    if (!S) { over(mine); return null; }
    return {texture: kindly(() => mine.spill(S.exposure)), dispose: () => over(mine)};
  }

  return {lamps, film, tiles, draw, cut, better, picture, spill, kind, see, body: bodyTone.value,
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
    get idleMs() { return film.watch.ms; }, get movedAt() { return movedAt; }, get sparse() { return sparse; },
    dispose() { if (v.vvLamps === lamps) v.vvLamps = null; lamps.dispose(); film.dispose(); apart?.dispose(); tiles.dispose(); }};
}
