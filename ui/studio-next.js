// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): Vice Studio, the showroom for the 3D models.
// A car, a character or both together, in a place built here in code: a hillside garage over a city at sunset, at night
// or by day, a photo studio, a neon night and an open sunset.
// three.js r187's WebGPURenderer (WebGL 2 where there is no WebGPU) with its own effects: screen-space bounce light and
// AO (SSGINode), reflections (SSRNode), bloom (BloomNode), temporal anti-aliasing (TRAANode).
// What makes the paint read as paint: the place itself is what the car reflects. Its lamps (long ceiling strips, soft
// boxes, neon) are bright panels, and the whole place is drawn into the light map the materials use (PMREMGenerator
// .fromScene, the "light former" way of lighting a car), again whenever a lamp moves: the light sweep slides a soft box
// along the car and its reflection travels over every panel. The floor is a real mirror image (a reflected camera, TSL's
// reflector), not a copy of the model. The room's own light (lamps, sky, and how it bounces between floor, walls and
// ceiling) is baked ahead of time into a small picture per time of day (THE BAKED ROOM LIGHT below): the same on every
// graphics card, and steady, because nothing about it is worked out while the view moves.
// Three states: moving (every frame, sharpness lowered by itself if the computer is slow), standing still (a short
// refinement, then nothing is drawn at all), and pictures (a wallpaper drawn at up to 4K, or the path traced Photo mode).
// The models come from the "Vice Studio" button on Vice Versa's 3D views (ui/extras-studio.js: GLB files in IndexedDB,
// the last car and the last character each kept) or .glb files picked here. All local: only this app's own files.
import * as THREE from 'three/webgpu';
import {pass, mrt, output, normalView, diffuseColor, velocity, metalness, roughness, packNormalToRGB, unpackRGBToNormal,
  sample, vec2, vec3, vec4, add, convertToTexture, screenUV, screenSize, uniform, mix, step, abs, positionLocal, mx_cell_noise_float, normalize, float,
  reflector, lights, pmremTexture, reflectVector, atan, fwidth, length, positionViewDirection, pow,
  attribute, materialColor, materialRoughness, materialMetalness, materialClearcoat, materialClearcoatRoughness, select, floor, fract, sin, cos, mod, min, dFdx, dFdy, normalLocal, clamp, mat3, max, dot, saturate, texture, uv, positionWorld, cameraPosition, mx_noise_float, smoothstep, exp, renderOutput, saturation, Fn, texture3D, normalWorld, materialEmissive, builtinGIContext, transformNormalToView} from 'three/tsl';
import {ssgi} from 'three/addons/tsl/display/SSGINode.js';
import {ao} from 'three/addons/tsl/display/GTAONode.js';
import {ssr} from 'three/addons/tsl/display/SSRNode.js';
import {traa} from 'three/addons/tsl/display/TRAANode.js';
// three.js dev files (r188-to-be) on r187, see ui/vendor/three-next/README.txt: temporal upscaling and voxel bounce light
import {taau} from 'three/addons-next/tsl/display/TAAUNode.js';
import {vxgi} from 'three/addons-next/lighting/vxgi/VXGINode.js';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {GroundedSkybox} from 'three/addons/objects/GroundedSkybox.js';
import {RectAreaLightTexturesLib} from 'three/addons/lights/RectAreaLightTexturesLib.js';
import {MeshoptDecoder} from './vendor/meshoptimizer/meshopt_decoder_reference.js';
import {initEdit} from './studio-edit.js';
import {initTap} from './studio-tap.js';
import {shotOf} from './studio-part.js';
import {initPhoto} from './studio-photo.js';
import {initPad} from './studio-pad.js';
import {preview as fitPreview, end as fitPreviewEnd} from './studio-preview.js';
import {initMore} from './studio-more.js';
import {take, tidy, fingerprint, lookKey} from './studio-direct.js';
import {bakeShade} from './studio-shade.js';
import {loadShop, buildShop, ROOM as SHOP, DOOR as SHOP_DOOR} from './studio-shop.js';

const $ = id => document.getElementById(id);
// a message that ends in '…' (or a %) is work going on: it gets a turning ring, drawn by the browser itself, so it keeps
// moving even while the page is busy making shaders
const msg = t => { const m = $('sn-msg'); m.textContent = t || ''; m.classList.toggle('busy', /…(\s*\d+%)?$/.test(t || '')); };
// lets the browser show a message before a long step starts
const painted = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HDR = {studio: 'vendor/hdri/studio_small_09_1k.hdr', sunset: 'vendor/hdri/venice_sunset_2k.hdr'};
// the page's switches (?shade=0, ?flatpic=0…). Shown in the editor it is a frame with no address of its own: there the
// editor's address is read, so a switch added to Vice Versa's address works in the showroom too
const QS = new URLSearchParams(location.search || (() => { try { return window.parent !== window ? window.parent.location.search : ''; } catch { return ''; } })());

// the places. garage: the hillside garage at a time of day; the others are open stages
const PLACES = {
  // the night workshop (studio-shop.js): own: lit by its own lamps only; box: its walls; fov: a wide lens, close to the car
  workshop: {bg: 0x06070c, own: true, box: SHOP, door: SHOP_DOOR, fov: 43, env: 0.78, exp: 1, hot: 0},
  cove: {hdr: 'studio', bg: 0x172640, amb: .35, env: 1.04, exp: 1, hot: 0},
  emerald: {bg: 0x031513, hdr: 'studio', amb: 0.14, env: 0.93, exp: 0.88, hot: 0},
  'garage-sunset': {garage: 'sunset'}, 'garage-night': {garage: 'night'}, 'garage-day': {garage: 'day'},
  studio: {bg: 0x050608, hdr: 'studio', amb: 0.3}, neon: {bg: 0x030208, hdr: 'studio', amb: 0.12, env: 0.41, exp: 0.95, hot: 0}, sunset: {hdr: 'sunset'}};
const PLACE_NAME = {workshop: 'Night workshop', cove: 'Bahia House', emerald: 'Emerald hall', 'garage-sunset': 'Coastal dusk', 'garage-night': 'City night', 'garage-day': 'Bay daylight', studio: 'Photo studio', neon: 'Neon night', sunset: 'Open sunset'};
// a time of day in the garage: the sky's colours, the sun, the ceiling strips, the city and the accent lamps
const TOD = {
  sunset: {zen: 0x1a1f5e, mid: 0xc8387a, hor: 0xff7a35, low: 0x241a33, sun: 0xffa45c, dir: [0.9, 0.075, 0.42], glow: 1, sunI: 2.1, sunC: 0xff8a50,
    strip: 0xfff0dc, stripI: 5.6, city: 0x2a1a30, face: 0.1, win: 1.6, cove: 0xff8a3c, coveI: 3, amb: 0.4, fill: 0.65, sky: 0xffc7a2, gnd: 0x4a3550, top: 0, palm: 0x0d080f, line: 0xff3048, lineI: 5},
  night: {zen: 0x01020a, mid: 0x0b0a2a, hor: 0x2a1d5a, low: 0x03040a, sun: 0x9fb4ff, dir: [0.7, 0.5, 0.5], glow: 0.06, sunI: 0, sunC: 0xffffff,
    strip: 0xe6efff, stripI: 6.5, city: 0x0a0b18, face: 0, win: 4.5, cove: 0x00d8ff, coveI: 4, amb: 0.16, fill: 0.35, sky: 0x93a4ff, gnd: 0x14142a, top: 0.9, palm: 0x020305, line: 0xff2eaa, lineI: 6},
  day: {zen: 0x1f5fc8, mid: 0x86b6f0, hor: 0xcfe6ff, low: 0x5d86a8, sun: 0xfff6e4, dir: [0.62, 0.62, 0.48], glow: 0.7, sunI: 3.4, sunC: 0xfff3e0,
    strip: 0xffffff, stripI: 3, city: 0x9fb0c6, face: 0.35, win: 0, cove: 0xffffff, coveI: 0.6, amb: 0.6, fill: 1.5, sky: 0xdfeaff, gnd: 0x8a8478, top: 0, palm: 0x24451f, line: 0xffffff, lineI: 0.5}};

// QUALITY LEVELS, for every kind of graphics card. What costs the most is switched by level, not the look of the place:
// its light map, lamps, floor mirror and skyline are the same on all three.
//   lite: no bounce light or paint reflections pass, lamps light the room through the light map only (no area lights),
//         a small floor mirror, fewer pixels while moving.   balanced: area lights and a bigger mirror.   full: reflections
//         in the paint too. The room's bounce light is baked (the same on every level). The live bounce light (SSGI)
// is an extra switch on every level, off to begin with: it is drawn with scattered samples, which can show as grain
// while the view moves.
// On every level the picture is drawn at full sharpness once the view rests (a slow card costs time, not quality).
const LEVELS = {
  lite: {name: 'Lite', fx: {gi: false, ssr: false, bloom: true, aa: true}, low: 0.5, px: 620e3, mirror: 0.34, area: false, shadow: 1024, envSize: 256, env: 1.35, envEvery: 6},
  balanced: {name: 'Balanced', fx: {gi: false, ssr: false, bloom: true, aa: true}, low: 0.65, px: 1.3e6, mirror: 0.5, area: false, shadow: 2048, envSize: 512, env: 1.35, envEvery: 3, ao: true, vx: 0.5, vxRes: 96},
  full: {name: 'Full', fx: {gi: true, ssr: true, bloom: true, aa: true}, low: 0.8, px: 2.6e6, mirror: 0.6, area: false, shadow: 2048, envSize: 1024, env: 1.35, envEvery: 2, ao: true, vx: 0.75, vxRes: 128}};
const DOWN = {full: 'balanced', balanced: 'lite'};
// a phone or a tablet: always the light level. Its browser builds every shader on the page's own thread and stops a page
// that takes too much memory, so a heavier level (or a step down from one, which builds them all again) holds the page still
const PHONE = /iphone|ipad|ipod|android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && (/macintosh/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches));
// a first guess from the graphics card's name; the frame rate corrects it downward later (never back up by itself)
function guessLevel() {
  if (PHONE) return 'lite';
  let name = '';
  try {
    // the card this page really draws with: the renderer's own context where there is one (a laptop has two cards)
    const own = renderer?.backend?.gl, opt = {powerPreference: 'high-performance'};
    const gl = own || document.createElement('canvas').getContext('webgl2', opt) || document.createElement('canvas').getContext('webgl', opt);
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) || '');
    if (!own) gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* no name: the middle level */ }
  S.gpu = name;
  if (/swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|videocore|intel\(r\) hd|hd graphics|uhd graphics|gma/i.test(name)) return 'lite';
  if (/rtx|radeon rx|rx \d{4}|arc\(tm\)|arc a\d|gtx (1[06][678]0|1660|980|1070|1080)|quadro rtx|apple m\d+ (pro|max|ultra)/i.test(name)) return 'full';
  return 'balanced';
}
const store = {get: k => { try { return localStorage.getItem('vv-studio-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('vv-studio-' + k, v); } catch { /* private mode */ } }};
function setLevel(k, why) {
  if (!LEVELS[k]) return;
  const L = LEVELS[k];
  S.level = k; S.dyn = 1; S.slow = S.fast = 0;
  Object.assign(S.fx, L.fx);
  if (L.vx && vxCan()) S.fx.gi = true;       // the live voxel bounce light: on by default where WebGPU runs it
  for (const f of Object.keys(S.fx)) if ($('fx-' + f)) $('fx-' + f).checked = S.fx[f];
  if (stage.bayMirror?.reflector) stage.bayMirror.reflector.resolutionScale = Math.min(.46,L.mirror);
  if (stage.mirror?.reflector) stage.mirror.reflector.resolutionScale = L.mirror;
  for (const l of [...(stage.strips || []), stage.warm, stage.warmSide]) if (l) l.visible = L.area;
  shadowTexel.value.set(1 / L.shadow, 1 / L.shadow);
  if (stage.key) stage.key.shadow.mapSize.set(L.shadow, L.shadow);   // three resizes the map at its next shadow draw; freeing it here by hand left one WebGPU draw reading a freed picture
  if ($('fx-level-note')) $('fx-level-note').textContent = why || '';
  if (pipeline) { lightMap(); buildPipeline(); fxBuilt(true); }
}
// a new effects chain (or new lamps): its shaders built side by side first, the view keeping its picture meanwhile; then
// the size is set and drawn as before. sized: resize() after
async function fxBuilt(sized) {
  if (asyncPipes()) await buildAlongside(scene, '');
  if (sized) resize();
}

const S = {place: 'emerald', finish: 'metallic', show: 'car', photo: false, exporting: false,
  car: null, person: null,                       // {root, size, wheels?} once loaded
  orig: null, print: {},                         // the car as it first came from the editor (for Before); what was last taken
  fx: {gi: true, ssr: true, bloom: true, aa: true}, res: 1, dyn: 1, auto: true, settle: 32, fly: null,
  sweep: {on: false, t: 0.24, play: 0, dirty: false}, lamps: false, stand: 20, turn: 0,
  frames: 0, last: performance.now(), fps: 0, ms: 0, slow: 0, fast: 0, samples: 0, sampleAt: 0, idle: false, home: null, envAt: 0};
let renderer, scene, camera, controls, pipeline, pmrem, envRT = null, pt = null, ptReady = false;
const hdr = {}, stage = {}, subjects = new THREE.Group();
const gradeSat = uniform(Number(QS.get('sat')) || 1.25), gradeCon = uniform(Number(QS.get('con')) || 1.06);
const split = uniform(0), flakeScale = uniform(650), flakeAmount = uniform(0.09), flakeKeep = uniform(QS.get('flake') === 'fade' ? 0 : 1), cabinU = uniform(0);
// draw again for a while: after any change the picture is refined for n frames, then the loop rests
// a change is drawn at the moving sharpness for 3 frames, then the last 14 at full sharpness (?settleFrames=70 sets the
// number)
const requestedFrames = Number(QS.get('settleFrames'));
const settleFrames = Number.isInteger(requestedFrames) && requestedFrames >= 15 && requestedFrames <= 240 ? requestedFrames : 17;
const poke = (n = settleFrames) => { S.settle = Math.max(S.settle, n); };
// THE CAR'S SHADE (ui/studio-shade.js): how open each spot in and around the car is to the room's light, baked once per
// car. Read here a little way out along the surface (so a panel reads the air beside it, not the inside of the part),
// it dims the light the car's solid materials take: the cabin, the arches and the underside go dark the way they do in
// a real car, while open paint stays as it was. Off in the Interior view (cabinU), where the roof lamp lights the cabin.
// ?shade=0: off
const blank3 = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
blank3.format = THREE.RedFormat; blank3.needsUpdate = true;
// smoothed like every baked shade: a picture read point by point is made into a different shader (a plain read, no
// filter), so it is read the same way here. ?blank3=nearest: off
if (QS.get('blank3') !== 'nearest') blank3.minFilter = blank3.magFilter = THREE.LinearFilter;
const shadeU = {on: uniform(0), min: uniform(new THREE.Vector3()), size: uniform(new THREE.Vector3(1, 1, 1)), cell: uniform(0.08), inv: uniform(new THREE.Matrix4())};
const shadeT = texture3D(blank3);
const shadeK = Fn(() => {
  const p = shadeU.inv.mul(vec4(positionWorld, 1)).xyz, n = normalize(shadeU.inv.mul(vec4(normalWorld, 0)).xyz);
  const q = p.add(n.mul(shadeU.cell.mul(0.8))).sub(shadeU.min).div(shadeU.size);
  const v = shadeT.sample(q.clamp(0, 1)).r;
  // the open air beside a panel is about half open (the car itself fills the other half): that is full light
  const k = pow(saturate(v.div(0.5)), 1.5).max(0.05);
  return mix(float(1), k, shadeU.on.mul(float(1).sub(cabinU)));
})();
const shadeDone = new WeakSet();
// a material of the car's solid parts takes the shade: its colour (so the light it sends back) and its room light
function shadeIt(p) {
  if (!p?.isNodeMaterial || shadeDone.has(p) || QS.get('shade') === '0') return p;
  if (p.transparent || p.userData.snGlass || p.userData.snLamp || p.userData.snIsPrint || p.isMeshBasicMaterial) return p;
  shadeDone.add(p);
  // Photo computes its own occlusion. Keep the unshaded source for traced rays.
  const pair = p.userData.snLive?.colorNode;
  const plain = pair ? pair[1] : p.colorNode;
  liveNode(p, 'colorNode', ((pair ? pair[0] : p.colorNode) || materialColor).mul(shadeK), plain);
  p.aoNode = p.aoNode ? p.aoNode.mul(shadeK) : shadeK;
  p.needsUpdate = true;
  return p;
}
// a plain material from the file becomes its node twin once (same settings), so it can take the shade
const twins = new WeakMap();
function nodeTwin(m) {
  if (!m || m.isNodeMaterial || m.transparent || m.isMeshBasicMaterial || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return m;
  if (!twins.has(m)) {
    const p = m.isMeshPhysicalMaterial ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
    // every setting copied over, as WebGPURenderer itself does when it draws a plain material (NodeLibrary.fromMaterial)
    for (const k in m) if (k !== 'uuid' && k !== 'type' && !/^is[A-Z]/.test(k) && typeof m[k] !== 'function') p[k] = m[k];
    p.userData = {...m.userData};
    twins.set(m, p);
  }
  return twins.get(m);
}
function shadeCar(root) {
  if (QS.get('shade') === '0') return;
  root.traverse(o => {
    if (!o.isMesh) return;
    const list = (o.userData.snOrig || [].concat(o.material)).map(m => (m && !m.userData?.snGlass && !m.userData?.snLamp && !m.userData?.snIsPrint && !(m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.05) ? shadeIt(nodeTwin(m)) : m));
    if (o.userData.snOrig) o.userData.snOrig = list;
    const now = [].concat(o.material).map(m => shadeIt(nodeTwin(m)));
    o.material = Array.isArray(o.material) ? now : now[0];
  });
}
async function bakeCar(car) {
  if (QS.get('shade') === '0') return;
  shadeU.on.value = 0;
  const see = m => !m || m.transparent || m.userData?.snGlass || m.userData?.snLamp || m.userData?.snIsPrint || (m.opacity ?? 1) < 0.95 || m.alphaTest > 0.3;
  try {
    const fast = QS.get('shadework') !== '0';                  // in workers and kept between visits; =0: on the page
    // the rough shade (made in well under a second) goes on at once, so the car looks finished while the full one is made
    const early = r => {
      if (S.car !== car) return;
      shadeT.value = r.tex; shadeU.min.value.copy(r.min); shadeU.size.value.copy(r.size); shadeU.cell.value = r.cell; shadeU.on.value = 1;
      console.info(`Vice Studio car shade: rough one first, ${r.ms} ms`);
      poke();
    };
    const got = await bakeShade(car.root, {skip: see, stale: () => S.car !== car, work: fast, keep: fast, early: fast ? early : null});
    if (!got || S.car !== car) return;
    shadeT.value = got.tex; shadeU.min.value.copy(got.min); shadeU.size.value.copy(got.size); shadeU.cell.value = got.cell;
    shadeU.on.value = 1; car.shade = got;
    console.info(`Vice Studio car shade: ${got.cells} boxes, ${got.rays} rays, ${got.from}, ${got.ms} ms`);
    if (S.photo && ptReady) pt.updateMaterials();
    poke();
  } catch (e) { console.warn('Vice Studio: car shade not baked', e); }
}
// the colour curves: ACES (punchy film look, the default), PBR Neutral (true product colour), AgX (soft, with the grade).
// exp: how much brighter or darker than ACES the same place is drawn, so a switch keeps the picture's brightness
const TONES = {aces: {map: 'ACESFilmicToneMapping', exp: 1}, neutral: {map: 'NeutralToneMapping', exp: 1.1}, agx: {map: 'AgXToneMapping', exp: 1}};
function toneSet() {
  S.aces = S.tone !== 'agx';
  renderer.toneMapping = THREE[TONES[S.tone].map];
  renderer.toneMappingExposure = S.aces ? 1.18 * TONES[S.tone].exp : 1.6;
}

// a few events with their times, for the speed tests (ViceStudio.marks): what happened around a slow frame
const marks = [];
function mark(what) { if (marks.length > 600) marks.splice(0, 300); marks.push([performance.now(), what]); }
// ---------- start
async function start() {

  // Start explicit files while the adapter and scene are being prepared.
  // Record errors until the normal handoff point so an early rejection is handled.
  const incoming = new Map();
  for (const k of ['car', 'person']) if (QS.get(k)) {
    incoming.set(k, fetch(QS.get(k), {priority: 'high'}).then(r => {
      if (!r.ok) throw new Error('Model request failed (' + r.status + ')');
      return r.arrayBuffer().then(async buffer => {
        const started = performance.now();
        const gltf = await readModel(buffer);
        return {buffer, gltf, elapsed:performance.now()-started};
      });
    }).catch(error => ({error})));
  }
  if (QS.get('place') === 'cove') loadBay();
  if (STUDIO || QS.get('place') === 'workshop') loadShop(PHONE);
  // WEBGPU FIRST. It builds a car's looks in about 2 seconds where
  // WebGL 2 takes 7 to 9, and draws the same picture. It is used wherever the browser has it, unless this computer was
  // sent back before (it lost its device, drew only black, or the box was unticked): that is remembered as gpu '0'.
  // ?gl=1 forces WebGL 2 for one visit, ?gpu=1 tries WebGPU again
  const wantGPU = QS.get('gpu') === '1' || (QS.get('gl') !== '1' && store.get('gpu') !== '0');
  const forceWebGL = !wantGPU || !('gpu' in navigator);
  const fell = store.get('fell'); store.set('fell', '');
  // WebGPU by default lets one draw write 32 bytes per pixel over all its pictures. This page writes five at once
  // (colour, normals, surface numbers, motion, lit colour: 40 bytes), which is over the default. The card is asked for
  // what it allows, up to the 64 this page needs room for
  // THE REASON, IN WORDS, WHEN WEBGPU CAN'T BE USED.
  // The card's name and the first thing WebGPU refused are kept, so the note on screen names the cause
  let timestamps = false;
  let requiredLimits, none = '';
  if (wantGPU && !('gpu' in navigator)) none = 'this browser has no WebGPU';
  if (!forceWebGL) {
    try {
      const ad = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
      if (!ad) none = 'the browser offered no graphics card for it';
      timestamps = !!ad?.features?.has('timestamp-query') && QS.get('timing') === '1';
      const i = ad?.info || {};
      S.gpuCard = [i.vendor, i.architecture, i.description || i.device].filter(Boolean).join(' ').slice(0, 70);
      const max = ad?.limits?.maxColorAttachmentBytesPerSample || 32;
      if (max > 32) requiredLimits = {maxColorAttachmentBytesPerSample: Math.min(max, 64)};
      // a high-quality car's material hands 17 values from each corner to each pixel and the default is 16: such a
      // piece was refused and not drawn. Cards allow more (28 or so) when asked
      const vary = ad?.limits?.maxInterStageShaderVariables || 16;
      if (vary > 16) requiredLimits = {...(requiredLimits || {}), maxInterStageShaderVariables: Math.min(vary, 28)};
    } catch (e) { none = 'asking for the graphics card failed: ' + String(e?.message || e).slice(0, 80); }
  }
  renderer = new THREE.WebGPURenderer({canvas: $('sn-view'), trackTimestamp: timestamps, antialias: false, forceWebGL, powerPreference: 'high-performance', ...(requiredLimits ? {requiredLimits} : {})});
  renderer.onDeviceLost = info => {
    fallBack('it lost the graphics device' + (info?.message ? ': ' + String(info.message).slice(0, 80) : ''));
    if (!S.fell) { S.gone = true; msg('The 3D view stopped: this device ran out of graphics memory. Your edits are kept. Go back and open the car again.'); }
  };
  // THE GAME'S KIND OF PICTURE: shade that stays grey and readable
  // instead of dropping to black, highlights that roll off softly, colour that stays true and full. ACES has harder
  // contrast and deeper blacks. AgX keeps the shade and the roll-off but
  // washes colour out a little, so the colour is put back after it (GRADE in buildPipeline). ?tone=aces: ACES
  // TRUE COLOUR: a third curve, Khronos PBR Neutral, made for showing products in their real colour: a red
  // stays red and a blue stays blue (ACES bends saturated blue towards purple and red towards orange, and pales bright
  // paint), and it only rolls off the brightest highlights. Picked in the panel (Colour), kept on this computer;
  // ?tone=aces|neutral|agx for one visit
  S.tone = TONES[QS.get('tone')] ? QS.get('tone') : TONES[store.get('tone')] ? store.get('tone') : 'aces';
  toneSet();
  S.light = ['photo', 'classic'].includes(QS.get('light')) ? QS.get('light') : store.get('light') === 'photo' ? 'photo' : 'classic';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  if (wantGPU && !renderer.backend?.isWebGPUBackend) none ||= 'it would not start';
  // the first thing WebGPU refuses is the cause; what follows is mostly its echo
  try { renderer.backend?.device?.addEventListener?.('uncapturederror', e => { S.gpuSaid ||= String(e?.error?.message || e).replace(/\s+/g, ' ').slice(0, 160); console.error('Vice Studio: WebGPU said,', S.gpuSaid); }); } catch { /* no device */ }
  THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
  pmrem = new THREE.PMREMGenerator(renderer);
  scene = new THREE.Scene();
  scene.environmentNode = stage.roomEnv = new RoomEnv();
  scene.add(subjects);
  camera = new DockCamera(32, 1, 0.05, 600);
  camera.position.set(-5.2, 1.6, -6.4);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.autoRotateSpeed = 0.8;
  controls.addEventListener('change', () => { poke(); if (S.photo && ptReady) pt.updateCamera(); });
  controls.addEventListener('start', () => { S.fly = null; });
  buildStage();
  // The city, wardrobe and concrete textures belong only to the original garage.
  // the level: the one picked in the panel, else the one this computer settled on before, else a guess from the card
  const guess = guessLevel(), pick = store.get('pick'), kept = store.get('level');
  S.pick = LEVELS[QS.get('level')] ? QS.get('level') : LEVELS[pick] && !PHONE ? pick : 'auto';
  setLevel(S.pick !== 'auto' ? S.pick : LEVELS[kept] && !PHONE ? kept : guess);
  // THE PICTURE AS IT OPENS: drawn finer than the screen on a gaming card (Ultra), the sweep light on, and
  // nothing else to tick. Bounce light and reflections in the paint are on at Full and their switches show, so a slower card can turn them off
  if (S.level === 'full') { S.res = 1.5; $('fx-res').value = '1.5'; }
  if (STUDIO) {
    S.place = 'workshop';
    carWorkspace();
  }
  cabin(false);   // the cabin's lamps exist from the start, dark: a lamp added later would rebuild every lit material
  if (QS.get('beamlamps') !== 'new') beamLamps();       // and so do the car's own (headlight beams, tail lamps)
  await setPlace(!STUDIO && PLACES[QS.get('place')] ? QS.get('place') : S.place);
  buildPipeline();
  // the place's own shaders and the effects', side by side (not waited for here: the panel and the first car come meanwhile)
  const side = asyncPipes();
  resize(side);
  if (side) buildAlongside(scene, '').catch(e => console.warn('Vice Studio', e));
  addEventListener('resize', resize);
  wire();
  // EXTRAS: the More models shelf (studio-more.js): creatures, the cast, people, animals, and the game's moves
  if (!STUDIO) S.more = initMore({S, showModel, poke, parse: async buffer => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l.parseAsync(buffer, './'); }});
  if (QS.get('hold') !== '1') renderer.setAnimationLoop(frame);      // ?hold=1: a test draws its own frames
  // standing in for the Car Editor Studio, with the editor's list of cars there: the car is picked first (studio-edit.js
  // first), so nothing is built here until then.
  const PICK = STUDIO && (() => { try { const B = window.parent.SGExtras3D.bridge; return !!B.strip?.() && !!B.panel?.() && !B.chosen?.(); } catch { return false; } })();
  const got = PICK ? (msg('Pick a car in the panel to bring it in.'), true) : await fromHandoff();
  for (const [k, pending] of incoming) {
    const data = await pending;
    if (data.error) throw data.error;
    await placeModel(data.buffer, data.gltf, k, 'A model file.', data.elapsed);
  }
  incoming.clear();
  if (QS.get('hold') === '1') S.auto = false;
  // the Edit panel: there when this page was opened from Vice Versa; open at once if a car is in its Car Editor Studio
  if (EMBED === 'car') {
    // INSIDE THE CAR EDITOR STUDIO: its own lists are right beside this view, so there is no copy of them here. The car
    // in the editor is looked at a few times a second and taken over whenever anything on it changed
    document.body.classList.add('sn-embed');
    $('sn').classList.add('bare'); $('sn-show').hidden = false;      // the panel starts folded away: the view is smaller here
    let busy = false;
    setInterval(async () => {
      if (busy || S.exporting || document.hidden) return;
      busy = true;
      try { if (!S.car ? bridgeOf()?.viewer() : changedLive()) await showEdited(); } catch (e) { console.error('Vice Studio', e); } finally { busy = false; }
    }, 400);
  } else {
    S.edit = initEdit({showCar: showEdited, changed: changedLive, say: msg, first: PICK ? () => fromHandoff() : null,
      // a size slider being dragged: the car here moves at once (studio-preview.js); null puts it back. ?preview=0: off
      preview: q => { if (QS.get('preview') === '0') return; if (!q) fitPreviewEnd(); else if (!fitPreview(S.car?.root, q)) return; poke(); }, look: STUDIO ? lookAt : null});
    try { if ((S.car || STUDIO) && bridgeOf()?.panel()) await S.edit.show(true); } catch { /* opened by itself */ }
    if (STUDIO) initTap({canvas: renderer.domElement, THREE, camera: () => camera, root: () => (localStorage.getItem('vv-tap-view') === '1' && S.car && !S.photo && !S.inside && S.show !== 'person' && !S.before && S.edit.open && !S.edit.cars ? S.car.root : null), open: (...a) => S.edit.go(...a)});
  }
  if (none && (QS.get('gpu') === '1' || store.get('gpu') === '1')) msg('WebGPU is not on here (' + none + '), so this is WebGL 2. Everything but Photo mode works.');
  else if (fell) msg('WebGPU didn’t draw on this computer (' + fell + '), so this is WebGL 2. Everything but Photo mode works.');
  else if (!got && !S.car && !S.person) msg('Press Vice Studio on a 3D view in Vice Versa, or open a .glb file in the panel.');
  globalThis.ViceStudio = {marks, get tracer() { return pt; }, films: filmClear, take: (kind, o) => takeLive(kind, {label: 'from Vice Versa', ...o}), S, stage, flake: {flakeScale, flakeAmount, flakeKeep}, frame, showModel, setLevel, LEVELS, flyTo, view, setPlace, wallpaper, BAKE, TOD, sky, THREE, get building() { return pipes.wait; }, get controls() { return controls; }, get camera() { return camera; }, get renderer() { return renderer; }};
}

// WebGPU failed here: remember it, and load the page again on WebGL 2 (once; never a loop)
function fallBack(why) {
  if (!renderer?.backend?.isWebGPUBackend || S.fell) return;
  S.fell = true;
  console.error('Vice Studio: WebGPU gave up,', why);
  store.set('gpu', '0'); store.set('fell', why + (S.gpuSaid ? '; it said: ' + S.gpuSaid : '') + (S.gpuCard ? '; card: ' + S.gpuCard : ''));
  const u = new URL(location.href); u.searchParams.delete('gpu');
  location.replace(u.href);
}
// is the picture nothing but black? (a small copy of the canvas, read back right after it was drawn)
function allBlack() {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(renderer.domElement, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 6 || d[i + 1] > 6 || d[i + 2] > 6) return false;
    return true;
  } catch { return false; }
}

// ---------- the open stages: floor, shadow catcher, key light, soft boxes, neon bars, the sweep light
// PHOTO STUDIO LIGHT. In a real studio a soft box is hundreds of times brighter than the walls, so the clear
// coat shows it as a crisp bright shape all by itself. Here the room's lamps are only 1 to 7 times brighter, and a
// hand-made glow (coatHot) is added on top. With Studio light set to Photo, every lamp
// of the room is drawn LAMP_PHOTO times brighter (what the paint, the glass and the light map see), and the hand-made
// glow is off. The walls and floor are lit as before. Classic: neither. ?light=photo|classic for one visit
const LAMP_PHOTO = +(new URLSearchParams(location.search).get('lampx') || 8), lampX = uniform(1);
const lamp = (hex, k) => { const m = new THREE.MeshStandardNodeMaterial({color: 0x000000, emissive: hex, emissiveIntensity: k, side: THREE.DoubleSide}); liveNode(m, 'emissiveNode', materialEmissive.mul(lampX)); return m; };
function box(w, h, d, mat, x, y, z, parent, shadow = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
}
// a floor that shows what stands on it: the mirror picture (one reflected camera for every floor here), faint when
// looked at from above and stronger at a low angle, added to the floor's own colour
// SOFT AWAY FROM THE CAR. A real polished floor (Bahia's terrace does this) shows what touches it crisp and lets the
// image spread with distance from the car's outline, and mirrors little face-on (Schlick, F0 about 0.05) and a lot at a
// low angle. Mip-mapped mirror + 5 staggered taps, as on the terrace. ?floor=old: a plain even mirror
// the car's outline on the floor (set each time a car comes in), shared by every floor that blurs away from it
function footprint() {
  return stage.foot ||= {half: uniform(new THREE.Vector2(1, 2.2)), wheels: Array.from({length: 4}, () => uniform(new THREE.Vector3(0, 0, 99))), tyre: uniform(new THREE.Vector2(0.17, 0.2))};
}
function mirrorMat(hex, rough, strength) {
  const m = new THREE.MeshStandardNodeMaterial({color: hex, roughness: rough, metalness: 0});
  if (QS.get('floor') === 'old') {
    const graze = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), 3);
    m.emissiveNode = stage.mirror.rgb.min(vec3(1.6)).mul(mix(float(0.28), float(1), graze)).mul(strength);
    return m;
  }
  const F = footprint(), past = abs(positionWorld.xz).sub(F.half);
  const spread = smoothstep(0, 2.2, length(max(past, vec2(0)))).mul(0.85).add(0.15);
  const softness = spread.mul(3.2).add(0.6);
  const lod = max(float(0), softness.add(screenSize.y.div(1440).log2()).sub(1.15));
  const radius = softness.mul(spread).mul(2.6).div(screenSize);
  const tap = (x, y) => stage.mirror.sample(stage.mirror.uvNode.add(radius.mul(vec2(x, y)))).level(lod).rgb;
  const picture = tap(0, 0).mul(0.32).add(tap(-0.8, -0.35).add(tap(0.8, 0.35)).add(tap(0.35, -0.8)).add(tap(-0.35, 0.8)).mul(0.17));
  const facing = saturate(dot(normalView, positionViewDirection));
  const fresnel = float(0.05).add(pow(float(1).sub(facing), 5).mul(0.95));
  // fades out with distance as the gloss breaks up (and the far image is only room, already blurred)
  m.emissiveNode = picture.min(vec3(1.6)).mul(fresnel).mul(float(1).sub(spread.mul(0.35))).mul(strength).mul(2.2);
  return m;
}
// on a phone the floor mirrors the place but not the car: every material of the car would need a second shader for it,
// which doubles the time before the car can be used. Its shadow still stands it on the floor
function lightMirror(m) {
  if (!PHONE || !m?.reflector) return m;
  const draw = m.reflector.updateBefore;
  m.reflector.updateBefore = function (...a) {
    const was = subjects.visible;
    subjects.visible = false;
    try { return draw.apply(this, a); } finally { subjects.visible = was; }
  };
  return m;
}
function buildStage() {
  stage.mirror = lightMirror(reflector({resolutionScale: 0.5, generateMipmaps: QS.get('floor') !== 'old'}));
  stage.mirror.target.rotateX(-Math.PI / 2);
  scene.add(stage.mirror.target);
  stage.plain = new THREE.MeshStandardMaterial({color: 0x08090b, roughness: 0.5, metalness: 0});   // the floor while the light map is made
  stage.floorMat = mirrorMat(0x050506, 0.6, uniform(0.4));
  stage.floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96), stage.floorMat);
  stage.floor.rotation.x = -Math.PI / 2;
  stage.floor.receiveShadow = true;
  scene.add(stage.floor);
  stage.catcher = new THREE.Mesh(new THREE.CircleGeometry(20, 64), new THREE.ShadowMaterial({opacity: 0.55}));
  stage.catcher.rotation.x = -Math.PI / 2;
  stage.catcher.position.y = 0.002;
  stage.catcher.receiveShadow = true;
  scene.add(stage.catcher);
  // a soft fill from all round (sky colour above, floor colour below): the side of the car away from the sun is never black
  stage.fill = new THREE.HemisphereLight(0xffffff, 0x444444, 0);
  scene.add(stage.fill);
  stage.key = new THREE.DirectionalLight(0xffffff, 2.2);
  stage.key.castShadow = true;
  stage.key.shadow.mapSize.set(2048, 2048);
  stage.key.shadow.radius = 4;
  stage.key.shadow.filterNode = smoothShadow;
  stage.key.shadow.bias = -0.0003;
  stage.key.shadow.normalBias = 0.02;
  scene.add(stage.key, stage.key.target);
  // the photo studio: a big soft box overhead and a tall one either side. The paint shows them as long clean bands
  stage.soft = new THREE.Group();
  const panel = (w, h, k, x, y, z, light) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lamp(0xffffff, k));
    m.position.set(x, y, z); m.lookAt(0, 0.6, 0);
    stage.soft.add(m);
    if (light) { const l = new THREE.RectAreaLight(0xffffff, light, w, h); l.position.copy(m.position); l.lookAt(0, 0.6, 0); stage.soft.add(l); }
  };
  panel(6, 2.6, 1.0, 0, 6.5, 0, 0.8);
  panel(0.9, 4.2, 1.3, -10, 2.4, -2, 0.5);
  panel(0.9, 4.2, 1.3, 10, 2.4, 2, 0.5);
  panel(5, 0.4, 1.6, 0, 3.6, -11, 0);
  scene.add(stage.soft);
  // neon night: a cyan and a magenta light bar either side, a soft white panel above
  stage.neon = new THREE.Group();
  const bar = (hex, x) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), lamp(hex, 9));
    const l = new THREE.RectAreaLight(hex, 14, 0.25, 2.6);
    l.position.set(0, 0, 0.05);
    g.add(m, l);
    g.position.set(x, 1.6, -1.2);
    g.lookAt(0, 0.7, 0);
    l.lookAt(0, 0.7, 0);
    return g;
  };
  const top = new THREE.RectAreaLight(0xffffff, 3, 4, 1.4);
  top.position.set(0, 4, 0);
  top.lookAt(0, 0, 0);
  const topMesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.4), lamp(0xffffff, 1.6));
  topMesh.position.copy(top.position);
  topMesh.rotation.x = Math.PI / 2;
  stage.neon.add(bar(0x00e5ff, -3.4), bar(0xff2eaa, 3.4), top, topMesh);
  scene.add(stage.neon);
  // ONE SET OF AREA LAMPS FOR BOTH PLACES. Which lamps light a shader is part of the shader, so switching places would
  // make every shader of the car again.
  // The lamps above only say where and how bright: three lamps that never leave the scene take their place, size and
  // colour (areaPool). ?areapool=0: off
  if (QS.get('areapool') !== '0') {
    stage.areaSrc = {studio: [], neon: []};
    stage.soft.traverse(o => { if (o.isRectAreaLight) { o.visible = false; stage.areaSrc.studio.push(o); } });
    stage.neon.traverse(o => { if (o.isRectAreaLight) { o.visible = false; stage.areaSrc.neon.push(o); } });
    stage.areaPool = Array.from({length: Math.max(stage.areaSrc.studio.length, stage.areaSrc.neon.length)}, () => { const l = new THREE.RectAreaLight(0xffffff, 0, 1, 1); scene.add(l); return l; });
  }
  // the sweep light: a soft box across the car that slides from nose to tail; the light map is made again as it moves,
  // so its reflection runs over the paint
  stage.sweep = new THREE.Group();
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.55), lamp(0xffffff, 7));
  sm.rotation.x = Math.PI / 2;
  const sl = new THREE.RectAreaLight(0xffffff, 9, 3.6, 0.55);
  sl.rotation.x = -Math.PI / 2;
  stage.sweep.add(sm, sl);
  stage.sweep.visible = S.sweep.on;
  scene.add(stage.sweep);
  // THE CAR'S OWN SHADE ON THE FLOOR, whatever the lamps do: it is what sits a car on the ground. It has the car's own
  // outline: dark under the whole body, fading out over a
  // hand's width past its edge, and darkest in a small patch where each tyre meets the floor
  footprint();
  const bm = new THREE.MeshBasicNodeMaterial({transparent: true, depthWrite: false, fog: false});
  bm.colorNode = vec3(0);
  bm.opacityNode = Fn(() => {
    const q = positionWorld.xz, F = stage.foot;
    const d = abs(q).sub(F.half.sub(0.22));                                   // how far outside the body's outline (corners rounded)
    const out = length(max(d, vec2(0))).add(min(max(d.x, d.y), float(0))).sub(0.22);
    const body = float(1).sub(smoothstep(-0.3, 0.3, out)).mul(0.86);
    let tyres = float(0);
    for (const w of F.wheels) { const e = q.sub(w.xz).div(F.tyre); tyres = max(tyres, exp(dot(e, e).mul(-0.5)).mul(0.97)); }
    return max(body, tyres);
  })();
  stage.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bm);
  stage.blob.rotation.x = -Math.PI / 2; stage.blob.position.y = 0.006; stage.blob.renderOrder = 1; stage.blob.visible = false;
  scene.add(stage.blob);
  // the car's own lamps (Headlights): two warm beams ahead of the nose, a red glow behind the tail
  stage.beams = new THREE.Group();
  stage.beams.visible = true;     // always: the lamps switch by brightness (beamsOn), never by showing lights
  scene.add(stage.beams);
}

