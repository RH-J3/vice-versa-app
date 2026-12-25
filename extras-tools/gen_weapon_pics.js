// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* Makes ui/art/weapons/more/*.webp: the weapons Save Garage has no picture of, drawn from their public 3D models.

     node extras-tools/gen_weapon_pics.js MODELS [name ...]

   MODELS is a folder with the models of DRAW (<model>.glb; where they come from: CREDITS.md). Needs Playwright. Each weapon
   lies on its long side with the handle on the left, like the pictures of the others, on a clear background, 384 x 192.
   `flip` turns it round, `over` upside down, `up` stands it on its end, `own` keeps the way its file has it, `show` is the
   part of its length in the picture, `metal`, `rough`, `sky`, `sun` and `near` are its shine and light where the file has
   none of its own. Which weapon shows which picture is in ui/art/extras-weapons.js. */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const VENDOR = path.join(__dirname, '../ui/vendor'), OUT = path.join(__dirname, '../ui/art/weapons/more');
const blade = {metal: 0.45, rough: 0.36, flip: 1}, tool = {metal: 0.25, rough: 0.5}, steel = {metal: 1, rough: 0.26, tilt: 0.3, near: 1.6};
const DRAW = {
  'golf-driver': [['w_me_golf_driver_01']], 'golf-iron': [['w_me_golf_iron_01']], 'golf-wedge': [['w_me_golf_wedge_01']], 'golf-putter': [['w_me_golf_putter_01']],
  'golf-mini-putter': [['w_me_golf_putter_02'], {flip: 1}],
  'chefs-knife': [['prop_am_knife_chef_01a'], {...blade, metal: 0.7, rough: 0.34, sky: 2.6, sun: 3.6, near: 2.2}], 'fillet-knife': [['prop_am_knife_fillet_anim_01a'], blade],
  'vegetable-knife': [['prop_am_knife_vegetable_01a'], blade], cleaver: [['prop_am_knife_cleaver_01a'], blade],
  'claw-hammer': [['prop_am_tool_hammer_03a'], {...tool, flip: 1}], 'claw-hammer-wrapped': [['prop_am_ld_hammerlady_01a'], tool],
  'club-hammer': [['prop_am_tool_hammer_02a'], {...tool, flip: 1}], mallet: [['prop_am_tool_mallet_01a'], {rough: 0.75}], sledgehammer: [['prop_am_tool_sledgehammer_01a'], tool],
  'pipe-wrench': [['prop_am_tool_wrench_01a'], tool], 'pipe-wrench-small': [['prop_am_tool_wrench_01b'], tool], 'torque-wrench': [['prop_am_tool_torque_wrench_01a'], tool],
  wrench: [['prop_am_tool_spanner_04a'], steel], 'wrench-small': [['prop_am_tool_spanner_04b'], steel],
  pipe: [['prop_am_tool_pipe_01a'], tool], crowbar: [['prop_am_tool_crowbar_01a'], {...tool, flip: 1}], 'pool-cue': [['w_me_poolcue_01'], {flip: 1}],
  shovel: [['prop_am_tool_shovel_01a']], 'shovel-short': [['prop_am_tool_shovel_02a']], spade: [['prop_am_tool_spade_01a']], 'shovel-square': [['prop_am_tool_spade_02a'], {flip: 1}],
  baton: [['w_me_baton_01'], {flip: 1}], 'aluminum-bat': [['w_me_baseballbat_02']],
  'flash-grenade': [['w_ex_flashbang_body_01', 'w_ex_flashbang_safetylever_01', 'w_ex_flashbang_safetypin_01'], {up: 1, tilt: 0}],
  'hauners-h-at': [['w_lr_hauners_01_receiver_01', 'w_lr_hauners_01_stock_01'], {own: 1}],
  // the reel's own file doesn't have it at its place on the rod; the picture shows the end with the handle, the reel hanging below
  'fishing-rod': [['w_sports_fishingrod_01_rod_01', ['w_sports_fishingrod_01_reel_01', [0.046, -0.83, 0]]], {show: 0.42, over: 1}], flashlight: [['w_kit_torch_01'], {flip: 1, sky: 1.2, near: 1.4}],
  binoculars: [['w_kit_binoculars_02'], {own: 1, turn: 0.75, tilt: 0.5, sky: 1.1}],
};

