"""Extras layer: the one door (extras_layer), the scout and the recap. Synthetic."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: E402
import test_encounters_193 as T  # noqa: E402
import featurelib as fl  # noqa: E402
import gamelabels  # noqa: E402
import money  # noqa: E402
import extras_layer as L  # noqa: E402
import extras_scout  # noqa: E402
import extras_vault as V  # noqa: E402
import savedit  # noqa: E402

TEMPER = {'$0xe333f7bf': {'$0x4dd72bd6': 61, '$0x3ad16e12': 58, '$0x650b110b': 2, '$0x12345678': True}}


def save(rel=TEMPER):
    return synth.container([(money.SEC_STAT, synth.stats_section([('int32', 'completionstate', 'x', fl.STORY, 1)])),
                            (T.E.SEC, T.cooldowns()), (0x930cf081, synth.code_section(0x930cf081, rel))])


class Layer(unittest.TestCase):
    def test_read_doors(self):
        b = save()
        self.assertIn('families', L.read('cooldowns', b))
        self.assertIn('sections', L.read('scout', b))
        with self.assertRaises(L.LayerError):
            L.read('nope', b)

    def test_apply_through_savedit(self):
        b = save()
        out, log = savedit.apply(b, {'extras': {'cooldowns': {'experimental': True, 'families': ['3a4319f1']}}})[:2]
        self.assertEqual(next(f for f in L.read('cooldowns', out)['families'] if f['id'] == '3a4319f1')['never'], 0)

    def test_apply_bad(self):
        with self.assertRaises(L.LayerError):
            L.apply(save(), {'money': 1})


class Scout(unittest.TestCase):
    def test_leaves(self):
        r = extras_scout.read(save())
        t = next(s for s in r['sections'] if s['id'] == 'temper')
        self.assertTrue(any('relationshipJason' in x['label'] for x in t['leaves']))
        self.assertTrue(next(s for s in r['sections'] if s['id'] == 'law')['missing'])


class Recap(unittest.TestCase):
    def test_diff(self):
        a = {'money': {'Cash (Jason)': 100}, 'stats': {'Kills': 3, 'Time played': 10}, 'cars': 4, 'total': 100}
        b = {'money': {'Cash (Jason)': 900}, 'stats': {'Kills': 5, 'Time played': 10}, 'cars': 5, 'total': 900}
        d = V.diff(a, b)
        self.assertEqual(d[0], {'kind': 'money', 'label': 'All money', 'from': 100, 'to': 900, 'change': 800})
        self.assertIn({'kind': 'cars', 'label': 'Cars kept', 'from': 4, 'to': 5, 'change': 1}, d)
        self.assertIn('Kills', [x['label'] for x in d])
        self.assertNotIn('Time played', [x['label'] for x in d])

    def test_the_games_own_labels(self):
        key = {lab: k for k, lab in gamelabels.GAME_LABELS.items()}
        rows = [(t, *key[lab], v) for t, lab, v in (('int64', 'TIME PLAYED', 7_260_000), ('float', '100% COMPLETION', 52.5),
                                                    ('int32', 'CARS STOLEN', 90), ('u32', 'MOD SHOP', 1257411694))]
        s = V.summary(synth.container([(money.SEC_STAT, synth.stats_section(rows))]))
        self.assertEqual(s['headline'], {'TIME PLAYED': 7_260_000, '100% COMPLETION': 52.5, 'CARS STOLEN': 90})
        self.assertEqual(s['times'], ['TIME PLAYED'])
        self.assertNotIn('MOD SHOP', s['stats'])                  # a code, not an amount
        t = dict(s, stats=dict(s['stats'], **{'TIME PLAYED': 7_300_000, 'SHOTS FIRED': 4000}))
        self.assertEqual([x['label'] for x in V.diff(s, t)], ['TIME PLAYED', 'SHOTS FIRED'])

    def test_summary_never_throws(self):
        s = V.summary(save())
        self.assertIn('money', s)
        self.assertIn('total', s)


if __name__ == '__main__':
    unittest.main()
