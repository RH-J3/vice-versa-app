// Save Garage - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
import * as THREE from 'three';
import * as hair from './wardrobe/viewer-hair.js';
import * as fit from './wardrobe/viewer-fit.js';
import * as look from './wardrobe/viewer-look.js';
import {greenUp} from './wardrobe/avatar-stream.js';
import * as npc from './wardrobe/viewer-npc.js';
import {bodyPose} from './body3d.js';
import {followSoon} from './body-cloth.js';                  // EXTRAS

// The Wardrobe's +1/-1 files are absolute local transforms, each exported
// against neutral. Subtract neutral first: applying a whole file directly
// would reset unrelated parts of Lucia's or Jason's preset.
export function controlName(label) {
  const [group, part] = label.split(': ');
  if (group === 'Muscle' || group === 'Weight') {
    return 'gc' + group.toLowerCase() + (part === 'obliques' ? 'muffin' : part.replaceAll(' ', ''));
  }
  return ({
    'Chest: height': 'gcchestheight', 'Chest: lift': 'gcbreastheight',
    'Breasts: spacing': 'gcbreastspacing', 'Breasts: plastic': 'gcplasticbreasts',
    'Belly: roundness': 'gcbellyround', 'Chest: volume': 'gcbreasts', 'Butt: shape': 'gcbutt',
    'Hip: height': 'gchipheight', 'Thigh: upper width': 'gchipwidth'
  })[label];
}

export function poseDelta(rest, neutral, target) {
  const changes = new Map();
  for (const key of new Set([...Object.keys(neutral), ...Object.keys(target)])) {
    const home = rest.get(key);
    if (!home) continue;
    const read = (pose, field, i) => {
      const v = pose[key]?.[field];
      if (!v) return home[i].clone();
      if (!Array.isArray(v) || v.length !== (i === 1 ? 4 : 3) || !v.every(Number.isFinite)) throw new Error('Invalid pose');
      return home[i].clone().fromArray(v);
    };
    const t = read(target, 't', 0).sub(read(neutral, 't', 0));
    const r = read(target, 'r', 1).normalize().multiply(read(neutral, 'r', 1).normalize().invert());
    const s = read(target, 's', 2).divide(read(neutral, 's', 2));
    if (!s.toArray().every(x => Number.isFinite(x) && x > 0)) continue;
    if (t.lengthSq() < 1e-12 && Math.abs(r.w) > 1 - 1e-12 && s.toArray().every(x => Math.abs(x - 1) < 1e-6)) continue;
    changes.set(key, {t, r, s});
  }
  return changes;
}

export function blendPose(rest, deltas, amounts) {
  const mixed = new Map(), fallback = {};
  // Fixed order makes overlapping rotations independent of the drag order.
  for (const label of Object.keys(amounts).sort()) {
    const value = amounts[label], control = controlName(label);
    if (!control || !Number.isFinite(value) || !value || Math.abs(value) > 1) continue;
    const minus = value < 0 && deltas.has(control + '-1');
    const delta = deltas.get(control + (minus ? '-1' : '+1'));
    if (!delta?.size) { fallback[label] = value; continue; }
    const w = minus ? -value : value;
    for (const [key, change] of delta) {
      if (!rest.has(key)) continue;
      if (!mixed.has(key)) mixed.set(key, rest.get(key).map(v => v.clone()));
      const [t, r, s] = mixed.get(key);
      t.addScaledVector(change.t, w);
      const q = new THREE.Quaternion().slerp(change.r, Math.abs(w));
      r.premultiply(w < 0 ? q.invert() : q);
      // When only +1 exists, mirror the relative scale by its reciprocal.
      const scale = new THREE.Vector3(1, 1, 1).lerp(change.s, Math.abs(w));
      if (w < 0) s.divide(scale); else s.multiply(scale);
    }
  }
  const bones = {};
  for (const [key, [t, r, s]] of mixed) bones[key] = {t: t.toArray(), r: r.toArray(), s: s.toArray()};
  return {bones, fallback};
}