const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/v/three/build/three.module.min.js"}}</script><script type="module">
import * as THREE from 'three';
import {GLTFLoader} from '/v/three/examples/jsm/loaders/GLTFLoader.js';
import {RoomEnvironment} from '/v/three/examples/jsm/environments/RoomEnvironment.js';
import {MeshoptDecoder} from '/v/meshoptimizer/meshopt_decoder_reference.js';
const W = 384, H = 192, FINE = 3, r = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
r.setSize(W * FINE, H * FINE, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.setClearColor(0, 0);
const sky = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const eachPoint = (root, step, fn) => { const v = new THREE.Vector3(); root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh) return; o.skeleton?.update(); const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += step(n)) fn(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); }); };
// the long side of a thing along x, its wide side up, its thin side towards the camera: the three directions its points spread in
function lay(root) {
  const P = [], m = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  eachPoint(root, n => Math.max(1, n >> 12), v => P.push(v.toArray()));
  for (const p of P) for (let a = 0; a < 3; a++) m[a] += p[a] / P.length;
  for (const p of P) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += (p[a] - m[a]) * (p[b] - m[b]) / P.length;
  for (let s = 0; s < 40; s++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(C[p][q]) < 1e-12) continue;
    const t = 0.5 * Math.atan2(2 * C[p][q], C[q][q] - C[p][p]), c = Math.cos(t), z = Math.sin(t), mix = (M, k, i, j) => { const [a, b] = [M[k][i], M[k][j]]; M[k][i] = c * a - z * b; M[k][j] = z * a + c * b; };
    for (let k = 0; k < 3; k++) mix(C, k, p, q);
    for (let k = 0; k < 3; k++) { const [a, b] = [C[p][k], C[q][k]]; C[p][k] = c * a - z * b; C[q][k] = z * a + c * b; }
    for (let k = 0; k < 3; k++) mix(V, k, p, q);
  }
  const ax = [0, 1, 2].sort((a, b) => C[b][b] - C[a][a]).map(i => new THREE.Vector3(V[0][i], V[1][i], V[2][i]).normalize());
  return new THREE.Matrix4().makeBasis(ax[0], ax[1], ax[2].crossVectors(ax[0], ax[1])).invert();
}
window.draw = async (models, o) => {
  const s = new THREE.Scene(), thing = new THREE.Group(), side = new THREE.Group(), all = new THREE.Group(); s.environment = sky; s.environmentIntensity = o.sky ?? 0.8;
  for (const m of models) { const [name, at] = [m].flat(1).length > 1 ? m : [m]; const part = (await loader.loadAsync('/m/' + name + '.glb')).scene; if (at) part.position.add(new THREE.Vector3(...at)); thing.add(part); }
  thing.traverse(m => { if (!m.isMesh) return; m.material.side = THREE.DoubleSide; if (o.metal != null) m.material.metalness = o.metal; if (o.rough != null) m.material.roughness = o.rough; if (m.material.map) m.material.map.anisotropy = 8; });
  if (!o.own) thing.applyMatrix4(lay(thing));
  side.add(thing); side.rotation.set(o.over ? Math.PI : 0, o.flip ? Math.PI : 0, 0); all.add(side); all.rotation.set(o.tilt ?? 0.12, o.turn ?? 0, o.up ? Math.PI / 2 : 0, 'ZYX'); s.add(all);
  const box = new THREE.Box3(); eachPoint(all, () => 1, v => box.expandByPoint(v)); if (o.show) box.max.x = box.min.x + (box.max.x - box.min.x) * o.show;
  const c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), k = Math.max(z.x / (W * 0.94), z.y / (H * 0.9)), L = Math.max(z.x, z.y);
  const cam = new THREE.OrthographicCamera(-W / 2 * k, W / 2 * k, H / 2 * k, -H / 2 * k, 0.01, 50); cam.position.set(c.x, c.y, c.z + 10);
  const sun = new THREE.DirectionalLight(0xfff4e6, o.sun ?? 1.9), rim = new THREE.DirectionalLight(0xcfe0ff, 1.2), near = new THREE.PointLight(0xffffff, (o.near ?? 0.9) * L * L, 0, 2);
  sun.position.set(-2, 5, 5); rim.position.set(3, 4, -2); near.position.set(c.x - L * 0.22, c.y + L * 0.34, c.z + L * 0.42); s.add(sun, rim, near);
  r.render(s, cam);
  const small = Object.assign(document.createElement('canvas'), {width: W, height: H}), x = small.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.domElement, 0, 0, W, H);
  if (o.show) { const g = x.createLinearGradient(W * 0.72, 0, W * 0.97, 0); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, W, H); }
  return small.toDataURL('image/webp', 0.9);
};
window.ready = true;
</script>`;

(async () => {
  const [models, ...only] = process.argv.slice(2);
  if (!models) { console.error('node extras-tools/gen_weapon_pics.js MODELS [name ...]'); process.exit(1); }
  const from = u => (u.startsWith('/v/') ? path.join(VENDOR, u.slice(3)) : path.join(models, u.slice(3)));
  const server = http.createServer((q, a) => {
    if (q.url === '/') { a.writeHead(200, {'Content-Type': 'text/html'}); return a.end(PAGE); }
    const f = from(q.url); if (q.url.includes('..') || !fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, {'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(a);
  }).listen(0, '127.0.0.1');
  await new Promise(ok => server.on('listening', ok));
  const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), page = await browser.newPage();
  page.on('pageerror', e => console.error(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready);
  fs.mkdirSync(OUT, {recursive: true});
  for (const [name, [files, how = {}]] of Object.entries(DRAW)) {
    if (only.length && !only.includes(name)) continue;
    const pic = await page.evaluate(([f, h]) => window.draw(f, h), [files, how]);
    fs.writeFileSync(path.join(OUT, name + '.webp'), Buffer.from(pic.split(',')[1], 'base64'));
  }
  await browser.close(); server.close();
})();
