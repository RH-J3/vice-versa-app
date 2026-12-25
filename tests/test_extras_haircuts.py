# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The haircut of someone whose own isn't in the public 3D files: which one stands in for it (extras-tools/gen_haircuts.py,
ui/wardrobe/npc-more.json) and what is done to that one (ui/wardrobe/viewer-recut.js). Made-up hair, in Node with the page's three.js."""
import json
import re
import unittest

from test_wardrobe3d_viewer import NODE, UI, Sandbox, node, url

HEAD = 'const FILES = [%s];' % ', '.join(url(f'viewer-{x}.js') for x in ('recut', 'fit', 'hair', 'npc')) + '''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), [R, F, H, N] = await Promise.all(FILES.map(f => import(f)));
// a hundred long strands that hang, and ten of a fringe; each colour goes with its strand
function hair() {
  const P = [], C = [], I = [], one = (x, long, n) => { for (let k = 0; k < n; k++) { if (k) I.push(P.length / 3 - 1, P.length / 3); P.push(x, 1.7 - long * k / (n - 1), 0.1); C.push(x, k / (n - 1), 0); } };
  for (let i = 0; i < 100; i++) one(0.001 * i, 0.3, 8);
  for (let i = 0; i < 10; i++) one(0.2 + 0.001 * i, 0.05, 8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const o = new THREE.LineSegments(g, {name: 'x'}); o.name = 'hair_0'; const root = new THREE.Group(); root.add(o); return [root, o];
}
const read = o => { const p = o.geometry.getAttribute('position'), idx = H.lineIndex(o), out = []; let now = null; for (let s = 0; s < idx.length; s += 2) { if (!s || idx[s] !== idx[s - 1]) out.push(now = [idx[s]]); now.push(idx[s + 1]); } return out.map(l => l.map(i => [p.getX(i), p.getY(i), p.getZ(i)])); };
const go = {index: H.lineIndex, kind: H.slotOf, write: F.write};
'''


class Lists(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.people = json.loads((UI / 'wardrobe' / 'npc-more.json').read_text(encoding='utf-8'))['people']

    def test_what_is_done_to_a_cut_is_a_word_the_viewer_knows(self):
        rows = [x for rows in self.people.values() for x in rows.values() if x and len(x) > 4]
        self.assertGreater(len([x for x in rows if x[4]]), 200)
        self.assertFalse([x[4] for x in rows if not re.fullmatch(r'(?:l\d{2,3})?[wc]?', x[4])])
        self.assertFalse([x for x in rows if not x[4] and len(x) < 6])                          # left empty only before a head shape (test_extras_faces3d)

    def test_a_changed_cut_is_still_said_to_be_like_theirs(self):
        self.assertFalse([i for rows in self.people.values() for i, x in rows.items() if x and len(x) > 4 and x[4] and not x[3] & 1])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Recut(unittest.TestCase):
    def run_js(self, script):
        with Sandbox() as d:
            return node(HEAD + script, d)

    def test_the_words(self):
        out = self.run_js('''
console.log(JSON.stringify(['l80', 'l132w', 'c', '', 'x', 'l5', null, 'l999'].map(w => { const r = R.recipeOf(w); return r && [r.long, r.look && r.look.wave[1]]; })));''')
        self.assertEqual(out, [[0.8, None], [1.32, 0.085], [1, 0.062], None, None, None, None, [1.5, None]])

    def test_long_hair_is_cut_and_grows_and_a_fringe_stays(self):
        out = self.run_js('''
const out = {};
for (const f of [0.75, 1.3, 1]) {
  const [root, o] = hair(), was = read(o), n = await R.recut(THREE, root, f, go), now = read(o), c = o.geometry.getAttribute('color');
  out[f] = {n, many: [was.length, now.length], points: [was[0].length, now[0].length], low: [now[0].at(-1)[1], now[105].at(-1)[1]], roots: now.every((l, i) => l[0].every((x, e) => Math.abs(x - was[i][0][e]) < 1e-6)),
    even: Math.max(...now[0].slice(1).map((p, i) => Math.abs((now[0][i][1] - p[1]) - (now[0][0][1] - now[0].at(-1)[1]) / 7))), colour: Math.abs(c.getX(8 * 40) - 0.04) < 1e-6 && Math.abs(c.getY(7) - 1) < 1e-6};
}
console.log(JSON.stringify(out));''')
        for f, low in (('0.75', 1.7 - .225), ('1.3', 1.7 - .39), ('1', 1.4)):
            x = out[f]
            self.assertEqual((x['many'], x['points']), ([110, 110], [8, 8]), f)
            self.assertAlmostEqual(x['low'][0], low, places=3, msg=f)
            self.assertAlmostEqual(x['low'][1], 1.65, places=4, msg=f)
            self.assertTrue(x['roots'] and x['colour'] and x['even'] < 1e-3, (f, x))
        self.assertEqual([out[f]['n'] for f in ('0.75', '1.3', '1')], [100, 100, 0])

    def test_the_word_comes_with_the_hair(self):
        out = self.run_js('''
const doc = {format: 'vice-versa-npc/1', ramps: [], irises: [], hair: {}, shapes: {}, people: {lucia: {a: ['a', 'b', 'a', 1, 'l80w'], b: ['b', 'a', 'b', 1]}}}, file = n => ({base: {web: {url: n}}, hair: {web: {url: n + '_hair'}}});
const x = N.withMore({lucia: {a: file('a'), b: file('b')}, jason: {}}, doc, 'http://x/');
console.log(JSON.stringify([x.lucia.a.hairs.map(h => h.turn || null), x.lucia.b.hairs.map(h => h.turn || null)]));''')
        self.assertEqual(out, [['l80w', None], [None, None]])


if __name__ == '__main__':
    unittest.main()