// ---------- the garage: a room on a hillside, one wall open to the sky over a city
const sky = {zen: uniform(new THREE.Color()), mid: uniform(new THREE.Color()), hor: uniform(new THREE.Color()), low: uniform(new THREE.Color()), sun: uniform(new THREE.Color()),
  dir: uniform(V3(1, 0.1, 0)), glow: uniform(1)};
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// the sky's colour in a direction (a node): a dusk gradient from the horizon up, the sun's disc and its glow
function skyColour(d) {
  const sd = max(dot(d, normalize(sky.dir)), 0);
  const above = mix(mix(sky.hor, sky.mid, saturate(d.y.mul(7))), sky.zen, pow(saturate(d.y.sub(0.06).mul(1.4)), 0.6));
  const below = mix(sky.hor, sky.low, saturate(d.y.negate().mul(7)));
  return mix(below, above, step(0, d.y)).add(sky.sun.mul(pow(sd, 2200).mul(7).add(pow(sd, 90).mul(0.45)).add(pow(sd, 8).mul(0.16))).mul(sky.glow));
}
// the city across the bay: one picture of towers in the haze, one of their lit windows (drawn over it, brighter at night)
// THE SKYLINE, drawn once into two wide pictures. Towers: each building with two faces (one a little lighter), floor
// lines, setbacks, crowns, spires, in three rows that fade into the haze. Its red channel is how deep in the haze a
// building stands, green its shade, blue its sun-side face. Windows: lit floor by floor in each building's own colour,
// lit crowns and edge strips, beacons, street lights along the shore
const CITY = {rep: 3, h: 66, r: 250};
function cityTextures() {
  const W = 8192, H = 1024, a = document.createElement('canvas'), b = document.createElement('canvas');
  a.width = b.width = W; a.height = b.height = H;
  const ca = a.getContext('2d'), cb = b.getContext('2d'), r = rng(2026);
  cb.fillStyle = '#000'; cb.fillRect(0, 0, W, H);
  const LED = [[0, 229, 255], [255, 46, 170], [255, 255, 255], [255, 170, 80], [120, 120, 255]];
  const col = (hz, g, bl = 0) => `rgb(${Math.round(hz * 255)},${Math.round(Math.min(1, g) * 255)},${bl})`;
  function tower(x, w, h, hz, detail) {
    const g = 0.5 + r() * 0.4, face = r() < 0.85 ? 0.22 + r() * 0.3 : 0, kind = r();
    const parts = [[x, w, h]];
    if (h > 300 && kind < 0.45) { const k = 0.12 + r() * 0.12; parts.push([x + w * k, w * (1 - 2 * k), h * (1.07 + r() * 0.1)]); if (r() < 0.5) parts.push([x + w * (k + 0.14), w * (1 - 2 * k - 0.28), h * (1.2 + r() * 0.06)]); }
    else if (h > 200 && kind < 0.6) parts.push([x + w * 0.55, w * 0.45, h * (1.05 + r() * 0.12)]);            // a tall and a short wing
    const top = Math.max(...parts.map(q => q[2])), tp = parts.find(q => q[2] === top);
    for (const [px, pw, ph] of parts) {
      ca.fillStyle = col(hz, g); ca.fillRect(px, H - ph, pw, ph);
      if (face) { ca.fillStyle = col(hz, g * 1.22, 210); ca.fillRect(px, H - ph, pw * face, ph); }
      cb.fillStyle = '#000'; cb.fillRect(px - 0.5, H - ph - 0.5, pw + 1, ph + 1);
      if (detail) {
        ca.fillStyle = `rgba(${Math.round(hz * 255)},${Math.round(g * 150)},0,0.4)`;
        for (let y = H - ph + 8; y < H; y += 8) ca.fillRect(px, y, pw, 1);                                   // floor lines
        ca.fillRect(px + pw * face, H - ph, 1.2, ph);                                                        // the corner
      }
    }
    // the top: a sloped crown, a rounded one, a mast, a pool deck's rail, or flat with plant rooms
    const [tx, tw, th] = tp, ct = r();
    ca.fillStyle = col(hz, g * 0.92);
    if (ct < 0.16 && th > 260) { ca.beginPath(); ca.moveTo(tx, H - th); ca.lineTo(tx + tw, H - th); ca.lineTo(tx + tw, H - th - tw * 0.2); ca.lineTo(tx, H - th - tw * 0.75); ca.fill(); }
    else if (ct < 0.28 && th > 220) { ca.beginPath(); ca.ellipse(tx + tw / 2, H - th, tw / 2, tw * 0.3, 0, Math.PI, 0); ca.fill(); }
    else if (ct < 0.5) { ca.fillRect(tx + tw * 0.2, H - th - 7, tw * 0.3, 7); ca.fillRect(tx + tw * 0.62, H - th - 4, tw * 0.2, 4); }
    let mast = 0;
    if (th > 420 && r() < 0.6) { mast = th * (0.1 + r() * 0.12); ca.fillRect(tx + tw * 0.5 - 1.5, H - th - mast, 3, mast); ca.fillRect(tx + tw * 0.5 - 4, H - th - mast * 0.35, 8, mast * 0.35); }
    // the lights
    const dim = 1 - hz * 0.75, warm = r(), tint = warm < 0.62 ? [255, 205, 140] : warm < 0.88 ? [225, 235, 255] : LED[Math.floor(r() * 2)];
    const lit = 0.06 + r() * r() * 0.5, px = detail ? 5 : 4, fl = 8;
    for (const [qx, qw, qh] of parts) for (let y = H - qh + 5; y < H - 12; y += fl) {
      const row = r() < 0.05 ? 0.9 : lit * (0.5 + r());                                                     // now and then a whole floor is on
      for (let wx = qx + 2; wx < qx + qw - 3; wx += px) if (r() < row) {
        cb.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${(0.25 + r() * 0.75) * dim})`;
        cb.fillRect(wx, y, r() < 0.2 ? px * 2 - 2 : px - 2, 4);
      }
    }
    if (th > 280 && r() < 0.42) {                                                                           // a lit crown and edges
      const c = LED[Math.floor(r() * LED.length)], on = `rgba(${c[0]},${c[1]},${c[2]},${dim})`;
      cb.fillStyle = on; cb.fillRect(tx, H - th, tw, 5 + r() * 9);
      if (r() < 0.55) { cb.fillRect(tx, H - th, 2.5, th * (0.3 + r() * 0.7)); cb.fillRect(tx + tw - 2.5, H - th, 2.5, th * (0.3 + r() * 0.7)); }
    }
    if (mast) { cb.fillStyle = `rgba(255,40,40,${dim})`; cb.fillRect(tx + tw * 0.5 - 2.5, H - th - mast - 2, 5, 5); }
    else if (th > 330) { cb.fillStyle = `rgba(255,40,40,${dim * 0.9})`; cb.fillRect(tx + 2, H - th - 3, 3.5, 3.5); cb.fillRect(tx + tw - 5, H - th - 3, 3.5, 3.5); }
  }
  // how built up it is along the shore: two downtowns of different size in each picture, low blocks between
  const bump = (x, at, wide) => Math.exp(-(((x / W - at + 1.5) % 1 - 0.5) ** 2) / (wide * wide));
  const dens = x => Math.min(1, bump(x, 0.3, 0.085) + 0.72 * bump(x, 0.74, 0.06) + 0.3 * bump(x, 0.53, 0.03));
  for (let x = 0; x < W;) { const w = 22 + r() * 46, d = dens(x + 500); tower(x, w - 1, 60 + r() * 90 + d * r() * 260, 0.78, false); x += w; }
  for (let x = 0; x < W;) { const w = 30 + r() * 56, d = dens(x - 200); if (r() < 0.45 + d * 0.5) tower(x, w - 3, 70 + r() * 110 + d * (0.3 + r() * 0.7) * 420, 0.46, true); x += w * (0.8 + r() * 0.6); }
  for (let x = 0; x < W;) {
    const w = 44 + r() * 62, d = dens(x);
    if (r() < 0.16 + d * 0.8) tower(x, w - 4, 80 + r() * 120 + d * d * (0.35 + r() * 0.65) * 720, 0.06 + r() * 0.12, true);
    x += w * (0.75 + r() * (1.6 - d));
  }
  // the shore: a low dark line of trees and sea wall, street lights along it
  for (let x = 0; x < W; x += 3) { ca.fillStyle = col(0.2, 0.32 + r() * 0.1); const t = 10 + r() * 9 + 5 * Math.sin(x * 0.02); ca.fillRect(x, H - t, 3.5, t); cb.fillStyle = '#000'; cb.fillRect(x, H - t, 3.5, t); }
  for (let x = 4; x < W; x += 13 + r() * 9) { cb.fillStyle = `rgba(255,${180 + Math.floor(r() * 50)},110,${0.5 + r() * 0.5})`; cb.fillRect(x, H - 9 - r() * 5, 3, 3); }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return [tex(a, false), tex(b, true)];
}
// a building's colour from the towers picture: its own shade in the city's colour, the sun on its lit face, sunk in haze
const cityU = {col: uniform(new THREE.Color()), face: uniform(0.3), win: uniform(1)};
function cityColour(t, v) {
  const haze = mix(sky.hor, sky.mid, 0.35), deep = saturate(t.r.mul(t.r).mul(1.1).add(pow(float(1).sub(saturate(v)), 4).mul(0.3)));
  return mix(cityU.col.mul(t.g.mul(1.5)).add(sky.sun.mul(t.b).mul(cityU.face)), haze, deep);
}
// a palm for the terrace, as a cut-out: a leaning trunk and a crown of fronds
function palmTexture(seed) {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 1024, g = c.getContext('2d'), r = rng(seed);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const lean = (r() - 0.5) * 150, top = [W / 2 + lean, 250];
  for (let i = 0; i <= 260; i++) {                // the trunk, thinner towards the crown
    const u = i / 260, x = W / 2 + lean * u * u, y = H - (H - top[1]) * u;
    g.beginPath(); g.arc(x, y, 13 - 6 * u, 0, 7); g.fill();
  }
  for (let f = 0; f < 15; f++) {
    const ang = -Math.PI * (0.02 + (f / 14) * 0.96) + (r() - 0.5) * 0.18, len = 170 + r() * 80, droop = 90 + r() * 110;
    let px = top[0], py = top[1];
    for (let i = 1; i <= 26; i++) {
      const u = i / 26, x = top[0] + Math.cos(ang) * len * u, y = top[1] + Math.sin(ang) * len * u * (1 - u * 0.55) + droop * u * u;
      g.lineWidth = 5 * (1 - u) + 1; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke();
      const dx = x - px, dy = y - py, n = Math.hypot(dx, dy) || 1, l = 34 * Math.sin(u * Math.PI) + 6;
      g.lineWidth = 2.2;
      for (const sgn of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (-dy / n * sgn * 0.75 + dx / n * 0.65) * l, y + (dx / n * sgn * 0.75 + dy / n * 0.65) * l + l * 0.35); g.stroke(); }
      px = x; py = y;
    }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  return t;
}
const TEX = 'vendor/textures/';
function concrete(name, tile, extra = {}) {
  const L = new THREE.TextureLoader(), get = (kind, srgb) => {
    const t = L.load(TEX + name + '_' + kind + '.jpg', () => { poke(); S.relight = true; });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return {map: get('diff_' + tile, true), normalMap: get('nor_gl_' + tile), roughnessMap: get('rough_' + tile), ...extra};
}
// a box with its concrete laid at one size on every face (uv from the box's own measures)
function cbox(w, h, d, mat, x, y, z, parent, shadow = true, tile = 2.7) {
  const m = box(w, h, d, mat, x, y, z, parent, shadow), g = m.geometry, uvA = g.getAttribute('uv'), nA = g.getAttribute('normal'), pA = g.getAttribute('position');
  for (let i = 0; i < uvA.count; i++) {
    const nx = Math.abs(nA.getX(i)), ny = Math.abs(nA.getY(i));
    const u = nx > 0.5 ? pA.getZ(i) : pA.getX(i), v = ny > 0.5 ? pA.getZ(i) : pA.getY(i);
    uvA.setXY(i, (u + x * (nx > 0.5 ? 0 : 1) + (nx > 0.5 ? z : 0)) / tile, (v + (ny > 0.5 ? z : y)) / tile);
  }
  return m;
}
function buildGarage() {
  const G = stage.garage = new THREE.Group(), X = 8, Z = 7, H = 4.4, SEA = -5;
  // the sky: colours worked out per pixel, so it stays sharp at any size (a 2K sky photo behind a window is a blur)
  const skyMat = new THREE.MeshBasicNodeMaterial({side: THREE.BackSide, fog: false, depthWrite: false});
  skyMat.colorNode = skyColour(normalize(positionLocal));
  stage.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), skyMat);
  G.add(stage.dome);
  const [towers, windows] = cityTextures();
  // the bay: the sky's own colours mirrored in rippled water, so the sun lays a path of light across it
  const seaMat = new THREE.MeshBasicNodeMaterial({fog: false});
  const v = normalize(positionWorld.sub(cameraPosition)), far = saturate(positionWorld.xz.length().div(260));
  const rip = vec3(mx_noise_float(vec3(positionWorld.x.mul(0.22), positionWorld.z.mul(0.9), 1.7)), 0, mx_noise_float(vec3(positionWorld.x.mul(0.3), positionWorld.z.mul(1.3), 9.2))).mul(float(0.07).sub(far.mul(0.05)));
  // what the water mirrors: the sky, and the skyline where the mirrored ray meets it (its towers and their lights, drawn out long)
  const rd = normalize(vec3(v.x, v.y.negate().max(0.004), v.z).add(rip)), flat = rd.xz.length().max(0.001), dn = rd.xz.div(flat);
  const hit = float(CITY.r).sub(dot(positionWorld.xz, dn)).div(flat), hv = rd.y.mul(hit).div(CITY.h);
  const huv = vec2(atan(dn.x, dn.y).div(Math.PI * 2).mul(CITY.rep), hv), ht = texture(towers, huv), inside = step(hv, 0.999);
  const mirrored = mix(skyColour(rd), cityColour(ht, hv), ht.a.mul(inside)).add(texture(windows, huv).rgb.mul(cityU.win).mul(inside).mul(1.3));
  seaMat.colorNode = mirrored.mul(0.62).add(sky.low.mul(0.25));
  stage.sea = new THREE.Mesh(new THREE.CircleGeometry(298, 64), seaMat);
  stage.sea.rotation.x = -Math.PI / 2; stage.sea.position.y = SEA;
  G.add(stage.sea);
  const ring = () => new THREE.CylinderGeometry(CITY.r, CITY.r, CITY.h, 128, 1, true), cuv = uv().mul(vec2(CITY.rep, 1));
  const cm = new THREE.MeshBasicNodeMaterial({transparent: true, side: THREE.BackSide, fog: false, depthWrite: false});
  const ct = texture(towers, cuv);
  cm.colorNode = cityColour(ct, uv().y); cm.opacityNode = ct.a;
  const wm = new THREE.MeshBasicNodeMaterial({transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false, depthWrite: false});
  wm.colorNode = texture(windows, cuv).rgb.mul(cityU.win);
  stage.city = new THREE.Mesh(ring(), cm);
  stage.cityWin = new THREE.Mesh(ring(), wm);
  stage.city.position.y = stage.cityWin.position.y = SEA + CITY.h / 2;
  stage.city.renderOrder = 1; stage.cityWin.renderOrder = 2;
  G.add(stage.city, stage.cityWin);
  // palms on the slope below the terrace: cut-outs facing the room
  stage.palmMat = [3, 8, 21].map(seed => new THREE.MeshBasicMaterial({map: palmTexture(seed), alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, fog: false}));
  [[16.5, -5.6, 11.5, 0], [19, 0.6, 13.5, 1], [16, 6.2, 10.5, 2], [22, -10.5, 14, 1], [21, 11, 13, 0]].forEach(([x, z, h, k]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h / 2, h), stage.palmMat[k]);
    m.position.set(x, -4 + h / 2, z); m.rotation.y = -Math.PI / 2; m.renderOrder = 3;
    G.add(m);
  });
  // the room, in cast concrete. Boxes, not planes: they keep the sun out where there is a wall
  const wall = new THREE.MeshStandardNodeMaterial(concrete('concrete_wall_008', '1k', {color: 0x8a8782, roughness: 1})), dark = new THREE.MeshStandardMaterial({color: 0x101113, roughness: 0.5});
  const metal = new THREE.MeshStandardMaterial({color: 0x0b0b0d, roughness: 0.35, metalness: 0.8}), stone = new THREE.MeshStandardNodeMaterial({color: 0x57524c, roughness: 0.85});
  const baked = stage.baked = [];                                                 // the surfaces whose light is baked (bakeLayout)
  // the floor: worn polished concrete, wet in patches. Where it is wet it is darker, smoother and mirrors more
  const F = concrete('concrete_floor_worn_001', '2k'), fuv = uv().mul(vec2(X * 2 / 3.2, Z * 2 / 3.2));
  const wet = smoothstep(0.02, 0.38, mx_noise_float(vec3(positionWorld.x.mul(0.33), positionWorld.z.mul(0.33), 3.1)).add(mx_noise_float(vec3(positionWorld.x.mul(1.4), positionWorld.z.mul(1.4), 7.7)).mul(0.25)));
  const fm = stage.gFloorMat = new THREE.MeshStandardNodeMaterial({metalness: 0});
  const rough = texture(F.roughnessMap, fuv).g, nrm = texture(F.normalMap, fuv).xy.sub(0.5);
  // by day the floor is dry, dull concrete as in a real workshop: lighter, and it mirrors only a little (setTod)
  stage.floorDry = uniform(0);
  fm.colorNode = texture(F.map, fuv).rgb.mul(mix(float(0.2), float(0.11), wet)).mul(mix(float(1), float(Number(QS.get('dry')) || 2.6), stage.floorDry));
  fm.roughnessNode = mix(rough.mul(0.75).add(0.2), float(0.12), wet);
  fm.normalNode = normalize(normalView.add(vec3(nrm.x, nrm.y, 0).mul(mix(float(0.5), float(0.06), wet))));   // the worn grain; a puddle lies flat
  stage.wetMirror = stage.mirror;
  const graze = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), 3);
  const shown = stage.wetMirror.rgb.min(vec3(1.8)).mul(mix(float(0.3), float(1), graze)).mul(mix(float(0.42), float(0.8), wet).mul(float(1.15).sub(rough.mul(0.5)))).mul(mix(float(1), float(Number(QS.get('shine')) || 0.22), stage.floorDry));
  // the sheen of the place on the floor (its light map, seen in the floor at a low angle). With baked light the floor no
  // longer takes the light map as soft light, so its sheen is added here; bakeUse switches it on
  envRT ||= pmrem.fromScene(new THREE.Scene(), 0, 0.1, 10, {size: 256});
  stage.sheen = uniform(0);
  const fres = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), 5).mul(0.96).add(0.04);
  stage.sheenEnv = pmremTexture(envRT.texture, reflectVector, fm.roughnessNode);   // lightMap() points it at each new picture of the place
  fm.emissiveNode = shown.add(stage.sheenEnv.mul(fres).mul(pow(float(1).sub(fm.roughnessNode), 2)).mul(stage.sheen));
  stage.gFloor = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, Z * 2), fm);
  stage.gFloor.rotation.x = -Math.PI / 2; stage.gFloor.receiveShadow = true;
  G.add(stage.gFloor);
  fm.userData.bakeMap = F.map; fm.userData.bakeTint = 0.33;                       // for the bake: about how light the floor is
  // the floor while the light map of the place is made (no mirror in it): plain concrete in the same baked light
  stage.gPlain = new THREE.MeshStandardNodeMaterial({color: 0x24262a, roughness: 0.5, metalness: 0});
  baked.push(stage.gFloor);
  baked.push(box(7, 0.3, Z * 2 + 6, stone, X + 3.5, -0.151, 0, G));              // the terrace outside the open wall
  box(0.05, 1.0, Z * 2 + 6, new THREE.MeshStandardMaterial({color: 0x9fb4c0, roughness: 0.1, transparent: true, opacity: 0.14, depthWrite: false}), X + 6.9, 0.5, 0, G);
  baked.push(stage.ceiling = cbox(X * 2 + 0.6, 0.3, Z * 2 + 0.6, wall, 0, H + 0.15, 0, G));
  for (const z of [-4.67, -2.33, 0, 2.33, 4.67]) baked.push(cbox(X * 2, 0.32, 0.4, wall, 0, H - 0.16, z, G, false));   // the ceiling's beams
  baked.push(cbox(0.3, H, Z * 2 + 0.6, wall, -X - 0.15, H / 2, 0, G));
  baked.push(cbox(X * 2, H, 0.3, wall, 0, H / 2, -Z - 0.15, G));
  box(X * 2, H, 0.3, dark, 0, H / 2, Z + 0.15, G, true);                          // the feature wall: dark panels, light slits
  for (const z of [-Z + 0.3, -2.33, 2.33, Z - 0.3]) baked.push(cbox(0.6, H, 0.6, wall, X - 0.05, H / 2, z, G));   // the open wall's columns
  baked.push(cbox(0.6, 0.5, Z * 2, wall, X - 0.05, H - 0.25, 0, G));
  stage.roomMats = [wall, stone, fm, stage.gPlain];
  bakeLayout();
  // the lamps. Each is a bright panel the paint can reflect, with an area light where it lights the room
  stage.strips = []; stage.stripMat = lamp(0xffffff, 6); stage.coveMat = lamp(0xff8a3c, 3); stage.lineMat = lamp(0xff3048, 5);
  for (const [x, w, len] of [[-3.1, 0.14, 9], [0, 0.34, 10.5], [3.1, 0.14, 9]]) {
    box(len, 0.05, w, stage.stripMat, 0, H - 0.36, x, G);                         // across the car, under the beams
    box(len + 0.1, 0.09, w + 0.1, metal, 0, H - 0.3, x, G);
    const l = new THREE.RectAreaLight(0xffffff, 5, len, w * 2.2);
    l.position.set(0, H - 0.4, x); l.rotation.x = -Math.PI / 2;
    G.add(l); stage.strips.push(l);
  }
  for (let i = 0; i < 8; i++) box(0.05, 3.3, 0.05, stage.coveMat, -6.3 + i * 1.8, 2.05, Z - 0.03, G);      // slits in the feature wall
  box(X * 2 - 0.4, 0.04, 0.04, stage.coveMat, 0, 0.05, Z - 0.03, G);
  box(0.03, 0.035, Z * 2 - 0.2, stage.lineMat, -X + 0.02, 2.35, 0, G);            // a red line of light along the side walls
  box(X * 2 - 0.2, 0.035, 0.03, stage.lineMat, 0, 2.35, -Z + 0.02, G);
  // the sign: Vice Versa's two Vs in neon tube, on the feature wall
  const sign = new THREE.Group(), cy = lamp(0x00e5ff, 7), pk = lamp(0xff2eaa, 7);
  const tube = (mat, x, y, a) => { const t = box(0.07, 1.25, 0.07, mat, x, y, 0, sign); t.rotation.z = a; return t; };
  tube(cy, -0.62, 0.12, 0.36); tube(cy, -0.2, 0.12, -0.36);
  tube(pk, 0.2, -0.12, -0.36); tube(pk, 0.62, -0.12, 0.36);
  sign.position.set(3.6, 2.5, Z - 0.1);
  stage.sign = sign;
  G.add(sign);
  scene.add(G);
}
// THE WARDROBE: a dressing corner in the garage, shown when the character is on show alone. A slatted walnut wall with
// warm light slits, a rail of clothes, a bench with folded things, a rug, and a tall standing lamp panel beside it
function buildWardrobe() {
  const W = stage.wardrobe = new THREE.Group(), Z0 = 2.5;
  const wood = new THREE.MeshStandardMaterial({color: 0x3a2617, roughness: 0.62}), slat = new THREE.MeshStandardMaterial({color: 0x54371f, roughness: 0.55});
  const steel = new THREE.MeshStandardMaterial({color: 0x15161a, roughness: 0.3, metalness: 0.9}), brass = new THREE.MeshStandardMaterial({color: 0xb08a4a, roughness: 0.28, metalness: 1});
  const leather = new THREE.MeshStandardMaterial({color: 0x6b3a22, roughness: 0.5});
  stage.warmMat = lamp(0xffb46a, 2.6);
  box(6.4, 3.1, 0.14, wood, 0, 1.55, Z0 + 0.07, W, true);                         // the wall behind
  for (let i = 0; i < 40; i++) box(0.07, 3.0, 0.05, slat, -3.1 + i * 0.159, 1.55, Z0 - 0.02, W);
  for (const x of [-3.26, 3.26]) box(0.05, 3.0, 0.05, stage.warmMat, x, 1.55, Z0 - 0.02, W);   // a slit of light at each end
  box(6.5, 0.05, 0.3, wood, 0, 3.12, Z0 - 0.05, W, true);                         // its cap, with a wash of light under it
  box(6.2, 0.02, 0.05, stage.warmMat, 0, 3.085, Z0 - 0.12, W);
  stage.warm = new THREE.RectAreaLight(0xffb070, 3, 6, 0.3);
  stage.warm.position.set(0, 3.05, Z0 - 0.2); stage.warm.rotation.x = -Math.PI / 2;
  W.add(stage.warm);
  // the rail: two uprights and a brass bar, hangers and clothes hung at small odd angles
  const rail = new THREE.Group(), R = rng(77), bar = (r, len, mat) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), mat);
  const top = bar(0.016, 2.3, brass); top.rotation.z = Math.PI / 2; top.position.y = 1.72; top.castShadow = true; rail.add(top);
  for (const x of [-1.1, 1.1]) {
    const up = bar(0.016, 1.72, steel); up.position.set(x, 0.86, 0); up.castShadow = true; rail.add(up);
    box(0.05, 0.03, 0.55, steel, x, 0.015, 0, rail, true);
  }
  // one garment: a cut shape (shoulders, sleeves or straps, hem), a little thick, on a wire hanger
  const cut = (w, h, kind) => {
    const sh = new THREE.Shape(), a = w / 2;
    if (kind === 'dress') { sh.moveTo(-0.05, 0); sh.lineTo(-a * 0.55, -0.02); sh.lineTo(-a * 0.5, -h * 0.3); sh.lineTo(-a, -h); sh.lineTo(a, -h); sh.lineTo(a * 0.5, -h * 0.3); sh.lineTo(a * 0.55, -0.02); sh.lineTo(0.05, 0); }
    else if (kind === 'pants') { sh.moveTo(-a * 0.7, 0); sh.lineTo(-a * 0.75, -h); sh.lineTo(-0.02, -h); sh.lineTo(0, -h * 0.3); sh.lineTo(0.02, -h); sh.lineTo(a * 0.75, -h); sh.lineTo(a * 0.7, 0); }
    else { sh.moveTo(-0.05, 0); sh.lineTo(-a * 0.7, -0.05); sh.lineTo(-a, -h * 0.42); sh.lineTo(-a * 0.78, -h * 0.46); sh.lineTo(-a * 0.62, -h * 0.2); sh.lineTo(-a * 0.6, -h); sh.lineTo(a * 0.6, -h); sh.lineTo(a * 0.62, -h * 0.2); sh.lineTo(a * 0.78, -h * 0.46); sh.lineTo(a, -h * 0.42); sh.lineTo(a * 0.7, -0.05); sh.lineTo(0.05, 0); }
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, {depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2});
  };
  const cloth = [[0xff2e88, 'shirt'], [0xf3efe6, 'shirt'], [0x14a7b8, 'jacket'], [0x101014, 'jacket'], [0xff8a3c, 'dress'], [0x2a5f4a, 'shirt'], [0xe9d8a6, 'pants'],
    [0x6a2d8f, 'dress'], [0x1d2a52, 'pants'], [0xf2f2f2, 'jacket'], [0xc8203a, 'shirt'], [0x0e0e10, 'dress'], [0x3aa0ff, 'shirt']];
  cloth.forEach(([hex, kind], i) => {
    const h = kind === 'dress' ? 1.05 : kind === 'pants' ? 0.95 : kind === 'jacket' ? 0.78 : 0.66;
    const g = new THREE.Mesh(cut(kind === 'jacket' ? 0.56 : 0.48, h, kind), new THREE.MeshStandardMaterial({color: hex, roughness: kind === 'jacket' ? 0.55 : 0.85}));
    g.castShadow = g.receiveShadow = true;
    g.position.set(-0.96 + i * 0.16, 1.66, 0); g.rotation.y = Math.PI / 2 - 0.5 + (R() - 0.5) * 0.3; g.rotation.z = (R() - 0.5) * 0.04;
    const hook = bar(0.004, 0.07, steel); hook.position.set(g.position.x, 1.695, 0);
    rail.add(g, hook);
  });
  rail.position.set(1.7, 0, Z0 - 0.75);
  W.add(rail);
  // the bench: a leather seat on a steel frame, folded clothes and two shoe boxes
  const bench = new THREE.Group();
  box(1.5, 0.09, 0.44, leather, 0, 0.46, 0, bench, true);
  for (const x of [-0.66, 0.66]) { box(0.03, 0.42, 0.4, steel, x, 0.21, 0, bench, true); }
  [[0xf3efe6, 0], [0xff2e88, 1], [0x14a7b8, 2]].forEach(([hex, i]) => box(0.34 - i * 0.02, 0.045, 0.28, new THREE.MeshStandardMaterial({color: hex, roughness: 0.9}), -0.4, 0.53 + i * 0.047, 0.02, bench, true));
  box(0.34, 0.13, 0.22, new THREE.MeshStandardMaterial({color: 0xe8e2d4, roughness: 0.7}), 0.42, 0.065, 0.02, bench, true).rotation.y = 0.2;
  box(0.34, 0.13, 0.22, new THREE.MeshStandardMaterial({color: 0x1a1a1d, roughness: 0.6}), 0.4, 0.195, 0.03, bench, true).rotation.y = -0.1;
  bench.position.set(-1.7, 0, Z0 - 0.7);
  W.add(bench);
  // the rug the character stands on, and a tall standing lamp panel by the bench
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.25, 64), new THREE.MeshStandardMaterial({color: 0x5a1a2a, roughness: 1}));
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.006; rug.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.12, 64), new THREE.MeshStandardMaterial({color: 0xd9b36a, roughness: 0.9}));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008;
  W.add(rug, ring);
  box(0.5, 2.0, 0.04, stage.warmMat, -2.95, 1.15, Z0 - 0.5, W).rotation.y = 0.6;
  box(0.56, 2.06, 0.03, steel, -2.96, 1.15, Z0 - 0.48, W, true).rotation.y = 0.6;
  stage.warmSide = new THREE.RectAreaLight(0xffb070, 5, 0.5, 2.0);
  stage.warmSide.position.set(-2.93, 1.15, Z0 - 0.53); stage.warmSide.lookAt(0, 1.1, 0);
  W.add(stage.warmSide);
  W.visible = false;
  stage.garage.add(W);
}
// THE BAKED ROOM LIGHT. How the lamps and the sky light the room, and how that light bounces from the floor to the
// ceiling and the walls, is worked out once, ahead of time, by tracing rays (extras-tools/studio-bake), and kept as a
// picture for each time of day: ui/studio-bake/garage-<time>.webp. Each wall, beam and floor has its own patch of that
// picture (a second set of texture coordinates, laid out here the same way every time). Drawing it costs one more
// texture read, the same on every graphics card, and because it is a picture it cannot flicker or crawl as the view
// turns, which bounce light worked out on the screen always did. What stays live: the sun (so the car and the columns
// cast real shadows), the car's own lamps and the sweep light. The models are lit as before, by the light map of the
// place, which now shows the room in its baked light.
// Laid out: every face of every baked box gets a patch, BAKE.density texels to the metre, packed in rows.
const BAKE = {density: 20, pad: 2, size: 0, hash: '', charts: [], on: QS.get('bake') === '1', meta: null, tex: {}, live: false};
function bakeLayout() {
  const D = BAKE.density, P = BAKE.pad, charts = BAKE.charts = [];
  for (const m of stage.baked) {
    const g = m.geometry.parameters, isBox = m.geometry.type === 'BoxGeometry', dims = [g.width, g.height, isBox ? g.depth : 0];
    // a box's faces in the order its corners are stored: +x -x +y -y +z -z; a flat plane has the one face
    (isBox ? [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] : [[2, 1]]).forEach(([a, s], f) => {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      charts.push({m, f, a, s, b, c, w: dims[b], h: dims[c], d: dims[a], nx: Math.max(2, Math.ceil(dims[b] * D) + 1), ny: Math.max(2, Math.ceil(dims[c] * D) + 1)});
    });
  }
  const order = charts.map((c, i) => i).sort((i, j) => charts[j].ny - charts[i].ny || charts[j].nx - charts[i].nx || i - j);
  let size = 512;
  for (;; size *= 2) {
    let x = P, y = P, row = 0, fits = true;
    for (const i of order) {
      const c = charts[i];
      if (x + c.nx + P > size) { x = P; y += row + 2 * P; row = 0; }
      if (y + c.ny + P > size || c.nx + 2 * P > size) { fits = false; break; }
      c.x = x; c.y = y; x += c.nx + 2 * P; row = Math.max(row, c.ny);
    }
    if (fits || size >= 4096) break;
  }
  BAKE.size = size;
  for (const m of stage.baked) {
    const pos = m.geometry.getAttribute('position'), uv1 = new Float32Array(pos.count * 2), mine = charts.filter(c => c.m === m);
    for (let i = 0; i < pos.count; i++) {
      const c = mine[Math.floor(i / 4)], p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      // a face's corners sit on the middle of its patch's outer texels, so the light is right up to the edge
      uv1[i * 2] = (c.x + 0.5 + (p[c.b] / c.w + 0.5) * (c.nx - 1)) / size;
      uv1[i * 2 + 1] = (c.y + 0.5 + (p[c.c] / c.h + 0.5) * (c.ny - 1)) / size;
    }
    m.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  }
  // the layout's fingerprint: a baked picture is used only if it was made for exactly this layout
  let h = 2166136261;
  for (const c of charts) for (const v of [c.x, c.y, c.nx, c.ny, Math.round(c.w * 1000), Math.round(c.h * 1000)]) h = Math.imul(h ^ v, 16777619) >>> 0;
  BAKE.hash = size + '-' + D + '-' + h.toString(16);
}
// the baked picture for a time of day is put on the room (or taken off: an open stage, no file, a file for another layout)
async function bakeUse(tod) {
  let t = null, scale = 1;
  if (BAKE.on && tod) {
    BAKE.meta ||= await fetch('studio-bake/garage.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
    const M = BAKE.meta, T = M.tods?.[tod];
    if (M.hash === BAKE.hash && T) {
      if (BAKE.tex[tod] === undefined) BAKE.tex[tod] = await new THREE.TextureLoader().loadAsync('studio-bake/' + T.file).then(x => {
        x.flipY = false; x.channel = 1; x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter;
        return x;
      }).catch(e => { console.warn('Vice Studio: no baked light for', tod, e); return null; });
      t = BAKE.tex[tod]; scale = T.scale;
    } else if (M.hash && M.hash !== BAKE.hash) console.warn('Vice Studio: the baked light was made for another room layout (' + M.hash + ', now ' + BAKE.hash + '). Bake it again: extras-tools/studio-bake.');
  }
  stage.roomLights ||= lights([stage.key]);
  stage.noEnv ||= vec3(0);
  for (const m of stage.roomMats) {
    m.lightMap = t; m.lightMapIntensity = scale;
    // baked: the room takes only the live lamps (roomLamps), not the soft fill or the light map of the place, which the bake replaces
    m.lightsNode = t ? stage.roomLights : null; m.envNode = t ? stage.noEnv : null;
    if (!!t !== BAKE.live) m.needsUpdate = true;
  }
  BAKE.live = !!t;
  stage.sheen.value = t ? LEVELS[S.level].env : 0;
  roomLamps();
}
// the lamps that still light the baked room live: the sun, and whichever of the car's beams, the sweep light and the
// wardrobe's lamps are on. (A material with its own list of lamps is not told when one is switched off, so the list is kept here.)
function roomLamps() {
  if (!BAKE.live) return;
  const list = [stage.key], area = LEVELS[S.level]?.area;
  if (stage.sweep.visible) stage.sweep.traverse(o => { if (o.isLight) list.push(o); });
  stage.beams.traverse(o => { if (o.isLight) list.push(o); });   // always listed (off = no brightness), so the list stays the same
  if (stage.wardrobe.visible && area) list.push(stage.warm, stage.warmSide);
  const key = list.map(l => l.id).join();
  if (key === stage.roomKey) return;
  stage.roomKey = key;
  stage.roomLights.setLights(list);
  for (const m of stage.roomMats) m.needsUpdate = true;
}
function setTod(k) {
  const T = TOD[k];
  sky.zen.value.set(T.zen); sky.mid.value.set(T.mid); sky.hor.value.set(T.hor); sky.low.value.set(T.low); sky.sun.value.set(T.sun);
  sky.dir.value.set(...T.dir).normalize(); sky.glow.value = T.glow;
  cityU.col.value.set(T.city); cityU.face.value = T.face; cityU.win.value = T.win;
  for (const m of stage.palmMat) m.color.set(T.palm);
  stage.lineMat.emissive.set(T.line); stage.lineMat.emissiveIntensity = T.lineI;
  stage.cityWin.visible = T.win > 0;
  stage.stripMat.emissive.set(T.strip); stage.stripMat.emissiveIntensity = T.stripI * 1.2;
  for (const l of stage.strips) { l.color.set(T.strip); l.intensity = T.stripI; }
  stage.coveMat.emissive.set(T.cove); stage.coveMat.emissiveIntensity = T.coveI;
  stage.floorDry.value = k === 'day' ? 1 : 0; stage.sign.visible = k !== 'day';   // by day: a dry floor, the neon sign off
  const warm = k === 'day' ? 0.8 : 1;                                             // the wardrobe's warm lamps, low by day
  stage.warmMat.emissiveIntensity = 2.6 * warm; stage.warm.intensity = 3 * warm; stage.warmSide.intensity = 5 * warm;
  stage.fill.color.set(T.sky); stage.fill.groundColor.set(T.gnd); stage.fill.intensity = T.fill;
  stage.ceiling.castShadow = T.top === 0;
  stage.key.color.set(T.sunC);
  stage.keyBase = T.top ? T.top : T.sunI; topLight();
  if (T.top) stage.key.position.set(0.8, 12, 1.2); else stage.key.position.set(...T.dir).normalize().multiplyScalar(40);
  S.vxRoom = (S.vxRoom || 0) + 1;                 // the strips' glow changed colour: the voxel bounce light cuts its grid again
}

async function loadHdr(k) {
  if (!hdr[k]) {
    const t = await new HDRLoader().loadAsync(HDR[k]);
    t.mapping = THREE.EquirectangularReflectionMapping;
    hdr[k] = t;
  }
  return hdr[k];
}

// THE SAME FOG EVERYWHERE, its colour and reach changed: a new fog, or none, is a new shader for every material (a place
// switch made 70+ shaders again for a fog that differed only in colour). Where there is no fog it starts past the far
// end of the view. ?fog=old: a new one each time
function fogOf(hex) {
  if (QS.get('fog') === 'old') { scene.fog = hex == null ? null : new THREE.Fog(hex, 14, 42); return; }
  stage.fog ||= new THREE.Fog(0, 14, 42);
  if (hex == null) { stage.fog.near = 1e7; stage.fog.far = 2e7; } else { stage.fog.color.set(hex); stage.fog.near = 14; stage.fog.far = 42; }
  scene.fog = stage.fog;
}
const noFog = () => fogOf(null);
// Bahia. Keep the existing cove key so previous links and quality controls still work.
// The skyline occupies only the distant layer. Ground, pool, planters and
// window reveals move independently of it when the camera changes position.
let bayFiles;
function loadBay() {
  if (!bayFiles) {
    const loader = new THREE.TextureLoader();
    const paths = ['bahia/horizon.webp','bahia/grove.webp','bahia/living.webp',
      TEX+'concrete_floor_worn_001_diff_2k.jpg',TEX+'concrete_floor_worn_001_nor_gl_2k.jpg',
      TEX+'concrete_floor_worn_001_rough_2k.jpg',TEX+'concrete_wall_008_diff_1k.jpg',
      TEX+'concrete_wall_008_nor_gl_1k.jpg',TEX+'concrete_wall_008_rough_1k.jpg'];
    // Loading failure is handled by setPlace, including speculative requests.
    bayFiles = Promise.all(paths.map(async (path,i)=>{
      const t=await loader.loadAsync(path);
      if (i<3 || i%3===0) t.colorSpace=THREE.SRGBColorSpace;
      if (i>=3) t.wrapS=t.wrapT=THREE.RepeatWrapping;
      t.anisotropy=i<3?4:8;
      return t;
    })).catch(e=>{ console.warn('Bahia textures unavailable',e); bayFiles=null; return null; });
  }
  return bayFiles;
}
// the terrace stone: lit by the lamps and the sun, mirrored by the planar picture only (no light probe, see bahia())
class DeckMaterial extends THREE.MeshStandardNodeMaterial {
  setupEnvironment() { return null; }
}
const deckAmbient=uniform(new THREE.Color(0.62,0.5,0.6));
function bahia(files) {
  const [bay,palms,room,stone,normal,rough,wall,relief,grain]=files;
  const G=stage.cove=new THREE.Group(), rad=.75, warm=0xffd1a0;
  G.rotation.y=rad;
  scene.add(G);
  const color=(c,k=1)=>new THREE.Color(c).multiplyScalar(k);
  const simple=(c,k=1,extra={})=>new THREE.MeshBasicMaterial({color:color(c,k),fog:false,...extra});
  const placeMesh=(geometry,m,x,y,z,a=0,parent=G)=>{
    const o=new THREE.Mesh(geometry,m);o.position.set(x,y,z);o.rotation.y=a;parent.add(o);return o;
  };
  const plane=(w,h,m,...args)=>placeMesh(new THREE.PlaneGeometry(w,h),m,...args);
  const block=(x,y,z,w,h,d,m,parent=G)=>box(w,h,d,m,x,y,z,parent);
  const terrace=(w,h,x,y,z,m)=>{
    const a=plane(w,h,m,x,y,z);
    a.rotation.x=-Math.PI/2; a.receiveShadow=true;
    return a;
  };
  // A continuous arc with mirrored returns behind the residence. The
  // horizon in the source is 58 percent of the way down from the top.
  const span=Math.PI/2, radius=209, height=radius*span/3;
  const skyGeo=new THREE.CylinderGeometry(radius,radius,height*3,256,6,true,-Math.PI);
  const coord=skyGeo.attributes.uv;
  for(let i=0;i<coord.count;i++){
    coord.setY(i,(coord.getY(i)-.5)*3+.5);
    const u=2.5-4*coord.getX(i);
    coord.setX(i,1-Math.abs(((u%2+2)%2)-1));
  }
  // Give distant lights a wider footprint than the in-focus car.
  const distant=new THREE.MeshBasicNodeMaterial({map:bay,side:THREE.BackSide,fog:false});
  liveNode(distant,'colorNode',texture(bay).bias(1.65).rgb.mul(1.28).add(vec3(.017,.013,.024)));
  const sky=placeMesh(skyGeo,distant,0,height*.08-5.7,0,.008);
  sky.renderOrder=12;
  // Keep the car's own materials in the planar reflection. A substitute loses
  // the body paint, glass masks and chrome. The environment probe stays matte.
  const matte=stage.bayMatte=new THREE.MeshStandardMaterial({color:0x37373a,roughness:.47});
  // THE TERRACE'S ONLY MIRROR IS THE PLANAR ONE. A standard material also mirrors the room's light probe: a blurred
  // second copy of the sky and palms laid over the planar image (the pale haze that washed the car's reflection out,
  // and the bright double blobs under the palms). Here the probe is left out of the stone (DeckMaterial) and the
  // planar picture, which holds the same sky and palms and the car with its own paint, is the whole reflection
  const fm=stage.bayPolish=new DeckMaterial({color:0x363637,roughness:.36});
  const uvStone=uv().mul(vec2(4.4,3.6)), grainV=texture(rough,uvStone).r;
  const n=texture(normal,uvStone).xy.sub(.5);
  const seams=abs(fract(uvStone.mul(vec2(2.4,3.2)).add(vec2(.24,.65))).sub(.5));
  const joint=smoothstep(.495,.499,max(seams.x,seams.y));
  const albedo=texture(stone,uvStone).rgb.mul(.22).mul(float(1).sub(joint.mul(.77)));
  fm.colorNode=albedo;
  fm.roughnessNode=grainV.mul(.35).add(.26);
  fm.normalNode=normalize(normalView.add(vec3(n.x,n.y,0).mul(.75)));
  const mirror=lightMirror(reflector({resolutionScale:Math.min(.46,LEVELS[S.level].mirror),bounces:false,generateMipmaps:true}));
  mirror.target.rotateX(-Math.PI/2);G.add(mirror.target);
  stage.bayMirror=mirror;
  // HOW SOFT, FROM THE CAR'S OUTLINE (contact hardening). Under the body the mirrored surfaces are a hand's width above
  // the stone, so the image there stays crisp, tyres and sills included; past the outline the floor shows parts that
  // stand higher and further off (doors, roof, the far sky) and the glossy image spreads with that distance. Measured
  // from the whole outline, so doors and sills stay crisp too
  const F=stage.foot, past=abs(positionWorld.xz).sub(F.half);
  const outside=length(max(past,vec2(0)));
  const spread=smoothstep(0,1.6,outside).mul(.82).add(.18);
  const softness=spread.mul(grainV.mul(1.5).add(1.75)).add(.55);
  const lod=max(float(0),softness.add(screenSize.y.div(1440).log2()));
  const slope=n.mul(vec2(.009,.032)).mul(spread);
  // Stagger the samples across the mip texels so chrome stays continuous on diagonals.
  const at=mirror.uvNode.add(slope);
  const blurRadius=softness.mul(spread).mul(2.4).div(screenSize);
  const tap=(x,y)=>mirror.sample(at.add(blurRadius.mul(vec2(x,y)))).level(max(float(0),lod.sub(1.15))).rgb;
  const reflection=tap(0,0).mul(.32).add(
    tap(-.8,-.35).add(tap(.8,.35)).add(tap(.35,-.8)).add(tap(-.35,.8)).mul(.17));
  // Fresnel of polished stone (Schlick, F0 0.045): faint straight down, strong at a low angle, as a real terrace is.
  // Rough spots in the grain scatter part of it away
  const facing=saturate(dot(normalView,positionViewDirection));
  const fresnel=float(.045).add(pow(float(1).sub(facing),5).mul(.955)).mul(float(1).sub(grainV.mul(.4)));
  // the light the probe gave the stone's own colour (not its shine) comes back as a soft sky-and-lamp ambient
  const ambient=deckAmbient;
  fm.emissiveNode=reflection.min(vec3(2.3)).mul(fresnel).mul(float(1).sub(joint.mul(.85))).add(albedo.mul(ambient));
  stage.bayDeck=terrace(22,18,0,0,-4.64,fm);
  const travertine=new THREE.MeshStandardMaterial({map:wall,normalMap:relief,roughnessMap:grain,
    color:0xb19378,normalScale:new THREE.Vector2(.33,.33),roughness:.97});
  const concreteBay=(x,y,z,w,h,d,mat=travertine,parent=G)=>cbox(w,h,d,mat,x,y,z,parent,false,3.3);
  const bronze=new THREE.MeshStandardMaterial({color:0x77563e,metalness:.74,roughness:.32});
  const noir=new THREE.MeshStandardMaterial({color:0x121418,metalness:.36,roughness:.54});
  const trim=simple(warm,2.15);
  const dark=simple(0x080b12);
  concreteBay(0,-.09,4.42,22,.18,.145);
  block(0,-.03,4.321,21.96,.061,.02,bronze);
  // View-dependent water. Aerial reflections sample the same bay texture
  // as the sky. Two different ripple frequencies prevent a visible grid.
  const pool=new THREE.MeshBasicNodeMaterial({color:0x145163});
  const eye=normalize(positionWorld.sub(cameraPosition));
  const scale0=positionWorld.xz.mul(vec2(.12,.32));
  const waves=texture(normal,scale0).rg.add(texture(normal,positionWorld.zx.mul(.54)).rg.mul(.4)).sub(.7);
  const u=float(.5).sub(atan(eye.x,eye.z).sub(rad+.008).div(span)).add(waves.x.mul(.055));
  const elev=abs(eye.y).mul(1.23).add(.415).add(waves.y.mul(.54));
  const imageOfBay=texture(bay,vec2(u.clamp(.005,.995),elev.clamp(.01,.98))).rgb;
  const dEdge=abs(positionWorld.z.mul(Math.cos(rad)).add(positionWorld.x.mul(Math.sin(rad))).sub(4.49));
  const aqua=vec3(.004,.24,.252).mul(exp(dEdge.mul(-.79)));
  liveNode(pool,'colorNode',imageOfBay.mul(.85).add(vec3(.002,.025,.035)).add(aqua));
  const water=terrace(22,6.4,0,-.085,7.65,pool);
  water.receiveShadow=false;
  block(0,-.103,10.85,21.98,.069,.068,noir);
  // A pair of offset planting beds instead of a symmetric frame. Each
  // crown is cut out with alpha testing so the distant city remains visible.
  const plant=simple(0xffffff,.97,{map:palms,alphaTest:.40,side:THREE.DoubleSide});
  function grove(x,z,w,h,base,angle,flip=false){
    const o=plane(w,h,plant,x,base+h/2,z,angle);
    if(flip)o.scale.x=-1;
    o.renderOrder=3;
  }
  grove(10.9,12.8,14.9,9.94,-3.75,Math.PI-.37);
  grove(-13.4,12,15.3,10.2,-2.88,Math.PI+.26,true);
  grove(13.9,1.2,16.5,11,-3.4,-1.65,true);
  grove(-13.7,-2.9,18,12,-4.85,1.42);
  grove(13,-12,15,10,-2.53,-.92);
  grove(-12.5,-12,13.8,9.2,-2,.89,true);
  for(const side of [-1,1]){
    concreteBay(side*9.65,.22,.9,2.7,.46,19);
    block(side*9.65,.455,.9,2.5,.04,18.8,dark);
    block(side*8.37,.506,.9,.142,.16,18.99,bronze);
    block(side*8.28,.086,.9,.017,.012,18.8,trim);
    grove(side*9.36,.56,16.6,10,.17,side*1.57,side<0);
  }
  // These two lower beds turn inward along the far lip of the pool.
  for(const side of [-1,1]){
    const bed=new THREE.Group();
    G.add(bed); bed.position.set(side*10.24,-.04,side>0?8.62:9.86); bed.rotation.y=side*.17;
    concreteBay(0,.155,0,7.95,.35,1.68,travertine,bed);
    block(0,.34,-.85,7.95,.045,.075,bronze,bed);
    block(0,.29,-.848,7.87,.023,.02,trim,bed);
    const fronds=plane(8.39,side>0?5.15:6.14,plant,.05,side>0?2.73:3.19,-.19,Math.PI,bed);
    if(side>0) fronds.scale.x=-1;
  }
  // The lounge is recessed two metres behind real glazing and a
  // cantilever. Each upright slides across the interior on a different ray.
  const lounge=simple(0xffffff,1.58,{map:room});
  const glass=new THREE.MeshStandardMaterial({color:0x506074,roughness:.12,metalness:.32,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});
  function pavilion(x,z,angle,w){
    const P=new THREE.Group();P.position.set(x,0,z);P.rotation.y=angle;G.add(P);
    const h=4.25;
    plane(w+.35,h+.35,lounge,0,h*.5,-2.02,0,P);
    concreteBay(0,-.11,-.77,w+3.22,.21,5,travertine,P);
    concreteBay(0,h+.16,-.34,w+3.25,.36,6,travertine,P);
    block(0,h-.06,.23,w+2.68,.12,4.67,noir,P);
    block(0,h-.127,2.44,w+2.31,.017,.032,trim,P);
    for(const side of [-1,1]){
      concreteBay(side*(w/2+.72),h*.5,-.62,1.45,h,3.4,travertine,P);
      block(side*(w/2+.03),h*.5,.69,.035,h,.21,bronze,P);
      block(side*(w/2+.08),h*.5,.837,.027,h-.21,.019,trim,P);
    }
    for(let j=0;j<=6;j++)block(w*(j/6-.5),h*.5,.04,.052,h,.16,noir,P);
    plane(w,h,glass,0,h*.5,0,0,P);
    block(0,.054,.115,w,.105,.115,bronze,P);
    block(0,3.895,.12,w,.054,.13,noir,P);
  }
  pavilion(.2,-10.88,0,14.5);
  // A stepped pool house facing across the terrace.
  pavilion(-12.1,2.22,Math.PI/2,12.4);
  concreteBay(11,2.14,-5.81,1.53,4.29,8.14);
  concreteBay(10.13,4.295,-5.81,4.58,.19,8.42);
  block(7.9,4.19,-5.81,.048,.03,8.27,trim);
  stage.coveCards=[];
  for(const [x,y,z,w,h,c,k] of [[-3.7,4.5,-2.3,8,.98,0xffead4,4.25],[.1,8,.3,5.3,3.2,0xcadfff,1.33],[5.4,3.3,1.5,8,.66,0xffb087,4.2],[1,4,-4.6,6,.28,0xdeeafa,3.4],[-6.8,2.28,2.5,10,.73,0xcbe0f9,3.9],[0,2.4,-8,10,.46,0xffedc7,2.7]]){
    const card=new THREE.Mesh(new THREE.PlaneGeometry(w,h),lamp(c,k));
    card.position.set(x,y,z);card.lookAt(0,.8,0);card.visible=false;
    stage.coveCards.push(card);scene.add(card);
  }
}

// Emerald Hall. The same geometry feeds the live view, floor reflection and
// prefiltered paint reflections. Build once on first use. No external assets.
function emeraldHall() {
  const hall = new THREE.Group();
  const canopy = new THREE.Group();
  hall.add(canopy);
  const panels = [];
  stage.emeraldCards = [];
  // Fluted dark glass wall, lit from the lower edge. Use a single indexed
  // cylinder with baked vertex colours instead of hundreds of separate fins.
  const geo = new THREE.CylinderGeometry(12,12,10,1536,56,true);
  const xyz = geo.getAttribute('position'), colors = [];
  for(let i=0;i<xyz.count;i++){
    const a = Math.atan2(xyz.getX(i),xyz.getZ(i)), h = xyz.getY(i)+5;
    const rib = Math.pow((1+Math.cos(384*a))*.5,2);
    const wash = Math.exp(-.49*h) * (.22+.78*Math.pow(.5+.5*Math.cos(5*a-2.4),2));
    const l = (.18+.55*rib)*wash;
    colors.push(.002+.009*l, .006+.28*l, .009+.19*l);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  const wall = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false}));
  wall.position.y=5; hall.add(wall);
  function band(radius,y,width,hex,power){
    const geo = new THREE.CylinderGeometry(radius,radius,width,320,1,true);
    const ring = new THREE.Mesh(geo,lamp(hex,power));
    ring.position.y=y; hall.add(ring);
  }
  band(11.94,.07,.08,0x62ffc2,0.92);
  band(11.94,3.8,.034,0xe5fff5,1.55);
  // Continuous luminous coves give long, clean highlights on curved bodywork.
  const panel = (w,h,p,k,color,x,y,z) => {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w,h),lamp(color,p));
    card.position.set(x,y,z); card.lookAt(0,.72,0);
    canopy.add(card); card.visible=false; stage.emeraldCards.push(card);
    if(k){
      const l = new THREE.RectAreaLight(color,k,w,h);
      l.position.copy(card.position); l.lookAt(0,.72,0);
      canopy.add(l); panels.push(l);
    }
  };
  panel(7,.85,1.8,6.25,0xfff6e7,-3.5,4.5,-1.2);
  panel(8,.36,2.2,3.0,0x85ffda,3.9,3.6,1.3);
  panel(6,.62,1.8,2.8,0xf0fbff,.4,4.7,-5.2);
  panel(6,1.15,1.4,0,0xe3ebff,-5.5,1.85,2.1);
  panel(.34,2.2,1.8,0,0xfff6e7,-5.8,1.9,-2.9);
  panel(7,.22,1.35,0,0x9dffdf,2.1,3.8,5.5);
  if(stage.areaSrc) {
    for(const l of panels) l.visible=false;
    stage.areaSrc.emerald=panels;
  }
  stage.emerald = hall;
  scene.add(hall);
}
function areaPool(place) {
  if (!stage.areaPool) return;
  const src = stage.areaSrc[place] || [], q = new THREE.Quaternion(), sc = V3();
  scene.updateMatrixWorld();
  stage.areaPool.forEach((l, i) => {
    const o = src[i];
    if (!o) { l.intensity = 0; return; }     // kept in the scene unlit: the lamp list, and so every shader, stays the same
    o.matrixWorld.decompose(l.position, q, sc);
    l.quaternion.copy(q);
    l.color.copy(o.color); l.intensity = o.intensity; l.width = o.width * sc.x; l.height = o.height * sc.y;
  });
}
let bayRequest = 0;
async function setPlace(place) {
  const request = ++bayRequest;
  let files;
  if (place === 'cove' && !stage.cove) {
    files = await loadBay();
    if (request !== bayRequest) return;
    if (!files) place = 'studio';
  }
  if (place === 'workshop' && !stage.shop) {
    files = await loadShop(PHONE || S.level === 'lite');
    if (request !== bayRequest) return;
    if (!files) place = 'studio';
  }
  const P = PLACES[place];
  if (!P) return;
  keepShaders();             // this place's shaders are kept before the next is made
  // A running path tracer captures geometry at setup. Return to the live
  // view when entering or leaving this room so the old walls cannot persist.
  if (S.photo && place !== S.place && ['emerald', 'cove', 'workshop'].some(x => x === place || x === S.place)) {
    await photoOff();
    $('sn-photo-note').textContent = 'Scene changed. Start Photo again for this room.';
  }
  const quiet = place === S.place;                    // the same place again (a light setting): no message
  if (!quiet) { msg('Setting up ' + (PLACE_NAME[place] || 'the place') + '…'); await painted(); }
  S.place = place; reflectionScale();
  for (const b of document.querySelectorAll('[data-env]')) b.setAttribute('aria-pressed', String(b.dataset.env === place));
  $('sn-place').textContent = PLACE_NAME[place]; if ($('sn-room')) $('sn-room').value = place;
  const tex = P.hdr ? await loadHdr(P.hdr) : null;
  if (P.garage && !stage.garage) {
    buildGarage(); buildWardrobe();
    for (const l of [...stage.strips, stage.warm, stage.warmSide]) l.visible = LEVELS[S.level].area;
    stage.wardrobe.visible = S.show === 'person' && !!S.person;
  }
  if (stage.garage) stage.garage.visible = !!P.garage;
  if (place === 'cove' && !stage.cove) bahia(files);
  if (place === 'workshop' && !stage.shop) {
    const grain = await new THREE.TextureLoader().loadAsync(TEX + 'concrete_floor_worn_001_rough_2k.jpg');
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    stage.shop = buildShop(files, {foot: footprint(), shaded: () => !!S.car && S.car.root.visible && S.show !== 'person', lightMirror, mirrorScale: Math.min(0.5, LEVELS[S.level].mirror), grain});
    scene.add(stage.shop.group);
  }
  if (stage.shop) stage.shop.group.visible = place === 'workshop';
  stage.blob.material.visible = place !== 'workshop';      // that floor carries the car's shade itself
  if (stage.cove) stage.cove.visible = place === 'cove';
  stage.neon.visible = place === 'neon';
  stage.soft.visible = place === 'studio';
  if (place === 'emerald' && !stage.emerald) emeraldHall();
  if (stage.emerald) stage.emerald.visible = place === 'emerald';
  areaPool(place);
  stage.floor.visible = place === 'studio' || place === 'neon' || place === 'emerald';
  catcherOn();
  stage.catcher.material.opacity = place === 'workshop' ? 0.42 : 0.55;
  if (stage.sky) { scene.remove(stage.sky); stage.sky.geometry.dispose(); stage.sky = null; }
  noFog();
  scene.environmentRotation.y = 0;
  stage.fill.intensity = 0;
  if (P.garage) {
    scene.background = new THREE.Color(0x000000);
    setTod(P.garage);
    controls.maxDistance = 9;
    await bakeUse(P.garage);
  } else if (place === 'sunset') {
    envRT ||= pmrem.fromScene(new THREE.Scene(), 0, 0.1, 10, {size: 256});
    scene.background = tex;
    scene.environment = tex;
    scene.environmentIntensity = 1.0;
    stage.sky = new GroundedSkybox(tex, 12, 120);
    stage.sky.position.y = 12 - 0.01;
    scene.add(stage.sky);
    stage.key.color.set(0xffc58a);
    stage.keyBase = 2.6; topLight();
    stage.key.position.set(-9, 5, -8);
  } else {
    scene.background = new THREE.Color(P.bg);
    // the same fog each time, its colour changed: a new one is a new shader for every material (a place switch was
    // 70+ shaders made again for a fog that differs only in colour)
    if (place !== 'cove' && !P.own) fogOf(P.bg);
    stage.key.color.set(0xffffff);
    stage.keyBase = place === 'emerald' ? 1.13 : place === 'neon' ? 0.8 : 1.6; topLight();   // neon: one soft light from above on bonnet and roof, the sides fall into shade
    stage.key.position.set(0.6, 10, 0.8);   // overhead: its highlight on the glossy floor stays under the car
    if (place === 'cove') {
      stage.key.position.set(-5.8,7.3,-4.5);
      stage.keyBase = 1.56; topLight();
      stage.key.color.set(0xffead6);
      stage.fill.color.set(0xe2edff);
      stage.fill.groundColor.set(0x9996a1);
      stage.fill.intensity = .88;
    }
    if (place === 'workshop') {              // the tubes over the car, a little to one side: one clear shadow on the floor
      envRT ||= pmrem.fromScene(new THREE.Scene(), 0, 0.1, 10, {size: 256});   // something to mirror until the room's own picture is taken
      stage.key.position.set(-3.4, 8.5, -3.2);
      stage.keyBase = 0.95; topLight();
      stage.key.color.set(0xe6eeff);
    }
    if (place === 'emerald') {               // Emerald hall: the key from high behind the left, a soft even fill
      stage.key.position.set(-6.8, 6.8, -5.2);
      stage.fill.color.set(0xffffff);
      stage.fill.groundColor.set(0x444444);
      stage.fill.intensity = 0.53;
    }
  }
  // how bright the picture is, per place: daylight is open and even; dusk and night keep their dark corners
  // a dark place stays dark: less of the room's own light on the car, a lower exposure, no extra lamp streaks
  coatHot.value = S.light === 'photo' ? 0 : P.hot ?? 5;
  lampX.value = S.light === 'photo' ? LAMP_PHOTO : 1;
  if (S.aces) renderer.toneMappingExposure = (P.exp ?? 1.18) * TONES[S.tone].exp;
  else renderer.toneMappingExposure = {'garage-day': Number(QS.get('exp')) || 1.15, 'garage-sunset': 1.05, 'garage-night': 1.15}[place] || (place === 'emerald' ? 1.12 : 1.25);
  fitShadow();
  fitView();
  lightMap();
  if (S.photo && ptReady) { photoPrep(true); pt.updateEnvironment(); pt.updateLights(); pt.updateMaterials(); }
  // a new place (or new lamps) is new shaders for the room and for every material of the car: built side by side, the
  // view keeps the last place until they are ready
  if (pipeline && !quiet && asyncPipes()) await buildAlongside(scene, 'Setting up ' + (PLACE_NAME[place] || 'the place') + '…');
  // the shaders this place needed are kept, so coming back to it is quick; the message goes once it has been drawn
  setTimeout(keepShaders, 500);
  poke();
  if (!quiet) { await painted(); await painted(); if (/^Setting up/.test($('sn-msg').textContent)) msg(''); }
}

// THE LIGHT MAP: what every shiny surface reflects and is softly lit by. The place as it stands (its walls, lamps, sky,
// the sweep light), without the models, drawn from where the car is into a prefiltered cube. Made again when the place
// or a lamp changes; while the sweep light moves, every other frame
// THE ROOM AS THE PAINT SEES IT. Clear coat is a mirror: it shows the picture of the room that is taken here, and a
// small picture gave soft blobs where a real car shows the sharp shape of every lamp. The picture is as large as the
// level allows (quick: while the sweep light moves it is taken small and often, and once more at full size after)
const envRTs = {};
// the plain floor that only takes a shadow: under the real sky, and in the workshop for a person on show alone (its floor
// carries the car's shade itself)
function catcherOn() { stage.catcher.visible = S.place === 'sunset' || (S.place === 'workshop' && S.show === 'person'); }
function lightMap(quick) {
  mark('lightMap' + (quick ? ' quick' : ''));
  const P = PLACES[S.place], size = quick ? 256 : LEVELS[S.level].envSize;
  if (!pmrem || S.place === 'sunset' || (S.photo && ptReady)) return;
  const bg = scene.background, fog = scene.fog, bi = scene.backgroundIntensity, T = P.garage ? TOD[P.garage] : null;
  const fm = stage.floor.material, gm = stage.gFloor?.material;
  const bayMaterial = stage.bayDeck?.material;
  if (stage.bayDeck) stage.bayDeck.material = stage.bayMatte;
  const blob = stage.blob.visible;
  const caught = stage.catcher.visible;
  subjects.visible = false; beamsOn(false); stage.blob.visible = false; if (S.place === 'workshop') stage.catcher.visible = false;
  stage.floor.material = stage.plain; if (stage.gFloor) stage.gFloor.material = BAKE.live ? stage.gPlain : stage.plain;
  scene.fog = null;
  // the room's own soft light while its picture is taken: the studio photo's, dimmed (the lamps do the rest)
  if (hdr.studio && !P.own) { scene.environment = hdr.studio; scene.environmentIntensity = T ? T.amb : P.amb; }
  if (S.place !== 'cove' && !P.own && !T && hdr.studio) { scene.background = hdr.studio; scene.backgroundIntensity = P.amb; }
  try {
    stage.roomEnv.sync();
    if (S.place === 'cove') for (const card of stage.coveCards) card.visible = true;
    if (S.place === 'emerald') for (const card of stage.emeraldCards) card.visible = true;
    if (S.place === 'workshop') stage.shop.paint(true);
    envRT = envRTs[size] = pmrem.fromScene(scene, 0.012, 0.1, 400, {size, position: V3(0, 0.9, 0), renderTarget: envRTs[size]});
    S.envFull = quick ? performance.now() + 350 : 0;
    scene.environment = envRT.texture;
    scene.environmentIntensity = LEVELS[S.level].env * (P.env ?? 1);
    if (stage.sheenEnv) stage.sheenEnv.value = envRT.texture;
    if (stage.glassEnv) stage.glassEnv.value = envRT.texture;
    if (stage.coatEnv) stage.coatEnv.value = envRT.texture;
    stage.roomEnv.sync();
  } catch (e) { console.error('Vice Studio light map', e); }
  if (stage.coveCards) for (const card of stage.coveCards) card.visible = false;
  if (stage.emeraldCards) for (const card of stage.emeraldCards) card.visible = false;
  if (S.place === 'workshop') { stage.shop.paint(false); stage.catcher.visible = caught; }
  scene.background = bg; scene.backgroundIntensity = bi; scene.fog = fog;
  if (stage.bayDeck) stage.bayDeck.material = bayMaterial;
  stage.floor.material = fm; if (stage.gFloor) stage.gFloor.material = gm;
  subjects.visible = true; beamsOn(); stage.blob.visible = blob;
  S.envAt = S.frames;
}

function reach() {
  const a = S.show !== 'person' && S.car ? S.car.size : null, b = S.show !== 'car' && S.person ? S.person.size : null;
  return Math.max(a ? Math.max(a.x, a.z) : 0, b ? b.y : 0, 1.2);
}
function fitShadow() {
  const garage = !!PLACES[S.place].garage, r = garage ? 10 : reach() * 0.9 + 0.5, c = stage.key.shadow.camera;
  c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 0.5; c.far = garage ? 80 : 40;
  c.updateProjectionMatrix();
  stage.key.target.position.set(0, 0, 0);
}

// ---------- the effects
// THE SOLID-THINGS DRAWING CARRIES NO LIGHT. The bounce light and the contact shade read a second drawing of the scene
// that keeps only each pixel's depth and facing direction (see the bounce light below). three.js still wrote the whole
// lighting of every material into that drawing's shaders (every lamp, the light map, the shadows), worked out and then
// thrown away: about a third of a new car's shader programs, each as big as the real ones, and on a Windows PC each is
// compiled before it can be drawn. Here the light of a material is left out when (and only when) that drawing is made:
// what it writes (depth, facing direction, which pixels are cut out) is the same to the bit. ?prelit=1: off
// THE SAME OUTPUT LISTS ARE KEPT from one effects chain to the next: three.js makes a material's shaders anew for each
// new list, so keeping them saves that work when a level or effect is switched (?mrtkeep=0: off)
const preMRTs = new WeakSet(), MRTS = {};
const keepMRT = (k, make) => QS.get('mrtkeep') === '0' ? make() : (MRTS[k] ||= make());
function preMRT() {
  return keepMRT('pre', () => {
    const m = mrt({output: packNormalToRGB(normalView)});
    if (QS.get('prelit') !== '1') preMRTs.add(m);
    return m;
  });
}
{
  const NM = THREE.NodeMaterial.prototype, lit0 = NM.setupLighting;
  if (lit0 && !lit0.snDark) {
    NM.setupLighting = function (builder) {
      return preMRTs.has(builder.renderer?.getMRT?.()) ? vec3(0) : lit0.call(this, builder);
    };
    NM.setupLighting.snDark = true;
  }
}
function buildPipeline() {
  pipeline ||= new THREE.RenderPipeline(renderer);
  // THE LAST CHAIN'S PICTURES ARE LET GO. A rebuild (an effect or level switched) makes new full-screen pictures on the
  // graphics card. Each pass and
  // effect made here is noted (own) and the last chain's are freed once the new one stands. The bounce light and the
  // edge smoothing each wrap what they are given in a picture of their own and never free it, so that picture is
  // made here and noted too
  const old = S.fxChain || [], chain = S.fxChain = [], own = x => (chain.push(x), x);
  // FEWER PIXELS, SAME SHARPNESS (temporal upscaling, three.js dev's TAAUNode). While the view moves, the scene and
  // its effects are drawn at a share of the screen's pixels (S.scale, set in sharpness()) and the edge smoothing
  // rebuilds every pixel of the screen from the last frames, each drawn a sub-pixel apart. Every pass and picture drawn
  // at that
  // share is noted here with its own base share, and set again whenever the share changes (passScale())
  const up = S.up = upOn(), scaled = S.scaled = [], at = (x, base = 1) => (scaled.push([x, base]), x);
  S.vx = null;
  const sp = own(at(pass(scene, camera)));
  sp.setMRT(keepMRT('main', () => mrt({output, diffuseColor, normal: packNormalToRGB(normalView), metalrough: vec2(metalness, roughness), velocity})));
  for (const k of ['diffuseColor', 'normal', 'metalrough']) sp.getTexture(k).type = THREE.UnsignedByteType;
  const col = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), vel = sp.getTextureNode('velocity');
  const dif = sp.getTextureNode('diffuseColor'), mr = sp.getTextureNode('metalrough'), nrm = sp.getTextureNode('normal');
  const N = sample(uv => unpackRGBToNormal(nrm.sample(uv)));
  const big = reach(), reachers = [];
  S.fxReach = b => { for (const f of reachers) f(b); };
  let lit = col;
  S.showNode = QS.get('show') === 'normal' ? nrm : null;                          // a check: the main picture's facing directions (glass included)
  // the solid things alone, depth and facing direction only (see the bounce light below for why): drawn once and
  // shared by the bounce light and the shade where things meet
  let solid = null;
  const solidPass = () => {
    if (solid) return solid;
    const pre = own(at(pass(scene, camera)));
    pre.transparent = false;
    pre.setMRT(preMRT());
    pre.getTexture('output').type = THREE.UnsignedByteType;
    const depth = pre.getTextureNode('depth'), nrm = pre.getTextureNode('output');
    return solid = {depth, nrm, N: sample(uv => unpackRGBToNormal(nrm.sample(uv)))};
  };
  const vx = S.fx.gi && vxCan();
  if (vx) {
    // LIVE BOUNCE LIGHT FROM VOXELS (three.js dev's VXGINode, WebGPU only). The room and the car are cut into a 3D grid
    // of small cubes on the graphics card (a compute shader), each lit by the real lamps through their shadow maps,
    // with the light strips' and neon's own glow counted as light. Every pixel then gathers the light around it along a
    // few cones through that grid: light from the floor reaches the sills, a red wall tints the paint beside it, and the
    // shade under the car and in the arches comes from what really stands there, on screen or not. It is not baked: a
    // lamp or the time of day changes and the bounce follows at once. The grid is cut again only when the car, the person or the place changes (vxKey())
    const L = LEVELS[S.level], g = solidPass();
    const v = S.vx = own(at(vxgi(g.depth, g.N, scene, camera, Number(QS.get('vxRes')) || L.vxRes || 128), L.vx || 1));
    vxBounds(v);
    v.volume.bounces = 1;
    v.coneCount.value = 3;
    v.giIntensity.value = Number(QS.get('vxGI')) || 1;
    v.aoIntensity.value = Number(QS.get('vxAO')) || 0.85;
    S.vxKey = '';
    // NO DOTS WHILE MOVING. The cones of each pixel are turned by a noise pattern that three.js changes every frame and
    // leaves to the edge smoothing to blend: fine on a still view, grainy on a turning car.
    // Here the pattern stays put and each pixel takes the average of itself and twelve neighbours on the same surface
    // (same depth, same facing), the way the screen-space bounce light below is smoothed. One small picture, drawn once
    const giT = v.getGINode(), aoT = v.getAONode(), gDepth = g.depth, gNrm = g.nrm;
    v.useTemporalFiltering = false;
    const vsoft = Fn(() => {
      const far = t => float(1).div(float(1.00001).sub(gDepth.sample(t).r));
      const face = t => unpackRGBToNormal(gNrm.sample(t).rgb);
      const texel = vec2(1.5).div(screenSize.mul(L.vx || 1)), zc = far(screenUV), nc = face(screenUV);
      let sum = vec4(giT.sample(screenUV).rgb, aoT.sample(screenUV).r), w = float(1);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const t = screenUV.add(vec2(x, y).mul(texel));
        const k = saturate(float(1).sub(abs(far(t).sub(zc)).div(zc.mul(0.02)))).mul(pow(saturate(dot(face(t), nc)), 32));
        sum = sum.add(vec4(giT.sample(t).rgb, aoT.sample(t).r).mul(k));
        w = w.add(k);
      }
      return sum.div(w);
    })();
    const vs = own(at(convertToTexture(vsoft), L.vx || 1));
    // into the materials' own lighting (r187's builtinGIContext): the room's light picture is dimmed where the cones
    // find things in the way, and the gathered bounce is added to it. Glass and other see-through things are left alone
    sp.contextNode = builtinGIContext(vs.sample(screenUV).a, vs.sample(screenUV).rgb);
    if (QS.get('show') === 'vxgi') S.showNode = vs.rgb;
    if (QS.get('show') === 'vxraw') S.showNode = giT;
    if (QS.get('show') === 'vxao') S.showNode = vec3(vs.a);
  }
  if (S.fx.gi && !vx) {
    // (WebGL 2: the screen-space bounce light below; with WebGPU the voxel bounce light above takes its place)
    // BOUNCE LIGHT WITHOUT DOTS. The effect shoots a few rays per pixel in a direction that changes from pixel to pixel
    // and frame to frame, and counts on the frames being blended: that holds only while the view stands still, so it is
    // grainy while moving. Here it is drawn at half size and each pixel then takes the average of itself and
    // twelve neighbours that lie on the same surface (near the same depth, facing the same way): smooth while moving,
    // and no light leaks over an edge
    // the light it gathers from is capped: a thin light strip or a headlight throws no specks
    // WHAT IT MEASURES FROM HAS NO GLASS IN IT. In the main picture a windscreen writes its own facing direction over the
    // dashboard's while the depth stays the dashboard's: the two disagree, and the shade behind glass would be uneven.
    // So the solid things alone are drawn once more (depth and facing direction only), and the bounce light and its
    // smoothing read those. Only while this switch is on: it is one more drawing of the scene
    const {depth: gDepth, nrm: gNrm, N: gN} = solidPass();
    if (QS.get('show') === 'solid') S.showNode = gNrm;                             // a check: the facing directions it reads
    const gi = own(at(ssgi(own(at(convertToTexture(vec4(col.rgb.min(vec3(4)), col.a)))), gDepth, gN, camera), 0.5));
    gi.useTemporalFiltering = false;          // no turning pattern from frame to frame: smoothed here, it showed as patches that pulse
    gi.sliceCount.value = 3;
    gi.stepCount.value = 8;
    const giReach = b => { gi.radius.value = Math.min(1.5, Math.max(0.6, b * 0.3)); };     // close contact light and shade, not metres wide
    giReach(big); reachers.push(giReach);
    gi.thickness.value = 0.2;
    gi.giIntensity.value = 2.5;
    const aoT = gi.getAONode(), giT = gi.getGINode();
    const soft = Fn(() => {
      const far = t => float(1).div(float(1.00001).sub(gDepth.sample(t).r));          // about how far away, to compare
      const face = t => unpackRGBToNormal(gNrm.sample(t).rgb);
      const texel = vec2(2).div(screenSize), zc = far(screenUV), nc = face(screenUV);
      let sum = vec4(giT.sample(screenUV).rgb, aoT.sample(screenUV).r), w = float(1);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const t = screenUV.add(vec2(x, y).mul(texel));
        const k = saturate(float(1).sub(abs(far(t).sub(zc)).div(zc.mul(0.02)))).mul(pow(saturate(dot(face(t), nc)), 32));
        sum = sum.add(vec4(giT.sample(t).rgb, aoT.sample(t).r).mul(k));
        w = w.add(k);
      }
      return sum.div(w);
    })();
    // the shade is mixed in at a little over half, so lit paint and highlights are not dulled
    lit = vec4(add(col.rgb.mul(mix(float(1), soft.a, 0.6)), dif.rgb.mul(soft.rgb.min(vec3(2)))), col.a);
  }
  if (LEVELS[S.level].ao && (!S.fx.gi || vx) && QS.get('ao') !== '0') {
    // THE SHADE WHERE THINGS MEET (inside the wheel arches, between the seats, under the sills, in the panel gaps). The
    // light of the place reaches every surface as if nothing stood in its way, which is what made arches and cabin glow
    // pale and the car look like a model. This measures how closed-in each point is from the picture's depth (three.js's
    // GTAONode) and dims it by that. It reads the solid things only (see the bounce light above for why: glass), at
    // half size, and is then smoothed along each surface by the same thirteen fixed samples, so there are no dots
    const {depth: gDepth, nrm: gNrm, N: gN} = solidPass();
    const shade = own(at(ao(gDepth, gN, camera), 0.5));
    const aoReach = b => { shade.radius.value = Math.min(0.7, Math.max(0.35, b * 0.14)); };
    aoReach(big); reachers.push(aoReach);
    shade.thickness.value = 0.6;
    shade.samples.value = 16;
    const aoT = shade.getTextureNode();
    const softAO = Fn(() => {
      const far = t => float(1).div(float(1.00001).sub(gDepth.sample(t).r));
      const face = t => unpackRGBToNormal(gNrm.sample(t).rgb);
      const texel = vec2(2).div(screenSize), zc = far(screenUV), nc = face(screenUV);
      let sum = aoT.sample(screenUV).r, w = float(1);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const t = screenUV.add(vec2(x, y).mul(texel));
        const k = saturate(float(1).sub(abs(far(t).sub(zc)).div(zc.mul(0.02)))).mul(pow(saturate(dot(face(t), nc)), 8));
        sum = sum.add(aoT.sample(t).r.mul(k));
        w = w.add(k);
      }
      return sum.div(w);
    })();
    if (QS.get('show') === 'ao') S.showNode = vec3(softAO);
    // bright things (a lamp, a highlight, the sky) are left alone: shade dims what is lit softly, not what shines
    const keep = saturate(max(col.r, max(col.g, col.b)).sub(1.5));
    // AND WHAT MIRRORS IS LEFT ALONE. Paint and chrome are all reflection, so dimming them would make the car dull. The
    // shade falls on what is rough (tyres, arches, seats, the floor), fading out to nothing on polished or metal
    const dull = smoothstep(0.42, 0.7, mr.g).mul(float(1).sub(mr.r));
    lit = vec4(col.rgb.mul(mix(mix(float(1), softAO, dull.mul(vx ? 0.55 : 0.85)), float(1), keep)), col.a);
  }
  S.reflections = null;
  if (S.fx.ssr) {
    // on metal only (the paint, chrome): the floors here are mirrors of their own
    const r = own(ssr(own(at(convertToTexture(lit))), depth, N, {metalnessNode: mr.r, roughnessNode: mr.g, camera}));
    const ssrReach = b => { r.maxDistance.value = b * 1.5; r.thickness.value = 0.05 * b; };
    ssrReach(big); reachers.push(ssrReach);
    r.quality.value = 0.6;
    S.reflections = r;
    reflectionScale();
    lit = vec4(lit.rgb.add(r.rgb), lit.a);
  }
  // the glow round a lamp is worked out from a copy capped at 12: a photo-bright lamp seen straight on keeps a tight halo
  if (S.fx.bloom) lit = lit.add(own(bloom(vec4(lit.rgb.min(vec3(12)), lit.a), 0.3, 0.3, 1.15)));
  // edge smoothing: the upscaler where it is on (it smooths edges too), else three.js's TRAA at the drawn size
  let fin = lit;
  if (S.fx.aa && up) {
    fin = own(taau(own(at(convertToTexture(lit))), depth, vel, camera));
    // a turning car: lean on the earlier frames a little longer (three.js trusts only the newest frame from 128 pixels
    // of movement a frame; the sweep after a change moves that fast, and the newest frame alone showed the paint's
    // flakes as grain). The colour range check still throws out what no longer fits
    fin.maxVelocityLength = Number(QS.get('upVel')) || 400;
    S.taau = fin;
  } else if (S.fx.aa) fin = own(traa(own(convertToTexture(lit)), depth, vel, camera));
  if (!(S.fx.aa && up)) S.taau = null;
  // Now vs New: left of the line the plain scene, right of it the effects; a thin white line between
  const side = step(split, screenUV.x);
  const line = step(0.0001, split).mul(float(1).sub(step(0.0012, abs(screenUV.x.sub(split)))));
  const shown = S.showNode ? vec4(S.showNode.rgb, 1) : mix(mix(col, fin, side), vec4(1, 1, 1, 1), line);
  if (S.aces || S.showNode) { pipeline.outputColorTransform = true; pipeline.outputNode = shown; }
  else {
    // GRADE: the tone curve first, then the colour AgX took out is put back and the middle gets a little more bite
    pipeline.outputColorTransform = false;
    const out = renderOutput(shown), full = saturation(out.rgb, gradeSat);
    pipeline.outputNode = vec4(saturate(mix(vec3(0.5), full, gradeCon)), out.a);
  }
  pipeline.needsUpdate = true;
  S.scaleAt = 0;
  passScale();
  for (const x of old) try { x.dispose?.(); } catch { /* already gone */ }
  poke();
}
// the share of the screen's pixels the scene and its effects are drawn at, under the upscaler (1 without it)
function passScale() {
  const k = S.up ? S.scale || 1 : 1;
  if (S.scaleAt === k) return;
  S.scaleAt = k;
  for (const [x, base] of S.scaled || []) {
    if (x.setResolutionScale) x.setResolutionScale(base * k);
    else x.resolutionScale = base * k;
  }
  reflectionScale();
}
// temporal upscaling: on by default, ?up=0 turns it off (a smaller canvas while moving instead)
const upOn = () => QS.get('up') !== '0' && store.get('up') !== '0';
// the voxel bounce light runs on WebGPU only (its grid is built by compute shaders); ?vx=0 turns it off
const vxCan = () => !!renderer?.backend?.isWebGPUBackend && QS.get('vx') !== '0';
// THE GRID COVERS THE ROOM AROUND THE CAR, not the sky, the city or the sea: 18 m across and 7 m up, so a cube is about
// 14 cm on Full. The far backdrops would make every cube metres wide
function vxBounds(v) {
  const r = Math.max(9, reach() * 1.6);
  v.volume.bounds.min.set(-r, -0.25, -r);
  v.volume.bounds.max.set(r, 7, r);
}
// NOTHING SOLID WHERE NOTHING STANDS. Only solid things belong in the grid. Left out of the grid: glows and beams (added
// light, see-through, no depth), and the room's cut-out cards
// (palms, plants: flat pictures). The car keeps its solid parts. ?vxall=1: everything
function vxSkip() {
  if (QS.get('vxall') === '1') return;
  scene.traverse(o => {
    if (!o.isMesh || o.userData.noVoxel !== undefined) return;
    let p = o; while (p && p !== subjects) p = p.parent;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    const glow = m => !m || m.transparent || m.depthWrite === false || (m.blending ?? THREE.NormalBlending) !== THREE.NormalBlending;
    o.userData.noVoxel = ms.every(glow) || (!p && ms.some(m => m && m.alphaTest > 0.2)) || /^sn(Beam|Glow)/.test(o.name || '');
  });
}
// what the grid was cut from: when this changes (another car, a part changed, another place) it is cut again
function vxKey() {
  const ids = [];
  subjects.traverseVisible(o => { if (o.isMesh) ids.push(o.id); });
  return S.place + '|' + S.show + '|' + ids.length + '|' + ids.slice(0, 64).join(',') + '|' + ids.at(-1);
}

// SHADOW EDGES WITHOUT GRAIN. three.js softens a shadow's edge with five samples turned by a different angle on every
// pixel, which leaves a dot pattern wherever light fades into shadow. Here the same edge is
// softened with thirteen samples at fixed places, each already smoothed by the graphics card: no dots, a little more work
const shadowTexel = uniform(new THREE.Vector2(1 / 2048, 1 / 2048));
const smoothShadow = Fn(({depthTexture, shadowCoord}) => {
  const tap = (x, y) => texture(depthTexture, shadowCoord.xy.add(vec2(x, y).mul(shadowTexel).mul(2.6))).compare(shadowCoord.z);
  let sum = tap(0, 0).mul(2);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; sum = sum.add(tap(Math.cos(a) * 0.5, Math.sin(a) * 0.5)); }
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; sum = sum.add(tap(Math.cos(a), Math.sin(a))); }
  return sum.mul(1 / 14);
});

// ---------- the models
// THE ROOM MIRRORED WHERE IT STANDS. The picture of the room that the paint mirrors is taken from one point in the
// middle. Looked up by direction alone it behaves as if the walls were endlessly far away: every panel shows the same
// piece of room, and nothing slides over the body as the camera moves. The game traces rays, so a lamp strip sits in
// the bonnet where it would in a real garage. Here the mirrored ray is followed to the wall, floor or ceiling of the
// room's box and the picture is looked up at that point instead (box-projected reflections; one extra line of sums
// per pixel, no extra pass), so the strips, the walls and the open side land in the right place on each panel
const roomBox = uniform(0), roomMin = uniform(V3(-8, 0, -7)), roomMax = uniform(V3(8, 4.4, 7)), roomEye = vec3(0, 0.9, 0);
function roomDir(dir) {
  const d = normalize(dir), fwd = d.greaterThanEqual(0);
  const safe = fwd.select(max(d, vec3(1e-4)), min(d, vec3(-1e-4)));
  const far = fwd.select(roomMax, roomMin).sub(positionWorld).div(safe);
  const hit = positionWorld.add(d.mul(max(min(far.x, min(far.y, far.z)), 0))).sub(roomEye);
  return mix(d, normalize(hit), roomBox);
}
// how much of the room's light reaches a surface. 1 outside. In the Interior view it is turned far down: the room's
// light knows nothing of the roof and doors around the cabin, so it would light every seat and panel alike. With it low,
// the roof lamp and the footwell strips shape the cabin
const envDim = uniform(1);
class RoomEnv extends THREE.Node {
  static get type() { return 'ViceRoomEnv'; }
  constructor() { super('vec3'); this.made = new Set(); }
  setup(b) {
    const n = pmremTexture(scene.environment || envRT.texture, roomDir(b.context.getUV(this, b)), b.context.getTextureLevel(this));
    this.made.add(n);
    return n.mul(envDim);
  }
  // the picture follows the place (and the plain photo of a place with no room, which is not box-shaped)
  sync() {
    const t = scene.environment || envRT?.texture;
    if (!t) return;
    const B = PLACES[S.place].box;
    roomBox.value = QS.get('box') !== '0' && envRT && t === envRT.texture && (PLACES[S.place].garage || B) ? 1 : 0;
    roomMin.value.set(...(B ? B.min : [-8, 0, -7])); roomMax.value.set(...(B ? B.max : [8, 4.4, 7]));
    for (const n of this.made) if (n.value !== t) n.value = t;
  }
}
// THE LAMPS AS CRISP STREAKS IN THE LACQUER. A real lamp is hundreds of times brighter than the wall beside it, so a
// lacquered panel shows it as a clean white streak although the lacquer mirrors only a twentieth of what falls on it
// (the game's own mod garage). The lamps here are only a few times brighter than the room
// (they also light it, through the light map), so their image in the paint was a faint soft patch. Here whatever in the
// place is brighter than white is mirrored again in the clear coat at several times its strength: the light strips,
// the sun, the neon. Dark walls add nothing, so the paint's colour stays deep
const coatHot = uniform(5);
// FOR THE EYE ONLY. Some of a material is a trick the live view needs and the path tracer must not get: the room's
// picture looked up by hand (the tracer follows the real rays instead, and cannot build such a look-up). Those parts
// are set through liveNode, and traceMats swaps every one for its plain form while Photo mode traces
function liveNode(p, prop, live, trace = null) {
  (p.userData.snLive ||= {})[prop] = [live, trace];
  p[prop] = S.photo ? trace : live;
}
function traceMats(on) {
  scene.traverse(o => {
    if (o.isMesh) for (const m of [].concat(o.material)) if (m?.userData.snLive) for (const [k, [live, trace]] of Object.entries(m.userData.snLive)) {
      const v = on ? trace : live;
      if (m[k] !== v) { m[k] = v; m.needsUpdate = true; }
    }
  });
}
function hotOf(coat, coatRough) {
  stage.coatEnv ||= pmremTexture(envRT.texture, roomDir(reflectVector), float(0.02));
  const fres = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), 5).mul(0.96).add(0.04);
  const over = max(stage.coatEnv.rgb.sub(1), vec3(0)).min(vec3(12));
  return over.mul(fres).mul(coatHot).mul(coat).mul(float(1).sub(smoothstep(0.03, 0.3, coatRough)));
}
const made = new WeakMap();   // a paint material -> its finished copies ({finish: mat}), kept so a colour or finish change doesn't recompile
function finishOf(m, f, rgb) {
  if (f === 'file') return m;
  // each finish made is kept for this paint (going back to one is then nothing new to build); all are let go with the car
  const o = m, had = made.get(o) || {}, keep = QS.get('finkeep') !== '0';
  if (had[f]) {
    const p = had[f];
    p.color.copy(rgb || o.color);
    // one kept while Photo was switched on or off missed that change (only what is shown is switched): set it as now
    for (const [k, [live, trace]] of Object.entries(p.userData.snLive || {})) { const v = S.photo ? trace : live; if (p[k] !== v) { p[k] = v; p.needsUpdate = true; } }
    return p;
  }
  if (!keep) for (const k in had) { had[k].dispose(); delete had[k]; }
  const p = new THREE.MeshPhysicalNodeMaterial();
  had[f] = p; made.set(o, had);
  p.name = o.name;
  for (const k of ['map', 'normalMap', 'aoMap', 'alphaMap', 'emissiveMap']) if (o[k]) p[k] = o[k];
  if (o.normalScale) p.normalScale.copy(o.normalScale);
  p.color.copy(rgb || o.color);
  p.side = o.side; p.transparent = o.transparent; p.opacity = o.opacity; p.alphaTest = o.alphaTest;
  p.vertexColors = !!o.vertexColors;            // the Car Editor Studio keeps a car's colours on its vertices
  const set = {...FIN[f], ...(f === 'pearl' ? {iridescence: 1, iridescenceIOR: 1.75, iridescenceThicknessRange: [180, 520]} : {})};
  Object.assign(p, set);
  if (set.clearcoat && QS.get('hot') !== '0') liveNode(p, 'emissiveNode', hotOf(float(set.clearcoat), float(set.clearcoatRoughness)));
  if (f === 'metallic') {
    // metal flake: each tiny cell of the paint tips its normal a little; the clear coat over it stays smooth
    // cells of a fixed size in the room (a few millimetres), not in the mesh's own units, which differ from part to part
    const q = positionWorld.mul(flakeScale);
    const jitter = vec3(mx_cell_noise_float(q), mx_cell_noise_float(q.add(17.31)), mx_cell_noise_float(q.add(41.77))).sub(0.5).mul(2);
    // only where a flake is at least about a pixel wide: smaller than that it is grain, so it fades out with distance
    const seen = max(saturate(float(1).sub(length(fwidth(q)).mul(1.4))), flakeKeep);
    liveNode(p, 'normalNode', normalize(normalView.add(jitter.mul(flakeAmount).mul(seen))));
  }
  return p;
}
// A LAMP'S GLASS: lit by the switch, warm white on the front half of the car and red on the rear half (one mesh often
// holds every lamp of a car, so the half is found for each point: which side of the car's middle it is on)
const lampOn = uniform(0), lampMid = uniform(new THREE.Vector3()), lampFwd = uniform(new THREE.Vector3(0, 0, -1));
const lampMade = new WeakMap();
// where the car's marked lamps are, in the room (up to eight); lampNear 1: only glass close to one of them lights up,
// so a cabin light or a reversing lamp that shares the lamps' material stays off
const lampSpots = Array.from({length: 8}, () => uniform(new THREE.Vector3(0, -99, 0))), lampNear = uniform(0);
// the lamps' colours: warm white and red, or the car's tints as the editor has them (its headlight and tail light tint
// words, or the high-quality look's bulb and films: ui/extras-night.js colours())
const HEAD0 = [1, 0.94, 0.84], TAIL0 = [1, 0.07, 0.03];
const lampHead = uniform(new THREE.Color(...HEAD0)), lampTail = uniform(new THREE.Color(...TAIL0));
// THE CAR'S TINT FILMS. A high-quality car's window and lamp tints (the editor's look: ws windscreen, fs front side
// windows, rs rear side windows, rw rear window, lf lr the lamps, if ir the indicators; each what the film lets through,
// 'rrggbb'). Here a film darkens and colours the glass it lies on
const FILMS = ['ws', 'fs', 'rs', 'rw', 'lf', 'lr', 'if', 'ir'];
const filmClear = Object.fromEntries(FILMS.map(k => [k, uniform(1)])), filmed = new Set();
function filmKind(name) {
  const n = (String(name || '').split(' ')[0].split('@')[1] || '').toLowerCase();
  if (!n || /^headlightcase/.test(n)) return null;
  if (/^windscreen_r/.test(n)) return 'rw';
  if (/^windscreen/.test(n)) return 'ws';
  if (/^window(_quarter)?_[lr]f/.test(n)) return 'fs';
  if (/^window/.test(n)) return 'rs';
  if (/^(headlight|foglight|extralight|drlight(_glass)?_[lrm]f)/.test(n)) return 'lf';
  if (/^(taillight|brakelight|reversinglight|drlight(_glass)?_[lrm]r)/.test(n)) return 'lr';
  if (/^indicator(_glass)?_[lr][fm]/.test(n)) return 'if';
  if (/^indicator(_glass)?_[lr]r/.test(n)) return 'ir';
  return null;
}
function filmOn(p, kind) {
  if (!kind || p.userData.snFilm) return;
  p.userData.snFilm = {kind, c: p.color.clone()};
  filmed.add(p);
}
function filmTints() {
  let t = null;
  try {
    const w = EMBED ? window.parent : window.opener && !window.opener.closed ? window.opener : null, vw = w && w !== window ? w.SGExtras3D?.bridge?.viewer?.() : null;
    const car = vw?.vehicle?.root;
    t = car && vw.mmLookRoot === car ? vw.mmLookState?.tints : null;
  } catch { t = null; }
  const T = {};
  for (const k of FILMS) {
    const h = t?.[k], f = /^[0-9a-f]{6}$/i.test(h || '') ? [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255) : [1, 1, 1];
    T[k] = f; filmClear[k].value = (f[0] + f[1] + f[2]) / 3;
  }
  for (const p of filmed) {
    const F = p.userData.snFilm, f = T[F.kind], top = Math.max(f[0], f[1], f[2], 0.001);
    // a pane is all but black already: the film gives it its hue; a lens takes the film's colour and its dark
    if (p.userData.snPane) p.color.copy(F.c).multiply(new THREE.Color(f[0] / top, f[1] / top, f[2] / top));
    else p.color.copy(F.c).multiply(new THREE.Color(f[0], f[1], f[2]));
  }
}
// A TINTED LAMP'S LIGHT. The light of a lamp under a film comes out through it: its bulb's glow and its beam are as
// dark as the film. ?smoke=old: off
const filmLight = head => (QS.get('smoke') === 'old' ? 1 : Math.max(0.04, filmClear[head ? 'lf' : 'lr'].value));
function lampTints() {
  let c = null;
  try { const w = EMBED ? window.parent : window.opener && !window.opener.closed ? window.opener : null; c = w && w !== window ? w.SGExtrasNight?.colours?.() : null; } catch { c = null; }
  const ok = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  const head = ok(c?.head) ? c.head : HEAD0, tail = ok(c?.tail) ? c.tail : TAIL0;
  lampHead.value.setRGB(...head); lampTail.value.setRGB(...tail);
  filmTints();
  for (const [k, m] of Object.entries(glowMats)) m.color.setRGB(...(k === 'true' ? head : tail)).multiplyScalar((k === 'true' ? GLOW_HEAD : GLOW_TAIL) * filmLight(k === 'true'));
  for (const o of stage.beams.children) if (o.isSpotLight) o.color.setRGB(...head).multiplyScalar(filmLight(true));
}
// A PICTURE WITH NOTHING IN IT. The game's lamp pieces carry one shared 1024x1024 picture that is a single flat olive
// (128,128,98, alpha ~0.53: a mask for dirt and wear, not a colour). It is not the lamp's colour. A picture that is all
// one shade is
// left out of a lamp. Measured once per picture on a 16x16 copy. ?flatpic=0: kept
const flatMade = new WeakMap();
function flatPic(t) {
  if (!t || QS.get('flatpic') === '0') return false;
  if (flatMade.has(t)) return flatMade.get(t);
  let flat = false;
  try {
    const img = t.image, c = document.createElement('canvas');
    if (img && (img.width || img.videoWidth)) {
      c.width = c.height = 16;
      const g = c.getContext('2d', {willReadFrequently: true});
      g.drawImage(img, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data, n = d.length / 4, mean = [0, 0, 0], sq = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) { mean[k] += d[i + k]; sq[k] += d[i + k] * d[i + k]; }
      flat = mean.every((v, k) => Math.sqrt(Math.max(0, sq[k] / n - (v / n) ** 2)) < 4);
    }
  } catch { flat = false; }
  flatMade.set(t, flat);
  return flat;
}
const bare = t => !t || flatPic(t);
function lampOf(m, kind, glass, pipe) {
  const key = (kind || 'half') + (glass ? 'g' : '') + (pipe ? 'p' : ''), had = lampMade.get(m) || {};
  if (had[key]) return had[key];
  lampMade.set(m, had);
  const p = had[key] = new THREE.MeshStandardNodeMaterial();
  p.name = m.name;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap']) if (m[k]) p[k] = m[k];
  p.color.copy(m.color);
  for (const k of ['roughness', 'metalness', 'side', 'transparent', 'opacity', 'alphaTest', 'depthWrite', 'vertexColors', 'envMapIntensity']) if (k in m) p[k] = m[k];
  const blank = flatPic(m.map);
  if (blank) p.map = null;
  // which lamp it is: by the name of its piece where the car's file says so (headlight, taillight), else by the half of the car
  const front = kind === 'head' ? float(1) : kind === 'tail' ? float(0) : step(0, dot(positionWorld.sub(lampMid), lampFwd));
  const e = m.emissive || new THREE.Color(0);
  const own = vec3(e.r, e.g, e.b).mul(Math.max(m.emissiveIntensity || 1, 3));
  // the bulb and reflector burn bright; the lens over them glows more softly, the way a lit lamp looks from outside
  // where the lamp has its own picture (the bulbs, LED strips and reflectors), its bright parts burn and the rest glows
  // dimly, so a lit lamp keeps its shape instead of turning into one flat patch of light
  const pic = m.emissiveMap || (blank ? null : m.map), shape = pic ? float(0.22).add(pow(max(max(texture(pic, uv()).r, texture(pic, uv()).g), texture(pic, uv()).b), 1.5).mul(1.6)) : float(1);
  // lit: the lens stays clear with only a faint haze (at a third of the lamp's light the whole lens went one flat white
  // slab and the lamp lost its shape); a polished bowl with no picture burns where it faces you and falls off to its rim
  const bowl = !glass && !pipe && !p.map && !m.transparent && m.color.r + m.color.g + m.color.b > 2.1 && (m.metalness ?? 0) < 0.2 && QS.get('bowl') !== '0';
  const toEye = saturate(dot(normalView, positionViewDirection));
  let lit = mix(vec3(lampTail).mul(2.4), vec3(lampHead).mul(14), front).mul(glass ? (QS.get('lens') !== '0' ? 0.03 : 0.35) : bowl ? float(0.1).add(pow(toEye, 4).mul(1.5)) : pipe ? float(0.35) : shape);
  // a lit lens under a film glows only as much as the film lets through (the light comes out through it)
  if (glass && QS.get('smoke') !== 'old') lit = lit.mul(filmClear[kind === 'tail' ? 'lr' : 'lf']);
  let close = float(0);
  for (const u of lampSpots) close = close.add(step(length(positionWorld.sub(u)), 0.45));
  p.emissiveNode = mix(m.emissiveMap ? own.mul(texture(m.emissiveMap, uv()).rgb) : own, lit, lampOn.mul(mix(float(1), saturate(close), lampNear)));
  // THE LENS over a lamp is clear glass: all but see-through face-on, a mirror at a low angle and wherever a lamp of
  // the room is reflected in it. Its picture is not drawn as a film over the headlight. Lit, it glows
  if (glass && QS.get('lens') !== '0') {
    stage.glassEnv ||= pmremTexture(envRT.texture, roomDir(reflectVector), float(0.03));
    const face = saturate(dot(normalView, positionViewDirection)), fres = pow(float(1).sub(face), 5).mul(0.96).add(0.04);
    const shine = dot(stage.glassEnv.rgb, vec3(0.3333)).mul(fres).mul(3);
    const own = float(Math.min(m.opacity, 0.35)), on = lampOn.mul(mix(float(1), saturate(close), lampNear));
    const clear = mix(own.mul(0.3), own.mul(0.45), on);
    // under a tint film the lens covers more of what is behind it (smoked lamps)
    // (by the film's square root: a film lets through what it lets through on the way in and on the way out, but the eye
    // judges brightness on a curve, and at the film's own number a dark film made the whole lamp one flat black slab. The lamp inside now shows through, darker. ?smoke=old)
    const film0 = filmClear[kind === 'tail' ? 'lr' : 'lf'], film = QS.get('smoke') === 'old' ? film0 : film0.max(0).sqrt();
    const cover = float(1).sub(float(1).sub(clear).mul(film));
    liveNode(p, 'opacityNode', saturate(max(cover, shine)), own);
    // ITS PICTURE IS NOT ITS COLOUR. A high-quality car's lens brings the same faint olive picture as a standard car's
    // clear cover (glassOf, lensfix): it is not the lens's colour. The picture only shades the clear glass,
    // dark and neutral; ?lensfix=0: off
    if (QS.get('lensfix') !== '0') {
      const dim = vec3(p.map ? dot(texture(p.map, uv()).rgb, vec3(0.3333)) : float(0.5)).mul(0.12);
      liveNode(p, 'colorNode', dim.mul(materialColor), dim.mul(uniform(p.color)));
    }
    // a smoked lens is dark glass, and dark glass is a mirror: the room shows in it, sharp, most at a glancing angle
    // Only as much as the film darkens it: a clear lens is unchanged
    if (QS.get('smoke') !== 'old') p.emissiveNode = p.emissiveNode.add(stage.glassEnv.rgb.mul(fres.mul(0.8).add(0.06)).mul(float(1).sub(film0)).mul(1.4));
    filmOn(p, kind === 'tail' ? 'lr' : 'lf');
    p.roughness = Math.min(p.roughness, 0.05); p.envMapIntensity = 1.5;
  }
  // THE REFLECTOR. A lamp's bowl and bulb come as one plain white piece with no picture, and are drawn as polished
  // metal. A real reflector is polished metal: it shows the room, dark with bright streaks
  if (bowl) {
    p.metalness = 1; p.roughness = 0.14; p.envMapIntensity = 1.4; p.color.multiplyScalar(0.92); p.userData.snBowl = true;
    // the files give a dash's display the same material: inside the cabin it is dark glass with a little light behind it
    const dash = step(abs(positionWorld.z), footprint().half.y.mul(0.5));
    liveNode(p, 'colorNode', mix(materialColor, vec3(0.006, 0.008, 0.011), dash));
    liveNode(p, 'metalnessNode', float(1).sub(dash));
    p.emissiveNode = (p.emissiveNode || vec3(0)).add(vec3(0.004, 0.02, 0.028).mul(dash));
  }
  // THE LIGHT BLADE. Some cars draw their daytime running light as part of the lamp's housing, in plain plastic.
  // It is a frosted light guide: pale, soft-glossy, and it lights up with the headlights. ?blade=0: off
  if (pipe) { p.color.multiplyScalar(0.86); p.roughness = 0.3; p.metalness = 0; p.envMapIntensity = 1.2; p.userData.snPipe = true; }
  // THE TAIL LAMP'S INSIDE. Behind a clear outer cover a tail lamp's
  // light guides and reflectors are red: the files bring some of them plain white. They take the tail lamps' colour (the
  // editor's tail pick), deep and
  // glossy; a white reflector bowl becomes red-tinted polished metal. ?tailred=0: off
  const tailBody = kind === 'tail' && !glass && !pipe && !m.transparent && m.color.r + m.color.g + m.color.b > 2.1 && QS.get('tailred') !== '0';
  if (tailBody) {
    const red = vec3(lampTail).mul(bowl ? 0.8 : 0.42);
    p.colorNode = p.map ? texture(p.map, uv()).rgb.mul(red) : red;
    if (!bowl) { p.roughness = 0.12; p.metalness = 0; p.envMapIntensity = 1.3; }
    p.userData.snTailBody = true;
  }
  // AND ITS OPTICS. A tail lamp's red inside is never a smooth sheet: it is moulded into hundreds of small facets (pillow
  // optics) that each catch the light. Drawn here as facets about 5 mm across that tilt the surface, fading out where
  // they get smaller than a pixel, so the lamp sparkles as it turns instead of reading as flat red plastic. ?optic=0
  if (kind === 'tail' && !glass && !pipe && !m.transparent && !m.normalMap && (tailBody || m.color.r > 0.5 && m.color.g < 0.35) && QS.get('optic') !== '0') {
    const q = positionLocal.mul(190), cell = fract(q).sub(0.5).mul(2), seen = saturate(float(1).sub(length(fwidth(q)).mul(0.9)));
    const tilt = cell.sub(normalLocal.mul(dot(cell, normalLocal))).mul(0.32).mul(seen);
    p.normalNode = transformNormalToView(normalize(normalLocal.add(tilt)));
    p.roughness = Math.min(p.roughness, 0.14);
  }
  p.userData.snLamp = {o: m.opacity, glass: !!glass};
  return p;
}
// A LAMP'S REFLECTOR. A reversing or fog lamp's inside comes in the files' plain grey trim plastic. It is a polished
// reflector: bright metal that shows
// the room. ?reflector=0: off
const reflMade = new WeakMap();
function reflectorOf(m) {
  if (reflMade.has(m)) return reflMade.get(m);
  const p = new THREE.MeshStandardMaterial({name: m.name, color: 0xd8dadc, metalness: 1, roughness: 0.12, envMapIntensity: 1.4, side: m.side});
  if (m.normalMap) { p.normalMap = m.normalMap; p.normalScale.copy(m.normalScale); }
  p.userData.snReflector = true;
  reflMade.set(m, p);
  return p;
}
// A BRIGHT TRIM STRIP. Some cars' bumper strips come in plain white trim with only the flat olive wear picture (see
// flatPic). Bright white trim with no picture of its own on a
// bumper is its chrome strip. ?strip=0: off
const stripMade = new WeakMap();
function stripOf(m) {
  if (stripMade.has(m)) return stripMade.get(m);
  const p = new THREE.MeshStandardMaterial({name: m.name, color: 0xe4e6e8, metalness: 1, roughness: 0.1, envMapIntensity: 1.3, side: m.side});
  if (m.normalMap) { p.normalMap = m.normalMap; p.normalScale.copy(m.normalScale); }
  p.userData.snStrip = true;
  stripMade.set(m, p);
  return p;
}
// A DISPLAY IN THE CABIN WITHOUT ITS PICTURE: the game draws some gauges itself, so the car's file has only a bare white
// lamp piece in their place (the Emerus: a white sheet behind the wheel). It is shown as a dark screen on standby
const dashMade = new WeakMap();
function dashOf(m) {
  if (dashMade.has(m)) return dashMade.get(m);
  const p = new THREE.MeshStandardMaterial({name: 'dash_screen', color: 0x030406, emissive: 0x0b1a26, emissiveIntensity: 0.5, metalness: 0, roughness: 0.14, envMapIntensity: 0.7, side: m.side});
  dashMade.set(m, p);
  return p;
}
// a lamp by the name of its piece: 'head' (headlights), 'tail' (tail and brake lights), 'none' (reversing, plate, cabin
// and boot lights and indicators stay off), or nothing when the name doesn't say
function lampKind(o) {
  const n = (o.name || '').toLowerCase().replace(/headlightcase\w*/g, '');     // the housing is not a lamp
  if (/reversinglight|platelight|interiorlight|bootlight|indicator|foglight/.test(n)) return 'none';
  if (/headlight|drlight|extralight/.test(n)) return 'head';
  if (/taillight|tail_light|brakelight/.test(n)) return 'tail';
  return null;
}
const isLamp = m => /#lamp|headlight|taillight|tail_light|head_light|brakelight|light_head|light_tail|light_brake|light_rear|lamp_bulb/i.test(m?.name || '');
// a lamp by the name of its piece (headlight_l, taillight…, not the housing): its glowing or see-through materials light up
const glows = m => !!m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b > 0.02 || !!m.emissiveMap || /light|lamp|bulb|emis/i.test(m.name || ''));

// ---------- THE GAME'S OWN LOOK (a high-quality car from the Car Editor Studio)
// The editor draws such a car from numbers it keeps on every vertex: the colour of its paint zone, that zone's finish
// (roughness, metalness, a carbon weave), whether the livery's picture lies on it, its clear coat, flakes and pearl and
// its highlight colour (viewer3d.js mmApplyLook, expcodes' fork). Here the same numbers are read and the same picture is
// drawn. A finish
// picked in the panel (Metallic flake, Gloss…) replaces the paint's finish only: carbon stays carbon, the livery stays on
// THE GAME'S OWN COATS. The numbers under the lacquer come from the game's paint coat records (its vehicle material
// library, as listed by GTA VI Explorer, six.mics.dev, data/paintdata.json): Gloss and Metallic have a
// full clear coat that is mirror smooth over a base of roughness 0.4; the semi-matte coat (Satin here) has a clear coat
// of roughness 0.4 and the matte one 0.7, both over a base of 0.5. The game keeps a matte car's lacquer, it only
// roughens it, so Matte has a clear coat too. How metallic the base is isn't in those records: chosen here
const FIN = {
  metallic: {metalness: 0.72, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.025},
  gloss: {metalness: 0.05, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.02},
  pearl: {metalness: 0.35, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.02},
  satin: {metalness: 0.1, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.4},
  matte: {metalness: 0.1, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.7}};
const hasLook = (o, m) => !!m?.userData?.mm && !!o.geometry?.attributes?.mmFin && !!o.geometry.attributes.color;
// whether any vertex of a look piece has a clear coat of its own (see lookOf 'coated'). ?paintfin=old: never
const coatedOf = o => {
  const g = o.geometry, a = g?.attributes?.mmFx;
  if (!a || QS.get('paintfin') === 'old') return false;
  if (g.userData.snCoat?.a !== a || g.userData.snCoat.v !== a.version) {
    let any = false;
    for (let i = 0; i < a.count && !any; i++) any = a.getX(i) >= 0;
    g.userData.snCoat = {a, v: a.version, any};
  }
  return g.userData.snCoat.any;
};
const lookMade = new WeakMap();
// the carbon weave, as the editor draws it (twill, plain, forged; its sizes are the game's): 0..1, how bright the tow is
const carbonOf = Fn(([fz, P, N]) => {
  const A = abs(N);
  const C = select(A.x.greaterThan(A.y).and(A.x.greaterThan(A.z)), P.zy, select(A.y.greaterThan(A.z), P.xz, P.xy));
  const T = floor(fz.add(0.01));
  const Q = C.mul(select(fract(fz).greaterThan(0.25), select(T.greaterThan(1.5).and(T.lessThan(2.5)), float(56), float(70)), float(140))).toVar();
  const vis = float(1).sub(smoothstep(0.1, 0.28, max(length(dFdx(Q)), length(dFdy(Q)))));
  // woven: tows one way glossier than the other
  const I = floor(Q), F = fract(Q), sum = I.x.add(I.y);
  const M = select(T.greaterThan(1.5), mod(sum, 2), step(2, mod(sum, 4)));
  const tow = sin(select(M.greaterThan(0.5), F.x, F.y).mul(Math.PI));
  const weave = select(M.greaterThan(0.5), tow.mul(0.65).add(0.35), tow.mul(0.25).add(0.05));
  // forged: chopped chips, each with its own fibre direction and shine
  const h1 = (v, a, b) => fract(sin(dot(v, vec2(a, b))).mul(43758.5453));
  const G = Q.mul(0.3).toVar(), Ig = floor(G).toVar(), Fg = fract(G).toVar();
  const best = float(9).toVar(), next = float(9).toVar(), id = vec2(0).toVar();
  for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const cid = Ig.add(vec2(k, j)).toVar();
    const Pp = vec2(h1(cid, 127.1, 311.7), h1(cid, 269.5, 183.3)), an = h1(cid, 74.7, 173.3).mul(Math.PI).toVar();
    const dv = vec2(k, j).add(Pp).sub(Fg).toVar();
    const R = vec2(cos(an).mul(dv.x).add(sin(an).mul(dv.y)), cos(an).mul(dv.y).sub(sin(an).mul(dv.x)));
    const ds = length(R.mul(QS.get('forged') === 'old' ? vec2(0.8, 1.9) : vec2(0.5, 3.2))).toVar(), closer = ds.lessThan(best);
    next.assign(select(closer, best, min(next, ds)));
    id.assign(select(closer, cid, id));
    best.assign(min(best, ds));
  }
  const H = h1(id, 74.7, 173.3).mul(Math.PI), H2 = h1(id, 41.3, 289.1);
  const fib = sin(dot(G, vec2(cos(H), sin(H))).mul(55)).mul(0.2).add(0.8);
  // the game's forged carbon is mostly black with a few bright, streaky chips: only about 1 chip in 7 shines
  const oldF = QS.get('forged') === 'old', H4 = oldF ? H2.mul(H2) : smoothstep(0.84, 0.97, H2).add(H2.mul(0.06));
  const forged = H4.mul(oldF ? 0.94 : 0.97).add(oldF ? 0.06 : 0.02).mul(fib).mul(smoothstep(0, 0.07, next.sub(best)).mul(0.65).add(0.35));
  // forged chips are about 3x the weave's tows: they fade out only when the chips themselves get smaller than a pixel
  // ?forged=old
  const visF = oldF ? vis : float(1).sub(smoothstep(0.35, 0.9, max(length(dFdx(G)), length(dFdy(G)))));
  return select(T.greaterThan(2.5), mix(float(oldF ? 0.4 : 0.12), forged, visF), mix(float(0.4), weave, vis));
});
function lookOf(m, f, rgb) {
  const had = lookMade.get(m) || {};
  lookMade.set(m, had);
  let p = had[f];
  if (!p) {
    // 'coated': a piece the record lacquers in places (mmFx coat >= 0: a paint layer on a trim material, such as the
    // Emerus' hood vents) is drawn physical, so the coat shows; elsewhere on it the coat stays the material's own (none)
    const mm = m.userData.mm, over = FIN[f] || null, phys = !!over || m.isMeshPhysicalMaterial || f === 'coated';
    p = had[f] = phys ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
    p.name = m.name;
    for (const k of ['map', 'normalMap', 'aoMap', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap']) if (m[k]) p[k] = m[k];
    if (m.normalScale) p.normalScale.copy(m.normalScale);
    for (const k of ['roughness', 'metalness', 'opacity', 'alphaTest', 'side', 'transparent', 'emissiveIntensity', 'envMapIntensity', 'aoMapIntensity', 'depthWrite']) if (k in m) p[k] = m[k];
    if (phys) { p.clearcoat = m.clearcoat || 0; p.clearcoatRoughness = m.clearcoatRoughness || 0; }
    p.color.copy(m.color); if (m.emissive) p.emissive.copy(m.emissive);
    p.vertexColors = false;                                   // the colours are read here, so the livery and the weave can go over them
    const fin = attribute('mmFin', 'vec3'), fx = attribute('mmFx', 'vec4'), spec = attribute('mmSpec', 'vec3');
    const tint = uniform(new THREE.Color(1, 1, 1)), tintOn = uniform(0);
    p.userData.snTint = {tint, tintOn};
    let col = mix(materialColor.mul(attribute('color', 'vec3')), tint, tintOn);
    // the livery: its picture over the paint of the zones it lists (the files' third UV set)
    if (mm.dec) {
      const dl = texture(mm.dec, attribute('mmUv', 'vec2').mul(vec2(mm.xf[0], mm.xf[1])).add(vec2(mm.xf[2], mm.xf[3])));
      col = mix(col, dl.rgb, dl.a.mul(step(0.5, attribute('mmDec', 'float'))));
    }
    const isC = step(0.5, fin.z), carb = carbonOf(fin.z, positionLocal, normalLocal).toVar();
    col = mix(col, mix(vec3(0.004), vec3(select(fin.z.greaterThan(2.9), float(QS.get('forged') === 'old' ? 0.11 : 0.2), float(0.055))), carb), isC);
    const ownR = select(fin.x.greaterThanEqual(0), fin.x, materialRoughness), ownM = select(fin.y.greaterThanEqual(0), fin.y, materialMetalness);
    const baseR = over ? mix(float(over.roughness), ownR, isC) : ownR, metal = over ? mix(float(over.metalness), ownM, isC) : ownM;
    p.roughnessNode = mix(baseR, clamp(baseR.add(float(0.4).sub(carb).mul(0.14)), 0.05, 1), isC);
    p.metalnessNode = metal;
    if (phys) {
      const coated = fx.x.greaterThanEqual(0);
      const ownC = select(coated, clamp(fx.x, 0, 1), materialClearcoat), ownCR = select(coated, clamp(fx.y, 0.025, 1), materialClearcoatRoughness);
      p.clearcoatNode = over ? mix(float(over.clearcoat), ownC, isC) : ownC;
      p.clearcoatRoughnessNode = over ? mix(float(over.clearcoatRoughness), ownCR, isC) : ownCR;
      if (QS.get('hot') !== '0' && !m.emissiveMap) liveNode(p, 'emissiveNode', vec3(p.emissive.r, p.emissive.g, p.emissive.b).mul(p.emissiveIntensity).add(hotOf(p.clearcoatNode, p.clearcoatRoughnessNode)));
    }
    if (!over) {
      // the paint's highlight colour: reflections lean towards it, and a pearl turns to it at a glancing angle
      const edge = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), 2.3), has = step(0, spec.x);
      const pearl = clamp(fx.w.mul(0.26).mul(edge), 0, 0.8).mul(has);
      col = mix(col, spec.mul(float(1).sub(metal.mul(0.5))), pearl);
      if (phys) p.specularColorNode = mix(vec3(1), spec, clamp(metal.mul(0.3).mul(has).add(pearl), 0, 1));
    }
    // The traced material supports standard colour and UVs. Custom finish
    // attributes and livery UVs remain in the live shader and Wallpaper.
    const traceBase = p.map ? uniform(p.color).mul(texture(p.map, uv()).rgb) : uniform(p.color);
    liveNode(p, 'colorNode', col, mix(traceBase.mul(attribute('color', 'vec3')), tint, tintOn));
    for (const key of ['roughnessNode', 'metalnessNode', 'clearcoatNode', 'clearcoatRoughnessNode', 'specularColorNode']) {
      const value = over?.[key.slice(0, -4)];
      if (p[key]) liveNode(p, key, p[key], typeof value === 'number' ? float(value) : null);
    }
    // flakes under the lacquer (the game's flake size 1 to 3; ours for Metallic flake), fading out where a flake is under a pixel
    if (!m.normalMap) {
      const q = positionWorld.mul(flakeScale);
      const jitter = vec3(mx_cell_noise_float(q), mx_cell_noise_float(q.add(17.31)), mx_cell_noise_float(q.add(41.77))).sub(0.5).mul(2);
      const seen = max(saturate(float(1).sub(length(fwidth(q)).mul(1.4))), flakeKeep);
      const much = f === 'metallic' ? float(1) : over ? float(0) : step(0.5, fx.z).mul(fx.z.mul(0.3).add(0.5));
      liveNode(p, 'normalNode', normalize(normalView.add(jitter.mul(flakeAmount).mul(seen).mul(much).mul(float(1).sub(isC)))));
    }
  }
  for (const [key, pair] of Object.entries(p.userData.snLive || {})) {
    const node = pair[S.photo ? 1 : 0];
    if (p[key] !== node) { p[key] = node; p.needsUpdate = true; }
  }
  const T = p.userData.snTint;
  if (rgb) { T.tint.value.copy(rgb); T.tintOn.value = 1; } else T.tintOn.value = 0;
  return p;
}
// A PRINTED LAYER (a sticker of a livery on the body or the glass, the letters on a tyre): a thin copy of the triangles
// it touches, drawn over them with the print's picture. A mask's red, green and blue are each laid on in their tint
function printOf(m) {
  if (m.userData.snPrint) return m.userData.snPrint;
  const P = m.userData.mmPr, p = m.userData.snPrint = new THREE.MeshStandardNodeMaterial();
  p.name = 'mm_print';
  p.roughness = m.roughness; p.metalness = m.metalness; p.side = m.side;
  p.transparent = true; p.depthWrite = false; p.polygonOffset = true; p.polygonOffsetFactor = -2; p.polygonOffsetUnits = -2;
  if (!P.tex) { p.opacityNode = float(0); return p; }
  const e = P.xf, uvp = attribute('mmPrUv', 'vec2');
  const q = mat3(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8]).mul(vec3(uvp, 1)).xy;
  const inside = step(0, q.x).mul(step(q.x, 0.999999)).mul(step(0, q.y)).mul(step(q.y, 0.999999));
  const px = texture(P.tex, q);
  if (P.kind) { p.colorNode = px.rgb; p.opacityNode = px.a.mul(inside); }
  else {
    const t = P.tints, m1 = px.r.mul(t[0][3]), m2 = px.g.mul(t[1][3]), m3 = px.b.mul(t[2][3]);
    const n1 = float(1).sub(m1), n2 = float(1).sub(m2), n3 = float(1).sub(m3), al = float(1).sub(n1.mul(n2).mul(n3));
    const co = vec3(...t[0].slice(0, 3)).mul(m1).mul(n2).mul(n3).add(vec3(...t[1].slice(0, 3)).mul(m2).mul(n3)).add(vec3(...t[2].slice(0, 3)).mul(m3));
    p.colorNode = co.div(max(al, 0.0001)); p.opacityNode = al.mul(inside);
  }
  p.alphaTest = 0.004;
  return p;
}
const isPaint = m => /#paint$|^paint_P/i.test(m?.name || '');

function applyPaint() {
  if (!S.car) return;
  const rgb = $('sn-recolour').checked ? new THREE.Color($('sn-colour').value) : null;
  for (const r of [S.car.root, S.orig?.root]) r?.traverse(o => {
    const orig = o.userData.snOrig;
    if (!o.isMesh || !orig) return;
    const mats = orig.map(m => (m && hasLook(o, m) ? lookOf(m, isPaint(m) ? S.finish : coatedOf(o) ? 'coated' : 'file', isPaint(m) ? rgb : null) : m && isPaint(m) ? finishOf(m, S.finish, rgb) : m)).map(m => (m === null || m === undefined ? m : shadeIt(m)));
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  if (S.photo && ptReady) pt.updateMaterials();
  poke();
}

// GLASS THAT LOOKS LIKE GLASS. A car's windows come as a see-through material, often fully see-through (opacity 0): the
// editor's own view then adds what the glass reflects (viewer3d.js dress(), a shader patch that doesn't carry over), so
// it is worked out here. Glass here is a dark
// tinted sheet that is a little see-through face-on and turns into a mirror at a low angle, and wherever it reflects
// something bright (a lamp, the sky) it shows that at full strength, as real glass does
// once the car shade is baked the cabin is dark as in a real car, so the panes can be see-through tinted glass again
const PANE_ENV = +(QS.get('paneenv') || 0.75);
// how closed each window is face-on: the windscreen nearly clear, the back ones darker (?glass=0.8: all alike)
const PANE_SHADED = {ws: 0.28, fs: 0.42, rs: 0.6, rw: 0.6}, paneShut = kind => +(QS.get('glass') || PANE_SHADED[kind] || 0.45);
const glassMade = new WeakMap();
function glassOf(m, pane, kind = null) {
  const made = glassMade.get(m) || {}, key = (pane ? 'p' : 'l') + (kind || '');
  if (made[key]) return made[key];
  const p = pane && PANE_ENV < 1 ? new THREE.MeshPhysicalNodeMaterial({specularIntensity: PANE_ENV}) : new THREE.MeshStandardNodeMaterial();
  p.name = m.name;
  // a window pane is plain dark glass (the picture a pane's material brings is a faint film that made it all but invisible);
  // a lamp's lens keeps its picture and stays clear
  if (!pane) for (const k of ['map', 'normalMap', 'alphaMap']) if (m[k]) p[k] = m[k];
  if (p.map) p.color.copy(m.color); else p.color.set(0x0a0d10);
  Object.assign(p, {roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: m.side, envMapIntensity: pane ? 0.7 : 1.5});   // a pane under the lamp above mirrored it as a pale sheet
  stage.glassEnv ||= pmremTexture(envRT.texture, roomDir(reflectVector), float(0.03));
  const face = saturate(dot(normalView, positionViewDirection));
  const fres = pow(float(1).sub(face), 5).mul(0.96).add(0.04);
  const shine = dot(stage.glassEnv.rgb, vec3(0.3333)).mul(fres).mul(3);
  // THE PANE'S MIRROR. envMapIntensity does nothing here (the room's light comes through scene.environmentNode), so the
  // pane sets its own mirror strength. A pane is made with its face-on mirror at PANE_ENV (specularIntensity, which
  // scales the lamps'
  // and the room's reflection alike); its bright grazing edge (shine) stays
  // A LAMP'S CLEAR COVER (a see-through piece with a picture, not a pane): its picture is a faint olive film meant as a
  // hint of dirt and edge shading.
  // Here it is clear glass: the picture only shades it, dark and neutral, at a fifth of its own cover
  const lens = p.map && QS.get('lensfix') !== '0';
  if (lens) {
    const t = texture(p.map, uv().mul(p.map.repeat).add(p.map.offset));
    p.colorNode = vec3(dot(t.rgb, vec3(0.3333))).mul(0.12);
  }
  // a tint film (filmTints) closes whatever the glass lets through, and gives a pane its hue. A pane opens up once the
  // car's shade is baked: until then the room's lamps would light the cabin as if it had no roof
  const film = kind ? filmClear[kind] : float(1), lens0 = Math.min(Math.max(m.opacity, 0.2), 0.5);
  const paneClear = mix(float(0.004), float(1 - paneShut(kind)), shadeU.on).mul(film).mul(film);
  const base = lens ? float(1).sub(float(1).sub(texture(p.map, uv().mul(p.map.repeat).add(p.map.offset)).a.mul(Math.min(m.opacity, 1)).mul(0.2)).mul(film))
    : p.map ? float(1).sub(float(1 - lens0).mul(film)) : mix(float(1), QS.get('pane') === 'old' ? float(0.5) : float(1).sub(paneClear), face);
  // from a seat inside (the Interior view) the panes are clear enough to see the room through
  liveNode(p, 'opacityNode', saturate(max(base, shine)).mul(float(1).sub(cabinU.mul(0.82))), base);
  p.userData.snGlass = true; p.userData.snPane = !!pane;
  filmOn(p, kind);
  made[key] = p; glassMade.set(m, made);
  return p;
}
// THE INSIDE OF A LAMP. The bowl behind a headlight's lens comes as plain pale plastic of middling roughness, which
// looks flat behind clear glass. A real one is bright metal that mirrors the room: here it is that
const bucketMade = new WeakMap();
function bucketOf(m) {
  if (bucketMade.has(m)) return bucketMade.get(m);
  const p = m.clone();
  Object.assign(p, {metalness: 1, roughness: 0.16, envMapIntensity: 1.3});
  p.color.multiplyScalar(0.9);
  // not the game's-look material: that one would draw the bowl as the pale plastic the file says it is
  p.userData = {...p.userData}; delete p.userData.mm;
  bucketMade.set(m, p);
  return p;
}
// A SOFT TOP IS CLOTH. A convertible's folding roof comes as part of the body's one big piece of dark trim, with the
// same plain plastic as the bumper inserts, which is not how cloth looks. Here the roof's triangles (above the belt
// line, between the two screens) get a material of their own:
// matt woven canvas, with the soft sheen cloth has at a low angle and no mirror in it
const topMade = new WeakMap(), topGeo = new WeakMap();
function canvasOf(m) {
  if (topMade.has(m)) return topMade.get(m);
  const p = new THREE.MeshPhysicalNodeMaterial();
  Object.assign(p, {name: (m.name || '') + '#softtop', side: m.side, vertexColors: false, roughness: 0.97, metalness: 0, envMapIntensity: 0.3, specularIntensity: 0.25,
    sheen: 0.55, sheenRoughness: 0.75});
  p.sheenColor.setRGB(0.22, 0.22, 0.23);
  p.color.copy(m.color);
  const q = positionLocal.mul(1500), weave = sin(q.x.add(q.y)).mul(sin(q.z.sub(q.y)));
  const seen = saturate(float(1).sub(length(fwidth(q)).mul(0.3)));            // gone where a thread is under a pixel
  const cloth = mx_noise_float(positionLocal.mul(38)).mul(0.07);               // cloth is never one even shade
  const own = attribute('color', 'vec3'), c = vec3(p.color.r, p.color.g, p.color.b).mul(0.75);
  liveNode(p, 'colorNode', own.mul(c).mul(float(0.86).add(weave.mul(seen).mul(0.14)).add(cloth)), own.mul(c));
  p.userData.snTop = true;
  topMade.set(m, p);
  return p;
}
// the roof's part of a piece, as a second group of its triangles (the piece's own numbers are shared, not copied)
function softTop(root, QS_off) {
  if (QS_off) return 0;
  const box = new THREE.Box3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const sides = new THREE.Box3(), front = new THREE.Box3(), rear = new THREE.Box3();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), list = [];
  root.traverse(o => { if (o.isMesh) list.push(o); });
  const local = o => { o.geometry.boundingBox || o.geometry.computeBoundingBox(); return box.copy(o.geometry.boundingBox).applyMatrix4(M.multiplyMatrices(inv, o.matrixWorld)); };
  for (const o of list) {
    const k = filmKind(o.name);
    if (k === 'fs' || k === 'rs') sides.union(local(o)); else if (k === 'ws') front.union(local(o)); else if (k === 'rw') rear.union(local(o));
  }
  if (sides.isEmpty() || front.isEmpty()) return 0;
  const belt = sides.min.y + (sides.max.y - sides.min.y) * 0.12, mid = (front.min.z + front.max.z) / 2, back = rear.isEmpty() ? null : (rear.min.z + rear.max.z) / 2;
  // which way the car faces along z: the roof lies from the windscreen's middle to the rear screen's (or the windows' end)
  const dir = Math.sign(((back ?? (sides.min.z + sides.max.z) / 2) - mid)) || 1, far = back ?? (dir > 0 ? sides.max.z : sides.min.z);
  const z0 = Math.min(mid, far), z1 = Math.max(mid, far);
  let done = 0;
  for (const o of list) {
    if (Array.isArray(o.material) || o.name.includes('@') || o.geometry.groups.length || !o.geometry.index) continue;
    const m = o.material;
    if (!m || m.name !== 'other' || m.transparent || m.alphaTest > 0 || m.userData.snGlass || m.userData.snLamp) continue;
    let g2 = topGeo.get(o.geometry);
    if (g2 === undefined) {
      const g = o.geometry, P = g.attributes.position, I = g.index, n = I.count / 3, roof = [], rest = [];
      M.multiplyMatrices(inv, o.matrixWorld);
      let area = 0;
      for (let t = 0; t < n; t++) {
        const i = I.getX(t * 3), j = I.getX(t * 3 + 1), k = I.getX(t * 3 + 2);
        a.fromBufferAttribute(P, i).applyMatrix4(M); b.fromBufferAttribute(P, j).applyMatrix4(M); c.fromBufferAttribute(P, k).applyMatrix4(M);
        const y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
        if (y > belt && z > z0 && z < z1) { roof.push(i, j, k); area += v.subVectors(b, a).cross(c.sub(a)).length() / 2; } else rest.push(i, j, k);
      }
      // a real roof skin is a couple of square metres (both faces count); seals and pillar trim alone are far less
      g2 = null;
      if (area > 1.2 && roof.length) {
        g2 = new THREE.BufferGeometry();
        for (const [k, at] of Object.entries(g.attributes)) g2.setAttribute(k, at);
        g2.setIndex(rest.concat(roof));
        g2.addGroup(0, rest.length, 0); g2.addGroup(rest.length, roof.length, 1);
        g2.boundingBox = g.boundingBox; g2.boundingSphere = g.boundingSphere;
        g2.userData.snArea = area;
      }
      topGeo.set(o.geometry, g2);
    }
    if (!g2) continue;
    o.geometry = g2;
    o.material = [m, canvasOf(m)];
    done++;
  }
  return done;
}
// TYRES ARE BLACK. A tyre comes as a plain white rough material (its colour is not in the file), so it is given one here
const rubberMade = new WeakMap();
function rubberOf(m, o, wheelRad) {
  if (m.map || m.metalness > 0.2 || m.roughness < 0.7 || m.vertexColors || m.color.r + m.color.g + m.color.b < 2.4) return m;
  if (o.geometry.boundingSphere.radius < wheelRad * 0.97) return m;
  if (rubberMade.has(m)) return rubberMade.get(m);
  const p = m.clone();
  p.color.set(0x262628); p.roughness = 0.82; p.envMapIntensity = 0.8;
  rubberMade.set(m, p);
  return p;
}

// A GRILLE WITH DEPTH. The honeycomb mesh in a grille or vent comes as a flat sheet with only a relief picture (a normal
// map tiled many times; the holes are not in the file), so it was drawn as a flat grey sheet with a faint pattern. In
// the game you look through the holes into the dark behind. Here the relief itself says where the wire is (it is tilted
// there, and flat in a hole): wire is glossy black plastic that catches the lamps, a hole is black and mirrors nothing.
// Far away, where the pattern is smaller than a pixel, it fades to an even dark mesh instead of flickering
const meshMade = new WeakMap();
function meshOf(m) {
  if (meshMade.has(m)) return meshMade.get(m);
  const p = new THREE.MeshPhysicalNodeMaterial(), t = m.normalMap, rep = new THREE.Vector2(Math.abs(t.repeat.x) || 1, Math.abs(t.repeat.y) || 1);
  Object.assign(p, {name: m.name, side: m.side, vertexColors: m.vertexColors, normalMap: t, alphaTest: m.alphaTest, metalness: 0, roughness: 0.45, envMapIntensity: 1});
  p.color.copy(m.color); p.normalScale.copy(m.normalScale).multiplyScalar(1.6);
  Object.assign(p.userData, m.userData);
  const tuv = uv().mul(vec2(t.repeat.x, t.repeat.y)).add(vec2(t.offset.x, t.offset.y));   // the picture's own tiling (a look-up with our own place in it does not get it applied)
  const tilt = (x, y) => length(texture(t, tuv.add(vec2(x, y))).xy.sub(0.5));
  const near = smoothstep(0.03, 0.09, max(max(tilt(0, 0), max(tilt(0.022, 0), tilt(-0.022, 0))), max(tilt(0, 0.022), tilt(0, -0.022))));
  const wire = mix(near, float(0.4), smoothstep(0.1, 0.4, length(fwidth(uv().mul(vec2(rep.x, rep.y))))));
  // (the path tracer has no pixel sizes to fade by, and can't read materialColor: it gets the plain pattern)
  const col = w => uniform(p.color).mul(mix(float(0.015), float(1.25), w)), ro = w => mix(float(1), float(0.45), w);
  liveNode(p, 'colorNode', col(wire), col(near));
  liveNode(p, 'roughnessNode', ro(wire), ro(near));
  liveNode(p, 'specularIntensityNode', wire, near);
  meshMade.set(m, p);
  return p;
}

// LACQUERED TRIM. A body panel comes in two parts: the part that takes the colour you pick ("#paint") and the rest of
// the same panel (the black rear half, roof, bumper inserts, sills, wing), made with the same game material. That rest
// came through as plain plastic of middling roughness with no lacquer, duller than the glossy paint beside it.
// It gets the paint's clear coat: black that mirrors the room. Pieces that are not part of a painted panel (the cabin)
// are left as they are
const trimMade = new WeakMap();
function trimOf(m) {
  if (trimMade.has(m)) return trimMade.get(m);
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  // satin, and darker than the file says: as a full-gloss mirror a splitter or a lip facing a lamp would turn pale; the
  // real pieces are near-black with a soft sheen
  Object.assign(p, {roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 1});
  p.color.multiplyScalar(0.3);
  trimMade.set(m, p);
  return p;
}
// THE CABIN. Seats, dash, door cards and their bright trim come as one plain material: a flat colour per vertex, no
// picture, no relief, middling roughness. Lit from inside (the Interior view) it needs more detail. Here the
// dark pieces get a fine leather grain (relief and uneven gloss, fading where a grain is under a pixel) and a soft
// sheen at grazing angles; the bright neutral pieces (the silver outlines round vents, handles and the console)
// become brushed aluminium that mirrors the room instead of flat white paint
const cabinMade = new WeakMap();
function cabinOf(m) {
  if (cabinMade.has(m)) return cabinMade.get(m);
  const p = new THREE.MeshPhysicalNodeMaterial();
  Object.assign(p, {name: m.name, side: m.side, vertexColors: false, envMapIntensity: 1, sheen: 0.15, sheenRoughness: 0.5});
  p.sheenColor.set(0x8c8c94);
  const vc = attribute('color', 'vec3'), lum = dot(vc, vec3(0.299, 0.587, 0.114));
  const metal = smoothstep(0.34, 0.5, lum);
  p.colorNode = vec3(m.color.r, m.color.g, m.color.b).mul(vc).mul(mix(float(1.15), float(0.9), metal)).add(float(0.006));
  p.metalnessNode = metal.mul(0.92);
  const q = positionWorld.mul(760);
  // right up against the eye a grain is many pixels wide and reads as blocks: there it fades to an even surface
  const far = smoothstep(0.15, 0.45, length(positionWorld.sub(cameraPosition)));
  p.roughnessNode = mix(float(0.6).add(mx_cell_noise_float(q.mul(0.45)).mul(0.16).mul(far)), float(0.3), metal);
  const jitter = vec3(mx_cell_noise_float(q), mx_cell_noise_float(q.add(17.31)), mx_cell_noise_float(q.add(41.77))).sub(0.5).mul(2);
  const seen = saturate(float(1).sub(length(fwidth(q)).mul(1.1)));
  // the piece's own relief picture (seams, stitching, vents), drawn stronger: under the cabin lamp it is what gives
  // the cabin its detail. A piece without one gets the grain as relief instead
  if (m.normalMap) { p.normalMap = m.normalMap; p.normalScale.copy(m.normalScale).multiplyScalar(1.7); }
  else liveNode(p, 'normalNode', normalize(normalView.add(jitter.mul(0.13).mul(seen).mul(far).mul(float(1).sub(metal)))), null);
  cabinMade.set(m, p);
  return p;
}
const shaderOf = m => (/_([0-9a-f]{8})(#|$)/i.exec(m?.name || '') || [])[1];

// THE FUEL FLAP. A high-quality car's fuel flap is its own small
// piece of the body shell in the files' plain trim material ('other'), with no paint zone of its own. On a real car it
// is a body panel in the body's paint. Found
// by its shape: one small, flat, squat patch on the side of the car (100 to 900 cm2, at most 45 cm long), flush with painted metal; it
// takes the paint beside it (the material, and in the editor's look each vertex takes the look of the nearest painted
// vertex: zone colour, finish, livery). ?flap=0: off
function flaps(root) {
  if (QS.get('flap') === '0') return 0;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3();
  const paints = [];
  root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && isPaint(o.material) && o.geometry.attributes.position) paints.push(o); });
  if (!paints.length) return 0;
  const pts = o => {   // a mesh's vertices in the car's own space
    M.multiplyMatrices(inv, o.matrixWorld);
    const P = o.geometry.attributes.position, out = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    return out;
  };
  let made = 0, paintPts = null;
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || o.userData.snFlap) return;
    const m = o.material, n = (o.name || '').toLowerCase();
    if (!m || isPaint(m) || m.transparent || m.alphaTest || (m.metalness ?? 0) > 0.5 || m.userData?.snLamp) return;
    if (!/bodyshell|petrol|fuel|filler|gas_?cap/.test(n) || /glass|light|lamp|window|badge|grille|plate/.test(n)) return;
    const g = o.geometry, P = g.attributes.position;
    if (!P || P.count > 600) return;
    const X = pts(o), I = g.index ? g.index.array : null, tris = I ? I.length / 3 : P.count / 3;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), N = new THREE.Vector3(), box = new THREE.Box3();
    let area = 0;
    for (let t = 0; t < tris; t++) {
      const k = [0, 1, 2].map(j => (I ? I[t * 3 + j] : t * 3 + j) * 3);
      a.fromArray(X, k[0]); b.fromArray(X, k[1]); c.fromArray(X, k[2]);
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
      const cr = b.clone().sub(a).cross(c.clone().sub(a));
      area += cr.length() / 2; N.add(cr);
    }
    const sz = box.getSize(new THREE.Vector3()), dims = [sz.y, sz.z].sort((p, q) => p - q);
    N.normalize();
    // sizes from a survey of all 184 HQ cars: Animus/Greta/Toros/Willard flaps sit in a wider tilted patch up to 0.46 m x 0.15 m deep
    if (area < 0.01 || area > 0.09 || Math.abs(N.x) < 0.6 || sz.x > 0.16 || dims[0] < 0.05 || dims[1] > 0.47 || dims[1] / dims[0] > 3) return;
    // flush with the paint: its rim lies within a couple of centimetres of painted metal (the body has a hole where it sits)
    paintPts ||= paints.map(p => ({o: p, X: pts(p)}));
    let best = null, bd = Infinity;
    for (const p of paintPts) for (let i = 0; i < p.X.length; i += 3) {
      if (p.X[i] < box.min.x - 0.05 || p.X[i] > box.max.x + 0.05 || p.X[i + 1] < box.min.y - 0.05 || p.X[i + 1] > box.max.y + 0.05 || p.X[i + 2] < box.min.z - 0.05 || p.X[i + 2] > box.max.z + 0.05) continue;
      for (let j = 0; j < X.length; j += 3) {
        const d = (p.X[i] - X[j]) ** 2 + (p.X[i + 1] - X[j + 1]) ** 2 + (p.X[i + 2] - X[j + 2]) ** 2;
        if (d < bd) { bd = d; best = p; }
      }
    }
    if (!best || bd > 0.025 ** 2) return;
    // each vertex takes the look of the nearest painted vertex (the paint's colour, finish and livery live on the vertices)
    const src = best.o.geometry, keys = ['color', 'mmFin', 'mmDec', 'mmUv', 'mmFx', 'mmSpec'].filter(k => src.attributes[k]);
    if (keys.length) {
      const near = new Int32Array(P.count);
      for (let i = 0; i < P.count; i++) {
        let bi = 0, bdi = Infinity;
        for (let j = 0; j < best.X.length; j += 3) { const d = (best.X[j] - X[i * 3]) ** 2 + (best.X[j + 1] - X[i * 3 + 1]) ** 2 + (best.X[j + 2] - X[i * 3 + 2]) ** 2; if (d < bdi) { bdi = d; bi = j / 3; } }
        near[i] = bi;
      }
      const geo = g.clone();   // the editor's pieces are kept between cars: this one changes only here
      // written into the copy's own lists (the look's lists are woven into one: see studio-direct.js packLook)
      for (const k of keys) {
        const S = src.attributes[k];
        let out = geo.attributes[k];
        if (!out || out.itemSize !== S.itemSize) { out = new THREE.BufferAttribute(new Float32Array(P.count * S.itemSize), S.itemSize); geo.setAttribute(k, out); }
        for (let i = 0; i < P.count; i++) for (let cpt = 0; cpt < S.itemSize; cpt++) out.setComponent(i, cpt, S.getComponent(near[i], cpt));
        if (out.isInterleavedBufferAttribute) out.data.needsUpdate = true; else out.needsUpdate = true;
      }
      o.geometry = geo;
    }
    o.material = best.o.material;
    o.userData.snFlap = true;
    made++;
  });
  return made;
}

// shadows on every mesh, lamps bright enough to glow, glass that doesn't hide what's behind it; each mesh keeps its
// own materials (userData.snOrig) so a finish can be swapped and "As made" brings them back
function prepModel(root) {
  let paints = 0, wheelRad = 0;
  // a window pane or a lamp's lens? By the piece's name where it has one (windscreen, window_lf…), else by where it is:
  // the panes are the wide see-through pieces high up on the car, the lenses sit lower
  const all = new THREE.Box3().setFromObject(root), H = all.max.y - all.min.y, W = all.max.x - all.min.x, L = all.max.z - all.min.z, pb = new THREE.Box3();
  const pane = o => {
    const n = (o.name || '').toLowerCase();
    if (/window|windscreen|windshield|screen_[fr]/.test(n)) return true;
    if (/light|lamp|indicator|mirror/.test(n)) return false;
    pb.setFromObject(o);
    return (pb.min.y + pb.max.y) / 2 - all.min.y > H * 0.7 && (pb.max.x - pb.min.x > W * 0.5 || pb.max.z - pb.min.z > L * 0.22);
  };
  // in front of the seats, and no bigger than a dashboard's display
  const onDash = o => {
    pb.setFromObject(o);
    const x = (pb.min.x + pb.max.x - all.min.x - all.max.x) / 2, y = (pb.min.y + pb.max.y) / 2 - all.min.y, z = (pb.min.z + pb.max.z - all.min.z - all.max.z) / 2;
    return Math.abs(x) < W * 0.4 && z < 0 && z > L * -0.26 && y > H * 0.35 && y < H * 0.95 && Math.max(pb.max.x - pb.min.x, pb.max.z - pb.min.z) < W * 0.4;
  };
  // the biggest piece of a wheel is its tyre
  root.traverse(o => { if (o.isMesh && /wheel_[lr][fmr]/i.test(o.name + ' ' + (o.parent?.name || ''))) { o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); wheelRad = Math.max(wheelRad, o.geometry.boundingSphere.radius); } });
  root.userData.snSoftTop = softTop(root, QS.get('top') === '0');
  root.userData.snFlaps = flaps(root);
  const lacquer = new Set();   // the game materials the paint is made with
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (isPaint(m) && shaderOf(m)) lacquer.add(shaderOf(m)); });
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    // which way a bump leans: nine pieces in ten of a car say nothing about it and it is worked out from the picture's own
    // place on them. A few files do say it, and some of those say it the wrong way round (dents where there are bumps), so
    // it is worked out for every piece alike. ?tangents=file: as the file says
    if (o.geometry?.attributes?.tangent && QS.get('tangents') !== 'file') o.geometry.deleteAttribute('tangent');
    const list = [].concat(o.material), kind = lampKind(o), lens = !!kind && /_glass/i.test(o.name || '');
    for (let i = 0; i < list.length; i++) {
      let m = list[i];
      if (!m) continue;
      // a lamp's glass gets a material of its own on each mesh, so the front ones can light up white and the rear ones red
      if (m.userData.snTop) continue;
      if (m.userData.mmPr) { m = list[i] = printOf(m); m.userData.snIsPrint = true; o.castShadow = false; o.material = Array.isArray(o.material) ? list : m; }
      if (hasLook(o, m)) root.userData.snLook = true;
      if (m.userData.snLamp) o.userData.snLamps = true;
      else if (!kind && isLamp(m) && bare(m.map) && bare(m.emissiveMap) && !m.transparent && m.color.r + m.color.g + m.color.b > 2.4 && onDash(o) && QS.get('dash') !== '0') { m = list[i] = dashOf(m); o.material = Array.isArray(o.material) ? list : m; }
      else if (/headlightcase/i.test(o.name || '') && m.map && !m.transparent && (m.metalness ?? 0) < 0.2 && QS.get('blade') !== '0' && flatPic(m.map)) { m = list[i] = lampOf(m, 'head', false, true); o.userData.snLamps = true; }
      else if (kind !== 'none' && (m.emissive || kind) && (isLamp(m) || (kind && (lens || glows(m))))) { m = list[i] = lampOf(m, kind, lens); o.userData.snLamps = true; }
      else if (!kind && m.map && !m.transparent && !m.alphaTest && !isLamp(m) && !isPaint(m) && /^other$/i.test(m.name || '') && m.color.r + m.color.g + m.color.b > 2.7 && /bumper|trim|strip|chrome|moulding/i.test(o.name || '') && flatPic(m.map) && QS.get('strip') !== '0') m = list[i] = stripOf(m);
      else if (kind === 'none' && !lens && /reversinglight|foglight/i.test(o.name || '') && !m.transparent && !m.alphaTest && !m.map && !isLamp(m) && (m.metalness ?? 0) < 0.2 && m.color.r + m.color.g + m.color.b < 2.4 && QS.get('reflector') !== '0') m = list[i] = reflectorOf(m);
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) m.emissiveIntensity = kind || /light|lamp|indicator|reflect|neon/i.test(o.name || '') ? Math.max(m.emissiveIntensity || 1, 3) : Math.min(m.emissiveIntensity || 1, 1.2);
      if (isPaint(m)) paints++;
      else if (m.alphaTest > 0 && !m.map && m.normalMap && !m.userData.snLamp && m.isMeshStandardMaterial && !m.isNodeMaterial && QS.get('mesh') !== '0') { m = list[i] = meshOf(m); o.material = Array.isArray(o.material) ? list : m; }
      else if (/headlight|taillight|tail_light|drlight|brakelight/i.test(o.name || '') && !m.transparent && !m.alphaTest && !m.map && !m.userData.snLamp && m.metalness < 0.2 && m.isMeshStandardMaterial && !m.isNodeMaterial && QS.get('bucket') !== '0') m = list[i] = bucketOf(m);
      // (a tinted pane comes over with more cover than 0.5: by its name it is still a window)
      else if (m.transparent && (m.opacity <= 0.5 || /^(ws|fs|rs|rw)$/.test(filmKind(o.name) || '') || (filmKind(o.name) && /^(glass|lamp_lens)$/.test(m.name))) && !m.userData.snLamp && !m.userData.snIsPrint) m = list[i] = glassOf(m, pane(o), filmKind(o.name));
      else if (m.transparent && m.opacity < 0.95) { m.depthWrite = false; m.envMapIntensity = 1.3; }
      else if (lacquer.has(shaderOf(m)) && (o.userData.snBeside ?? o.parent?.children.some(c => c.isMesh && [].concat(c.material).some(isPaint))) && !m.transparent && !m.alphaTest && m.metalness < 0.2 && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && QS.get('trim') !== '0') m = list[i] = trimOf(m);
      else if (lacquer.has(shaderOf(m)) && m.vertexColors && o.geometry.attributes.color && !m.map && !m.transparent && !m.alphaTest && m.metalness < 0.2 && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.isNodeMaterial && QS.get('cabin') !== '0') m = list[i] = cabinOf(m);
      else if (wheelRad && /wheel_[lr][fmr]/i.test(o.name + ' ' + (o.parent?.name || ''))) m = list[i] = rubberOf(m, o, wheelRad);
    }
    o.userData.snOrig = list;
    o.material = Array.isArray(o.material) ? list : list[0];
    // glass throws no shadow: the lamp over the car shines through the windscreen onto the seats and the dash
    if (list.some(m => m?.userData.snGlass)) o.castShadow = false;
  });
  filmTints();   // the new glass takes the car's films
  return paints;
}

// where the wheels are: the game's files name them (wheel_lf: left front ...); any other car, from its size
function wheelsOf(root, size) {
  const out = {}, b = new THREE.Box3();
  for (const c of ['lf', 'rf', 'lr', 'rr']) {
    b.makeEmpty();
    root.traverse(o => { if (o.isMesh && new RegExp('wheel_' + c + '(?:geom|[^a-z]|$)', 'i').test(o.name + ' ' + (o.parent?.name || ''))) b.expandByObject(o, true); });
    out[c] = b.isEmpty() ? V3((c[0] === 'l' ? -1 : 1) * size.x * 0.44, Math.min(0.36, size.y * 0.26), (c[1] === 'f' ? -1 : 1) * size.z * 0.3)
      : b.getCenter(V3());
  }
  return out;
}

// a new model is shown a few pieces at a time: the first drawing of a piece is the slow part (its shaders are made
// then), and a car is hundreds of pieces. All at once would hold the page for a long time
// A FEW PIECES AT A TIME, so a car whose looks are new to this page builds them over many frames instead of one long
// stall. A car whose looks were all made before (one seen this visit) draws its frames quickly: the steps then grow,
// so it is all there in a few frames. ?reveal=old
async function reveal(root) {
  const list = [];
  root.traverse(o => { if (o.isMesh && o.visible) { o.visible = false; list.push(o); } });
  let step = Math.max(6, Math.ceil(list.length / 40)), base = 40;
  const hold = QS.get('hold') === '1', grow = QS.get('reveal') !== 'old';
  // how long a frame takes here with nothing new in it: a frame no slower than that built nothing new
  if (grow && !hold) { const t = performance.now(); poke(2); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); base = Math.max(20, (performance.now() - t) * 1.5 + 8); }
  for (let i = 0; i < list.length;) {
    for (const o of list.slice(i, i + step)) o.visible = true;
    i += step;
    msg('Building the model… ' + Math.round(Math.min(1, i / list.length) * 100) + '%');
    if (!hold) {
      const t = performance.now();
      poke(4); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      if (grow && performance.now() - t < base) step *= 3;          // that frame was quick: nothing new was built
    }
  }
  return list.length;
}

async function showModel(buffer, kind, label) {
  const t0 = performance.now();
  msg('Loading the model…');
  const gltf = await readModel(buffer);
  return placeModel(buffer, gltf, kind, label, performance.now()-t0);
}
function readModel(buffer) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.parseAsync(buffer, './');
}
async function placeModel(buffer, gltf, kind, label, elapsed) {
  if (kind === 'car') S.carGlb = buffer;
  await stand(gltf.scene, kind, label, {how: `${(buffer.byteLength / 1048576).toFixed(0)} MB file, read ${(elapsed / 1000).toFixed(1)} s`});
}

// a model's materials and, for one read from a file, its vertex lists are let go (one taken from the editor shares its
// lists and pictures with the next one taken: tidy() lets go of those nobody uses)
function drop(m) {
  if (!m) return;
  subjects.remove(m.root);
  m.root.traverse(o => {
    if (!o.isMesh) return;
    if (!m.used) o.geometry.dispose();
    for (const x of new Set([].concat(o.material, o.userData.snOrig || []))) {
      x?.dispose?.();
      const fins = x && made.get(x);           // the finishes kept for a paint go with it
      if (fins) { for (const k in fins) fins[k].dispose(); made.delete(x); }
    }
  });
}

// A NEW MODEL'S SHADERS ARE MADE ALL AT ONCE, SIDE BY SIDE, before it is shown. Drawn piece by piece, each new shader
// holds the page while the graphics driver makes it, one after the other (a car is ~100 of them). three.js's
// compileAsync hands them all to the driver, which makes them on several threads
// (WebGL: KHR_parallel_shader_compile; WebGPU: createRenderPipelineAsync), and the page keeps drawing meanwhile. It is
// done for each picture the effects draw the scene into, with that picture's own outputs, so the shaders made are the
// ones the frame will ask for. ?precompile=0: off
const PRECOMPILE_MS = 8000;
// SHADERS BUILT SIDE BY SIDE (WebGPU). three.js makes a piece's shader program the first time the piece is drawn, and
// waits for it. On a Windows PC (Direct3D) the browser then compiles them one after another on one thread while the page
// waits. Asked for without waiting, the browser compiles them
// on the processor's other cores, side by side. So a new model is drawn once, off screen, with every program asked for
// that way; the view keeps the picture it last showed (nothing is drawn on it meanwhile) until the last one is ready, and
// then the model is drawn from a clean start (the edge smoothing starts over, the shadow is drawn again): the same
// picture, sooner. No program new to the page (a paint change, a car seen before): nothing waits. ?async=0: off
const ASYNC_MS = 60000;
const pipes = {got: null, mine: null, quads: false, wait: 0, done: Promise.resolve(), resize: false};
function asyncPipes() {
  const be = renderer?.backend;
  if (!be?.isWebGPUBackend || QS.get('async') === '0' || S.photo || S.exporting) return false;
  if (!be._snAsync) {
    const orig = be.createRenderPipeline.bind(be);
    // only the new model's own pieces: anything else drawn once (a light map made, a full-screen step) must not be skipped
    // ... or, while a whole scene is built, the effects' own full-screen steps too (drawn again every frame, so the one
    // thrown away here leaves nothing behind). ?asyncfx=0: not those
    // (not the last step onto the view: drawn here into a picture of another kind, its program would not be the view's)
    const ours = ro => pipes.mine?.has(ro.object) || (pipes.quads && ro.object?.isQuadMesh && ro.object !== pipeline?._quadMesh);
    be.createRenderPipeline = (ro, promises) => orig(ro, promises || (pipes.got && ours(ro) ? pipes.got : null));
    be._snAsync = true;
  }
  return true;
}
function restartAA() { for (const x of S.fxChain || []) if (x?.isTRAANode || x?.isTAAUNode) x._historyRenderTarget?.setSize(1, 1); }
let offscreen = null;
let builtMats = new WeakSet();
// until no model is being built or stood up
async function settled() { while (pipes.wait || S.standing) await (pipes.wait ? pipes.done : new Promise(r => setTimeout(r, 30))); }
async function buildAlongside(root, say0 = 'Building the model…') {
  const list = [], t0 = performance.now(), culled = [];
  // a model made only of materials drawn before (a paint change, a part swapped back): nothing new to ask for, no extra
  // drawing. Whatever is new after all (a new kind of piece) is made the ordinary way, at the next frame
  if (root !== scene) {
    let fresh = false;
    root.traverseVisible(x => { if (x.isMesh) for (const m of [].concat(x.material)) if (m && !builtMats.has(m)) fresh = true; });
    if (!fresh) return 0;               // (a hidden piece is not looked at: shown later, it is made the ordinary way)
  }
  // a whole scene drawn: the room's lamps may have changed, so what was built before (a car kept, a finish kept) is not
  // taken as built any more: it is checked again when it is next shown (built side by side if it needs anything new)
  if (root === scene) builtMats = new WeakSet();
  // every piece is drawn this once, also the ones out of the view (their programs would be made one by one later)
  const mine = new WeakSet();
  root.traverse(x => { mine.add(x); if (x.isMesh && x.frustumCulled) { x.frustumCulled = false; culled.push(x); } });
  pipes.got = list; pipes.mine = mine; pipes.quads = root === scene && QS.get('asyncfx') !== '0';
  const rt = renderer.getRenderTarget();
  offscreen ||= new THREE.RenderTarget(4, 4);
  renderer.setRenderTarget(offscreen);                // not on the view: it keeps showing the last picture
  // three.js draws each effect (the scene itself included) once per frame of its own count: called after the view was
  // drawn in this same frame (the view turning, a fly, a click while it settles) nothing but the last step would be
  // drawn, and no program asked for. So this drawing counts as a frame of its own
  const nf = renderer._nodes?.nodeFrame;
  if (nf) nf.frameId++;
  // only what was really drawn counts as built (a hidden car, the Before one, was not)
  try { draw(); root.traverseVisible(x => { if (x.isMesh) for (const m of [].concat(x.material)) if (m) builtMats.add(m); }); }
  catch (e) { console.warn('Vice Studio: drawing on as before:', e); }
  finally { renderer.setRenderTarget(rt); pipes.got = pipes.mine = null; pipes.quads = false; for (const x of culled) x.frustumCulled = true; }
  if (!list.length) return 0;
  let done = 0, over = false, freed;
  const n = list.length, say = () => { if (!over && say0) msg(say0 + ' ' + Math.round(done / n * 100) + '%'); };
  // a piece ready only after the wait gave up: its shadow and a clean edge smoothing all the same
  const late = () => { if (over) { shadowSum = NaN; restartAA(); poke(); } };
  pipes.wait++;
  const was = pipes.done;
  pipes.done = Promise.all([was, new Promise(r => { freed = r; })]).then(() => {});
  // the browser hands back a finished program only when the page next talks to the graphics card: with no frames drawn
  // meanwhile that could wait a long while, so an empty message is sent every few ms (?tick=0: not)
  const dev = renderer.backend?.device, tick = dev && QS.get('tick') !== '0' ? setInterval(() => { try { dev.queue.submit([]); } catch { /* lost: the frame loop says so */ } }, 4) : 0;
  try {
    say();
    let timer;
    await Promise.race([Promise.all(list.map(p => p.then(() => { done++; say(); late(); }, () => { done++; }))),
      new Promise(r => { timer = setTimeout(r, ASYNC_MS); })]);
    clearTimeout(timer);
    if (done < n) { S.slowBuild = true; console.warn('Vice Studio: still building', n - done, 'shader programs, drawing on'); }
  } finally {
    clearInterval(tick);
    over = true;
    pipes.wait--;
    // a clean start: the edge smoothing forgets the frames drawn while programs were missing, the shadow is drawn again
    restartAA();
    shadowSum = NaN;
    if (!pipes.wait && pipes.resize) { pipes.resize = false; resize(); }   // the window changed size meanwhile
    S.slow = 0; S.count = 0; S.last = performance.now();               // the pause is not a slow computer
    poke();
    freed();
  }
  console.info('Vice Studio:', n, 'shader programs built side by side in', Math.round(performance.now() - t0), 'ms', say0 || '');
  return n;
}
async function precompile(root) {
  // WebGL only (?precompile=1 tries it on WebGPU): WebGPU has its own way above. And never longer than PRECOMPILE_MS:
  // drawing waits while it runs
  if (QS.get('precompile') === '0' || !renderer?.compileAsync) return;
  if (renderer.backend?.isWebGPUBackend && QS.get('precompile') !== '1') return;
  const t = performance.now(), passes = (S.fxChain || []).filter(x => x?.isPassNode && x.scene === scene);
  const was = {rt: renderer.getRenderTarget(), mrt: renderer.getMRT(), tr: renderer.transparent, op: renderer.opaque};
  // the floor's mirror draws the scene once more, into a picture of its own with no extra outputs
  const mirror = stage.floor?.visible && !PHONE ? [{renderTarget: precompile.rt ||= new THREE.RenderTarget(4, 4, {type: THREE.HalfFloatType}), _mrt: null, transparent: true, opaque: true}] : [];
  S.compiling = true;
  try {
    for (const p of [...(passes.length ? passes : [null]), ...mirror]) {
      if (p) { renderer.setRenderTarget(p.renderTarget); renderer.setMRT(p._mrt ?? null); renderer.transparent = p.transparent; renderer.opaque = p.opaque; }
      const done = await Promise.race([
        renderer.compileAsync(root, camera, scene, e => S.compiling && msg('Getting the model ready… ' + Math.round(e.loaded / Math.max(1, e.total) * 100) + '%')).then(() => true),
        new Promise(r => setTimeout(() => r(false), PRECOMPILE_MS))]);
      if (!done) { console.warn('Vice Studio: shader warm-up took too long, drawing on'); break; }
      renderer.setRenderTarget(was.rt); renderer.setMRT(was.mrt); renderer.transparent = was.tr; renderer.opaque = was.op;
    }
  } catch (e) { console.warn('Vice Studio: shaders made one by one instead:', e); }
  finally { renderer.setRenderTarget(was.rt); renderer.setMRT(was.mrt); renderer.transparent = was.tr; renderer.opaque = was.op; S.compiling = false; msg(''); poke(); }
  console.info('Vice Studio: shaders ready in', Math.round(performance.now() - t), 'ms for', (passes.length || 1) + mirror.length, 'pictures');
}

// models waiting to be let go: off the stage, materials kept until the next model has been drawn twice (its programs are
// made by then, sharing the old ones'). ?reuse=0 lets go at once
const dropping = [];
// THE LAST FEW CARS are kept, by what they look like (studio-direct.js lookKey), instead of let go: a car picked again,
// an Undo or a Before and after brings one back at once. At most KEEP_CARS; the oldest is let go. ?keepcars=0: off
const KEEP_CARS = Math.max(0, Math.min(6, +(QS.get('keepcars') ?? (PHONE ? 0 : 3)) || 0)), carsKept = new Map();
function retire(m) {
  if (!m) return;
  if (!KEEP_CARS || !m.key) { dropLater(m); return; }
  subjects.remove(m.root);
  carsKept.delete(m.key); carsKept.set(m.key, m);
  for (const [k, c] of carsKept) { if (carsKept.size <= KEEP_CARS) break; carsKept.delete(k); dropLater(c); }
}
function dropLater(m) {
  if (!m) return;
  subjects.remove(m.root);
  if (QS.get('reuse') === '0') drop(m); else dropping.push(m);
}
async function dropDue() {
  if (!dropping.length) { keepShaders(); return; }
  poke(2);
  for (let i = 0; i < 2; i++) {
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    if (QS.get('hold') === '1') frame(performance.now());          // a test draws its own frames
  }
  keepShaders();
  for (const m of dropping.splice(0)) drop(m);
}

// SHADERS ARE KEPT. three.js lets a shader program go the moment no material uses it, so a car shown before, or one
// made like it, would have all of its ~100 programs made again. Each program the page has made is held once more here,
// the oldest let go past KEEP_SHADERS. ?keep=0: off.
// (three r187's own Pipelines cache, vendored: its fields are checked before use)
const KEEP_SHADERS = +(QS.get('keep') ?? 900), kept = new Map();
function keepShaders() {
  const P = renderer?._pipelines;
  if (!KEEP_SHADERS || !P?.caches || !P._releasePipeline || !P._releaseProgram) return;
  for (const [key, pl] of P.caches) {
    if (pl.isComputePipeline || kept.has(key) || !pl.vertexProgram || !pl.fragmentProgram) continue;
    pl.usedTimes++; pl.vertexProgram.usedTimes++; pl.fragmentProgram.usedTimes++;
    kept.set(key, pl);
  }
  for (const [key, pl] of kept) {
    if (kept.size <= KEEP_SHADERS) break;
    kept.delete(key);
    if (--pl.usedTimes === 0) P._releasePipeline(pl);
    for (const g of [pl.vertexProgram, pl.fragmentProgram]) if (--g.usedTimes === 0) P._releaseProgram(g);
  }
}

// THE MODEL STRAIGHT FROM THE EDITOR (ui/studio-direct.js): no file is written or read. kind: 'car' or 'person'
// the Vice Versa page this one belongs to: the tab that opened it, or (shown inside the Car Editor Studio) the page around it
const EMBED = document.documentElement.dataset.embed || '';
// Only the full car editor gets the editing workspace. Standalone Studio keeps its scene controls.
const STUDIO = document.documentElement.hasAttribute('data-car-editor');
function carWorkspace() {
  $('sn-panel').hidden = true;
  $('sn-panel').inert = true;
  $('sn-ba').title = 'Compare with the original car (B)';
  $('sn-acts').prepend($('sn-babox'));
  // The same dock can close via its button, keyboard or the editor itself.
  new MutationObserver(frameDock).observe($('sn-edit'), {attributes: true, attributeFilter: ['hidden']});
  setInterval(carMatch, 500);
}
// THE CAR ON SHOW IS THE CAR IN THE PANEL. A car picked whose 3D model can't be had (none made yet, or no internet for
// the Save Garage 3D files) would leave the car before it on show while the panel edits the new one. So after a short wait (a
// model may still be on its way) the old car is put away and a line says so; it comes back when the panel goes back to
// it, and the new car is shown as soon as its model arrives (showEdited)
function carMatch() {
  const B = bridgeOf(), name = B?.carName?.() || '';
  if (!S.car || !name || S.exporting) return;
  S.carName ||= name;
  const off = name !== S.carName && !B.state?.()?.busy, now = performance.now();
  if (off && !S.lost) {
    S.lostAt ||= now;
    if (now - S.lostAt < 2500) return;
    S.lost = true;
    S.car.root.visible = false; stage.blob.visible = false;
    if (S.prev) S.prev.root.visible = false;
    mark('no model ' + name);
    msg('No 3D model of the ' + name + ' here yet. Its parts still change and save as usual.');
    poke();
  } else if (!off) {
    S.lostAt = 0;
    if (S.lost && name === S.carName) {
      S.lost = false; msg('');
      S.car.root.visible = S.show !== 'person' && !S.before;
      if (S.prev) S.prev.root.visible = S.show !== 'person' && !!S.before;
      stage.blob.visible = S.show !== 'person';
      poke();
    }
  }
}

// TRAA owns setViewOffset and clears it on every frame. Add the dock shift on top
// of its subpixel jitter, keeping the orbit target and the inverse matrix aligned.
class DockCamera extends THREE.PerspectiveCamera {
  updateProjectionMatrix() {
    super.updateProjectionMatrix();
    if (!this.dockX && !this.dockY) return;
    this.projectionMatrix.elements[8] -= this.dockX;
    this.projectionMatrix.elements[9] -= this.dockY;
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}
const UPRIGHT = matchMedia('(max-width: 760px)');      // a phone held upright (the same width as in studio-next.css)
// WHAT IS SHOWN STANDS IN THE MIDDLE OF WHAT THE PANEL LEAVES FREE: the car editor's panel on the left, Vice Studio's
// own on the right, and on a phone either one over the lower part of the picture. A saved picture and Photo mode have
// the whole window
function frameDock() {
  if (!camera) return;
  const w = innerWidth, h = innerHeight, below = UPRIGHT.matches, whole = !STUDIO && (S.exporting || S.photo);
  if (!w || !h) return;
  const dock = STUDIO && S.shoot ? {right: 0, width: 0, height: 0} : $(STUDIO ? 'sn-edit' : 'sn-panel').getBoundingClientRect();   // taking a picture: the whole window
  const left = !STUDIO || below ? 0 : dock.right, right = STUDIO || below || whole || !dock.width ? 0 : w - dock.left;
  const bottom = below && !whole && dock.height ? h - dock.top : 0;
  const top = !below || whole ? 0 : STUDIO ? 50 : 106;          // the rows of buttons
  const vw = w - left - right, vh = h - bottom - top;
  // on a phone held upright the longest cars fit side to side too; a character is as tall as the room left
  camera.zoom = STUDIO ? Math.max(.1, Math.min(1, vh / h, vw / (h * (below ? 1.65 : 1.45)))) : S.show === 'car' ? Math.min(1, vw / w * 1.12) : vh / h;
  camera.dockX = (left - right) / w;
  camera.dockY = (bottom - top) / h;
  camera.updateProjectionMatrix();
  $('sn-msg').style.left = (left + vw / 2) + 'px';
  $('sn-msg').style.top = (top + vh / 2) + 'px';
  poke();
}
function bridgeOf() {
  try {
    const w = EMBED ? window.parent : window.opener && !window.opener.closed ? window.opener : null;
    return w && w !== window ? w.SGExtras3D?.bridge || null : null;
  } catch { return null; }
}
async function takeLive(kind, o = {}) {
  const B = bridgeOf(), t0 = performance.now();
  if (!B) return false;
  const view = () => (B.view ? B.view(kind) : kind === 'car' ? B.viewer() : null);
  // ON ITS WAY: a car being built, and, when Vice Studio was pressed before the model came, a view with nothing in it or
  // a character who isn't dressed yet. No view at all is given a minute (the page may be drawing it again); a view still
  // loading is waited for as long as it takes (a big car over a slow line), with what its own page says about it
  const coming = v => !!v.vvBusy || (!o.quiet && (kind === 'car' ? !v.vehicle : v.vvReady ? !v.vvReady() : !v.root?.children.length));
  let v = view();
  while (!v || coming(v)) {
    const said = o.quiet ? null : B.says?.(kind), ms = performance.now() - t0;
    if (said?.bad) { S.why = said.text; break; }
    if (ms > (v && !o.quiet ? v.vvBusy ? 9e5 : 180000 : 60000)) break;
    const t = said?.text.replace(/…?$/, '…') || 'The editor is still building the model…';
    if (!o.quiet && $('sn-msg').textContent !== t) msg(t);
    await new Promise(r => setTimeout(r, document.hidden ? 200 : 32));
    v = view();
  }
  if (!v || coming(v)) return false;
  // A CAR SHOWN A MOMENT AGO comes back as it was: no pieces, looks or shade made again
  const key = kind === 'car' && KEEP_CARS ? (() => { try { return lookKey(v); } catch { return ''; } })() : '';
  const again = key && carsKept.get(key);
  if (again) {
    carsKept.delete(key);
    S.print[kind] = fingerprint(v);
    await stand(null, kind, o.label, {again, keep: o.keep, how: `kept from before, ${((performance.now() - t0) / 1000).toFixed(2)} s`});
    return true;
  }
  let got;
  try { got = await take(v); } catch (e) {
    // anything this page can't take over as it is: the slow, sure way (the editor writes a file, this page reads it)
    console.warn('Vice Studio: straight copy not possible, using a file instead:', e);
    if (!B.copy) return false;
    if (!o.quiet) msg('Copying the model from Vice Versa…');
    const glb = await B.copy(kind);
    if (!glb) return false;
    await showModel(new Uint8Array(glb).slice().buffer, kind, o.label);       // made in the other tab: a copy this page's loader knows as its own
    return true;
  }
  S.print[kind] = fingerprint(v);
  await stand(got.root, kind, o.label, {used: got.used, quick: o.quick, keep: o.keep, key,
    how: `straight from the editor, ${got.materials} materials, ${got.fresh} new, taken ${((performance.now() - t0) / 1000).toFixed(2)} s`});
  return true;
}

// a model is stood on the floor, in the middle, and shown (a few pieces at a time, unless quick)
// o.again: a car kept from before (KEEP_CARS), stood again as it was
// a model being stood up: a picture or Photo waits for all of it (shade and light map included), not only its shaders
async function stand(...a) {
  S.standing = (S.standing || 0) + 1;
  try { return await standIn(...a); } finally { S.standing--; }
}
async function standIn(inner, kind, label, o = {}) {
  const t1 = performance.now(), again = o.again || null, photo0 = S.photo;
  // a kept car brought back is built side by side too: the room's lamps may have changed since it was last drawn
  const side = asyncPipes() && (!again || QS.get('keptside') !== '0');
  const root = again ? again.root : new THREE.Group();
  let size = again?.size;
  if (!again) {
    root.add(inner);
    root.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(root, true), c = box0.getCenter(V3());
    size = box0.getSize(V3());
    inner.position.sub(V3(c.x, box0.min.y, c.z));
    inner.updateMatrix();
    if (kind === 'car' && QS.get('flip') === '1') root.rotation.y = Math.PI;      // a car file that faces +z (the game's face -z)
  }
  kind = kind === 'car' || kind === 'person' ? kind : size.y > Math.max(size.x, size.z) ? 'person' : 'car';
  if (kind === 'car') fitPreviewEnd();         // a car moved by a slider being dragged: back as it was taken (it may be kept)
  const old = S[kind];
  // the old model leaves the stage now but is let go only once the new one is drawn (dropLater): its materials hold
  // the shader programs, and a car shares most of them with the next one. Let go first, every program would be made
  // again
  if (kind === 'car' && S.prev) { subjects.remove(S.prev.root); if (S.prev !== S.orig) dropLater(S.prev); S.prev = null; S.before = false; }
  // the car as it first came in is kept for Before (o.keep), every other one is let go
  if (old && old !== again) { if (o.keep && kind === 'car' && !S.orig) { subjects.remove(old.root); S.orig = old; } else if (old !== S.orig) retire(old); else subjects.remove(old.root); }
  if (again) { S[kind] = again; again.label = label || again.label; }
  else {
    const paints = prepModel(root);
    if (kind === 'car') shadeCar(root);
    root.updateMatrixWorld(true);
    S[kind] = {root, size, paints, label, used: o.used || null, key: o.key || '', wheels: kind === 'car' ? wheelsOf(root, size) : null};
  }
  const paints = S[kind].paints;
  subjects.add(root);
  tidy([S.car?.used, S.person?.used, S.orig?.used, ...[...carsKept.values()].map(c => c.used)]);
  if (kind === 'car') {
    // a car that brings the game's own look opens as the game has it ("As made"), until a finish is picked here
    if (root.userData.snLook && !S.finishPicked && S.finish !== 'file') { S.finish = 'file'; for (const x of document.querySelectorAll('[data-finish]')) x.setAttribute('aria-pressed', String(x.dataset.finish === 'file')); }
    $('sn-paintbox').hidden = !paints && !root.userData.snLook;
    if (paints || root.userData.snLook) applyPaint();
    beams();
    const dirty = S.sweep.dirty;
    sweepPlace();
    if (S.place === 'cove' && !S.sweep.on) S.sweep.dirty = dirty;
    flames(S.car);
    neon(S.car);
  }
  setShow(S.car && S.person ? (S.show === 'both' || old ? S.show : 'both') : kind, false);
  let pieces = 0;
  if (side) { await buildAlongside(root, again ? '' : undefined); root.traverse(x => { if (x.isMesh) pieces++; }); }
  else {
    if (!o.quick && !again) await precompile(root);
    if (o.quick || again) root.traverse(x => { if (x.isMesh) pieces++; }); else pieces = await reveal(root);
  }
  await dropDue();
  // the room's light map is taken again now that the whole car (and its shadow) is there: taken while the car was still
  // being built, it held as much of the car's shadow as had been drawn by then
  if (kind === 'car' && !again && S.place !== 'cove') S.relight = true;
  if (kind === 'car' && S.car?.root === root) bakeCar(S.car);         // once every piece is showing: the shade is made from what is seen
  S[kind].stats = `${pieces} pieces, ${o.how || ''}, built ${((performance.now() - t1) / 1000).toFixed(1)} s`;
  console.info('Vice Studio model:', S[kind].stats);
  $('sn-src').textContent = [S.car && 'Car: ' + (S.car.label || 'loaded'), S.person && 'Character: ' + (S.person.label || 'loaded')].filter(Boolean).join(' · ');
  $('sn-src').title = [S.car?.stats, S.person?.stats].filter(Boolean).join(' | ');
  msg('');
  if (photo0 && S.photo) await photoOff();          // Photo started while this model was being built stays on
}

// the car of the press before this one, read from its file and stood where the car stands (before() then decides whether it shows)
async function loadBefore() {
  const car0 = S.car, v = S.cameIn ? {glb: S.cameIn} : await readKept('carPrev').catch(() => null);
  if (!v?.glb || S.prev) return;
  msg('Loading the car from before…');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(v.glb, './'), root = new THREE.Group();
  root.add(gltf.scene);
  root.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(root, true), c = box0.getCenter(V3());
  gltf.scene.position.sub(V3(c.x, box0.min.y, c.z));
  if (S.car !== car0 || S.prev) { msg(''); return; }      // another car came meanwhile: this one is not its Before
  prepModel(root);
  shadeCar(root);
  subjects.add(root);
  S.prev = {root};
  msg('');
}

// BEFORE AND AFTER: the car as it was, stood in the same spot. One of the two is drawn at a time, so the light, the
// floor's mirror and the view are the same for both. From the editor: the car as it first came in (kept in memory).
// From files: the car of the press before this one
async function before(on) {
  const b = $('sn-ba'), my = S.baSeq = (S.baSeq || 0) + 1;
  S.baWant = !!on;
  if (on && !S.prev) {
    if (S.orig) { S.prev = S.orig; subjects.add(S.prev.root); }
    else {
      // read once however often it is pressed meanwhile; the newest press decides what shows
      S.baBusy = (S.baBusy || 0) + 1; b.setAttribute('aria-pressed', 'true');
      try { await (S.prevLoad ||= loadBefore().finally(() => { S.prevLoad = null; })); }
      catch (e) { console.warn('Vice Studio: the car from before', e); msg(''); }
      finally { S.baBusy--; }
      if (!S.prev) { if (my === S.baSeq) b.setAttribute('aria-pressed', 'false'); return; }
      if (my !== S.baSeq) { if (!S.baWant) S.prev.root.visible = false; return; }
    }
  }
  // the car from before is new shaders (read from its file) or ones made for another room: built side by side
  // (pressed again meanwhile: the newest press decides)
  if (on && S.prev && asyncPipes()) {
    b.setAttribute('aria-pressed', 'true'); S.baBusy = (S.baBusy || 0) + 1;
    S.prev.root.visible = true;
    try { await buildAlongside(S.prev.root, ''); } finally { S.baBusy--; }
    if (my !== S.baSeq) return;
  }
  S.before = !!on && !!S.prev;
  b.setAttribute('aria-pressed', String(S.before));
  b.textContent = S.before ? 'Before (showing)' : 'Before';
  $('sn-kicker').textContent = S.before ? 'BEFORE' : S.show === 'person' ? 'WARDROBE' : S.show === 'both' ? 'TOGETHER' : 'GARAGE';
  if (S.car) S.car.root.visible = S.show !== 'person' && !S.before;
  if (S.prev) S.prev.root.visible = S.show !== 'person' && S.before;
  poke();
}

// THE EDIT PANEL's car: the same car after a pick in the editor, put in place of the one on show. The view, the place
// and the paint finish stay as they are; the car as it first came in is kept for Before.
// Asked after every press: nothing is done unless something on the car really changed (changedLive)
function changedLive(kind = 'car') {
  const B = bridgeOf(), v = B && (B.view ? B.view(kind) : B.viewer());
  if (!v || v.vvBusy) return false;
  try { return fingerprint(v) !== S.print[kind]; } catch { return false; }
}
async function showEdited(glb) {
  const p = camera.position.clone(), t = controls.target.clone(), show = S.show, was = S.before, spin = controls.autoRotate;
  if (glb) {
    S.cameIn ||= S.carGlb;
    await showModel(new Uint8Array(glb).slice().buffer, 'car', 'from Vice Versa, as edited');   // made in the other tab: a copy this page's loader knows as its own
  } else if (!await takeLive('car', {label: 'from Vice Versa, as edited', quick: true, keep: true, quiet: true})) return false;
  if (STUDIO) { S.carName = bridgeOf()?.carName?.() || S.carName; if (S.lost) { S.lost = false; S.lostAt = 0; msg(''); } }
  setShow(show, false);
  S.fly = null;
  camera.position.copy(p); controls.target.copy(t); controls.update();
  $('sn-babox').hidden = !(S.orig || S.cameIn);
  $('sn-ba-note').textContent = 'Shows the car as it was when you opened Vice Studio.';
  if (was) before(false);
  controls.autoRotate = spin; $('sn-spin').checked = spin;            // the turntable goes on turning
  S.slow = 0; S.count = 0; S.last = performance.now();               // the pause of the change is not a slow computer
  poke();
  return true;
}

// who is on show: the car, the character, or the character standing by the car
function setShow(show, fly = true) {
  if (show === 'both' && !(S.car && S.person)) show = S.car ? 'car' : 'person';
  if (show === 'car' && !S.car) show = 'person';
  if (show === 'person' && !S.person) show = 'car';
  S.show = show;
  for (const b of document.querySelectorAll('[data-show]')) {
    b.setAttribute('aria-pressed', String(b.dataset.show === show));
    b.disabled = b.dataset.show === 'both' ? !(S.car && S.person) : !S[b.dataset.show];
  }
  if (S.car) S.car.root.visible = show !== 'person' && !S.before;
  if (S.prev) S.prev.root.visible = show !== 'person' && !!S.before;
  if (S.person) S.person.root.visible = show !== 'car';
  $('sn-standbox').hidden = show !== 'both';
  $('sn-kicker').textContent = show === 'person' ? 'WARDROBE' : show === 'both' ? 'TOGETHER' : 'GARAGE';
  for (const b of document.querySelectorAll('[data-view]')) b.hidden = !(b.dataset.for || 'car').split(' ').includes(show === 'both' ? 'both' : show);
  place();
  dress();
  S.show = show; lampGlass();
  stage.blob.visible = !!S.car && show !== 'person'; catcherOn();
  if (S.car) {
    const z = S.car.size, w = S.car.wheels, F = stage.foot;
    stage.blob.scale.set(z.x + 2, z.z + 2, 1);
    F.half.value.set(z.x / 2, z.z / 2);
    ['lf', 'rf', 'lr', 'rr'].forEach((k, i) => F.wheels[i].value.copy(w?.[k] || V3(0, 0, 99)));
    const r = w ? Math.max(0.2, Math.min(0.6, (w.lf.y + w.lr.y) / 2)) : 0.34;          // a wheel's centre is as high as its radius
    F.tyre.value.set(r * 0.5, r * 0.62);
  }
  fitShadow(); fitView();
  // THE EFFECTS ARE KEPT. A car or a person stood up changes only how far the effects reach (the size of what stands):
  // those few numbers are set on the chain already built, and its old frames are let go. ?fxkeep=0: made again on every
  // car
  if (S.fxChain && S.fxReach && QS.get('fxkeep') !== '0') { S.fxReach(reach()); restartAA(); poke(); }
  else buildPipeline();
  view(show === 'person' ? 'body' : 'hero', fly ? 650 : 0);
  S.home = S.fly ? {p: S.fly.p1.clone(), t: S.fly.t1.clone()} : {p: camera.position.clone(), t: controls.target.clone()};
}
// the wardrobe corner stands only while the character is on show alone; the light map is made again when it comes or goes
function dress() {
  const on = S.show === 'person' && !!S.person;
  if (!stage.wardrobe || stage.wardrobe.visible === on) return;
  stage.wardrobe.visible = on;
  if (PLACES[S.place].garage) lightMap();
}
// the character's place: alone in the middle; with the car, on a ring around it (Stand), turned to the camera (Turn)
function place() {
  const p = S.person;
  if (!p) return;
  if (S.show !== 'both' || !S.car) { p.root.position.set(0, 0, 0); p.root.rotation.y = Math.PI + THREE.MathUtils.degToRad(S.turn); return; }
  const a = THREE.MathUtils.degToRad(S.stand), s = S.car.size, rx = s.x / 2 + 0.55, rz = s.z / 2 + 0.55;
  p.root.position.set(-rx * Math.cos(a), 0, -rz * Math.sin(a));
  const out = Math.atan2(-Math.cos(a) * rz, -Math.sin(a) * rx);      // facing away from the car
  p.root.rotation.y = out + THREE.MathUtils.degToRad(S.turn);
}
function fitView() {
  const big = reach();
  camera.near = Math.max(0.02, big / 200); camera.far = 600;
  if (STUDIO) camera.updateProjectionMatrix(); else frameDock();
  controls.minDistance = Math.max(0.35, big * 0.12);
  const lens = PLACES[S.place].fov || 32;
  if (S.inside) { if (S.out) S.out.fov = lens; } else if (camera.fov !== lens) { camera.fov = lens; camera.updateProjectionMatrix(); }
  controls.maxDistance = S.place === 'cove' ? 8.55 : PLACES[S.place].garage ? 9.5 : big * 6;
}

// ---------- the camera: named views, reached on an arc around the model (never through it)
function viewOf(name) {
  const car = S.show !== 'person' && S.car, per = S.show !== 'car' && S.person, fov = THREE.MathUtils.degToRad(camera.fov), t = Math.tan(fov / 2);
  const fit = (w, h) => Math.max(h / 2 / t, w / 2 / (t * camera.aspect)) * 1.12;
  if (car && /wheel/.test(name)) {
    const w = car.wheels[name === 'wheel-rear' ? 'lr' : 'lf'], side = Math.sign(w.x) || -1, r = Math.max(0.3, w.y);
    return {t: V3(w.x, r * 1.12, w.z), p: V3(w.x + side * r * 6.2, r * 1.15, w.z + (name === 'wheel-rear' ? 1 : -1) * r * 2.8)};
  }
  if (per && (name === 'face' || name === 'portrait' || name === 'body' || !car)) {
    const h = per.size.y, at = per.root.position, f = V3(Math.sin(per.root.rotation.y), 0, Math.cos(per.root.rotation.y));
    const [ty, d] = name === 'face' ? [h * 0.93, Math.max(h * 0.42, fit(0.23, 0))] : name === 'portrait' ? [h * 0.8, Math.max(h * 0.95, fit(0.46, 0))] : [h * 0.53, fit(per.size.x, h * 1.08)];
    const dir = f.clone().applyAxisAngle(V3(0, 1, 0), name === 'body' ? 0.3 : 0.22).setY(name === 'body' ? 0.1 : 0.03).normalize();
    // (whoever stands at ease has their head beside the middle of the body: on a phone's narrow picture half the face was cut off)
    const m = per.root.children[0], k = name === 'face' ? 1 : name === 'portrait' ? 0.6 : 0, head = k && m?.userData.snHead && V3(...m.userData.snHead).applyMatrix4(m.matrixWorld), to = V3(at.x, ty, at.z);
    if (head) to.lerp(V3(head.x, name === 'face' ? head.y + 0.06 : ty, head.z), k);
    return {t: to, p: to.clone().addScaledVector(dir, d)};
  }
  if (!car) return null;
  const s = car.size, extra = per ? 0.9 : 0, ty = s.y * 0.42;
  // ONE PART OF THE CAR, near enough to see it change: the car editor turns to it when it is opened (lookAt)
  const part = /^part-(front|rear|side|roof|engine|sill)$/.exec(name)?.[1];
  if (part) {
    const x = s.x / 2, z = s.z / 2, k = Math.max(0.8, s.x / 1.95);
    const [at, d, far] = {front: [V3(-x * 0.1, s.y * 0.4, -z * 0.8), [-0.6, 0.2, -0.8], 3.3], rear: [V3(-x * 0.1, s.y * 0.46, z * 0.8), [-0.58, 0.24, 0.82], 3.3],
      side: [V3(-x * 0.8, s.y * 0.45, 0), [-1, 0.14, -0.22], 3.9], sill: [V3(-x * 0.8, s.y * 0.22, 0), [-0.86, 0.06, -0.5], 3.6],
      roof: [V3(0, s.y * 0.85, 0), [-0.72, 0.5, -0.62], 4.1], engine: [V3(0, s.y * 0.55, -z * 0.62), [-0.45, 0.72, -0.8], 2.9]}[part];
    return {t: at, p: indoors(at.clone().addScaledVector(V3(...d).normalize(), far * k), at)};
  }
  const dirs = {hero: [-0.93, 0.16, -0.5], side: [-1, 0.1, -0.02], front: [-0.02, 0.14, -1], rear: [-0.78, 0.2, 0.8], top: [-0.3, 1.25, -0.5], low: [-0.9, 0.03, -0.62]};
  // in the neon room the hero view comes from the other front corner: from the usual one a light bar stands in front of the car
  if (S.place === 'cove' && name === 'hero') dirs.hero = [-.94,.123,-1];
  if (S.place === 'workshop') Object.assign(dirs, {hero: [-0.66, 0.2, -0.75], side: [1, 0.09, 0.04], rear: [-0.62, 0.22, 0.78], low: [-0.8, 0.02, -0.62]});
  const dir = V3(...(name === 'hero' && S.place === 'neon' ? [0.7, 0.16, -0.7] : dirs[name] || dirs.hero)).normalize();
  // the car's outline as seen from that side: its length and width turned to the view
  const wide = Math.abs(dir.x) * s.z + Math.abs(dir.z) * s.x + extra, d = fit(wide, s.y * 1.25 + (per ? 0.5 : 0)) + Math.max(s.x, s.z) * 0.32;
  const tgt = V3(per ? -0.35 : 0, per ? Math.max(ty, 0.75) : ty, 0);
  if (STUDIO && !per) { const fd = dockFit(dir, tgt, s); if (fd) return {t: tgt, p: indoors(tgt.clone().addScaledVector(dir, fd), tgt)}; }
  return {t: tgt, p: tgt.clone().addScaledVector(dir, PLACES[S.place].garage ? Math.min(d, 8.6) : d)};
}
// a place with walls keeps the camera inside them: it is brought in along its own line of sight. Only for what fits the
// room; round a truck or a boat the camera may step back through a wall (a wall is not drawn from behind)
const roomy = () => { const B = PLACES[S.place]?.box; return B && reach() < 6.6 ? B : null; };
function indoors(p, t) {
  const B = roomy();
  if (!B) return p;
  const d = p.clone().sub(t);
  let k = 1;
  // an open door in the wall to the right: where the line of sight goes through it the camera may stand outside
  const D = PLACES[S.place].door, u = D && d.x > 0 ? (B.max[0] - t.x) / d.x : 0, z = t.z + d.z * u, y = t.y + d.y * u;
  const room = u ? THREE.MathUtils.clamp(Math.min(z - D.z[0], D.z[1] - z, D.top - y) / 0.6, 0, 1) * D.out : 0;
  ['x', 'y', 'z'].forEach((a, i) => { const lo = B.min[i] + 0.2, hi = B.max[i] - 0.2 + (i ? 0 : room); if (p[a] < lo) k = Math.min(k, (lo - t[a]) / d[a]); if (p[a] > hi) k = Math.min(k, (hi - t[a]) / d[a]); });
  return t.clone().addScaledVector(d, Math.max(0.1, k));
}
// THE CAR EDITOR'S VIEWS FIT THE CAR IN THE SPACE BESIDE THE PANEL, whatever its size. The other views take a
// distance from the car's size and the window's shape, measured to the car's middle: from the front a long car's nose
// is far nearer the lens than its middle, so a long car can be cut off at the edge. Here the camera backs off until the
// eight corners of the car's box, seen through the real lens (the panel's
// shift and the zoom included), sit inside the free space with a margin. Sports cars, sedans, trucks and SUVs alike
const fitCam = new THREE.PerspectiveCamera();
function dockFit(dir, tgt, s) {
  if (!camera?.isPerspectiveCamera || !innerWidth || !innerHeight) return 0;
  const left = (camera.dockX || 0) * 2, low = Math.max(0, camera.dockY || 0) * 2, top = Math.max(0, -(camera.dockY || 0)) * 2;
  const x0 = -1 + left + 0.1, x1 = 0.9, y0 = -1 + low + 0.14, y1 = 1 - top - 0.2;
  if (x1 - x0 < 0.3 || y1 - y0 < 0.3) return 0;
  const corners = [];
  for (const x of [-s.x / 2, s.x / 2]) for (const y of [0, s.y]) for (const z of [-s.z / 2, s.z / 2]) corners.push(V3(x, y, z));
  fitCam.copy(camera);
  fitCam.projectionMatrix.copy(camera.projectionMatrix);
  const fits = d => {
    fitCam.position.copy(tgt).addScaledVector(dir, d);
    fitCam.lookAt(tgt);
    fitCam.updateMatrixWorld(true);
    for (const c of corners) {
      const v = c.clone().applyMatrix4(fitCam.matrixWorldInverse);
      if (v.z > -fitCam.near) return false;
      v.applyMatrix4(fitCam.projectionMatrix);
      if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) return false;
    }
    return true;
  };
  let a = Math.max(s.x, s.z) * 0.6, b = 40;
  if (fits(a)) return a;
  if (!fits(b)) return 0;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (fits(m)) b = m; else a = m; }
  if (controls && b * 1.25 > controls.maxDistance) controls.maxDistance = b * 1.25;
  return b;
}
// THE INTERIOR VIEW: the camera sits between the seats and looks at the dash. A roof light and footwell strips light the cabin
// (no place's light reaches in there), the lens goes wide, and the panes clear up; any other view puts all of it back
// THE LIGHT ABOVE: the lamp over the car (and the roof lamp of the Interior view) can be turned down or up by the
// player (Scene, "Light above"); the choice is kept in this browser
// the roof lamp at 100%. It hangs half a metre from the dash, so little is a lot: brighter than this the cabin washes
// out
const DOME = 1.8;
const topOf = () => { const v = Number(S.top); return Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : 1; };
function topLight() {
  if (stage.key && stage.keyBase != null) stage.key.intensity = stage.keyBase * topOf();
  if (stage.cabDome && S.inside && QS.get('dome') !== '0') stage.cabDome.intensity = DOME * topOf();
  poke();
}
function cabin(on, at) {
  if (!stage.cabin) {
    stage.cabin = new THREE.PointLight(0xfff1e0, 0, 3.2, 1.6);
    // one flat lamp at the eye shows every surface alike. The cabin's shape comes from a roof light that shines down on
    // the console and throws real shadows (wheel, seats, the dash's lip), with two dim coloured strips in the footwells
    const dome = stage.cabDome = new THREE.SpotLight(0xffe2c0, 0, 3, 1.1, 0.8, 1.5);
    // its shadows fall on surfaces an arm's length from the eye, so the shadow map is a large one, softened like the
    // room lamp's
    dome.shadow.mapSize.set(2048, 2048); dome.shadow.camera.near = 0.05; dome.shadow.bias = -0.0008; dome.shadow.normalBias = 0.008;
    dome.shadow.radius = 5; dome.shadow.filterNode = smoothShadow;
    dome.castShadow = true; dome.shadow.autoUpdate = false;
    stage.cabStrips = [new THREE.PointLight(0x19e0ff, 0, 1.4, 2), new THREE.PointLight(0xff2bd0, 0, 1.4, 2)];
    scene.add(stage.cabin, dome, dome.target, ...stage.cabStrips);
  }
  if (at) {
    stage.cabin.position.copy(at);
    stage.cabDome.position.set(0, at.y + 0.08, at.z - 0.37); stage.cabDome.target.position.set(0, at.y - 0.8, at.z - 0.82);
    stage.cabStrips.forEach((l, i) => l.position.set(i ? 0.45 : -0.45, at.y - 0.75, at.z - 0.92));
  }
  if (!!S.inside === on) return;
  S.inside = on;
  if (on) S.out = {near: camera.near, fov: camera.fov, min: controls.minDistance, polar: controls.maxPolarAngle};
  cabinU.value = on ? 1 : 0;
  envDim.value = on && QS.get('cabenv') !== '1' ? 0.5 : 1;
  stage.cabin.intensity = on ? 0.16 : 0;
  stage.cabDome.intensity = on && QS.get('dome') !== '0' ? DOME * topOf() : 0; stage.cabDome.shadow.autoUpdate = on; stage.cabDome.shadow.needsUpdate = on;   // the lamp is always there and always a shadow caster (switching either rebuilds every lit material): only its light and its shadow's redrawing go on and off
  for (const l of stage.cabStrips) l.intensity = on && QS.get('dome') !== '0' ? 0.3 : 0;
  if (on && QS.get('dome') === '0') stage.cabin.intensity = 1.25;
  camera.near = on ? 0.03 : S.out.near; camera.fov = on ? 66 : S.out.fov; camera.updateProjectionMatrix();
  controls.minDistance = on ? 0.05 : S.out.min; controls.maxPolarAngle = on ? Math.PI * 0.8 : S.out.polar;
  poke();
}
function view(name, ms = 650) {
  if (name === 'inside' && S.car && S.show !== 'person') {
    // the game's cars name their steering wheel and seats: the eye goes between the seats, a little above the wheel's
    // height and behind the seat cushions, and looks at the wheel's side of the dash. Any other car: from its size
    const find = re => { let h = null; S.car.root.traverse(x => { if (!h && re.test(x.name)) h = x; }); return h && h.getWorldPosition(V3()); };
    const w = find(/^steeringwheel/i), b = find(/^seat_base_lf/i) || find(/^seat_back_lf/i), s = S.car.size;
    const p = w && b ? V3(0, w.y + 0.2, b.z + 0.3) : V3(0, s.y * 0.72, s.z * 0.02 + 0.2);
    const t = p.clone().add((w ? V3(w.x * 0.35, w.y - 0.06, w.z).sub(p).normalize() : V3(0.17, -0.25, -0.95).normalize()).multiplyScalar(0.35));
    cabin(true, V3(0, p.y + 0.2, p.z + 0.02));   // the lamp sits just behind the eye, so nothing near it burns out
    flyTo(p, t, 0);
    return;
  }
  cabin(false);
  const v = viewOf(name);
  if (v) flyTo(v.p, v.t, ms);
}
// THE CAMERA GOES TO THE PART that is opened in the car editor (studio-part.js shotOf says which view it is), and back to
// where it was once the part is closed. Turned by hand meanwhile, it stays where the player put it
let looked = null;
function lookAt(part) {
  if (S.photo || !S.car) return;
  if (!part) {
    const was = looked; looked = null;
    if (!was || was.hand) return;
    if (was.inside) view('inside'); else { cabin(false); flyTo(was.p, was.t, 650); }
    return;
  }
  const name = shotOf(part);
  if (!name) return;
  if (!looked) {
    looked = {p: (S.fly?.p1 || camera.position).clone(), t: (S.fly?.t1 || controls.target).clone(), inside: !!S.inside, hand: false};
    if (!lookAt.on) { lookAt.on = true; controls.addEventListener('start', () => { if (looked) looked.hand = true; }); }
  }
  looked.hand = false;
  view(name);
}
function flyTo(p1, t1, ms = 650) {
  if (S.photo) return;
  controls.autoRotate = false; $('sn-spin').checked = false;
  if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(p1); controls.target.copy(t1); controls.update(); S.fly = null; poke(); return; }
  const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1 = new THREE.Spherical().setFromVector3(p1.clone().sub(t1));
  let dth = s1.theta - s0.theta;
  dth -= Math.round(dth / (Math.PI * 2)) * Math.PI * 2;                  // the short way round
  S.fly = {t0: performance.now(), ms, s0, s1, dth, a: controls.target.clone(), t1: t1.clone(), p1: p1.clone()};
  poke();
}
function flyStep(now) {
  const F = S.fly;
  if (!F) return;
  const u = Math.min(1, (now - F.t0) / F.ms), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const sp = new THREE.Spherical(F.s0.radius + (F.s1.radius - F.s0.radius) * e, F.s0.phi + (F.s1.phi - F.s0.phi) * e, F.s0.theta + F.dth * e);
  controls.target.lerpVectors(F.a, F.t1, e);
  camera.position.setFromSpherical(sp).add(controls.target);
  if (u >= 1) S.fly = null;
  poke();
}

// ---------- lamps: the sweep light and the car's own
function sweepPlace() {
  const s = S.car?.size || V3(2, 1.4, 4.6), half = s.z / 2 + 1.2;
  stage.sweep.position.set(0, Math.min(3.4, s.y + 1.1), -half + S.sweep.t * half * 2);
  stage.sweep.visible = S.sweep.on;
  S.sweep.dirty = true;
  poke();
}
function sweepStep(now) {
  const W = S.sweep;
  if (W.play) {
    const u = Math.min(1, (now - W.play) / 4200);
    W.t = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);       // nose to tail and back
    $('sn-sweep').value = String(Math.round(W.t * 100));
    if (u >= 1) { W.play = 0; $('sn-sweep-go').setAttribute('aria-pressed', 'false'); }
    sweepPlace();
  }
  if ((W.dirty || S.relight) && S.frames - S.envAt >= LEVELS[S.level].envEvery) { const quick = W.dirty || !!W.play; W.dirty = S.relight = false; lightMap(quick); }
  else if (S.envFull && now > S.envFull && !W.play && !W.dirty) { lightMap(); poke(); }
}
// THE CAR'S FOUR LAMPS ARE MADE ONCE, with the page, and moved to each new car (?beamlamps=new: made anew per car). A
// lamp made anew is a new lamp to three.js: every lit material would have its shaders made again on every car change.
// Kept dark until a car has them (beamsOn): no light added
function beamLamps() {
  if (stage.beamLamps) return stage.beamLamps;
  const L = stage.beamLamps = [];
  for (let i = 0; i < 2; i++) {
    const l = new THREE.SpotLight(0xfff1d6, 0, 11, 0.3, 0.9, 1.5), tail = new THREE.PointLight(0xff1a10, 0, 4, 2);
    l.userData.on = 170; tail.userData.on = 4;
    l.position.set(0, -20, 0); tail.position.set(0, -20, 0);       // out of the way until a car has them (dark anyway)
    stage.beams.add(l, l.target, tail);
    L.push({l, tail});
  }
  return L;
}
function beams() {
  const g = stage.beams, car = S.car, keep = QS.get('beamlamps') !== 'new' ? beamLamps() : null;
  const kept = new Set(keep ? keep.flatMap(x => [x.l, x.l.target, x.tail]) : []);
  for (const o of [...g.children]) { if (kept.has(o)) continue; o.geometry?.dispose(); o.material?.dispose(); g.remove(o); }
  if (!car) return;
  const s = car.size, y = Math.min(0.72, s.y * 0.46);
  let glass = 0;
  car.root.traverse(o => { if (o.userData.snLamps) glass++; });
  for (const side of [-1, 1]) {
    // THE BEAM. A narrow lamp aimed at the floor a few metres ahead: it leaves a pool of light there and not a wash
    // over the whole room. And a faint cone of light in the air between the lamp and the pool
    const from = V3(side * s.x * 0.33, y, -s.z / 2 - 0.02), to = V3(side * s.x * 0.36, 0, -s.z / 2 - 4.6);
    const l = keep ? keep[(side + 1) / 2].l : new THREE.SpotLight(0xfff1d6, 170, 11, 0.3, 0.9, 1.5);
    if (!keep) l.userData.on = l.intensity;
    l.position.copy(from);
    l.target.position.copy(to);
    const len = 4.2, cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, len, 28, 1, true), beamMat());
    cone.name = 'snBeam';
    cone.position.copy(from).lerp(to, 0.5 * len / from.distanceTo(to));
    cone.quaternion.setFromUnitVectors(V3(0, 1, 0), from.clone().sub(to).normalize());
    cone.renderOrder = 4;
    const tail = keep ? keep[(side + 1) / 2].tail : new THREE.PointLight(0xff1a10, 4, 4, 2);
    if (!keep) tail.userData.on = tail.intensity;
    tail.position.set(side * s.x * 0.34, y, s.z / 2 + 0.25);
    if (keep) g.add(cone); else g.add(l, l.target, cone, tail);
    // a car whose file names no lamp glass (a .glb opened here): a small glow where lamps usually are
    if (!glass) for (const [z, hex, k] of [[-s.z / 2 - 0.01, 0xfff1d6, 5], [s.z / 2 + 0.01, 0xff1a10, 2.4]]) {
      const m = new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide, transparent: true, opacity: 0});
      m.userData.lampDisc = true;
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), m);
      d.position.set(side * s.x * 0.33, y, z);
      g.add(d);
    }
  }
  // THE BULB, SEEN FROM OUTSIDE: a small, very bright point at every lamp the car's file marks (studio-direct.js), with
  // a faint halo. It sits just outside the lens (a few centimetres toward where the lamp shines), so the body doesn't
  // cut it in half, and it is bright enough for the glow effect to spread it
  car.root.updateMatrixWorld(true);
  const fwd = V3(0, 0, -1).transformDirection(car.root.matrixWorld);
  car.root.traverse(o => {
    for (const sp of o.userData.snSpots || []) {
      const head = sp.kind === 'head', g1 = new THREE.Sprite(glowMat(head));
      g1.name = 'snGlow';
      g1.position.copy(o.worldToLocal(o.localToWorld(V3(...sp.p)).addScaledVector(fwd, head ? 0.05 : -0.04)));
      g1.scale.setScalar(head ? 0.22 : 0.16);
      g1.renderOrder = 5;
      o.add(g1);
    }
  });
  if (keep) beamsOn();          // kept lamps: as bright as the lamp switch says now (new ones were made at full brightness)
  lampGlass();
}
// the cone of light in the air: brightest at the lamp, gone by its far end, and soft at its sides (seen edge-on it fades)
let beamM = null;
function beamMat() {
  if (beamM) return beamM;
  const m = beamM = new THREE.MeshBasicNodeMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending});
  m.colorNode = vec3(lampHead).mul(QS.get('smoke') === 'old' ? float(1) : filmClear.lf.max(0.04));
  m.opacityNode = pow(uv().y, 2.2).mul(pow(abs(dot(normalView, positionViewDirection)), 2)).mul(0.03).mul(lampOn);
  return m;
}
// the bulb glows: small and bright enough for the glow effect to make a tight star of them, not a ball of light
const GLOW_HEAD = 7, GLOW_TAIL = 4;
let glowTex = null;
// EXHAUST FLAMES (the game's Exhaust flames pick, 11 colours and Coal Roll). The game shows them only
// when the car backfires: a short pop of flame out of every pipe. Here: Rev fires three pops, Hold keeps them lit for a
// picture. Each pipe end (studio-direct.js snFlames: where, and which way out) gets a white-hot inner cone and a
// coloured outer one that thins out to nothing; Coal Roll is a dark puff of smoke instead. They light nothing (no lamp:
// a light added or taken away builds every lit material again), the glow effect spreads them. ?flames=0: none
const flameU = {k: uniform(0), t: uniform(0)};
const flameMats = {};
function flameMat(hex, core, smoke) {
  const key = hex + (core ? 'c' : '') + (smoke ? 's' : '');
  if (flameMats[key]) return flameMats[key];
  const m = new THREE.MeshBasicNodeMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending});
  const a = uv().y;                                // 0 at the pipe, 1 at the far end (the shape's profile runs out of the pipe)
  // licks of flame running out of the pipe, and a flicker over the whole
  const lick = sin(a.mul(core ? 11 : 16).sub(flameU.t.mul(core ? 48 : 62)).add(uv().x.mul(6.283).mul(3))).mul(0.35).add(0.65);
  const flick = sin(flameU.t.mul(core ? 47 : 31)).mul(0.1).add(sin(flameU.t.mul(73)).mul(0.08)).add(0.9);
  const edge = pow(abs(dot(normalView, positionViewDirection)), smoke ? 0.5 : core ? 0.8 : 1.4);
  const col = new THREE.Color('#' + hex);
  if (smoke) {
    m.colorNode = vec3(0.035, 0.034, 0.032);
    m.opacityNode = a.mul(4).min(1).mul(a.oneMinus().pow(0.7)).mul(edge).mul(lick.mul(0.5).add(0.5)).mul(0.95).mul(flameU.k);
  } else {
    const tint = vec3(col.r, col.g, col.b);
    // white-hot only in the core near the pipe, the colour everywhere else
    m.colorNode = (core ? mix(vec3(1, 0.97, 0.9).mul(2.2), tint.mul(2.6), saturate(a.mul(1.8))) : tint.mul(2.4)).mul(flick);
    m.opacityNode = a.oneMinus().pow(core ? 1.6 : 1.1).mul(a.mul(12).min(1)).mul(edge).mul(lick).mul(flameU.k).mul(core ? 0.8 : 0.7);
  }
  return flameMats[key] = m;
}
// a flame's shape along its length (t 0 at the pipe, 1 at the end): a little wider than the pipe soon after it, then
// thinning to a point. Smoke: opening up as it goes
function flameShape(R, len, smoke) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, r = smoke ? R * (0.35 + 1.9 * t) * (1 - t * 0.2) : R * (0.7 + 1.5 * t) * Math.pow(1 - t, 0.85);
    pts.push(new THREE.Vector2(Math.max(r, 0.0005), t * len));
  }
  return new THREE.LatheGeometry(pts, 20);
}
function flames(car) {
  let g = car?.root.getObjectByName('snFlames');
  if (g) { for (const o of g.children) o.geometry?.dispose(); g.removeFromParent(); }
  let at = null;                                   // the taken model inside the stand: the tips are in its own space
  car?.root.traverse(o => { if (!at && o.userData.snFlames) at = o; });
  const f = at?.userData.snFlames;
  $('sn-flames-row').hidden = !f;
  S.flameOn = !!f;
  if (!f || /[?&]flames=0\b/.test(location.search)) return;
  g = new THREE.Group(); g.name = 'snFlames'; g.visible = false;
  const up = V3(0, 1, 0);
  for (const t of f.tips) {
    const dir = V3(...t.d).normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    // [radius at the pipe, length, core]: a coloured flame with a hot core inside it, or one plume of smoke
    const parts = f.smoke ? [[0.09, 1.4, false]] : [[0.04, 0.5, false], [0.022, 0.26, true]];
    for (const [r, len, core] of parts) {
      const m = new THREE.Mesh(flameShape(r, len, f.smoke), flameMat(f.c, core, f.smoke));
      m.quaternion.copy(q);
      m.position.set(...t.p).addScaledVector(dir, 0.005);
      m.renderOrder = 6;
      g.add(m);
    }
  }
  at.add(g);
}
// NEON. The editor hangs the game's underglow on the car as lamps at its
// neon mount points (viewer3d.js mmNeon); they are handed over with the meshes. The game
// draws no tube, only the light it throws: here each lamp is a line of coloured light on the floor under the car,
// strongest under it and gone about a metre out (the editor's own floor glow, mmNeonPool), plus a softer wash further
// out. No lamp is added: a light added or taken away builds every lit material again. ?neon=0: none
const NEON_K = 1.4;
function neon(car) {
  let g = car?.root.getObjectByName('snNeon');
  if (g) { g.geometry?.dispose(); g.material?.dispose(); g.removeFromParent(); }
  let at = null;
  car?.root.traverse(o => { if (!at && o.userData.snNeon) at = o; });
  const segs = at?.userData.snNeon;
  if (!segs || /[?&]neon=0\b/.test(location.search)) return;
  car.root.updateMatrixWorld(true);
  // the floor: where the tyres touch, in the model's own space
  const box = new THREE.Box3().setFromObject(at), ground = at.worldToLocal(V3(0, box.min.y, 0)).y + 0.004;
  const m = new THREE.MeshBasicNodeMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true});
  const q = positionLocal.xz;
  let c = vec3(0);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of segs.slice(0, 6)) {
    const a = vec2(t.a[0], t.a[2]), ba = vec2(t.b[0] - t.a[0], t.b[2] - t.a[2]), bb = Math.max((t.b[0] - t.a[0]) ** 2 + (t.b[2] - t.a[2]) ** 2, 1e-6);
    const pa = q.sub(a), h = saturate(dot(pa, ba).div(bb)), d = length(pa.sub(ba.mul(h)));
    const k = float(0.07).div(d.mul(d).add(0.07)), col = new THREE.Color('#' + t.c);
    c = c.add(vec3(col.r, col.g, col.b).mul(k.mul(k).mul(0.9).add(k.mul(0.25))));
    x0 = Math.min(x0, t.a[0], t.b[0]); x1 = Math.max(x1, t.a[0], t.b[0]); z0 = Math.min(z0, t.a[2], t.b[2]); z1 = Math.max(z1, t.a[2], t.b[2]);
  }
  m.colorNode = c.mul(NEON_K);
  const geo = new THREE.PlaneGeometry(x1 - x0 + 3, z1 - z0 + 3);
  geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, ground, (z0 + z1) / 2);
  g = new THREE.Mesh(geo, m);
  g.name = 'snNeon'; g.renderOrder = 2; g.castShadow = g.receiveShadow = false;
  at.add(g);
}
// Rev: three pops a little apart (each about a tenth of a second, as the game's backfire); Hold: lit until switched off
function flameStep(now) {
  const g = S.flameOn && S.car?.root.getObjectByName('snFlames');
  if (!g) return;
  let k = S.flameHold ? 1 : 0;
  for (const at of S.flamePops || []) { const x = (now - at) / 130; if (x > 0 && x < 1) k = Math.max(k, Math.sin(Math.PI * Math.min(1, x * 1.6)) * (1 - x * 0.4)); }
  if (S.flamePops?.length && now - S.flamePops[S.flamePops.length - 1] > 200) S.flamePops = [];
  flameU.t.value = now / 1000;
  flameU.k.value = k ? k * (0.85 + 0.15 * Math.random()) : 0;
  g.visible = k > 0.01;
  if (k > 0 || S.flamePops?.length) poke(2);
}
const glowMats = {};
function glowMat(head) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.07, 'rgba(255,255,255,0.9)'); g.addColorStop(0.16, 'rgba(255,255,255,0.2)'); g.addColorStop(0.45, 'rgba(255,255,255,0.02)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return glowMats[head] ||= new THREE.SpriteMaterial({map: glowTex, color: head ? new THREE.Color().setRGB(...lampHead.value.toArray()).multiplyScalar(GLOW_HEAD * filmLight(true)) : new THREE.Color().setRGB(...lampTail.value.toArray()).multiplyScalar(GLOW_TAIL * filmLight(false)),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
}
// the beams' lamps, cones and glows switched by their brightness only. Showing or hiding a light changes the list of
// lights every lit material was built for, and then all of them are built again (seconds, with the page frozen); a
// light at brightness 0 changes nothing. on: forced (false while the light map is taken), else the switch
function beamsOn(on) {
  on ??= S.lamps && !!S.car && S.show !== 'person';
  for (const o of stage.beams.children) {
    if (o.isLight) o.intensity = on ? o.userData.on ?? o.intensity : 0;
    else if (o.material?.userData?.lampDisc) o.material.opacity = on ? 1 : 0;
  }
  lampOn.value = on ? 1 : 0;          // the cones' and the glass's glow (beamMat, lampOf)
  if (stage.roomLights) roomLamps();  // a new car's lamps join the baked room's list (unchanged list: nothing happens)
}
// the car's own lamp glass lights up with the switch (lampOf); here: where the car's middle is and which way it faces
function lampGlass() {
  const on = S.lamps && !!S.car && S.show !== 'person';
  lampOn.value = on ? 1 : 0;
  lampTints();
  for (const m of Object.values(glowMats)) m.opacity = on ? 1 : 0;
  beamsOn();
  if (!S.car) return;
  S.car.root.updateMatrixWorld(true);
  lampMid.value.set(0, 0, 0).applyMatrix4(S.car.root.matrixWorld);
  lampFwd.value.set(0, 0, -1).transformDirection(S.car.root.matrixWorld);
  const glows = [];
  S.car.root.traverse(o => { if (o.name === 'snGlow') glows.push(o.getWorldPosition(new THREE.Vector3())); });
  lampSpots.forEach((u, i) => { if (glows[i]) u.value.copy(glows[i]); else u.value.set(0, -99, 0); });
  lampNear.value = glows.length ? 1 : 0;
  S.car.root.traverse(o => { if (o.userData.snLamps) for (const m of [].concat(o.userData.snOrig)) if (m?.userData.snLamp && !m.userData.snLamp.glass) m.opacity = on ? Math.max(m.userData.snLamp.o, 0.9) : m.userData.snLamp.o; });
}

// no model came. Over the editor's page: said in one line, with the way back to the 3D view
function missing() {
  if (!EMBED) { msg('The model didn’t arrive. Press Vice Studio on the 3D view again.'); return; }
  msg(S.why || 'This model couldn’t be brought over.');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'sn-go'; b.textContent = 'Go back';
  b.addEventListener('click', () => $('sn-leave').click());
  $('sn-msg').append(b);
}
// ---------- the GLBs the Vice Studio button kept (ui/extras-studio.js): the one just sent, and the last of the other kind
async function fromHandoff() {
  const token = /[#&]t=([a-z0-9]+)/.exec(location.hash)?.[1], live = EMBED ? document.documentElement.dataset.kind || 'car' : /[#&]d=(car|person)/.exec(location.hash)?.[1];
  const label = k => (k === 'person' ? 'from Vice Versa, as dressed' : 'from Vice Versa, as built');
  let first = null;
  // d=: the Vice Studio button was pressed on a 3D view of that kind; the model is taken from it as it stands
  if (live) {
    msg('Taking the model from Vice Versa…');
    if (await takeLive(live, {label: label(live)}).catch(e => { console.error('Vice Studio', e); return false; })) first = {kind: live};
    else { missing(); return true; }
  } else if (token) {
    msg('Copying the model from Vice Versa…');
    for (let i = 0; i < 240 && !first; i++) {
      const v = await readKept('last').catch(() => null);
      if (v && v.token === token && v.glb) first = v; else await new Promise(r => setTimeout(r, 250));
    }
    if (!first) { missing(); return true; }
    await showModel(first.glb, first.kind, label(first.kind));
  }
  // the other one, from an earlier press: a car for the character to stand by, or a character for the car
  for (const k of ['car', 'person']) {
    if (QS.get(k) || first?.kind === k || S[k]) continue;
    const v = await readKept(k).catch(() => null);
    if (v?.glb) await showModel(v.glb, k, label(k)).catch(e => console.error('Vice Studio', e));
  }
  if (first) setShow(S.car && S.person ? 'both' : first.kind, false);
  // a car from before to compare with: only for cars that came from Vice Versa
  if (S.car && !QS.get('car') && !S.car.used) $('sn-babox').hidden = !(await readKept('carPrev').catch(() => null))?.glb;
  return !!(first || S.car || S.person);
}
function readKept(key) {
  return new Promise((ok, no) => {
    const r = indexedDB.open('vv-studio-next', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const db = r.result, t = db.transaction('h', 'readonly'), g = t.objectStore('h').get(key);
      g.onsuccess = () => { ok(g.result); db.close(); };
      g.onerror = () => { no(g.error); db.close(); };
    };
  });
}

// ---------- pictures
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
function download(blob, name) {
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// A WALLPAPER: the view as it is, drawn at w x h whatever the window's size, refined over a few dozen frames, saved as
// a PNG. A tall picture (a phone's) keeps what the window shows from side to side
async function wallpaper(w, h, save = true) {
  await settled();      // a model still being built: the picture waits for all of it
  if (S.exporting || S.photo || (S.photoWait && !S.photoCancel)) { $('sn-wall-note').textContent = S.exporting ? 'A wallpaper is being drawn already.' : 'Photo mode is on: press Save there, or switch it off for a wallpaper.'; return null; }
  S.exporting = true; reflectionScale();
  if (!STUDIO) frameDock();
  const note = $('sn-wall-note'), fov = camera.fov, aspect = camera.aspect;
  note.textContent = `Drawing ${w} × ${h}…`;
  await new Promise(r => setTimeout(r, 30));
  let blob = null;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (w / h < aspect) camera.fov = Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * aspect / (w / h))));
    camera.updateProjectionMatrix();
    const n = S.fx.aa ? 36 : 2;
    for (let i = 0; i < n - 1; i++) { draw(); if (i % 6 === 5) await new Promise(r => requestAnimationFrame(r)); }
    draw();          // the canvas holds this frame until the task ends: read it now
    blob = await new Promise(r => renderer.domElement.toBlob(r, 'image/png'));
    if (save) download(blob, `vice-studio-${w}x${h}-${stamp()}.png`);
    note.textContent = blob ? `Saved ${w} × ${h}.` : 'The picture couldn’t be made at that size.';
  } catch (e) {
    console.error('Vice Studio wallpaper', e);
    note.textContent = 'The picture couldn’t be made: ' + (e?.message || e);
  }
  camera.fov = fov;
  S.exporting = false;
  resize();
  return blob;
}

// Photo mode: the path tracer on the same scene
// Probe cards shape the raster reflections but must stay out of the camera.
// During path tracing use finite lights at the same positions. The shadow
// drawn under the wheels for raster must not become an opaque black plane.
function photoRig(on) {
  if (stage.photoRig) {
    scene.remove(stage.photoRig);
    for (const light of stage.photoRig.children) light.dispose();
    stage.photoRig = null;
  }
  if (S.place === 'workshop') {
    stage.shop.trace(on);
    if (on) { stage.photoRig = new THREE.Group(); stage.photoRig.add(...stage.shop.lampList()); scene.add(stage.photoRig); }
    return;
  }
  const cards = S.place === 'cove' ? stage.coveCards : S.place === 'emerald' ? stage.emeraldCards : null;
  if (!cards) return;
  stage.blob.visible = !on && !!S.car && S.show !== 'person';
  if (!on) return;
  const rig = stage.photoRig = new THREE.Group();
  scene.add(rig);
  for (const card of cards) {
    const {width, height} = card.geometry.parameters;
    const light = new THREE.RectAreaLight(card.material.emissive, 3 * card.material.emissiveIntensity, width, height);
    card.getWorldPosition(light.position);
    light.lookAt(0, .8, 0);
    light.visibleToCameraRays = false;
    rig.add(light);
  }
}
function photoPrep(on) {
  photoRig(on);
  traceMats(on);
  if (stage.bayDeck) stage.bayDeck.material = on ? stage.bayMatte : stage.bayPolish;
  // the mirror floors, the worked-out sky and the shadow catcher are raster tricks: the path tracer gets a plain glossy
  // floor and a sky photo instead
  const P = PLACES[S.place];
  if (stage.sky) stage.sky.visible = !on;
  if (stage.garage) { stage.dome.visible = stage.city.visible = stage.sea.visible = !on; stage.cityWin.visible = !on && !!P.garage && TOD[P.garage].win > 0; }
  stage.floor.material = on ? stage.plain : stage.floorMat; if (stage.gFloor) stage.gFloor.material = on ? stage.plain : stage.gFloorMat;
  stage.plain.roughness = on ? 0.2 : 0.5;
  if (S.place === 'sunset') { stage.catcher.visible = !on; stage.floor.visible = on; }
  if (on) {
    noFog();
    if (P.garage) { const t = hdr[P.garage === 'night' ? 'studio' : 'sunset']; scene.background = t || scene.background; scene.backgroundIntensity = P.garage === 'night' ? 0.02 : 1; }
    scene.environment = hdr[P.hdr || (P.garage === 'night' ? 'studio' : 'sunset')] || scene.environment;
    scene.environmentIntensity = P.garage === 'night' ? 0.1 : P.own ? 0 : P.amb ?? 1;
    if (P.own) scene.environment = hdr.studio || null;             // a closed room lights itself
  } else {
    scene.backgroundIntensity = 1;
    if (P.garage) scene.background = new THREE.Color(0x000000);
    else if (S.place === 'cove' || P.own) noFog();
    else if (S.place !== 'sunset') fogOf(P.bg);
  }
}
// THE TRACER WRITES WHAT A GEOMETRY MISSES (tangents, a second set of UVs) INTO THE MODEL ITSELF, as zeros. Left there, the
// live view takes them for real ones: after Photo mode the car's roof, mirrors and sills stayed black. What it added is
// taken out again when Photo mode ends
const traceHad = new Map();
function traceKeep() { scene.traverse(o => { const g = o.geometry; if (o.isMesh && g?.attributes && !traceHad.has(g)) traceHad.set(g, new Set(Object.keys(g.attributes))); }); }
function traceDrop() {
  const hit = new Set();
  for (const [g, had] of traceHad) for (const k of Object.keys(g.attributes)) if (!had.has(k)) { g.deleteAttribute(k); hit.add(g); }
  traceHad.clear();
  if (hit.size) scene.traverse(o => { if (hit.has(o.geometry)) for (const m of [].concat(o.material)) if (m) m.needsUpdate = true; });
}
async function photoOn() {
  if (!renderer.backend?.isWebGPUBackend) { $('sn-photo-note').textContent = 'Photo mode needs the newer 3D engine: switch it on under Effects (a recent Chrome or Edge has it). Wallpaper works everywhere.'; return; }
  if (!S.car && !S.person) { $('sn-photo-note').textContent = 'Load a model first.'; return; }
  // pressed again while it waits for a model being built: called off (pressed once more: on again)
  if (S.photoWait) {
    S.photoCancel = !S.photoCancel;
    $('sn-photo').setAttribute('aria-pressed', String(!S.photoCancel));
    $('sn-photo-note').textContent = S.photoCancel ? '' : 'Photo starts once the model is built…';
    return;
  }
  if (pipes.wait || S.standing || S.exporting) {
    $('sn-photo').setAttribute('aria-pressed', 'true');
    $('sn-photo-note').textContent = 'Photo starts once the model is built…';
    S.photoWait = true; S.photoCancel = false;
    try { do { await settled(); while (S.exporting) await new Promise(r => setTimeout(r, 50)); } while (pipes.wait || S.standing || S.exporting); }
    finally { S.photoWait = false; }
    if (S.photoCancel) { S.photoCancel = false; $('sn-photo').setAttribute('aria-pressed', 'false'); return; }
  }
  $('sn-photo').setAttribute('aria-pressed', 'true');
  $('sn-photo-note').textContent = 'Building the light paths (a few seconds on a big car)…';
  const my = S.photoSeq = (S.photoSeq || 0) + 1;
  try {
    if (PLACES[S.place].garage) await loadHdr(PLACES[S.place].garage === 'night' ? 'studio' : 'sunset');
    const {WebGPUPathTracer} = await import('./vendor/three-gpu-pathtracer/src/webgpu/WebGPUPathTracer.js');
    pt ||= new WebGPUPathTracer(renderer);
    pt.maxBounces = 8;
    pt.adaptiveFrameBudget = !!renderer.backend.trackTimestamp;
    pt.renderScale = Math.min(1, S.res);
    S.fly = null;
    photoPrep(true);
    S.photo = true; ptReady = false;
    if (!STUDIO) frameDock();
    traceKeep();
    await pt.setScene(scene, camera);
    if (!S.photo || my !== S.photoSeq) { if (!S.photo) $('sn-photo-note').textContent = ''; return; }   // switched off (or again) meanwhile
    ptReady = true;
    S.samples = 0;
    $('sn-save-picture').disabled = false;
    $('sn-photo-note').textContent = 'Path tracing. Hold still and it sharpens. Press Photo again to go back.';
  } catch (e) {
    console.error('Photo mode', e);
    if (my !== S.photoSeq) return;                   // an older start: the newer one decides
    $('sn-photo-note').textContent = 'Photo mode couldn’t start: ' + (e?.message || e);
    await photoOff();
  }
}
async function photoOff() {
  S.photo = false; ptReady = false;
  if (!STUDIO) frameDock();
  traceDrop();
  photoPrep(false);
  $('sn-photo').setAttribute('aria-pressed', 'false');
  $('sn-save-picture').disabled = true;
  if (S.place === 'sunset') { stage.floor.visible = false; stage.catcher.visible = true; scene.environment = hdr.sunset; scene.environmentIntensity = 1; }
  lightMap();
  poke();
}
function savePicture() {
  if (!(S.photo && ptReady)) return;
  pt.renderSample();          // the canvas holds this frame until the task ends: read it now
  renderer.domElement.toBlob(b => download(b, 'vice-studio-photo-' + stamp() + '.png'), 'image/png');
}

// ---------- the loop
// THE SHADOW IS DRAWN ONLY WHEN WHAT CASTS IT CHANGED. three.js draws the whole car again into the shadow picture on
// every frame, and once more for the floor mirror's view: two of the five times a car piece is drawn per frame, while
// the car, the room and the lamp stand still and only the camera turns. Here the places of everything that casts a
// shadow (and of the lamp, and of a character's bones) are summed up before each picture; the shadow is drawn again
// only when that sum differs from the last one. ?shadows=live: three.js's own way, every frame
let shadowSum = NaN;
function shadowStep() {
  if (!stage.key) return;
  const live = QS.get('shadows') === 'live', lamps = [];
  scene.updateMatrixWorld();
  let h = 0, n = 0;
  const add = v => { h = (Math.imul(h, 31) + Math.round(v * 8192)) | 0; };
  const place = o => { const e = o.matrixWorld.elements; for (let i = 0; i < 15; i++) if (i % 4 !== 3) add(e[i]); n++; };
  scene.traverseVisible(o => {
    if (o.isBone) place(o);
    else if (o.isLight && o.castShadow) { lamps.push(o); place(o); if (o.target) place(o.target); add(o.shadow.mapSize.x); }
    else if (o.isMesh && o.castShadow) {
      place(o); add(o.geometry.id);
      if (o.morphTargetInfluences) for (const w of o.morphTargetInfluences) add(w);
    }
  });
  add(n);
  const changed = h !== shadowSum;
  shadowSum = h;
  for (const l of lamps) { l.shadow.autoUpdate = live; if (changed || !l.shadow.map) l.shadow.needsUpdate = true; }
}
function draw() { shadowStep(); pipeline.render(); }

function frame(now = performance.now()) {
  const f0 = performance.now();
  frameBody(now);
  const took = performance.now() - f0;
  if (took > 30) mark('slow frame ' + Math.round(took) + ' ms');
}
function frameBody(now) {
  let q = performance.now();
  stage.roomEnv.sync();
  if (performance.now() - q > 20) mark('roomEnv.sync ' + Math.round(performance.now() - q));
  if (S.car) shadeU.inv.value.copy(S.car.root.matrixWorld).invert();
  if (pipes.wait) return;                       // programs being built side by side: the view keeps its last picture
  if (S.exporting || S.compiling) return;      // compiling: the renderer is set to an effect's picture between steps (precompile)
  if ((S.frames = (S.frames || 0) + 1) % 120 === 0) { mark('keepShaders'); keepShaders(); }   // S.frames: page ticks (the light map's pace counts them)
  flyStep(now);
  sweepStep(now);
  flameStep(now);
  roomLamps();
  q = performance.now();
  if (controls.update()) poke();
  if (!S.inside && !S.photo && roomy()) { const p = indoors(camera.position, controls.target); if (p !== camera.position && p.distanceToSquared(camera.position) > 1e-6) { camera.position.copy(p); camera.lookAt(controls.target); } }
  if (performance.now() - q > 20) mark('controls ' + Math.round(performance.now() - q));
  if (S.more?.step(now)) poke(2);                 // a move from the More models shelf is playing
  const live = S.photo || S.settle > 0 || controls.autoRotate || !!S.fly || !!S.sweep.play;
  // coming to rest: the last frames are drawn at full sharpness, whatever the level; moving again, back to the budget
  const resting = !S.photo && S.settle > 0 && S.settle <= 14 && !controls.autoRotate && !S.fly && !S.sweep.play;
  if (resting !== !!S.sharp && (resting || S.settle > 14)) { S.sharp = resting; sharpness(); if (resting) S.settle = 14; }
  if (S.photo && ptReady) {
    pt.renderSample();
    if (now - S.sampleAt > 1000) {
      S.sampleAt = now;
      pt.getSampleCountsAsync().then(c => { S.samples = Math.round(c.avg || 0); }).catch(() => {});
    }
  } else if (!S.photo && live) {
    if (S.vx && !S.sweep.play) {
      // another car, a part changed, another place or time of day: the voxel grid is cut again (once, not every frame)
      const k = vxKey() + '|' + (S.vxRoom || 0);
      if (k !== S.vxKey) { S.vxKey = k; vxSkip(); vxBounds(S.vx); S.vx.needsUpdate = true; mark('vx grid'); }
    }
    // THE GHOST ON THE FLOOR. The upscaler
    // keeps 97.5% of the frames before on a still pixel. The floor stands still while its reflection of the car moves
    // with the view, so the reflection of where the car stood mid-turn was carried over, and the loop rests after 14
    // still frames: a faint copy of the car's front stayed on the floor beside it. At rest the history now starts
    // again and the still frames are averaged (1, 1/2, 1/3 ...): the same smoothing, nothing from before. ?rest=old
    if (S.taau) {
      S.restN = resting && QS.get('rest') !== 'old' ? (S.restN || 0) + 1 : 0;
      S.taau.restWeight.value = S.restN ? 1 / S.restN : 0;
    }
    const t0 = performance.now();
    draw(); S.settle--;
    const took = performance.now() - t0;
    if (took > 30) mark('slow draw ' + Math.round(took) + ' ms');
    // the black check counts frames really drawn: S.frames goes up twice on a drawn frame, so it could step over 30
    S.rasterFrames = (S.rasterFrames || 0) + 1;
    if (S.rasterFrames === 30 && renderer.backend?.isWebGPUBackend && !S.slowBuild && allBlack()) fallBack('the picture stayed black');
  }
  if (live) S.frames++;
  if (live && S.at) (S.gaps ||= []).push(now - S.at);
  S.at = live ? now : 0;
  if (live !== !S.idle) { S.idle = !live; if (S.idle) hud(now, true); S.last = now; S.count = 0; }
  S.count = (S.count || 0) + (live ? 1 : 0);
  if (live && now - S.last >= 500) {
    S.fps = Math.round(S.count * 1000 / (now - S.last)); S.ms = (now - S.last) / S.count; S.count = 0; S.last = now;
    // the sharpness steps below go by the middle frame time, not the average: one stalled frame must not make the
    // picture coarser on a card that is fast enough
    if (S.gaps?.length >= 8) { const g = [...S.gaps].sort((a, b) => a - b); S.ms = g[g.length >> 1]; }
    S.gaps = [];
    hud(now, false);
    // the sharpness follows the computer while the view moves: under about 38 fps it steps down, with room to spare up
    if (S.auto && !S.photo) {
      S.slow = S.ms > 26 ? S.slow + 1 : 0; S.fast = S.ms < 15 ? S.fast + 1 : 0;
      if (S.slow >= 3 && S.dyn > 0.7) { S.dyn = Math.max(0.7, S.dyn - 0.15); S.slow = 0; resize(); }
      else if (S.slow >= 4 && S.pick === 'auto' && DOWN[S.level]) {      // still slow at the lowest sharpness: one level down, and remembered
        const to = DOWN[S.level];
        store.set('level', to);
        setLevel(to, 'Switched to ' + LEVELS[to].name + ' to keep it smooth on this computer.');
        $('fx-level').value = 'auto';
      }
      else if (S.fast >= 6 && S.dyn < 1) { S.dyn = Math.min(1, S.dyn + 0.15); S.fast = 0; resize(); }
    }
  }
}
// BUILT-IN GRAPHICS. On a laptop with two cards, Chrome and Brave on Windows ignore the page's ask for the fast one and
// may draw on the processor's own graphics: a third of the speed or less. Said on screen, with the fix
function gpuName() {
  if (S.gpuCard) return S.gpuCard;
  try { const gl = renderer.backend?.gl, x = gl?.getExtension('WEBGL_debug_renderer_info'); if (x) S.gpuCard = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)).slice(0, 90); } catch { /* not told */ }
  return S.gpuCard || '';
}
function builtIn(name) {
  return !!name && !/nvidia|geforce|rtx|quadro|radeon rx|radeon pro|arc a\d/i.test(name)
    && /intel|iris|uhd|vega|radeon\(tm\) graphics|radeon graphics|[678]\d0m|apple|microsoft basic|swiftshader|llvmpipe/i.test(name);
}
function gpuWarn() {
  const el = $('fx-gpu-warn'); if (!el) return;
  const name = gpuName(), bad = builtIn(name) && QS.get('gpuwarn') !== '0';
  el.hidden = !bad;
  if (bad) el.textContent = `Running on the built-in graphics (${name}), not the gaming card. Fix: open chrome://flags/#force-high-performance-gpu (Brave: brave://flags/#force-high-performance-gpu), set it to Enabled, restart the browser. Also: laptop plugged in, its GPU mode set to the gaming card only, Energy Saver off.`;
}
// SPEED TEST: what this computer really does, in numbers that can be copied (its own, not an estimate)
async function bench() {
  const out = $('fx-bench-out'), btn = $('fx-bench'), raf = () => new Promise(r => requestAnimationFrame(r));
  btn.disabled = true; out.hidden = false; out.textContent = 'Speed test running… leave the page alone for about 20 seconds.';
  const lines = [], ms = v => Math.round(v), now = () => performance.now();
  const api = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  lines.push(`Card: ${gpuName() || 'not told'}${builtIn(gpuName()) ? ' (BUILT-IN graphics)' : ''}`, `${api} · ${LEVELS[S.level].name} · ${renderer.domElement.width}x${renderer.domElement.height} · light ${S.light} · colour ${S.tone}`);
  if (S.car) lines.push(`Car: ${S.car.label || 'loaded'} · ${S.car.stats || ''}${S.car.shade ? ` · shade ${S.car.shade.ms} ms` : ''}`);
  const settle = S.settle; S.settle = 1e9;
  const frames = async n => { const t = []; let a = await raf().then(now); for (let i = 0; i < n; i++) { const b = await raf().then(now); t.push(b - a); a = b; } return t; };
  const until2 = async () => { await raf(); await raf(); };
  try {
    // turning: the car spins while frames are timed
    const spin = controls.autoRotate, sp = controls.autoRotateSpeed; controls.autoRotate = true; controls.autoRotateSpeed = 6; poke();
    await frames(10);
    const t = (await frames(240)).sort((x, y) => x - y), avg = t.reduce((a, b) => a + b, 0) / t.length;
    controls.autoRotate = spin; controls.autoRotateSpeed = sp;
    lines.push(`Turning: ${ms(1000 / avg)} fps average · ${avg.toFixed(1)} ms · slowest 5% ${t[Math.floor(t.length * 0.95)].toFixed(1)} ms · worst ${ms(t[t.length - 1])} ms`);
    // the car's lamps on and off
    const lamps = v => { const b = $('sn-lamps'); b.checked = v; b.dispatchEvent(new Event('change')); };
    const was = S.lamps; let a = now(); lamps(!was); await until2(); const on = now() - a;
    a = now(); lamps(was); await until2();
    lines.push(`Lights ${was ? 'off' : 'on'}: ${ms(on)} ms · back: ${ms(now() - a)} ms`);
    // Studio light Classic / Photo and back (the place is made again)
    const L0 = S.light; S.light = L0 === 'photo' ? 'classic' : 'photo';
    a = now(); await setPlace(S.place); await until2(); const l1 = now() - a;
    S.light = L0; a = now(); await setPlace(S.place); await until2();
    lines.push(`Studio light ${L0 === 'photo' ? 'Classic' : 'Photo'}: ${ms(l1)} ms · back: ${ms(now() - a)} ms`);
    // another place and back
    const home = S.place, other = home === 'studio' ? 'neon' : 'studio';
    a = now(); await setPlace(other); await until2(); const p1 = now() - a;
    a = now(); await setPlace(home); await until2();
    lines.push(`Place ${other}: ${ms(p1)} ms · back to ${home}: ${ms(now() - a)} ms`);
  } catch (e) { lines.push('Stopped: ' + (e?.message || e)); }
  S.settle = settle; poke();
  lines.push(`Memory: ${performance.memory ? ms(performance.memory.usedJSHeapSize / 1048576) + ' MB page' : 'not told'} · ${new Date().toLocaleString()}`);
  out.textContent = lines.join('\n'); btn.disabled = false; $('fx-bench-copy').hidden = false;
  console.info('Vice Studio speed test\n' + out.textContent);
}
function hud(now, idle) {
  const w = renderer.domElement.width, h = renderer.domElement.height, api = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  $('sn-hud').textContent = (S.photo ? `PHOTO · ${S.samples} samples  ${S.fps} fps` : idle ? 'STILL · resting (nothing to draw)' : `LIVE  ${S.fps} fps · ${S.ms.toFixed(1)} ms`)
    + `\n${w}×${h}${S.up && S.scaleAt < 1 ? ' (drawn at ' + Math.round(S.scaleAt * 100) + '%, upscaled)' : ''} · ${api}${api === 'WebGPU' && S.gpuCard ? ' (' + S.gpuCard + ')' : ''} · ${LEVELS[S.level].name}${S.dyn < 1 ? ' · auto ' + Math.round(S.dyn * 100) + '%' : ''}`;
}

// how many pixels: while the view moves, the level's budget (and the auto step-down); at rest, all of them
function reflectionScale() {
  if (S.reflections) S.reflections.resolutionScale = (S.place === 'cove' && !S.sharp && !S.exporting && QS.get('fullSSR') !== '1' ? .5 : 1) * (S.scaleAt || 1);
}
function sharpness() {
  mark('sharpness ' + !!S.sharp);
  reflectionScale();
  const w = innerWidth, h = innerHeight, full = Math.min(2, S.res);
  // never under the level's lowest share of the screen: the budget alone would be too coarse on a big screen
  // THE CAR EDITOR TURNS AT 60. The graphics card's time per frame follows the pixel count. While the editor's view
  // moves it draws 1.6 million at most; at rest
  // it goes back to every pixel, so a still car is exactly as sharp
  const L = LEVELS[S.level], px = STUDIO ? Math.min(L.px, 1.6e6) : L.px;
  const r = S.sharp || S.exporting ? full : Math.min(full, Math.max(STUDIO ? Math.min(L.low, 0.6) : L.low, Math.sqrt(px / (w * h)))) * S.dyn;
  if (S.up && pipeline) {
    // UNDER THE UPSCALER the canvas keeps every pixel of the screen: the same budget is spent on what is drawn (S.scale)
    // and the upscaler fills in the rest from the frames before, so a turning car stays sharp
    S.scale = Math.min(1, r / full);
    const was = S.scaleAt;
    let sized = false;
    if (Math.abs(renderer.getPixelRatio() - full) >= 0.01) { renderer.setPixelRatio(full); renderer.setSize(w, h, false); sized = true; }
    passScale();
    return sized || was !== S.scaleAt;
  }
  if (Math.abs(renderer.getPixelRatio() - r) < 0.01) return false;
  renderer.setPixelRatio(r);
  renderer.setSize(w, h, false);
  return true;
}
function resize(still = false) {
  mark('resize');
  // a new size empties the view: while programs are being built (nothing drawn) it waits, the last picture stays
  if (pipes.wait && still !== true) { pipes.resize = true; return; }
  const w = innerWidth, h = innerHeight;
  S.sharp = false;
  renderer.setPixelRatio(1e-3);            // so the next line always applies
  sharpness();
  camera.aspect = w / h;
  frameDock();
  if (S.photo && ptReady) pt.updateCamera();
  // a canvas is emptied when its size changes, and the browser may show it before the next frame is drawn: a black
  // flash. So the picture is drawn again here, in the same breath
  if (pipeline && !S.photo && !S.exporting && !pipes.wait && still !== true) { try { draw(); } catch { /* the next frame draws it */ } }
  poke();
}

// ---------- the panel
function wire() {
  const on = (sel, ev, fn) => { for (const b of document.querySelectorAll(sel)) b.addEventListener(ev, e => fn(b, e)); };
  on('[data-env]', 'click', b => setPlace(b.dataset.env).catch(e => msg('Couldn’t load that place: ' + e.message)));
  // the editor hides the showroom panel, so its room buttons were out of reach: a Room menu next to Undo/Redo/Save does the same as those buttons
  $('sn-room')?.addEventListener('change', e => setPlace(e.target.value).catch(er => msg('Couldn’t load that place: ' + er.message)));
  on('[data-show]', 'click', b => setShow(b.dataset.show));
  on('[data-view]', 'click', b => view(b.dataset.view));
  on('[data-wall]', 'click', b => { const [w, h] = b.dataset.wall.split('x').map(Number); wallpaper(w, h); });
  on('[data-finish]', 'click', b => {
    S.finish = b.dataset.finish; S.finishPicked = true;
    for (const x of document.querySelectorAll('[data-finish]')) x.setAttribute('aria-pressed', String(x === b));
    applyPaint();
    // a finish not drawn before is new shaders for the paint: built side by side, the view keeps the last finish meanwhile
    if (S.car && asyncPipes()) buildAlongside(S.car.root, '').catch(e => console.warn('Vice Studio', e));
  });
  $('sn-colour').addEventListener('input', () => { $('sn-recolour').checked = true; applyPaint(); });
  $('sn-recolour').addEventListener('change', applyPaint);
  for (const k of Object.keys(S.fx)) $('fx-' + k).addEventListener('change', e => { S.fx[k] = e.target.checked; buildPipeline(); fxBuilt(false); });
  $('fx-level').value = S.pick;
  // a browser puts ticks back the way they were before a reload, without telling the page, so they could disagree with
  // what is really on. The switches are set again from what is really on, once the browser has done that
  const ticks = () => { for (const k of Object.keys(S.fx)) $('fx-' + k).checked = S.fx[k]; $('fx-level').value = S.pick; $('fx-auto').checked = S.auto; $('sn-spin').checked = controls.autoRotate; $('sn-lamps').checked = S.lamps; $('sn-sweep-on').checked = S.sweep.on; };
  const soon = () => { ticks(); setTimeout(ticks, 0); setTimeout(ticks, 800); };
  addEventListener('pageshow', soon);
  soon();
  $('fx-level').addEventListener('change', e => {
    S.pick = e.target.value; store.set('pick', S.pick);
    if (S.pick === 'auto') { const g = guessLevel(); store.set('level', g); setLevel(g, 'Picked for this graphics card: ' + LEVELS[g].name + '.'); }
    else setLevel(S.pick);
  });
  $('fx-level-note').textContent = S.pick === 'auto' ? 'Picked for this graphics card: ' + LEVELS[S.level].name + '.' : '';
  $('fx-res').addEventListener('change', e => { S.res = Number(e.target.value) || 1; resize(); });
  $('fx-light').value = S.light;
  $('fx-bench').addEventListener('click', bench);
  $('fx-bench-copy').addEventListener('click', () => navigator.clipboard?.writeText($('fx-bench-out').textContent).then(() => { $('fx-bench-copy').textContent = 'Copied'; }, () => {}));
  gpuWarn();
  $('fx-light').addEventListener('change', async e => { S.light = e.target.value === 'photo' ? 'photo' : 'classic'; store.set('light', S.light); await setPlace(S.place); });
  $('fx-tone').value = S.tone;
  $('fx-tone').addEventListener('change', async e => {
    S.tone = TONES[e.target.value] ? e.target.value : 'aces'; store.set('tone', S.tone);
    toneSet(); await setPlace(S.place); buildPipeline(); fxBuilt(false);
  });
  $('fx-gpu').checked = !!renderer.backend?.isWebGPUBackend;
  $('fx-gpu').disabled = !('gpu' in navigator);
  $('fx-gpu').addEventListener('change', e => { store.set('gpu', e.target.checked ? '1' : '0'); const u = new URL(location.href); u.searchParams.delete('gpu'); u.searchParams.delete('gl'); location.replace(u.href); });
  $('fx-auto').addEventListener('change', e => { S.auto = e.target.checked; if (!S.auto) { S.dyn = 1; resize(); } });
  $('sn-cmp').addEventListener('input', e => {
    const v = Number(e.target.value) / 100;
    split.value = v;
    $('sn-split').hidden = !(v > 0);
    poke();
  });
  $('sn-spin').addEventListener('change', e => { S.fly = null; controls.autoRotate = e.target.checked; poke(); });
  $('sn-reset').addEventListener('click', () => { cabin(false); if (S.home) flyTo(S.home.p, S.home.t, 700); });
  // the sweep light: Play runs it nose to tail and back; the slider holds it anywhere
  const sweepOn = on2 => { S.sweep.on = on2; $('sn-sweep-on').checked = on2; if (!on2) { S.sweep.play = 0; $('sn-sweep-go').setAttribute('aria-pressed', 'false'); } sweepPlace(); stage.sweep.visible = on2; };
  $('sn-sweep-on').addEventListener('change', e => sweepOn(e.target.checked));
  $('sn-sweep').addEventListener('input', e => { S.sweep.play = 0; $('sn-sweep-go').setAttribute('aria-pressed', 'false'); S.sweep.t = Number(e.target.value) / 100; sweepOn(true); });
  $('sn-sweep-go').addEventListener('click', e => { sweepOn(true); S.sweep.play = performance.now(); e.currentTarget.setAttribute('aria-pressed', 'true'); poke(); });
  // instant: nothing is added to or taken from the scene, so no material has to be built again (lampGlass, beamsOn)
  $('sn-lamps').addEventListener('change', e => { S.lamps = e.target.checked; lampGlass(); poke(); });
  $('sn-rev').addEventListener('click', () => { const t = performance.now(); S.flamePops = [t, t + 190, t + 450]; poke(); });
  $('sn-flames-hold').addEventListener('change', e => { S.flameHold = e.target.checked; poke(); });
  try { const t = Number(localStorage.getItem('vv-sn-top')); if (Number.isFinite(t) && localStorage.getItem('vv-sn-top') !== null) S.top = Math.min(2, Math.max(0, t)); } catch { /* private window */ }
  $('sn-top').value = String(Math.round(topOf() * 100));
  topLight();
  $('sn-top').addEventListener('input', e => { S.top = Number(e.target.value) / 100; try { localStorage.setItem('vv-sn-top', String(S.top)); } catch { /* private window */ } topLight(); });
  $('sn-stand').addEventListener('input', e => { S.stand = Number(e.target.value); place(); poke(); });
  $('sn-turn').addEventListener('input', e => { S.turn = Number(e.target.value); place(); poke(); });
  $('sn-photo').addEventListener('click', () => (S.photo ? photoOff() : photoOn()));
  document.documentElement.toggleAttribute('data-no-gpu', !navigator.gpu);      // no Photo mode in this browser: a phone's row leaves the button out
  $('sn-photo-tab').addEventListener('click', () => { if (!STUDIO && UPRIGHT.matches) sheet(true); $('sn-photo').scrollIntoView({block: 'center'}); $('sn-photo').click(); });
  $('sn-save-picture').addEventListener('click', savePicture);
  for (const kind of ['car', 'person']) $('sn-file-' + kind).addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { await showModel(await f.arrayBuffer(), kind, f.name); } catch (err) { msg('Couldn’t read that file: ' + (err?.message || err)); }
  });
  const bare = b => { $('sn').classList.toggle('bare', b); $('sn-show').hidden = !b; if (!STUDIO) frameDock(); };
  // The editor hid the whole panel; this opens it beside the edit list.
  const scene = on => { document.documentElement.toggleAttribute('data-scene-open', on); $('sn-panel').inert = !on; $('sn-panel').hidden = !on; $('sn-scene-tab')?.setAttribute('aria-pressed', String(on)); };
  $('sn-scene-tab')?.addEventListener('click', () => scene(!document.documentElement.hasAttribute('data-scene-open')));
  // Vice Studio on its own, on a phone held upright: the panel is a sheet, shut until More is pressed, so that the
  // picture has the screen
  const sheet = on => { document.documentElement.toggleAttribute('data-scene-open', on); $('sn-panel-tab').setAttribute('aria-expanded', String(on)); frameDock(); };
  $('sn-panel-tab').addEventListener('click', () => sheet(!document.documentElement.hasAttribute('data-scene-open')));
  $('sn-hide').addEventListener('click', () => STUDIO ? scene(false) : UPRIGHT.matches ? sheet(false) : bare(true));
  $('sn-ba').addEventListener('click', () => before(!(S.baBusy ? S.baWant : S.before)));
  $('sn-show').addEventListener('click', () => bare(false));
  viewBar();
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT') return;      // answered by the editor's lists (studio-dock.js keys)
    if (!STUDIO && (e.key === 'h' || e.key === 'H')) bare(!$('sn').classList.contains('bare'));
    if (STUDIO && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'l' || e.key === 'L')) scene(!document.documentElement.hasAttribute('data-scene-open'));
    if (STUDIO && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'p' || e.key === 'P')) $('sn-sc-photo').click();
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'e' || e.key === 'E')) S.edit?.show(!S.edit.open);
    if ((e.key === 'b' || e.key === 'B') && !$('sn-babox').hidden) before(!(S.baBusy ? S.baWant : S.before));
    const v = {1: 'hero', 2: 'side', 3: 'front', 4: 'rear', 5: 'wheel-front', 6: 'wheel-rear', 7: 'top'}[e.key];
    if (v) view(v);
  });
}

