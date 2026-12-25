# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Every tattoo in its place on the 3D body: the list of spots (ui/wardrobe/tattoo-spots.json, made by
extras-tools/gen_tattoo_spots.py), the drawing on the skin (ui/wardrobe/viewer-tattoo.js) and the look at one
(ui/wardrobe/viewer.js). The JavaScript runs in Node with the page's own three.js; no canvas, no WebGL."""
import importlib.util
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for p in ('engine', 'tests'):
    sys.path.insert(0, str(ROOT / p))
import tattoodata  # noqa: E402
from test_wardrobe3d_viewer import NODE, Sandbox, node  # noqa: E402

WD = ROOT / 'ui' / 'wardrobe'
SPOTS = json.loads((WD / 'tattoo-spots.json').read_text('utf-8'))
# where on the chart a mark of each part can sit (across, down); round the body and the arms it may be written a turn on
AREA = {'L': ((.02, 1), (-.03, .43)), 'R': ((.02, 1), (-.03, .43)), 'T': ((-.5, 1), (.5, 1)), 'M': ((0, .5), (.05, .98)), 'K': ((.5, 1), (.05, .98)),
        'H': ((0, 1), (0, 1)), 'N': ((-180, 180), (-.08, .12)), 'C': ((-.2, .2), (-.2, .05))}


def marks(row):
    return row[1] if isinstance(row[1], list) else [row[1:]]


# a body of tubes with the chart of the skin on it: two arms, hanging; the trunk; two legs. Metres, y up, facing +z
BODY = """
import * as THREE from 'three';
const tube = (rings, turns, at) => { const pos = [], nor = [], uv = [], ix = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= turns; j++) { const [p, n, t] = at(i / rings, j / turns); pos.push(...p); nor.push(...n); uv.push(...t); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < turns; j++) { const a = i * (turns + 1) + j, b = a + turns + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  return {pos, nor, uv, ix}; };
const all = list => { const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], ix = [];
  for (const t of list) { const n = pos.length / 3; pos.push(...t.pos); nor.push(...t.nor); uv.push(...t.uv); ix.push(...t.ix.map(i => i + n)); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
// an arm of 0.7 m that is 0.25 m round: .1 of the chart looks outward, .2 to the front, .3 to the body, 0 back
const arm = side => tube(40, 32, (k, r) => { const a = r * Math.PI * 2, n = [-Math.cos(a + Math.PI / 2) * side * -1, 0, -Math.cos(a)], R = .25 / Math.PI / 2; n[0] = Math.sin(a) * side; return [[side * .25 + n[0] * R, -.2 + k * .7, n[2] * R], n, [k, r * .4017]]; });
const trunk = tube(20, 40, (k, r) => { const a = (r - .5) * Math.PI * 2, n = [Math.sin(a), 0, Math.cos(a)]; return [[n[0] * .15, .5 - k * .5, n[2] * .11], n, [r, .42 + k * .58]]; });
const map = new THREE.Texture({width: 64, height: 64});
const upper = new THREE.Mesh(all([arm(1), arm(-1), trunk]), new THREE.MeshStandardMaterial({map})), root = new THREE.Group();
root.add(upper); root.updateMatrixWorld(true);
const layerOf = o => (o === upper ? 'b4d9d470' : '');
const T = await import(%s);
T.use({format: 1, spots: JSON.parse(%s)});
const pic = (w, h) => ({width: w, height: h});
"""


