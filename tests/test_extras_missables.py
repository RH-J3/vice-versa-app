"""Extras layer: missable clothes (extras_missables.py): reopen the two yard sales and give the Rusty Anchor prize and
the Delights Cap. Synthetic saves only, built the way the game writes them (rangerewards' builders)."""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: E402
import test_rangerewards_157 as RT  # noqa: E402
import featurelib as fl  # noqa: E402
import extras_layer  # noqa: E402
import extras_missables as MS  # noqa: E402

KL, PG, ISLAND = 0x903454c4, 0xd7118077, 0xb6854c5f


def shops(disabled):
    rows = b','.join(MS.ROW % h for h in disabled) or MS.EMPTY_ROW
    return (b'{"$0x24d043f2":{"$0x7459c1a4":{"$0x45a134ec":{"$0x94a43d30":[{"$0x94c33bd6":{"$data":"0x00000000"},'
            b'"$0xfbb300dc":{"$data":"0x00000000"}}],"$0x322ce802":{"$0x22bd28d7":false},"$0x30b2b9d2":[{"$0xe30a73b2":'
            b'{"$data":"0x00000000"}}],"$0x87ffdb7d":[%s],"$0x0328bf05":[{"$0x94c33bd6":{"$data":"0x668b6175"},'
            b'"$0x36671760":1}]}}}}' % rows)


def save(disabled=(KL, ISLAND, PG), **kw):
    kw.setdefault('extra_unlocks', [(0xff5e50aa, 0), (0x771890c7, 0)])   # listed at 0, as the PS5 player found
    s = fl.Save(RT.save(**kw))
    secs = [(e[0], t) for e, t in zip(s.ents, s.secs)] + [(MS.SEC, shops(disabled))]
    return synth.container(secs)


def disabled_of(b):
    return [int(r[MS.K_SHOP]['$data'], 16) for r in
            json.loads(fl.Save(b).text(MS.SEC))[MS.SCRIPT][fl.key(MS.SEC)][MS.INNER][MS.K_DISABLED]]


def state(b):
    return {u: s for pairs in RT.blocks(b).values() for u, s in pairs}


class Read(unittest.TestCase):
    def test_reads_sales_and_prizes(self):
        r = MS.read(save())
        self.assertIsNone(r['problem'])
        self.assertEqual([(x['name'], x['closed']) for x in r['sales']],
                         [('Key Lento Yard Sale', True), ('Port Gellhorn Yard Sale', True)])
        self.assertEqual(r['otherClosed'], ['Island Dreams Boat Charters'])
        self.assertEqual([(p['key'], p['given'], p['done']) for p in r['prizes']],
                         [('rustyAnchor', False, False), ('delightsCap', False, False)])

    def test_open_sales(self):
        r = MS.read(save(disabled=()))
        self.assertEqual([x['closed'] for x in r['sales']], [False, False])

    def test_garbage(self):
        self.assertEqual(MS.read(b'nope')['problem'], 'layout_changed')


class YardSales(unittest.TestCase):
    def test_takes_out_only_the_two_sales(self):
        b = save()
        out, log = MS.apply(b, {'experimental': True, 'yardSales': True})
        self.assertEqual(disabled_of(out), [ISLAND])
        self.assertEqual(log[0]['sales'], ['Key Lento Yard Sale', 'Port Gellhorn Yard Sale'])
        x, y = fl.Save(b), fl.Save(out)
        self.assertEqual({e[0] for e, s, t in zip(x.ents, x.secs, y.secs) if s != t}, {MS.SEC})
        self.assertEqual(MS.apply(out, {'experimental': True, 'yardSales': True}), (out, []))

    def test_empty_list_gets_the_games_empty_row(self):
        out, _ = MS.apply(save(disabled=(PG, KL)), {'experimental': True, 'yardSales': True})
        self.assertIn(b'"$0x87ffdb7d":[{"$0xe30a73b2":{"$data":"0x00000000"}}]', fl.Save(out).text(MS.SEC))
        self.assertEqual([x['closed'] for x in MS.read(out)['sales']], [False, False])

    def test_needs_experimental_and_refuses_odd_shapes(self):
        with self.assertRaises(fl.FeatureError):
            MS.apply(save(), {'yardSales': True})
        for bad in ({'yardSales': 'yes'}, {'prizes': ['nope']}, {'other': 1}, None):
            with self.subTest(bad=bad), self.assertRaises(fl.FeatureError):
                MS.apply(save(), bad)
        self.assertEqual(MS.apply(save(), {}), (save(), []))


class Prizes(unittest.TestCase):
    def test_rusty_anchor_to_jason(self):
        b = save()
        out, log = MS.apply(b, {'experimental': True, 'prizes': ['rustyAnchor']})
        aw = RT.awards(out)
        self.assertIn((0x0c8c65da, 1), aw['jason'])
        self.assertNotIn(0x0c8c65da, [a for a, _ in aw['lucia']])
        st = state(out)
        self.assertEqual((st[0xc459682e], st[0x5d1a200e]), (15, 15))
        self.assertEqual(sorted(log[0]['added']), ['5d1a200e', 'c459682e'])
        for blk, pairs in RT.blocks(out).items():                     # still in the game's order
            self.assertEqual([p[0] & 0xffff for p in pairs], sorted(p[0] & 0xffff for p in pairs))
        self.assertEqual(MS.apply(out, {'experimental': True, 'prizes': ['rustyAnchor']}), (out, []))
        self.assertTrue(next(p for p in MS.read(out)['prizes'] if p['key'] == 'rustyAnchor')['done'])

    def test_delights_cap_to_lucia_both_caps_raised(self):
        out, log = MS.apply(save(), {'experimental': True, 'prizes': ['delightsCap']})
        self.assertIn((0x0067d469, 1), RT.awards(out)['lucia'])
        st = state(out)
        self.assertEqual((st[0xff5e50aa], st[0x771890c7]), (15, 15))
        self.assertEqual(log[0]['raised'], {'ff5e50aa': [0, 15], '771890c7': [0, 15]})

    def test_all_at_once_through_the_layer(self):
        b = save()
        out, log = extras_layer.apply(b, {'missables': {'experimental': True, 'yardSales': True,
                                                       'prizes': ['rustyAnchor', 'delightsCap']}})
        self.assertEqual([x['what'] for x in log], ['extras_yard_sales', 'extras_prizes'])
        r = MS.read(out)
        self.assertEqual([x['closed'] for x in r['sales']], [False, False])
        self.assertTrue(all(p['done'] for p in r['prizes']))
        self.assertEqual(extras_layer.read('missables', out)['otherClosed'], ['Island Dreams Boat Charters'])

    def test_award_already_there_is_not_given_twice(self):
        b = save(jason_awards=[0x0c8c65da])
        out, log = MS.apply(b, {'experimental': True, 'prizes': ['rustyAnchor']})
        self.assertEqual([a for a, _ in RT.awards(out)['jason']].count(0x0c8c65da), 1)
        self.assertEqual(log[0]['awards'], {})


if __name__ == '__main__':
    unittest.main()
