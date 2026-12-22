// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): pictures of the rims for Vice Studio's Edit car panel.
// Each picture is drawn here, on this computer, from the rim's own 3D file (mm-hq/rim_<word>.glb, the same file the car
// wears), like the game's own preview: the rim on its own, face on and turned a little, lit by a studio. Drawn once, when
// its card comes into sight, then kept in the browser's cache (Cache Storage), so the next time it is there at once.
// Nothing is shipped with the app: no picture leaves this computer. A rim with no file here gets no picture.
const SIZE = 256;                       // pixels, square
const CACHE = 'vv-rimpics-4';           // a new name draws every picture again (the look changed)
const urls = new Map();                 // word -> blob: address (or null: no file)
const waiting = new Map();              // word -> promise
let kit = null, queue = Promise.resolve();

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
  kit ||= await setup();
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
  const blob = await new Promise(ok => r.domElement.toBlob(ok, 'image/webp', 0.9));
  scene.remove(obj);
  obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  for (const m of owned) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); }
  return blob;
}

// the picture of one rim: a blob: address, or null when there is no file for it here
export function rimPic(word) {
  word = String(word >>> 0);
  if (urls.has(word)) return Promise.resolve(urls.get(word));
  if (waiting.has(word)) return waiting.get(word);
  const p = (async () => {
    const name = `rimpic/${word}.webp`;
    let cache = null;
    try { cache = await caches.open(CACHE); } catch { /* no Cache Storage (a plain file page): drawn each time */ }
    let blob = cache ? await (await cache.match(name))?.blob() : null;
    if (!blob) {
      // one at a time: a long list scrolled fast doesn't start hundreds of loads at once
      const job = queue.then(() => draw(word)).catch(e => { console.warn('Vice Studio rim picture', word, e); return null; });
      queue = job.then(() => new Promise(ok => setTimeout(ok, 0)));
      blob = await job;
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