// Fetch the same controls regardless of a save's contents. Prioritise chest
// controls, limit concurrent downloads and cancel on character change.
const controlCache = new Map();
async function loadControls(urls, rest, signal, ready) {
  if (!urls?.neutral) return;
  async function read(url) {
    if (controlCache.has(url)) return controlCache.get(url);
    const response = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', signal});
    if (!response.ok) throw new Error('Pose unavailable');
    const {bones} = await response.json();
    if (!bones || typeof bones !== 'object') throw new Error('Missing pose bones');
    if (controlCache.size >= 128) controlCache.delete(controlCache.keys().next().value);
    controlCache.set(url, bones);
    return bones;
  }
  const neutral = await read(urls.neutral);
  const keys = Object.keys(urls).filter(k => /^gc(?:weight[a-z]+|muscle[a-z]+|chestheight|breastheight|breasts|breastspacing|plasticbreasts|bellyround|butt|hipheight|hipwidth)[+-]1$/.test(k))
    .sort((a, b) => Number(/chest|breast/.test(b)) - Number(/chest|breast/.test(a)));
  async function next() {
    while (keys.length && !signal.aborted) {
      const key = keys.shift();
      try {
        const delta = poseDelta(rest, neutral, await read(urls[key]));
        if (!signal.aborted) ready(key, delta);
      } catch { /* Missing files retain the geometric estimate. */ }
    }
  }
  await Promise.all(Array.from({length: 4}, next));
}

const clamp = x => Math.max(0, Math.min(1, x));

// Some garments carry almost none of the fine chest weights. For close-fitting
// tops, transfer the underlying surface weights once in bind space. Retain the
// original rig at hems and wherever the fabric is far from the skin.
function fitChest(root, garments, rig = null) {
  const cell = .045, grid = new Map();
  const key = (x, y, z) => (x * 1024 + y) * 1024 + z;
  const index = p => [p.x, p.y, p.z].map(x => Math.floor(x / cell));
  const point = (o, i) => new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.bindMatrix);
  root.traverse(o => {
    if (!o.isSkinnedMesh || ![].concat(o.material).some(look.isSkin)) return;
    const {skinIndex, skinWeight, position} = o.geometry.attributes;
    const flags = o.skeleton.bones.map(b => /Breast|Pectoralis|Cleavage|Sternum|BraStrap|PecUpper/.test(b.name));
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (flags[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
      if (w < .01) continue;
      const p = point(o, i), id = key(...index(p));
      if (Math.abs(p.x) > .155 || p.z < .035) continue;
      if (!grid.has(id)) grid.set(id, []);
      grid.get(id).push({p, i, skinIndex, skinWeight, skeleton: o.skeleton});
    }
  });
  if (!grid.size) return;
  for (const garment of garments) garment.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (rig && ![].concat(o.material).some(look.isSkin)) return;
    const g = o.geometry, {skinIndex, skinWeight, position} = g.attributes;
    const bones = [...o.skeleton.bones], inverses = [...o.skeleton.boneInverses];
    const ids = new Map(), indices = new Uint16Array(position.count * 4), weights = new Float32Array(indices.length);
    for (let i = 0; i < position.count; i++) {
      const p = point(o, i), [a, b, c] = index(p), nearby = [];
      for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) {
        const group = grid.get(key(x, y, z));
        if (group) for (const v of group) {
          const d = v.p.distanceToSquared(p);
          if (d < cell * cell) nearby.push({v, d});
        }
      }
      const mix = new Map();
      const add = (id, w) => mix.set(id, (mix.get(id) || 0) + w);
      const closest = nearby.sort((x, y) => x.d - y.d).slice(0, 4);
      const f = closest.length ? clamp((cell - Math.sqrt(closest[0].d)) / .022) *
        clamp((.172 - Math.abs(p.x)) / .035) : 0;
      for (let k = 0; k < 4; k++) add(skinIndex.getComponent(i, k), (1 - f) * skinWeight.getComponent(i, k));
      const sum = closest.reduce((s, x) => s + 1 / (x.d + 1e-5), 0);
      for (const {v, d} of closest) for (let k = 0; k < 4; k++) {
        const j = v.skinIndex.getComponent(v.i, k), source = v.skeleton.bones[j];
        const bone = rig ? rig.get(source.name) : source;
        if (!bone) continue;
        if (!ids.has(bone)) {
          ids.set(bone, bones.length);
          bones.push(bone);
          inverses.push(rig ? bone.matrixWorld.clone().invert() : v.skeleton.boneInverses[j]);
        }
        add(ids.get(bone), f * v.skinWeight.getComponent(v.i, k) / ((d + 1e-5) * sum));
      }
      const top = [...mix].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const total = top.reduce((s, pair) => s + pair[1], 0);
      if (!(total > 0)) {
        for (let k = 0; k < 4; k++) {
          indices[i * 4 + k] = skinIndex.getComponent(i, k);
          weights[i * 4 + k] = skinWeight.getComponent(i, k);
        }
        continue;
      }
      top.forEach(([id, w], k) => { indices[i * 4 + k] = id; weights[i * 4 + k] = w / total; });
    }
    if (!ids.size) return;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    o.bind(new THREE.Skeleton(bones, inverses), o.bindMatrix);
  });
}

