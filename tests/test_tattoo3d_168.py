"""Tattoos on the 3D model's skin (ui/wardrobe/viewer-tattoo.js): only ones whose picture and place are known."""
import json
import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import tattoodata

SPOTS = ROOT / 'ui/wardrobe/tattoo-spots.json'
JS = """
import {PARTS, use, known, spotOf, neckFrame, facing, onto} from %s;
import {readFileSync} from 'node:fs';
use(JSON.parse(readFileSync(%s, 'utf8')));
const eagle = spotOf('c34a93fd').marks[0], at = onto(PARTS.T, [1, 1], [...eagle.slice(0, 4), 0], 100, 100), neck = neckFrame('jason', ['N', 90, .02, .06]);
console.log(JSON.stringify({known: known('jason', ['c34a93fd', 'ffffffff']), none: known('lucia', null), eagle,
  mid: [at[0] * 50 + at[2] * 50 + at[4], at[1] * 50 + at[3] * 50 + at[5]], right: at[0], down: at[3],
  side: facing(neck, [.068, .605, -.005], [1, 0, 0]), away: facing(neck, [.4, .605, -.005], [1, 0, 0])[2]}));
"""


class Tattoos(unittest.TestCase):
    def test_places(self):
        r = subprocess.run(['node', '--input-type=module', '-e', JS % (json.dumps((ROOT / 'ui/wardrobe/viewer-tattoo.js').as_uri()), json.dumps(str(SPOTS)))],
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        for k in ('c34a93fd', '438efe82', '4ae56c89', '89afc761', 'b0d11d55'):       # the first five the 3D body had
            self.assertIn(k, json.loads(SPOTS.read_text('utf-8'))['spots'])
            self.assertIn(k, tattoodata.TATTOOS)
        self.assertEqual((d['known'], d['none']), (['c34a93fd'], []))
        self.assertAlmostEqual(d['mid'][0], d['eagle'][1])
        self.assertAlmostEqual(d['mid'][1], d['eagle'][2])
        self.assertGreater(d['right'], 0)                                            # the character's right is the picture's left
        self.assertGreater(d['down'], 0)
        self.assertAlmostEqual(d['side'][0], 0, 5)                                   # round the neck, straight to their left
        self.assertAlmostEqual(d['side'][1], 0, 5)
        self.assertLess(d['away'], 0)                                                # not on the shoulder beside it


if __name__ == '__main__':
    unittest.main()