@unittest.skipUnless(NODE, 'node is not installed')
class Skin(unittest.TestCase):
    def run_js(self, script, spots):
        with Sandbox() as d:
            return node(BODY % (json.dumps((WD / 'viewer-tattoo.js').as_uri()), json.dumps(json.dumps(spots))) + script, d)

    def test_only_known_ones_and_in_the_save_s_order(self):
        r = self.run_js("console.log(JSON.stringify([T.known('jason', ['b', 'x', 'a']), T.known('jason', null), T.spotOf('x'), T.spotOf('two').marks.length]));",
                        {'a': ['0' * 16, 'L', .5, .1, .1], 'b': ['1' * 16, 'R', .5, .1, .1], 'two': ['2' * 16, [['M', .3, .3, .1], ['K', .7, .3, .1]]]})
        self.assertEqual(r, [['b', 'a'], [], None, 2])

    def test_true_to_size_and_never_on_the_other_arm(self):
        """as high as its spot says, in the picture's own proportions, once for each turn round the limb"""
        r = self.run_js("""
          const by = T.drawsOf('b4d9d470', upper.geometry, map, 'lucia', new Map([['a', pic(100, 200)], ['gone', null]])), d = by.L[1], unit = T.measure(upper.geometry, new Float32Array(upper.geometry.getAttribute('uv').array), T.PARTS.L, .5, .1, .1);
          const len = (x, y) => Math.hypot(x * unit[0], y * unit[1]);
          console.log(JSON.stringify({parts: Object.keys(by), n: by.L.length, unit, high: len(d.m[2] * 200, d.m[3] * 200), wide: len(d.m[0] * 100, d.m[1] * 100), mid: [(d.box[0] + d.box[2]) / 2, (d.box[1] + d.box[3]) / 2]}));""",
                        {'a': ['0' * 16, 'L', .5, .1, .1], 'gone': ['1' * 16, 'R', .5, .1, .1]})
        self.assertEqual((r['parts'], r['n']), (['L'], 3))
        self.assertAlmostEqual(r['unit'][0], .7, 2)
        self.assertAlmostEqual(r['unit'][1], .25 / .4017, 2)
        self.assertAlmostEqual(r['high'], .1, 3)
        self.assertAlmostEqual(r['wide'], .05, 3)
        self.assertAlmostEqual(r['mid'][0], .5, 3)
        self.assertAlmostEqual(r['mid'][1], .1, 3)

    def test_the_sheet_is_only_as_big_as_what_is_worn(self):
        r = self.run_js("""
          const sheet = (ids, most) => { const s = T.pack(T.drawsOf('b4d9d470', upper.geometry, map, 'lucia', new Map(ids.map(i => [i, pic(400, 400)]))), most); return s && {W: s.W, H: s.H, k: s.parts.map(p => p.k), order: s.parts.map(p => p.list.length), box: s.parts.map(p => p.box)}; };
          console.log(JSON.stringify([sheet(['a'], 4e6), sheet(['a', 'b', 'c'], 4e6), sheet(['a', 'b', 'c'], 5e5), sheet([], 4e6), sheet(['spine'], 4e6)]));""",
                        {'a': ['0' * 16, 'L', .5, .1, .1], 'b': ['1' * 16, 'R', .5, .1, .3], 'c': ['2' * 16, 'T', .5, .6, .3], 'spine': ['3' * 16, 'T', 0, .7, .2]})
        one, three, small, none, spine = r
        self.assertEqual((one['k'], three['k'], none), (['L'], ['L', 'R', 'T'], None))
        self.assertLess(one['W'] * one['H'], 6e5)
        self.assertLessEqual(three['W'] * three['H'], 4e6)
        self.assertLessEqual(small['W'] * small['H'], 5e5)
        for s in (one, three, small):
            self.assertLessEqual(max(s['W'], s['H']), 4096)
        self.assertLess(spine['box'][0][2] - spine['box'][0][0], .5)               # over the seam at the back in one piece, not all the way round

    def test_the_place_and_the_side_it_is_seen_from(self):
        """straight on where nothing is in the way; the inner side of a hanging arm is looked at past the body"""
        r = self.run_js("""
          const see = id => { const a = T.whereIs(THREE, root, layerOf, 'jason', id); if (!a) return null; const s = T.sideOf(THREE, root, layerOf, a, 1.2); return {at: a.at.toArray(), out: a.out.toArray(), up: a.up.toArray(), size: a.size, bare: a.bare, arm: a.arm, ends: a.ends.map(e => [e.at.y, e.bare]), dir: s.dir.toArray(), seen: s.seen}; };
          console.log(JSON.stringify([see('outer'), see('inner'), see('belly'), see('other'), see('none')]));""",
                        {'outer': ['0' * 16, 'L', .5, .1, .1], 'inner': ['1' * 16, 'L', .5, .3, .1], 'belly': ['2' * 16, 'T', .5, .8, .1], 'other': ['3' * 16, 'M', .3, .3, .1]})
        outer, inner, belly, legs, none = r
        self.assertEqual((legs, none), (None, None))                                # (this body has no legs)
        self.assertGreater(outer['at'][0], .25)
        self.assertGreater(outer['out'][0], .95)
        self.assertGreater(outer['dir'][0], .95)
        self.assertGreater(outer['seen'], .9)
        self.assertGreater(outer['up'][1], .95)
        self.assertLess(inner['out'][0], -.9)                                        # it looks at the body
        self.assertLess(inner['seen'], .7)
        self.assertGreater(belly['dir'][2], .95)
        self.assertTrue(outer['bare'] and belly['bare'] and outer['arm'] and not belly['arm'])
        top, foot = outer['ends']                                                    # where the picture is near its upper and its lower end
        self.assertTrue(top[1] and foot[1] and .04 < top[0] - foot[0] < .08, (top, foot))

    def test_the_chin_stays_free(self):
        r = self.run_js("""
          const c = T.neckFrame('jason', ['C', 0, -.045, .13]), n = T.neckFrame('jason', ['N', 0, 0, .1]);
          console.log(JSON.stringify([T.facing(c, [0, .54, .05], [0, .3, 1])[2] > 0, T.facing(c, [0, .6, .114], [0, 0, 1])[2], T.facing(n, [0, .56, .054], [0, 0, 1])[2], T.facing(n, [0, .6, .114], [0, 0, 1])[2]]));""", {})
        self.assertEqual(r, [True, -1, 1, -1])


