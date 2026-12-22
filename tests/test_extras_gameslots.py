"""extras_gameslots (Extras's forced-look test lab): one of the game's own outfit slots rewritten with a saved outfit's,
a bundled outfit's or explicit garments, nothing else changed; the saved-outfit slots and a missing experimental flag
refused; and the undo (the old garments sent back) restoring the section byte for byte. Synthetic saves only."""
import pathlib
import sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import json
import unittest

import synth  # noqa: F401  (puts engine/ on the path when run on its own)
import featurelib as fl
import outfits as O
import extras_gameslots as G
import savedit
import test_outfits as T

GAME = 0x1116fccb                      # the first game slot (holds one kit in the synthetic save)


class GameSlots(unittest.TestCase):
    def test_read(self):
        r = G.read(T.save(lucia=T.own_outfit()))['who']
        self.assertEqual(len(r['lucia']['game']), 20)
        self.assertEqual(r['lucia']['game'][0]['kits'][0]['id'], '239be3cc')
        self.assertEqual([x['slot'] for x in r['lucia']['saved']], ['e251a9c6'])
        self.assertEqual(r['lucia']['worn'], '9d26590d')
        self.assertTrue(r['lucia']['outfits'])

    def test_copy_saved_outfit_and_undo(self):
        b = T.save(lucia=T.own_outfit())
        b2, log = G.apply(b, {'experimental': True, 'lucia': [{'slot': '1116fccb', 'from': 'e251a9c6'}]})
        self.assertEqual(len(log), 1)
        t, t2 = fl.Save(b).text(O.SEC), fl.Save(b2).text(O.SEC)
        a, z = O._layout(t2)['lucia'][GAME]
        self.assertEqual(G._kits(t2[a:z]), [(g, '44e21c90') for g in T.OWN])
        # Jason's records untouched
        self.assertEqual(json.loads(t)[fl.CODE][fl.key(O.SEC)][O.K_PLAYERS][0], json.loads(t2)[fl.CODE][fl.key(O.SEC)][O.K_PLAYERS][0])
        back, _ = G.apply(b2, {'experimental': True, 'lucia': [{'slot': '1116fccb', 'kits': [['239be3cc', '44e21c90']]}]})
        self.assertEqual(fl.Save(back).text(O.SEC), t)

    def test_add_pieces_keeps_the_slot_and_names_it(self):
        b = T.save(lucia=T.own_outfit())
        b2, log = G.apply(b, {'experimental': True, 'lucia': [{'slot': '1116fccb', 'add': [['%08x' % G.LOCK_KIT, '%08x' % G.BASE], ['239be3cc', '44e21c90']]}]})
        t2 = fl.Save(b2).text(O.SEC)
        a, z = O._layout(t2)['lucia'][GAME]
        self.assertEqual(G._kits(t2[a:z]), [('239be3cc', '44e21c90'), ('c54160ca', '44e21c90')])
        self.assertEqual(G.apply(b2, {'experimental': True, 'lucia': [{'slot': '1116fccb', 'add': [['c54160ca', '44e21c90']]}]})[1], [])
        self.assertEqual(G.kind(0x1d58649e, ['x']), 'dive')
        self.assertEqual(G.kind(1, ['Pajama Shorts (Cream Bunny Print)', None]), 'nightwear')
        self.assertEqual(G.kind(1, ['Balcony Bra', 'Thong']), 'underwear')
        self.assertEqual(G.kind(1, []), 'empty')
        self.assertEqual(G.kind(1, ['Jeans'], True), 'worn')
        g = G.read(b)['who']['lucia']
        self.assertIn('kind', g['game'][0])
        self.assertEqual(g['lock'], 'c54160ca')

    def test_pieces_added_to_a_saved_outfit_keep_its_name(self):
        b = T.save(lucia=T.own_outfit())
        t = fl.Save(b).text(O.SEC)
        a, z = O._layout(t)['lucia'][0xe251a9c6]
        m = O.RECORD.fullmatch(t[a:z])
        b2, log = G.apply(b, {'experimental': True, 'lucia': [{'slot': 'e251a9c6', 'add': [['c54160ca', '44e21c90']]}]})
        t2 = fl.Save(b2).text(O.SEC)
        a2, z2 = O._layout(t2)['lucia'][0xe251a9c6]
        m2 = O.RECORD.fullmatch(t2[a2:z2])
        self.assertEqual((m2.group(3), m2.group(4)), (m.group(3), m.group(4)))
        self.assertEqual(G._kits(t2[a2:z2]), G._kits(t[a:z]) + [('c54160ca', '44e21c90')])
        back, _ = G.apply(b2, {'experimental': True, 'lucia': [{'slot': 'e251a9c6', 'kits': [list(k) for k in G._kits(t[a:z])]}]})
        self.assertEqual(fl.Save(back).text(O.SEC), t)
        self.assertEqual(T.code(lambda: G.apply(b, {'experimental': True, 'lucia': [{'slot': 'e251a9c6', 'from': '1116fccb'}]})), 'bad_request')
        self.assertEqual(T.code(lambda: G.apply(b, {'experimental': True, 'lucia': [{'slot': '563e915a', 'add': [['c54160ca', '44e21c90']]}]})), 'bad_request')

    def test_bundled_outfit(self):
        o = T.by('lucia', 'Diver')
        b2, log = G.apply(T.save(), {'experimental': True, 'lucia': [{'slot': '9d26590d', 'outfit': o['id']}]})
        self.assertEqual(log[0]['slot'], '9d26590d')

    def test_refusals(self):
        b = T.save(lucia=T.own_outfit())
        self.assertEqual(T.code(lambda: G.apply(b, {'lucia': [{'slot': '1116fccb', 'from': 'e251a9c6'}]})), 'bad_request')
        self.assertEqual(T.code(lambda: G.apply(b, {'experimental': True, 'lucia': [{'slot': 'e251a9c6', 'kits': []}]})), 'bad_request')
        self.assertEqual(T.code(lambda: G.apply(b, {'experimental': True, 'lucia': [{'slot': '1116fccb', 'kits': [['zz', '1']]}]})), 'bad_request')

    def test_through_savedit(self):
        b = T.save(lucia=T.own_outfit())
        r = savedit.apply(b, {'extrasGameSlots': {'experimental': True, 'lucia': [{'slot': '1116fccb', 'from': 'e251a9c6'}]}})
        b2 = r[0] if isinstance(r, tuple) else r
        t2 = fl.Save(b2).text(O.SEC)
        a, z = O._layout(t2)['lucia'][GAME]
        self.assertEqual(len(G._kits(t2[a:z])), 2)


if __name__ == '__main__':
    unittest.main()