// Read only the Wardrobe's validated character assets. A staged player-model
// hash may identify the same entry as a named Character look.
let indexCache;
async function resolveCharacter(character, who, assets, model) {
  if (model === 'own') return character;
  if (!assets?.base || model === 'mixed') return null;
  const path = /^(?!.*\.\.)[A-Za-z0-9_./-]+\.json$/.test(assets.npc) ? assets.npc : npc.INDEX;
  const url = new URL(path, assets.base).href;
  if (!url.startsWith(assets.base)) return null;
  if (indexCache?.url !== url) {
    const data = fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(20000)})
      .then(r => { if (!r.ok) throw new Error('No NPC index'); return r.json(); })
      .then(async doc => ({doc, parsed: npc.withMore(npc.readIndex(doc, assets.base), await npc.loadMore(), assets.base)}));       // (EXTRAS: withMore)
    indexCache = {url, data};
  }
  const current = indexCache;
  const {doc, parsed} = await current.data.catch(error => {
    if (indexCache === current) indexCache = null;
    throw error;
  });
  let id = model;
  if (model.startsWith('#')) {
    const hash = model.slice(1).toLowerCase().replace(/^0x/, '');
    id = Object.keys(parsed?.[who] || {}).find(k => doc.looks[who][k].hash === hash);
  }
  const selected = npc.charFor(character, parsed?.[who]?.[id]), file = doc.looks[who][id];
  // Several NPC exports have only eyebrows. Keep those and attach just the
  // player's scalp strands in that case.
  if (selected && file && !selected.hairs && !file.hair?.pieces?.some(p => p.slot === 'hair')) {
    selected.scalp = character.hair;
  }
  return selected;
}

// Keep the shipped scale approximation for controls without a usable rig export.
// A control contributes through exactly one of the two paths, including while loading.
export function previewPose(rest, deltas, values) {
  const {bones, fallback} = blendPose(rest, deltas, values);
  for (const [name, {s}] of Object.entries(bodyPose(fallback).bones)) {
    if (bones[name]) bones[name].s = bones[name].s.map((v, i) => v * s[i]);
    else bones[name] = {s};
  }
  return {bones};
}

