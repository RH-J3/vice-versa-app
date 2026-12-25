// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): pictures of the rims for Vice Studio's Edit car panel.
// Each picture is drawn here, on this computer, from the rim's own 3D file (mm-hq/rim_<word>.glb, the same file the car
// wears), like the game's own preview: the rim on its own, face on and turned a little, lit by a studio. Drawn once, when
// its card comes into sight, then kept in the browser's cache (Cache Storage), so the next time it is there at once.
// Nothing is shipped with the app: no picture leaves this computer. A rim with no file here gets no picture.
// partPic: the same for any other part (a spoiler, a hood, a shop rim borrowed from another car): from the part's own
// files, which the editor's page reads (bridge.partFiles / partBytes), in one satin silver, seen from the side it is on.
const SIZE = 256;                       // pixels, square
const CACHE = 'vv-rimpics-4';           // a new name draws every picture again (the look changed)
const urls = new Map();                 // word -> blob: address (or null: no file)
const waiting = new Map();              // word -> promise
let quiet = 0;                          // no new picture before this time: the camera is on its way to the part
export const settle = ms => { quiet = performance.now() + ms; };
let kit = null, kitting = null;
const todo = [];                        // pictures asked for and not started: {make, word, at, ok}
let busy = 0;

async function setup() {
  const THREE = await import('three');
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  const {RoomEnvironment} = await import('three/addons/environments/RoomEnvironment.js');
  const {MeshoptDecoder} = await import('./vendor/meshoptimizer/meshopt_decoder_reference.js');
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power'});
  r.setPixelRatio(1);
  r.setSize(SIZE, SIZE, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.01).texture;
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  const rim = new THREE.DirectionalLight(0x9fe9ff, 1.1);
  scene.add(key, rim);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.01, 50);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // the metal the game's rims mostly come in, where the file gives only white: brushed silver
  const metal = new THREE.MeshPhysicalMaterial({color: 0xb4b9c2, metalness: 1, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.08, envMapIntensity: 0.6});
  return {THREE, r, scene, key, rim, cam, loader, metal};
}

async function draw(word) {
  kit = await (kitting ||= setup());
  const {THREE, r, scene, key, rim, cam, loader, metal} = kit;
  const res = await fetch(`mm-hq/rim_${word}.glb`);
  if (!res.ok) return null;
  const gltf = await loader.parseAsync(await res.arrayBuffer(), './');
  const obj = gltf.scene;
  const owned = [];
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (/_l[1-9](_|$)|dmg/i.test(o.name)) { o.visible = false; return; }   // farther looks and damage pieces: not drawn
    // the rim's own colours come from the save (its paint zones), so every rim is shown in the same polished metal
    if (o.material) owned.push(...[o.material].flat());
    o.material = metal;
    o.frustumCulled = false;
  });
  scene.add(obj);
  obj.updateMatrixWorld(true);
  // the axle is the box's thinnest side; the face is the side the spokes lean to (more of the rim sits there)
  const box = new THREE.Box3().setFromObject(obj, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const ax = size.x <= size.y && size.x <= size.z ? 'x' : size.y <= size.z ? 'y' : 'z';
  let sum = 0, cnt = 0;
  obj.traverse(o => {
    const p = o.isMesh && o.visible && o.geometry.getAttribute('position');
    if (!p) return;
    const v = new THREE.Vector3(), step = Math.max(1, Math.floor(p.count / 4000));
    for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); sum += v[ax] - mid[ax]; cnt++; }
  });
  const face = new THREE.Vector3(); face[ax] = sum >= 0 ? 1 : -1;
  const up = new THREE.Vector3(); up[ax === 'y' ? 'z' : 'y'] = 1;
  const side = new THREE.Vector3().crossVectors(up, face).normalize();
  const radius = Math.max(size.x, size.y, size.z) / 2;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.28;
  const look = face.clone().multiplyScalar(Math.cos(0.42)).addScaledVector(side, Math.sin(0.42)).addScaledVector(up, 0.12).normalize();
  cam.up.copy(up);
  cam.position.copy(mid).addScaledVector(look, dist);
  cam.lookAt(mid);
  key.position.copy(mid).addScaledVector(face, 2).addScaledVector(up, 2).addScaledVector(side, -1.5);
  key.target.position.copy(mid);
  rim.position.copy(mid).addScaledVector(face, -1).addScaledVector(side, 2.5);
  rim.target.position.copy(mid);
  key.target.updateMatrixWorld(); rim.target.updateMatrixWorld();
  r.setClearColor(0x000000, 0);
  r.render(scene, cam);
  const got = new Promise(ok => r.domElement.toBlob(ok, 'image/webp', 0.9));      // takes the picture now, packs it later
  scene.remove(obj);
  const blob = await got;
  obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  for (const m of owned) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); }
  return blob;
}

