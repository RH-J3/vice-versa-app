# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A piece that isn't bound to the body's bones (a bracelet, a watch, a hat) goes with the part of the body it is on when
the character stands in the 3D view (ui/wardrobe/viewer.js, carried): a bracelet stays round the wrist, a hat and glasses
stay with the head and not with an eyelid or a brow."""
import unittest

from test_wardrobe3d_viewer import NODE, WD, Sandbox, node

VIEWER = (WD / 'viewer.js').read_text('utf-8')
CELL = next(x for x in (WD / 'viewer-look.js').read_text('utf-8').splitlines() if x.startswith('export const cellOf')).replace('export ', '')


def function(name):
    a = VIEWER.index('  function %s(' % name)
    return VIEWER[a:VIEWER.index('\n  }\n', a) + 5]


BODY = r'''
const THREE = await import('three');
const M = {THREE}, stance = {rel: new Map(), root0: null};
const bone = (name, parent, x, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, 0); if (parent) parent.add(b); return b; };
const root = new THREE.Group(), R = bone('SKEL_ROOT', null, 0, 1); root.add(R);
const head = bone('SKEL_Head', R, 0, 0.6), lid = bone('FB_L_Lid', head, 0.03, 0.05), arm = bone('SKEL_L_UpperArm', R, 0.2, 0.4), fore = bone('SKEL_L_Forearm', arm, 0.28, 0), roll = bone('RB_L_Wrist01', fore, 0.2, 0), hand = bone('SKEL_L_Hand', fore, 0.25, 0);
root.updateMatrixWorld(true);
const bones = new Map(); root.traverse(o => { if (o.isBone) bones.set(o.name, o); });
// the skin: a few points round each bone, each led by that bone
const list = [...bones.values()], pos = [], si = [], sw = [], at = new THREE.Vector3();
for (const b of list) { b.getWorldPosition(at); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; pos.push(at.x + 0.004 * (i % 3), at.y + 0.025 * Math.cos(a), at.z + 0.025 * Math.sin(a)); si.push(list.indexOf(b), 0, 0, 0); sw.push(1, 0, 0, 0); } }
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
const skin = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); root.add(skin); skin.bind(new THREE.Skeleton(list)); root.updateMatrixWorld(true);
const view = {base: {root, bones}, slots: new Map()};
const R0 = root.matrixWorld.clone().invert(); for (const [n, b] of bones) stance.rel.set(n, R0.clone().multiply(b.matrixWorld)); stance.root0 = root.matrixWorld.clone();
// a ring of points round a place, as a piece in its own slot
const ring = (x, y, r) => { const p = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832; p.push(x, y + r * Math.cos(a), r * Math.sin(a)); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const o = new THREE.Group(); o.add(new THREE.Mesh(q, new THREE.MeshBasicMaterial())); return o; };
'''


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Loose(unittest.TestCase):
    def run_js(self, js):
        with Sandbox() as d:
            return node(CELL + BODY.replace('M = {THREE}', 'M = {THREE, L: {cellOf}}') + ''.join(function(n) for n in ('carried', 'bodyGrid', 'nearestBone')) + js, d)

    def test_a_bracelet_stays_round_the_wrist(self):
        out = self.run_js(r'''
const b = ring(0.2 + 0.28 + 0.2, 1.4, 0.03), home = b.matrix.clone();
arm.rotation.z = -1.2; fore.rotation.z = -0.2; roll.rotation.x = 0.6; root.position.y = 0.05; root.updateMatrixWorld(true);
const by = carried(b, home), mid = new THREE.Vector3(0.68, 1.4, 0).applyMatrix4(by), want = roll.getWorldPosition(new THREE.Vector3());
const top = new THREE.Vector3(0.68, 1.43, 0).applyMatrix4(by), now = roll.localToWorld(new THREE.Vector3(0, 0.03, 0));
console.log(JSON.stringify({at: b.userData.sgSeat.at, off: mid.distanceTo(want), turn: top.distanceTo(now)}));
''')
        self.assertEqual(out['at'], 'RB_L_Wrist01')
        self.assertLess(out['off'], 0.002)
        self.assertLess(out['turn'], 0.002)

    def test_a_hat_goes_with_the_head_and_not_with_a_part_of_the_face(self):
        out = self.run_js(r'''
const b = ring(0.03, 1.65, 0.03), home = b.matrix.clone();
head.rotation.z = 0.3; lid.rotation.x = 1.2; root.updateMatrixWorld(true);
const by = carried(b, home), p = new THREE.Vector3(0.03, 1.68, 0), want = p.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(stance.root0, stance.rel.get('SKEL_Head')).invert()).applyMatrix4(head.matrixWorld);
console.log(JSON.stringify({at: b.userData.sgSeat.at, bones: b.userData.sgSeat.bones.length, off: p.applyMatrix4(by).distanceTo(want)}));
''')
        self.assertEqual((out['at'], out['bones']), ('SKEL_Head', 1))
        self.assertLess(out['off'], 1e-6)

    def test_the_idle_motion_uses_the_same_bone(self):
        self.assertIn("let name = sl.root.userData.sgSeat?.at || 'SKEL_Head';", VIEWER)
        self.assertIn('const by = strands ? null : carried(r, home) || stance.follow;', VIEWER)


if __name__ == '__main__':
    unittest.main()
