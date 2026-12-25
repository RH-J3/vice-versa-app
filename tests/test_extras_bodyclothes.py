# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Clothes that follow the body's shape in the 3D view of Body sliders (ui/body-cloth.js, ui/body-preview.js): on a small
made-up figure with a skirt on a rig bone of its own, as the game's skirts have one."""
import shutil
import unittest
from pathlib import Path

import nodescript

ROOT = Path(__file__).resolve().parents[1]
CHECK = r"""
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(p, 'utf8'), load = code => import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const THREE = globalThis.THREE = await load(read('ui/vendor/three/build/three.module.min.js'));
const {followBody, followSoon} = await load(read('ui/body-cloth.js'));
const isSkin = m => m.name === 'skin';
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);      // (never a difference of thousands of numbers)

// a tube of skin or cloth about the y axis: how(angle, y) gives its radius there
function tube({low, high, how, name, bones, inverses, weigh, rim = 0, step = .015, round = 60}) {
  const P = [], N = [], I = [], W = [], T = [], rows = Math.round((high - low) / step), put = (a, y, r, n) => {
    P.push(r * Math.sin(a), y, r * Math.cos(a)); N.push(...n);
    const w = weigh(a, y); I.push(0, 1, 0, 0); W.push(1 - w, w, 0, 0);
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i < round; i++) { const a = i / round * 2 * Math.PI, y = low + (high - low) * j / rows; put(a, y, how(a, y), [Math.sin(a), 0, Math.cos(a)]); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < round; i++) { const a = j * round + i, b = j * round + (i + 1) % round; T.push(a, b, a + round, b, b + round, a + round); }
  if (rim) for (const y of [low, high]) {                      // the cloth's own thickness: a flat edge facing up or down
    const s = P.length / 3;
    for (let i = 0; i < round; i++) { const a = i / round * 2 * Math.PI; put(a, y, how(a, y), [0, y === high ? 1 : -1, 0]); put(a, y, how(a, y) - rim, [0, y === high ? 1 : -1, 0]); }
    for (let i = 0; i < round; i++) { const a = s + i * 2, b = s + (i + 1) % round * 2; T.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(T);
  const mat = new THREE.MeshStandardMaterial(); mat.name = name;
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  return mesh;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const back = (a, y) => smooth(.2, .9, -Math.cos(a)) * smooth(-.24, -.1, y) * smooth(.12, .02, y);      // the part a body slider moves
const hollow = a => .15 - .03 * smooth(.22, .06, Math.abs(a - Math.PI));                         // a groove down the middle of the back
function figure({off = .012, rim = 0, top = .1, low = -.25} = {}) {
  const root = new THREE.Object3D(), hip = new THREE.Bone(), rear = new THREE.Bone(), rig = new THREE.Bone();
  hip.name = 'SKEL_Pelvis'; rear.name = 'BM_Rear'; rig.name = 'GM_L01_Skirt';
  root.add(hip); hip.add(rear, rig); rear.position.set(0, -.05, -.1); rig.position.set(0, -.1, 0);
  root.updateMatrixWorld(true);
  const inverse = b => b.matrixWorld.clone().invert(), home = b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()];
  const skin = tube({low: -.6, high: .35, how: hollow, name: 'skin', bones: [hip, rear], inverses: [hip, rear].map(inverse), weigh: back});
  const skirt = tube({low, high: top, how: () => .15 + off, name: 'cloth', bones: [hip, rig], inverses: [hip, rig].map(inverse), weigh: () => 1, rim});
  root.add(skin, skirt);
  rig.userData.sgRest = home(rig);                             // a piece's own bone, hung on the figure's
  // the figure's own shape: its rest isn't the pose it was modelled in
  rear.position.z -= .01; rear.scale.setScalar(1.05);
  const bones = new Map([hip, rear].map(b => [b.name, b])), base = {root, bones, rest: new Map([...bones].map(([n, b]) => [n, home(b)]))};
  return {base, skin, skirt, rear};
}
const wide = {bones: {BM_Rear: {t: [0, -.05, -.17], s: [1.5, 1.2, 1.4]}}};
// where a mesh's points stand with the shape on the bones
function placed(F, mesh, pose) {
  const {base, rear} = F, x = pose?.bones.BM_Rear, r = base.rest.get('BM_Rear');
  rear.position.copy(r[0]); rear.scale.copy(r[2]);
  if (x) { rear.position.fromArray(x.t); rear.scale.fromArray(x.s); }
  base.root.updateMatrixWorld(true); mesh.skeleton.update();
  const {position} = mesh.geometry.attributes, out = [];
  for (let i = 0; i < position.count; i++) out.push(mesh.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(position, i)));
  return out;
}
// how many places of the cloth's height the skin comes out of it at the back
function through(F, pose) {
  const C = placed(F, F.skirt, pose), S = placed(F, F.skin, pose), far = P => {
    const best = new Map();
    for (const p of P) { if (p.y < -.22 || p.y > .06 || p.z > 0) continue; const k = Math.round(Math.atan2(p.x, -p.z) / .11) + ',' + Math.round(p.y / .02), d = Math.hypot(p.x, p.z); if (d > (best.get(k) || 0)) best.set(k, d); }
    return best;
  };
  const cloth = far(C), skin = far(S);
  let n = 0;
  for (const [k, d] of skin) if (cloth.has(k) && d > cloth.get(k) + .002) n++;
  return n;
}
const covered = F => { const {position} = F.skin.geometry.attributes, out = []; F.skin.userData.sgCover.forEach((c, i) => { if (c) out.push([Math.atan2(position.getX(i), position.getZ(i)), position.getY(i)]); }); return out; };

// the skirt stands still without a shape, follows one, and is exactly itself again after it
let F = figure(), first = F.skirt.geometry.attributes.position, light = F.skirt.geometry.attributes.normal, C = followBody(THREE, F.base, [F.skirt], {isSkin});
assert.equal(through(F, null), 0);
assert.ok(through(F, wide) > 20, 'the shape comes through a skirt that stays');
assert.equal(C.shape(null), 0);
assert.ok(F.skirt.geometry.attributes.position === first);
assert.ok(C.shape(wide) > 100);
assert.ok(F.skirt.geometry.attributes.position !== first);
assert.equal(through(F, wide), 0);
for (const a of [F.skirt.geometry.attributes.position, F.skirt.geometry.attributes.normal]) assert.ok(a.array.every(Number.isFinite));
const N = F.skirt.geometry.attributes.normal;
for (let i = 0; i < N.count; i++) assert.ok(Math.abs(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) - 1) < .01);
C.shape({bones: {}});
assert.ok(F.skirt.geometry.attributes.position === first);
assert.ok(F.skirt.geometry.attributes.normal === light);
// a front that no slider moves stays where it was
C.shape(wide);
{ const now = F.skirt.geometry.attributes.position; for (let i = 0; i < now.count; i++) if (first.getZ(i) > .1) assert.ok(Math.abs(now.getZ(i) - first.getZ(i)) < 1e-6); }

// skin well under cloth isn't drawn, the hollow of the back with it; never any beside a hem, a waistband or a neckline
for (const off of [.004, .012, .05]) for (const rim of [0, .008]) {
  F = figure({off, rim}); C = followBody(THREE, F.base, [F.skirt], {isSkin});
  const under = covered(F), ys = under.map(p => p[1]);
  assert.ok(under.length > 300, off + ' ' + rim + ': ' + under.length);
  assert.equal(C.skin.covered, under.length);
  assert.ok(Math.min(...ys) > -.25 + .01 && Math.max(...ys) < .1 - .02, off + ' ' + rim + ': ' + Math.min(...ys) + ' ' + Math.max(...ys));
  assert.ok(under.some(([a, y]) => Math.abs(Math.abs(a) - Math.PI) < .06 && Math.abs(y + .08) < .03), 'the hollow');
}
// see-through cloth and pieces that don't count (shoes, jewellery) follow as well, the skin under them stays
F = figure(); F.skirt.material.alphaTest = .5; C = followBody(THREE, F.base, [F.skirt], {isSkin});
assert.equal(C.skin.covered, 0); C.shape(wide); assert.equal(through(F, wide), 0);
F = figure(); C = followBody(THREE, F.base, [F.skirt], {isSkin, covers: () => false}); assert.equal(C.skin.covered, 0);
// what was covered before (a sleeve) stays so
F = figure(); F.skin.userData.sgCover = new Uint8Array(F.skin.geometry.attributes.position.count); F.skin.userData.sgCover[3] = 1;
followBody(THREE, F.base, [F.skirt], {isSkin}); assert.equal(F.skin.userData.sgCover[3], 1);

// a slice at a time: the same clothes, the page breathes in between, and a new pick stops it
const A = figure(), B = figure(), one = followBody(THREE, A.base, [A.skirt], {isSkin});
let rests = 0;
const two = await followSoon(THREE, B.base, [B.skirt], {isSkin}, {slice: -1, rest: async () => { rests++; }});
assert.ok(rests > 10);
one.shape(wide); two.shape(wide);
assert.ok(same(B.skirt.geometry.attributes.position.array, A.skirt.geometry.attributes.position.array));
assert.ok(same(B.skin.userData.sgCover, A.skin.userData.sgCover));
const stop = new AbortController();
F = figure();
await assert.rejects(followSoon(THREE, F.base, [F.skirt], {isSkin, signal: stop.signal}, {slice: -1, rest: async () => stop.abort()}), {name: 'AbortError'});
assert.equal(F.skirt.geometry.attributes.position.isBufferAttribute, true);
assert.ok(!F.skin.userData.sgCover);

// the page's side: a piece without joints hangs on the bone under it, and a shape goes to the clothes with the body
globalThis.look = {isSkin};
const preview = await load(read('ui/body-preview.js').replace("import * as THREE from 'three';", '').replace(/^import .* from '\.\/.*';.*$/gm, ''));
F = figure();
const watch = new THREE.Group(); watch.add(new THREE.Mesh(new THREE.BoxGeometry(.02, .02, .02), new THREE.MeshBasicMaterial()));
watch.position.set(0, -.05, -.17); F.base.root.add(watch);
assert.equal(preview.hang(F.base.root, watch)?.name, 'BM_Rear');
placed(F, F.skin, wide);
assert.ok(watch.getWorldPosition(new THREE.Vector3()).z < -.2);
assert.ok(preview.hang(F.base.root, F.skirt) === null);
const lonely = new THREE.Group(); assert.ok(preview.hang(F.base.root, lonely) === null);
lonely.add(watch.children[0].clone()); lonely.position.set(3, 0, 0); assert.ok(preview.hang(F.base.root, lonely) === null);
const calls = [];
preview.wearShape({setPose: (p, draw) => calls.push(['body', p, draw]), base: {cloth: {shape: p => calls.push(['cloth', p])}}, render: () => calls.push(['draw'])}, wide);
assert.deepEqual(calls, [['body', wide, false], ['cloth', wide], ['draw']]);
preview.wearShape({setPose() {}, base: null, render() {}}, wide);
"""


class BodyClothes(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Node.js is required')
    def test_clothes_follow_the_shape(self):
        nodescript.run(['node', '--input-type=module', '-e', CHECK], cwd=ROOT, check=True)

    def test_page_uses_it(self):
        app = (ROOT / 'ui/app.js').read_text(encoding='utf-8')
        page = (ROOT / 'ui/body-preview.js').read_text(encoding='utf-8')
        self.assertIn('B3_WEAR = preview.wearShape', app)
        self.assertIn('B3_WEAR(B3.viewer, B3_POSE(', app)
        self.assertIn('viewer.base.cloth = await followSoon(', page)

    def test_a_lost_view_comes_back_plain(self):
        app = (ROOT / 'ui/app.js').read_text(encoding='utf-8')
        self.assertIn("quality: q === 'simple' && !B3.plain ? 'web' : q", app)
        self.assertIn('if (smooth) B3.plain = true;', app)


if __name__ == '__main__':
    unittest.main()