// ONE PART from its own files. want: {list: [files], body: [files] or null (a sticker, shown on the car's body), bytes(src),
// from: where the camera stands (x: the car's right, y: up, z: the car's back)}
async function drawPart(want) {
  kit = await (kitting ||= setup());
  const {THREE, r, scene, key, rim, cam} = kit;
  await (kit.partsReady ||= (async () => {
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const {MeshoptDecoder} = await import('./vendor/meshoptimizer/meshopt_decoder_reference.js');
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(u => (/^(blob|data):/.test(u) ? u : 'data:,'));      // nothing from outside the file
    const loader = kit.parts = new GLTFLoader(manager);
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return {name: 'vv_img'}; });
    kit.satin = new THREE.MeshPhysicalMaterial({color: 0xaeb4c0, metalness: 0.25, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.75, side: THREE.DoubleSide});
  })());
  const g = new THREE.Group(), own = new Set(), of = async (src, ghost) => {
    const buf = new Uint8Array(await want.bytes(src)).slice().buffer;             // this window's own copy: the loader asks for one
    const gl = await kit.parts.parseAsync(buf, '');
    gl.scene.traverse(o => { if (o.isMesh) o.userData.ghost = ghost; });
    g.add(gl.scene);
  };
  try {
    for (const src of want.body || []) await of(src, true);
    for (const src of want.list) await of(src, false);
    let wheel = false;
    g.traverse(o => { if (o.isMesh && /@wheel_/.test(o.name)) wheel = true; });
    const paints = [];
    g.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      if ((wheel && /@wheel_/.test(o.name) && !/@wheel_lf/.test(o.name)) || /_l[1-9](_|$)|dmg/i.test(o.name)) { o.visible = false; return; }
      for (const m of [].concat(o.material)) if (m) own.add(m);
      const put = m => (/#paint$/.test(m?.name || '') ? (paints.push(m), kit.satin) : m);
      o.material = Array.isArray(o.material) ? o.material.map(put) : put(o.material);
    });
    g.updateMatrixWorld(true);
    // the corners of what is seen, a few thousand points of it: the picture is cut to them
    const pts = [], box = new THREE.Box3(), v = new THREE.Vector3();
    g.traverse(o => {
      const p = o.isMesh && o.visible && (!o.userData.ghost || want.body) && o.geometry.getAttribute('position');
      if (!p) return;
      for (let i = 0, n = Math.max(1, Math.floor(p.count / 1500)); i < p.count; i += n) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push(v.clone()); box.expandByPoint(v); }
    });
    if (!pts.length) return null;
    // a car's four wheels in one piece, without a name for each (some rims borrowed from other cars): one of them is drawn
    const w4 = box.getSize(new THREE.Vector3()), m4 = box.getCenter(new THREE.Vector3());
    if (!wheel && w4.z > 1.6 && w4.x > 1 && pts.every(p => Math.abs(p.x - m4.x) > w4.x * 0.25 && Math.abs(p.z - m4.z) > w4.z * 0.25)) {
      const here = p => p.x < m4.x && p.z < m4.z;                                  // the front left one
      g.traverse(o => {
        const p = o.isMesh && o.visible && o.geometry.getAttribute('position'), ix = p && o.geometry.index;
        if (!p) return;
        const keep = [];
        for (let i = 0, n = ix ? ix.count : p.count; i + 2 < n; i += 3) {
          const t = [i, i + 1, i + 2].map(k => (ix ? ix.getX(k) : k));
          if (here(v.fromBufferAttribute(p, t[0]).applyMatrix4(o.matrixWorld))) keep.push(...t);
        }
        o.geometry.clearGroups(); o.geometry.setIndex(keep);
      });
      const one = pts.filter(here); pts.length = 0; box.makeEmpty();
      for (const p of one) { pts.push(p); box.expandByPoint(p); }
      wheel = true;
    }
    const mid = box.getCenter(new THREE.Vector3()), rad = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.02);
    const from = new THREE.Vector3(...(wheel ? [-1, 0.16, -0.42] : want.from || [-0.75, 0.45, -1])).normalize();
    cam.up.set(0, 1, 0); cam.near = rad / 50; cam.far = rad * 60;
    cam.position.copy(mid).addScaledVector(from, rad / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.05);
    cam.lookAt(mid); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { p.project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const k = 1.78 / Math.max(x1 - x0, y1 - y0, 1e-4), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cam.projectionMatrix.premultiply(new THREE.Matrix4().set(k, 0, 0, -k * cx, 0, k, 0, -k * cy, 0, 0, 1, 0, 0, 0, 0, 1));
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const side = new THREE.Vector3(0, 1, 0).cross(from).normalize();
    key.position.copy(mid).addScaledVector(from, 2).addScaledVector(side, -1.6); key.position.y += 2.4;
    rim.position.copy(mid).addScaledVector(from, -1.2).addScaledVector(side, 2.4); rim.position.y += 0.8;
    for (const l of [key, rim]) { l.target.position.copy(mid); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
    scene.add(g);
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    const got = new Promise(ok => r.domElement.toBlob(ok, 'image/webp', 0.9));
    scene.remove(g); cam.updateProjectionMatrix();
    return await got;
  } finally {
    scene.remove(g);
    g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of own) { for (const n in m) if (m[n]?.isTexture) m[n].dispose(); m.dispose(); }
  }
}

