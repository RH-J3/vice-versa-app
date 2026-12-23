"""A whole outfit put on now, other characters' pieces included (engine wearoutfit.py, playerpieces.py; the outfit code
sheet in ui/closet.js and the NPC clothes list in ui/wardrobe/browse-other.js).

The write itself is checked on a decrypted save named by VV_TEST_SAVE (read only), and skipped without one."""
import json
import os
import pathlib
import re
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: F401  (puts engine on sys.path)

import charlooks as L
import featurelib as fl
import outfitshare
import playerpieces
import savedit
import wearoutfit as X

SAVE = os.environ.get('VV_TEST_SAVE', '')
CODE = 'SG2-L-P8YF5-G0G06-QJH0R-SY2DV-S8DT0-107DW-MECQR-MTEYA-6DV70-JTG6W-008'   # four rare pieces and two from the shops


class Pieces(unittest.TestCase):
    def test_every_piece_has_drawing_data(self):
        p = playerpieces.pieces()
        self.assertGreater(len(p), 19000)
        self.assertEqual({v['who'] for v in p.values()}, {'jason', 'lucia'})
        self.assertEqual([k for k in p if X.entry(k) is None], [])

    def test_rows(self):
        for line in playerpieces.ROWS.strip().split('\n'):
            who, group, slot, place, noun, num, model, file, ps = line.split('|')
            self.assertIn(who, 'JL')
            self.assertTrue(group and slot and place and noun and model, line[:80])
            self.assertRegex(file, r'^([cp]\d+)?$')
            for x in ps.split(' '):
                self.assertRegex(x, r'^[0-9a-f]{8}x?:[a-z_]*:([0-9a-f]{6})?:([0-9a-f]{6})?$')

    def test_look(self):
        got = playerpieces.look(['8319f09b', 'ffffffff'])
        self.assertEqual(set(got), {'8319f09b'})
        layer, hides = got['8319f09b']
        self.assertRegex(layer, r'^[0-9a-f]{8}$')
        self.assertTrue(hides and all(re.fullmatch(r'[0-9a-f]{8}', a) and re.fullmatch(r'[0-9a-f]{64}', m) for a, m in hides))


class Edit(unittest.TestCase):
    def refused(self, edit, code):
        with self.assertRaises(fl.FeatureError) as e:
            X._norm(edit)
        self.assertEqual(str(e.exception).split(' ')[0], code)

    def test_shape(self):
        kits = [['c3eec7e4', '44e21c90']]
        self.assertEqual(X._norm({'experimental': True, 'jason': {'kits': kits}, 'xbox': True}), ({'jason': [('c3eec7e4', '44e21c90')]}, True))
        self.refused({'jason': {'kits': kits}}, 'experimental_off')
        self.refused({'experimental': True}, 'bad_request')
        self.refused({'experimental': True, 'niko': {'kits': kits}}, 'bad_request')
        self.refused({'experimental': True, 'jason': {'kits': kits * 2}}, 'bad_request')
        self.refused({'experimental': True, 'jason': {'kits': [['c3eec7e4']]}}, 'bad_request')

    def test_what_counts_as_clothes(self):
        self.assertTrue(X.is_clothes('jason', 'c3eec7e4'))
        for who, own in L.C.OWN.items() if hasattr(L, 'C') else ():
            self.assertFalse(any(X.is_clothes(who, k) for k in own))


@unittest.skipUnless(SAVE and os.path.exists(SAVE), 'no decrypted save named by VV_TEST_SAVE')
class Write(unittest.TestCase):
    def test_code_to_save(self):
        b = pathlib.Path(SAVE).read_bytes()
        o = outfitshare.decode(CODE)
        edit = {'experimental': True, o['character']: {'kits': o['kits']}}
        said = X.check(b, edit)[o['character']]
        out, _ = savedit.apply(b, {'wearOutfit': edit})
        st = L.worn_state(fl.Save(out).text(L.LOOKS), o['character'])
        worn, cache = {k for k, _ in st['kits'][1]}, set(st['cache'][1])
        self.assertLessEqual(set(said['on']), worn)
        self.assertTrue(all(X.entry(k) in cache for k in said['drawn']))
        self.assertEqual(savedit.apply(out, {'wearOutfit': edit})[0], out, 'the same edit again changes nothing')


class Page(unittest.TestCase):
    def test_the_list_gets_the_rest(self):
        js = """
import {extrasFrom} from %s;
const P = new Map([['aaaaaaaa', {who: 'lucia', group: 'tops', slot: 'top', noun: 'Bustier', num: '6', model: 'm_a', file: 'c10', colour: 'blue', c1: '285cb2'}],
  ['bbbbbbbb', {who: 'jason', group: 'tops', slot: 'top', noun: 'Shirt', num: '', model: 'm_b', file: 'p10', colour: '', c1: ''}],
  ['cccccccc', {who: 'lucia', group: 'shoes', slot: 'feet', noun: 'Boots', num: '', model: 'm_c', file: '', colour: '', c1: ''}]]);
console.log(JSON.stringify(extrasFrom(P, 'lucia', {cccccccc: {name: 'Named boots'}}, new Set())));
""" % json.dumps((ROOT / 'ui/wardrobe/browse-other.js').as_uri())
        r = subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        a, c = json.loads(r.stdout)
        self.assertEqual((a['id'], a['name'], a['filter'], a['hex'], a['hasModel']), ('aaaaaaaa', 'Bustier 6 (blue)', 'tops', '285cb2', True))
        self.assertIn('renders%2Fclothing%2Fm_a%2Fmodel.thumb.webp', a['shape'])
        self.assertEqual((c['name'], c['hasModel'], c['shape']), ('Named boots', False, ''))

    def test_every_reason_has_words(self):
        reasons = set(re.findall(r"why = '([a-z_]+)'", (ROOT / 'engine/wearoutfit.py').read_text('utf-8'))) | {'no_room'}
        for f, name in (('ui/closet.js', 'const WHY = {'), ('ui/wardrobe/browse-other.js', 'const LEFT = {')):
            src = (ROOT / f).read_text('utf-8')
            table = src[src.index(name):src.index('};', src.index(name))]
            self.assertEqual([x for x in reasons if x + ':' not in table], [], f)


if __name__ == '__main__':
    unittest.main()
