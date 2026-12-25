# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The outfit wall and the hair screen (ui/closet.js, ui/closet-stage.js) and their hair pictures (ui/art/hair, made by
extras-tools/gen_hair_pics.py): the lists match the files, a borrowed cut has somebody to borrow it from, a shaved cut is short,
and the rules that keep a character whole."""
import json
import re
import unittest
from pathlib import Path

from test_wardrobe3d_viewer import NODE, Sandbox, node, url

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / 'ui'
HAIR = UI / 'art' / 'hair'
ID = re.compile(r'^[0-9a-f]{8}$')


def size(b):
    """width and height of a webp picture"""
    kind = b[12:16]
    if kind == b'VP8 ':
        return int.from_bytes(b[26:28], 'little') & 0x3fff, int.from_bytes(b[28:30], 'little') & 0x3fff
    if kind == b'VP8L':
        n = int.from_bytes(b[21:25], 'little')
        return (n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1
    return int.from_bytes(b[24:27], 'little') + 1, int.from_bytes(b[27:30], 'little') + 1


class HairPictures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = json.loads((HAIR / 'hair.json').read_text())

    def test_every_cut_in_the_lists_has_its_picture_and_no_picture_is_left_over(self):
        for who in ('lucia', 'jason'):
            on_disk = sorted(p.stem for p in (HAIR / who).glob('*.webp'))
            self.assertEqual(sorted(self.d[who]), on_disk, who)
            self.assertEqual(len(self.d[who]), len(set(self.d[who])), who)
            self.assertGreater(len(on_disk), 100, who)

    def test_the_pictures_are_small_and_of_one_size(self):
        total = 0
        for who in ('lucia', 'jason'):
            for p in (HAIR / who).glob('*.webp'):
                b = p.read_bytes()
                self.assertEqual((b[:4], b[8:12]), (b'RIFF', b'WEBP'), p.name)
                self.assertEqual(size(b), (336, 420), p.name)
                self.assertTrue(2000 < len(b) < 60000, (p.name, len(b)))
                total += len(b)
        self.assertLess(total, 3_500_000)

    def test_colours_and_patterns_belong_to_a_cut(self):
        ids = {*self.d['lucia'], *self.d['jason']}
        for i, c in self.d['dye'].items():
            self.assertRegex(c, r'^#[0-9a-f]{6}$', i)
            self.assertRegex(i, ID)
        self.assertGreaterEqual(len(ids & set(self.d['dye'])), 30)
        for i in self.d['pattern']:
            self.assertRegex(i, ID)

    def test_a_borrowed_cut_is_lent_by_a_cut_of_the_same_character_or_by_people(self):
        for who, lent in self.d['lent'].items():
            self.assertIn(who, ('lucia', 'jason'))
            for i, by in lent.items():
                self.assertRegex(i, ID)
                self.assertIn(i, self.d[who], 'a borrowed cut has a picture')
                if isinstance(by, str):
                    self.assertIn(by, self.d[who], i)
                    self.assertNotIn(by, lent, 'lent by one that is borrowed itself')
                else:
                    self.assertTrue(by and all(re.fullmatch(r'[a-z0-9_]+', x) for x in by), i)


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Shaved(unittest.TestCase):
    def test_a_shaved_cut_keeps_its_roots_and_ends_within_millimetres(self):
        with Sandbox() as d:
            r = node('''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), [S, H] = await Promise.all([import(%s), import(%s)]);
// 60 strands of 8 points, 35 mm long, as lines of pairs
const P = [], I = [];
for (let s = 0; s < 60; s++) for (let k = 0; k < 8; k++) { if (k) I.push(P.length / 3 - 1, P.length / 3); P.push(s * 0.01, 0.005 * k, 0.002 * k); }
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
const o = new THREE.LineSegments(g), n = S.shave(THREE, [o], H.lineIndex, 0.0018), q = g.getAttribute('position').array;
const long = [], roots = [];
for (let s = 0; s < 60; s++) {
  let l = 0; for (let k = 1; k < 8; k++) { const a = (s * 8 + k - 1) * 3, b = a + 3; l += Math.hypot(q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]); }
  long.push(l); roots.push(Math.abs(q[s * 24] - P[s * 24]) + Math.abs(q[s * 24 + 1] - P[s * 24 + 1]) + Math.abs(q[s * 24 + 2] - P[s * 24 + 2]));
}
console.log(JSON.stringify({n, most: Math.max(...long), least: Math.min(...long), roots: Math.max(...roots), left: S.SHAVED, under: S.UNDER}));
''' % (url('viewer-style.js'), url('viewer-hair.js')), cwd=d)
        self.assertEqual(r['n'], 60)
        self.assertLess(r['roots'], 1e-6)
        self.assertLessEqual(r['most'], 0.0018 * 1.31)
        self.assertGreaterEqual(r['least'], 0.0018 * 0.69)
        self.assertTrue(all(0 < v < 0.004 for v in r['left'].values()))
        self.assertTrue(all(ID.match(i) for i in r['under']))


class TheStage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stage = (UI / 'closet-stage.js').read_text()
        cls.closet = (UI / 'closet.js').read_text()
        cls.css = (UI / 'closet.css').read_text()

    def test_nobody_is_pictured_half_dressed(self):
        # a picture is only taken once a top and trousers are on; what is missing is filled up with plain ones
        self.assertIn('decent()', self.stage)
        self.assertIn('const on = covers(w, ids), [top, legs] = spare(w);', self.stage)
        self.assertIn("host.plain(w)", self.closet)

    def test_the_room_is_waited_for(self):
        self.assertIn("lighting.den() !== 'loading'", self.stage)
        self.assertIn("mood: 'den', backdrop: 'den'", self.stage)

    def test_the_faces_own_hairs_are_not_sent_as_pieces(self):
        # the file of her brows holds a part of her own hair: sent as a piece it stood for all of it, and left her half bald
        own = re.search(r"const OWN = new Set\(\[([^\]]+)\]\)", self.closet).group(1)
        self.assertIn('2e50b2e8', own)
        self.assertIn('!OWN.has(x.model)', self.closet)

    def test_a_borrowed_cut_is_said_to_be_one(self):
        self.assertIn('There’s no 3D model of this one yet. The picture shows one like it.', self.closet)
        self.assertIn('await viewer.lend(w, lent[w])', self.stage)

    def test_the_picture_behind_leaves_no_black_boxes(self):
        self.assertIn('.clo-bgw', self.css)
        self.assertIn('clo-bgw', self.closet)

    def test_our_page_rules(self):
        for name, s in (('closet-stage.js', self.stage), ('closet.js', self.closet)):
            self.assertNotRegex(s, r'(?m)^\s*import\s', name)
            self.assertNotIn('—', s, name)
            self.assertNotRegex(s, r'\beval\(|new Function\(|new Worker\(', name)


class TheScript(unittest.TestCase):
    """`gen_hair_pics.py cut` with made-up masters, where numpy and Pillow are installed"""
    def test_a_master_becomes_a_picture_and_joins_the_list(self):
        try:
            import numpy as np
            from PIL import Image
        except ImportError:
            self.skipTest('numpy or Pillow is not installed')
        import argparse
        import importlib.util
        import tempfile
        spec = importlib.util.spec_from_file_location('gen_hair_pics', ROOT / 'extras-tools' / 'gen_hair_pics.py')
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            a = np.zeros((840, 672, 4), 'uint8')
            y, x = np.mgrid[0:840, 0:672]
            a[((x - 336) / 150) ** 2 + ((y - 400) / 210) ** 2 < 1] = (60, 40, 30, 255)
            (t / 'in').mkdir()
            Image.fromarray(a).save(t / 'in' / 'lucia_00000001.webp')
            (t / 'out').mkdir()
            (t / 'out' / 'hair.json').write_text(json.dumps({'lucia': [], 'jason': [], 'dye': {}, 'pattern': [], 'lent': {}}))
            m.cut(argparse.Namespace(masters=str(t / 'in'), out=str(t / 'out'), only='', quality=80))
            self.assertEqual(json.loads((t / 'out' / 'hair.json').read_text())['lucia'], ['00000001'])
            b = (t / 'out' / 'lucia' / '00000001.webp').read_bytes()
            self.assertEqual(size(b), (336, 420))
            im = np.asarray(Image.open(t / 'out' / 'lucia' / '00000001.webp').convert('RGB'), 'float32')
            self.assertGreater(im[60:120, 60:120].mean(), im[200, 168].mean(), 'the wall is lighter than dark hair')


if __name__ == '__main__':
    unittest.main()