// The control files are sparse, absolute PLAYER poses. For a bone omitted by
// neutral, subtract the player's rest transform even when viewing an NPC.
// Otherwise the difference between two characters becomes part of the slider.
const referenceRigs = new WeakMap();
function rememberRig(root, player) {
  const reference = new Map();
  root.traverse(b => {
    if (b.isBone && !reference.has(b.name)) reference.set(b.name, [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  });
  referenceRigs.set(player, reference);
  return reference;
}

async function referenceRig(viewer, player, signal, disposeTree) {
  if (referenceRigs.has(player)) return referenceRigs.get(player);
  const root = await viewer.open(player.base.web, {signal});
  try {
    return rememberRig(root, player);
  } finally { disposeTree(root); }
}

export function bindControls(viewer, player, signal, redraw, disposeTree) {
  const {rest} = viewer.base, deltas = new Map();
  let pending = false;
  referenceRig(viewer, player, signal, disposeTree).then(reference => loadControls(player.poses, reference, signal, (key, delta) => {
    deltas.set(key, delta);
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (!signal.aborted) redraw();
      });
    }
  })).catch(() => {}); // No neutral file: retain bodyPose.
  return values => previewPose(rest, deltas, values);
}

// EXTRAS: a dark room, one warm lamp in front and a pink and a blue one behind the figure, so that dark hair and black
// clothes keep an edge (never an orange one: light clothes look like bare skin in it). The lamps stay where they are for
// the eye while the figure turns.
export function lightStage(v) {
  v.scene.environmentIntensity = .46;
  v.key.color.set(0xfff1e4); v.key.intensity = 2.5; v.key.position.set(2.4, 3.6, 3.4);
  v.fill.color.set(0xb9a8ff); v.fill.intensity = .5;
  v.rim.color.set(0xff5fae); v.rim.intensity = 2.8; v.rim.position.set(-2.8, 2.4, -2.6);
  const cool = new THREE.DirectionalLight(0x6f9bff, 2.6);
  cool.position.set(3, 2, -2.4);
  v.lights.add(cool, cool.target);
}
export function turnLamps(v) {
  if (v.lights && v.controls) v.lights.rotation.y = v.controls.getAzimuthalAngle() - .21;
}
// the hair takes the room's light as the Outfit editor's does (viewer.js syncShared)
function hairLight(v, shared) {
  const e = v.scene.environment ? v.scene.environmentIntensity ?? 1 : 0;
  shared.sgAmbient.value.setScalar(.05 + .3 * e);
  shared.sgSky.value.setRGB(.1 + .42 * e, .11 + .44 * e, .13 + .48 * e);
}

// EXTRAS: the figure stands small here, and a hair is thinner than a dot: a little wider strands make whole locks of single
// dots, and a sheen and a soft edge keep dark hair from being one black patch
function soften(obj) {
  const done = new Set();
  obj.traverse(o => {
    const u = o.userData.sgHair && o.isMesh && !done.has(o.material) && o.material?.uniforms;
    if (!u?.sgWidth) return;
    done.add(o.material);
    u.sgWidth.value *= 1.6; u.sgSpec.value *= 4; u.sgTone.value *= 1.7;
    u.sgRim.value = new THREE.Color(.02, .016, .02);
  });
}

// EXTRAS: a body shape on the figure, with its clothes (body-cloth.js)
export function wearShape(viewer, pose) {
  viewer.setPose(pose, false);
  viewer.base?.cloth?.shape(pose);
  viewer.render();
}

// EXTRAS: a piece without joints of its own (a bracelet, a watch) hangs on the bone under it, as it was modelled there
export function hang(root, obj) {
  let joints = false;
  obj.traverse(o => { if (o.isSkinnedMesh) joints = true; });
  if (joints) return null;
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return null;
  const mid = box.getCenter(new THREE.Vector3()), p = new THREE.Vector3();
  let near = .04, skin = null, at = 0;                          // (20 cm)
  root.traverse(o => {
    if (!o.isSkinnedMesh || ![].concat(o.material).some(look.isSkin)) return;
    const {position} = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const d = p.fromBufferAttribute(position, i).distanceToSquared(mid);
      if (d < near) { near = d; skin = o; at = i; }
    }
  });
  if (!skin) return null;
  const {skinIndex, skinWeight} = skin.geometry.attributes;
  let k = 0;
  for (let n = 1; n < 4; n++) if (skinWeight.getComponent(at, n) > skinWeight.getComponent(at, k)) k = n;
  const joint = skinIndex.getComponent(at, k), bone = skin.skeleton.bones[joint];
  new THREE.Matrix4().multiplyMatrices(skin.skeleton.boneInverses[joint], obj.matrixWorld).decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
  return bone;
}

