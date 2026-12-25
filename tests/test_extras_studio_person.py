# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A person handed to Vice Studio (ui/studio-direct.js) looks as in the Outfit editor: the eyes in that person's own colour and no
brighter than there, and nothing that is worn under a piece comes through it."""
import base64
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parents[1] / 'ui'
DIRECT = (UI / 'studio-direct.js').read_text('utf-8')


def cut(start, end, text=DIRECT):
    at = text.index(start)
    return text[at:text.index(end, at)]


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class ThePersonInTheShowroom(unittest.TestCase):
    def node(self, code, script):
        url = 'data:text/javascript;base64,' + base64.b64encode(code.encode('utf-8')).decode('ascii')
        r = subprocess.run(['node', '--input-type=module', '-e', 'const M = await import(%s);\n%s' % (json.dumps(url), script)], capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return json.loads(r.stdout)

    def test_the_eyes_have_that_persons_colour(self):
        """A brown iris out of the one blue-grey picture; dark in the middle, a dark rim, and a white that doesn't glow."""
        got = self.node(cut('const part =', 'async function eyePicture'), '''
const blue = [0.17, 0.16, 0.11], white = [0.8, 0.78, 0.75], none = Array(5).fill([1, 1, 1]), brown = Array(5).fill([0.5, 0.25, 0.1]);
const at = (c, r, hue) => M.eyeColour([...c], r, hue);
console.log(JSON.stringify({own: at(blue, 0.15, none), brown: at(blue, 0.15, brown), pupil: at(blue, 0.04, brown), rim: at(blue, 0.197, brown), white: at(white, 0.26, brown), far: at(white, 0.6, brown)}));''')
        r, g, b = got['brown']
        self.assertGreater(r, 1.8 * g)
        self.assertGreater(g, 1.8 * b)
        self.assertLess(max(got['pupil']), 0.01)
        self.assertLess(got['rim'][0], got['brown'][0])
        self.assertEqual([round(x, 2) for x in got['white']], [0.4, 0.34, 0.3])
        self.assertLess(max(got['far']), 0.41)
        self.assertGreater(got['own'][1], got['brown'][1])

    def test_the_same_rings_as_in_the_outfit_editor(self):
        coat, look = ((UI / 'wardrobe' / f).read_text('utf-8') for f in ('viewer-coat.js', 'viewer-look.js'))
        mine, theirs = cut('export function eyeColour', '\n}\n'), cut('const EYE_COLOUR', '`;', coat)
        for a in ('0.198, 0.218', '0.27, 0.42', '0.5, 0.95'):
            self.assertIn(a, mine)
            self.assertIn(a, theirs)
        for a in ([0.45, 0.42, 0.52], [0.9, 0.93, 0.84], [0.4, 0.34, 0.3], [0.33, 0.16, 0.13], [0.004, 0.003, 0.0026]):
            self.assertIn(json.dumps(a), mine)
            self.assertIn(a, [[float(x) for x in v.split(',')] for v in re.findall(r'vec3\(((?: [\d.]+,){2} [\d.]+) \)', theirs)])
        self.assertIn('if (isBase) L.keepIris(c, U);', (UI / 'wardrobe' / 'viewer.js').read_text('utf-8'))          # where the showroom finds the colour
        self.assertIn('m.userData.sgIris = U.sgIrisHue;', look)
        self.assertEqual(DIRECT.count('add(irisSig(m));'), 2)                                                      # another person's eyes are another look
        self.assertIn("textureOf(m[k], used, irisOf(m), irisSig(m))", DIRECT)

    def test_what_is_worn_under_a_piece_goes_in_there(self):
        """Trousers under a shirt: in under it, and nowhere else; the shirt itself and the skin stay."""
        code = 'const strands = o => o.hair, clothOf = o => o.cloth, posed = () => true, insetOf = o => o.inset;\n' \
            + cut('const part =', '// c: a colour of the picture') + cut('const PUSH_MOST', 'const clothOf') + cut('// how far in each point of a piece goes that has others over it. at:', '\n}\n') + '\n}\n' \
            + cut('const worldOf', '// how far in each point') + 'export {tucksOf, UNDER, PUSH_MOST};\n'
        got = self.node(code, '''
const one = {elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]}, up = {elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1]};
const at = (...p) => ({uuid: 'g' + p.length, attributes: {position: {array: Float32Array.from(p)}}});
const shirt = {cloth: true, inset: 0, matrixWorld: one, g: at(0, 1, 0, 0, 1.01, 0)}, jeans = {cloth: true, inset: 0.006, matrixWorld: up, g: at()}, skin = {inset: 0.018, matrixWorld: one, g: at()}, bag = {cloth: true, inset: 0, matrixWorld: one, g: at(9, 9, 9)};
const of = M.tucksOf([skin, jeans, shirt, bag], o => o.g), t = of(jeans);
console.log(JSON.stringify({none: [of(shirt), of(skin)], same: of(jeans) === t, sig: t.sig, in: [...t.of(Float32Array.from([0, 0, 0.01, 0, -0.027, 0, 0, -0.2, 0]))], most: [M.UNDER.in, M.PUSH_MOST]}));''')
        self.assertEqual(got['none'], [None, None])
        self.assertTrue(got['same'])
        self.assertIn('g6', got['sig'])
        under, near, off = got['in']
        self.assertAlmostEqual(under, 0.006, 6)                        # (the jeans' own points are a metre higher up than they say)
        self.assertTrue(0 < near < 0.006, near)
        self.assertEqual(off, 0)
        self.assertLess(got['most'][0], got['most'][1])                # never further in than the piece was in its file

    def test_the_face_is_in_the_middle_of_the_picture(self):
        """Who stands at ease has the head beside the middle of the body: on a phone's narrow picture half the face was cut off."""
        text = (UI / 'studio-next.js').read_text('utf-8')
        code = 'import * as THREE from %s;\nconst V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); let S, camera;\nexport const set = (s, c) => { S = s; camera = c; };\n' \
            % json.dumps((UI / 'vendor' / 'three' / 'build' / 'three.module.min.js').as_uri()) \
            + cut('function viewOf(name) {', '  if (!car) return null;', text) + '  return null;\n}\nexport {THREE, V3, viewOf};\n'
        got = self.node(code, '''
const {THREE, V3} = M, said = {};
for (const [who, head] of [['at ease', [0.09, 1.62, 0.06]], ['a file', null]]) for (const wide of [0.46, 1.7]) {
  const camera = new THREE.PerspectiveCamera(32, wide, 0.01, 50), root = new THREE.Group(), m = new THREE.Group(); root.add(m); m.position.set(-0.02, 0.01, 0.03); m.userData.snHead = head;
  root.position.set(1, 0, 2); root.rotation.y = 0.8; root.updateMatrixWorld(true);
  M.set({show: 'person', person: {root, size: V3(0.7, 1.8, 0.4)}}, camera);
  const say = {};
  for (const name of ['face', 'portrait', 'body']) { const v = M.viewOf(name); camera.position.copy(v.p); camera.lookAt(v.t); camera.updateMatrixWorld(true);
    const at = V3(...(head || [0, 1.62, 0])).add(V3(0, 0.06, 0)).applyMatrix4(m.matrixWorld).project(camera); say[name] = [at.x, at.y, v.p.distanceTo(v.t)]; }
  said[who + ' ' + wide] = say;
}
console.log(JSON.stringify(said));''')
        phone, desk = got['at ease 0.46'], got['at ease 1.7']
        for x in (phone, desk):
            self.assertLess(abs(x['face'][0]), 0.02)
            self.assertLess(abs(x['face'][1]), 0.05)
            self.assertLess(abs(x['portrait'][0]), 0.2)
        self.assertAlmostEqual(desk['face'][2], 1.8 * 0.42, 3)
        self.assertGreater(phone['face'][2], desk['face'][2])               # a whole face wide
        self.assertLess(abs(got['a file 0.46']['face'][0]), 0.35)           # (a model without that point: the middle of the body, as before)


if __name__ == '__main__':
    unittest.main()