// THE VIEW BAR while a car is edited: camera, place, lamps, turntable and Before, the showroom panel's own
// controls pressed from here (that panel is put away in the editor). Kept in step with them both ways
function viewBar() {
  const bar = $('sn-scene'), pop = $('sn-scene-pop'), pl = $('sn-sc-place');
  if (!bar) return;
  const open = on => { pop.hidden = !on; pl.setAttribute('aria-expanded', String(on)); };
  pl.addEventListener('click', e => { e.stopPropagation(); open(pop.hidden); });
  pop.addEventListener('click', e => { if (e.target.closest('[data-env]')) open(false); });
  addEventListener('pointerdown', e => { if (!pop.hidden && !e.target.closest('#sn-scene-pop, #sn-sc-place')) open(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  const tog = (id, box) => $(id).addEventListener('click', () => { const c = $(box); c.checked = !c.checked; c.dispatchEvent(new Event('change')); tick(); });
  tog('sn-sc-lamps', 'sn-lamps');
  tog('sn-sc-spin', 'sn-spin');
  // a phone has one button for the camera: the next view of the car with every press
  let turnAt = 0;
  if (STUDIO) initPhoto({$, frame: on => { S.shoot = on; frameDock(); }, strong: () => S.level === 'full' && !!renderer?.backend?.isWebGPUBackend});
  if (STUDIO) initPad({press: padKey, used: on => dispatchEvent(new CustomEvent('vc-pad', {detail: on})), turn(x, y) {
    if (S.photo) return;
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    controls.dispatchEvent({type: 'start'});                 // as when a hand takes the car: a flight of the camera ends
    s.theta -= x * 0.04; s.phi = Math.min(controls.maxPolarAngle, Math.max(0.15, s.phi - y * 0.025));
    camera.position.copy(controls.target).add(V3().setFromSpherical(s));
    controls.update(); poke();
  }});
  // one press of a controller, as the key it stands for (studio-dock.js keys, studio-photo.js)
  function padKey(k) {
    const send = key => document.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}));
    if (k === 'Y') return $('sn-sc-photo').click();
    if (S.shoot && k !== 'Escape') {
      const bs = [...$('vc-photo').querySelectorAll('button')].filter(b => !b.hidden), i = Math.max(0, bs.indexOf(document.activeElement));
      if (k === 'A') bs[i].click(); else if (/^Arrow/.test(k)) bs[(i + (/Right|Down/.test(k) ? 1 : -1) + bs.length) % bs.length].focus();
      return;
    }
    const open = document.querySelector('.vc-part:not([hidden])'), ask = open?.querySelector('.vc-p-exp:not([hidden])');
    if (k === 'A') return ask ? ask.click() : send(open ? 'Escape' : 'Enter');       // the lit tile is on the car already: A is done with it
    send(k);
  }
  $('sn-sc-cam').addEventListener('click', () => { const vs = [...bar.querySelectorAll('[data-view]:not([hidden])')]; if (vs.length) vs[turnAt = (turnAt + 1) % vs.length].click(); });
  $('sn-sc-ba').addEventListener('click', () => { $('sn-ba').click(); setTimeout(tick, 50); });
  function tick() {
    $('sn-sc-lamps').setAttribute('aria-pressed', String($('sn-lamps').checked));
    $('sn-sc-spin').setAttribute('aria-pressed', String($('sn-spin').checked));
    $('sn-sc-ba').hidden = $('sn-babox').hidden;
    $('sn-sc-ba').setAttribute('aria-pressed', $('sn-ba').getAttribute('aria-pressed') || 'false');
    $('sn-sc-place-n').textContent = PLACE_NAME[S.place] || 'Place';
  }
  tick();
  new MutationObserver(tick).observe($('sn-panel'), {attributes: true, subtree: true, attributeFilter: ['aria-pressed', 'hidden']});
  for (const id of ['sn-lamps', 'sn-spin']) $(id).addEventListener('change', tick);
  setInterval(tick, 1500);     // the turntable stops by itself when the camera is moved
}

start().catch(e => { console.error('Vice Studio', e); msg('Vice Studio couldn’t start: ' + (e?.message || e)); });