// A long sleeve can leave the swapped model's upper arm visible around
// the silhouette. Use the viewer's coverage mask only inside the sleeve.
function coverSleeves(root, jacket) {
  const p = new THREE.Vector3(), bands = new Map();
  // In the bind pose the arms extend along X. Require fabric in every
  // 4 cm band from shoulder to forearm before treating one as a sleeve.
  jacket.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const {position} = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix);
      if (p.y < 0) continue;
      const k = Math.round(p.x / .04);
      if (!bands.has(k)) bands.set(k, [Infinity, -Infinity]);
      const limits = bands.get(k);
      limits[0] = Math.min(limits[0], p.y);
      limits[1] = Math.max(limits[1], p.y);
    }
  });
  for (let k = 5; k <= 12; k++) if (!bands.has(k) || !bands.has(-k)) return;
  root.traverse(o => {
    if (!o.isSkinnedMesh || ![].concat(o.material).some(look.isSkin)) return;
    const {position} = o.geometry.attributes, mask = new Uint8Array(position.count);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix);
      if (p.y <= .04 || Math.abs(p.x) <= .17 || Math.abs(p.x) >= .47) continue;
      const band = bands.get(Math.round(p.x / .04));
      if (band && p.y > band[0] - .04 && p.y < band[1] + .04) mask[i] = 1;
    }
    o.userData.sgCover = mask;
  });
}

// A heel's shoe mesh already has an arch, but the exported bare foot is flat.
// Measure the sole below the ball of the foot in shared bind space. This also
// handles colour/print variants whose filenames are absent from HEELS.
export function heelDrop(sole, foot) {
  const gap = foot - sole;
  return gap > .032 && gap < .15 ? Math.min(.105, gap - .008) : 0;
}

function fitFeet(root, shoes) {
  if (!shoes.length) return false;
  const p = new THREE.Vector3();
  let fitted = false;
  root.traverse(o => {
    if (!o.isSkinnedMesh || ![].concat(o.material).some(look.isSkin)) return;
    const joint = name => {
      const i = o.skeleton.bones.findIndex(b => b.name === name);
      return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert());
    };
    const ankle = joint('SKEL_L_Foot'), toe = joint('SKEL_L_Toe0');
    if (!ankle || !toe || toe.z <= ankle.z) return;
    const pos = o.geometry.attributes.position;
    let floor = Infinity, sole = Infinity;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      if (Math.abs(p.z - toe.z) < .04) floor = Math.min(floor, p.y);
    }
    for (const shoe of shoes) shoe.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const a = mesh.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i).applyMatrix4(mesh.bindMatrix);
        if (Math.abs(p.z - toe.z) < .05) sole = Math.min(sole, p.y);
      }
    });
    const drop = heelDrop(sole, floor);
    if (!drop) return;
    const inverse = o.bindMatrix.clone().invert(), next = pos.clone();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      if (p.y >= ankle.y + .03) continue;
      const t = THREE.MathUtils.smoothstep(p.z, ankle.z - .01, toe.z + .018) *
        (1 - THREE.MathUtils.smoothstep(p.y, toe.y, ankle.y + .03));
      p.y -= drop * t;
      p.z -= drop * .76 * t;
      p.applyMatrix4(inverse);
      next.setXYZ(i, p.x, p.y, p.z);
    }
    // Keep the authored split normals and seams on the rest of the leg.
    o.geometry.setAttribute('position', next);
    fitted = true;
  });
  return fitted;
}

