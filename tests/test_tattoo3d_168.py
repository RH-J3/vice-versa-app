"""Tattoos on the 3D model's skin (ui/wardrobe/viewer-tattoo.js): only ones whose picture and place are known."""
import json
import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import tattoodata

JS = """
import {PLACES, known, spot} from %s;
const e = PLACES.jason.c34a93fd, w = PLACES.jason['438efe82'];
console.log(JSON.stringify({places: PLACES, known: known('jason', ['c34a93fd', 'ffffffff']), none: known('lucia', ['c34a93fd']),
  mid: spot(e, e.at, [0, 0, 1]), back: spot(e, e.at, [0, 0, -1])[2], left: spot({...e, turn: 0}, [e.at[0] - 0.05, e.at[1] + 0.05, 0.1], [0, 0, 1]),
  limb: spot(w, [w.at[0] + 0.05, w.at[1], w.at[2]], [1, 0, 0])[2], other: spot(w, [-w.at[0], w.at[1], w.at[2]], [1, 0, 0])[2]}));
"""


class Tattoos(unittest.TestCase):
    def test_places(self):
        r = subprocess.run(['node', '--input-type=module', '-e', JS % json.dumps((ROOT / 'ui/wardrobe/viewer-tattoo.js').as_uri())],
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        for who, ps in d['places'].items():
            for k, p in ps.items():
                self.assertEqual(tattoodata.TATTOOS[k][0], who)
                self.assertTrue((ROOT / f"ui/art/tattoo/{p['art']}.webp").is_file(), k)
        self.assertEqual((d['known'], d['none']), (['c34a93fd'], []))
        self.assertAlmostEqual(d['mid'][0], 0.5)
        self.assertAlmostEqual(d['mid'][1], 0.5)
        self.assertGreater(d['mid'][2], 0.5)
        self.assertLess(d['back'], 0)                                  # not through to the other side
        self.assertLess(max(d['left'][:2]), 0.5)                       # the character's right is the picture's left
        self.assertGreater(d['limb'], 0)
        self.assertLess(d['other'], 0)                                 # a wrap stays on its own leg


if __name__ == '__main__':
    unittest.main()