class Spots(unittest.TestCase):
    def test_every_spot_is_one_the_body_has(self):
        self.assertEqual(SPOTS['format'], 1)
        self.assertGreater(len(SPOTS['spots']), 700)
        for i, row in SPOTS['spots'].items():
            with self.subTest(i):
                self.assertIn(i, tattoodata.TATTOOS)
                self.assertRegex(row[0], r'^[0-9a-f]{16}$')
                self.assertTrue(marks(row))
                for part, u, v, h, *more in marks(row):
                    (a, b), (c, d) = AREA[part]
                    self.assertTrue(a <= u <= b and c <= v <= d, (part, u, v))
                    self.assertTrue(.008 <= h <= .95, h)
                    turn, cut, wide = (more + [0, 0, 1][len(more):])[:3]
                    self.assertTrue(-180 <= turn <= 180)
                    self.assertTrue(.15 <= wide <= 8, wide)
                    if cut:
                        self.assertIn(len(cut), (4, 8))
                        self.assertTrue(0 <= cut[0] < cut[2] <= 1 and 0 <= cut[1] < cut[3] <= 1, cut)

    def test_the_pictures_are_there(self):
        """each picture is a file of the app (the list of the tattoo page says which there are)"""
        have = {f.stem for f in (ROOT / 'ui' / 'art' / 'tattoo').glob('*.webp')}
        arts = {row[0] for row in SPOTS['spots'].values()}
        if not (WD / 'tattoos.json').is_file():
            self.skipTest('the pictures come with the tattoo page')
        self.assertEqual(arts - have, set())

    def test_some_that_were_measured(self):
        """places a player knows: the eagle over the chest, the reaper on Lucia's left flank, a full back piece, a hand"""
        by = {(tattoodata.TATTOOS[i][0], tattoodata.TATTOOS[i][1]): marks(r)[0] for i, r in SPOTS['spots'].items()}
        self.assertEqual(marks(SPOTS['spots']['c34a93fd'])[0][:3], ['T', .5, .59])
        part, u, v, h = by['jason', 'Eastern Dragon'][:4]
        self.assertEqual((part, u), ('T', 0))
        self.assertGreater(h, .4)
        self.assertEqual(by['jason', 'Irezumi Waves'][0], 'K')
        self.assertEqual(by['jason', 'Anchor'][0], 'H')
        self.assertEqual(by['jason', 'Wreath'][0], 'C')