// three at a time (most of the wait is the file on its way; the drawing itself is a few milliseconds), and what was asked
// for last comes first: after a long scroll the tiles in sight don't wait for the ones that went by
async function work() {
  if (busy >= 3) return;
  busy++;
  while (todo.length) {
    const w = quiet - performance.now();
    if (w > 0) { await new Promise(ok => setTimeout(ok, w)); continue; }
    const last = Math.max(...todo.map(j => j.at)), j = todo.splice(todo.findIndex(x => x.at === last), 1)[0];
    j.ok(await j.make().catch(e => { console.warn('Vice Studio picture', j.word, e); return null; }));
    await new Promise(ok => setTimeout(ok, 0));
  }
  busy--;
}

// a picture by its name: from the browser's cache, else drawn now. A blob: address, or null when it can't be drawn
function kept(word, name, make) {
  if (urls.has(word)) return Promise.resolve(urls.get(word));
  if (waiting.has(word)) return waiting.get(word);
  const p = (async () => {
    let cache = null;
    try { cache = await caches.open(CACHE); } catch { /* no Cache Storage (a plain file page): drawn each time */ }
    let blob = cache ? await (await cache.match(name))?.blob() : null;
    if (!blob) {
      blob = await new Promise(ok => { todo.push({make, word, at: Math.floor(performance.now() / 400), ok}); work(); });
      if (blob && cache) cache.put(name, new Response(blob, {headers: {'content-type': 'image/webp'}})).catch(() => {});
    }
    const url = blob ? URL.createObjectURL(blob) : null;
    urls.set(word, url);
    waiting.delete(word);
    return url;
  })();
  waiting.set(word, p);
  return p;
}

// the picture of one rim: a blob: address, or null when there is no file for it here
export function rimPic(word) {
  word = String(word >>> 0);
  return kept(word, `rimpic/${word}.webp`, () => draw(word));
}

// the picture of one part, by the files it is made of (the same part on two cars is drawn once)
export function partPic(want) {
  let a = 5381, b = 52711;
  for (const c of [...(want.body || []), ...want.list].map(s => s.url).join(' ') + (want.from || '')) { const n = c.charCodeAt(0); a = (a * 33 ^ n) >>> 0; b = (b * 33 ^ n) >>> 0; }
  const name = 'p' + a.toString(36) + b.toString(36);
  return kept(name, `partpic/${name}.webp`, () => drawPart(want));
}
