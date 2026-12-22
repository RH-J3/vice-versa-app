// VICE VERSA: NIGHT IN THE CAR EDITOR STUDIO. A "Night" button in the 3D view's camera row (app.js stEditor and
// stEditorHq, the .st-cams row) dims the view and lights the car's lamps: the headlights warm white, the tail and brake
// lights red, each in the colour of the car's lamp tint where one is picked (Save Garage's light_tint_front and
// light_tint_rear slots, or the high-quality files' lamp tints and headlight bulb). View only: nothing is written.
//
// WHICH PARTS ARE LAMPS. Save Garage's car files (manifest conventions "lamps") end a lamp material's name in '#lamp'
// ('#siren' for light bars, left to the Light bar button) and draw every lamp lens in one shader (material names
// shaderNN_389206d1, seen on every car checked: '90 Elegy, Sultan, Phoenix, Canis, '50 Hermes, Bison 1800 ...). A lens
// mesh often holds the front and the rear lamps together, so which end of the car a point is at decides its colour
// (the middle, where the dash lights and the mirror indicators are, stays as it is). The high-quality files name their
// lamp meshes ('...@headlight_lf', '@taillight_rr', '@brakelight_m'): those go by name.
//
// HOW IT IS DRAWN, AND WHY NOTHING OF THE CAR CHANGES. No material of the car is touched: each lamp mesh gets a glow
// copy (same geometry, same skeleton) as a child, an additive unlit material, marked userData.sgRef so the viewer's
// shownBox(), framing, picking and Vice Studio skip it. Two soft pools of light go on the floor (front and back). The
// dimming is the renderer's exposure alone. Night off takes the copies and pools away and puts the exposure back,
// so every material is as it was, by construction.
(() => {
  'use strict';
  const LENS = '389206d1';                 // the lamp lens shader of Save Garage's car files
  const LENS_RE = new RegExp(`shader\\d+_${LENS}`);
  // the 14 tint words, in the same order (ui/extras-main.js TINTS): light_tint_rear_<colour> and light_tint_front_<colour>
  const TINT_NAMES = ['Black 10%', 'Black 30%', 'Black 50%', 'Black 70%', 'Black 90%', 'Red', 'Blue', 'Green', 'Yellow', 'Orange', 'Pink', 'Purple', 'Cyan', 'None'];
  const REAR_W = ['46439b70', '24de9186', '174ff8a9', '758f0146', 'ee04746f', '6d956233', '33003d0a', '9ee476b4', 'c92ebbd3', '3da95474', '85d43c26', '50bee929', 'aced1616', 'ef849027'];
  const FRONT_W = ['60c13f50', '808b0177', '4c177b88', 'b576d0dd', '094b7189', '701cdf46', '7cbe8f76', 'cdd1ee8d', '87781935', 'bc710f8a', '8019a39f', 'f1a7326b', '1696f267', '23ec9125'];
  // what each colour tint looks like lit (linear RGB, as the glow is drawn)
  const TINT_RGB = {Red: [1, 0.06, 0.03], Blue: [0.12, 0.3, 1], Green: [0.15, 1, 0.25], Yellow: [1, 0.78, 0.08], Orange: [1, 0.38, 0.06],
    Pink: [1, 0.25, 0.6], Purple: [0.55, 0.22, 1], Cyan: [0.12, 0.9, 1]};
  const HEAD = [1, 0.9, 0.72], TAIL = [1, 0.05, 0.03];
  const DIM = 0.22;
  // the lamp picture's dark parts glow at LAMP_FLOOR of the lamp's colour, its brightest at LAMP_FLOOR + LAMP_BURN (past 1:
  // they burn to the colour's brightest); the lens glass adds LENS_SHEEN of it
  const LAMP_FLOOR = 0.35, LAMP_BURN = 2.6, LENS_SHEEN = 0.28;                        // the night's exposure, as a part of the day's
  const NIGHT_BG = 'radial-gradient(120% 90% at 50% 15%, #0d1526 0%, #05070d 60%, #020306 100%)';

  // a tint word's name ('Red', 'Black 30%', 'None'), or null: not a lamp tint word
  function tintName(word) {
    const w = String(word || '').toLowerCase();
    const i = REAR_W.indexOf(w) >= 0 ? REAR_W.indexOf(w) : FRONT_W.indexOf(w);
    return i >= 0 ? TINT_NAMES[i] : null;
  }
  // a lamp's glow under a tint: a colour tint gives its colour, a black one dims the lamp, None or no tint leaves it
  function tinted(base, word) {
    const n = tintName(word);
    if (!n || n === 'None') return base.slice();
    if (TINT_RGB[n]) return TINT_RGB[n].slice();
    const black = /^Black (\d+)%$/.exec(n);
    return black ? base.map(c => c * (1 - Number(black[1]) / 100)) : base.slice();
  }
  const frac = h => (/^[0-9a-f]{6}$/i.test(h || '') ? [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255) : null);
  // the glow colours: tints = [[slot, word], ...] from the studio's lists (app.js stInfo), hq = the high-quality look's
  // tints (viewer3d mmLookState.tints: lf / lr films and the headlight bulb, 'rrggbb')
  function glowColours(tints, hq) {
    const by = Object.fromEntries((Array.isArray(tints) ? tints : []).filter(t => Array.isArray(t)).map(([s, w]) => [s, w]));
    let head = tinted(HEAD, by.light_tint_front), tail = tinted(TAIL, by.light_tint_rear);
    if (hq && typeof hq === 'object') {
      const bulb = frac(hq.bulb), lf = frac(hq.lf), lr = frac(hq.lr);
      if (bulb) head = bulb;
      if (lf) head = head.map((c, i) => c * lf[i]);
      if (lr) tail = tail.map((c, i) => c * lr[i]);
    }
    return {head, tail};
  }
  // what a mesh is to the night: 'head' or 'tail' (by its name in the high-quality files), 'end' (a lamp of Save
  // Garage's files: its colour goes by the end of the car), or null (not a lamp, a light bar, an indicator)
  function lampKind(meshName, parentName, matNames) {
    const after = n => (String(n || '').split('@')[1] || '').toLowerCase();
    for (const n of [after(meshName), after(parentName)]) {
      if (!n) continue;
      if (/^(headlight(?!case)|foglight|extralight|drlight(_glass)?_[lrm]f)/.test(n)) return 'head';
      if (/^(taillight|brakelight|drlight(_glass)?_[lrm]r)/.test(n)) return 'tail';
    }
    const mats = [].concat(matNames || []).map(m => String(m || ''));
    if (mats.some(m => m.includes('#siren'))) return null;
    if (mats.some(m => m.includes('#lamp') || LENS_RE.test(m))) return 'end';
    return null;
  }
  // of a mesh's materials, the ones that glow (by index): every one for a named lamp but the case and bodywork;
  // for Save Garage's files the lamp and lens materials only
  function glowingMats(kind, matNames) {
    return [].concat(matNames || []).map(m => {
      const n = String(m || '');
      if (n.includes('#siren')) return false;
      if (kind === 'end') return n.includes('#lamp') || LENS_RE.test(n);
      return !/#paint|chrome|case|housing|body/i.test(n);
    });
  }
  // where a point of a lamp is along the car: -1 the back, 1 the front; the glow shows past CUT only (the middle is
  // the dash and the mirrors)
  const CUT = 0.5;
  function endColour(t, colours) { return t > CUT ? colours.head : t < -CUT ? colours.tail : null; }

  // ---------------------------------------------------------------- the view (browser only)
  const N = {on: false, vw: null, tints: [], applied: null, timer: 0, three: null};
  let THREE = null;
  const getThree = () => THREE ? Promise.resolve(THREE) : import('three').then(m => (THREE = m));

  // a lamp's glow. With the lamp's own picture (map: the '#lamp' materials, whose picture shows the bulbs, LED strips and
  // reflectors) it is drawn OVER the lamp, the picture's bright parts burning and the rest a dim glow of the same colour,
  // so a tail light reads deep red with bright LEDs and not as the white day picture with red added. Without one (the
  // lens glass over the lamp) it is a faint sheen added on top. Points in the middle of the car (dash, mirrors) are left.
  function glowMaterial(T, mode, map, sh) {
    const m = new T.MeshBasicMaterial({color: 0xffffff, map: map || null, transparent: true, blending: map ? T.NormalBlending : T.AdditiveBlending, depthWrite: false,
      toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, fog: false});
    m.name = 'vv-night-glow';
    m.userData.vvNight = true;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, sh);
      s.uniforms.uMode = {value: mode};
      s.vertexShader = 'varying vec3 vNightW;\n' + s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvNightW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'varying vec3 vNightW;\nuniform vec3 uFwd; uniform vec3 uMid; uniform float uHalf; uniform vec3 uHead; uniform vec3 uTail; uniform int uMode;\n'
        + s.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
          `float nt = dot(vNightW - uMid, uFwd) / max(uHalf, 0.001);
          float nh = uMode == 1 ? 1.0 : uMode == 2 ? 0.0 : (nt > ${CUT.toFixed(2)} ? 1.0 : (nt < -${CUT.toFixed(2)} ? 0.0 : -1.0));
          if (nh < 0.0) discard;
          vec3 ng = nh > 0.5 ? uHead : uTail;
          vec4 diffuseColor = vec4( ng, 1.0 );`)
        .replace('#include <map_fragment>', map
          ? `vec4 nMap = texture2D( map, vMapUv );
          float nL = max( nMap.r, max( nMap.g, nMap.b ) );
          diffuseColor.rgb *= ${LAMP_FLOOR.toFixed(2)} + ${LAMP_BURN.toFixed(2)} * pow( nL, 1.6 );`
          : `diffuseColor.rgb *= ${LENS_SHEEN.toFixed(2)};`);
    };
    m.customProgramCacheKey = () => 'vv-night2-' + mode + (map ? '-m' : '');
    return m;
  }
  function pool(T, colour, w, l) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c);
    const m = new T.MeshBasicMaterial({map: tex, color: new T.Color().fromArray(colour), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
    m.name = 'vv-night-pool';
    const p = new T.Mesh(new T.PlaneGeometry(w, l), m);
    p.userData.sgRef = true; p.userData.vvNight = true; p.raycast = () => {};
    return p;
  }

  // the headlight beams on the floor: two long soft fans that start narrow at the car and spread
  function beams(T, colour, w, l) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    for (const x of [0.33, 0.67]) {
      g.save(); g.translate(256 * x, 256); g.scale(1, 2.6);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 98);
      r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.beginPath(); g.arc(0, 0, 98, Math.PI, 2 * Math.PI); g.fill(); g.restore();
    }
    const tex = new T.CanvasTexture(c);
    const m = new T.MeshBasicMaterial({map: tex, color: new T.Color().fromArray(colour), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
    m.name = 'vv-night-pool';
    const p = new T.Mesh(new T.PlaneGeometry(w, l), m);
    p.userData.sgRef = true; p.userData.vvNight = true; p.raycast = () => {};
    return p;
  }
  // a lamp's halo: a small bright core in a wide faint ring, always facing the camera
  const HALO_HEAD = 0.55, HALO_TAIL = 0.36;
  const haloColour = c => c.map(x => x * 0.9);
  let haloTex = null;
  function halo(T, colour, size) {
    if (!haloTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.08, 'rgba(255,255,255,0.75)'); r.addColorStop(0.22, 'rgba(255,255,255,0.18)');
      r.addColorStop(0.5, 'rgba(255,255,255,0.04)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      haloTex = new T.CanvasTexture(c);
    }
    const m = new T.SpriteMaterial({map: haloTex, color: new T.Color().fromArray(haloColour(colour)), transparent: true, blending: T.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false});
    m.name = 'vv-night-halo';
    m.dispose0 = m.dispose; m.dispose = () => { m.map = null; m.dispose0(); };       // the halo picture is shared
    const s = new T.Sprite(m);
    s.scale.set(size, size, 1); s.renderOrder = 4; s.userData.sgRef = true; s.userData.vvNight = true; s.raycast = () => {};
    return s;
  }
  // where the lamps are: the lamp meshes' points at each end of the car, left and right, each side's middle a little out
  // from the car (at most 2 a end; a lamp that is one strip across the car gives its two halves)
  function clusters(T, meshes, mid, fwd, half) {
    const right = new T.Vector3().crossVectors(fwd, new T.Vector3(0, 1, 0)).normalize();
    const acc = {head: [[], []], tail: [[], []]}, v = new T.Vector3();
    for (const o of meshes) {
      const pos = o.geometry?.attributes?.position;
      if (!pos) continue;
      const step = Math.max(1, Math.floor(pos.count / 3000));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const t = v.clone().sub(mid).dot(fwd) / half;
        const k = t > 0.75 ? 'head' : t < -0.75 ? 'tail' : null;
        if (k) acc[k][v.clone().sub(mid).dot(right) > 0 ? 1 : 0].push(v.clone());
      }
    }
    const out = {head: [], tail: []};
    for (const k of ['head', 'tail']) for (const side of acc[k]) {
      if (side.length < 12) continue;
      // the outer part of the side only (the lamp, not a strip's middle): the half of the points farthest from the centre line
      side.sort((a, b) => Math.abs(b.clone().sub(mid).dot(right)) - Math.abs(a.clone().sub(mid).dot(right)));
      const outer = side.slice(0, Math.max(6, Math.floor(side.length / 2)));
      const c = outer.reduce((a, b) => a.add(b), new T.Vector3()).multiplyScalar(1 / outer.length);
      c.addScaledVector(fwd, k === 'head' ? 0.06 : -0.06);
      out[k].push(c);
    }
    return out;
  }

  // put the night on a viewer: its car's lamps glow, the floor takes their light, the exposure goes down
  function apply(vw, T) {
    const car = vw?.vehicle?.root;
    if (!car || !vw.renderer) return null;
    car.updateMatrixWorld(true);
    // which way the car faces: from its rear wheels to its front ones (Save Garage's cars face -z)
    const at = re => { const ps = []; car.traverse(o => { if (re.test(o.name || '') && !o.userData.vvNight) ps.push(o.getWorldPosition(new T.Vector3())); });
      return ps.length ? ps.reduce((a, b) => a.add(b), new T.Vector3()).multiplyScalar(1 / ps.length) : null; };
    const f = at(/wheel_[lr]f/), r = at(/wheel_[lr]r/);
    const fwd = f && r && f.distanceTo(r) > 0.3 ? f.clone().sub(r).setY(0).normalize() : new T.Vector3(0, 0, -1);
    const box = vw.shownBox ? vw.shownBox(car) : new T.Box3().setFromObject(car, true);
    const mid = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    const half = Math.max(0.5, Math.abs(size.x * fwd.x) / 2 + Math.abs(size.z * fwd.z) / 2);
    const col = glowColours(N.tints, vw.mmLookRoot === car ? vw.mmLookState?.tints : null);
    const sh = {uFwd: {value: fwd}, uMid: {value: mid}, uHalf: {value: half}, uHead: {value: new T.Color().fromArray(col.head)}, uTail: {value: new T.Color().fromArray(col.tail)}};
    const glows = [], made = [];
    const lamps = [];
    car.traverse(o => {
      if (!o.isMesh || !o.geometry || o.userData.vvNight || o.userData.sgRef) return;
      const mats = [].concat(o.material), names = mats.map(m => m?.name || '');
      const kind = lampKind(o.name, o.parent?.name, names);
      if (!kind) return;
      if (kind === 'end') {                // a lamp in the middle of the car only (the dash): left as it is
        const b = new T.Box3().setFromObject(o, true), ts = [];
        for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) ts.push(new T.Vector3(x, mid.y, z).sub(mid).dot(fwd) / half);
        if (!ts.some(t => Math.abs(t) > CUT)) return;
      }
      lamps.push([o, kind, mats, names]);
    });
    for (const [o, kind, mats, names] of lamps) {
      const on = glowingMats(kind, names), mode = kind === 'head' ? 1 : kind === 'tail' ? 2 : 0;
      if (!on.some(Boolean)) continue;
      const mk = i => { if (!on[i]) { const h = new T.MeshBasicMaterial({visible: false}); made.push(h); return h; }
        const src = mats[i], map = src?.emissiveMap && /#lamp/.test(names[i]) ? src.emissiveMap : null;
        const g = glowMaterial(T, mode, map, sh); made.push(g); return g; };
      const mat = Array.isArray(o.material) ? mats.map((_, i) => mk(i)) : mk(0);
      const g = o.isSkinnedMesh ? new T.SkinnedMesh(o.geometry, mat) : new T.Mesh(o.geometry, mat);
      if (o.isSkinnedMesh) { g.bind(o.skeleton, o.bindMatrix); g.bindMode = o.bindMode; }
      g.name = 'vv-night-glow';
      g.userData.sgRef = true; g.userData.vvNight = true;
      g.raycast = () => {}; g.castShadow = false; g.receiveShadow = false; g.renderOrder = 3; g.frustumCulled = o.frustumCulled;
      o.add(g); glows.push(g);
    }
    // the floor in front of the headlights and behind the tail lights; a soft halo over each lamp cluster (the glare a
    // lit lamp has to the eye and to a camera)
    const grp = new T.Group(); grp.name = 'vv-night'; grp.userData.sgRef = true; grp.userData.vvNight = true;
    const spots = glows.length ? clusters(T, lamps.map(l => l[0]), mid, fwd, half) : {head: [], tail: []};
    if (glows.length && typeof document !== 'undefined') {
      const y = box.min.y + 0.006, w = Math.max(size.x, 1), ang = Math.atan2(fwd.x, fwd.z);
      const front = beams(T, col.head.map(c => c * 0.5), w * 1.6, half * 1.6), back = pool(T, col.tail.map(c => c * 0.3), w * 1.15, half * 0.5);
      front.position.copy(mid).addScaledVector(fwd, half * 1.75).setY(y);
      back.position.copy(mid).addScaledVector(fwd, -half * 1.08).setY(y);
      for (const p of [front, back]) { p.rotation.set(-Math.PI / 2, 0, ang, 'YXZ'); p.renderOrder = 1; grp.add(p); }
      for (const [k, list] of [['head', spots.head], ['tail', spots.tail]]) for (const at of list) {
        const h = halo(T, k === 'head' ? col.head : col.tail, k === 'head' ? HALO_HEAD : HALO_TAIL);
        h.position.copy(at); h.userData.vvHalo = k; grp.add(h);
      }
      vw.scene.add(grp);
    }
    const r0 = vw.renderer.toneMappingExposure, cv = vw.renderer.domElement, bg0 = cv?.style?.background;
    vw.renderer.toneMappingExposure = r0 * DIM;
    if (cv?.style) cv.style.background = NIGHT_BG;        // the stage behind a see-through canvas: a night sky
    const a = {vw, car, glows, made, grp, r0, bg0, ours: vw.renderer.toneMappingExposure, sh, lamps: glows.length};
    vw.render?.();
    return a;
  }
  // take the night off: the copies and pools go (their own materials disposed; the geometry is the car's own and
  // stays), the exposure comes back
  function restore(a) {
    if (!a) return;
    for (const g of a.glows) g.parent?.remove(g);
    for (const m of a.made) m.dispose();
    for (const p of a.grp.children) { if (!p.isSprite) p.geometry.dispose(); p.material.map?.dispose(); p.material.dispose(); }
    a.grp.parent?.remove(a.grp);
    const r = a.vw.renderer;
    if (r && r.toneMappingExposure === a.ours) r.toneMappingExposure = a.r0;
    if (r?.domElement?.style) r.domElement.style.background = a.bg0;
    a.vw.render?.();
  }
  // while on: a new car in the view (a part changed, another car picked) gets the night too; a reset of the exposure
  // (a quality change) is followed
  function check() {
    if (!N.on) return;
    const vw = N.vw, a = N.applied;
    if (!vw?.renderer) { stopTimer(); N.applied = null; return; }
    if (a && (a.vw !== vw || a.car !== vw.vehicle?.root || !a.car.parent)) { restore(a); N.applied = null; }
    if (!N.applied && vw.vehicle?.root) { N.applied = apply(vw, THREE); return; }
    if (N.applied && vw.renderer.toneMappingExposure !== N.applied.ours) {
      N.applied.r0 = vw.renderer.toneMappingExposure;
      vw.renderer.toneMappingExposure = N.applied.ours = N.applied.r0 * DIM;
      vw.render?.();
    }
  }
  const stopTimer = () => { if (N.timer) clearInterval(N.timer); N.timer = 0; };
  function recolour() {
    const a = N.applied;
    if (!a) return;
    const col = glowColours(N.tints, a.vw.mmLookRoot === a.car ? a.vw.mmLookState?.tints : null);
    a.sh.uHead.value.fromArray(col.head); a.sh.uTail.value.fromArray(col.tail);
    if (a.grp.children[0]) a.grp.children[0].material.color.fromArray(col.head.map(c => c * 0.38));
    if (a.grp.children[1]) a.grp.children[1].material.color.fromArray(col.tail.map(c => c * 0.3));
    for (const h of a.grp.children) if (h.userData.vvHalo) h.material.color.fromArray(haloColour(h.userData.vvHalo === 'head' ? col.head : col.tail));
    a.vw.render?.();
  }
  async function set(on, vw = N.vw) {
    N.on = !!on; N.vw = vw || N.vw;
    if (!N.on) { stopTimer(); restore(N.applied); N.applied = null; sync(); return false; }
    await getThree();
    if (!N.on) return false;
    check();
    if (!N.timer && typeof setInterval === 'function') N.timer = setInterval(check, 700);
    sync();
    return true;
  }
  const label = () => (N.on ? 'Night: on (lamps lit). Click for day' : 'Night: dim the view and light the lamps');
  function sync() {
    if (typeof document === 'undefined') return;
    for (const b of document.querySelectorAll('[data-vv-night]')) { b.setAttribute('aria-pressed', String(N.on)); b.title = label(); }
  }
  const MOON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  // the camera row's button (app.js: `// EXTRAS` hooks). vw: the view; ok: it can be used now; tints: [[slot, word]]
  function cams(vw, ok, tints) {
    const changed = JSON.stringify(tints || []) !== JSON.stringify(N.tints);
    N.tints = Array.isArray(tints) ? tints : [];
    if (vw && vw !== N.vw) { N.vw = vw; if (N.on) Promise.resolve().then(check); }
    else if (changed && N.on) Promise.resolve().then(recolour);
    return `<button type="button" data-vv-night aria-pressed="${N.on}" ${ok ? '' : 'disabled'} aria-label="Night" title="${label()}">${MOON}</button>`;
  }
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const b = e.target?.closest?.('[data-vv-night]');
    if (!b || b.disabled) return;
    e.preventDefault();
    set(!N.on);
  });
  // the lamp colours of the car in the editor now (its tints, or the high-quality look's), for Vice Studio
  function colours() { const vw = N.vw, car = vw?.vehicle?.root; return glowColours(N.tints, vw && car && vw.mmLookRoot === car ? vw.mmLookState?.tints : null); }
  globalThis.SGExtrasNight = {cams, set, apply, restore, colours, clusters, tintName, tinted, glowColours, lampKind, glowingMats, endColour,
    REAR_W, FRONT_W, get on() { return N.on; }, get applied() { return N.applied; }};
})();
