# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""What the 3D view needs to show the game's other people (ui/wardrobe/npc-more.json, made by extras-tools/gen_morepeople.py)."""
import base64
import json
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import charlooks as L  # noqa: E402

UI = HERE.parent / 'ui'
NEW = {k for k, p in L.PRESETS.items() if p.get('more')}
KNOWN = set(L.PRESETS) | set(L.library())       # with the library of whole people


class View(unittest.TestCase):
    """ui/wardrobe/npc-more.json (viewer-npc.js withMore has what each thing is)."""
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((UI / 'wardrobe' / 'npc-more.json').read_text(encoding='utf-8'))

    def test_the_colours(self):
        self.assertEqual(self.doc['format'], 'vice-versa-npc/1')
        self.assertTrue(all(re.fullmatch(r'[0-9a-f]{24}', x) for x in self.doc['ramps']))
        self.assertTrue(all(re.fullmatch(r'[0-9a-f]{30}', x) for x in self.doc['irises']))
        n, m = len(self.doc['ramps']), len(self.doc['irises'])
        for who, rows in self.doc['hair'].items():
            for i, r in rows.items():
                self.assertIn((who, i), KNOWN)
                self.assertTrue(3 <= len(r) <= 5 and all(-n <= x < n for x in r[:3] if x is not None) and all(0 <= x < m for x in r[3:] if x is not None), (i, r))

    def test_the_people(self):
        new = 0
        for who, rows in self.doc['people'].items():
            for i, r in rows.items():
                self.assertIn((who, i), KNOWN)
                if r == 0:
                    continue
                self.assertTrue(3 <= len(r) <= 6 and all(re.fullmatch(r'[a-z0-9_]+|wardrobe/(lucia|jason)/hair/[0-9a-f]{8}_[0-9a-f]{16}\.glb|characters/(lucia|jason)/base_hair\.glb', x) for x in r[:3]), (i, r))
                self.assertFalse('/' in r[0] or '/' in r[2])
                self.assertTrue(len(r) == 3 or 0 < r[3] < 32 or len(r) == 6 and r[3] == 0, (i, r))
                self.assertIn(i, self.doc['hair'][who])
                new += (who, i) in NEW
        self.assertEqual(new, 1114)

    def test_the_faces_shapes(self):
        for name, places in (('shapes', 160), ('sits', 3)):
            for who, rows in self.doc[name].items():
                self.assertEqual(len(rows['mean']), places * 3)
                self.assertTrue(all(len(base64.b64decode(x)) == places * 3 for i, x in rows.items() if i != 'mean'), (name, who))

    def test_who_has_a_picture_and_no_3d(self):
        """Nobody the 3D view can't put together is said to be there in 3D: the two looks that have no face of their own."""
        wall = json.loads((UI / 'art' / 'people' / 'people.json').read_text(encoding='utf-8'))['people']
        self.assertEqual({i for i, c in wall.items() if c.endswith('x')}, {'alien_npc15', 'mangrove_npc15'})
        rows = [(i, x, wall[i]) for r in self.doc['people'].values() for i, x in r.items()]
        self.assertFalse([i for i, x, c in rows if not x and c[0] != '-' and not c.endswith('x')])
        self.assertFalse([i for i, x, c in rows if x and (c[0] == '-' or c.endswith('x'))])


if __name__ == '__main__':
    unittest.main()