// Exported helper meshes can push the bounds far beyond the visible figure.
// Aim at the posed skeleton so the full-body presets and reset agree.
export function frameBody(v) {
  v.frame();
  const at = name => v.base.bones.get('SKEL_' + name)?.getWorldPosition(new THREE.Vector3());
  const head = at('Head'), left = at('L_Foot'), right = at('R_Foot'), hips = at('Pelvis');
  if (!v.home || !head || !left || !right || !hips) return;
  const feet = left.add(right).multiplyScalar(.5);
  const height = head.y - feet.y;
  if (height < .5) return;
  const target = v.home.target;
  target.copy(hips).lerp(head, .25);
  target.y = feet.y + height * .52;
  const distance = height * Math.max(.68, .29 / v.camera.aspect) / Math.tan(THREE.MathUtils.degToRad(v.camera.fov / 2));
  v.home.position.copy(target).addScaledVector(v.view, distance);
}

// Load a complete outfit before swapping the visible body. Keep all geometry
// local to this viewer: fitting a top must never change the Wardrobe's cache.
export async function dress(viewer, player, {who, model, pieces, assets, baked, tier, signal, disposeTree}) {
  const C = await resolveCharacter(player, who, assets, model);
  const corset = g => g.slot === 'accessory' && g.layer === 'f272ee21';           // EXTRAS: the 3D list keeps corsets there (viewer-dress.js)
  const slots = new Set(pieces.map(g => (corset(g) ? 'top' : g.slot)));
  if (!C || (!baked && !slots.has('full') && !(slots.has('bottom') && (who === 'jason' || slots.has('top') || slots.has('outer'))))) {
    throw Object.assign(new Error('No complete model'), {code: 'none'});
  }
  const pending = new Set();
  async function open(src) {
    signal.throwIfAborted();
    const obj = await viewer.open(src, {signal});
    pending.add(obj);
    signal.throwIfAborted();
    look.fixNormals(obj, greenUp(src.url));
    look.fixTangents(THREE, obj);
    return obj;
  }
  try {
    const root = await open(tier(baked?.src || C.base));
    const clothes = [];
    for (const g of pieces) clothes.push(await open(tier(g.src)));
    look.weldSeams(THREE, root);
    look.markInset(THREE, root);
    look.patchTree(THREE, root, look.pieceUniforms(THREE), {base: true});
    look.closeFace(THREE, root);
    if (C.npc) { look.dropCaps(root); if (C.base.web?.sit) look.seat(THREE, root, C.base.web.sit); look.tintIris(THREE, root, C.hue); }
    const heels = fitFeet(root, clothes.filter((_, i) => pieces[i].slot === 'feet'));
    viewer.useBase(root, {meshLayers: baked ? {} : C.layers});
    pending.delete(root);
    if (C === player && !baked) referenceRigs.set(player, viewer.base.rest);
    // Some swaps keep the same joints but weight the torso to a much coarser
    // set of bones. Transfer the player's finer weights in bind space without
    // replacing the swap's geometry, skeleton, textures or rest proportions.
    if (who === 'lucia' && C !== player && !baked) {
      try {
        const source = await open(tier(player.base));
        rememberRig(source, player);
        root.updateMatrixWorld(true);
        fitChest(source, [root], viewer.base.bones);
      } catch { signal.throwIfAborted(); }
    }
    const jacket = clothes[pieces.findIndex(g => g.slot === 'outer' || g.slot === 'full')];
    if (jacket) coverSleeves(root, jacket);
    const covered = new Set(pieces.flatMap(g => (g.hides || []).map(([layer]) => layer)));
    root.traverse(o => {
      if (covered.has(o.userData.sgLayer)) for (const m of [].concat(o.material || [])) {
        if (m.userData.sgInset) m.userData.sgInset.value = slots.has('outer') ? .044 : slots.has('full') ? .028 : .015;
      }
    });
    clothes.forEach((obj, i) => {
      const {layer, hides, tint} = pieces[i];
      const uniforms = look.pieceUniforms(THREE);
      // Move only covered inner layers behind the outer garment in depth.
      const coveredBy = pieces.filter(g => g !== pieces[i] && g.hides?.some(([id, mask]) => id === layer && /[1-9a-f]/i.test(mask)));
      uniforms.sgInset.value = coveredBy.length ? .032 : 0;
      viewer.putSlot('fit-' + i, obj, {layer, hides, tint, defer: true});
      // putSlot may clone tinted materials. Patch the final instances.
      look.patchTree(THREE, obj, uniforms);
      pending.delete(obj);
    });
    if (who === 'lucia') fitChest(root, clothes.filter((_, i) => corset(pieces[i]) || ['top', 'outer', 'full'].includes(pieces[i].slot)));
    // EXTRAS: every piece follows the body's shape from here on (wearShape), and skin well under cloth isn't drawn
    try {
      viewer.base.cloth = await followSoon(THREE, viewer.base, clothes, {isSkin: look.isSkin, covers: (_, i) => corset(pieces[i]) || /^(top|bottom|full|outer)$/.test(pieces[i].slot), signal});
    } catch (e) { signal.throwIfAborted(); console.warn('3D: the clothes stay as they are', e); }
    for (const obj of clothes) hang(viewer.base.root, obj);                       // EXTRAS
    viewer.cull(false);
    const head = viewer.base.bones.get('SKEL_Head');
    // Parent strand files to the head in bind space so they follow stance and idle.
    const strands = baked ? baked.hair : C.hair;
    const face = strands?.hdp && tier(strands) === strands.hdp && strands.hdpFace;
    const more = (!baked && C.hairs || []).map(x => ({web: x.src.web, only: x.only, cut: x.slot === 'base-cut', onto: x.onto, full: x.full}));        // EXTRAS: a person made of two files
    let skin = null;
    for (const files of [C.scalp, face && {web: face}, strands, ...more]) {
      if (!files || !head) continue;
      try {
        const src = tier(files), obj = await open(src);
        const only = files === C.scalp ? ['hair'] : files.only;
        if (only) {
          const remove = [];
          obj.traverse(o => { if (o.isLine && !only.includes(hair.slotOf(o))) remove.push(o); });
          for (const line of remove) { line.removeFromParent(); disposeTree(line); }
        }
        if (C.npc && files !== C.scalp) {                      // (laid on this head: viewer-fit.js moveOnto)
          skin ||= fit.skinOf(THREE, viewer.base.root, look.isSkin, {inside: o => look.insideOf(THREE, o, look.hairline(who))});
          await fit.moveOnto(THREE, obj, files.onto || null, skin, hair.lineIndex, hair.slotOf, undefined, {full: files.full || fit.isBare(src.url)});
        }
        const shared = hair.sharedUniforms(THREE);
        viewer.renderer.getDrawingBufferSize(shared.sgRes.value);
        hairLight(viewer, shared);
        await hair.buildAll(THREE, obj, {shared, tier: src === files.hdp ? 'hdp' : src === files.hd ? 'hd' : 'web',
          phone: viewer.quality !== 'hd', msaa: viewer.quality !== 'simple'});
        signal.throwIfAborted();
        look.patchTree(THREE, obj, look.pieceUniforms(THREE), {shared, lod: hair.hairLod(THREE)});
        if (!baked && files !== C.scalp) obj.traverse(o => { if (o.userData.sgHair && o.isMesh) hair.setRamp(THREE, o, npc.rampFor(C.ramps, o.userData.sgHair, files.cut, o.geometry.userData.sgTold)); });
        soften(obj);                                             // EXTRAS
        head.attach(obj);
        pending.delete(obj);
      } catch { signal.throwIfAborted(); } // Hair is optional.
    }
    return heels;
  } finally {
    pending.forEach(disposeTree);
  }
}