class Maker(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('gen_tattoo_spots', ROOT / 'extras-tools' / 'gen_tattoo_spots.py')
        cls.G = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.G)

    def test_reads_a_line(self):
        G = self.G
        self.assertEqual(G.pack(G.read('L .5 .1 10 0', .5, '')[0]), ['L', .5, .1, .1])
        self.assertEqual(G.pack(G.read('T .5 .6 -20 15', 2, '')[0]), ['T', .5, .6, .1, 15])          # as wide as 20 cm
        part, _u, _v, h, _t, _c, wide = G.pack(G.read('M .36 .3 10x20 0', 1, '')[0])
        self.assertEqual((part, h, wide), ('M', .2, .5))
        two = [G.pack(m) for m in G.read('M .37 .3 20 0 0,0,.5,1 ; K .63 .3 20 0 .5,0,1,1', 1, '')]
        self.assertEqual([m[0] for m in two], ['M', 'K'])
        self.assertEqual(two[1][5], [.5, 0, 1, 1])

    def test_a_usual_place_for_every_part_of_the_body(self):
        """a design nobody has seen on skin yet still gets a place the part of the body has"""
        areas = {'Torso', 'Back', 'Right Arm', 'Left Arm', 'Right Leg', 'Left Leg', 'Front Legs', 'Back Right Leg', 'Back Left Leg', 'Back Legs'}
        head = {w for w in self.G.WORDS if w.startswith(('FACE', 'NECK'))}
        self.assertGreater(len(head), 4)
        for who in ('lucia', 'jason'):
            for area, word in [(a, None) for a in sorted(areas)] + [('Head & Neck', w) for w in sorted(head)]:
                for shape in (.3, .8, 1, 1.6, 3.5):
                    with self.subTest((who, area, word, shape)):
                        got = [self.G.pack(m) for m in self.G.usual(who, '', area, word, shape)]
                        self.assertTrue(got)
                        for part, u, v, h, *_ in got:
                            (a, b), (c, d) = AREA[part]
                            self.assertTrue(a <= u <= b and c <= v <= d and .006 <= h <= .8, (part, u, v, h))


class Files(unittest.TestCase):
    def test_the_page_s_rules(self):
        src = (WD / 'viewer-tattoo.js').read_text('utf-8')
        self.assertTrue(src.startswith('// Save Garage - Copyright (C) 2026 NotHGM'))
        self.assertNotRegex(src, r'(?m)^\s*import\s')
        for f in ('ui/wardrobe/viewer-tattoo.js', 'extras-tools/gen_tattoo_spots.py'):
            self.assertNotIn('\u2014', (ROOT / f).read_text('utf-8'))
        self.assertLess((WD / 'tattoo-spots.json').stat().st_size, 90_000)

    def test_the_viewer_s_part(self):
        """a tattoo can be looked at, the look ends with the next camera, and clothes are never taken off for it"""
        js = (WD / 'viewer.js').read_text('utf-8')
        out = re.search(r'return \{get live\(\)[^\n]*', js).group(0)
        for name in ('tattoo,', 'tattoosChanged:'):
            self.assertIn(name, out)
        look = js[js.index('  async function tattoo(id'):js.index('  // ---- quality\n')]
        self.assertIn("t('This tattoo is under the clothes.')", look)
        self.assertNotRegex(look, r'dress\(|setHidden|wear\(')
        self.assertNotIn('prefs', js[js.index('  function lendArms(on)'):js.index('  function emitProgress()')])
        self.assertIn("else if ('wdxReset' in b.dataset) { lookOver(); camera('reset'); }", js)
        for text in ('Look at the tattoos', 'Next tattoo'):
            self.assertIn(f'<span>{text}</span>', js)
        self.assertIn('ctx.viewer?.tattoosChanged?.()', (WD / 'index.js').read_text('utf-8'))


if __name__ == '__main__':
    unittest.main()
