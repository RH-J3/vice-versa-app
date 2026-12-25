# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""A watch is worn on the wrist (viewer3d.js strapOn) and under a sleeve (viewer.js underCuff), though its file keeps it at the
character's feet. Made-up shapes only, in Node with the page's own three.js; no page, no graphics card."""
import unittest

from test_wardrobe3d_viewer import NODE, Sandbox, node, url

BODY = '''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), V = await import('./viewer3d.js'), fs = await import('node:fs');
const bone = (name, x = 0, y = 0, z = 0) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); return b; };
// rings of points round a line along x: r says how far out at (x, angle); each ring's points hang on one bone
function tube(xs, r, of, off = [0, 0, 0], n = 24) {
  const P = [], S = [], I = [];
  xs.forEach((x, j) => { for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n, [ry, rz] = r(x); P.push(off[0] + x, off[1] + ry * Math.cos(t), off[2] + rz * Math.sin(t)); S.push(of(x, t), 0, 0, 0); if (j) { const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } } });
  const g = new THREE.BufferGeometry(), v = P.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({length: v}, () => [1, 0, 0, 0]).flat(), 4)); g.setIndex(I);
  return g;
}
// an arm along x, its wrist joint at (0.6, 1.3, 0): 5 cm wide from front to back, 3.6 cm thick
function body(named = 'RB_L_Wrist01') {
  const root = new THREE.Group(), feet = bone('SKEL_ROOT'), arm = bone('SKEL_L_Forearm', 0.35, 1.3, 0), wrist = bone(named, 0.25, 0, 0);
  root.add(feet); feet.add(arm); arm.add(wrist); root.updateMatrixWorld(true);
  const o = new THREE.SkinnedMesh(tube([-0.2, -0.1, -0.05, 0, 0.05], () => [0.018, 0.025], x => (x < -0.06 ? 1 : 2), [0.6, 1.3, 0]), new THREE.MeshStandardMaterial());
  root.add(o); o.bind(new THREE.Skeleton([feet, arm, wrist]), new THREE.Matrix4());
  return {root, bones: new Map([feet, arm, wrist].map(b => [b.name, b])), rest: null, pose: null, stance: null};
}
// a watch as its file has it, lying at the feet: x along the arm, y to the two halves of the strap, z up to the glass
function watch(map = null) {
  const root = new THREE.Group(), feet = bone('SKEL_ROOT'), top = bone('Watch_Root'), parts = [bone('Watch_Case', 0, 0, 0.02), bone('Watch_Buckle', 0, 0, -0.02), bone('Watch_Strap_Top', 0, 0.02, 0), bone('Watch_Strap_Bottom', 0, -0.02, 0)];
  root.add(feet); feet.add(top); parts.forEach(b => top.add(b)); root.updateMatrixWorld(true);
  const on = (x, t) => { const y = Math.cos(t), z = Math.sin(t); return Math.abs(z) >= Math.abs(y) - 1e-6 ? (z > 0 ? 1 : 2) : (y > 0 ? 3 : 4); };
  const strap = new THREE.SkinnedMesh(tube([-0.01, 0, 0.01], () => [0.022, 0.022], on), new THREE.MeshStandardMaterial({name: 'dyed_1f8a0c11'}));
  const glass = new THREE.SkinnedMesh(tube([-0.01, 0, 0.01], () => [0.002, 0.002], () => 1, [0, 0, 0.03]), new THREE.MeshStandardMaterial({name: 'x_1f747353', transparent: true, map}));
  for (const o of [strap, glass]) { root.add(o); o.bind(new THREE.Skeleton([top, ...parts]), new THREE.Matrix4()); }
  return {root, strap, glass};
}
const viewer = base => Object.assign(Object.create(V.Viewer.prototype), {base, slots: new Map(), isSlotMesh: () => false});
const drawn = (o, i) => { o.updateWorldMatrix(true, false); o.skeleton.bones.forEach(b => b.updateWorldMatrix(true, false)); o.skeleton.update(); const p = new THREE.Vector3().fromBufferAttribute(o.geometry.getAttribute('position'), i); return o.applyBoneTransform(i, p).applyMatrix4(o.matrixWorld); };
const all = o => Array.from({length: o.geometry.getAttribute('position').count}, (_, i) => drawn(o, i));
'''


@unittest.skipUnless(NODE, 'Node.js is not installed')
class OnTheWrist(unittest.TestCase):
    def test_it_lies_round_the_wrist_and_goes_with_it(self):
        with Sandbox() as d:
            out = node(BODY + '''
const B = body(), W = watch(), v = viewer(B), was = all(W.strap).map(p => p.y).reduce((a, b) => Math.max(a, b));
B.root.add(W.root); const ok = v.bindToBase(W.root); B.root.updateMatrixWorld(true);
const at = all(W.strap), far = at.map(p => [p.x - 0.6, p.y - 1.3, p.z]), glass = all(W.glass).map(p => p.y - 1.3);
// where its four sides are: over the back of the hand (y) and to the front and the back of the arm (z)
const side = (k, s) => far.filter(p => Math.abs(p[3 - k]) < 0.004 && p[k] * s > 0).map(p => p[k] * s);
const sides = [side(1, 1), side(1, -1), side(2, 1), side(2, -1)].map(l => [Math.min(...l), Math.max(...l)]);
B.bones.get('SKEL_L_Forearm').rotation.z = -Math.PI / 2; B.root.updateMatrixWorld(true);
const down = all(W.strap), mid = down.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / down.length);
console.log(JSON.stringify({ok, was, x: [Math.min(...far.map(p => p[0])), Math.max(...far.map(p => p[0]))], sides, glass: Math.min(...glass.map(Math.abs)), up: glass[0] > 0, mid: mid.toArray(), marked: W.strap.userData.sgWatch && W.glass.userData.sgWatch, clear: W.glass.material.opacity}));
''', d)
        self.assertTrue(out['ok'] and out['marked'])
        self.assertLess(out['was'], 0.1, 'the file has it on the floor')
        self.assertTrue(-0.02 < out['x'][0] < out['x'][1] < 0.04, out['x'])
        # on each side it is just off the skin, however wide the wrist is there: 18 mm to the back of the hand, 25 mm to the sides
        for (near, far), skin in zip(out['sides'], (0.018, 0.018, 0.025, 0.025)):
            self.assertTrue(skin + 0.0002 < near and far < skin + 0.004, (out['sides'], skin))
        self.assertGreater(out['glass'], 0.018)
        x, y, z = out['mid']                       # the arm hangs down now: the watch is a forearm's length under the elbow
        self.assertTrue(abs(x - 0.35) < 0.01 and abs(y - 1.05) < 0.03 and abs(z) < 0.01, out['mid'])
        self.assertAlmostEqual(out['clear'], 0.15)

    def test_what_stays_as_it_is(self):
        """a body without that bone keeps the watch where the file has it; glass with a picture keeps how clear it is"""
        with Sandbox() as d:
            out = node(BODY + '''
const said = {};
{ const B = body('SKEL_L_Hand'), W = watch(), v = viewer(B); B.root.add(W.root); v.bindToBase(W.root); B.root.updateMatrixWorld(true); said.low = Math.max(...all(W.strap).map(p => p.y)); said.marked = !!W.strap.userData.sgWatch; }
{ const B = body(), W = watch(new THREE.Texture()), v = viewer(B); B.root.add(W.root); v.bindToBase(W.root); said.clear = W.glass.material.opacity; }
// a jacket whose file lists the bones of its wearer's watch, and hangs on none of them
{ const B = body(), v = viewer(B), g = new THREE.Group(), feet = bone('SKEL_ROOT'), arm = bone('SKEL_L_Forearm', 0.35, 1.3, 0), top = bone('Watch_Root'), dial = bone('Watch_Case'); g.add(feet); feet.add(arm); feet.add(top); top.add(dial); g.updateMatrixWorld(true);
  const o = new THREE.SkinnedMesh(tube([-0.2, -0.1], () => [0.03, 0.03], () => 1, [0.6, 1.3, 0]), new THREE.MeshStandardMaterial()); g.add(o); o.bind(new THREE.Skeleton([feet, arm, top, dial]), new THREE.Matrix4());
  B.root.add(g); v.bindToBase(g); B.root.updateMatrixWorld(true); said.sleeve = [!!o.userData.sgWatch, B.wrist === undefined, Math.round(Math.max(...all(o).map(p => p.y)) * 1000)]; }
console.log(JSON.stringify(said));
''', d)
        self.assertLess(out['low'], 0.1)
        self.assertFalse(out['marked'])
        self.assertEqual(out['clear'], 1)
        self.assertEqual(out['sleeve'], [False, True, 1330], 'other clothes have nothing to do with it')

    def test_it_goes_under_a_long_sleeve_only(self):
        with Sandbox() as d:
            out = node(BODY + '''
const src = fs.readFileSync(new URL(%s), 'utf8'), a0 = src.indexOf('  const ARM = Object.freeze'), a2 = src.indexOf('\\n  }\\n', src.indexOf('  function underCuff(')) + 5;
const {cuffOf, underCuff} = new Function('M', 'flat', `${src.slice(a0, a2)}; return {cuffOf, underCuff};`)({THREE}, g => g.getAttribute('position'));
const B = body(), W = watch(), v = viewer(B), arm = [[0.1, 1.3, 0], [0.35, 1.3, 0], [0.6, 1.3, 0]];
B.root.add(W.root); v.bindToBase(W.root);
// a sleeve down to `to` (metres past the wrist's joint), as the clothes are measured (viewer.js shellOf)
const sleeve = (to, r = 0.04, on = 1) => { const g = tube([-0.18, -0.12, -0.06, to], () => [r, r], () => 0, [0.6, 1.3, 0]); return {ix: g.index.array, P: g.getAttribute('position').array, side: new Uint8Array(g.getAttribute('position').count).fill(on)}; };
const hid = (...l) => { B.root.updateMatrixWorld(true); const c = underCuff({base: B}, W.strap, l.map(s => cuffOf(s, arm)), arm), p = W.strap.geometry.getAttribute('position'); return c && [-1, 0, 1].map(k => { const n = [...c].filter((_, i) => Math.round(p.getX(i) * 100) === k); return n.filter(Boolean).length / n.length; }); };
const said = {long: hid(sleeve(0.05)), half: hid(sleeve(0.012)), short: hid(sleeve(-0.1)), none: hid(), other: hid(sleeve(0.05, 0.04, 2)), wide: hid(sleeve(0.05, 0.12))};
B.bones.get('SKEL_L_Forearm').rotation.z = -Math.PI / 2; said.posed = hid(sleeve(0.05));
console.log(JSON.stringify(said));
''' % url('viewer.js'), d)
        self.assertEqual(out['long'], [1, 1, 1], 'none of it is drawn under a sleeve that reaches over it')
        self.assertEqual(out['posed'], [1, 1, 1], 'however the arm is held')
        self.assertTrue(out['half'][0] == 1 and out['half'][2] == 0, out['half'])
        for k in ('short', 'none', 'other', 'wide'):          # a short sleeve, bare arms, the other arm's, a cape
            self.assertIsNone(out[k], k)


if __name__ == '__main__':
    unittest.main()
